import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { addDays, formatDate, parseDate, utcToday } from "@/lib/vendor-review-rules";
import { openDueVendorReviews } from "@/lib/vendor-reviews";
import { getVendorReviewTasks } from "@/lib/vendor-review-tasks";
import { getFollowUpPageView } from "@/lib/vendor-review-decisions";
import { readableRiskIds } from "@/lib/vendor-review-follow-ups";
import { PUT as PUT_DRAFT } from "@/app/api/vendor-review-template/draft/route";
import { POST as POST_PUBLISH } from "@/app/api/vendor-review-template/publish/route";
import { GET as GET_PROGRAMME } from "../[id]/review-programme/route";
import { GET as GET_REVIEW } from "../[id]/reviews/[reviewId]/route";
import { PUT as PUT_ANSWERS } from "../[id]/reviews/[reviewId]/answers/route";
import { POST as POST_EVIDENCE } from "../[id]/reviews/[reviewId]/evidence/route";
import { POST as POST_SCOPE } from "../[id]/reviews/[reviewId]/scope/route";
import { POST as POST_SUBMIT } from "../[id]/reviews/[reviewId]/submit/route";
import { POST as POST_RETURN } from "../[id]/reviews/[reviewId]/return/route";
import { POST as POST_DECISION } from "../[id]/reviews/[reviewId]/decision/route";
import { POST as POST_ACK } from "../[id]/reviews/[reviewId]/acknowledge/route";
import { POST as POST_DONE } from "../[id]/follow-ups/[followUpId]/done/route";
import type { ReviewPageView } from "@/lib/vendor-review-submission";

/**
 * The decision of a Vendor review, its follow-ups, escalation and freezing (#570): who may decide, that a refusal writes nothing,
 * that a decided review never changes when Systems, evidence or the template do, and that a restricted System or Risk leaves no
 * trace for a reader without rights to it. Fixtures only (CI's database is migrated, not seeded); everything is removed afterwards.
 */

const SUFFIX = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  owner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  assignee: "SYSTEM_OWNER",
  deact: "SYSTEM_OWNER",
  viewer: "VIEWER",
  admin: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  cm2: "COMPLIANCE_MANAGER",
  auditor: "INTERNAL_AUDITOR",
};
const users: Record<string, string> = {};
const vendorIds: string[] = [];
const systemIds: string[] = [];
const riskIds: string[] = [];
const versionIds: string[] = [];
let n = 0;

const as = (who: string | null) => (who ? users[who] : null);
const ctx = (id: string, reviewId = "", extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, reviewId, ...extra }) });
const base = (vendorId: string, reviewId: string, tail = "") => `/api/vendors/${vendorId}/reviews/${reviewId}${tail}`;
const dueDate = formatDate(addDays(utcToday(new Date()), 10));
const later = formatDate(addDays(utcToday(new Date()), 40));

async function makeSystem(vendorId: string | null, name: string, status: "ONBOARDED" | "DRAFT") {
  const system = await prisma.system.create({ data: { name: `Test 570 ${name} ${SUFFIX}`, ownerId: users.other, status, vendorId } });
  systemIds.push(system.id);
  return system.id;
}

async function makeRisk(systemId: string | null, title: string) {
  const risk = await prisma.risk.create({ data: { systemId, title: `Test 570 ${title} ${SUFFIX}`, description: "d", severity: "LOW", likelihood: "LOW" } });
  riskIds.push(risk.id);
  return { id: risk.id, title: risk.title };
}

/** A Critical Vendor with a running programme, System A (ONBOARDED, readable by all) and B (a Draft only `other`, and the full-visibility roles, can read), and an open review. */
async function makeReview() {
  n += 1;
  const vendor = await prisma.vendor.create({
    data: {
      name: `Test 570 Vendor ${n} ${SUFFIX}`,
      critical: true,
      reviewProgramme: { create: { ownerId: users.owner, reviewerId: users.cm, firstDueDate: parseDate(dueDate)!, nextDueDate: parseDate(dueDate)! } },
    },
  });
  vendorIds.push(vendor.id);
  const a = await makeSystem(vendor.id, `A${n}`, "ONBOARDED");
  const b = await makeSystem(vendor.id, `B${n}`, "DRAFT");
  expect((await openDueVendorReviews(new Date(), { vendorIds: [vendor.id] })).opened).toBe(1);
  // The review opens pinned to whichever template version is latest, maybe another test file's, which that file deletes when it ends.
  const review = await prisma.vendorReview.findFirstOrThrow({ where: { vendorId: vendor.id } });
  await prisma.vendorReview.update({ where: { id: review.id }, data: { templateVersionId: null } });
  return { vendorId: vendor.id, vendorName: vendor.name, reviewId: review.id, a, b };
}
type Setup = Awaited<ReturnType<typeof makeReview>>;

const call = (handler: (r: never, c: never) => Promise<Response>, s: Setup, tail: string, who: string | null, method: string, body?: unknown, extra: Record<string, string> = {}) =>
  handler(requestAs(base(s.vendorId, s.reviewId, tail), as(who), method, body) as never, ctx(s.vendorId, s.reviewId, extra) as never);
const view = async (s: Setup, who: string): Promise<ReviewPageView> => (await call(GET_REVIEW as never, s, "", who, "GET")).json();
const decide = (s: Setup, who: string | null, body: Record<string, unknown>) => call(POST_DECISION as never, s, "/decision", who, "POST", body);
const done = (s: Setup, who: string | null, followUpId: string) =>
  POST_DONE(requestAs(`/api/vendors/${s.vendorId}/follow-ups/${followUpId}/done`, as(who), "POST") as never, ctx(s.vendorId, "", { followUpId }) as never);

/** The owner submits; `covered` first adds a relationship-wide evidence reference, so there is no gap. */
async function submitReview(s: Setup, covered: boolean) {
  if (covered) {
    const added = await call(POST_EVIDENCE as never, s, "/evidence", "owner", "POST", { title: "SOC 2 report", url: "https://example.com/soc2", systemIds: [] });
    expect(added.status).toBe(201);
  }
  expect((await call(POST_SUBMIT as never, s, "/submit", "owner", "POST")).status).toBe(201);
}

const followUp = (over: Record<string, unknown> = {}) => ({ title: "Renew the DPA", ownerId: users.assignee, dueDate: later, ...over });

/** Everything a refused decision could have changed. */
async function snapshot(s: Setup) {
  return {
    review: await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } }),
    programme: await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: s.vendorId } }),
    followUps: await prisma.vendorReviewFollowUp.findMany({ where: { vendorId: s.vendorId }, orderBy: { id: "asc" } }),
    history: await prisma.vendorReviewHistory.count({ where: { vendorId: s.vendorId } }),
    systems: await prisma.system.findMany({ where: { vendorId: s.vendorId }, orderBy: { id: "asc" } }),
  };
}

async function publishVersion(questions: unknown[]) {
  expect((await PUT_DRAFT(requestAs("/api/vendor-review-template/draft", users.cm, "PUT", { questions }))).status).toBe(200);
  const published = await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"));
  expect(published.status).toBe(201);
  const row = await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { version: (await published.json()).version } });
  versionIds.push(row.id);
}

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-570-${key}-${SUFFIX}@example.com`, name: `Test 570 ${key}`, role, ...(key === "deact" && { deactivatedAt: new Date() }) } })).id;
  }
}, 60_000);

afterAll(async () => {
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } }); // programme, reviews, follow-ups and history cascade
  await prisma.risk.deleteMany({ where: { id: { in: riskIds } } });
  await prisma.vendorReviewTemplateVersion.deleteMany({ where: { OR: [{ id: { in: versionIds } }, { publishedAt: null, createdById: users.cm }] } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("who can decide, and what a refused decision leaves", { timeout: 60_000 }, () => {
  it.each([
    ["the relationship owner", "owner", 403],
    ["another Compliance Manager", "cm2", 403],
    ["an Admin", "admin", 403],
    ["a Viewer", "viewer", 403],
    ["nobody signed in", null, 401],
  ] as const)("refuses %s deciding, changing nothing", async (_label, who, status) => {
    const s = await makeReview();
    await submitReview(s, true);
    const before = await snapshot(s);
    expect((await decide(s, who, { decision: "APPROVED", rationale: "Fine" })).status).toBe(status);
    expect(await snapshot(s)).toEqual(before);
  });

  it("refuses an unsubmitted review (409) and a returned one, changing nothing", async () => {
    const s = await makeReview();
    let before = await snapshot(s);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Fine" })).status).toBe(409);
    expect(await snapshot(s)).toEqual(before);
    await submitReview(s, true);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "More please" })).status).toBe(200);
    before = await snapshot(s);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Fine" })).status).toBe(409);
    expect(await snapshot(s)).toEqual(before);
  });

  it("validates the body: no rationale, a decision with the wrong parts, a follow-up with no owner", async () => {
    const s = await makeReview();
    await submitReview(s, false);
    const before = await snapshot(s);
    const bad: [Record<string, unknown>, number][] = [
      [{ decision: "APPROVED_WITH_FOLLOW_UP", followUps: [followUp()] }, 400], // no rationale
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "   ", followUps: [followUp()] }, 400],
      [{ decision: "MAYBE", rationale: "x" }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x" }, 400], // no actions
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ ownerId: "" })] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [{ title: "No owner", dueDate: later }] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ dueDate: "" })] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ dueDate: "2027-02-30" })] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ title: " " })] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ ownerId: users.deact })] }, 400], // deactivated owner
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ ownerId: "no-such-user" })] }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp()], escalateToId: users.admin }, 400],
      [{ decision: "ESCALATED", rationale: "x" }, 400], // no recipient
      [{ decision: "ESCALATED", rationale: "x", escalateToId: users.viewer }, 400], // not an Admin or Compliance Manager
      [{ decision: "ESCALATED", rationale: "x", escalateToId: users.cm }, 400], // the reviewer themselves
      [{ decision: "ESCALATED", rationale: "x", escalateToId: users.admin, followUps: [followUp()] }, 400],
      [{ decision: "APPROVED", rationale: "x", followUps: [followUp()] }, 400],
      [{ decision: "APPROVED", rationale: "x", escalateToId: users.admin }, 400],
      [{ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp()], extra: 1 }, 400],
    ];
    for (const [body, status] of bad) expect((await decide(s, "cm", body)).status, JSON.stringify(body)).toBe(status);
    expect(await snapshot(s)).toEqual(before);
  });

  it("blocks a plain Approved while any gap is stored, including one on a System the reviewer can't see", async () => {
    const s = await makeReview();
    // Cover only A: B stays a gap. The reviewer is a Compliance Manager, so make the stored gap invisible to the *page* reader instead.
    expect((await call(POST_EVIDENCE as never, s, "/evidence", "owner", "POST", { title: "A only", url: "https://example.com/a", systemIds: [s.a] })).status).toBe(201);
    await submitReview(s, false);
    const stored = await prisma.vendorReviewRevision.findFirstOrThrow({ where: { reviewId: s.reviewId }, orderBy: { number: "desc" } });
    expect((stored.snapshot as { gaps: { id: string }[] }).gaps.map((gap) => gap.id)).toEqual([s.b]);
    const before = await snapshot(s);
    const refused = await decide(s, "cm", { decision: "APPROVED", rationale: "Looks fine" });
    expect(refused.status).toBe(409);
    expect(await snapshot(s)).toEqual(before);
    // Approved with follow-up and Escalate are open to it.
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Cover B later", followUps: [followUp()] })).status).toBe(200);
  });

  it("decides on the latest revision: a later submission with no gap allows a plain Approved", async () => {
    const s = await makeReview();
    await submitReview(s, false);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "Add evidence" })).status).toBe(200);
    await submitReview(s, true);
    expect(await prisma.vendorReviewRevision.count({ where: { reviewId: s.reviewId } })).toBe(2);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Covered now" })).status).toBe(200);
  });
});

describe("a scope change after submission", { timeout: 60_000 }, () => {
  const plain = { decision: "APPROVED", rationale: "Fine" };

  it.each(["add", "remove"] as const)("refuses every decision after a System is %sed (409, nothing changed) until the owner resubmits", async (action) => {
    const s = await makeReview();
    await submitReview(s, true);
    const extra = action === "add" ? await makeSystem(s.vendorId, "Late", "ONBOARDED") : null;
    const change = action === "add" ? { action: "add", systemId: extra, reason: "Found later" } : { action: "remove", systemId: s.b, reason: "Retired" };
    expect((await call(POST_SCOPE as never, s, "/scope", "cm", "POST", change)).status).toBe(200);
    const before = await snapshot(s);
    const reviewed = await view(s, "cm");
    expect(reviewed.can.decide).toBe(false);
    expect(reviewed.can.scopeChangedSinceSubmission).toBe(true);
    for (const body of [plain, { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Fine", followUps: [followUp()] }, { decision: "ESCALATED", rationale: "Fine", escalateToId: users.admin }]) {
      const response = await decide(s, "cm", body);
      expect(response.status).toBe(409);
      expect((await response.json()).error).toContain("The scope changed after submission");
    }
    expect(await snapshot(s)).toEqual(before);
    // The owner is not told, and a return plus resubmission lets the decision through.
    expect((await view(s, "owner")).can.scopeChangedSinceSubmission).toBe(false);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "Scope changed" })).status).toBe(200);
    expect((await call(POST_SUBMIT as never, s, "/submit", "owner", "POST")).status).toBe(201);
    const again = await view(s, "cm");
    expect(again.can.decide).toBe(true);
    expect(again.can.scopeChangedSinceSubmission).toBe(false);
    expect((await decide(s, "cm", plain)).status).toBe(200); // the relationship-wide evidence covers the new scope
  });
});

describe("a decision", { timeout: 60_000 }, () => {
  it("approves: completes the review, moves the schedule on, keeps the decision, and refuses a second decision and every edit (409)", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    const decided = await decide(s, "cm", { decision: "APPROVED", rationale: "All evidence is in order" });
    expect(decided.status).toBe(200);
    const row = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } });
    expect(row).toMatchObject({ state: "COMPLETED", decision: "APPROVED", decisionRationale: "All evidence is in order", decidedById: users.cm, escalatedToId: null });
    expect(row.decidedAt).not.toBeNull();
    expect(row.completedAt).not.toBeNull();
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: s.vendorId } });
    expect(programme.nextDueDate.getTime()).toBeGreaterThan(parseDate(dueDate)!.getTime());
    expect(await prisma.vendorReview.count({ where: { vendorId: s.vendorId, state: "OPEN" } })).toBe(0);
    const kinds = (await prisma.vendorReviewHistory.findMany({ where: { reviewId: s.reviewId } })).map((entry) => entry.kind);
    expect(kinds).toEqual(expect.arrayContaining(["REVIEW_DECIDED", "REVIEW_COMPLETED"]));

    const before = await snapshot(s);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Again" })).status).toBe(409);
    const question = await prisma.vendorReviewQuestion.findFirst();
    const refusedWrites = [
      call(PUT_ANSWERS as never, s, "/answers", "owner", "PUT", { answers: question ? [{ questionId: question.id, text: "x" }] : [] }),
      call(POST_EVIDENCE as never, s, "/evidence", "owner", "POST", { title: "Late", url: "https://example.com/late", systemIds: [] }),
      call(POST_SCOPE as never, s, "/scope", "cm", "POST", { action: "remove", systemId: s.a, reason: "Late" }),
      call(POST_SUBMIT as never, s, "/submit", "owner", "POST"),
      call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "Late" }),
    ];
    for (const response of await Promise.all(refusedWrites)) expect(response.status).toBe(409);
    expect(await snapshot(s)).toEqual(before);
    expect(await prisma.vendorReviewEvidence.count({ where: { reviewId: s.reviewId } })).toBe(1);
  });

  it("changes no System: every field of every in-scope System row, and the Change Events, are the same after", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    const systems = () => prisma.system.findMany({ where: { id: { in: [s.a, s.b] } }, orderBy: { id: "asc" } });
    const before = await systems();
    const events = await prisma.changeEvent.count({ where: { systemId: { in: [s.a, s.b] } } });
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Fine", followUps: [followUp()] })).status).toBe(200);
    expect(await systems()).toEqual(before);
    expect(await prisma.changeEvent.count({ where: { systemId: { in: [s.a, s.b] } } })).toBe(events);
    expect(before.map((system) => system.status).sort()).toEqual(["DRAFT", "ONBOARDED"]);
  });

  it("deciding writes everything or nothing: a decision that can't move the schedule on rolls back", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    await prisma.vendorReviewProgramme.delete({ where: { vendorId: s.vendorId } });
    const reviewBefore = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } });
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Fine" })).status).toBe(409);
    expect(await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } })).toEqual(reviewBefore);
    expect(await prisma.vendorReviewHistory.count({ where: { reviewId: s.reviewId, kind: "REVIEW_DECIDED" } })).toBe(0);
  });
});

describe("the reviewer's task", { timeout: 60_000 }, () => {
  it("shows Vendor review to decide from submission until a decision or a return", async () => {
    const s = await makeReview();
    const rows = async () => (await getVendorReviewTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" })).filter((row) => row.id === `${s.reviewId}:vendor-review-decide`);
    expect(await rows()).toHaveLength(0);
    await submitReview(s, true);
    const [row] = await rows();
    expect(row).toMatchObject({ title: s.vendorName, status: "Vendor review to decide", href: `/vendors/${s.vendorId}/reviews/${s.reviewId}` });
    expect(await getVendorReviewTasks({ id: users.cm2, role: "COMPLIANCE_MANAGER" }).then((all) => all.some((item) => item.id === row.id))).toBe(false);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "More" })).status).toBe(200);
    expect(await rows()).toHaveLength(0);
    await submitReview(s, true);
    expect(await rows()).toHaveLength(1);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Fine" })).status).toBe(200);
    expect(await rows()).toHaveLength(0);
  });
});

describe("follow-ups", { timeout: 60_000 }, () => {
  it("keeps each action with its owner and date, gives its owner a task until it is done, and shows the owner nothing of the review", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    const second = followUp({ title: "Collect the pentest report", ownerId: users.owner, dueDate: formatDate(addDays(utcToday(new Date()), 90)) });
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Two actions open", followUps: [followUp(), second] })).status).toBe(200);
    const rows = await prisma.vendorReviewFollowUp.findMany({ where: { reviewId: s.reviewId }, orderBy: { title: "asc" } });
    expect(rows.map((row) => [row.title, row.ownerId, formatDate(row.dueDate), row.doneAt])).toEqual([
      ["Collect the pentest report", users.owner, second.dueDate, null],
      ["Renew the DPA", users.assignee, later, null],
    ]);

    // The assignee can't see the review but sees their own task: the action, the Vendor and the due date.
    const task = (await getVendorReviewTasks({ id: users.assignee, role: "SYSTEM_OWNER" })).find((row) => row.id === `${rows[1].id}:vendor-follow-up`);
    expect(task).toBeDefined();
    expect(task!.subtitle).toContain(s.vendorName);
    expect(task!.subtitle).toContain("2");
    expect(JSON.stringify(task)).not.toContain("Two actions open");
    expect(task!.href).toBe(`/vendors/${s.vendorId}/follow-ups/${rows[1].id}`);
    expect((await call(GET_REVIEW as never, s, "", "assignee", "GET")).status).toBe(403);
    const page = await getFollowUpPageView({ id: users.assignee, role: "SYSTEM_OWNER" }, s.vendorId, rows[1].id);
    expect(page).toMatchObject({ status: 200, view: { vendorName: s.vendorName, reviewHref: null, followUp: { title: "Renew the DPA", canMarkDone: true } } });
    expect(JSON.stringify(page)).not.toContain("Two actions open");
    expect((await getFollowUpPageView({ id: users.viewer, role: "VIEWER" }, s.vendorId, rows[1].id)).status).toBe(403);

    // Marking done: the owner, the reviewer and any Compliance Manager; nobody else, and only once.
    const before = await snapshot(s);
    for (const who of ["viewer", "other", "admin", "auditor"] as const) expect((await done(s, who, rows[1].id)).status).toBe(403);
    expect((await done(s, null, rows[1].id)).status).toBe(401);
    expect((await done(s, "assignee", "no-such-follow-up")).status).toBe(404);
    expect(await snapshot(s)).toEqual(before);
    expect((await done(s, "assignee", rows[1].id)).status).toBe(200);
    expect((await done(s, "assignee", rows[1].id)).status).toBe(409);
    expect((await done(s, "cm", rows[0].id)).status).toBe(200); // the reviewer
    expect(await getVendorReviewTasks({ id: users.assignee, role: "SYSTEM_OWNER" }).then((all) => all.some((row) => row.id === `${rows[1].id}:vendor-follow-up`))).toBe(false);
    expect(await prisma.vendorReviewHistory.count({ where: { reviewId: s.reviewId, kind: "FOLLOW_UP_DONE" } })).toBe(2);
  });

  it("lets a Compliance Manager other than the reviewer mark a follow-up done", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "One action", followUps: [followUp()] })).status).toBe(200);
    const row = await prisma.vendorReviewFollowUp.findFirstOrThrow({ where: { reviewId: s.reviewId } });
    expect((await done(s, "cm2", row.id)).status).toBe(200);
    expect((await prisma.vendorReviewFollowUp.findUniqueOrThrow({ where: { id: row.id } })).doneById).toBe(users.cm2);
  });

  it("shows an open follow-up on the Vendor's next review, read-only, with the original owner and date, until it is done", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Open action", followUps: [followUp(), followUp({ title: "Second action" })] })).status).toBe(200);
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: s.vendorId } });
    expect((await openDueVendorReviews(addDays(programme.nextDueDate, -10), { vendorIds: [s.vendorId] })).opened).toBe(1);
    const next = { ...s, reviewId: (await prisma.vendorReview.findFirstOrThrow({ where: { vendorId: s.vendorId, state: "OPEN" } })).id };
    await prisma.vendorReview.update({ where: { id: next.reviewId }, data: { templateVersionId: null } });
    const open = await view(next, "owner");
    expect(open.carriedFollowUps.map((item) => [item.title, item.owner.id, item.dueDate]).sort()).toEqual([
      ["Renew the DPA", users.assignee, later],
      ["Second action", users.assignee, later],
    ]);
    expect(open.carriedFollowUps.every((item) => item.canMarkDone === false)).toBe(true); // the owner of the review owns none of them
    const row = await prisma.vendorReviewFollowUp.findFirstOrThrow({ where: { reviewId: s.reviewId, title: "Second action" } });
    expect((await done(s, "assignee", row.id)).status).toBe(200);
    expect((await view(next, "cm")).carriedFollowUps.map((item) => item.title)).toEqual(["Renew the DPA"]);
    // The earlier, decided review lists its own actions with their state, and carries none.
    const earlier = await view(s, "cm");
    expect(earlier.carriedFollowUps).toEqual([]);
    expect(earlier.followUps.map((item) => [item.title, item.done !== null])).toEqual(expect.arrayContaining([["Second action", true], ["Renew the DPA", false]]));
  });

  it("links a Risk only if the person deciding can read it (404 otherwise, nothing written) and shows the link only to readers of that Risk", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    const onB = await makeRisk(s.b, "Risk on B");
    const onA = await makeRisk(s.a, "Risk on A");
    const before = await snapshot(s);
    // An unknown Risk is refused with 404 and no hint; a Risk the person can't read is refused the same way (the reviewer is a
    // Compliance Manager, who reads every System's Risks, so that rule is checked on the helper below).
    for (const riskId of ["no-such-risk"]) {
      const refused = await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "x", followUps: [followUp({ riskId })] });
      expect(refused.status).toBe(404);
      expect((await refused.json()).error).toBe("Risk not found");
    }
    expect(await snapshot(s)).toEqual(before);
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Linked", followUps: [followUp({ riskId: onB.id })] })).status).toBe(200);

    // The Admin and the reviewer read the Risk; the relationship owner can't read System B, so can't read its Risk.
    for (const who of ["cm", "admin"] as const) {
      expect((await view(s, who)).followUps[0].risk).toMatchObject({ id: onB.id, title: onB.title });
      const programmeView = await (await GET_PROGRAMME(requestAs(`/api/vendors/${s.vendorId}/review-programme`, users[who], "GET"), ctx(s.vendorId) as never)).json();
      expect(programmeView.summary.openFollowUps[0].risk).toMatchObject({ id: onB.id, title: onB.title });
    }
    const asOwner = await call(GET_REVIEW as never, s, "", "owner", "GET");
    const ownerPage = await asOwner.json();
    const programmeResponse = await GET_PROGRAMME(requestAs(`/api/vendors/${s.vendorId}/review-programme`, users.owner, "GET"), ctx(s.vendorId) as never);
    expect(programmeResponse.status).toBe(200);
    const ownerProgramme = await programmeResponse.json();
    for (const body of [ownerPage, ownerProgramme]) {
      const text = JSON.stringify(body);
      expect(text).not.toContain(onB.id);
      expect(text).not.toContain(onB.title);
    }
    expect(ownerPage.followUps).toHaveLength(1);
    expect(ownerPage.followUps[0].risk).toBeNull();
    expect(ownerProgramme.summary.openFollowUps[0].risk).toBeNull();
    // The Risk's System is hidden from the owner too: its name and id are in neither response.
    for (const body of [ownerPage, ownerProgramme]) {
      const text = JSON.stringify(body);
      expect(text).not.toContain(s.b);
      expect(text).not.toContain(`Test 570 B${n} ${SUFFIX}`);
    }
    // The rule behind it: the relationship owner reads A's Risk (an Onboarded System) but not B's; the reviewer reads both.
    const readable = (user: { id: string; role: UserRole }) => prisma.$transaction((tx) => readableRiskIds(tx, user, [onA.id, onB.id]));
    expect([...(await readable({ id: users.owner, role: "SYSTEM_OWNER" }))]).toEqual([onA.id]);
    expect([...(await readable({ id: users.cm, role: "COMPLIANCE_MANAGER" }))].sort()).toEqual([onA.id, onB.id].sort());
    expect([...(await readable({ id: users.viewer, role: "VIEWER" }))]).toEqual([onA.id]);
    // The follow-up's owner (who reads neither the review nor the Risk) gets no Risk either.
    const row = await prisma.vendorReviewFollowUp.findFirstOrThrow({ where: { reviewId: s.reviewId } });
    const page = await getFollowUpPageView({ id: users.assignee, role: "SYSTEM_OWNER" }, s.vendorId, row.id);
    expect(JSON.stringify(page)).not.toContain(onB.id);
    expect(JSON.stringify(page)).not.toContain(onB.title);
  });

  it("clears the link when the Risk is deleted and keeps the follow-up", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    const risk = await makeRisk(s.a, "Risk on A");
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Linked", followUps: [followUp({ riskId: risk.id })] })).status).toBe(200);
    await prisma.risk.delete({ where: { id: risk.id } });
    const row = await prisma.vendorReviewFollowUp.findFirstOrThrow({ where: { reviewId: s.reviewId } });
    expect(row.riskId).toBeNull();
  });
});

describe("a follow-up whose owner is deactivated", { timeout: 60_000 }, () => {
  it("gives every Compliance Manager a task until it is marked done", async () => {
    const owner = await prisma.user.create({ data: { email: `test-570-fowner-${n}-${SUFFIX}@example.com`, name: "Test 570 follow-up owner", role: "SYSTEM_OWNER" } });
    users[`fowner${n}`] = owner.id;
    const s = await makeReview();
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Open", followUps: [followUp({ ownerId: owner.id })] })).status).toBe(200);
    const row = await prisma.vendorReviewFollowUp.findFirstOrThrow({ where: { vendorId: s.vendorId } });
    const ownerless = async (id: string) => (await getVendorReviewTasks({ id, role: "COMPLIANCE_MANAGER" })).filter((item) => item.id === `${row.id}:vendor-follow-up-ownerless`);
    expect(await ownerless(users.cm2)).toHaveLength(0);
    await prisma.user.update({ where: { id: owner.id }, data: { deactivatedAt: new Date() } });
    for (const who of ["cm", "cm2"]) {
      const [task] = await ownerless(users[who]);
      expect(task).toMatchObject({ title: "Renew the DPA", status: "Vendor follow-up without an owner", href: `/vendors/${s.vendorId}/follow-ups/${row.id}` });
      expect(task.subtitle).toContain(s.vendorName);
    }
    expect((await done(s, "cm2", row.id)).status).toBe(200);
    expect(await ownerless(users.cm)).toHaveLength(0);
    expect(await ownerless(users.cm2)).toHaveLength(0);
  });
});

describe("an escalation", { timeout: 60_000 }, () => {
  it("gives the named Admin a task with the Vendor, due date and rationale until they acknowledge it, recorded in the history", async () => {
    const s = await makeReview();
    await submitReview(s, false);
    expect((await decide(s, "cm", { decision: "ESCALATED", rationale: "The supplier has no certificate", escalateToId: users.admin })).status).toBe(200);
    const row = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } });
    expect(row).toMatchObject({ state: "COMPLETED", decision: "ESCALATED", escalatedToId: users.admin, escalationAcknowledgedAt: null });

    const tasks = async (id: string, role: UserRole) => (await getVendorReviewTasks({ id, role })).filter((item) => item.id === `${s.reviewId}:vendor-review-escalated`);
    const [task] = await tasks(users.admin, "ADMIN");
    expect(task).toMatchObject({ title: s.vendorName, status: "Escalated Vendor review", href: `/vendors/${s.vendorId}/reviews/${s.reviewId}` });
    expect(task.subtitle).toContain("The supplier has no certificate");
    expect(task.subtitle).toContain(dueDate.slice(0, 4));
    expect(await tasks(users.cm2, "COMPLIANCE_MANAGER")).toHaveLength(0);
    expect((await view(s, "admin")).can.acknowledge).toBe(true);
    expect((await view(s, "cm")).can.acknowledge).toBe(false);

    const before = await snapshot(s);
    for (const who of ["cm", "cm2", "owner", "viewer"] as const) expect((await call(POST_ACK as never, s, "/acknowledge", who, "POST")).status).toBe(403);
    expect((await call(POST_ACK as never, s, "/acknowledge", null, "POST")).status).toBe(401);
    expect(await snapshot(s)).toEqual(before);

    expect((await call(POST_ACK as never, s, "/acknowledge", "admin", "POST")).status).toBe(200);
    const acknowledged = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } });
    expect(acknowledged.escalationAcknowledgedById).toBe(users.admin);
    expect(acknowledged.escalationAcknowledgedAt).not.toBeNull();
    const entry = await prisma.vendorReviewHistory.findFirstOrThrow({ where: { reviewId: s.reviewId, kind: "ESCALATION_ACKNOWLEDGED" } });
    expect(entry.actorId).toBe(users.admin);
    expect(await tasks(users.admin, "ADMIN")).toHaveLength(0);
    expect((await call(POST_ACK as never, s, "/acknowledge", "admin", "POST")).status).toBe(409);
    expect((await view(s, "cm")).decision?.acknowledged).toMatchObject({ by: `Test 570 admin` });
  });

  it.each([
    ["deactivated", { deactivatedAt: new Date() }],
    ["demoted to Viewer", { role: "VIEWER" as UserRole }],
  ])("when the recipient is %s, every Compliance Manager gets a task and any of them acknowledges it", async (_label, change) => {
    const recipient = await prisma.user.create({ data: { email: `test-570-recipient-${n}-${SUFFIX}@example.com`, name: "Test 570 recipient", role: "ADMIN" } });
    users[`recipient${n}`] = recipient.id;
    const s = await makeReview();
    await submitReview(s, false);
    expect((await decide(s, "cm", { decision: "ESCALATED", rationale: "No certificate", escalateToId: recipient.id })).status).toBe(200);
    const orphaned = async (id: string) => (await getVendorReviewTasks({ id, role: "COMPLIANCE_MANAGER" })).filter((item) => item.id === `${s.reviewId}:vendor-review-escalation-orphaned`);
    expect(await orphaned(users.cm2)).toHaveLength(0);
    expect((await view(s, "cm2")).can.acknowledge).toBe(false);
    const before = await snapshot(s);
    expect((await call(POST_ACK as never, s, "/acknowledge", "cm2", "POST")).status).toBe(403); // the recipient is still available
    expect(await snapshot(s)).toEqual(before);

    await prisma.user.update({ where: { id: recipient.id }, data: change });
    for (const who of ["cm", "cm2"]) {
      const [task] = await orphaned(users[who]);
      expect(task).toMatchObject({ title: s.vendorName, status: "Escalation needs a new recipient", href: `/vendors/${s.vendorId}/reviews/${s.reviewId}` });
      expect(task.subtitle).toContain("No certificate");
    }
    expect((await view(s, "cm2")).can.acknowledge).toBe(true);
    for (const who of ["owner", "viewer", "auditor"]) expect((await call(POST_ACK as never, s, "/acknowledge", who, "POST")).status).toBe(403);
    expect((await call(POST_ACK as never, s, "/acknowledge", "cm2", "POST")).status).toBe(200);
    const entry = await prisma.vendorReviewHistory.findFirstOrThrow({ where: { reviewId: s.reviewId, kind: "ESCALATION_ACKNOWLEDGED" } });
    expect(entry.actorId).toBe(users.cm2);
    expect((await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } })).escalationAcknowledgedById).toBe(users.cm2);
    expect(await orphaned(users.cm)).toHaveLength(0);
    expect((await call(POST_ACK as never, s, "/acknowledge", "cm", "POST")).status).toBe(409);
  });

  it("refuses to acknowledge a review that was not escalated, changing nothing", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "APPROVED", rationale: "Fine" })).status).toBe(200);
    const before = await snapshot(s);
    expect((await call(POST_ACK as never, s, "/acknowledge", "admin", "POST")).status).toBe(403);
    expect(await snapshot(s)).toEqual(before);
  });

  it("can name another Compliance Manager", async () => {
    const s = await makeReview();
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "ESCALATED", rationale: "Needs a second opinion", escalateToId: users.cm2 })).status).toBe(200);
    expect((await call(POST_ACK as never, s, "/acknowledge", "cm2", "POST")).status).toBe(200);
  });
});

describe("a decided review is frozen", { timeout: 90_000 }, () => {
  it("renders the same page and API data after the Vendor's Systems, the evidence rows and the template change", async () => {
    const s = await makeReview();
    expect((await call(POST_EVIDENCE as never, s, "/evidence", "owner", "POST", { title: "A report", url: "https://example.com/a", systemIds: [s.a] })).status).toBe(201);
    await submitReview(s, false);
    const risk = await makeRisk(s.a, "Frozen risk");
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "B has no evidence yet", followUps: [followUp({ riskId: risk.id })] })).status).toBe(200);

    const readers = ["cm", "admin", "owner"] as const;
    const read = async () => Object.fromEntries(await Promise.all(readers.map(async (who) => [who, await view(s, who)] as const)));
    const before = await read();
    expect(before.cm.review.state).toBe("COMPLETED");
    expect(before.cm.gaps.map((gap) => gap.id)).toEqual([s.b]);
    expect(before.cm.scope.map((system) => system.id).sort()).toEqual([s.a, s.b].sort());
    expect(before.cm.evidence).toHaveLength(1);

    // Live changes: unlink A, add another linked System, rename and close B, delete the evidence rows, publish a new template.
    const added = await makeSystem(s.vendorId, `Added${n}`, "ONBOARDED");
    await prisma.system.update({ where: { id: s.a }, data: { vendorId: null } });
    await prisma.system.update({ where: { id: s.b }, data: { name: `Test 570 Renamed ${SUFFIX}`, evaluationClosedAt: new Date() } });
    await prisma.vendorReviewEvidence.deleteMany({ where: { reviewId: s.reviewId } });
    await publishVersion([{ text: "A brand new question", helpText: null, answerType: "FREE_TEXT" }]);
    void added;

    const after = await read();
    expect(after).toEqual(before);
    // The programme's summary reports the decision, and the same follow-up, as before.
    const summary = await (await GET_PROGRAMME(requestAs(`/api/vendors/${s.vendorId}/review-programme`, users.cm, "GET"), ctx(s.vendorId) as never)).json();
    expect(summary.summary.lastDecision).toMatchObject({ reviewId: s.reviewId, decision: "APPROVED_WITH_FOLLOW_UP", label: "Approved with follow-up" });
  });
});

describe("the Vendor page summary", { timeout: 60_000 }, () => {
  it("shows the last decision, the next due date and the open follow-ups to those who see the review, and nothing to anyone else", async () => {
    const s = await makeReview();
    const read = async (who: string) => GET_PROGRAMME(requestAs(`/api/vendors/${s.vendorId}/review-programme`, as(who), "GET"), ctx(s.vendorId) as never);
    const first = await (await read("cm")).json();
    expect(first.summary).toEqual({ lastDecision: null, nextDueDate: dueDate, openFollowUps: [] });
    expect(first.currentReview).toMatchObject({ id: s.reviewId, dueDate });
    await submitReview(s, true);
    expect((await decide(s, "cm", { decision: "APPROVED_WITH_FOLLOW_UP", rationale: "One action", followUps: [followUp()] })).status).toBe(200);
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: s.vendorId } });
    for (const who of ["cm", "admin", "owner"]) {
      const body = await (await read(who)).json();
      expect(body.summary.lastDecision).toMatchObject({ reviewId: s.reviewId, decision: "APPROVED_WITH_FOLLOW_UP" });
      expect(body.summary.nextDueDate).toBe(formatDate(programme.nextDueDate));
      expect(body.currentReview).toBeNull();
      expect(body.summary.openFollowUps).toHaveLength(1);
      expect(body.summary.openFollowUps[0]).toMatchObject({ title: "Renew the DPA", owner: { id: users.assignee }, dueDate: later });
      // No counts of Systems or evidence anywhere in the summary.
      expect(Object.keys(body.summary).sort()).toEqual(["lastDecision", "nextDueDate", "openFollowUps"]);
    }
    for (const who of ["viewer", "assignee", "auditor", "other"]) expect((await read(who)).status).toBe(403);
    expect((await read("viewer").then((r) => r.json())).error).not.toMatch(/Critical|review due|follow/i);
  });

  it("shows the next due date as empty once the schedule is stopped", async () => {
    const s = await makeReview();
    await prisma.vendorReviewProgramme.update({ where: { vendorId: s.vendorId }, data: { stoppedAt: new Date(), stoppedById: users.cm, stoppedReason: "ended" } });
    const body = await (await GET_PROGRAMME(requestAs(`/api/vendors/${s.vendorId}/review-programme`, users.cm, "GET"), ctx(s.vendorId) as never)).json();
    expect(body.summary.nextDueDate).toBeNull();
  });
});
