import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { addDays, formatDate, parseDate, utcToday } from "@/lib/vendor-review-rules";
import { openDueVendorReviews } from "@/lib/vendor-reviews";
import { getVendorReviewTasks } from "@/lib/vendor-review-tasks";
import { GET as GET_TEMPLATE } from "@/app/api/vendor-review-template/route";
import { DELETE as DELETE_DRAFT, PUT as PUT_DRAFT } from "@/app/api/vendor-review-template/draft/route";
import { POST as POST_PUBLISH } from "@/app/api/vendor-review-template/publish/route";
import { GET as GET_REVIEW } from "../[id]/reviews/[reviewId]/route";
import { PUT as PUT_ANSWERS } from "../[id]/reviews/[reviewId]/answers/route";
import { POST as POST_EVIDENCE } from "../[id]/reviews/[reviewId]/evidence/route";
import { DELETE as DELETE_EVIDENCE } from "../[id]/reviews/[reviewId]/evidence/[evidenceId]/route";
import { POST as POST_SCOPE } from "../[id]/reviews/[reviewId]/scope/route";
import { POST as POST_SUBMIT } from "../[id]/reviews/[reviewId]/submit/route";
import { POST as POST_RETURN } from "../[id]/reviews/[reviewId]/return/route";
import { POST as POST_REASSIGN } from "../[id]/review-programme/reassign/route";
import type { ReviewPageView } from "@/lib/vendor-review-submission";

/**
 * The Vendor review questionnaire, answers, evidence, scope, gaps, submission and return (#569): who may do what, that a refusal
 * writes nothing, that a template edit never reaches an open review, and that a System a reader can't read never appears for them.
 * Fixtures only (CI's database is migrated, not seeded); everything is removed afterwards.
 */

const SUFFIX = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  owner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  viewer: "VIEWER",
  admin: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  cm2: "COMPLIANCE_MANAGER",
  cm3: "COMPLIANCE_MANAGER",
  auditor: "INTERNAL_AUDITOR",
};
const users: Record<string, string> = {};
const vendorIds: string[] = [];
const systemIds: string[] = [];
const versionIds: string[] = [];
let n = 0;
let mainVersionId = "";

const ctx = (id: string, reviewId = "", extra: Record<string, string> = {}) => ({ params: Promise.resolve({ id, reviewId, ...extra }) });
const base = (vendorId: string, reviewId: string, tail = "") => `/api/vendors/${vendorId}/reviews/${reviewId}${tail}`;
const as = (who: string | null) => (who ? users[who] : null);
const dueDate = formatDate(addDays(utcToday(new Date()), 10));

const QUESTIONS = [
  { text: "Does the supplier hold ISO 27001?", helpText: "Attach the certificate", answerType: "YES_NO_NA" },
  { text: "Describe the incident process", helpText: null, answerType: "FREE_TEXT" },
];

async function publishVersion(questions: unknown[] = QUESTIONS) {
  const put = await PUT_DRAFT(requestAs("/api/vendor-review-template/draft", users.cm, "PUT", { questions }));
  expect(put.status).toBe(200);
  const published = await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"));
  expect(published.status).toBe(201);
  const version = (await published.json()).version as number;
  const row = await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { version } });
  versionIds.push(row.id);
  return row.id;
}

async function makeSystem(vendorId: string | null, name: string, ownerKey: string, status: "ONBOARDED" | "DRAFT") {
  const system = await prisma.system.create({ data: { name: `Test 569 ${name} ${SUFFIX}`, ownerId: users[ownerKey], status, vendorId } });
  systemIds.push(system.id);
  return system.id;
}

/** A Critical Vendor with a running programme, Systems A (ONBOARDED, visible to everyone) and B (a Draft only `other` can read), and a review opened by the nightly job. */
async function makeReview(opts: { ownerKey?: string; reviewerKey?: string; withB?: boolean; pin?: boolean } = {}) {
  n += 1;
  const vendor = await prisma.vendor.create({
    data: {
      name: `Test 569 Vendor ${n} ${SUFFIX}`,
      critical: true,
      reviewProgramme: { create: { ownerId: users[opts.ownerKey ?? "owner"], reviewerId: users[opts.reviewerKey ?? "cm"], firstDueDate: parseDate(dueDate)!, nextDueDate: parseDate(dueDate)! } },
    },
  });
  vendorIds.push(vendor.id);
  const a = await makeSystem(vendor.id, `A${n}`, "other", "ONBOARDED");
  const b = opts.withB === false ? null : await makeSystem(vendor.id, `B${n}`, "other", "DRAFT");
  expect((await openDueVendorReviews(new Date(), { vendorIds: [vendor.id] })).opened).toBe(1);
  let review = await prisma.vendorReview.findFirstOrThrow({ where: { vendorId: vendor.id } });
  // Other tests in this file publish newer versions: pin the review to the main one so each test sees the same two questions.
  if (opts.pin !== false) review = await prisma.vendorReview.update({ where: { id: review.id }, data: { templateVersionId: mainVersionId } });
  return { vendorId: vendor.id, reviewId: review.id, a, b: b as string };
}

type Setup = Awaited<ReturnType<typeof makeReview>>;
const view = async (s: Setup, who: string): Promise<ReviewPageView> => (await GET_REVIEW(requestAs(base(s.vendorId, s.reviewId), users[who], "GET"), ctx(s.vendorId, s.reviewId))).json();
const call = (handler: (r: never, c: never) => Promise<Response>, s: Setup, tail: string, who: string | null, method: string, body?: unknown, extra: Record<string, string> = {}) =>
  handler(requestAs(base(s.vendorId, s.reviewId, tail), as(who), method, body) as never, ctx(s.vendorId, s.reviewId, extra) as never);
const putAnswers = (s: Setup, who: string | null, answers: unknown[]) => call(PUT_ANSWERS as never, s, "/answers", who, "PUT", { answers });
const addEvidence = (s: Setup, who: string | null, body: Record<string, unknown>) => call(POST_EVIDENCE as never, s, "/evidence", who, "POST", { title: "SOC 2 report", url: "https://example.com/soc2", systemIds: [], ...body });
const submit = (s: Setup, who: string | null) => call(POST_SUBMIT as never, s, "/submit", who, "POST");
const scope = (s: Setup, who: string | null, body: unknown) => call(POST_SCOPE as never, s, "/scope", who, "POST", body);

/** Everything a request on the review could change. */
async function snapshot(s: Setup) {
  return {
    review: await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } }),
    answers: await prisma.vendorReviewAnswer.findMany({ where: { reviewId: s.reviewId }, orderBy: { questionId: "asc" } }),
    evidence: await prisma.vendorReviewEvidence.findMany({ where: { reviewId: s.reviewId }, include: { systems: true }, orderBy: { id: "asc" } }),
    scope: await prisma.vendorReviewScope.findMany({ where: { reviewId: s.reviewId }, orderBy: { systemId: "asc" } }),
    revisions: await prisma.vendorReviewRevision.findMany({ where: { reviewId: s.reviewId }, orderBy: { number: "asc" } }),
    history: await prisma.vendorReviewHistory.count({ where: { vendorId: s.vendorId } }),
    events: await prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } }),
  };
}

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-569-${key}-${SUFFIX}@example.com`, name: `Test 569 ${key}`, role } })).id;
  }
  mainVersionId = await publishVersion();
}, 60_000);

afterAll(async () => {
  await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } }); // programme, reviews and their children cascade
  await prisma.vendorReviewTemplateVersion.deleteMany({ where: { OR: [{ id: { in: versionIds } }, { publishedAt: null, createdById: users.cm }] } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("the questionnaire template", { timeout: 60_000 }, () => {
  const put = (who: string | null, body: unknown) => PUT_DRAFT(requestAs("/api/vendor-review-template/draft", as(who), "PUT", body));
  const versions = () => prisma.vendorReviewTemplateVersion.count();

  it.each([["admin", 403], ["viewer", 403], ["owner", 403], ["auditor", 403], [null, 401]] as const)("refuses %s editing, publishing and discarding, changing nothing", async (who, status) => {
    const before = await versions();
    expect((await put(who, { questions: QUESTIONS })).status).toBe(status);
    expect((await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", as(who), "POST"))).status).toBe(status);
    expect((await DELETE_DRAFT(requestAs("/api/vendor-review-template/draft", as(who), "DELETE"))).status).toBe(status);
    expect(await versions()).toBe(before);
  });

  it("refuses a save against a draft that was published meanwhile, and never rewrites a published version", async () => {
    await publishVersion([{ text: "Race base question", helpText: null, answerType: "FREE_TEXT" }]);
    expect((await put("cm", { questions: [{ text: "Race draft question", helpText: null, answerType: "FREE_TEXT" }] })).status).toBe(200);
    const draftRow = await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { publishedAt: null } });
    versionIds.push(draftRow.id);
    expect((await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"))).status).toBe(201);
    const before = await prisma.vendorReviewQuestion.findMany({ where: { versionId: draftRow.id }, orderBy: { position: "asc" } });
    const refused = await put("cm", { questions: [{ text: "Late edit", helpText: null, answerType: "FREE_TEXT" }], version: draftRow.version });
    expect(refused.status).toBe(409);
    expect(await prisma.vendorReviewQuestion.findMany({ where: { versionId: draftRow.id }, orderBy: { position: "asc" } })).toEqual(before);
    expect(await prisma.vendorReviewTemplateVersion.count({ where: { publishedAt: null } })).toBe(0);
  });

  it("serialises concurrent saves and publishes: each call succeeds or gets 409, and a published version is never changed", async () => {
    for (let round = 0; round < 8; round += 1) {
      await publishVersion([{ text: `Race base ${round}`, helpText: null, answerType: "FREE_TEXT" }]);
      const draft = [{ text: `Race draft ${round}`, helpText: null, answerType: "FREE_TEXT" }];
      expect((await put("cm", { questions: draft })).status).toBe(200);
      const draftRow = await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { publishedAt: null } });
      const edited = [{ text: `Race edit ${round}`, helpText: null, answerType: "FREE_TEXT" }];
      const [saved, publishedRes] = await Promise.all([
        put("cm", { questions: edited, version: draftRow.version }),
        POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST")),
      ]);
      expect([200, 409]).toContain(saved.status);
      expect([200, 201, 409]).toContain(publishedRes.status);
      const finalRow = await prisma.vendorReviewTemplateVersion.findUniqueOrThrow({ where: { id: draftRow.id }, include: { questions: true } });
      if (publishedRes.status === 409) {
        // Nothing published: only the save can have changed the draft.
        expect(finalRow.publishedAt).toBeNull();
      } else {
        // Published: its questions are exactly one of the two lists, and a late save was refused rather than applied after.
        expect(finalRow.publishedAt).not.toBeNull();
        expect(finalRow.questions).toHaveLength(1);
        expect([draft[0].text, edited[0].text]).toContain(finalRow.questions[0].text);
        if (saved.status === 409) expect(finalRow.questions[0].text).toBe(draft[0].text);
        else expect(finalRow.questions[0].text).toBe(edited[0].text);
      }
      versionIds.push(draftRow.id);
      await prisma.vendorReviewTemplateVersion.deleteMany({ where: { publishedAt: null } });
    }
  });

  it("lets an Admin read it but not a Viewer", async () => {
    expect((await GET_TEMPLATE(requestAs("/api/vendor-review-template", users.admin, "GET"))).status).toBe(200);
    expect((await GET_TEMPLATE(requestAs("/api/vendor-review-template", users.viewer, "GET"))).status).toBe(403);
    const view = await (await GET_TEMPLATE(requestAs("/api/vendor-review-template", users.admin, "GET"))).json();
    expect(view.canEdit).toBe(false);
  });

  it("validates the questions and writes nothing when they are wrong", async () => {
    const before = await versions();
    expect((await put("cm", { questions: [{ text: "  ", answerType: "FREE_TEXT" }] })).status).toBe(400);
    expect((await put("cm", { questions: [{ text: "Q", answerType: "UPLOAD" }] })).status).toBe(400);
    expect((await put("cm", { questions: [{ text: "Q", answerType: "FREE_TEXT", extra: 1 }] })).status).toBe(400);
    expect(await versions()).toBe(before);
  });

  it("publishes a draft as the next version, refuses an unchanged or empty draft, and keeps published versions frozen", async () => {
    const latest = await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { publishedAt: { not: null } }, orderBy: { version: "desc" }, include: { questions: true } });
    // Same as the published list: refused.
    expect((await put("cm", { questions: latest.questions.sort((x, y) => x.position - y.position).map((q) => ({ text: q.text, helpText: q.helpText, answerType: q.answerType })) })).status).toBe(200);
    expect((await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"))).status).toBe(409);
    // Empty: refused.
    expect((await put("cm", { questions: [] })).status).toBe(200);
    expect((await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"))).status).toBe(400);
    // Changed: published as the next version, and the older version is untouched.
    expect((await put("cm", { questions: [...QUESTIONS, { text: "Another question", answerType: "FREE_TEXT" }] })).status).toBe(200);
    const published = await POST_PUBLISH(requestAs("/api/vendor-review-template/publish", users.cm, "POST"));
    expect(published.status).toBe(201);
    expect((await published.json()).version).toBe(latest.version + 1);
    versionIds.push((await prisma.vendorReviewTemplateVersion.findFirstOrThrow({ where: { version: latest.version + 1 } })).id);
    const after = await prisma.vendorReviewQuestion.count({ where: { versionId: latest.id } });
    expect(after).toBe(latest.questions.length);
    expect((await DELETE_DRAFT(requestAs("/api/vendor-review-template/draft", users.cm, "DELETE"))).status).toBe(409); // no draft left
  });
});

describe("a review opens with the questionnaire version and the scope of that moment", { timeout: 60_000 }, () => {
  it("keeps its questions, answers and scope when the template changes and a System is linked afterwards", async () => {
    await publishVersion(); // the latest published version is the one a review opens with
    const s = await makeReview({ pin: false });
    const first = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId }, include: { templateVersion: { include: { questions: { orderBy: { position: "asc" } } } } } });
    expect(first.templateVersion?.questions).toHaveLength(2);
    expect((await prisma.vendorReviewScope.findMany({ where: { reviewId: s.reviewId } })).map((row) => row.systemId).sort()).toEqual([s.a, s.b].sort());
    const [q1, q2] = first.templateVersion!.questions;
    expect((await putAnswers(s, "owner", [{ questionId: q1.id, choice: "YES", comment: "Cert 2025" }, { questionId: q2.id, text: "A runbook" }])).status).toBe(200);

    // A newer version and a newly linked System change nothing about this review.
    const newer = await publishVersion([{ text: "A different question", answerType: "FREE_TEXT" }]);
    const late = await makeSystem(s.vendorId, "Late", "other", "ONBOARDED");
    const seen = await view(s, "cm");
    expect(seen.questions.map((q) => q.text)).toEqual(QUESTIONS.map((q) => q.text));
    expect(seen.answers).toHaveLength(2);
    expect(seen.review.templateVersion).toBe(first.templateVersion!.version);
    expect(seen.scope.map((system) => system.id)).not.toContain(late);
    expect(seen.addable.map((system) => system.id)).toEqual([late]); // linked now, so the reviewer may add it
    expect((await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } })).templateVersionId).toBe(first.templateVersionId);
    expect(newer).not.toBe(first.templateVersionId);
  });

  it("works with no questionnaire version: the review has zero questions and still submits", async () => {
    const s = await makeReview({ withB: false });
    await prisma.vendorReview.update({ where: { id: s.reviewId }, data: { templateVersionId: null } });
    const seen = await view(s, "owner");
    expect(seen.questions).toEqual([]);
    expect(seen.review.templateVersion).toBeNull();
    expect((await addEvidence(s, "owner", {})).status).toBe(201);
    expect((await submit(s, "owner")).status).toBe(201);
  });
});

describe("who can see and answer", { timeout: 60_000 }, () => {
  it("shows a review to Admins, Compliance Managers and its owner and reviewer only", async () => {
    const s = await makeReview();
    for (const who of ["admin", "cm", "cm2", "owner"]) expect((await GET_REVIEW(requestAs(base(s.vendorId, s.reviewId), users[who], "GET"), ctx(s.vendorId, s.reviewId))).status).toBe(200);
    for (const who of ["viewer", "other", "auditor"]) expect((await GET_REVIEW(requestAs(base(s.vendorId, s.reviewId), users[who], "GET"), ctx(s.vendorId, s.reviewId))).status).toBe(403);
    expect((await GET_REVIEW(requestAs(base(s.vendorId, s.reviewId), null, "GET"), ctx(s.vendorId, s.reviewId))).status).toBe(401);
    expect((await GET_REVIEW(requestAs(base(s.vendorId, "nope"), users.cm, "GET"), ctx(s.vendorId, "nope"))).status).toBe(404);
    const other = await makeReview();
    expect((await GET_REVIEW(requestAs(base(s.vendorId, other.reviewId), users.cm, "GET"), ctx(s.vendorId, other.reviewId))).status).toBe(404); // another Vendor's review
  });

  it("refuses anyone but the owner an answer or a reference, writing nothing", async () => {
    const s = await makeReview();
    const q = (await view(s, "owner")).questions[0];
    const before = await snapshot(s);
    for (const who of ["cm", "admin", "viewer", "other"]) {
      const status = who === "cm" || who === "admin" ? 403 : 403;
      expect((await putAnswers(s, who, [{ questionId: q.id, choice: "YES" }])).status).toBe(status);
      expect((await addEvidence(s, who, {})).status).toBe(403);
    }
    expect((await putAnswers(s, null, [{ questionId: q.id, choice: "YES" }])).status).toBe(401);
    expect(await snapshot(s)).toEqual(before);
  });

  it("refuses answers for a question outside the review's version or of the wrong type, and invalid references", async () => {
    const s = await makeReview();
    const [q1, q2] = (await view(s, "owner")).questions;
    const before = await snapshot(s);
    expect((await putAnswers(s, "owner", [{ questionId: "not-a-question", text: "x" }])).status).toBe(400);
    expect((await putAnswers(s, "owner", [{ questionId: q1.id, text: "free text on a yes/no question" }])).status).toBe(400);
    expect((await putAnswers(s, "owner", [{ questionId: q2.id, choice: "YES" }])).status).toBe(400);
    expect((await putAnswers(s, "owner", [{ questionId: q1.id, choice: "MAYBE" }])).status).toBe(400);
    expect((await addEvidence(s, "owner", { url: null, reference: null })).status).toBe(400);
    expect((await addEvidence(s, "owner", { url: "javascript:alert(1)" })).status).toBe(400);
    expect((await addEvidence(s, "owner", { title: "  " })).status).toBe(400);
    expect(await snapshot(s)).toEqual(before);
  });
});

describe("evidence references and gaps", { timeout: 60_000 }, () => {
  it("shows a gap for the System no evidence covers, and none once a relationship-wide reference exists", async () => {
    const s = await makeReview();
    expect((await view(s, "cm")).gaps.map((g) => g.id).sort()).toEqual([s.a, s.b].sort()); // nothing covers either yet
    expect((await addEvidence(s, "owner", { systemIds: [s.a] })).status).toBe(201);
    const seen = await view(s, "cm");
    expect(seen.gaps.map((g) => g.id)).toEqual([s.b]);
    expect((await addEvidence(s, "owner", { title: "Wide", systemIds: [] })).status).toBe(201);
    expect((await view(s, "cm")).gaps).toEqual([]);
  });

  it("refuses a reference that covers a System outside the scope or one the owner can't read, writing nothing", async () => {
    const s = await makeReview();
    const unscoped = await makeSystem(s.vendorId, "Unscoped", "other", "ONBOARDED"); // linked after the review opened
    const elsewhere = await makeSystem(null, "Elsewhere", "other", "ONBOARDED");
    const before = await snapshot(s);
    expect((await addEvidence(s, "owner", { systemIds: [unscoped] })).status).toBe(400);
    expect((await addEvidence(s, "owner", { systemIds: [elsewhere] })).status).toBe(400);
    expect((await addEvidence(s, "owner", { systemIds: [s.b] })).status).toBe(400); // B is a Draft the owner can't read
    expect(await snapshot(s)).toEqual(before);
  });

  it("hides a System-specific reference, and the System in the scope and gaps, from a reader who can't read the System", async () => {
    const s = await makeReview();
    const hidden = await prisma.vendorReviewEvidence.create({ data: { reviewId: s.reviewId, title: "Hidden B evidence", url: "https://example.com/b", createdById: users.cm, systems: { create: [{ systemId: s.b }] } } });
    const both = await prisma.vendorReviewEvidence.create({ data: { reviewId: s.reviewId, title: "A and B evidence", reference: "Binder 4", createdById: users.cm, systems: { create: [{ systemId: s.a }, { systemId: s.b }] } } });
    const aOnly = await addEvidence(s, "owner", { title: "A only", systemIds: [s.a] });
    expect(aOnly.status).toBe(201);

    const owner = await view(s, "owner");
    expect(owner.evidence.map((e) => e.title)).toEqual(["A only"]);
    expect(owner.scope.map((system) => system.id)).toEqual([s.a]);
    expect(owner.gaps).toEqual([]);
    expect(owner.hiddenGapCount).toBe(0); // B is covered (by evidence the owner can't see), so there is no gap
    expect(JSON.stringify(owner)).not.toContain(s.b);
    expect(JSON.stringify(owner)).not.toContain("Hidden B evidence");

    const reviewer = await view(s, "cm");
    expect(reviewer.hiddenGapCount).toBe(0);
    expect(reviewer.evidence.map((e) => e.title).sort()).toEqual(["A and B evidence", "A only", "Hidden B evidence"]);
    // The owner can't remove a reference they can't see.
    const before = await snapshot(s);
    const removed = await call(DELETE_EVIDENCE as never, s, `/evidence/${hidden.id}`, "owner", "DELETE", undefined, { evidenceId: hidden.id });
    expect(removed.status).toBe(404);
    expect(await snapshot(s)).toEqual(before);
    // A submitted revision filters the same way.
    expect((await submit(s, "owner")).status).toBe(201);
    const stored = (await view(s, "owner")).revisions[0].snapshot;
    expect(JSON.stringify(stored)).not.toContain(s.b);
    expect(JSON.stringify(stored)).not.toContain("Binder 4");
    expect(stored.evidence.map((e) => e.title)).toEqual(["A only"]);
    expect((await view(s, "cm")).revisions[0].snapshot.evidence).toHaveLength(3);
    expect(both.id).toBeTruthy();
  });

  it("counts a gap on a System the reader can't read, without naming it, in the view and in each revision", async () => {
    const s = await makeReview();
    expect((await addEvidence(s, "owner", { title: "A only", systemIds: [s.a] })).status).toBe(201); // B stays uncovered
    const owner = await view(s, "owner");
    expect(owner.gaps).toEqual([]);
    expect(owner.hiddenGapCount).toBe(1);
    expect(JSON.stringify(owner)).not.toContain(s.b);
    const reviewer = await view(s, "cm");
    expect(reviewer.gaps.map((g) => g.id)).toEqual([s.b]);
    expect(reviewer.hiddenGapCount).toBe(0);
    expect((await submit(s, "owner")).status).toBe(201);
    const afterOwner = await view(s, "owner");
    expect(afterOwner.revisions[0].snapshot.gaps).toEqual([]);
    expect(afterOwner.revisions[0].hiddenGapCount).toBe(1);
    expect(JSON.stringify(afterOwner)).not.toContain(s.b);
    const afterReviewer = await view(s, "cm");
    expect(afterReviewer.revisions[0].hiddenGapCount).toBe(0);
    expect(afterReviewer.revisions[0].snapshot.gaps.map((g) => g.id)).toEqual([s.b]);
  });

  it("lets the owner remove a reference they can see, until they submit", async () => {
    const s = await makeReview();
    const added = await (await addEvidence(s, "owner", {})).json();
    expect((await call(DELETE_EVIDENCE as never, s, `/evidence/${added.evidenceId}`, "cm", "DELETE", undefined, { evidenceId: added.evidenceId })).status).toBe(403);
    expect((await call(DELETE_EVIDENCE as never, s, `/evidence/${added.evidenceId}`, "owner", "DELETE", undefined, { evidenceId: added.evidenceId })).status).toBe(200);
    expect(await prisma.vendorReviewEvidence.count({ where: { reviewId: s.reviewId } })).toBe(0);
  });
});

describe("submitting and returning", { timeout: 60_000 }, () => {
  it("stores an immutable revision on each submit, with gaps, and keeps the due date", async () => {
    const s = await makeReview();
    const q = (await view(s, "owner")).questions;
    await putAnswers(s, "owner", [{ questionId: q[0].id, choice: "NO", comment: "In progress" }]);
    await addEvidence(s, "owner", { systemIds: [s.a] });
    const dueBefore = (await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } })).dueDate;

    const first = await submit(s, "owner");
    expect(first.status).toBe(201);
    const stored = await prisma.vendorReviewRevision.findFirstOrThrow({ where: { reviewId: s.reviewId, number: 1 } });
    const snap = stored.snapshot as { gaps: { id: string }[]; answers: { choice: string }[]; scope: unknown[] };
    expect(snap.gaps.map((g) => g.id)).toEqual([s.b]);
    expect(snap.answers[0].choice).toBe("NO");
    expect(snap.scope).toHaveLength(2);

    // Submitted: the owner can't edit, submit again or return it; the reviewer can return it.
    const frozen = await snapshot(s);
    expect((await putAnswers(s, "owner", [{ questionId: q[0].id, choice: "YES" }])).status).toBe(409);
    expect((await addEvidence(s, "owner", {})).status).toBe(409);
    expect((await submit(s, "owner")).status).toBe(409);
    expect((await call(POST_RETURN as never, s, "/return", "owner", "POST", { comment: "x" })).status).toBe(403);
    expect(await snapshot(s)).toEqual(frozen);

    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "Please add the B evidence" })).status).toBe(200);
    const returned = await view(s, "owner");
    expect(returned.review.returnComment).toBe("Please add the B evidence");
    expect(returned.can.answer).toBe(true);
    expect((await getVendorReviewTasks({ id: users.owner, role: "SYSTEM_OWNER" })).find((row) => row.href === `/vendors/${s.vendorId}/reviews/${s.reviewId}`)).toMatchObject({ status: "Returned for updates" });

    expect((await putAnswers(s, "owner", [{ questionId: q[0].id, choice: "YES", comment: "Done" }])).status).toBe(200);
    const second = await submit(s, "owner");
    expect((await second.json()).revision).toBe(2);
    const revisions = await prisma.vendorReviewRevision.findMany({ where: { reviewId: s.reviewId }, orderBy: { number: "asc" } });
    expect(revisions.map((r) => r.number)).toEqual([1, 2]);
    expect(revisions[0].snapshot).toEqual(stored.snapshot); // revision 1 is untouched
    expect((revisions[1].snapshot as { answers: { choice: string }[] }).answers[0].choice).toBe("YES");
    const after = await prisma.vendorReview.findUniqueOrThrow({ where: { id: s.reviewId } });
    expect(after.dueDate).toEqual(dueBefore);
    expect(after.returnedAt).toBeNull();
    expect(after.returnComment).toBeNull();
    const kinds = (await prisma.vendorReviewHistory.findMany({ where: { reviewId: s.reviewId }, orderBy: { createdAt: "asc" } })).map((h) => h.kind);
    expect(kinds).toEqual(["REVIEW_OPENED", "REVIEW_SUBMITTED", "REVIEW_RETURNED", "REVIEW_SUBMITTED"]);
  });

  it("refuses a submit by anyone but the owner, and by the reviewer, writing nothing", async () => {
    const s = await makeReview();
    const before = await snapshot(s);
    for (const who of ["cm", "cm2", "admin", "viewer", "other"]) expect((await submit(s, who)).status).toBe(403);
    expect((await submit(s, null)).status).toBe(401);
    expect(await snapshot(s)).toEqual(before);
    // Even if the reviewer were made the owner in the data, the reviewer can't submit.
    await prisma.vendorReview.update({ where: { id: s.reviewId }, data: { ownerId: users.cm } });
    const odd = await snapshot(s);
    expect((await submit(s, "cm")).status).toBe(403);
    expect(await snapshot(s)).toEqual(odd);
  });

  it("refuses a return by anyone but the reviewer, with no comment, or before a submit, writing nothing", async () => {
    const s = await makeReview();
    const before = await snapshot(s);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "Too early" })).status).toBe(409);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", {})).status).toBe(400);
    expect(await snapshot(s)).toEqual(before);
    await submit(s, "owner");
    const submitted = await snapshot(s);
    for (const who of ["owner", "cm2", "admin", "viewer"]) expect((await call(POST_RETURN as never, s, "/return", who, "POST", { comment: "x" })).status).toBe(403);
    expect((await call(POST_RETURN as never, s, "/return", "cm", "POST", { comment: "   " })).status).toBe(400);
    expect(await snapshot(s)).toEqual(submitted);
  });

  it("refuses every edit once the review is no longer open", async () => {
    const s = await makeReview();
    await prisma.vendorReview.update({ where: { id: s.reviewId }, data: { state: "ENDED" } });
    const before = await snapshot(s);
    expect((await addEvidence(s, "owner", {})).status).toBe(409);
    expect((await submit(s, "owner")).status).toBe(409);
    expect((await scope(s, "cm", { action: "remove", systemId: s.a, reason: "x" })).status).toBe(409);
    expect(await snapshot(s)).toEqual(before);
  });
});

describe("the scope", { timeout: 60_000 }, () => {
  it("lets the reviewer add a System linked now and remove one, each with a reason in the history", async () => {
    const s = await makeReview({ withB: false });
    const late = await makeSystem(s.vendorId, "Late", "other", "ONBOARDED");
    expect((await scope(s, "cm", { action: "add", systemId: late, reason: "Linked after the review opened" })).status).toBe(200);
    expect((await scope(s, "cm", { action: "remove", systemId: s.a, reason: "Decommissioned" })).status).toBe(200);
    expect((await prisma.vendorReviewScope.findMany({ where: { reviewId: s.reviewId } })).map((row) => row.systemId)).toEqual([late]);
    const history = await prisma.vendorReviewHistory.findMany({ where: { reviewId: s.reviewId, kind: { in: ["SCOPE_ADDED", "SCOPE_REMOVED"] } }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => [h.kind, h.reason, h.systemId, h.actorId])).toEqual([
      ["SCOPE_ADDED", "Linked after the review opened", late, users.cm],
      ["SCOPE_REMOVED", "Decommissioned", s.a, users.cm],
    ]);
    expect((await view(s, "cm")).history.map((h) => h.kind)).toContain("SCOPE_REMOVED");
  });

  it("refuses a scope change by anyone but the reviewer, without a reason, or for a System not linked to the Vendor, writing nothing", async () => {
    const s = await makeReview({ withB: false });
    const late = await makeSystem(s.vendorId, "Late", "other", "ONBOARDED");
    const elsewhere = await makeSystem(null, "Elsewhere", "other", "ONBOARDED");
    const before = await snapshot(s);
    for (const who of ["owner", "cm2", "admin", "viewer"]) expect((await scope(s, who, { action: "add", systemId: late, reason: "x" })).status).toBe(403);
    expect((await scope(s, "cm", { action: "add", systemId: late })).status).toBe(400);
    expect((await scope(s, "cm", { action: "add", systemId: late, reason: "  " })).status).toBe(400);
    expect((await scope(s, "cm", { action: "add", systemId: elsewhere, reason: "x" })).status).toBe(400);
    expect((await scope(s, "cm", { action: "add", systemId: s.a, reason: "x" })).status).toBe(409); // already in scope
    expect((await scope(s, "cm", { action: "remove", systemId: late, reason: "x" })).status).toBe(404); // not in scope
    expect((await scope(s, null, { action: "add", systemId: late, reason: "x" })).status).toBe(401);
    expect(await snapshot(s)).toEqual(before);
  });

  it("keeps a System in the scope when it is closed or unlinked later", async () => {
    const s = await makeReview();
    await prisma.system.update({ where: { id: s.a }, data: { evaluationClosedAt: new Date() } });
    await prisma.system.update({ where: { id: s.b }, data: { vendorId: null } });
    const seen = await view(s, "cm");
    expect(seen.scope.map((system) => [system.id, system.closed]).sort()).toEqual([[s.a, true], [s.b, false]].sort());
    expect(seen.gaps).toHaveLength(2);
  });
});

describe("reassigning the reviewer", { timeout: 60_000 }, () => {
  it("refuses a reviewer who submitted a revision of the open review", async () => {
    // A Compliance Manager owns the relationship, submits, and is then replaced as owner: they can't become the reviewer.
    const s = await makeReview({ ownerKey: "cm3", withB: false });
    expect((await submit(s, "cm3")).status).toBe(201);
    const reassign = (who: string, body: unknown) => POST_REASSIGN(requestAs(`/api/vendors/${s.vendorId}/review-programme/reassign`, users[who], "POST", body), ctx(s.vendorId));
    expect((await reassign("cm", { ownerId: users.owner, reason: "Moved" })).status).toBe(200);
    const before = await snapshot(s);
    const refused = await reassign("cm", { reviewerId: users.cm3, reason: "Swap" });
    expect(refused.status).toBe(409);
    expect((await refused.json()).error).toContain("submitted");
    expect(await snapshot(s)).toEqual(before);
    expect((await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: s.vendorId } })).reviewerId).toBe(users.cm);
    // A reviewer who never submitted is fine.
    expect((await reassign("cm", { reviewerId: users.cm2, reason: "Swap" })).status).toBe(200);
  });
});
