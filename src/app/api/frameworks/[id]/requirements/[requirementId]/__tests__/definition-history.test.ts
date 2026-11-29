import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { OnboardingStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { cleanupFixtureRequirements, createFixtureFramework, mapControlsToFramework } from "@/test/framework-fixtures";
import { PATCH } from "../route";

/**
 * Definition history of a Requirement (#46): on a Published Framework a substantive title/text edit asks the Systems that have the
 * Framework in scope and Assessments on its mapped Controls to re-check; a Draft Framework is edited freely.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;

function requestAs(frameworkId: string, requirementId: string, userId: string, body: unknown) {
  const headers = new Headers({ "Content-Type": "application/json", cookie: `${ACTING_USER_COOKIE}=${userId}` });
  return new NextRequest(`http://localhost/api/frameworks/${frameworkId}/requirements/${requirementId}`, { method: "PATCH", headers, body: JSON.stringify(body) });
}
const ctxFor = (id: string, requirementId: string) => ({ params: Promise.resolve({ id, requirementId }) });

describe("Requirement definition history (#46)", { timeout: 60_000 }, () => {
  let adminId: string;
  let viewerId: string;
  let ownerId: string;
  let facetId: string;
  let frameworkId: string;
  let draftFrameworkId: string;
  let controlId: string;
  let requirementId: string;
  let draftRequirementId: string;
  const systemIds: Record<string, string> = {};

  async function makeSystem(key: string, status: OnboardingStatus, opts: { inScope: boolean; assessed: boolean }) {
    const system = await prisma.system.create({
      data: {
        name: `Test 46 Req ${key} ${SUFFIX}`,
        ownerId,
        status,
        sensitivityLevel: 3,
        deploymentFacets: { connect: [{ id: facetId }] },
        ...(opts.inScope && { frameworkScopes: { connect: [{ id: frameworkId }] } }),
        ...(opts.assessed && { assessments: { create: { controlId, status: "FULFILLED" as const } } }),
      },
    });
    systemIds[key] = system.id;
    return system.id;
  }

  const revisions = (id: string) => prisma.requirementRevision.findMany({ where: { requirementId: id }, orderBy: { changedAt: "asc" } });
  const reviews = (systemId: string) => prisma.changeReview.findMany({ where: { systemId } });
  const events = (systemId: string) => prisma.changeEvent.findMany({ where: { systemId, action: "REQUIREMENT_DEFINITION_CHANGED" } });
  const reload = () => prisma.requirement.findUniqueOrThrow({ where: { id: requirementId } });

  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: `test-46r-admin-${SUFFIX}@example.com`, name: "Test 46 Req Admin", role: "ADMIN" } })).id;
    viewerId = (await prisma.user.create({ data: { email: `test-46r-viewer-${SUFFIX}@example.com`, name: "Test 46 Req Viewer", role: "VIEWER" } })).id;
    ownerId = (await prisma.user.create({ data: { email: `test-46r-owner-${SUFFIX}@example.com`, name: "Test 46 Req Owner", role: "SYSTEM_OWNER" } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 46 Req Facet ${SUFFIX}` } })).id;
    frameworkId = (await createFixtureFramework("46r")).id;
    draftFrameworkId = (await prisma.framework.create({ data: { name: `Test 46 Draft Framework ${SUFFIX}`, version: "1", status: "DRAFT" } })).id;
    controlId = (
      await prisma.control.create({
        data: { code: `T46R-${SUFFIX}`, title: "Control", description: "d", category: "Test", applicability: "PER_SYSTEM", deploymentFacets: { connect: [{ id: facetId }] } },
      })
    ).id;
    requirementId = await mapControlsToFramework(frameworkId, [controlId]);
    draftRequirementId = await mapControlsToFramework(draftFrameworkId, [controlId]);
    await makeSystem("ato", "APPROVED", { inScope: true, assessed: true });
    await makeSystem("draft", "DRAFT", { inScope: true, assessed: true });
    await makeSystem("outOfScope", "ONBOARDED", { inScope: false, assessed: true });
    await makeSystem("noAssessment", "ONBOARDED", { inScope: true, assessed: false });
  });

  afterAll(async () => {
    const ids = Object.values(systemIds);
    await prisma.changeEvent.deleteMany({ where: { systemId: { in: ids } } });
    await prisma.system.deleteMany({ where: { id: { in: ids } } });
    await cleanupFixtureRequirements();
    await prisma.framework.deleteMany({ where: { id: draftFrameworkId } }); // its Requirement and mappings cascade
    await prisma.control.deleteMany({ where: { id: controlId } });
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, viewerId, ownerId] } } });
  });

  it("a refused edit changes nothing", async () => {
    const before = await reload();
    expect((await PATCH(requestAs(frameworkId, requirementId, viewerId, { title: "Nope" }), ctxFor(frameworkId, requirementId))).status).toBe(403);
    expect((await PATCH(requestAs(frameworkId, requirementId, adminId, { title: "" }), ctxFor(frameworkId, requirementId))).status).toBe(400);
    expect(await reload()).toEqual(before);
    expect(await revisions(requirementId)).toHaveLength(0);
    expect(await reviews(systemIds.ato)).toHaveLength(0);
    expect(await events(systemIds.ato)).toHaveLength(0);
  });

  it("an edit that doesn't change the title or text, or saves them identical, creates no history", async () => {
    const before = await reload();
    expect((await PATCH(requestAs(frameworkId, requirementId, adminId, { title: before.title, text: before.text, section: "Moved" }), ctxFor(frameworkId, requirementId))).status).toBe(200);
    expect(await revisions(requirementId)).toHaveLength(0);
    expect(await events(systemIds.ato)).toHaveLength(0);
  });

  it("a cosmetic edit is history only", async () => {
    const before = await reload();
    const response = await PATCH(requestAs(frameworkId, requirementId, adminId, { text: "Fixed typo", changeKind: "COSMETIC" }), ctxFor(frameworkId, requirementId));
    expect(response.status).toBe(200);
    expect((await response.json()).requirement.revisions).toHaveLength(1);
    expect(await revisions(requirementId)).toMatchObject([{ kind: "COSMETIC", changedById: adminId, previous: { text: before.text } }]);
    expect(await reviews(systemIds.ato)).toHaveLength(0);
    expect(await events(systemIds.ato)).toHaveLength(0);
  });

  it("a substantive edit asks the Systems in scope with an Assessment on a mapped Control", async () => {
    const before = await reload();
    const response = await PATCH(requestAs(frameworkId, requirementId, adminId, { title: "New title", text: "New text" }), ctxFor(frameworkId, requirementId));
    expect(response.status).toBe(200);
    expect((await reload()).title).toBe("New title");
    const found = await revisions(requirementId);
    expect(found).toHaveLength(2);
    expect(found[1]).toMatchObject({ kind: "SUBSTANTIVE", changedById: adminId, previous: { title: before.title, text: before.text } });

    const [review] = await reviews(systemIds.ato);
    expect(review.status).toBe("OPEN");
    expect(await events(systemIds.ato)).toHaveLength(1);
    expect((await prisma.controlAssessment.findUniqueOrThrow({ where: { systemId_controlId: { systemId: systemIds.ato, controlId } } })).status).toBe("FULFILLED");

    expect(await reviews(systemIds.draft)).toHaveLength(0);
    expect(await events(systemIds.draft)).toHaveLength(1);
    for (const key of ["outOfScope", "noAssessment"]) {
      expect(await reviews(systemIds[key])).toHaveLength(0);
      expect(await events(systemIds[key])).toHaveLength(0);
    }
  });

  it("a Draft Framework's Requirement is edited freely: no history, nobody asked", async () => {
    const response = await PATCH(requestAs(draftFrameworkId, draftRequirementId, adminId, { title: "Draft edit", text: "Draft text" }), ctxFor(draftFrameworkId, draftRequirementId));
    expect(response.status).toBe(200);
    expect((await prisma.requirement.findUniqueOrThrow({ where: { id: draftRequirementId } })).title).toBe("Draft edit");
    expect(await revisions(draftRequirementId)).toHaveLength(0);
    expect(await prisma.changeEvent.count({ where: { action: "REQUIREMENT_DEFINITION_CHANGED", systemId: { in: Object.values(systemIds) } } })).toBe(2);
  });
});
