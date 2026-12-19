import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { WaiverApprovalStatus } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs, setupProviderFixtures } from "@/test/provider-fixtures";
import { createFixtureFramework, mapControlsToFramework } from "@/test/framework-fixtures";
import { getComplianceForSystems } from "@/lib/compliance";
import { loadBoundaryStatement } from "@/lib/boundary-statement";
import { loadWaiverQueue } from "@/lib/waiver-approval-queue";
import { loadCoverageView } from "@/app/frameworks/[id]/coverage/coverage-data";
import { GET as getQueue } from "../route";

/**
 * The Waiver Approval queue and the reports beside it (#606, slice 4 of #550), against real Postgres with `Test 606 …` fixtures only
 * (CI's database is migrated, not seeded): who the queue shows what, what the Statement of Applicability of a Compliance Boundary and
 * the Framework page report, and that neither moves a score. A System in the APPROVED status is counted in a Boundary but is not
 * visible to a System Owner who doesn't own it, so it stands for a System the reader may not read.
 */

const f = setupProviderFixtures("606");
const day = (offset: number) => new Date(Date.now() + offset * 86_400_000).toISOString().slice(0, 10);
const boundaryIds: string[] = [];
const frameworkIds: string[] = [];
let strictFrameworkId = "";
let lenientFrameworkId = "";

beforeAll(async () => {
  strictFrameworkId = (await createFixtureFramework("606-strict", { strict: true })).id;
  lenientFrameworkId = (await createFixtureFramework("606-lenient")).id;
  frameworkIds.push(strictFrameworkId, lenientFrameworkId);
  await mapControlsToFramework(strictFrameworkId, [f.controls.perSystem.id, f.controls.both.id]);
  await mapControlsToFramework(lenientFrameworkId, [f.controls.perSystem.id, f.controls.both.id]);
});

afterAll(async () => {
  await prisma.complianceBoundary.deleteMany({ where: { id: { in: boundaryIds } } });
  await prisma.waiverApproval.deleteMany({ where: { systemId: { in: f.systemIds } } });
});

async function record(systemId: string, controlId: string, status: WaiverApprovalStatus, extra: { expiresInDays?: number; renewsId?: string } = {}) {
  const decided = status !== "PENDING" && status !== "WITHDRAWN";
  return prisma.waiverApproval.create({
    data: {
      systemId,
      controlId,
      status,
      requestedById: f.users.owner,
      rationale: "Test 606 rationale",
      residualExposure: "Test 606 exposure",
      requestedExpiry: new Date(day(extra.expiresInDays ?? 30)),
      compensatingExplanation: "Test 606 explanation",
      renewsId: extra.renewsId,
      ...(decided && { decidedById: f.users.riskOwner, decidedAt: new Date(), decisionReason: "Test 606 reason" }),
      ...(status === "APPROVED" && { expiresOn: new Date(day(extra.expiresInDays ?? 30)) }),
      ...(status === "WITHDRAWN" && { endedById: f.users.owner, endedAt: new Date(), endReason: "Test 606 withdrawn" }),
    },
  });
}

const queueAs = async (userId: string | null) => getQueue(requestAs("/api/waiver-approvals", userId, "GET"));
const asUser = async (key: keyof typeof f.users) => {
  const row = await prisma.user.findUniqueOrThrow({ where: { id: f.users[key] }, select: { id: true, role: true } });
  return row;
};

describe("GET /api/waiver-approvals: the queue", () => {
  it("answers 401 to nobody and changes nothing", async () => {
    expect((await queueAs(null)).status).toBe(401);
  });

  it("shows a Risk Owner every fixture record with the state derived for today, and a Waived Control with no approval", async () => {
    const systemId = await f.makeSystem();
    const current = await record(systemId, f.controls.perSystem.id, "APPROVED", { expiresInDays: 10 });
    const expired = await record(systemId, f.controls.both.id, "APPROVED", { expiresInDays: -3 });
    const waived = await f.makeSystem();
    await f.assess(waived, f.controls.perSystem.id, "WAIVED");
    // Waived on a Control that doesn't apply to the System (a stale Assessment) is not a Waived Control to ask an approval for.
    const noFacet = await f.makeSystem({ facets: [f.facets.live] });
    await f.assess(noFacet, f.controls.elsewhere.id, "WAIVED");
    // Waived and expired: has an approval record, so it isn't "no approval".
    await f.assess(systemId, f.controls.both.id, "WAIVED");

    const response = await queueAs(f.users.riskOwner);
    expect(response.status).toBe(200);
    const body = await response.json();
    const states = Object.fromEntries(body.approvals.filter((a: { system: { id: string } }) => a.system.id === systemId).map((a: { id: string; state: string }) => [a.id, a.state]));
    expect(states).toEqual({ [current.id]: "APPROVED", [expired.id]: "EXPIRED" });
    expect(body.today).toBe(day(0));
    const bare = body.noApproval.map((item: { system: { id: string }; control: { id: string } }) => `${item.system.id}:${item.control.id}`);
    expect(bare).toContain(`${waived}:${f.controls.perSystem.id}`);
    expect(bare).not.toContain(`${noFacet}:${f.controls.elsewhere.id}`);
    expect(bare).not.toContain(`${systemId}:${f.controls.both.id}`);
  });

  it("narrows an owner to their own Systems and gives a reader of nothing an empty queue, with no name or count leaking", async () => {
    const hidden = await f.makeSystem({ name: "Test 606 Hidden System" });
    await prisma.system.update({ where: { id: hidden }, data: { status: "APPROVED" } });
    const hiddenApproval = await record(hidden, f.controls.perSystem.id, "PENDING");
    await f.assess(hidden, f.controls.both.id, "WAIVED");

    for (const [userId, sees] of [[f.users.owner, true], [f.users.riskOwner, true], [f.users.admin, true], [f.users.otherOwner, false], [f.users.viewer, false], [f.users.businessRiskOwner, false]] as const) {
      const text = await (await queueAs(userId)).text();
      const body = JSON.parse(text);
      expect(body.approvals.some((a: { id: string }) => a.id === hiddenApproval.id), String(userId)).toBe(sees);
      expect(body.noApproval.some((item: { system: { id: string } }) => item.system.id === hidden), String(userId)).toBe(sees);
      if (!sees) expect(text).not.toContain("Test 606 Hidden System");
    }
  });

  it("reads through loadWaiverQueue the same as the route, offering the owner a request and nobody else", async () => {
    const systemId = await f.makeSystem();
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    const mine = await loadWaiverQueue(await asUser("owner"));
    expect(mine.noApproval.find((item) => item.system.id === systemId)?.canRequest).toBe(true);
    const risk = await loadWaiverQueue(await asUser("riskOwner"));
    expect(risk.noApproval.find((item) => item.system.id === systemId)?.canRequest).toBe(false);
  });
});

describe("the Statement of Applicability and the Framework page report the Waiver Approvals", () => {
  async function boundary(systemIds: string[]) {
    const created = await prisma.complianceBoundary.create({
      data: { name: `Test 606 Boundary ${f.suffix}-${boundaryIds.length}`, frameworks: { create: [{ frameworkId: lenientFrameworkId }] }, systems: { create: systemIds.map((systemId) => ({ systemId })) } },
    });
    boundaryIds.push(created.id);
    return created.id;
  }

  it("lists the state per Control on each counted System the reader may see, and the counts, hiding the rest", async () => {
    const visible = await f.makeSystem();
    const hidden = await f.makeSystem();
    await prisma.system.update({ where: { id: hidden }, data: { status: "APPROVED" } });
    await record(visible, f.controls.perSystem.id, "APPROVED", { expiresInDays: 12 });
    await record(visible, f.controls.both.id, "PENDING");
    const legacy = await f.makeSystem();
    await f.assess(legacy, f.controls.perSystem.id, "WAIVED");
    await record(hidden, f.controls.perSystem.id, "APPROVED", { expiresInDays: 20 });
    await record(hidden, f.controls.both.id, "APPROVED", { expiresInDays: -2 });
    const boundaryId = await boundary([visible, hidden, legacy]);

    const asOwner = (await loadBoundaryStatement(boundaryId, { id: f.users.owner, role: "SYSTEM_OWNER" }))!;
    expect(asOwner.countedSystems).toHaveLength(3);
    const section = asOwner.sections[0];
    // The owner owns all three, so everything is visible and counted.
    expect(section.waiverCounts).toEqual({ pending: 1, current: 2, expired: 1 });
    const entries = section.rows.flatMap((row) => row.waivers);
    const visibleIndex = asOwner.systems.findIndex((s) => s.id === visible);
    const legacyIndex = asOwner.systems.findIndex((s) => s.id === legacy);
    expect(entries).toContainEqual(expect.objectContaining({ systemIndex: visibleIndex, controlCode: f.controls.perSystem.code, state: "APPROVED", expiresOn: day(12) }));
    expect(entries).toContainEqual(expect.objectContaining({ systemIndex: visibleIndex, controlCode: f.controls.both.code, state: "PENDING" }));
    expect(entries).toContainEqual(expect.objectContaining({ systemIndex: legacyIndex, controlCode: f.controls.perSystem.code, state: "NONE", expiresOn: null, approvalId: null }));

    // Another System Owner can't read the APPROVED System: its records are neither listed nor counted.
    const asOther = (await loadBoundaryStatement(boundaryId, { id: f.users.otherOwner, role: "SYSTEM_OWNER" }))!;
    expect(asOther.systems.map((s) => s.id)).not.toContain(hidden);
    expect(asOther.sections[0].waiverCounts).toEqual({ pending: 1, current: 1, expired: 0 });
    expect(JSON.stringify(asOther.sections[0].rows.map((row) => row.waivers))).not.toContain(hidden);
    // A Risk Owner reads every System.
    const asRisk = (await loadBoundaryStatement(boundaryId, { id: f.users.riskOwner, role: "RISK_OWNER" }))!;
    expect(asRisk.sections[0].waiverCounts).toEqual({ pending: 1, current: 2, expired: 1 });
  });

  it.each([
    ["a lenient Framework", () => lenientFrameworkId],
    ["a strict Framework", () => strictFrameworkId],
  ])("changes no compliance figure on %s: the same scores with and without Waiver Approvals", async (_label, frameworkOf) => {
    const frameworkId = frameworkOf();
    const systemId = await f.makeSystem();
    await prisma.system.update({ where: { id: systemId }, data: { frameworkScopes: { connect: [{ id: frameworkId }] } } });
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    await f.assess(systemId, f.controls.both.id, "FULFILLED");
    const boundaryId = await boundary([systemId]);
    // Only this Framework in the Boundary, for the section percentage.
    await prisma.complianceBoundaryFramework.deleteMany({ where: { boundaryId } });
    await prisma.complianceBoundaryFramework.create({ data: { boundaryId, frameworkId } });
    const user = { id: f.users.riskOwner, role: "RISK_OWNER" as const };

    const figures = async () => {
      const statement = (await loadBoundaryStatement(boundaryId, user))!;
      const section = statement.sections.find((s) => s.framework.id === frameworkId)!;
      return {
        compliance: (await getComplianceForSystems({ id: systemId }, { frameworkId })).bySystem,
        percentage: section.percentage,
        met: section.met,
        applicable: section.applicable,
        statuses: section.rows.map((row) => [row.code, row.worstStatus]),
        assessments: await prisma.controlAssessment.findMany({ where: { systemId }, orderBy: { controlId: "asc" } }),
      };
    };
    const before = await figures();
    expect(before.compliance[0].applicable).toBeGreaterThan(0);
    expect(before.applicable).toBeGreaterThan(0);
    await record(systemId, f.controls.perSystem.id, "APPROVED", { expiresInDays: 5 });
    const withCurrent = await figures();
    expect(withCurrent).toEqual(before);
    await prisma.waiverApproval.updateMany({ where: { systemId }, data: { expiresOn: new Date(day(-4)) } });
    expect(await figures()).toEqual(before);
    const statement = (await loadBoundaryStatement(boundaryId, user))!;
    expect(statement.sections.find((s) => s.framework.id === frameworkId)!.waiverCounts).toEqual({ pending: 0, current: 0, expired: 1 });
  });

  it("counts pending, current and expired on the Framework page over the Systems the reader may see that have it in scope, never in coverage", async () => {
    const framework = await createFixtureFramework("606-page");
    frameworkIds.push(framework.id);
    const requirementId = await mapControlsToFramework(framework.id, [f.controls.perSystem.id, f.controls.both.id]);
    const inScope = await f.makeSystem();
    const outOfScope = await f.makeSystem();
    await prisma.system.update({ where: { id: inScope }, data: { frameworkScopes: { connect: [{ id: framework.id }] } } });
    const hiddenInScope = await f.makeSystem();
    await prisma.system.update({ where: { id: hiddenInScope }, data: { status: "APPROVED", frameworkScopes: { connect: [{ id: framework.id }] } } });
    await record(inScope, f.controls.perSystem.id, "APPROVED", { expiresInDays: 9 });
    await record(inScope, f.controls.both.id, "PENDING");
    await record(outOfScope, f.controls.perSystem.id, "APPROVED", { expiresInDays: 9 });
    await record(hiddenInScope, f.controls.perSystem.id, "APPROVED", { expiresInDays: -1 });

    const viewOf = (id: string, role: "RISK_OWNER" | "SYSTEM_OWNER") => loadCoverageView({ id, role }, framework.id, null);
    // The fixture Systems are in the fixture Framework's scope only through the one they declare, so only `inScope` and `hiddenInScope` count.
    // `outOfScope` declares the provider-fixture Framework only. Other test files' Systems have no records on these fixture Controls.
    const risk = (await viewOf(f.users.riskOwner, "RISK_OWNER"))!;
    expect(risk.framework.waiverCounts).toEqual({ pending: 1, current: 1, expired: 1 });
    const other = (await viewOf(f.users.otherOwner, "SYSTEM_OWNER"))!;
    expect(other.framework.waiverCounts).toEqual({ pending: 1, current: 1, expired: 0 });
    expect(risk.requirements.find((row) => row.id === requirementId)!.state).toBe(other.requirements.find((row) => row.id === requirementId)!.state);
    // Waiver Approvals aren't part of the coverage: removing them changes nothing in the rows.
    const before = JSON.stringify(risk.requirements);
    await prisma.waiverApproval.deleteMany({ where: { systemId: { in: [inScope, outOfScope, hiddenInScope] } } });
    const after = (await viewOf(f.users.riskOwner, "RISK_OWNER"))!;
    expect(JSON.stringify(after.requirements)).toBe(before);
    expect(after.framework.waiverCounts).toEqual({ pending: 0, current: 0, expired: 0 });
  });
});
