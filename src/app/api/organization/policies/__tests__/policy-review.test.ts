// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { listPolicies, listPoliciesLinkedToControl, loadPolicyView, updatePolicy } from "@/lib/organization-policies";
import { addMonths, dayOf } from "@/lib/organization-policy-rules";
import { getPolicyReviewTasks } from "@/lib/policy-review-tasks";
import { completeReview } from "@/lib/organization-policy-review";
import { POST as REVIEW } from "../[id]/review/route";
import { POST as SUBMIT } from "../[id]/versions/[versionId]/submit/route";
import { POST as DECIDE } from "../[id]/versions/[versionId]/decision/route";

/**
 * Organization Policies, slice 4 (#613): the owner's review. Who may complete it, when it opens (30 days before the date) and shows
 * Overdue, how both outcomes move the schedule, a deactivated owner, a cadence change, concurrent completions, and the history a
 * reader must not see. Every refusal asserts the database is unchanged.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = { admin: "ADMIN", admin2: "ADMIN", cm: "COMPLIANCE_MANAGER", owner: "SYSTEM_OWNER", other: "SYSTEM_OWNER", viewer: "VIEWER" };
const users: Record<string, string> = {};
let controlId: string;
const policyIds: string[] = [];
const DAY = 86_400_000;
const today = () => new Date(`${dayOf(new Date())}T00:00:00Z`);
/** A UTC day `months` months earlier (the clamp mirrors `addMonths`, which only goes forward). */
function minusMonths(from: Date, months: number): Date {
  const total = from.getUTCMonth() - months;
  const year = from.getUTCFullYear() + Math.floor(total / 12);
  const month = ((total % 12) + 12) % 12;
  const last = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  return new Date(Date.UTC(year, month, Math.min(from.getUTCDate(), last)));
}
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const vCtx = (id: string, versionId: string) => ({ params: Promise.resolve({ id, versionId }) });
const review = (who: string | null, id: string, body: unknown) => REVIEW(requestAs(`/api/organization/policies/${id}/review`, who ? users[who] : null, "POST", body), idCtx(id));

/**
 * An approved 1.0 policy whose next review date falls `daysToReview` days from today (cadence 12 months unless given): the version
 * was published that many days short of a cadence ago.
 */
async function policy(daysToReview: number, over: { cadenceMonths?: number; owner?: string; withCopy?: boolean } = {}) {
  const cadenceMonths = over.cadenceMonths ?? 12;
  const publishedOn = minusMonths(new Date(today().getTime() + daysToReview * DAY), cadenceMonths);
  const created = await prisma.organizationPolicy.create({
    data: {
      title: `Test 613 Policy ${suffix} ${policyIds.length}`,
      ownerId: users[over.owner ?? "owner"],
      audience: "ROLES",
      audienceRoles: ["VIEWER"],
      cadenceMonths,
      createdById: users.admin,
      controls: { create: [{ controlId }] },
    },
  });
  policyIds.push(created.id);
  const version = await prisma.organizationPolicyVersion.create({
    data: {
      policyId: created.id,
      state: "APPROVED",
      documentUrl: "https://docs.example.test/613/v1",
      summary: "First version",
      authorId: users.admin,
      submittedById: users.admin,
      submittedAt: publishedOn,
      revision: "MAJOR",
      versionMajor: 1,
      versionMinor: 0,
      approvedById: users.admin2,
      approvedAt: publishedOn,
      publishedOn,
      ...(over.withCopy === false ? {} : { file: { create: { fileName: "policy.pdf", contentType: "application/pdf", size: 4, data: Buffer.from("text"), sha256: "0".repeat(64) } } }),
    },
  });
  return { id: created.id, versionId: version.id, publishedOn };
}

async function snapshot(policyId: string) {
  return {
    reviews: await prisma.organizationPolicyReview.findMany({ where: { policyId }, orderBy: { id: "asc" } }),
    versions: await prisma.organizationPolicyVersion.findMany({ where: { policyId }, orderBy: { id: "asc" } }),
    history: await prisma.organizationPolicyHistory.findMany({ where: { policyId }, orderBy: { id: "asc" } }),
  };
}
const ownerRows = async (policyId: string) => (await getPolicyReviewTasks({ id: users.owner, role: "SYSTEM_OWNER" })).filter((row) => row.href.endsWith(policyId));
const actor = (who: string) => ({ id: users[who], role: ROLES[who] ?? ("ADMIN" as UserRole) });
const viewOf = async (who: string, id: string) => (await loadPolicyView(actor(who), id))!;

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) users[key] = (await prisma.user.create({ data: { email: `test-613-${key}-${suffix}@example.com`, name: `Test 613 ${key}`, role } })).id;
  users.goneOwner = (await prisma.user.create({ data: { email: `test-613-gone-${suffix}@example.com`, name: "Test 613 gone", role: "SYSTEM_OWNER", deactivatedAt: new Date() } })).id;
  controlId = (await prisma.control.create({ data: { code: `TEST613-${suffix}`, title: "Test 613 control", description: "x", category: "Security", applicability: "ORGANIZATIONAL" } })).id;
});

afterAll(async () => {
  await prisma.organizationPolicy.deleteMany({ where: { id: { in: policyIds } } });
  await prisma.control.deleteMany({ where: { id: controlId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("who may complete a review (#613)", () => {
  it("lets only the owner, and refuses everyone else with nothing written", async () => {
    const p = await policy(10);
    const before = await snapshot(p.id);
    for (const who of ["other", "cm", "admin", "viewer"]) {
      const response = await review(who, p.id, { outcome: "NO_CHANGE" });
      expect(response.status, who).toBe(403);
    }
    expect((await review(null, p.id, { outcome: "NO_CHANGE" })).status).toBe(401);
    expect(await snapshot(p.id)).toEqual(before);
    expect((await review("owner", p.id, { outcome: "NO_CHANGE" })).status).toBe(201);
  });

  it("answers 404 to a manager and 403 to everyone else for a policy that does not exist, and 400 for a bad body", async () => {
    expect((await review("cm", "nope", { outcome: "NO_CHANGE" })).status).toBe(404);
    expect((await review("owner", "nope", { outcome: "NO_CHANGE" })).status).toBe(403);
    const p = await policy(10);
    const before = await snapshot(p.id);
    expect((await review("owner", p.id, { outcome: "LATER" })).status).toBe(400);
    expect((await review("owner", p.id, {})).status).toBe(400);
    expect(await snapshot(p.id)).toEqual(before);
  });
});

describe("when the review opens (#613)", () => {
  it("is refused before 30 days ahead and allowed from then on, and after the date (Overdue)", async () => {
    const early = await policy(45);
    const before = await snapshot(early.id);
    const refused = await review("owner", early.id, { outcome: "NO_CHANGE" });
    expect(refused.status).toBe(409);
    expect(await snapshot(early.id)).toEqual(before);
    expect((await viewOf("owner", early.id)).review).toMatchObject({ state: "SCHEDULED", canComplete: false });

    const due = await policy(20);
    expect((await viewOf("owner", due.id)).review).toMatchObject({ state: "DUE", canComplete: true });
    expect((await review("owner", due.id, { outcome: "NO_CHANGE" })).status).toBe(201);

    const overdue = await policy(-10);
    expect((await viewOf("owner", overdue.id)).review).toMatchObject({ state: "OVERDUE", canComplete: true });
    expect((await review("owner", overdue.id, { outcome: "NO_CHANGE", note: "Still right" })).status).toBe(201);
    expect(await prisma.organizationPolicyReview.findFirstOrThrow({ where: { policyId: overdue.id } })).toMatchObject({ note: "Still right", outcome: "NO_CHANGE", completedById: users.owner });
  });

  it("shows the owner's My tasks item from 30 days before the date, Overdue after it, and nothing before", async () => {
    // Published 2026-01-15, every 12 months: the date is 2027-01-15, the item opens 2026-12-16.
    const base = await policy(300);
    const publishedOn = new Date("2026-01-15T00:00:00Z");
    await prisma.organizationPolicyVersion.update({ where: { id: base.versionId }, data: { publishedOn } });
    const rowsAt = async (iso: string) => (await getPolicyReviewTasks({ id: users.owner, role: "SYSTEM_OWNER" }, new Date(`${iso}T12:00:00Z`))).filter((row) => row.id === `${base.id}:policy-review`);
    expect(await rowsAt("2026-12-15")).toEqual([]);
    expect(await rowsAt("2026-12-16")).toEqual([expect.objectContaining({ kind: "Policy review", status: "Review due", tone: "warn", href: `/organization/policies/${base.id}`, subtitle: "You are the owner · review due 15 Jan 2027" })]);
    expect((await rowsAt("2027-01-15"))[0]).toMatchObject({ status: "Review due" });
    expect(await rowsAt("2027-01-16")).toEqual([expect.objectContaining({ status: "Overdue", tone: "danger", subtitle: "You are the owner · review due 15 Jan 2027 · Overdue" })]);
    expect((await rowsAt("2029-06-01"))[0]).toMatchObject({ status: "Overdue" });
    // Nobody else gets the owner's item.
    expect((await getPolicyReviewTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" }, new Date("2027-01-16T12:00:00Z"))).filter((row) => row.id === `${base.id}:policy-review`)).toEqual([]);
    expect((await getPolicyReviewTasks({ id: users.admin, role: "ADMIN" }, new Date("2027-01-16T12:00:00Z"))).filter((row) => row.href.endsWith(base.id))).toEqual([]);
  });
});

describe("both outcomes move the schedule (#613)", () => {
  it("No change: the next date is today plus the cadence, the item goes, history and review row are written", async () => {
    const p = await policy(5);
    const response = await review("owner", p.id, { outcome: "NO_CHANGE", note: "Checked the controls" });
    expect(response.status).toBe(201);
    const body = await response.json();
    expect(body).toMatchObject({ outcome: "NO_CHANGE", draftId: null, nextReviewOn: dayOf(addMonths(today(), 12)) });
    const view = await viewOf("owner", p.id);
    expect(view.review).toMatchObject({ state: "SCHEDULED", nextOn: dayOf(addMonths(today(), 12)), canComplete: false });
    expect(view.current?.nextReviewOn).toBe(dayOf(addMonths(today(), 12)));
    expect(view.review?.entries).toEqual([expect.objectContaining({ outcome: "NO_CHANGE", versionLabel: "1.0", completedByName: "Test 613 owner", note: "Checked the controls" })]);
    const history = await prisma.organizationPolicyHistory.findMany({ where: { policyId: p.id, kind: "REVIEW_COMPLETED" } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ actorId: users.owner, versionId: p.versionId });
    expect(history[0].detail).toContain("no change");
    expect(await ownerRows(p.id)).toEqual([]);
    expect(await prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } })).toBe(0);
    // A second completion has nothing open.
    expect((await review("owner", p.id, { outcome: "NO_CHANGE" })).status).toBe(409);
    expect(await prisma.organizationPolicyReview.count({ where: { policyId: p.id } })).toBe(1);
  });

  it("Revise: starts a draft from the current version, keeps the date until the new version is approved, then restarts from its publication day", async () => {
    const p = await policy(-3);
    const response = await review("owner", p.id, { outcome: "REVISE" });
    expect(response.status).toBe(201);
    const { draftId, nextReviewOn } = await response.json();
    expect(nextReviewOn).toBeNull();
    const draft = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: draftId }, include: { file: true } });
    expect(draft).toMatchObject({ state: "DRAFT", policyId: p.id, documentUrl: "https://docs.example.test/613/v1", summary: "First version", authorId: users.owner });
    expect(draft.file).toMatchObject({ fileName: "policy.pdf", size: 4, uploadedById: users.owner });
    const kinds = (await prisma.organizationPolicyHistory.findMany({ where: { policyId: p.id }, orderBy: { createdAt: "asc" } })).map((h) => h.kind);
    expect(kinds).toEqual(expect.arrayContaining(["REVIEW_COMPLETED", "DRAFT_CREATED", "DRAFT_COPY_ATTACHED"]));

    // The review counts as done, but the date has not moved and there is no item and nothing overdue.
    let view = await viewOf("owner", p.id);
    expect(view.review).toMatchObject({ state: "IN_REVISION", canComplete: false, canRevise: false });
    expect(view.current?.nextReviewOn).toBeNull();
    expect(await ownerRows(p.id)).toEqual([]);
    expect((await review("owner", p.id, { outcome: "NO_CHANGE" })).status).toBe(409);

    // Approving the new version (an Admin who did not submit it) makes its publication day the base.
    expect((await SUBMIT(requestAs(`/api/organization/policies/${p.id}/versions/${draftId}/submit`, users.admin, "POST"), vCtx(p.id, draftId))).status).toBe(200);
    const decided = await DECIDE(requestAs(`/api/organization/policies/${p.id}/versions/${draftId}/decision`, users.admin2, "POST", { decision: "APPROVE", revision: "MINOR" }), vCtx(p.id, draftId));
    expect(decided.status).toBe(200);
    view = await viewOf("owner", p.id);
    expect(view.current?.label).toBe("1.1");
    expect(view.review).toMatchObject({ state: "SCHEDULED", nextOn: dayOf(addMonths(today(), 12)) });
  });

  it("Revise is refused with 409 and nothing changes while a draft or a submitted version exists", async () => {
    const p = await policy(0);
    const draft = await prisma.organizationPolicyVersion.create({ data: { policyId: p.id, state: "DRAFT", documentUrl: "https://docs.example.test/613/d", authorId: users.admin } });
    const before = await snapshot(p.id);
    const refused = await review("owner", p.id, { outcome: "REVISE" });
    expect(refused.status).toBe(409);
    expect(await snapshot(p.id)).toEqual(before);
    // No change is still possible: the review is of the current version.
    expect((await review("owner", p.id, { outcome: "NO_CHANGE" })).status).toBe(201);
    await prisma.organizationPolicyVersion.update({ where: { id: draft.id }, data: { state: "SUBMITTED", submittedById: users.admin, submittedAt: new Date() } });
    const p2 = await policy(0);
    await prisma.organizationPolicyVersion.create({ data: { policyId: p2.id, state: "SUBMITTED", documentUrl: "https://docs.example.test/613/s", authorId: users.admin, submittedById: users.admin, submittedAt: new Date() } });
    const before2 = await snapshot(p2.id);
    expect((await review("owner", p2.id, { outcome: "REVISE" })).status).toBe(409);
    expect(await snapshot(p2.id)).toEqual(before2);
  });

  it("changing the cadence moves the next date from the last review or the publication day, with no rewrite", async () => {
    const p = await policy(200);
    expect((await viewOf("owner", p.id)).review?.nextOn).toBe(dayOf(addMonths(p.publishedOn, 12)));
    expect((await updatePolicy(actor("cm"), p.id, { cadenceMonths: 6 })).ok).toBe(true);
    expect((await viewOf("owner", p.id)).review?.nextOn).toBe(dayOf(addMonths(p.publishedOn, 6)));
    // After a review the base is the review day.
    await prisma.organizationPolicyReview.create({ data: { policyId: p.id, versionId: p.versionId, outcome: "NO_CHANGE", completedById: users.owner, completedAt: new Date(today().getTime() + 12 * 3_600_000) } });
    expect((await viewOf("owner", p.id)).review?.nextOn).toBe(dayOf(addMonths(today(), 6)));
    expect((await updatePolicy(actor("cm"), p.id, { cadenceMonths: 24 })).ok).toBe(true);
    expect((await viewOf("owner", p.id)).review?.nextOn).toBe(dayOf(addMonths(today(), 24)));
    // A review that predates the current version's publication day never counts.
    const later = await policy(100);
    await prisma.organizationPolicyReview.create({ data: { policyId: later.id, versionId: later.versionId, outcome: "NO_CHANGE", completedById: users.owner, completedAt: new Date(later.publishedOn.getTime() - 40 * DAY) } });
    expect((await viewOf("owner", later.id)).review?.nextOn).toBe(dayOf(addMonths(later.publishedOn, 12)));
  });
});

describe("a deactivated owner (#613)", () => {
  it("lets a Compliance Manager or an Admin complete the review, refuses the rest, and tells every Compliance Manager", async () => {
    const p = await policy(10, { owner: "goneOwner" });
    const view = await viewOf("cm", p.id);
    expect(view.owner.deactivated).toBe(true);
    expect(view.review).toMatchObject({ state: "DUE", canComplete: true });
    expect((await viewOf("admin", p.id)).review?.canComplete).toBe(true);

    const before = await snapshot(p.id);
    expect((await review("other", p.id, { outcome: "NO_CHANGE" })).status).toBe(403);
    expect((await review("viewer", p.id, { outcome: "NO_CHANGE" })).status).toBe(403);
    expect((await review("goneOwner", p.id, { outcome: "NO_CHANGE" })).status).toBe(401);
    expect(await snapshot(p.id)).toEqual(before);

    const cmRows = (await getPolicyReviewTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" })).filter((row) => row.href.endsWith(p.id));
    expect(cmRows).toEqual([expect.objectContaining({ id: `${p.id}:policy-no-owner`, status: "Policy without an owner", tone: "warn" })]);
    const cm2 = await prisma.user.create({ data: { email: `test-613-cm2-${suffix}@example.com`, name: "Test 613 cm2", role: "COMPLIANCE_MANAGER" } });
    users.cm2 = cm2.id;
    expect((await getPolicyReviewTasks({ id: cm2.id, role: "COMPLIANCE_MANAGER" })).some((row) => row.id === `${p.id}:policy-no-owner`)).toBe(true);
    // Admins and the old owner get no item.
    expect((await getPolicyReviewTasks({ id: users.admin, role: "ADMIN" })).filter((row) => row.href.endsWith(p.id))).toEqual([]);
    expect((await getPolicyReviewTasks({ id: users.goneOwner, role: "SYSTEM_OWNER" })).filter((row) => row.href.endsWith(p.id))).toEqual([]);

    const done = await review("cm", p.id, { outcome: "NO_CHANGE" });
    expect(done.status).toBe(201);
    const row = await prisma.organizationPolicyReview.findFirstOrThrow({ where: { policyId: p.id } });
    expect(row.completedById).toBe(users.cm);
    const history = await prisma.organizationPolicyHistory.findFirstOrThrow({ where: { policyId: p.id, kind: "REVIEW_COMPLETED" } });
    expect(history.detail).toContain("the owner is deactivated");

    const p2 = await policy(10, { owner: "goneOwner" });
    expect((await review("admin", p2.id, { outcome: "NO_CHANGE" })).status).toBe(201);
    // The item for the policy without an owner stays until someone names an owner.
    expect((await getPolicyReviewTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" })).some((row) => row.id === `${p.id}:policy-no-owner`)).toBe(true);
    expect((await updatePolicy(actor("cm"), p.id, { ownerId: users.owner })).ok).toBe(true);
    expect((await getPolicyReviewTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" })).some((row) => row.id === `${p.id}:policy-no-owner`)).toBe(false);
  });
});

describe("concurrent completions (#613)", () => {
  it("yield one: the other finds the review no longer open", async () => {
    const p = await policy(5);
    const responses = await Promise.all([review("owner", p.id, { outcome: "NO_CHANGE" }), review("owner", p.id, { outcome: "NO_CHANGE" }), review("owner", p.id, { outcome: "REVISE" })]);
    expect(responses.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.organizationPolicyReview.count({ where: { policyId: p.id } })).toBe(1);
  });
});

describe("a monthly cadence (#613)", () => {
  it("can be completed once: in February the next review is 28 days away and still not open on the day it was completed", async () => {
    const p = await policy(5, { cadenceMonths: 1 });
    // Published 2027-01-15, so the review is due 2027-02-15 and open on 2027-02-10; a month from then is only 28 days.
    await prisma.organizationPolicyVersion.update({ where: { id: p.versionId }, data: { publishedOn: new Date("2027-01-15T00:00:00Z") } });
    const now = new Date("2027-02-10T10:00:00Z");
    const results = await Promise.all([completeReview(actor("owner"), p.id, { outcome: "NO_CHANGE" }, now), completeReview(actor("owner"), p.id, { outcome: "NO_CHANGE" }, now)]);
    expect(results.map((r) => (r.ok ? 201 : r.status)).sort()).toEqual([201, 409]);
    const later = await completeReview(actor("owner"), p.id, { outcome: "NO_CHANGE" }, new Date("2027-02-23T10:00:00Z"));
    expect(later.ok ? 201 : later.status).toBe(409);
    expect(await prisma.organizationPolicyReview.count({ where: { policyId: p.id } })).toBe(1);
  });
});

describe("what a reader sees (#613)", () => {
  it("gives staff the timeline with acknowledgement counts and names, and a reader no history, review or acknowledgement detail", async () => {
    const p = await policy(100);
    await prisma.organizationPolicyAcknowledgement.create({ data: { userId: users.viewer, versionId: p.versionId } });
    const owner = await viewOf("owner", p.id);
    const acks = owner.history.find((line) => line.kind === "ACKNOWLEDGEMENTS");
    expect(acks).toMatchObject({ versionLabel: "1.0", actorName: "Readers", acknowledgements: { count: 1, people: [expect.objectContaining({ name: "Test 613 viewer" })] } });
    expect(owner.history.find((line) => line.kind === "VERSION_PUBLISHED")).toMatchObject({ versionLabel: "1.0", actorName: "Test 613 admin2" });
    expect(owner.history.every((line) => line.actorName && line.createdAt)).toBe(true);
    expect(owner.acknowledgements).toEqual({ readers: expect.any(Number), outstanding: expect.any(Number) });

    const reader = await viewOf("viewer", p.id);
    expect(reader.history).toEqual([]);
    expect(reader.review).toBeNull();
    expect(reader.acknowledgements).toBeNull();
    expect(JSON.stringify(reader)).not.toContain("Test 613 viewer");
    expect(reader.mineOpen).toBe(false);
    const listed = (await listPolicies(actor("viewer"))).find((row) => row.id === p.id)!;
    expect(listed).toMatchObject({ review: null, acknowledgements: null, mineOpen: false });
    const staffRow = (await listPolicies(actor("cm"))).find((row) => row.id === p.id)!;
    expect(staffRow.review).toMatchObject({ state: "SCHEDULED" });
  });

  it("shows the policy on its linked Control with the current version, and review and acknowledgement state only to staff", async () => {
    const p = await policy(100);
    const asReader = (await prisma.$transaction((tx) => listPoliciesLinkedToControl(tx, actor("viewer"), controlId))).find((c) => c.id === p.id)!;
    expect(asReader).toMatchObject({ currentLabel: "1.0", documentUrl: "https://docs.example.test/613/v1", ownerName: "Test 613 owner", review: null, acknowledgements: null, mineOpen: true });
    const asOwner = (await prisma.$transaction((tx) => listPoliciesLinkedToControl(tx, actor("owner"), controlId))).find((c) => c.id === p.id)!;
    expect(asOwner.review).toMatchObject({ state: "SCHEDULED" });
    expect(asOwner.acknowledgements).not.toBeNull();
  });
});
