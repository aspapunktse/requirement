import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET as GET_SETTINGS, PATCH as PATCH_SETTINGS } from "@/app/api/settings/route";
import { DELETE as DELETE_INFORMATION_TYPE } from "@/app/api/information-types/[id]/route";
import { readAppSettings } from "@/lib/app-settings";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";

/**
 * The Processing Activity record (#646): who reads and edits, what must exist, the history, and the Privacy Review Group setting.
 * The setting is global, so everything that sets it is in this one file; it is deleted in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const SETTING_KEY = "privacy.reviewGroup";
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  owner: "SYSTEM_OWNER",
  member: "VIEWER",
  sysOwner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  stranger: "SYSTEM_OWNER",
  deactivated: "SYSTEM_OWNER",
};
const users: Record<string, string> = {};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const activityIds: string[] = [];
let groupId: string;
let otherGroupId: string;
let systemId: string;
let draftSystemId: string;
let typeId: string;
let vendorId: string;
let retiredVendorId: string;

const body = (extra: Record<string, unknown> = {}) => ({
  name: `Test 646 Payroll ${suffix}`,
  purpose: "Pay employees",
  ownerId: users.owner,
  categoriesOfPeople: "Employees",
  retention: "7 years",
  recipients: "Payroll bureau",
  ...extra,
});
const create = async (userKey: string, extra: Record<string, unknown> = {}) => {
  const response = await POST(requestAs("/api/processing-activities", users[userKey], "POST", body(extra)));
  const json = await response.json();
  if (response.status === 201) activityIds.push(json.activity.id);
  return { status: response.status, json };
};
const patch = async (userKey: string | null, id: string, payload: unknown) => {
  const response = await PATCH(requestAs(`/api/processing-activities/${id}`, userKey ? users[userKey] : null, "PATCH", payload), ctx(id));
  return { status: response.status, json: await response.json() };
};
const read = async (userKey: string | null, id: string) => {
  const response = await GET_ONE(requestAs(`/api/processing-activities/${id}`, userKey ? users[userKey] : null, "GET"), ctx(id));
  return { status: response.status, json: await response.json() };
};
const snapshot = async (id: string) =>
  JSON.stringify(await prisma.processingActivity.findUnique({ where: { id }, include: { systems: true, informationTypes: true, vendors: true, transfers: true, history: true } }));

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-646-${key}-${suffix}@example.com`, name: `Test 646 ${key}`, role, deactivatedAt: key === "deactivated" ? new Date() : null } })).id;
  }
  groupId = (await prisma.reviewGroup.create({ data: { name: `Test 646 Privacy ${suffix}`, members: { connect: { id: users.member } } } })).id;
  otherGroupId = (await prisma.reviewGroup.create({ data: { name: `Test 646 Other ${suffix}` } })).id;
  systemId = (await prisma.system.create({ data: { name: `Test 646 Payroll System ${suffix}`, ownerId: users.sysOwner, status: "ONBOARDED" } })).id;
  draftSystemId = (await prisma.system.create({ data: { name: `Test 646 Secret Draft ${suffix}`, ownerId: users.other, status: "DRAFT" } })).id;
  typeId = (await prisma.informationType.create({ data: { name: `Test 646 Type ${suffix}`, sensitivityLevel: 2 } })).id;
  vendorId = (await prisma.vendor.create({ data: { name: `Qzxw646 Active ${suffix}` } })).id;
  retiredVendorId = (await prisma.vendor.create({ data: { name: `Qzxw646 Retired ${suffix}`, retiredAt: new Date(), retiredReason: "Test" } })).id;
  await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: groupId }, update: { value: groupId } });
});

afterAll(async () => {
  await prisma.processingActivity.deleteMany({ where: { id: { in: activityIds } } });
  await prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } });
  await prisma.changeEvent.deleteMany({ where: { actorId: users.admin } });
  await prisma.system.deleteMany({ where: { id: { in: [systemId, draftSystemId] } } });
  await prisma.informationType.deleteMany({ where: { id: typeId } });
  await prisma.vendor.deleteMany({ where: { id: { in: [vendorId, retiredVendorId] } } });
  await prisma.reviewGroup.deleteMany({ where: { id: { in: [groupId, otherGroupId] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("creating a Processing Activity", () => {
  it("records the activity, its links and transfers, and a CREATED history row", async () => {
    const { status, json } = await create("owner", {
      systemIds: [systemId],
      informationTypeIds: [typeId],
      vendorIds: [vendorId],
      transfers: [{ country: "United States", safeguard: "STANDARD_CONTRACTUAL_CLAUSES", vendorId }],
    });
    expect(status).toBe(201);
    expect(json.activity).toMatchObject({ purpose: "Pay employees", canEdit: true, hiddenSystemCount: 0 });
    expect(json.activity.systems.map((s: { id: string }) => s.id)).toEqual([systemId]);
    expect(json.activity.transfers[0]).toMatchObject({ country: "United States", safeguard: "STANDARD_CONTRACTUAL_CLAUSES", vendorId });
    const history = await prisma.processingActivityHistory.findMany({ where: { activityId: json.activity.id } });
    expect(history.map((h) => [h.kind, h.actorId])).toEqual([["CREATED", users.owner]]);
  });

  it("refuses an unsigned request with 401 and changes nothing", async () => {
    const before = await prisma.processingActivity.count({ where: { name: { contains: suffix } } });
    const response = await POST(requestAs("/api/processing-activities", null, "POST", body()));
    expect(response.status).toBe(401);
    expect(await prisma.processingActivity.count({ where: { name: { contains: suffix } } })).toBe(before);
  });

  it.each([
    ["a missing purpose", { purpose: "" }],
    ["a blank name", { name: "   " }],
    ["an unknown field", { surprise: true }],
    ["a bad safeguard", { transfers: [{ country: "Peru", safeguard: "MAYBE" }] }],
    ["a transfer with no country", { transfers: [{ country: "", safeguard: "DEROGATION" }] }],
  ])("refuses %s with 400 and writes nothing", async (_label, extra) => {
    const before = await prisma.processingActivity.count({ where: { name: { contains: suffix } } });
    expect((await create("owner", extra)).status).toBe(400);
    expect(await prisma.processingActivity.count({ where: { name: { contains: suffix } } })).toBe(before);
  });

  it("refuses a linked System, Information Type or Vendor that does not exist, and a retired Vendor", async () => {
    const before = await prisma.processingActivity.count({ where: { name: { contains: suffix } } });
    expect((await create("owner", { systemIds: ["missing-system"] })).json.error).toMatch(/System does not exist/);
    expect((await create("owner", { informationTypeIds: ["missing-type"] })).json.error).toMatch(/Information Type does not exist/);
    expect((await create("owner", { vendorIds: ["missing-vendor"] })).json.error).toMatch(/Vendor does not exist/);
    expect((await create("owner", { transfers: [{ country: "India", safeguard: "DEROGATION", vendorId: "missing-vendor" }] })).status).toBe(400);
    const retired = await create("owner", { vendorIds: [retiredVendorId] });
    expect(retired.status).toBe(400);
    expect(retired.json.error).toMatch(/retired/);
    expect(await prisma.processingActivity.count({ where: { name: { contains: suffix } } })).toBe(before);
  });

  it("lets only an Admin or a Privacy Review Group member name someone else as owner, and only an active owner", async () => {
    const before = await prisma.processingActivity.count({ where: { name: { contains: suffix } } });
    expect((await create("other", { ownerId: users.owner })).status).toBe(403);
    expect(await prisma.processingActivity.count({ where: { name: { contains: suffix } } })).toBe(before);
    expect((await create("admin", { ownerId: users.deactivated })).status).toBe(400);
    expect((await create("admin", { ownerId: users.owner })).status).toBe(201);
    expect((await create("member", { ownerId: users.other })).status).toBe(201);
  });
});

describe("who reads", () => {
  let activityId: string;
  beforeAll(async () => {
    activityId = (await create("owner", { name: `Test 646 Readable ${suffix}`, systemIds: [systemId, draftSystemId] })).json.activity.id;
  });

  it("lets the owner, a Privacy Review Group member, an Admin and the owner of a linked System read it", async () => {
    for (const key of ["owner", "member", "admin", "sysOwner"]) expect((await read(key, activityId)).status).toBe(200);
  });

  it("returns 404 to anyone else, and none in their list", async () => {
    expect((await read("stranger", activityId)).status).toBe(404);
    expect((await read(null, activityId)).status).toBe(401);
    const list = await (await GET(requestAs("/api/processing-activities", users.stranger, "GET"))).json();
    expect(list.activities.map((a: { id: string }) => a.id)).not.toContain(activityId);
  });

  it("lists it for the owner, the System owner and the group member", async () => {
    for (const key of ["owner", "sysOwner", "member", "admin"]) {
      const list = await (await GET(requestAs("/api/processing-activities", users[key], "GET"))).json();
      expect(list.activities.map((a: { id: string }) => a.id)).toContain(activityId);
    }
  });

  it("names only the linked Systems the reader can see, and shows history to editors only", async () => {
    const asSysOwner = (await read("sysOwner", activityId)).json.activity;
    expect(asSysOwner.systems.map((s: { id: string }) => s.id)).toEqual([systemId]);
    expect(asSysOwner.hiddenSystemCount).toBe(1);
    expect(JSON.stringify(asSysOwner)).not.toContain("Secret Draft");
    expect(asSysOwner.canEdit).toBe(false);
    expect(asSysOwner.history).toBeNull();
    const asOwner = (await read("owner", activityId)).json.activity;
    expect(asOwner.history).toHaveLength(1);
  });
});

describe("who edits", () => {
  let activityId: string;
  beforeAll(async () => {
    activityId = (await create("owner", { name: `Test 646 Editable ${suffix}`, systemIds: [systemId, draftSystemId] })).json.activity.id;
  });

  it("lets the owner, a group member and an Admin edit, each with a history row", async () => {
    for (const [key, purpose] of [["owner", "By owner"], ["member", "By member"], ["admin", "By admin"]] as const) {
      const result = await patch(key, activityId, { purpose });
      expect(result.status).toBe(200);
      expect(result.json.activity.purpose).toBe(purpose);
    }
    const history = await prisma.processingActivityHistory.findMany({ where: { activityId, kind: "EDITED" }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.actorId)).toEqual([users.owner, users.member, users.admin]);
  });

  it("refuses a reader who may not edit with 403, and a stranger with 404, and writes nothing", async () => {
    const before = await snapshot(activityId);
    expect((await patch("sysOwner", activityId, { purpose: "Hijacked" })).status).toBe(403);
    expect((await patch("stranger", activityId, { purpose: "Hijacked" })).status).toBe(404);
    expect((await patch(null, activityId, { purpose: "Hijacked" })).status).toBe(401);
    expect(await snapshot(activityId)).toBe(before);
  });

  it("refuses invalid input and a nonexistent link with nothing changed, even after other fields were valid", async () => {
    const before = await snapshot(activityId);
    expect((await patch("owner", activityId, { purpose: "New purpose", systemIds: ["missing"] })).status).toBe(400);
    expect((await patch("owner", activityId, { retention: "" })).status).toBe(400);
    expect((await patch("owner", activityId, {})).status).toBe(400);
    expect((await patch("owner", activityId, { ownerId: users.deactivated })).status).toBe(400);
    expect((await patch("owner", activityId, { vendorIds: [retiredVendorId] })).status).toBe(400);
    expect(await snapshot(activityId)).toBe(before);
  });

  it("keeps links to Systems the editor can't see, and records only the names they can", async () => {
    const result = await patch("owner", activityId, { systemIds: [] });
    expect(result.status).toBe(200);
    const links = await prisma.processingActivitySystem.findMany({ where: { activityId } });
    expect(links.map((l) => l.systemId)).toEqual([draftSystemId]);
    const last = (await prisma.processingActivityHistory.findMany({ where: { activityId }, orderBy: { createdAt: "desc" }, take: 1 }))[0];
    expect(last.detail).toContain("removed");
    expect(last.detail).not.toContain("Secret Draft");
  });

  it("keeps a System the editor can't see out of the history they read", async () => {
    const own = (await create("owner", { name: `Test 646 Hidden ${suffix}` })).json.activity.id;
    expect((await patch("admin", own, { systemIds: [draftSystemId] })).status).toBe(200);
    const asOwner = (await read("owner", own)).json.activity;
    expect(asOwner.history.some((h: { detail: string }) => h.detail.includes("1 added"))).toBe(true);
    expect(JSON.stringify(asOwner)).not.toContain("Secret Draft");
  });

  it("changes links and transfers, and writes no history for a change that changes nothing", async () => {
    expect((await patch("owner", activityId, { informationTypeIds: [typeId], vendorIds: [vendorId], transfers: [{ country: "Japan", safeguard: "ADEQUACY_DECISION" }] })).status).toBe(200);
    const stored = await prisma.processingActivity.findUniqueOrThrow({ where: { id: activityId }, include: { informationTypes: true, vendors: true, transfers: true } });
    expect([stored.informationTypes.length, stored.vendors.length, stored.transfers.map((t) => t.country)]).toEqual([1, 1, ["Japan"]]);
    const count = await prisma.processingActivityHistory.count({ where: { activityId } });
    const again = await patch("owner", activityId, { informationTypeIds: [typeId], transfers: [{ country: "Japan", safeguard: "ADEQUACY_DECISION" }], purpose: "By admin" });
    expect(again.json.changed).toBe(false);
    expect(await prisma.processingActivityHistory.count({ where: { activityId } })).toBe(count);
  });

  it("keeps a retired Vendor already linked, and refuses linking one anew", async () => {
    await prisma.processingActivityVendor.create({ data: { activityId, vendorId: retiredVendorId } });
    const kept = await patch("owner", activityId, { vendorIds: [vendorId, retiredVendorId], recipients: "Updated" });
    expect(kept.status).toBe(200);
    await prisma.processingActivityVendor.delete({ where: { activityId_vendorId: { activityId, vendorId: retiredVendorId } } });
  });

  it("hands ownership to an active User, after which the previous owner may not edit or read it", async () => {
    const handed = await patch("owner", activityId, { ownerId: users.other });
    expect(handed.status).toBe(200);
    expect(handed.json.activity.history).toBeNull();
    expect(handed.json.canRead).toBe(false);
    expect((await patch("owner", activityId, { purpose: "Still mine?" })).status).toBe(404);
    expect((await patch("other", activityId, { purpose: "Mine now" })).status).toBe(200);
  });

  it("never lets an Information Type that an activity links be deleted", async () => {
    const response = await DELETE_INFORMATION_TYPE(requestAs(`/api/information-types/${typeId}`, users.admin, "DELETE"), ctx(typeId));
    expect(response.status).toBe(409);
    expect(await prisma.informationType.count({ where: { id: typeId } })).toBe(1);
  });
});

describe("the Privacy Review Group App Setting", () => {
  const save = async (userKey: string, value: unknown) => {
    const response = await PATCH_SETTINGS(requestAs("/api/settings", users[userKey], "PATCH", { key: SETTING_KEY, value }));
    return { status: response.status, json: await response.json() };
  };
  const stored = async () => (await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } }))?.value;

  it("is chosen by an Admin, by the group's id", async () => {
    expect((await save("admin", otherGroupId)).status).toBe(200);
    expect(await stored()).toBe(otherGroupId);
    expect((await save("admin", groupId)).status).toBe(200);
    expect(await stored()).toBe(groupId);
  });

  it("is refused to anyone but an Admin, and for a group that does not exist, changing nothing", async () => {
    expect((await save("owner", otherGroupId)).status).toBe(403);
    expect((await save("member", otherGroupId)).status).toBe(403);
    expect((await save("admin", "no-such-group")).status).toBe(400);
    expect((await save("admin", 12)).status).toBe(400);
    expect(await stored()).toBe(groupId);
  });

  it("follows the group's rename (it is stored by id), and reads as unset once the group is deleted", async () => {
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { name: `Test 646 Renamed ${suffix}` } });
    expect((await readAppSettings()).find((s) => s.key === SETTING_KEY)).toMatchObject({ value: groupId, isDefault: false });
    expect((await read("member", (await create("member")).json.activity.id)).json.activity.canEdit).toBe(true);

    const doomed = (await prisma.reviewGroup.create({ data: { name: `Test 646 Doomed ${suffix}`, members: { connect: { id: users.other } } } })).id;
    expect((await save("admin", doomed)).status).toBe(200);
    const probe = (await create("owner", { name: `Test 646 Probe ${suffix}` })).json.activity.id;
    expect((await read("other", probe)).status).toBe(200);
    await prisma.reviewGroup.delete({ where: { id: doomed } });
    expect((await readAppSettings()).find((s) => s.key === SETTING_KEY)).toMatchObject({ value: "", isDefault: true });
    // With no group, its former member has no rights over someone else's activity.
    expect((await read("other", probe)).status).toBe(404);
    expect((await patch("other", probe, { purpose: "x" })).status).toBe(404);
    const listed = await (await GET_SETTINGS(requestAs("/api/settings", users.admin, "GET"))).json();
    expect(listed.settings.find((s: { key: string }) => s.key === SETTING_KEY).value).toBe("");
    await save("admin", groupId);
  });

  it("can be cleared by an Admin", async () => {
    expect((await save("admin", "")).status).toBe(200);
    const probe = (await create("owner", { name: `Test 646 Cleared ${suffix}` })).json.activity.id;
    expect((await read("member", probe)).status).toBe(404);
    await save("admin", groupId);
  });
});
