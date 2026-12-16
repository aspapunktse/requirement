import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { completeEvidenceRenewalRequest, EvidenceRenewalRequestError, openDueEvidenceRenewals } from "@/lib/evidence-renewal-schedule";
import { disableRenewal, loadRenewalView } from "@/lib/evidence-renewal";
import { getEvidenceRenewalTasks } from "@/lib/evidence-renewal-tasks";
import { parseDate } from "@/lib/vendor-review-rules";

/**
 * The Evidence renewal schedule (#577): the daily job opens one request 30 days before the due date, however often or however
 * concurrently it runs, for both target kinds; the due date follows the Evidence's expiry (explicit expiry over the Control's
 * validity, the earliest wins), the first due date or the cadence; a late completion moves a cadence on to a future date with no
 * catch-up; disabling ends the open request; the owner gets a My tasks row with the original due date. Own fixtures (CI's DB is
 * migrated, not seeded), removed in `afterAll`.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;
const users: Record<string, string> = {};
let facetId: string;
let systemId: string;
let closedSystemId: string;
let controlId: string; // PER_SYSTEM, validity 12 months
let orgControlId: string; // ORGANIZATIONAL, validity 12 months, owned by `ctlOwner`
const d = (text: string) => parseDate(text)!;
const at = (text: string) => new Date(`${text}T02:00:00Z`);

beforeAll(async () => {
  for (const [key, role] of [["cm", "COMPLIANCE_MANAGER"], ["cm2", "COMPLIANCE_MANAGER"], ["owner", "SYSTEM_OWNER"], ["ctlOwner", "SYSTEM_OWNER"], ["other", "SYSTEM_OWNER"]] as [string, UserRole][]) {
    users[key] = (await prisma.user.create({ data: { email: `test-577-${key}-${SUFFIX}@example.com`, name: `Test 577 ${key}`, role } })).id;
  }
  facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 577 Facet ${SUFFIX}` } })).id;
  const mk = async (name: string, extra: object = {}) =>
    (await prisma.system.create({ data: { name: `Test 577 ${name} ${SUFFIX}`, ownerId: users.owner, status: "DRAFT", deploymentFacets: { connect: [{ id: facetId }] }, ...extra } })).id;
  systemId = await mk("System");
  closedSystemId = await mk("Closed", { status: "REJECTED", evaluationClosedAt: new Date() });
  controlId = (
    await prisma.control.create({
      data: { code: `RS-${SUFFIX}`, title: "Schedule Control", description: "d", category: "Security", applicability: "PER_SYSTEM", evidenceValidityMonths: 12, deploymentFacets: { connect: [{ id: facetId }] } },
    })
  ).id;
  await mapControlsToBase([controlId]);
  orgControlId = (
    await prisma.control.create({
      data: { code: `RSO-${SUFFIX}`, title: "Schedule Org Control", description: "d", category: "Governance", applicability: "ORGANIZATIONAL", ownerId: users.ctlOwner, evidenceValidityMonths: 12 },
    })
  ).id;
});

afterAll(async () => {
  await cleanupFixtureRequirements(); // before the Controls
  await prisma.evidenceRenewalSetup.deleteMany({ where: { OR: [{ controlAssessment: { systemId: { in: [systemId, closedSystemId] } } }, { implementation: { controlId: orgControlId } }] } });
  await prisma.controlAssessment.deleteMany({ where: { systemId: { in: [systemId, closedSystemId] } } });
  await prisma.system.deleteMany({ where: { id: { in: [systemId, closedSystemId] } } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: orgControlId } });
  await prisma.control.deleteMany({ where: { id: { in: [controlId, orgControlId] } } });
  await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

type Kind = "system" | "organization";
type SetupOver = { mode?: "EXPIRY" | "CADENCE"; cadenceMonths?: number | null; firstDueDate?: string; enabled?: boolean; sid?: string };
const run = (now: Date, setupId: string) => openDueEvidenceRenewals(now, { setupIds: [setupId] });
const requests = (setupId: string) => prisma.evidenceRenewalRequest.findMany({ where: { setupId }, orderBy: [{ dueDate: "asc" }, { openedAt: "asc" }] });

/** A fresh target and setup of `kind`: the previous one is removed so every test starts clean. */
async function makeSetup(kind: Kind, over: SetupOver = {}) {
  const base = {
    enabled: over.enabled ?? true,
    reviewerId: users.cm,
    mode: over.mode ?? "EXPIRY",
    cadenceMonths: over.mode === "CADENCE" ? (over.cadenceMonths ?? 3) : null,
    firstDueDate: d(over.firstDueDate ?? "2027-06-01"),
  } as const;
  const sid = over.sid ?? systemId;
  if (kind === "system") {
    await prisma.controlAssessment.deleteMany({ where: { systemId: sid, controlId } });
    const assessment = await prisma.controlAssessment.create({ data: { systemId: sid, controlId } });
    const setup = await prisma.evidenceRenewalSetup.create({ data: { ...base, controlAssessmentId: assessment.id } });
    return { setupId: setup.id, targetId: assessment.id };
  }
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: orgControlId } });
  const implementation = await prisma.organizationControlImplementation.create({ data: { controlId: orgControlId } });
  const setup = await prisma.evidenceRenewalSetup.create({ data: { ...base, organizationControlImplementationId: implementation.id } });
  return { setupId: setup.id, targetId: implementation.id };
}

async function addEvidence(kind: Kind, targetId: string, collected: string, expires: string | null = null) {
  const data = { url: "https://example.com/e", title: "Evidence", collectedAt: d(collected), expiresAt: expires ? d(expires) : null };
  if (kind === "system") await prisma.evidenceItem.create({ data: { ...data, kind: "LINK", controlAssessmentId: targetId } });
  else await prisma.organizationEvidenceItem.create({ data: { ...data, organizationControlImplementationId: targetId } });
}

describe.each<[Kind, string]>([
  ["system", "a System's Control Assessment"],
  ["organization", "an Organization Control Implementation"],
])("the schedule of %s (#577)", { timeout: 60_000 }, (kind) => {
  it("opens exactly one request on day 30 before the first due date, not on day 31, and nothing more on a rerun or a concurrent run", async () => {
    const { setupId } = await makeSetup(kind, { firstDueDate: "2027-03-31" });
    expect((await run(at("2027-02-28"), setupId)).opened).toBe(0); // 31 days before
    expect(await requests(setupId)).toHaveLength(0);

    expect((await run(at("2027-03-01"), setupId)).opened).toBe(1); // 30 days before
    const [request] = await requests(setupId);
    expect(request).toMatchObject({ state: "OPEN", dueDate: d("2027-03-31"), endedAt: null, endReason: null });

    const again = await run(at("2027-03-02"), setupId);
    expect(again).toMatchObject({ setups: 0, opened: 0, failed: 0 }); // a setup with a request open is not even a candidate
    const history = await prisma.evidenceRenewalHistory.findMany({ where: { setupId, kind: "REQUEST_OPENED" } });
    expect(history).toHaveLength(1);
    expect(history[0].detail).toContain("31 Mar 2027");

    // Four runs at once on a target with no request yet: one request, the others see it or hit the unique index.
    const second = await makeSetup(kind, { firstDueDate: "2027-03-31" });
    const summaries = await Promise.all([1, 2, 3, 4].map(() => run(at("2027-03-05"), second.setupId)));
    expect(summaries.reduce((sum, s) => sum + s.opened, 0)).toBe(1);
    expect(summaries.every((s) => s.failed === 0)).toBe(true);
    expect(await requests(second.setupId)).toHaveLength(1);
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId: second.setupId, kind: "REQUEST_OPENED" } })).toBe(1);
  });

  it("uses the first due date until the target has Evidence with an expiry, then the Evidence's validity", async () => {
    const { setupId, targetId } = await makeSetup(kind, { firstDueDate: "2027-06-01" });
    await addEvidence(kind, targetId, "2026-10-15"); // collected 15 Oct 2026, valid 12 months: expires 15 Oct 2027
    await run(at("2027-09-20"), setupId);
    expect(await requests(setupId)).toHaveLength(1);
    expect((await requests(setupId))[0].dueDate).toEqual(d("2027-10-15"));
    const none = await makeSetup(kind, { firstDueDate: "2027-06-01" });
    await run(at("2027-05-10"), none.setupId);
    expect((await requests(none.setupId))[0].dueDate).toEqual(d("2027-06-01"));
  });

  it("lets an explicit expiry override the Control's validity period, and takes the earliest of several items", async () => {
    const { setupId, targetId } = await makeSetup(kind);
    await addEvidence(kind, targetId, "2026-10-15", "2028-01-10"); // explicit, later than the validity rule would give
    await addEvidence(kind, targetId, "2026-11-01"); // validity: 1 Nov 2027
    await addEvidence(kind, targetId, "2026-11-02", "2027-02-02"); // explicit and earliest
    await run(at("2027-01-03"), setupId); // 30 days before 2 Feb
    expect((await requests(setupId)).map((r) => r.dueDate)).toEqual([d("2027-02-02")]);

    const only = await makeSetup(kind);
    await addEvidence(kind, only.targetId, "2026-10-15", "2030-01-10"); // overrides the 12 months: nothing due in 2027
    expect((await run(at("2027-10-20"), only.setupId)).opened).toBe(0);
    expect(await requests(only.setupId)).toHaveLength(0);
  });

  it("follows a cadence from the first due date, and a late completion moves it to a future date with no catch-up requests", async () => {
    const { setupId } = await makeSetup(kind, { mode: "CADENCE", cadenceMonths: 3, firstDueDate: "2027-01-31" });
    await run(at("2027-01-05"), setupId);
    const [first] = await requests(setupId);
    expect(first.dueDate).toEqual(d("2027-01-31"));

    // Overdue and still open: the job leaves it alone for months.
    expect(await run(at("2027-06-01"), setupId)).toMatchObject({ setups: 0, opened: 0 });
    expect((await requests(setupId)).map((r) => r.state)).toEqual(["OPEN"]);

    const result = await prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, first.id, at("2027-09-15")));
    expect(result.nextDueDate).toEqual(d("2027-10-31")); // the first cadence date after 15 Sep: Apr, Jul, Oct were skipped
    const done = await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: first.id } });
    expect(done).toMatchObject({ state: "ACCEPTED", dueDate: d("2027-01-31") });
    expect(done.acceptedAt).toEqual(at("2027-09-15"));
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId, kind: "REQUEST_ACCEPTED" } })).toBe(1);

    // The next run opens only that one request, and not before 30 days ahead of it.
    expect((await run(at("2027-09-16"), setupId)).opened).toBe(0);
    expect((await run(at("2027-10-01"), setupId)).opened).toBe(1);
    expect((await requests(setupId)).map((r) => [r.state, r.dueDate.toISOString().slice(0, 10)])).toEqual([
      ["ACCEPTED", "2027-01-31"],
      ["OPEN", "2027-10-31"],
    ]);
  });

  it("moves a cadence on, not back to the same date, when the request is completed early", async () => {
    const { setupId } = await makeSetup(kind, { mode: "CADENCE", cadenceMonths: 6, firstDueDate: "2027-06-30" });
    await run(at("2027-06-01"), setupId);
    const [request] = await requests(setupId);
    const result = await prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, request.id, at("2027-06-02")));
    expect(result.nextDueDate).toEqual(d("2027-12-30"));
    await run(at("2027-12-01"), setupId);
    expect((await requests(setupId)).map((r) => r.dueDate.toISOString().slice(0, 10))).toEqual(["2027-06-30", "2027-12-30"]);
  });

  it("makes no request for a disabled setup, and the database refuses a second non-final request", async () => {
    const off = await makeSetup(kind, { enabled: false, firstDueDate: "2026-01-01" });
    expect((await run(at("2027-01-01"), off.setupId)).setups).toBe(0);
    expect(await requests(off.setupId)).toHaveLength(0);

    const { setupId } = await makeSetup(kind, { firstDueDate: "2027-03-31" });
    await run(at("2027-03-10"), setupId);
    await expect(prisma.evidenceRenewalRequest.create({ data: { setupId, dueDate: d("2027-09-30") } })).rejects.toMatchObject({ code: "P2002" });
    // A final one beside the open one is fine.
    await prisma.evidenceRenewalRequest.create({ data: { setupId, dueDate: d("2026-09-30"), state: "ENDED", endedAt: new Date(), endReason: "old" } });
    expect(await requests(setupId)).toHaveLength(2);
  });

  it("changes no status of the target and writes no Change Event", async () => {
    const { setupId, targetId } = await makeSetup(kind, { firstDueDate: "2027-03-31" });
    const before = kind === "system" ? await prisma.controlAssessment.findUniqueOrThrow({ where: { id: targetId } }) : await prisma.organizationControlImplementation.findUniqueOrThrow({ where: { id: targetId } });
    const events = await prisma.changeEvent.count({ where: { systemId } });
    await run(at("2027-03-10"), setupId);
    const after = kind === "system" ? await prisma.controlAssessment.findUniqueOrThrow({ where: { id: targetId } }) : await prisma.organizationControlImplementation.findUniqueOrThrow({ where: { id: targetId } });
    expect(after).toEqual(before);
    expect(await prisma.changeEvent.count({ where: { systemId } })).toBe(events);
  });

  it("is ended by disabling renewal, with the disable's reason, and a refused second disable changes nothing", async () => {
    const { setupId } = await makeSetup(kind, { firstDueDate: "2027-03-31" });
    await run(at("2027-03-10"), setupId);
    const target = kind === "system" ? ({ kind: "SYSTEM", systemId, controlId } as const) : ({ kind: "ORGANIZATION", controlId: orgControlId } as const);
    const result = await disableRenewal({ id: users.cm, role: "COMPLIANCE_MANAGER" }, target, "No longer needed");
    expect(result.status).toBe(200);
    const [ended] = await requests(setupId);
    expect(ended).toMatchObject({ state: "ENDED", dueDate: d("2027-03-31"), endReason: "No longer needed" });
    expect(ended.endedAt).not.toBeNull();
    const disabled = await prisma.evidenceRenewalHistory.findFirstOrThrow({ where: { setupId, kind: "DISABLED" } });
    expect(disabled.detail).toContain("ended the request due 31 Mar 2027");

    const before = { requests: await requests(setupId), history: await prisma.evidenceRenewalHistory.count({ where: { setupId } }) };
    const refused = await disableRenewal({ id: users.cm, role: "COMPLIANCE_MANAGER" }, target, "Again");
    expect(refused.status).toBe(409);
    expect(await requests(setupId)).toEqual(before.requests);
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId } })).toBe(before.history);
    // Nothing opens for a disabled setup.
    expect((await run(at("2028-01-01"), setupId)).opened).toBe(0);
  });

  it("shows the open request on the card's view, with Overdue derived from the date", async () => {
    const { setupId } = await makeSetup(kind, { firstDueDate: "2020-01-15" });
    await run(at("2020-01-02"), setupId);
    const target = kind === "system" ? ({ kind: "SYSTEM", systemId, controlId } as const) : ({ kind: "ORGANIZATION", controlId: orgControlId } as const);
    const loaded = await loadRenewalView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, target);
    expect(loaded.status === 200 && loaded.view.request).toMatchObject({ state: "OPEN", dueDate: "2020-01-15", overdue: true, revisions: [] });
  });
});

describe("completing a request (#577)", { timeout: 60_000 }, () => {
  it("refuses a request that is missing or already final, writing nothing", async () => {
    const { setupId } = await makeSetup("system", { mode: "CADENCE", cadenceMonths: 3, firstDueDate: "2027-03-31" });
    await run(at("2027-03-10"), setupId);
    const [request] = await requests(setupId);
    await prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, request.id, at("2027-03-11")));
    const before = { requests: await requests(setupId), history: await prisma.evidenceRenewalHistory.count({ where: { setupId } }) };
    await expect(prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, request.id, at("2027-03-12")))).rejects.toBeInstanceOf(EvidenceRenewalRequestError);
    await expect(prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, "nope", at("2027-03-12")))).rejects.toBeInstanceOf(EvidenceRenewalRequestError);
    expect(await requests(setupId)).toEqual(before.requests);
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId } })).toBe(before.history);
  });

  it("returns no next date for an expiry-driven setup, and opens nothing more for the date it covered", async () => {
    const { setupId, targetId } = await makeSetup("system");
    await addEvidence("system", targetId, "2026-10-15", "2027-02-02");
    await run(at("2027-01-10"), setupId);
    const [request] = await requests(setupId);
    const result = await prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, request.id, at("2027-01-20")));
    expect(result.nextDueDate).toBeNull();
    expect((await run(at("2027-01-21"), setupId)).opened).toBe(0);
    // The accepted Evidence (a later expiry) drives the next one.
    await addEvidence("system", targetId, "2027-01-20", "2028-01-20");
    expect((await run(at("2027-01-22"), setupId)).opened).toBe(0); // the earliest is still the old 2 Feb item, already covered: slice 3's required marking narrows this
  });
});

describe("targets the job skips (#577)", { timeout: 60_000 }, () => {
  it("makes no request on a closed System", async () => {
    const { setupId } = await makeSetup("system", { firstDueDate: "2026-01-01", sid: closedSystemId });
    expect((await run(at("2027-01-01"), setupId)).opened).toBe(0);
    expect(await requests(setupId)).toHaveLength(0);
  });
});

describe("the owner's My tasks row (#577)", { timeout: 60_000 }, () => {
  it("shows 'Evidence renewal due' to the System owner with the original due date, flagged overdue after it, linked to the card", async () => {
    const { setupId } = await makeSetup("system", { firstDueDate: "2027-03-31" });
    await run(at("2027-03-10"), setupId);
    const rowsOf = async (key: string, now: Date) =>
      (await getEvidenceRenewalTasks({ id: users[key], role: key === "cm" ? "COMPLIANCE_MANAGER" : "SYSTEM_OWNER" }, now)).filter((row) => row.title.includes(`RS-${SUFFIX}`) && row.status === "Evidence renewal due");
    const [row] = await rowsOf("owner", at("2027-03-10"));
    expect(row).toMatchObject({ kind: "Evidence renewal", status: "Evidence renewal due", tone: "warn", href: `/systems/${systemId}#controls/RS-${SUFFIX}` });
    expect(row.subtitle).toContain("31 Mar 2027");
    expect(row.subtitle).not.toContain("Overdue");

    const [late] = await rowsOf("owner", at("2027-05-01"));
    expect(late.subtitle).toContain("31 Mar 2027"); // still the original due date
    expect(late.subtitle).toContain("Overdue");
    expect(late.tone).toBe("danger");

    expect(await rowsOf("other", at("2027-03-10"))).toHaveLength(0);
    expect(await rowsOf("cm", at("2027-03-10"))).toHaveLength(0); // the reviewer gets no owner row

    await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.other } }); // the owner changes: the work moves
    expect(await rowsOf("owner", at("2027-03-10"))).toHaveLength(0);
    expect(await rowsOf("other", at("2027-03-10"))).toHaveLength(1);
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.owner } });

    await prisma.evidenceRenewalRequest.updateMany({ where: { setupId }, data: { state: "ENDED", endedAt: new Date(), endReason: "x" } });
    expect(await rowsOf("owner", at("2027-03-10"))).toHaveLength(0);
  });

  it("shows it to the Control Owner of an Organization target, linked to the Renewal card, and not on a disabled setup", async () => {
    const { setupId } = await makeSetup("organization", { firstDueDate: "2027-03-31" });
    await run(at("2027-03-10"), setupId);
    const rowsOf = async (key: string) => (await getEvidenceRenewalTasks({ id: users[key], role: "SYSTEM_OWNER" }, at("2027-03-10"))).filter((row) => row.title.includes(`RSO-${SUFFIX}`) && row.status === "Evidence renewal due");
    const [row] = await rowsOf("ctlOwner");
    expect(row.href).toBe(`/organization/controls#control-${orgControlId}/renewal`);
    expect(row.subtitle).toContain("31 Mar 2027");
    expect(await rowsOf("owner")).toHaveLength(0);

    await disableRenewal({ id: users.cm, role: "COMPLIANCE_MANAGER" }, { kind: "ORGANIZATION", controlId: orgControlId }, "off");
    expect(await rowsOf("ctlOwner")).toHaveLength(0);
  });
});
