import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { POST as POST_CRITICAL } from "../[id]/critical/route";
import { GET as GET_PROGRAMME, PUT as PUT_PROGRAMME } from "../[id]/review-programme/route";
import { POST as POST_REASSIGN } from "../[id]/review-programme/reassign/route";
import { POST as POST_STOP } from "../[id]/review-programme/stop/route";
import { GET as GET_VENDOR } from "../[id]/route";
import { openDueVendorReviews } from "@/lib/vendor-reviews";

/** The Critical flag, the review programme, reassigning and stopping (#568): who may, what is refused, and that a refusal writes nothing. */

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
let n = 0;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = async (response: Response) => response.json();
const url = (id: string, tail = "") => `/api/vendors/${id}${tail}`;

async function makeVendor(extra: Record<string, unknown> = {}) {
  n += 1;
  const vendor = await prisma.vendor.create({ data: { name: `Test 568 Route Vendor ${n} ${SUFFIX}`, ...extra } });
  vendorIds.push(vendor.id);
  return vendor.id;
}

const programmeBody = (over: Record<string, unknown> = {}) => ({ ownerId: users.owner, reviewerId: users.cm2, firstDueDate: "2027-05-31", reason: "Pilot", ...over });
const put = (id: string, who: string | null, body: unknown) => PUT_PROGRAMME(requestAs(url(id, "/review-programme"), who ? users[who] : null, "PUT", body), ctx(id));

/** Everything a request on `id` could change. */
async function snapshot(id: string) {
  return {
    vendor: await prisma.vendor.findUniqueOrThrow({ where: { id } }),
    programme: await prisma.vendorReviewProgramme.findUnique({ where: { vendorId: id } }),
    reviews: await prisma.vendorReview.findMany({ where: { vendorId: id }, orderBy: { id: "asc" } }),
    reviewHistory: await prisma.vendorReviewHistory.count({ where: { vendorId: id } }),
    changes: await prisma.vendorChange.count({ where: { vendorId: id } }),
    events: await prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } }),
  };
}

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-568r-${key}-${SUFFIX}@example.com`, name: `Test 568 ${key}`, role } })).id;
  }
});

afterAll(async () => {
  await prisma.vendor.deleteMany({ where: { id: { in: vendorIds } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("POST /api/vendors/[id]/critical", { timeout: 30_000 }, () => {
  it.each(["admin", "cm"])("lets %s mark a Vendor Critical and clear it, each in the Vendor history with the reason", async (who) => {
    const id = await makeVendor();
    const mark = await POST_CRITICAL(requestAs(url(id, "/critical"), users[who], "POST", { critical: true, reason: "Hosts payroll" }), ctx(id));
    expect(mark.status).toBe(200);
    expect((await prisma.vendor.findUniqueOrThrow({ where: { id } })).critical).toBe(true);
    const clear = await POST_CRITICAL(requestAs(url(id, "/critical"), users[who], "POST", { critical: false, reason: "Replaced" }), ctx(id));
    expect(clear.status).toBe(200);
    const changes = await prisma.vendorChange.findMany({ where: { vendorId: id }, orderBy: { createdAt: "asc" } });
    expect(changes.map((c) => [c.kind, c.actorId])).toEqual([["CRITICAL_SET", users[who]], ["CRITICAL_CLEARED", users[who]]]);
    expect(changes[0].detail).toContain("Hosts payroll");
    expect(await prisma.changeEvent.count({ where: { actorId: users[who] } })).toBe(0); // no System record is touched
  });

  it.each([["owner"], ["viewer"], ["auditor"], [null]])("refuses %s and changes nothing", async (who) => {
    const id = await makeVendor();
    const before = await snapshot(id);
    const response = await POST_CRITICAL(requestAs(url(id, "/critical"), who ? users[who] : null, "POST", { critical: true, reason: "x" }), ctx(id));
    expect(response.status).toBe(who ? 403 : 401);
    expect(await snapshot(id)).toEqual(before);
  });

  it("refuses a missing reason, a repeat, an unknown Vendor, and clearing while a schedule runs, each writing nothing", async () => {
    const id = await makeVendor({ critical: true });
    const before = await snapshot(id);
    const call = (body: unknown, vendor = id) => POST_CRITICAL(requestAs(url(vendor, "/critical"), users.cm, "POST", body), ctx(vendor));
    expect((await call({ critical: false })).status).toBe(400);
    expect((await call({ critical: true, reason: "again" })).status).toBe(409);
    expect((await call({ critical: true, reason: "x" }, "no-such-vendor")).status).toBe(404);
    expect(await snapshot(id)).toEqual(before);

    expect((await put(id, "cm", programmeBody())).status).toBe(200);
    const running = await snapshot(id);
    const clear = await call({ critical: false, reason: "no longer" });
    expect(clear.status).toBe(409);
    expect(await snapshot(id)).toEqual(running);
  });
});

describe("PUT /api/vendors/[id]/review-programme", { timeout: 30_000 }, () => {
  it("lets a Compliance Manager set the programme on a Critical Vendor, recording who and why", async () => {
    const id = await makeVendor({ critical: true });
    const response = await put(id, "cm", programmeBody());
    expect(response.status).toBe(200);
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: id } });
    expect(programme).toMatchObject({ ownerId: users.owner, reviewerId: users.cm2 });
    expect(programme.firstDueDate.toISOString().slice(0, 10)).toBe("2027-05-31");
    expect(programme.nextDueDate).toEqual(programme.firstDueDate);
    expect(await prisma.vendorReviewHistory.findMany({ where: { vendorId: id } })).toMatchObject([{ kind: "PROGRAMME_SET", reason: "Pilot", actorId: users.cm }]);
    expect(await prisma.vendorChange.count({ where: { vendorId: id } })).toBe(0); // not in the history everyone reads
    expect(await prisma.changeEvent.count({ where: { actorId: users.cm } })).toBe(0);
  });

  it("refuses, writing nothing: a Viewer, a System Owner, an Admin, no one signed in, a non-Critical Vendor, a reviewer equal to the owner, a reviewer who is not a Compliance Manager, a deactivated owner, a bad date, no reason", async () => {
    const id = await makeVendor({ critical: true });
    const plain = await makeVendor();
    await prisma.user.update({ where: { id: users.other }, data: { deactivatedAt: new Date() } });
    try {
      const before = await snapshot(id);
      const beforePlain = await snapshot(plain);
      for (const [who, expected] of [["viewer", 403], ["owner", 403], ["admin", 403], [null, 401]] as const) {
        expect((await put(id, who, programmeBody())).status).toBe(expected);
      }
      expect((await put(plain, "cm", programmeBody())).status).toBe(409);
      expect((await put(id, "cm", programmeBody({ ownerId: users.cm2, reviewerId: users.cm2 }))).status).toBe(400);
      expect((await put(id, "cm", programmeBody({ reviewerId: users.owner }))).status).toBe(400); // a System Owner is not a Compliance Manager
      expect((await put(id, "cm", programmeBody({ reviewerId: users.admin }))).status).toBe(400);
      expect((await put(id, "cm", programmeBody({ ownerId: users.other }))).status).toBe(400); // deactivated
      expect((await put(id, "cm", programmeBody({ ownerId: "no-such-user" }))).status).toBe(400);
      expect((await put(id, "cm", programmeBody({ firstDueDate: "2027-02-30" }))).status).toBe(400);
      expect((await put(id, "cm", programmeBody({ reason: " " }))).status).toBe(400);
      expect((await put("no-such-vendor", "cm", programmeBody())).status).toBe(404);
      expect(await snapshot(id)).toEqual(before);
      expect(await snapshot(plain)).toEqual(beforePlain);
    } finally {
      await prisma.user.update({ where: { id: users.other }, data: { deactivatedAt: null } });
    }
  });

  it("refuses a retired Vendor and, while a review is open, any change of the programme", async () => {
    const retired = await makeVendor({ critical: true, retiredAt: new Date() });
    expect((await put(retired, "cm", programmeBody())).status).toBe(409);
    expect(await prisma.vendorReviewProgramme.count({ where: { vendorId: retired } })).toBe(0);

    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody({ firstDueDate: "2027-05-31" }));
    await openDueVendorReviews(new Date("2027-05-10T02:00:00Z"), { vendorIds: [id] });
    const open = await snapshot(id);
    expect(open.reviews).toHaveLength(1);
    expect((await put(id, "cm", programmeBody({ firstDueDate: "2030-01-01" }))).status).toBe(409);
    expect(await snapshot(id)).toEqual(open);
  });
});

describe("GET /api/vendors/[id]/review-programme: who sees it", { timeout: 30_000 }, () => {
  it("shows it to an Admin, a Compliance Manager and the named owner and reviewer, and refuses everyone else, the Vendor page's own API included", async () => {
    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody());
    const get = (who: string | null) => GET_PROGRAMME(requestAs(url(id, "/review-programme"), who ? users[who] : null, "GET"), ctx(id));
    for (const who of ["admin", "cm", "cm3", "owner", "cm2"]) {
      const response = await get(who);
      expect(response.status).toBe(200);
      const body = await json(response);
      expect(body.programme).toMatchObject({ owner: { id: users.owner }, reviewer: { id: users.cm2 }, nextDueDate: "2027-05-31" });
      expect(body.canManage).toBe(who === "cm" || who === "cm2" || who === "cm3");
      // Only a Compliance Manager gets the lists of people the forms offer.
      expect(body.people === null).toBe(!body.canManage);
    }
    for (const [who, status] of [["other", 403], ["viewer", 403], ["auditor", 403], [null, 401]] as const) expect((await get(who)).status).toBe(status);
    expect((await GET_PROGRAMME(requestAs(url("no-such", "/review-programme"), users.cm, "GET"), ctx("no-such"))).status).toBe(404);

    // The Vendor's basic profile, open to everyone, carries nothing of the programme: no reviews, owner or reviewer.
    const profile = await json(await GET_VENDOR(requestAs(url(id), users.other, "GET"), ctx(id)));
    expect(JSON.stringify(profile)).not.toMatch(/reviewer|review-programme|"programme"|Test 568 owner/i);
  });
});

describe("POST /api/vendors/[id]/review-programme/reassign", { timeout: 30_000 }, () => {
  const reassign = (id: string, who: string | null, body: unknown) => POST_REASSIGN(requestAs(url(id, "/review-programme/reassign"), who ? users[who] : null, "POST", body), ctx(id));

  async function openReviewFor(label: string) {
    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody({ firstDueDate: "2027-05-31" }));
    await openDueVendorReviews(new Date("2027-05-10T02:00:00Z"), { vendorIds: [id] });
    expect(label).toBeTruthy();
    return id;
  }

  it("reassigns the owner and reviewer of the programme and the open review, keeping the due date, and records who and why", async () => {
    const id = await openReviewFor("keeps date");
    const [review] = await prisma.vendorReview.findMany({ where: { vendorId: id } });
    const response = await reassign(id, "cm", { ownerId: users.other, reviewerId: users.cm3, reason: "Owner left the team" });
    expect(response.status).toBe(200);
    const programme = await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: id } });
    const after = await prisma.vendorReview.findUniqueOrThrow({ where: { id: review.id } });
    expect([programme.ownerId, programme.reviewerId, after.ownerId, after.reviewerId]).toEqual([users.other, users.cm3, users.other, users.cm3]);
    expect(after.dueDate).toEqual(review.dueDate);
    expect(programme.nextDueDate).toEqual(review.dueDate);
    expect(after.state).toBe("OPEN");
    const history = await prisma.vendorReviewHistory.findMany({ where: { vendorId: id, kind: "REASSIGNED" } });
    expect(history).toMatchObject([{ reason: "Owner left the team", actorId: users.cm, reviewId: review.id }]);
  });

  it("refuses, writing nothing: not a Compliance Manager, no running schedule, nothing to change, a reviewer equal to the owner, a reviewer who is not an eligible Compliance Manager, an inactive owner, no reason", async () => {
    const id = await openReviewFor("refusals");
    const none = await makeVendor({ critical: true });
    await prisma.user.update({ where: { id: users.auditor }, data: { deactivatedAt: new Date() } });
    try {
      const before = await snapshot(id);
      const beforeNone = await snapshot(none);
      for (const [who, expected] of [["viewer", 403], ["owner", 403], ["admin", 403], [null, 401]] as const) {
        expect((await reassign(id, who, { ownerId: users.other, reason: "x" })).status).toBe(expected);
      }
      expect((await reassign(none, "cm", { ownerId: users.other, reason: "x" })).status).toBe(409);
      expect((await reassign(id, "cm", { ownerId: users.owner, reviewerId: users.cm2, reason: "x" })).status).toBe(409);
      expect((await reassign(id, "cm", { reviewerId: users.owner, reason: "x" })).status).toBe(400); // owner is the current owner and not a CM
      expect((await reassign(id, "cm", { ownerId: users.cm3, reviewerId: users.cm3, reason: "x" })).status).toBe(400);
      expect((await reassign(id, "cm", { ownerId: users.cm2, reason: "x" })).status).toBe(400); // would equal the current reviewer
      expect((await reassign(id, "cm", { reviewerId: users.admin, reason: "x" })).status).toBe(400);
      expect((await reassign(id, "cm", { ownerId: users.auditor, reason: "x" })).status).toBe(400); // deactivated
      expect((await reassign(id, "cm", { ownerId: users.other })).status).toBe(400);
      expect((await reassign(id, "cm", { reason: "x" })).status).toBe(400);
      expect(await snapshot(id)).toEqual(before);
      expect(await snapshot(none)).toEqual(beforeNone);
    } finally {
      await prisma.user.update({ where: { id: users.auditor }, data: { deactivatedAt: null } });
    }
  });
});

describe("POST /api/vendors/[id]/review-programme/stop", { timeout: 30_000 }, () => {
  const stop = (id: string, who: string | null, body: unknown) => POST_STOP(requestAs(url(id, "/review-programme/stop"), who ? users[who] : null, "POST", body), ctx(id));

  it("ends the open review with the reason, stops the schedule and opens no further review", async () => {
    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody({ firstDueDate: "2027-05-31" }));
    await openDueVendorReviews(new Date("2027-05-10T02:00:00Z"), { vendorIds: [id] });
    const response = await stop(id, "cm", { reason: "Contract ended" });
    expect(response.status).toBe(200);
    const [review] = await prisma.vendorReview.findMany({ where: { vendorId: id } });
    expect(review).toMatchObject({ state: "ENDED", endedReason: "Contract ended", endedById: users.cm });
    expect(await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: id } })).toMatchObject({ stoppedReason: "Contract ended", stoppedById: users.cm });
    expect((await prisma.vendorReviewHistory.findMany({ where: { vendorId: id } })).map((h) => h.kind).sort()).toEqual(["REVIEW_ENDED", "REVIEW_OPENED", "PROGRAMME_SET", "SCHEDULE_STOPPED"].sort());
    for (const now of ["2027-05-20", "2028-05-20", "2030-01-01"]) {
      expect((await openDueVendorReviews(new Date(`${now}T02:00:00Z`), { vendorIds: [id] })).opened).toBe(0);
    }
    expect(await prisma.vendorReview.count({ where: { vendorId: id } })).toBe(1);
    // Clearing Critical is allowed once the schedule is stopped, and the history stays.
    expect((await POST_CRITICAL(requestAs(url(id, "/critical"), users.cm, "POST", { critical: false, reason: "Ended" }), ctx(id))).status).toBe(200);
    expect(await prisma.vendorReviewHistory.count({ where: { vendorId: id } })).toBe(4);
  });

  it("can restart a stopped schedule from a new first due date", async () => {
    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody());
    await stop(id, "cm", { reason: "Paused" });
    expect((await put(id, "cm", programmeBody({ firstDueDate: "2028-01-15", reason: "Back" }))).status).toBe(200);
    expect(await prisma.vendorReviewProgramme.findUniqueOrThrow({ where: { vendorId: id } })).toMatchObject({ stoppedAt: null, stoppedReason: null });
  });

  it("refuses, writing nothing: not a Compliance Manager, no running schedule, no reason", async () => {
    const id = await makeVendor({ critical: true });
    await put(id, "cm", programmeBody());
    const before = await snapshot(id);
    for (const [who, expected] of [["viewer", 403], ["owner", 403], ["admin", 403], [null, 401]] as const) expect((await stop(id, who, { reason: "x" })).status).toBe(expected);
    expect((await stop(id, "cm", {})).status).toBe(400);
    expect((await stop(id, "cm", { reason: "  " })).status).toBe(400);
    expect(await snapshot(id)).toEqual(before);

    await stop(id, "cm", { reason: "Done" });
    const stopped = await snapshot(id);
    expect((await stop(id, "cm", { reason: "Again" })).status).toBe(409);
    expect(await snapshot(id)).toEqual(stopped);
    expect((await stop("no-such", "cm", { reason: "x" })).status).toBe(404);
  });
});
