import { afterAll, afterEach, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs, setupProviderFixtures } from "@/test/provider-fixtures";
import { getComplianceForSystems } from "@/lib/compliance";
import { getVisibleSystem } from "@/lib/system-visibility";
import { decideWaiverApproval, getWaiverApproval, getWaiverRequestOptions, listWaiverApprovals, requestWaiverApproval } from "@/lib/waiver-approvals";
import { getWaiverApprovalTasks, getWaiverExpiryTasks } from "@/lib/waiver-approval-tasks";
import { roleView } from "@/app/home/role-view";
import { POST as requestApproval } from "@/app/api/systems/[id]/waiver-approvals/route";
import { POST as decide } from "../[id]/decision/route";

/**
 * Waiver Approvals, term, renewal and expiry reminder (#604, slice 2 of #550). The time boundaries are frozen two ways: the lib calls
 * take `now`, and a few route calls run under a faked clock. Fixtures only (CI's database is migrated, not seeded).
 */

const f = setupProviderFixtures("604");
const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const DAY = 86_400_000;
const iso = (date: Date) => date.toISOString().slice(0, 10);
const T0 = new Date("2027-03-01T10:00:00.000Z");
const at = (base: Date, days: number, time = "T10:00:00.000Z") => new Date(`${iso(new Date(base.getTime() + days * DAY))}${time}`);
const dayAt = (base: Date, days: number) => iso(new Date(base.getTime() + days * DAY));

const owner = () => ({ id: f.users.owner, role: "SYSTEM_OWNER" as UserRole });
const riskOwner = () => ({ id: f.users.riskOwner, role: "RISK_OWNER" as UserRole });
const admin = () => ({ id: f.users.admin, role: "ADMIN" as UserRole });

const input = (overrides: Record<string, unknown> = {}) =>
  ({
    controlId: f.controls.perSystem.id,
    rationale: "The vendor patch ships next quarter",
    residualExposure: "Unpatched service reachable from the office network",
    requestedExpiry: dayAt(T0, 60),
    compensatingControlIds: [f.controls.both.id],
    ...overrides,
  }) as never;

async function ask(systemId: string, now: Date, overrides: Record<string, unknown> = {}, actor = owner()) {
  const system = await getVisibleSystem(actor, systemId);
  return requestWaiverApproval(actor, system!, input(overrides), now);
}
async function askOk(systemId: string, now: Date, overrides: Record<string, unknown> = {}) {
  const result = await ask(systemId, now, overrides);
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return (result as { ok: true; value: { id: string } }).value.id;
}
const decideAt = (id: string, systemId: string, now: Date, body: { decision: "APPROVE" | "REJECT"; reason?: string; expiresOn?: string | null; termReason?: string | null }, actor = riskOwner()) =>
  decideWaiverApproval(actor, id, systemId, { reason: "Adequate cover", ...body }, now);
async function approve(systemId: string, now: Date, overrides: Record<string, unknown> = {}, body: { expiresOn?: string | null; termReason?: string | null } = {}) {
  const id = await askOk(systemId, now, overrides);
  const result = await decideAt(id, systemId, now, { decision: "APPROVE", ...body });
  expect(result.ok, JSON.stringify(result)).toBe(true);
  return id;
}

const row = (id: string) => prisma.waiverApproval.findUniqueOrThrow({ where: { id } });
const rows = (systemId: string) => prisma.waiverApproval.findMany({ where: { systemId }, orderBy: { createdAt: "asc" } });
const expiryRows = async (userId: string, role: UserRole, now: Date, id?: string) => (await getWaiverExpiryTasks({ id: userId, role }, now)).filter((task) => (id ? task.id.startsWith(`${id}:`) : true));

afterAll(async () => {
  await prisma.waiverApproval.updateMany({ where: { systemId: { in: f.systemIds } }, data: { renewsId: null, supersededById: null } });
  await prisma.waiverApproval.deleteMany({ where: { systemId: { in: f.systemIds } } });
});
afterEach(() => vi.useRealTimers());

describe("the approved term", () => {
  it("runs through the requested expiry by default, and records a chosen earlier day with its reason", async () => {
    const systemId = await f.makeSystem();
    const plain = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 45) });
    expect(iso((await row(plain)).expiresOn!)).toBe(dayAt(T0, 45));
    expect((await row(plain)).termReason).toBeNull();

    const other = await f.makeSystem();
    const shortened = await approve(other, T0, { requestedExpiry: dayAt(T0, 45) }, { expiresOn: dayAt(T0, 20), termReason: "Patch window opens earlier" });
    expect(await row(shortened)).toMatchObject({ status: "APPROVED", termReason: "Patch window opens earlier", decidedById: f.users.riskOwner });
    expect(iso((await row(shortened)).expiresOn!)).toBe(dayAt(T0, 20));

    // Choosing the requested date itself isn't a shortening: no reason needed, none stored.
    const third = await f.makeSystem();
    const same = await approve(third, T0, { requestedExpiry: dayAt(T0, 45) }, { expiresOn: dayAt(T0, 45), termReason: "ignored" });
    expect(await row(same)).toMatchObject({ termReason: null });
  });

  it("allows a term of the decision day itself, and never beyond the requested expiry or 90 days from the decision", async () => {
    const systemId = await f.makeSystem();
    const id = await askOk(systemId, T0, { requestedExpiry: dayAt(T0, 90) });
    // Decided 10 days later: the requested date (T0 + 90) is within 90 days of the decision, so it still binds.
    const later = at(T0, 10);
    expect((await decideAt(id, systemId, later, { decision: "APPROVE" })).ok).toBe(true);
    expect(iso((await row(id)).expiresOn!)).toBe(dayAt(T0, 90));

    const sameDay = await f.makeSystem();
    const quick = await askOk(sameDay, T0, { requestedExpiry: dayAt(T0, 30) });
    expect((await decideAt(quick, sameDay, T0, { decision: "APPROVE", expiresOn: dayAt(T0, 0), termReason: "One day only" })).ok).toBe(true);
    expect(iso((await row(quick)).expiresOn!)).toBe(dayAt(T0, 0));
  });

  it("refuses a chosen date after the requested expiry, before the decision day, malformed, or without a reason, changing nothing", async () => {
    const systemId = await f.makeSystem();
    const id = await askOk(systemId, T0, { requestedExpiry: dayAt(T0, 30) });
    const decideWith = (body: Record<string, unknown>) => decideAt(id, systemId, at(T0, 5), { decision: "APPROVE", ...body } as never);
    for (const [label, body, pattern] of [
      ["after the requested expiry", { expiresOn: dayAt(T0, 31), termReason: "x" }, /after the requested expiry/],
      ["before the decision day", { expiresOn: dayAt(T0, 4), termReason: "x" }, /before the day of the decision/],
      ["not a date", { expiresOn: "soon", termReason: "x" }, /calendar date/],
      ["shortened without a reason", { expiresOn: dayAt(T0, 20) }, /reason is required/],
      ["shortened with a blank reason", { expiresOn: dayAt(T0, 20), termReason: "   " }, /reason is required/],
    ] as const) {
      const result = await decideWith(body);
      expect(result, label).toMatchObject({ ok: false, status: 400 });
      expect((result as { error: string }).error, label).toMatch(pattern);
    }
    expect(await row(id)).toMatchObject({ status: "PENDING", expiresOn: null, termReason: null, decidedById: null });
    // A rejection carries no term.
    expect(await decideAt(id, systemId, at(T0, 5), { decision: "REJECT", expiresOn: dayAt(T0, 20), termReason: "x" })).toMatchObject({ ok: false, status: 400 });
    expect(await row(id)).toMatchObject({ status: "PENDING" });
  });

  it("validates the term in the decision route's body with zod, and writes the term through it", async () => {
    const systemId = await f.makeSystem();
    const id = await askOk(systemId, new Date(), { requestedExpiry: dayAt(new Date(), 40) });
    const post = (body: unknown) => decide(requestAs(`/api/waiver-approvals/${id}/decision`, f.users.riskOwner, "POST", body), ctx(id));
    expect((await post({ decision: "APPROVE", reason: "ok", expiresOn: "2027-02-30", termReason: "x" })).status).toBe(400);
    expect((await post({ decision: "REJECT", reason: "no", expiresOn: dayAt(new Date(), 5) })).status).toBe(400);
    expect((await post({ decision: "APPROVE", reason: "ok", expiresOn: dayAt(new Date(), 5) })).status).toBe(400);
    expect((await post({ decision: "APPROVE", reason: "ok", expiresOn: dayAt(new Date(), 41), termReason: "x" })).status).toBe(400);
    expect(await row(id)).toMatchObject({ status: "PENDING" });
    expect((await post({ decision: "APPROVE", reason: "ok", expiresOn: dayAt(new Date(), 5), termReason: "Sooner" })).status).toBe(200);
    expect(await row(id)).toMatchObject({ status: "APPROVED", termReason: "Sooner" });
    expect(iso((await row(id)).expiresOn!)).toBe(dayAt(new Date(), 5));
  });

  it("is current through the last valid UTC day and expired from the next, resolved from the clock without any run", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 30) });
    const lastDay = dayAt(T0, 30);
    const stateAt = async (now: Date) => (await listWaiverApprovals(owner(), systemId, undefined, now)).find((item) => item.id === id)!.state;
    expect(await stateAt(new Date(`${lastDay}T00:00:00.000Z`))).toBe("APPROVED");
    expect(await stateAt(new Date(`${lastDay}T23:59:59.999Z`))).toBe("APPROVED");
    expect(await stateAt(new Date(`${dayAt(T0, 31)}T00:00:00.000Z`))).toBe("EXPIRED");
    expect((await getWaiverApproval(admin(), id, new Date(`${dayAt(T0, 31)}T00:00:00.000Z`)))!.state).toBe("EXPIRED");
    // The stored row never changes by itself.
    expect((await row(id)).status).toBe("APPROVED");

    // A fresh (non-renewal) request is refused through the last valid day and accepted the next UTC day.
    const lastMoment = new Date(`${lastDay}T23:59:59.000Z`);
    expect(await ask(systemId, lastMoment, { requestedExpiry: dayAt(T0, 50) })).toMatchObject({ ok: false, status: 409 });
    expect((await ask(systemId, new Date(`${dayAt(T0, 31)}T00:00:00.000Z`), { requestedExpiry: dayAt(T0, 50) })).ok).toBe(true);
  });

  it("resolves the boundary under a faked clock through the routes too", async () => {
    const systemId = await f.makeSystem();
    vi.useFakeTimers({ toFake: ["Date"] });
    vi.setSystemTime(T0);
    const created = await requestApproval(requestAs(`/api/systems/${systemId}/waiver-approvals`, f.users.owner, "POST", input({ requestedExpiry: dayAt(T0, 3) })), ctx(systemId));
    expect(created.status).toBe(201);
    const id = (await created.json()).waiverApproval.id as string;
    expect((await decide(requestAs(`/api/waiver-approvals/${id}/decision`, f.users.riskOwner, "POST", { decision: "APPROVE", reason: "ok" }), ctx(id))).status).toBe(200);
    vi.setSystemTime(new Date(`${dayAt(T0, 3)}T23:59:59.000Z`));
    const again = () => requestApproval(requestAs(`/api/systems/${systemId}/waiver-approvals`, f.users.owner, "POST", input({ requestedExpiry: dayAt(T0, 20) })), ctx(systemId));
    expect((await again()).status).toBe(409);
    vi.setSystemTime(new Date(`${dayAt(T0, 4)}T00:00:00.000Z`));
    expect((await again()).status).toBe(201);
  });

  it("refuses to approve once the requested expiry's last day has passed, but approves on that day", async () => {
    const systemId = await f.makeSystem();
    const id = await askOk(systemId, T0, { requestedExpiry: dayAt(T0, 2) });
    expect(await decideAt(id, systemId, new Date(`${dayAt(T0, 3)}T00:00:00.000Z`), { decision: "APPROVE" })).toMatchObject({ ok: false, status: 409 });
    expect((await decideAt(id, systemId, new Date(`${dayAt(T0, 2)}T23:59:59.000Z`), { decision: "APPROVE" })).ok).toBe(true);
    expect(iso((await row(id)).expiresOn!)).toBe(dayAt(T0, 2));
  });
});

describe("renewal", () => {
  it("lets the current owner renew a current approval: a new pending row linked to it, the earlier term untouched", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const before = await row(first);
    const renewal = await askOk(systemId, at(T0, 20), { renewsId: first, requestedExpiry: dayAt(T0, 80) });
    expect(await row(renewal)).toMatchObject({ status: "PENDING", renewsId: first, requestedById: f.users.owner });
    expect(await row(first)).toMatchObject({ status: "APPROVED", supersededById: null });
    expect((await row(first)).expiresOn).toEqual(before.expiresOn);
    // While pending the earlier approval is still the current one.
    expect((await listWaiverApprovals(owner(), systemId, undefined, at(T0, 20))).find((item) => item.id === first)!.state).toBe("APPROVED");
    const detail = await getWaiverApproval(admin(), renewal, at(T0, 20));
    expect(detail).toMatchObject({ renewsId: first, maxExpiry: dayAt(T0, 80) });
  });

  it("refuses a renewal from anyone but the current owner, and one that doesn't name this Control's current approval", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const otherSystem = await f.makeSystem();
    const foreign = await approve(otherSystem, T0);
    const otherControl = await approve(systemId, T0, { controlId: f.controls.both.id, compensatingControlIds: [f.controls.perSystem.id] });
    const now = at(T0, 10);
    const before = await rows(systemId);
    expect(await ask(systemId, now, { renewsId: first }, admin())).toMatchObject({ ok: false, status: 403 });
    expect(await ask(systemId, now, { renewsId: first }, { id: f.users.riskOwner, role: "RISK_OWNER" })).toMatchObject({ ok: false, status: 403 });
    expect(await ask(systemId, now, { renewsId: foreign })).toMatchObject({ ok: false, status: 400 });
    expect(await ask(systemId, now, { renewsId: otherControl })).toMatchObject({ ok: false, status: 400 });
    expect(await ask(systemId, now, { renewsId: "nope" })).toMatchObject({ ok: false, status: 400 });
    // Without naming it, a request on a Control with a current approval is still refused.
    expect(await ask(systemId, now)).toMatchObject({ ok: false, status: 409 });
    expect(await rows(systemId)).toEqual(before);
  });

  it("refuses to renew an approval that has expired, a rejected or pending row, or on a closed System; a fresh request is the way after expiry", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 10) });
    expect(await ask(systemId, at(T0, 11), { renewsId: first })).toMatchObject({ ok: false, status: 409 });
    expect((await ask(systemId, at(T0, 11))).ok).toBe(true);

    const second = await f.makeSystem();
    const rejected = await askOk(second, T0);
    await decideAt(rejected, second, T0, { decision: "REJECT" });
    expect(await ask(second, T0, { renewsId: rejected })).toMatchObject({ ok: false, status: 409 });

    const closed = await f.makeSystem();
    const approved = await approve(closed, T0);
    await prisma.system.update({ where: { id: closed }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    expect(await ask(closed, at(T0, 1), { renewsId: approved })).toMatchObject({ ok: false, status: 409 });
    expect(await rows(closed)).toHaveLength(1);
  });

  it("allows one pending renewal per System and Control, also under concurrent requests", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const results = await Promise.all(Array.from({ length: 6 }, () => ask(systemId, at(T0, 5), { renewsId: first, requestedExpiry: dayAt(T0, 70) })));
    expect(results.filter((result) => result.ok)).toHaveLength(1);
    expect(results.filter((result) => !result.ok).every((result) => !result.ok && result.status === 409)).toBe(true);
    expect((await rows(systemId)).filter((item) => item.status === "PENDING")).toHaveLength(1);
    expect((await rows(systemId)).filter((item) => item.status === "APPROVED")).toHaveLength(1);
  });

  it("leaves the earlier term unchanged while a renewal is pending and after it is rejected, and a later renewal is allowed", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const original = (await row(first)).expiresOn;
    const renewal = await askOk(systemId, at(T0, 5), { renewsId: first, requestedExpiry: dayAt(T0, 80) });
    expect(await decideAt(renewal, systemId, at(T0, 6), { decision: "REJECT", reason: "Not convinced" }, admin())).toMatchObject({ ok: true });
    expect(await row(renewal)).toMatchObject({ status: "REJECTED", expiresOn: null, renewsId: first });
    expect(await row(first)).toMatchObject({ status: "APPROVED", supersededById: null, expiresOn: original });
    expect((await listWaiverApprovals(owner(), systemId, undefined, at(T0, 7))).find((item) => item.id === first)!.state).toBe("APPROVED");
    // The rejected renewal frees the pair: another renewal of the same approval.
    expect((await ask(systemId, at(T0, 8), { renewsId: first, requestedExpiry: dayAt(T0, 80) })).ok).toBe(true);
    // Once the term ends, the earlier approval reads Expired, whatever happened to the renewals.
    expect((await listWaiverApprovals(owner(), systemId, undefined, at(T0, 61))).find((item) => item.id === first)!.state).toBe("EXPIRED");
  });

  it("approves a renewal at once: the earlier approval is superseded though still current, each term keeping its own approver, reason and dates", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const renewal = await askOk(systemId, at(T0, 20), { renewsId: first, requestedExpiry: dayAt(T0, 100) });
    const decidedAt = at(T0, 21);
    const result = await decideAt(renewal, systemId, decidedAt, { decision: "APPROVE", reason: "Renewed on new evidence" }, admin());
    expect(result).toMatchObject({ ok: true, value: { status: "APPROVED" } });

    const [earlier, later] = [await row(first), await row(renewal)];
    expect(earlier).toMatchObject({ status: "SUPERSEDED", supersededById: renewal, decidedById: f.users.riskOwner, decisionReason: "Adequate cover" });
    expect(iso(earlier.expiresOn!)).toBe(dayAt(T0, 60));
    expect(later).toMatchObject({ status: "APPROVED", renewsId: first, decidedById: f.users.admin, decisionReason: "Renewed on new evidence" });
    expect(iso(later.expiresOn!)).toBe(dayAt(T0, 100));
    expect(later.decidedAt).toEqual(decidedAt);
    // The new term is the only current one, at once.
    const states = await listWaiverApprovals(owner(), systemId, undefined, decidedAt);
    expect(states.find((item) => item.id === first)!.state).toBe("SUPERSEDED");
    expect(states.find((item) => item.id === renewal)!.state).toBe("APPROVED");
    expect(states.find((item) => item.id === renewal)).toMatchObject({ renewsId: first });
    expect(states.find((item) => item.id === first)).toMatchObject({ supersededById: renewal });
    expect((await rows(systemId)).filter((item) => item.status === "APPROVED")).toHaveLength(1);
  });

  it("caps a renewal's own term at 90 days from its decision and lets the approver shorten it", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 60) });
    const renewal = await askOk(systemId, at(T0, 50), { renewsId: first, requestedExpiry: dayAt(T0, 140) });
    expect(await decideAt(renewal, systemId, at(T0, 51), { decision: "APPROVE", expiresOn: dayAt(T0, 141), termReason: "x" })).toMatchObject({ ok: false, status: 400 });
    expect((await decideAt(renewal, systemId, at(T0, 51), { decision: "APPROVE", expiresOn: dayAt(T0, 100), termReason: "Review again sooner" })).ok).toBe(true);
    expect(await row(renewal)).toMatchObject({ termReason: "Review again sooner" });
    expect(iso((await row(renewal)).expiresOn!)).toBe(dayAt(T0, 100));
  });

  it("approves a renewal even if the earlier approval expired while it waited, superseding it", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 10) });
    const renewal = await askOk(systemId, at(T0, 9), { renewsId: first, requestedExpiry: dayAt(T0, 60) });
    expect((await decideAt(renewal, systemId, at(T0, 12), { decision: "APPROVE" })).ok).toBe(true);
    expect(await row(first)).toMatchObject({ status: "SUPERSEDED", supersededById: renewal });
    expect(await row(renewal)).toMatchObject({ status: "APPROVED" });
  });

  it("applies the same deciders to a renewal: not the requester, the current owner or a Business Risk Owner; one decision under concurrency", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0);
    const renewal = await askOk(systemId, at(T0, 5), { renewsId: first, requestedExpiry: dayAt(T0, 70) });
    const now = at(T0, 6);
    expect(await decideAt(renewal, systemId, now, { decision: "APPROVE" }, owner())).toMatchObject({ ok: false, status: 403 });
    expect(await decideAt(renewal, systemId, now, { decision: "APPROVE" }, { id: f.users.businessRiskOwner, role: "BUSINESS_RISK_OWNER" })).toMatchObject({ ok: false, status: 403 });
    expect(await row(first)).toMatchObject({ status: "APPROVED", supersededById: null });
    expect(await row(renewal)).toMatchObject({ status: "PENDING" });

    const outcomes = await Promise.all([
      decideAt(renewal, systemId, now, { decision: "APPROVE", reason: "a" }),
      decideAt(renewal, systemId, now, { decision: "REJECT", reason: "b" }, admin()),
      decideAt(renewal, systemId, now, { decision: "APPROVE", reason: "c" }, admin()),
    ]);
    expect(outcomes.filter((outcome) => outcome.ok)).toHaveLength(1);
    expect(outcomes.filter((outcome) => !outcome.ok).every((outcome) => !outcome.ok && outcome.status === 409)).toBe(true);
    const states = [(await row(first)).status, (await row(renewal)).status];
    // Either the renewal won and replaced the first, or it was rejected and the first stands: never two current, never none.
    expect(states).toSatisfy((value: string[]) => (value[0] === "SUPERSEDED" && value[1] === "APPROVED") || (value[0] === "APPROVED" && value[1] === "REJECTED"));
  });

  it("refuses to approve a request over a current approval it doesn't renew, changing nothing", async () => {
    const systemId = await f.makeSystem();
    // A request filed while the earlier approval was expired can't be approved over a different, current approval.
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 5) });
    const fresh = await askOk(systemId, at(T0, 6));
    await prisma.waiverApproval.update({ where: { id: first }, data: { expiresOn: new Date(dayAt(T0, 100)) } });
    expect(await decideAt(fresh, systemId, at(T0, 7), { decision: "APPROVE" })).toMatchObject({ ok: false, status: 409 });
    expect(await row(first)).toMatchObject({ status: "APPROVED", supersededById: null });
    expect(await row(fresh)).toMatchObject({ status: "PENDING" });
  });

  it("changes no Assessment status or Framework scoring when a term is shortened or renewed", async () => {
    const systemId = await f.makeSystem();
    await f.assess(systemId, f.controls.perSystem.id, "WAIVED");
    const snapshot = async () => ({
      assessments: await prisma.controlAssessment.findMany({ where: { systemId }, orderBy: { controlId: "asc" } }),
      system: await prisma.system.findUniqueOrThrow({ where: { id: systemId } }),
      events: await prisma.changeEvent.count({ where: { systemId } }),
      compliance: (await getComplianceForSystems({ id: systemId }, { frameworkId: f.frameworkId })).bySystem,
    });
    const before = await snapshot();
    const first = await approve(systemId, T0, {}, { expiresOn: dayAt(T0, 20), termReason: "Sooner" });
    const renewal = await askOk(systemId, at(T0, 10), { renewsId: first, requestedExpiry: dayAt(T0, 50) });
    await decideAt(renewal, systemId, at(T0, 11), { decision: "APPROVE" });
    expect(await snapshot()).toEqual(before);
  });

  it("offers the current approval to renew in the request options, and none once it has expired", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 10) });
    const system = (await getVisibleSystem(owner(), systemId))!;
    const options = (now: Date) => getWaiverRequestOptions(system, f.controls.perSystem.id, undefined, now);
    expect(await options(at(T0, 10))).toMatchObject({ currentApprovalId: first, hasPending: false });
    expect(await options(at(T0, 11))).toMatchObject({ currentApprovalId: null });
  });
});

describe("the expiry reminder in My tasks", () => {
  it("shows nothing until 30 calendar days before the last valid day, then one row, evaluated repeatedly or concurrently", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 60) });
    const expiry = new Date(`${dayAt(T0, 60)}T00:00:00.000Z`);

    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", new Date(expiry.getTime() - 31 * DAY + DAY - 1), id)).toHaveLength(0); // 31 days left, end of that day
    const thirty = new Date(expiry.getTime() - 30 * DAY);
    const first = await expiryRows(f.users.owner, "SYSTEM_OWNER", thirty, id);
    expect(first).toHaveLength(1);
    expect(first[0]).toMatchObject({ id: `${id}:waiver-expiry`, kind: "Waiver Approval", status: "Waiver Approval expires soon", tone: "warn", href: `/systems/${systemId}#controls/${encodeURIComponent(f.controls.perSystem.code)}` });
    expect(first[0].subtitle).toContain("30 days left");
    // Evaluated again, and many times at once: still one row, with the same id.
    const many = await Promise.all(Array.from({ length: 5 }, () => expiryRows(f.users.owner, "SYSTEM_OWNER", at(thirty, 3), id)));
    for (const rowsFor of many) expect(rowsFor.map((task) => task.id)).toEqual([`${id}:waiver-expiry`]);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", thirty, id)).toEqual(first);
  });

  it("is still one row on the last valid day, and the next UTC day it becomes the expired follow-up with the same id", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 40) });
    const lastDay = new Date(`${dayAt(T0, 40)}T23:59:59.999Z`);
    const onLast = await expiryRows(f.users.owner, "SYSTEM_OWNER", lastDay, id);
    expect(onLast).toHaveLength(1);
    expect(onLast[0]).toMatchObject({ status: "Waiver Approval expires soon", tone: "warn" });
    expect(onLast[0].subtitle).toContain("valid through today");

    const nextDay = new Date(`${dayAt(T0, 41)}T00:00:00.000Z`);
    const expired = await expiryRows(f.users.owner, "SYSTEM_OWNER", nextDay, id);
    expect(expired).toHaveLength(1);
    expect(expired[0]).toMatchObject({ id: onLast[0].id, status: "Waiver Approval expired", tone: "danger", href: onLast[0].href });
    expect(expired[0].subtitle).toContain("ask for a fresh approval");
    // Months later it is still the one follow-up, until a successor is approved.
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 200), id)).toHaveLength(1);
  });

  it("shows a term shorter than 30 days at once, from the day of the decision", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 60) }, { expiresOn: dayAt(T0, 10), termReason: "Short" });
    const found = await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, id);
    expect(found).toHaveLength(1);
    expect(found[0].subtitle).toContain("10 days left");
    const sameDay = await f.makeSystem();
    const quick = await approve(sameDay, T0, { requestedExpiry: dayAt(T0, 5) });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, quick)).toHaveLength(1);
  });

  it("is the current owner's alone: not the approver, an Admin, another owner or a read-only role, and it follows a handover", async () => {
    const systemId = await f.makeSystem();
    const id = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 10) });
    const now = at(T0, 2);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", now, id)).toHaveLength(1);
    for (const [userId, role] of [
      [f.users.riskOwner, "RISK_OWNER"],
      [f.users.admin, "ADMIN"],
      [f.users.otherOwner, "SYSTEM_OWNER"],
      [f.users.businessRiskOwner, "BUSINESS_RISK_OWNER"],
      [f.users.viewer, "VIEWER"],
    ] as const) {
      expect(await expiryRows(userId, role, now, id), role).toHaveLength(0);
    }
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: f.users.otherOwner } });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", now, id)).toHaveLength(0);
    expect(await expiryRows(f.users.otherOwner, "SYSTEM_OWNER", now, id)).toHaveLength(1);
    // A read-only System role that owns the System gets none (it can't request).
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: f.users.complianceManagerOwner } });
    expect(await expiryRows(f.users.complianceManagerOwner, "COMPLIANCE_MANAGER", now, id)).toHaveLength(0);
  });

  it("goes when the owner renews and the renewal is approved, and for a closed System, but not for a pending or rejected renewal", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 20) });
    const now = at(T0, 5);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", now, first)).toHaveLength(1);

    const renewal = await askOk(systemId, now, { renewsId: first, requestedExpiry: dayAt(T0, 70) });
    // Pending: the reminder stays (conservative), says a request is waiting, and links to that request.
    const pending = await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 6), first);
    expect(pending).toHaveLength(1);
    expect(pending[0].subtitle).toContain("a request is waiting for a decision");
    expect(pending[0].href).toBe(`/waiver-approvals/${renewal}`);
    // The owner also follows the pending request in the decision queue, as before.
    expect((await getWaiverApprovalTasks(owner())).some((task) => task.id.startsWith(`${renewal}:`))).toBe(true);

    await decideAt(renewal, systemId, at(T0, 7), { decision: "REJECT", reason: "no" });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 8), first)).toHaveLength(1);

    const second = await askOk(systemId, at(T0, 9), { renewsId: first, requestedExpiry: dayAt(T0, 70) });
    await decideAt(second, systemId, at(T0, 10), { decision: "APPROVE" });
    // The first approval is superseded: its reminder is gone. The renewed term (through T0 + 70) gets its own single reminder 30 days before.
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 10), first)).toHaveLength(0);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 39), second)).toHaveLength(0);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 40), second)).toHaveLength(1);
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 40), first)).toHaveLength(0);

    const closed = await f.makeSystem();
    const closedId = await approve(closed, T0, { requestedExpiry: dayAt(T0, 5) });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, closedId)).toHaveLength(1);
    await prisma.system.update({ where: { id: closed }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, closedId)).toHaveLength(0);
  });

  it("turns the expired follow-up into nothing once a fresh request is approved, and keeps it (with the pending state) while that waits", async () => {
    const systemId = await f.makeSystem();
    const first = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 10) });
    const after = at(T0, 12);
    expect((await expiryRows(f.users.owner, "SYSTEM_OWNER", after, first))[0]).toMatchObject({ status: "Waiver Approval expired" });
    const fresh = await askOk(systemId, after, { requestedExpiry: dayAt(T0, 60) });
    const waiting = await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 13), first);
    expect(waiting).toHaveLength(1);
    expect(waiting[0]).toMatchObject({ status: "Waiver Approval expired", href: `/waiver-approvals/${fresh}` });
    await decideAt(fresh, systemId, at(T0, 14), { decision: "APPROVE" });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", at(T0, 14), first)).toHaveLength(0);
    expect(await row(first)).toMatchObject({ status: "SUPERSEDED", supersededById: fresh });
  });

  it("never turns a pending, rejected or superseded row into a reminder, and reaches the owner's home tasks", async () => {
    const systemId = await f.makeSystem();
    const rejected = await askOk(systemId, T0, { requestedExpiry: dayAt(T0, 5) });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, rejected)).toHaveLength(0);
    await decideAt(rejected, systemId, T0, { decision: "REJECT" });
    expect(await expiryRows(f.users.owner, "SYSTEM_OWNER", T0, rejected)).toHaveLength(0);

    const approved = await approve(systemId, T0, { requestedExpiry: dayAt(T0, 5) });
    const view = await roleView({ id: f.users.owner, name: "Test 604 owner", role: "SYSTEM_OWNER" }, at(T0, 1));
    expect((view.tasks ?? []).filter((task) => task.id === `${approved}:waiver-expiry`)).toHaveLength(1);
  });
});
