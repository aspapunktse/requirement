import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { deleteFixtureRequirement, mapControlsToFramework } from "@/test/framework-fixtures";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";
import { getRiskOwnerTasks } from "@/lib/risk-owner-tasks";
import { GET, POST } from "../route";

/**
 * Rating a System Risk (#634): who may, the 1-5 axes, the mitigating Controls that must apply to the System, the rubric version and the
 * history. Built on the Check-up scenario fixtures (CI's database is migrated, not seeded): `systemControls` apply to the System through
 * a fixture Framework, `organizationControls` are Organizational.
 */

const ctxFor = (systemId: string, riskId: string) => ({ params: Promise.resolve({ id: systemId, riskId }) }) as never;

const FULL = { inherentLikelihood: 4, inherentImpact: 4, residualLikelihood: 2, residualImpact: 3, treatment: "MITIGATE", treatmentDecidedOn: "2026-12-20" };

describe("rating a System Risk (#634)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let riskId: string;
  let otherRiskId: string;
  let broId: string;
  let controlId: string;
  let orgControlId: string;

  const post = (userId: string | null, body: unknown, id = riskId, systemId = s.systemId) =>
    POST(requestAs(`/api/systems/${systemId}/risks/${id}/ratings`, userId, "POST", body), ctxFor(systemId, id));
  const history = (userId: string | null, id = riskId) => GET(requestAs(`/api/systems/${s.systemId}/risks/${id}/ratings`, userId, "GET"), ctxFor(s.systemId, id));
  const ratingCount = () => prisma.riskRating.count({ where: { risk: { systemId: s.systemId } } });
  const events = () => prisma.changeEvent.count({ where: { systemId: s.systemId, action: "RISK_RATED" } });

  beforeAll(async () => {
    s = await createCheckUpScenario("634s", { systemControls: 2, organizationControls: 1 });
    controlId = s.systemControls[0].id;
    orgControlId = s.organizationControls[0].id;
    const make = async (title: string) =>
      (await prisma.risk.create({ data: { systemId: s.systemId, title: `Test 634s ${title} ${s.suffix}`, description: "d", severity: "HIGH", likelihood: "MEDIUM", ownerId: s.roleUser.RISK_OWNER } })).id;
    riskId = await make("Risk");
    otherRiskId = await make("Untouched");
    // A Business Risk Owner who sees the System (through its Framework), so a refusal is the role's, not a 404.
    broId = (
      await prisma.user.create({
        data: { email: `test-634s-bro-${s.suffix}@example.com`, name: "Test 634s BRO", role: "BUSINESS_RISK_OWNER", frameworkScopes: { connect: [{ id: s.frameworkId }] } },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.changeEvent.deleteMany({ where: { systemId: s.systemId, action: "RISK_RATED" } });
    await prisma.user.deleteMany({ where: { id: broId } });
    await s.cleanup();
  });

  it("refuses nobody signed in", async () => {
    expect((await post(null, { ...FULL, controlIds: [controlId] })).status).toBe(401);
    expect((await history(null)).status).toBe(401);
    expect(await ratingCount()).toBe(0);
  });

  it("shows an unrated Risk as legacy: no ratings, severity and likelihood as they were", async () => {
    const { ratings, rubric } = await (await history(s.roleUser.ADMIN)).json();
    expect(ratings).toEqual([]);
    expect(rubric.version).toBeGreaterThanOrEqual(1);
    expect(await prisma.risk.findUniqueOrThrow({ where: { id: riskId } })).toMatchObject({ severity: "HIGH", likelihood: "MEDIUM" });
  });

  describe("who may rate", () => {
    const refused: UserRole[] = ALL_ROLES.filter((r) => !["ADMIN", "RISK_OWNER"].includes(r) && r !== "SYSTEM_OWNER");
    it.each(refused)("refuses a %s and changes nothing", async (role) => {
      const userId = role === "BUSINESS_RISK_OWNER" ? broId : s.roleUser[role];
      const beforeEvents = await events();
      const response = await post(userId, { ...FULL, controlIds: [controlId] });
      expect([401, 403, 404]).toContain(response.status); // 404: a role that can't see the System
      expect(await ratingCount()).toBe(0);
      expect(await events()).toBe(beforeEvents);
    });

    it("refuses a Risk Facilitator and a Business Risk Owner with 403 specifically", async () => {
      expect((await post(s.roleUser.RISK_FACILITATOR, { ...FULL, controlIds: [controlId] })).status).toBe(403);
      expect((await post(broId, { ...FULL, controlIds: [controlId] })).status).toBe(403);
      expect(await ratingCount()).toBe(0);
    });

    it("refuses a System owner of a different System", async () => {
      const stranger = await prisma.user.create({ data: { email: `test-634s-stranger-${s.suffix}@example.com`, name: "Test 634s stranger", role: "SYSTEM_OWNER" } });
      try {
        const response = await post(stranger.id, { ...FULL, controlIds: [controlId] });
        expect([403, 404]).toContain(response.status);
        expect(await ratingCount()).toBe(0);
      } finally {
        await prisma.user.delete({ where: { id: stranger.id } });
      }
    });

    it.each<[string, UserRole | "owner"]>([["a Risk Owner", "RISK_OWNER"], ["an Admin", "ADMIN"]])("lets %s rate", async (_label, role) => {
      const response = await post(s.roleUser[role as UserRole], { ...FULL, controlIds: [controlId] });
      expect(response.status).toBe(201);
    });

    it("lets the System's owner rate", async () => {
      expect((await post(s.systemOwner, { ...FULL, controlIds: [controlId] })).status).toBe(201);
    });
  });

  describe("a recorded rating", () => {
    it("keeps the rubric version, actor, time, Controls and treatment, shows in the history and writes a Change Event", async () => {
      const before = await prisma.riskRating.count({ where: { riskId } });
      const eventsBefore = await events();
      const response = await post(s.roleUser.RISK_OWNER, { ...FULL, controlIds: [controlId, controlId] });
      expect(response.status).toBe(201);
      const { rating } = await response.json();
      const rubric = await prisma.riskRubric.findFirstOrThrow({ orderBy: { version: "desc" } });
      expect(rating).toMatchObject({
        inherentLikelihood: 4,
        inherentImpact: 4,
        residualLikelihood: 2,
        residualImpact: 3,
        treatment: "MITIGATE",
        rubric: { id: rubric.id, version: rubric.version },
        actor: { id: s.roleUser.RISK_OWNER },
        controls: [{ controlId, controlCode: s.systemControls[0].code }],
      });
      expect(rating.treatmentDecidedOn.slice(0, 10)).toBe("2026-12-20");
      expect(await prisma.riskRating.count({ where: { riskId } })).toBe(before + 1);
      expect(await events()).toBe(eventsBefore + 1);
      const event = await prisma.changeEvent.findFirstOrThrow({ where: { systemId: s.systemId, action: "RISK_RATED" }, orderBy: { createdAt: "desc" } });
      expect(event.actorId).toBe(s.roleUser.RISK_OWNER);
      expect(event.detail).toContain(`rubric version ${rubric.version}`);
      expect(event.detail).toContain("inherent 16, residual 6");

      const { ratings } = await (await history(s.roleUser.COMPLIANCE_MANAGER)).json();
      expect(ratings).toHaveLength(before + 1);
      expect(ratings[0]).toMatchObject({ id: rating.id, actor: { name: "Test 634s risk_owner" }, rubric: { version: rubric.version } });
      expect(typeof ratings[0].ratedAt).toBe("string");
    });

    it("leaves the Risk's severity and every other Risk untouched", async () => {
      expect(await prisma.risk.findUniqueOrThrow({ where: { id: riskId } })).toMatchObject({ severity: "HIGH", likelihood: "MEDIUM", status: "OPEN" });
      expect(await prisma.riskRating.count({ where: { riskId: otherRiskId } })).toBe(0);
      expect((await (await history(s.roleUser.ADMIN, otherRiskId)).json()).ratings).toEqual([]);
    });

    it("lets a residual equal to the inherent need no Control", async () => {
      const response = await post(s.roleUser.ADMIN, { inherentLikelihood: 3, inherentImpact: 3, residualLikelihood: 3, residualImpact: 3, treatment: "ACCEPT", treatmentDecidedOn: "2026-12-20", controlIds: [] }, otherRiskId);
      expect(response.status).toBe(201);
    });

    it("keeps a half-done rating (inherent only), which is not complete", async () => {
      const response = await post(s.roleUser.ADMIN, { inherentLikelihood: 5, inherentImpact: 4 }, otherRiskId);
      expect(response.status).toBe(201);
      const { rating } = await response.json();
      expect(rating).toMatchObject({ residualLikelihood: null, residualImpact: null, treatment: null, treatmentDecidedOn: null });
    });

    it("marks a Risk Owner's task 'not yet rated' until the Risk has a complete rating, and a later half-done one doesn't undo that", async () => {
      const task = async (id: string) => (await getRiskOwnerTasks({ id: s.roleUser.RISK_OWNER, role: "RISK_OWNER" })).find((row) => row.id === id);
      const fresh = (await prisma.risk.create({ data: { systemId: s.systemId, title: `Test 634s Task ${s.suffix}`, description: "d", severity: "LOW", likelihood: "LOW", ownerId: s.roleUser.RISK_OWNER } })).id;
      expect((await task(fresh))?.subtitle).toContain("not yet rated");
      await post(s.roleUser.ADMIN, { inherentLikelihood: 2, inherentImpact: 2 }, fresh);
      expect((await task(fresh))?.subtitle).toContain("not yet rated");
      await post(s.roleUser.ADMIN, { inherentLikelihood: 2, inherentImpact: 2, residualLikelihood: 2, residualImpact: 2, treatment: "ACCEPT", treatmentDecidedOn: "2026-12-20" }, fresh);
      expect((await task(fresh))?.subtitle).not.toContain("not yet rated");
      await post(s.roleUser.ADMIN, { inherentLikelihood: 3, inherentImpact: 3 }, fresh);
      expect((await task(fresh))?.subtitle).not.toContain("not yet rated");
    });

    it("keeps a mitigating Control's code in the history after the Control is deleted", async () => {
      const gone = await prisma.control.create({ data: { code: `TEST-634s-GONE-${s.suffix}`, title: "Test 634s gone", description: "d", category: "Security", applicability: "PER_SYSTEM" } });
      const requirementId = await mapControlsToFramework(s.frameworkId, [gone.id]);
      const target = (await prisma.risk.create({ data: { systemId: s.systemId, title: `Test 634s Gone ${s.suffix}`, description: "d", severity: "LOW", likelihood: "LOW" } })).id;
      const response = await post(s.roleUser.ADMIN, { ...FULL, controlIds: [gone.id, controlId] }, target);
      expect(response.status).toBe(201);
      await deleteFixtureRequirement(requirementId);
      await prisma.control.delete({ where: { id: gone.id } });
      const { ratings } = await (await history(s.roleUser.ADMIN, target)).json();
      expect(ratings[0].controls).toEqual(
        expect.arrayContaining([
          { controlId: null, controlCode: gone.code },
          { controlId: controlId, controlCode: s.systemControls[0].code },
        ]),
      );
    });
  });

  describe("validation: nothing is saved", () => {
    const bad: [string, Record<string, unknown>, number][] = [
      ["a likelihood of 0", { ...FULL, inherentLikelihood: 0, controlIds: [controlId] }, 400],
      ["an impact of 6", { ...FULL, inherentImpact: 6, controlIds: [controlId] }, 400],
      ["a fractional score", { ...FULL, residualImpact: 2.5, controlIds: [controlId] }, 400],
      ["a score sent as a string", { ...FULL, inherentLikelihood: "4", controlIds: [controlId] }, 400],
      ["a missing inherent impact", { inherentLikelihood: 3 }, 400],
      ["an unknown treatment", { ...FULL, treatment: "IGNORE", controlIds: [controlId] }, 400],
      ["a treatment with no date", { ...FULL, treatmentDecidedOn: undefined, controlIds: [controlId] }, 400],
      ["an impossible date", { ...FULL, treatmentDecidedOn: "2026-02-30", controlIds: [controlId] }, 400],
      ["a residual likelihood without a residual impact", { ...FULL, residualImpact: undefined, controlIds: [controlId] }, 400],
      ["a residual above the inherent on one axis", { ...FULL, residualLikelihood: 5, controlIds: [controlId] }, 400],
      ["a residual below the inherent with no Control", { ...FULL, controlIds: [] }, 400],
      ["an unknown field", { ...FULL, controlIds: [controlId], severity: "LOW" }, 400],
      ["a Control that doesn't exist", { ...FULL, controlIds: ["nope"] }, 400],
    ];
    it.each(bad)("refuses %s", async (_label, body, status) => {
      const total = await ratingCount();
      const eventsBefore = await events();
      expect((await post(s.roleUser.ADMIN, body)).status).toBe(status);
      expect(await ratingCount()).toBe(total);
      expect(await events()).toBe(eventsBefore);
    });

    it("refuses an Organizational Control on a System Risk, which doesn't apply to the System", async () => {
      const total = await ratingCount();
      const response = await post(s.roleUser.ADMIN, { ...FULL, controlIds: [controlId, orgControlId] });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/must apply to the Risk's System/);
      expect(await ratingCount()).toBe(total);
    });

    it("refuses a Control that applies to nobody's System (not in this System's Framework scope)", async () => {
      const stray = await prisma.control.create({ data: { code: `TEST-634s-STRAY-${s.suffix}`, title: "Test 634s stray", description: "d", category: "Security", applicability: "PER_SYSTEM" } });
      try {
        const total = await ratingCount();
        expect((await post(s.roleUser.ADMIN, { ...FULL, controlIds: [stray.id] })).status).toBe(400);
        expect(await ratingCount()).toBe(total);
      } finally {
        await prisma.control.delete({ where: { id: stray.id } });
      }
    });

    it("is 404 for a Risk that isn't on this System, or doesn't exist", async () => {
      expect((await post(s.roleUser.ADMIN, { ...FULL, controlIds: [controlId] }, "nope")).status).toBe(404);
      expect((await history(s.roleUser.ADMIN, "nope")).status).toBe(404);
    });

    it("is refused by the database too: a score outside 1-5 can't be stored", async () => {
      const rubric = await prisma.riskRubric.findFirstOrThrow();
      await expect(
        prisma.riskRating.create({ data: { riskId, rubricId: rubric.id, inherentLikelihood: 6, inherentImpact: 1 } }),
      ).rejects.toThrow();
    });
  });
});
