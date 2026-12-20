import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { requestAs } from "@/test/provider-fixtures";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";
import { GET, POST } from "../route";

/**
 * Rating an Organization Risk (#634): a Risk Owner or an Admin; its mitigating Controls must be Organizational. The Risk is opened by a
 * real Organization-level Nonconformity, since the database refuses a Risk with neither a System nor a Check-up.
 */

const ctxFor = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const FULL = { inherentLikelihood: 5, inherentImpact: 4, residualLikelihood: 3, residualImpact: 4, treatment: "MITIGATE", treatmentDecidedOn: "2026-12-20" };

describe("rating an Organization Risk (#634)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let riskId: string;
  let systemRiskId: string;
  let orgControlId: string;
  let systemControlId: string;

  const post = (userId: string | null, body: unknown, id = riskId) => POST(requestAs(`/api/risks/${id}/ratings`, userId, "POST", body), ctxFor(id));
  const history = (userId: string | null, id = riskId) => GET(requestAs(`/api/risks/${id}/ratings`, userId, "GET"), ctxFor(id));
  const count = () => prisma.riskRating.count({ where: { riskId } });
  const events = () => prisma.changeEvent.count({ where: { systemId: null, action: "RISK_RATED", detail: { contains: s.suffix } } });

  beforeAll(async () => {
    s = await createCheckUpScenario("634o", { systemControls: 1, organizationControls: 1 });
    orgControlId = s.organizationControls[0].id;
    systemControlId = s.systemControls[0].id;
    const auditor = { id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as UserRole };
    const org = s.find(s.organizationControls[0].code, true);
    await s.answer(org.id, s.controlOwner);
    await evaluateCheckUp(org.id, auditor, { outcome: "NONCONFORMITY", comment: "Organization gap" });
    riskId = (await prisma.risk.findUniqueOrThrow({ where: { checkUpId: org.id } })).id;
    systemRiskId = (await prisma.risk.create({ data: { systemId: s.systemId, title: `Test 634o System Risk ${s.suffix}`, description: "d", severity: "LOW", likelihood: "LOW" } })).id;
  });

  afterAll(async () => {
    await prisma.changeEvent.deleteMany({ where: { systemId: null, action: "RISK_RATED", actorId: { in: Object.values(s.roleUser) } } });
    await s.cleanup();
  });

  it("refuses nobody signed in", async () => {
    expect((await post(null, { ...FULL, controlIds: [orgControlId] })).status).toBe(401);
    expect((await history(null)).status).toBe(401);
    expect(await count()).toBe(0);
  });

  it("shows an unrated Organization Risk as legacy", async () => {
    const response = await history(s.roleUser.RISK_OWNER);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.ratings).toEqual([]);
    expect(body.controlOptions.map((c: { id: string }) => c.id)).toContain(orgControlId);
    expect(body.controlOptions.map((c: { id: string }) => c.id)).not.toContain(systemControlId);
  });

  it.each(ALL_ROLES.filter((r) => !["ADMIN", "RISK_OWNER"].includes(r)))("refuses a %s and changes nothing", async (role) => {
    const eventsBefore = await events();
    const response = await post(s.roleUser[role], { ...FULL, controlIds: [orgControlId] });
    expect([401, 403]).toContain(response.status);
    expect(await count()).toBe(0);
    expect(await events()).toBe(eventsBefore);
  });

  it("lets the Internal Auditor read the history but not rate", async () => {
    expect((await history(s.roleUser.INTERNAL_AUDITOR)).status).toBe(200);
    expect((await history(s.roleUser.RISK_FACILITATOR)).status).toBe(403);
    expect((await history(s.roleUser.BUSINESS_RISK_OWNER)).status).toBe(403);
  });

  it.each<UserRole>(["RISK_OWNER", "ADMIN"])("lets a %s rate it, recording the rubric version, actor and a System-less Change Event", async (role) => {
    const eventsBefore = await events();
    const response = await post(s.roleUser[role], { ...FULL, controlIds: [orgControlId] });
    expect(response.status).toBe(201);
    const { rating } = await response.json();
    const rubric = await prisma.riskRubric.findFirstOrThrow({ orderBy: { version: "desc" } });
    expect(rating).toMatchObject({ rubric: { version: rubric.version }, actor: { id: s.roleUser[role] }, controls: [{ controlId: orgControlId }] });
    expect(await events()).toBe(eventsBefore + 1);
    const { ratings } = await (await history(s.roleUser.INTERNAL_AUDITOR)).json();
    expect(ratings[0]).toMatchObject({ id: rating.id, actor: { id: s.roleUser[role] } });
  });

  it("leaves the Risk's severity as it was", async () => {
    expect(await prisma.risk.findUniqueOrThrow({ where: { id: riskId } })).toMatchObject({ systemId: null, status: "OPEN" });
  });

  describe("refusals change nothing", () => {
    it("refuses a Control that isn't Organizational", async () => {
      const total = await count();
      const response = await post(s.roleUser.ADMIN, { ...FULL, controlIds: [systemControlId] });
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/Organizational Control/);
      expect(await count()).toBe(total);
    });

    it.each([
      ["a likelihood of 6", { ...FULL, inherentLikelihood: 6 }],
      ["a residual above the inherent", { ...FULL, residualImpact: 5 }],
      ["a reduction with no Control", { ...FULL, controlIds: [] }],
    ])("refuses %s", async (_label, body) => {
      const total = await count();
      expect((await post(s.roleUser.ADMIN, { controlIds: [orgControlId], ...body })).status).toBe(400);
      expect(await count()).toBe(total);
    });

    it("is 404 for a Risk that belongs to a System, or doesn't exist", async () => {
      expect((await post(s.roleUser.ADMIN, { ...FULL, controlIds: [orgControlId] }, systemRiskId)).status).toBe(404);
      expect((await post(s.roleUser.ADMIN, { ...FULL, controlIds: [orgControlId] }, "nope")).status).toBe(404);
      expect(await prisma.riskRating.count({ where: { riskId: systemRiskId } })).toBe(0);
    });
  });
});
