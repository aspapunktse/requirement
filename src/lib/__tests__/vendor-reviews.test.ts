import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { completeVendorReviewCycle, openDueVendorReviews, setReviewProgramme, stopReviewSchedule, VendorReviewError } from "@/lib/vendor-reviews";
import { getVendorReviewTasks } from "@/lib/vendor-review-tasks";
import { formatDate, parseDate } from "@/lib/vendor-review-rules";

/**
 * Opening and completing Vendor reviews (#568): the nightly job opens one review 30 days before the due date, however often or
 * however concurrently it runs; an open review stays open (Overdue) past the next annual date; completing it moves the schedule on
 * to the next future date of the original cycle; the database itself refuses a second open review. Fixtures only (CI's database is
 * migrated, not seeded), every Vendor and User removed afterwards.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;
const users: Record<string, string> = {};
const vendorIds: string[] = [];
const d = (text: string) => parseDate(text)!;
const at = (text: string) => new Date(`${text}T02:00:00Z`);

async function makeUser(key: string, role: UserRole) {
  users[key] = (await prisma.user.create({ data: { email: `test-568-${key}-${SUFFIX}@example.com`, name: `Test 568 ${key}`, role } })).id;
}

async function makeVendor(label: string, firstDue: string, extra: { critical?: boolean; retired?: boolean; stopped?: boolean; ownerKey?: string; reviewerKey?: string } = {}) {
  const vendor = await prisma.vendor.create({
    data: {
      name: `Test 568 ${label} ${SUFFIX}`,
      critical: extra.critical ?? true,
      ...(extra.retired && { retiredAt: new Date() }),
      reviewProgramme: {
        create: {
          ownerId: users[extra.ownerKey ?? "owner"],
          reviewerId: users[extra.reviewerKey ?? "cm1"],
          firstDueDate: d(firstDue),
          nextDueDate: d(firstDue),
          ...(extra.stopped && { stoppedAt: new Date(), stoppedReason: "ended" }),
        },
      },
    },
  });
  vendorIds.push(vendor.id);
  return vendor.id;
}

const reviewsOf = (vendorId: string) => prisma.vendorReview.findMany({ where: { vendorId }, orderBy: { dueDate: "asc" } });
const run = (now: Date) => openDueVendorReviews(now, { vendorIds });

beforeAll(async () => {
  for (const [key, role] of [["owner", "SYSTEM_OWNER"], ["cm1", "COMPLIANCE_MANAGER"], ["cm2", "COMPLIANCE_MANAGER"], ["viewer", "VIEWER"]] as [string, UserRole][]) await makeUser(key, role);
});

afterAll(async () => {
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } }); // programme, reviews and history cascade
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("the nightly job opens a review 30 days before the due date (#568)", { timeout: 60_000 }, () => {
  it("opens exactly one on day 30, not on day 31, and nothing more on a rerun or a concurrent run", async () => {
    const vendorId = await makeVendor("Day30", "2027-03-31");
    await run(at("2027-02-28")); // 31 days before
    expect(await reviewsOf(vendorId)).toHaveLength(0);

    const first = await run(at("2027-03-01")); // 30 days before
    expect(first.opened).toBe(1);
    const [review] = await reviewsOf(vendorId);
    expect(formatDate(review.dueDate)).toBe("2027-03-31");
    expect(review).toMatchObject({ state: "OPEN", ownerId: users.owner, reviewerId: users.cm1 });

    expect((await run(at("2027-03-02"))).opened).toBe(0);
    const racing = await Promise.all([run(at("2027-03-03")), run(at("2027-03-03")), run(at("2027-03-03")), run(at("2027-03-03"))]);
    expect(racing.reduce((sum, summary) => sum + summary.opened, 0)).toBe(0);
    expect(racing.every((summary) => summary.failed === 0)).toBe(true);
    expect(await reviewsOf(vendorId)).toHaveLength(1);
    expect(await prisma.vendorReviewHistory.count({ where: { vendorId, kind: "REVIEW_OPENED" } })).toBe(1);
  });

  it("opens one review when several runs start at once on a fresh programme", async () => {
    const vendorId = await makeVendor("Concurrent", "2027-06-30");
    const results = await Promise.all(Array.from({ length: 6 }, () => run(at("2027-06-15"))));
    expect(results.reduce((sum, summary) => sum + summary.opened, 0)).toBe(1);
    expect(results.every((summary) => summary.failed === 0)).toBe(true);
    expect(await reviewsOf(vendorId)).toHaveLength(1);
    expect(await prisma.vendorReviewHistory.count({ where: { vendorId, kind: "REVIEW_OPENED" } })).toBe(1);
  });

  it("opens nothing for a Vendor that is not Critical, is retired, or whose schedule was stopped", async () => {
    const ids = [
      await makeVendor("NotCritical", "2027-03-31", { critical: false }),
      await makeVendor("Retired", "2027-03-31", { retired: true }),
      await makeVendor("Stopped", "2027-03-31", { stopped: true }),
    ];
    await run(at("2027-03-20"));
    for (const id of ids) expect(await reviewsOf(id)).toHaveLength(0);
  });

  it("keeps an overdue review open past the next annual date, creating no second one", async () => {
    const vendorId = await makeVendor("Overdue", "2027-03-31");
    await run(at("2027-03-10"));
    await run(at("2028-04-20")); // more than a year late: the next annual date (2028-03-31) has passed too
    const reviews = await reviewsOf(vendorId);
    expect(reviews).toHaveLength(1);
    expect(reviews[0].state).toBe("OPEN");
    expect(formatDate(reviews[0].dueDate)).toBe("2027-03-31");
  });
});

describe("completeVendorReviewCycle moves the schedule on (#568)", { timeout: 60_000 }, () => {
  const complete = (reviewId: string, now: Date) => prisma.$transaction((tx) => completeVendorReviewCycle(tx, reviewId, { now, actorId: users.cm1 }));

  it("sets the next future date on the original cycle after a late completion, with no catch-up reviews", async () => {
    const vendorId = await makeVendor("Late", "2027-03-31");
    await run(at("2027-03-10"));
    const [review] = await reviewsOf(vendorId);
    const result = await complete(review.id, at("2029-05-10")); // two years late
    expect(formatDate(result.nextDueDate)).toBe("2030-03-31");
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId } });
    expect(formatDate(programme.nextDueDate)).toBe("2030-03-31");
    expect(formatDate(programme.firstDueDate)).toBe("2027-03-31");
    expect(await prisma.vendorReview.findUniqueOrThrow({ where: { id: review.id } })).toMatchObject({ state: "COMPLETED" });
    expect((await run(at("2029-05-11"))).opened).toBe(0); // 2030-03-31 is far off, and the skipped years make no review
    expect(await reviewsOf(vendorId)).toHaveLength(1);
    expect(await prisma.vendorReviewHistory.count({ where: { vendorId, kind: "REVIEW_COMPLETED", actorId: users.cm1 } })).toBe(1);
  });

  it("moves an early completion to next year, not back to the same date, and the next review opens 30 days before it", async () => {
    const vendorId = await makeVendor("Early", "2027-03-31");
    await run(at("2027-03-05"));
    const [review] = await reviewsOf(vendorId);
    const result = await complete(review.id, at("2027-03-10"));
    expect(formatDate(result.nextDueDate)).toBe("2028-03-31");
    expect((await run(at("2028-02-29"))).opened).toBe(0);
    expect((await run(at("2028-03-01"))).opened).toBe(1);
    expect((await reviewsOf(vendorId)).map((r) => [formatDate(r.dueDate), r.state])).toEqual([["2027-03-31", "COMPLETED"], ["2028-03-31", "OPEN"]]);
  });

  it("keeps the series anchored to a 29 Feb first due date", async () => {
    const vendorId = await makeVendor("Leap", "2028-02-29");
    await run(at("2028-02-10"));
    const [review] = await reviewsOf(vendorId);
    expect(formatDate((await complete(review.id, at("2028-03-05"))).nextDueDate)).toBe("2029-02-28");
    await run(at("2029-02-01"));
    const next = (await reviewsOf(vendorId))[1];
    expect(formatDate((await complete(next.id, at("2029-02-20"))).nextDueDate)).toBe("2030-02-28");
  });

  it("refuses a review that is not open or does not exist, and changes nothing", async () => {
    const vendorId = await makeVendor("Twice", "2027-03-31");
    await run(at("2027-03-10"));
    const [review] = await reviewsOf(vendorId);
    await complete(review.id, at("2027-03-12"));
    const before = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId } });
    await expect(complete(review.id, at("2027-03-13"))).rejects.toBeInstanceOf(VendorReviewError);
    await expect(complete("no-such-review", at("2027-03-13"))).rejects.toBeInstanceOf(VendorReviewError);
    expect(await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId } })).toEqual(before);
    expect(await prisma.vendorReviewHistory.count({ where: { vendorId, kind: "REVIEW_COMPLETED" } })).toBe(1);
  });
});

describe("a restarted or stale schedule moves on (#568)", { timeout: 60_000 }, () => {
  const cm = () => ({ id: users.cm1, role: "COMPLIANCE_MANAGER" as const });

  it("restarts after a stop with the same first due date on the next unused series date, and opens exactly one review", async () => {
    const vendorId = await makeVendor("Restart", "2027-03-31");
    await run(at("2027-03-10"));
    expect((await stopReviewSchedule(cm(), vendorId, "Paused")).status).toBe(200);
    const result = await setReviewProgramme(cm(), vendorId, { ownerId: users.owner, reviewerId: users.cm1, firstDueDate: d("2027-03-31"), reason: "Back" });
    expect(result.status).toBe(200);
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId } });
    expect(formatDate(programme.nextDueDate)).toBe("2028-03-31");
    expect(formatDate(programme.firstDueDate)).toBe("2027-03-31");
    const only = (now: Date) => openDueVendorReviews(now, { vendorIds: [vendorId] });
    const summaries = await Promise.all([only(at("2028-03-05")), only(at("2028-03-05"))]);
    expect(summaries.reduce((sum, summary) => sum + summary.opened, 0)).toBe(1);
    expect((await reviewsOf(vendorId)).map((r) => [formatDate(r.dueDate), r.state])).toEqual([["2027-03-31", "ENDED"], ["2028-03-31", "OPEN"]]);
  });

  it("advances a stale next due date that hits an existing review, instead of counting it as existing for ever", async () => {
    const vendorId = await makeVendor("Stale", "2027-03-31");
    await run(at("2027-03-10"));
    await prisma.vendorReview.updateMany({ where: { vendorId }, data: { state: "ENDED" } });
    // Set by hand: the programme runs again but still aims at the date of the ended review.
    const only = (now: Date) => openDueVendorReviews(now, { vendorIds: [vendorId] });
    const first = await only(at("2027-03-20"));
    expect(first).toMatchObject({ opened: 0, advanced: 1, failed: 0 });
    expect(formatDate((await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId } })).nextDueDate)).toBe("2028-03-31");
    expect((await only(at("2027-03-21"))).opened).toBe(0); // 2028-03-31 is not 30 days away yet
    expect((await only(at("2028-03-05"))).opened).toBe(1);
    expect((await reviewsOf(vendorId)).map((r) => r.state)).toEqual(["ENDED", "OPEN"]);
  });
});

describe("the database refuses a second open review (#568)", { timeout: 30_000 }, () => {
  it("refuses a second open review for one Vendor, and a second review for the same due date", async () => {
    const vendorId = await makeVendor("Unique", "2027-03-31");
    const data = { vendorId, ownerId: users.owner, reviewerId: users.cm1 };
    await prisma.vendorReview.create({ data: { ...data, dueDate: d("2027-03-31") } });
    // Another open review for a different date: the partial unique index.
    await expect(prisma.vendorReview.create({ data: { ...data, dueDate: d("2028-03-31") } })).rejects.toMatchObject({ code: "P2002" });
    // The same date again, even once the first is no longer open: the unique key on the Vendor and the due date.
    await prisma.vendorReview.updateMany({ where: { vendorId }, data: { state: "ENDED" } });
    await expect(prisma.vendorReview.create({ data: { ...data, dueDate: d("2027-03-31") } })).rejects.toMatchObject({ code: "P2002" });
    // A closed review does not block the next one.
    await prisma.vendorReview.create({ data: { ...data, dueDate: d("2028-03-31") } });
    expect(await reviewsOf(vendorId)).toHaveLength(2);
  });
});

describe("My tasks: Vendor review rows (#568)", { timeout: 60_000 }, () => {
  it("gives the owner a due row from when the review opens, flagged Overdue past its date, and no row to anyone else", async () => {
    const vendorId = await makeVendor("TaskDue", "2027-03-31");
    const rowsOf = async (user: { id: string; role: UserRole }, now: Date) => (await getVendorReviewTasks(user, now)).filter((row) => row.title.includes(`TaskDue ${SUFFIX}`));
    expect(await rowsOf({ id: users.owner, role: "SYSTEM_OWNER" }, at("2027-03-01"))).toHaveLength(0); // not opened yet
    await run(at("2027-03-01"));

    const due = await rowsOf({ id: users.owner, role: "SYSTEM_OWNER" }, at("2027-03-05"));
    expect(due).toHaveLength(1);
    const review = await prisma.vendorReview.findFirstOrThrow({ where: { vendorId } });
    expect(due[0]).toMatchObject({ status: "Due", href: `/vendors/${vendorId}/reviews/${review.id}` });
    expect(due[0].subtitle).toContain("31 Mar 2027");
    expect((await rowsOf({ id: users.owner, role: "SYSTEM_OWNER" }, at("2028-05-01")))[0]).toMatchObject({ status: "Overdue", tone: "danger" });
    await prisma.vendorReview.update({ where: { id: review.id }, data: { returnedAt: new Date(), returnComment: "More evidence" } });
    expect((await rowsOf({ id: users.owner, role: "SYSTEM_OWNER" }, at("2027-03-05")))[0]).toMatchObject({ status: "Returned for updates" });
    await prisma.vendorReview.update({ where: { id: review.id }, data: { returnedAt: null, returnComment: null } });
    expect(await rowsOf({ id: users.viewer, role: "VIEWER" }, at("2027-03-05"))).toHaveLength(0);
    expect(await rowsOf({ id: users.cm1, role: "COMPLIANCE_MANAGER" }, at("2027-03-05"))).toHaveLength(0); // the reviewer's task is slice 4
    await prisma.vendorReview.updateMany({ where: { vendorId }, data: { state: "COMPLETED" } });
    expect(await rowsOf({ id: users.owner, role: "SYSTEM_OWNER" }, at("2027-03-05"))).toHaveLength(0);
  });

  it("gives every Compliance Manager a reassignment row when the owner or reviewer is unavailable, and none otherwise", async () => {
    const goneOwner = await makeUser("goneOwner", "SYSTEM_OWNER").then(() => makeVendor("GoneOwner", "2027-03-31", { ownerKey: "goneOwner" }));
    const demoted = await makeUser("demoted", "COMPLIANCE_MANAGER").then(() => makeVendor("Demoted", "2027-03-31", { reviewerKey: "demoted" }));
    const fine = await makeVendor("Fine", "2027-03-31");
    const rows = async (user: { id: string; role: UserRole }) =>
      (await getVendorReviewTasks(user, at("2027-03-05"))).filter((row) => row.id.endsWith(":vendor-review-reassign") && row.title.includes(SUFFIX)).map((row) => row.id);

    expect(await rows({ id: users.cm1, role: "COMPLIANCE_MANAGER" })).toEqual([]);
    await prisma.user.update({ where: { id: users.goneOwner }, data: { deactivatedAt: new Date() } });
    await prisma.user.update({ where: { id: users.demoted }, data: { role: "VIEWER" } });
    for (const key of ["cm1", "cm2"]) {
      expect((await rows({ id: users[key], role: "COMPLIANCE_MANAGER" })).sort()).toEqual([`${goneOwner}:vendor-review-reassign`, `${demoted}:vendor-review-reassign`].sort());
    }
    expect(await rows({ id: users.viewer, role: "VIEWER" })).toEqual([]);
    expect(await rows({ id: users.owner, role: "ADMIN" })).toEqual([]);
    expect(fine).toBeTruthy();
    // A stopped schedule or a retired Vendor is not asked about.
    await prisma.vendorReviewProgramme.update({ where: { vendorId: goneOwner }, data: { stoppedAt: new Date() } });
    await prisma.vendor.update({ where: { id: demoted }, data: { retiredAt: new Date() } });
    expect(await rows({ id: users.cm1, role: "COMPLIANCE_MANAGER" })).toEqual([]);
  });
});
