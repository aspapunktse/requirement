import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { OnboardingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { createFixtureFramework, mapControlsToFramework, cleanupFixtureRequirements } from "@/test/framework-fixtures";
import { upsertSeedControl } from "@/lib/seed-controls";
import { latestDefinitionChanges } from "@/lib/control-assessments";
import { PATCH } from "../route";

/**
 * Definition history of a Control (#46): a substantive edit asks the Systems with an Assessment on it to re-check, a cosmetic one
 * only adds history, and nothing changes assessment status. Fixtures only (CI's database is migrated, not seeded).
 */
const SUFFIX = `${process.pid}-${Date.now()}`;

function requestAs(id: string, userId: string, body: unknown) {
  const headers = new Headers({ "Content-Type": "application/json", cookie: `${ACTING_USER_COOKIE}=${userId}` });
  return new NextRequest(`http://localhost/api/controls/${id}`, { method: "PATCH", headers, body: JSON.stringify(body) });
}
const ctxFor = (id: string) => ({ params: Promise.resolve({ id }) });

describe("Control definition history (#46)", { timeout: 60_000 }, () => {
  let adminId: string;
  let viewerId: string;
  let ownerId: string;
  let facetId: string;
  let frameworkId: string;
  const systems: Record<string, string> = {};
  const controlIds: string[] = [];

  async function makeControl(label: string) {
    const control = await prisma.control.create({
      data: {
        code: `T46-${label}-${SUFFIX}`,
        title: "Original title",
        description: "Original description",
        category: "Test",
        applicability: "PER_SYSTEM",
        question: "Original question?",
        examples: ["one", "two"],
        deploymentFacets: { connect: [{ id: facetId }] },
      },
    });
    controlIds.push(control.id);
    await mapControlsToFramework(frameworkId, [control.id]);
    return control;
  }

  async function makeSystem(key: string, status: OnboardingStatus, assessedControlId: string | null) {
    const system = await prisma.system.create({
      data: {
        name: `Test 46 ${key} ${SUFFIX}`,
        ownerId,
        status,
        sensitivityLevel: 3,
        deploymentFacets: { connect: [{ id: facetId }] },
        frameworkScopes: { connect: [{ id: frameworkId }] },
        ...(assessedControlId && { assessments: { create: { controlId: assessedControlId, status: "FULFILLED" as const, evidence: "kept" } } }),
      },
    });
    systems[`${key}-${assessedControlId ?? "none"}`] = system.id;
    return system.id;
  }

  const sys = (key: string, controlId: string | null) => systems[`${key}-${controlId ?? "none"}`];
  const revisions = (controlId: string) => prisma.controlRevision.findMany({ where: { controlId }, orderBy: { changedAt: "asc" } });
  const reviews = (systemId: string) => prisma.changeReview.findMany({ where: { systemId }, include: { controls: true } });
  const events = (systemId: string) => prisma.changeEvent.findMany({ where: { systemId, action: "CONTROL_DEFINITION_CHANGED" } });
  const statusOf = async (systemId: string, controlId: string) => (await prisma.controlAssessment.findUniqueOrThrow({ where: { systemId_controlId: { systemId, controlId } } })).status;

  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: `test-46-admin-${SUFFIX}@example.com`, name: "Test 46 Admin", role: "ADMIN" } })).id;
    viewerId = (await prisma.user.create({ data: { email: `test-46-viewer-${SUFFIX}@example.com`, name: "Test 46 Viewer", role: "VIEWER" } })).id;
    ownerId = (await prisma.user.create({ data: { email: `test-46-owner-${SUFFIX}@example.com`, name: "Test 46 Owner", role: "SYSTEM_OWNER" } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 46 Facet ${SUFFIX}` } })).id;
    frameworkId = (await createFixtureFramework("46")).id;
  });

  afterAll(async () => {
    const systemIds = Object.values(systems);
    await prisma.changeEvent.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } }); // Assessments and Change Reviews cascade
    await cleanupFixtureRequirements();
    await prisma.control.deleteMany({ where: { id: { in: controlIds } } }); // revisions cascade
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, viewerId, ownerId] } } });
  });

  it("a substantive edit keeps the earlier text and asks the affected Systems, starting a review only on an ATO or Onboarded System", async () => {
    const control = await makeControl("sub");
    await makeSystem("ato", "APPROVED", control.id);
    await makeSystem("onboarded", "ONBOARDED", control.id);
    await makeSystem("draft", "DRAFT", control.id);
    await makeSystem("unaffected", "ONBOARDED", null);

    const response = await PATCH(requestAs(control.id, adminId, { title: "New title", description: "New description", category: "Changed" }), ctxFor(control.id));
    expect(response.status).toBe(200);

    const [revision] = await revisions(control.id);
    expect(await revisions(control.id)).toHaveLength(1);
    expect(revision).toMatchObject({ kind: "SUBSTANTIVE", changedById: adminId, previous: { title: "Original title", description: "Original description" } });
    expect(Object.keys(revision.previous as object).sort()).toEqual(["description", "title"]); // category is not definition text

    for (const key of ["ato", "onboarded"]) {
      const [review] = await reviews(sys(key, control.id));
      expect(review.status).toBe("OPEN");
      expect(review.controls.map((row) => `${row.controlId}:${row.reviewGroupId}`)).toEqual([`${control.id}:null`]);
      expect(await events(sys(key, control.id))).toHaveLength(1);
      expect(await statusOf(sys(key, control.id), control.id)).toBe("FULFILLED"); // status kept
    }
    expect((await prisma.system.findUniqueOrThrow({ where: { id: sys("ato", control.id) } })).status).toBe("APPROVED");
    // Still in evaluation: the Change Event only.
    expect(await reviews(sys("draft", control.id))).toHaveLength(0);
    expect(await events(sys("draft", control.id))).toHaveLength(1);
    expect(await statusOf(sys("draft", control.id), control.id)).toBe("FULFILLED");
    // No Assessment on the Control: untouched.
    expect(await reviews(sys("unaffected", null))).toHaveLength(0);
    expect(await events(sys("unaffected", null))).toHaveLength(0);
  });

  it("a second substantive edit widens nothing it already holds: one open review, the Control once", async () => {
    const control = await makeControl("twice");
    const systemId = await makeSystem("twice", "ONBOARDED", control.id);
    await PATCH(requestAs(control.id, adminId, { title: "First" }), ctxFor(control.id));
    await PATCH(requestAs(control.id, adminId, { title: "Second" }), ctxFor(control.id));
    const found = await reviews(systemId);
    expect(found).toHaveLength(1);
    expect(found[0].controls).toHaveLength(1);
    expect(await events(systemId)).toHaveLength(2);
    expect((await revisions(control.id)).map((row) => (row.previous as { title: string }).title)).toEqual(["Original title", "First"]);
  });

  it("a cosmetic edit is kept in the history and starts nothing", async () => {
    const control = await makeControl("cos");
    const systemId = await makeSystem("cos", "APPROVED", control.id);
    const response = await PATCH(requestAs(control.id, adminId, { question: "Fixed typo?", examples: ["one", "two", "three"], changeKind: "COSMETIC" }), ctxFor(control.id));
    expect(response.status).toBe(200);
    const [revision] = await revisions(control.id);
    expect(revision).toMatchObject({ kind: "COSMETIC", changedById: adminId, previous: { question: "Original question?", examples: ["one", "two"] } });
    expect(await reviews(systemId)).toHaveLength(0);
    expect(await events(systemId)).toHaveLength(0);
  });

  it("an edit that doesn't change the definition text, or saves it identical, creates no history", async () => {
    const control = await makeControl("same");
    const systemId = await makeSystem("same", "APPROVED", control.id);
    expect((await PATCH(requestAs(control.id, adminId, { title: "Original title", examples: ["one", "two"] }), ctxFor(control.id))).status).toBe(200);
    expect((await PATCH(requestAs(control.id, adminId, { category: "Other", mandatory: false, changeKind: "SUBSTANTIVE" }), ctxFor(control.id))).status).toBe(200);
    expect(await revisions(control.id)).toHaveLength(0);
    expect(await reviews(systemId)).toHaveLength(0);
    expect(await events(systemId)).toHaveLength(0);
  });

  it("a refused edit changes nothing: no text, no history, no review", async () => {
    const control = await makeControl("refused");
    const systemId = await makeSystem("refused", "APPROVED", control.id);
    expect((await PATCH(requestAs(control.id, viewerId, { title: "Nope" }), ctxFor(control.id))).status).toBe(403);
    expect((await PATCH(requestAs(control.id, adminId, { title: "" }), ctxFor(control.id))).status).toBe(400);
    expect((await prisma.control.findUniqueOrThrow({ where: { id: control.id } })).title).toBe("Original title");
    expect(await revisions(control.id)).toHaveLength(0);
    expect(await reviews(systemId)).toHaveLength(0);
    expect(await events(systemId)).toHaveLength(0);
  });

  it("the seed path never updates an existing Control", async () => {
    const control = await makeControl("seed");
    await upsertSeedControl(prisma, { code: control.code, title: "Seed title", description: "Seed description", category: "Seed", applicability: "PER_SYSTEM", examples: ["seed"] });
    const after = await prisma.control.findUniqueOrThrow({ where: { id: control.id } });
    expect(after).toMatchObject({ title: "Original title", description: "Original description", category: "Test", examples: ["one", "two"] });
    expect(await revisions(control.id)).toHaveLength(0);
  });

  it("latestDefinitionChanges: the newest substantive revision after the Assessment was last updated; cosmetic and older ones never count", async () => {
    const control = await makeControl("latest");
    const at = (iso: string) => new Date(iso);
    await prisma.controlRevision.createMany({
      data: [
        { controlId: control.id, kind: "SUBSTANTIVE", previous: { title: "v0" }, changedAt: at("2026-01-01T00:00:00Z") },
        { controlId: control.id, kind: "SUBSTANTIVE", previous: { title: "v1" }, changedAt: at("2026-03-01T00:00:00Z") },
        { controlId: control.id, kind: "COSMETIC", previous: { title: "v2" }, changedAt: at("2026-05-01T00:00:00Z") },
      ],
    });
    const newest = await prisma.controlRevision.findFirstOrThrow({ where: { controlId: control.id, kind: "SUBSTANTIVE" }, orderBy: { changedAt: "desc" } });
    const found = await latestDefinitionChanges([{ controlId: control.id, since: at("2026-02-01T00:00:00Z") }]);
    expect(found.get(control.id)).toEqual({ revisionId: newest.id, changedAt: "2026-03-01T00:00:00.000Z" });
    // Confirmed after the last substantive change: nothing to note, though a later cosmetic one exists.
    expect((await latestDefinitionChanges([{ controlId: control.id, since: at("2026-04-01T00:00:00Z") }])).has(control.id)).toBe(false);
    expect((await latestDefinitionChanges([])).size).toBe(0);
  });

  it("a substantive edit voids a live Recommendation on the open review even though no Control is added; a cosmetic edit doesn't", async () => {
    const control = await makeControl("void");
    const systemId = await makeSystem("void", "ONBOARDED", control.id);
    await PATCH(requestAs(control.id, adminId, { title: "First" }), ctxFor(control.id));
    const [review] = await reviews(systemId);
    const given = await prisma.recommendation.create({
      data: { systemId, changeReviewId: review.id, reviewGroupId: null, givenById: adminId, kind: "RECOMMEND", comment: "Fine" },
    });
    const state = () => prisma.recommendation.findUniqueOrThrow({ where: { id: given.id } });

    await PATCH(requestAs(control.id, adminId, { description: "Reworded", changeKind: "COSMETIC" }), ctxFor(control.id));
    expect((await state()).voidedAt).toBeNull();

    await PATCH(requestAs(control.id, adminId, { description: "Really different" }), ctxFor(control.id));
    expect(await state()).toMatchObject({ voidedAt: expect.any(Date), voidReason: "The definition of a Control in the Change Review changed" });
    expect(await reviews(systemId)).toHaveLength(1);
    expect((await reviews(systemId))[0].controls).toHaveLength(1);
    expect(await prisma.changeEvent.count({ where: { systemId, action: "RECOMMENDATION_REOPENED" } })).toBe(1);
  });
});
