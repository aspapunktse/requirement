import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET as GET_SETTINGS, PATCH as PATCH_SETTINGS } from "@/app/api/settings/route";
import { DELETE as DELETE_INFORMATION_TYPE } from "@/app/api/information-types/[id]/route";
import { readAppSettings } from "@/lib/app-settings";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";
import * as decisionsRoute from "../[id]/decisions/route";
import { getPrivacyDecisionTasks } from "@/lib/privacy-decision-tasks";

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

/**
 * Screening and DPIA decisions (#647). Here, in the same file, because they too need the global Privacy Review Group setting: it is set
 * to `groupId` for the whole file, and tests that clear it put it back.
 */
describe("screening and DPIA decisions", () => {
  const dUsers: Record<string, string> = {};
  const dActivityIds: string[] = [];
  let sysA: string; // owned by memberSys
  let sysB: string; // owned by sysOwnerPlain
  const D_ROLES: Record<string, UserRole> = {
    dOwner: "SYSTEM_OWNER",
    memberA: "VIEWER",
    memberB: "VIEWER",
    memberSys: "SYSTEM_OWNER",
    sysOwnerPlain: "SYSTEM_OWNER",
    adminPlain: "ADMIN",
    adminMember: "ADMIN",
    outsider: "SYSTEM_OWNER",
  };
  const MEMBERS = ["memberA", "memberB", "memberSys", "adminMember"];
  const URL_OK = "https://docs.example.org/dpia/payroll";

  const makeActivity = async (extra: Record<string, unknown> = {}, systems: string[] = [sysB]) => {
    const created = await prisma.processingActivity.create({
      data: {
        name: `Test 647 Activity ${dActivityIds.length} ${suffix}`,
        purpose: "Pay employees",
        ownerId: dUsers.dOwner,
        categoriesOfPeople: "Employees",
        retention: "7 years",
        recipients: "",
        createdById: dUsers.dOwner,
        systems: { create: systems.map((systemId) => ({ systemId })) },
        ...extra,
      },
    });
    dActivityIds.push(created.id);
    return created.id;
  };
  const decide = async (userKey: string | null, id: string, payload: unknown) => {
    const response = await decisionsRoute.POST(requestAs(`/api/processing-activities/${id}/decisions`, userKey ? dUsers[userKey] : null, "POST", payload), ctx(id));
    return { status: response.status, json: await response.json() };
  };
  const screen = (userKey: string | null, id: string, outcome = "DPIA_REQUIRED", cycle = 1) => decide(userKey, id, { step: "SCREENING", outcome, reason: "Large scale profiling", cycle });
  const dpia = (userKey: string | null, id: string, outcome = "APPROVED", cycle = 1, extra: Record<string, unknown> = {}) =>
    decide(userKey, id, { step: "DPIA", outcome, reason: "Risks are mitigated", assessmentUrl: URL_OK, cycle, ...extra });
  const view = async (userKey: string, id: string) => {
    const response = await GET_ONE(requestAs(`/api/processing-activities/${id}`, dUsers[userKey], "GET"), ctx(id));
    return { status: response.status, json: await response.json() };
  };
  const edit = async (userKey: string, id: string, payload: unknown) => {
    const response = await PATCH(requestAs(`/api/processing-activities/${id}`, dUsers[userKey], "PATCH", payload), ctx(id));
    return { status: response.status, json: await response.json() };
  };
  const dSnapshot = async (id: string) =>
    JSON.stringify([
      await prisma.processingActivityDecision.findMany({ where: { activityId: id }, orderBy: { id: "asc" } }),
      await prisma.processingActivityHistory.findMany({ where: { activityId: id }, orderBy: { id: "asc" } }),
      (await prisma.processingActivity.findUniqueOrThrow({ where: { id }, select: { decisionCycle: true } })).decisionCycle,
    ]);
  const setGroup = (value: string | null) =>
    value === null
      ? prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } })
      : prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });

  beforeAll(async () => {
    for (const [key, role] of Object.entries(D_ROLES)) {
      dUsers[key] = (await prisma.user.create({ data: { email: `test-647-${key}-${suffix}@example.com`, name: `Test 647 ${key}`, role } })).id;
    }
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { members: { connect: MEMBERS.map((key) => ({ id: dUsers[key] })) } } });
    sysA = (await prisma.system.create({ data: { name: `Test 647 System A ${suffix}`, ownerId: dUsers.memberSys, status: "ONBOARDED" } })).id;
    sysB = (await prisma.system.create({ data: { name: `Test 647 System B ${suffix}`, ownerId: dUsers.sysOwnerPlain, status: "ONBOARDED" } })).id;
    await setGroup(groupId);
  });

  afterAll(async () => {
    await setGroup(groupId);
    await prisma.processingActivity.deleteMany({ where: { id: { in: dActivityIds } } });
    await prisma.system.deleteMany({ where: { id: { in: [sysA, sysB] } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(dUsers) } } });
  });

  it("starts every activity at Needs screening, and records a screening with a reason and a history row", async () => {
    const id = await makeActivity();
    expect((await view("memberA", id)).json.activity).toMatchObject({ state: "NEEDS_SCREENING", decisionCycle: 1, decide: { nextStep: "SCREENING", canDecide: true } });
    const result = await screen("memberA", id);
    expect(result.status).toBe(201);
    expect(result.json.activity).toMatchObject({ state: "DPIA_IN_PROGRESS", decide: { nextStep: "DPIA", canDecide: true } });
    expect(result.json.activity.decisions[0]).toMatchObject({ step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "Large scale profiling", assessmentUrl: null, current: true });
    const history = await prisma.processingActivityHistory.findMany({ where: { activityId: id, kind: "SCREENED" } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ actorId: dUsers.memberA, detail: "Screening: DPIA required" });
  });

  it("records the DPIA decision with the assessment link, and the cycle is then complete", async () => {
    const id = await makeActivity();
    await screen("memberA", id);
    const result = await dpia("memberB", id, "APPROVED_WITH_CONDITIONS");
    expect(result.status).toBe(201);
    expect(result.json.activity).toMatchObject({ state: "DPIA_DECIDED", decide: { nextStep: null, canDecide: false, blockedReason: null } });
    expect(result.json.activity.decisions[0]).toMatchObject({ step: "DPIA", outcome: "APPROVED_WITH_CONDITIONS", assessmentUrl: URL_OK, deciderName: "Test 647 memberB" });
    expect((await prisma.processingActivityHistory.findMany({ where: { activityId: id, kind: "DPIA_DECIDED" } })).map((h) => h.detail)).toEqual(["DPIA decision: Approved with conditions"]);
    const before = await dSnapshot(id);
    expect((await dpia("memberA", id, "REJECTED")).status).toBe(409);
    expect(await dSnapshot(id)).toBe(before);
  });

  it("ends at No DPIA needed when screening finds none required, and then takes no DPIA decision", async () => {
    const id = await makeActivity();
    const result = await screen("memberA", id, "DPIA_NOT_REQUIRED");
    expect(result.json.activity).toMatchObject({ state: "NO_DPIA_NEEDED", decide: { nextStep: null } });
    const before = await dSnapshot(id);
    const refused = await dpia("memberA", id);
    expect(refused.status).toBe(409);
    expect(refused.json.error).toMatch(/no DPIA is required/);
    expect(await dSnapshot(id)).toBe(before);
  });

  it("refuses a DPIA decision before screening, and a second screening, with nothing changed", async () => {
    const id = await makeActivity();
    const before = await dSnapshot(id);
    expect((await dpia("memberA", id)).status).toBe(409);
    expect(await dSnapshot(id)).toBe(before);
    await screen("memberA", id);
    const after = await dSnapshot(id);
    expect((await screen("memberB", id, "DPIA_NOT_REQUIRED")).status).toBe(409);
    expect(await dSnapshot(id)).toBe(after);
  });

  it("lets only a Privacy Review Group member decide: not the owner, an Admin who isn't a member, a linked System's owner or a stranger", async () => {
    const id = await makeActivity({}, [sysB]);
    const before = await dSnapshot(id);
    // The activity's owner alone doesn't make someone a member; an Admin who isn't a member reads but can't decide (#645 design calls).
    expect((await screen("dOwner", id)).status).toBe(403);
    const admin = await screen("adminPlain", id);
    expect(admin.status).toBe(403);
    expect(admin.json.error).toMatch(/Admin who isn't a member/);
    expect((await view("adminPlain", id)).json.activity.decide).toMatchObject({ canDecide: false, nextStep: "SCREENING" });
    expect((await screen("sysOwnerPlain", id)).status).toBe(403);
    expect((await screen("outsider", id)).status).toBe(404);
    expect((await screen(null, id)).status).toBe(401);
    expect(await dSnapshot(id)).toBe(before);
    // A member who is an Admin may.
    expect((await screen("adminMember", id)).status).toBe(201);
  });

  it("refuses a member who owns a linked System, even one the activity's owner is not, with nothing changed", async () => {
    const id = await makeActivity({}, [sysA, sysB]);
    const before = await dSnapshot(id);
    const refused = await screen("memberSys", id);
    expect(refused.status).toBe(403);
    expect(refused.json.error).toMatch(/own a System linked/);
    expect(await dSnapshot(id)).toBe(before);
    expect((await view("memberSys", id)).json.activity.decide).toMatchObject({ canDecide: false, blockedReason: expect.stringMatching(/own a System linked/) });
    expect((await screen("memberA", id)).status).toBe(201);
    // ...and not the DPIA decision either.
    expect((await dpia("memberSys", id)).status).toBe(403);
    expect(await prisma.processingActivityDecision.count({ where: { activityId: id } })).toBe(1);
  });

  it("lets the activity's owner decide when they are a member and own none of its Systems", async () => {
    const id = await makeActivity({ ownerId: dUsers.memberA });
    expect((await screen("memberA", id)).status).toBe(201);
  });

  it("lets no one decide while no Privacy Review Group is chosen", async () => {
    const id = await makeActivity();
    await setGroup(null);
    try {
      const before = await dSnapshot(id);
      const refused = await screen("adminMember", id);
      expect(refused.status).toBe(403);
      expect(refused.json.error).toMatch(/No Privacy Review Group is chosen/);
      expect(await dSnapshot(id)).toBe(before);
    } finally {
      await setGroup(groupId);
    }
    expect((await screen("memberA", id)).status).toBe(201);
  });

  it.each([
    ["no reason", { step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "  ", cycle: 1 }],
    ["a DPIA outcome on screening", { step: "SCREENING", outcome: "APPROVED", reason: "x", cycle: 1 }],
    ["a screening outcome on the DPIA", { step: "DPIA", outcome: "DPIA_REQUIRED", reason: "x", assessmentUrl: URL_OK, cycle: 1 }],
    ["an unknown step", { step: "AUDIT", outcome: "APPROVED", reason: "x", cycle: 1 }],
    ["no cycle", { step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "x" }],
    ["an unknown field", { step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "x", cycle: 1, decidedBy: "me" }],
    ["a link on a screening", { step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "x", cycle: 1, assessmentUrl: URL_OK }],
    ["a DPIA without a link", { step: "DPIA", outcome: "APPROVED", reason: "x", cycle: 1 }],
    ["a javascript: link", { step: "DPIA", outcome: "APPROVED", reason: "x", assessmentUrl: "javascript:alert(1)", cycle: 1 }],
    ["a link that is not a URL", { step: "DPIA", outcome: "APPROVED", reason: "x", assessmentUrl: "the shared drive", cycle: 1 }],
  ])("refuses %s with 400 and writes nothing", async (_label, payload) => {
    const id = await makeActivity();
    await prisma.processingActivityDecision.create({ data: { activityId: id, cycle: 1, step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "Seeded", deciderId: dUsers.memberB } });
    const before = await dSnapshot(id);
    expect((await decide("memberA", id, payload)).status).toBe(400);
    expect(await dSnapshot(id)).toBe(before);
  });

  it("refuses a decision on a cycle the activity has moved past (409), and on an id that doesn't exist (404)", async () => {
    const id = await makeActivity();
    const before = await dSnapshot(id);
    const stale = await screen("memberA", id, "DPIA_REQUIRED", 2);
    expect(stale.status).toBe(409);
    expect(stale.json.error).toMatch(/re-opened/);
    expect(await dSnapshot(id)).toBe(before);
    expect((await screen("memberA", "no-such-activity")).status).toBe(404);
  });

  it("yields exactly one decision when two members decide the same step at once", async () => {
    for (const step of ["screening", "dpia"] as const) {
      const id = await makeActivity();
      if (step === "dpia") await screen("memberA", id);
      const attempt = (userKey: string, outcome: string) => (step === "screening" ? screen(userKey, id, outcome) : dpia(userKey, id, outcome === "DPIA_REQUIRED" ? "APPROVED" : "REJECTED"));
      const results = await Promise.all([attempt("memberA", "DPIA_REQUIRED"), attempt("memberB", "DPIA_NOT_REQUIRED")]);
      expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
      expect(await prisma.processingActivityDecision.count({ where: { activityId: id, step: step === "screening" ? "SCREENING" : "DPIA" } })).toBe(1);
      expect(await prisma.processingActivityHistory.count({ where: { activityId: id, kind: step === "screening" ? "SCREENED" : "DPIA_DECIDED" } })).toBe(1);
      const loser = results.find((r) => r.status === 409)!;
      expect(loser.json.error).toBeTruthy();
    }
  });

  it("yields one decision when the same member double-submits", async () => {
    const id = await makeActivity();
    const results = await Promise.all([screen("memberA", id), screen("memberA", id), screen("memberA", id)]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409, 409]);
    expect(await prisma.processingActivityDecision.count({ where: { activityId: id } })).toBe(1);
  });

  it("has no route that edits or deletes a decision, and the database keeps one per activity, cycle and step", async () => {
    expect(Object.keys(decisionsRoute).sort()).toEqual(["POST"]);
    const id = await makeActivity();
    await screen("memberA", id);
    await expect(
      prisma.processingActivityDecision.create({ data: { activityId: id, cycle: 1, step: "SCREENING", outcome: "DPIA_NOT_REQUIRED", reason: "Second", deciderId: dUsers.memberB } }),
    ).rejects.toMatchObject({ code: "P2002" });
  });

  it("puts an activity back to screening on a material change, keeping the old decisions as history", async () => {
    const id = await makeActivity();
    await screen("memberA", id);
    await dpia("memberB", id, "APPROVED");
    const old = await prisma.processingActivityDecision.findMany({ where: { activityId: id }, orderBy: { id: "asc" } });

    const changed = await edit("dOwner", id, { purpose: "Pay employees and contractors" });
    expect(changed.status).toBe(200);
    expect(changed.json.activity).toMatchObject({ state: "NEEDS_SCREENING", decisionCycle: 2, decide: { nextStep: "SCREENING", canDecide: false } });
    expect(changed.json.activity.decisions.map((d: { current: boolean }) => d.current)).toEqual([false, false]);
    expect(await prisma.processingActivityDecision.findMany({ where: { activityId: id }, orderBy: { id: "asc" } })).toEqual(old);
    const reopened = await prisma.processingActivityHistory.findMany({ where: { activityId: id, kind: "REOPENED" } });
    expect(reopened).toHaveLength(1);
    expect(reopened[0].detail).toMatch(/Back to screening: purpose changed/);

    // The earlier cycle's decisions don't answer the new cycle: a screening is open again, and a stale one is refused.
    expect((await screen("memberA", id, "DPIA_REQUIRED", 1)).status).toBe(409);
    expect((await screen("memberA", id, "DPIA_NOT_REQUIRED", 2)).status).toBe(201);
    expect((await view("memberA", id)).json.activity).toMatchObject({ state: "NO_DPIA_NEEDED", decisionCycle: 2 });
  });

  it.each([
    ["the linked Systems", () => ({ systemIds: [sysA] })],
    ["the Information Types", () => ({ informationTypeIds: [typeId] })],
    ["the transfers", () => ({ transfers: [{ country: "Brazil", safeguard: "DEROGATION" }] })],
  ])("re-opens screening when %s change", async (_label, payload) => {
    const id = await makeActivity();
    await screen("memberA", id, "DPIA_NOT_REQUIRED");
    const result = await edit("dOwner", id, payload());
    expect(result.status).toBe(200);
    expect(result.json.activity).toMatchObject({ state: "NEEDS_SCREENING", decisionCycle: 2 });
  });

  it("doesn't re-open for other edits: name, retention, recipients, categories, owner, Vendors", async () => {
    const id = await makeActivity();
    await screen("memberA", id, "DPIA_NOT_REQUIRED");
    const before = await prisma.processingActivityDecision.findMany({ where: { activityId: id } });
    const result = await edit("memberA", id, {
      name: `Test 647 Renamed ${suffix}`,
      retention: "3 years",
      recipients: "Payroll bureau",
      categoriesOfPeople: "Employees and interns",
      vendorIds: [vendorId],
      ownerId: dUsers.memberB,
    });
    expect(result.status).toBe(200);
    expect(result.json.activity).toMatchObject({ state: "NO_DPIA_NEEDED", decisionCycle: 1 });
    expect(await prisma.processingActivityDecision.findMany({ where: { activityId: id } })).toEqual(before);
    expect(await prisma.processingActivityHistory.count({ where: { activityId: id, kind: "REOPENED" } })).toBe(0);
    // Unchanged purpose and links sent again are not a change either.
    expect((await edit("memberA", id, { purpose: "Pay employees", systemIds: [sysB] })).json.activity.state).toBe("NO_DPIA_NEEDED");
  });

  it("changes nothing about the cycle for a material change before any decision", async () => {
    const id = await makeActivity();
    const result = await edit("dOwner", id, { purpose: "A clearer purpose" });
    expect(result.json.activity).toMatchObject({ state: "NEEDS_SCREENING", decisionCycle: 1 });
    expect(await prisma.processingActivityHistory.count({ where: { activityId: id, kind: "REOPENED" } })).toBe(0);
  });

  it("shows the decisions to the activity's owner and a linked System's owner, who can't decide, and nothing to a stranger", async () => {
    const id = await makeActivity();
    await screen("memberA", id);
    for (const key of ["dOwner", "sysOwnerPlain"]) {
      const { status, json } = await view(key, id);
      expect(status).toBe(200);
      expect(json.activity.decisions).toHaveLength(1);
      expect(json.activity.decide).toMatchObject({ canDecide: false, nextStep: "DPIA" });
    }
    expect((await view("outsider", id)).status).toBe(404);
  });

  it("lists the state and who it is waiting on", async () => {
    const id = await makeActivity();
    const asMember = await (await GET(requestAs("/api/processing-activities", dUsers.memberA, "GET"))).json();
    expect(asMember.activities.find((a: { id: string }) => a.id === id)).toMatchObject({ state: "NEEDS_SCREENING", canDecide: true });
    const asOwner = await (await GET(requestAs("/api/processing-activities", dUsers.dOwner, "GET"))).json();
    expect(asOwner.activities.find((a: { id: string }) => a.id === id)).toMatchObject({ state: "NEEDS_SCREENING", canDecide: false });
  });

  it("changes no gate, System status, Change Event or Control Assessment", async () => {
    const id = await makeActivity({}, [sysA]);
    const systemState = async () =>
      JSON.stringify([
        await prisma.system.findUniqueOrThrow({ where: { id: sysA } }),
        await prisma.changeEvent.count({ where: { systemId: sysA } }),
        await prisma.controlAssessment.count({ where: { systemId: sysA } }),
        await prisma.changeEvent.count({ where: { actorId: { in: Object.values(dUsers) } } }),
      ]);
    const before = await systemState();
    expect((await screen("memberA", id)).status).toBe(201);
    expect((await dpia("memberB", id, "REJECTED")).status).toBe(201);
    expect((await edit("dOwner", id, { purpose: "Something else" })).status).toBe(200);
    expect((await screen("memberB", id, "DPIA_NOT_REQUIRED", 2)).status).toBe(201);
    expect(await systemState()).toBe(before);
  });
});

describe("the privacy decision My tasks rows (#647)", () => {
  const tUsers: Record<string, string> = {};
  const tActivities: string[] = [];
  let sysMine: string;
  let sysOther: string;
  let activityId: string;
  let ownedActivityId: string;
  const rows = async (key: string) => (await getPrivacyDecisionTasks({ id: tUsers[key], role: "VIEWER" })).filter((row) => row.id.startsWith(`${activityId}:`) || row.id.startsWith(`${ownedActivityId}:`));
  const asRows = async (key: string) => (await rows(key)).filter((row) => row.id.startsWith(`${activityId}:`));

  beforeAll(async () => {
    for (const key of ["owner", "member", "memberSys", "plain", "admin"]) {
      tUsers[key] = (await prisma.user.create({ data: { email: `test-647t-${key}-${suffix}@example.com`, name: `Test 647t ${key}`, role: key === "admin" ? "ADMIN" : "VIEWER" } })).id;
    }
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { members: { connect: [{ id: tUsers.member }, { id: tUsers.memberSys }] } } });
    sysMine = (await prisma.system.create({ data: { name: `Test 647t Mine ${suffix}`, ownerId: tUsers.memberSys, status: "ONBOARDED" } })).id;
    sysOther = (await prisma.system.create({ data: { name: `Test 647t Other ${suffix}`, ownerId: tUsers.owner, status: "ONBOARDED" } })).id;
    const base = { purpose: "p", categoriesOfPeople: "c", retention: "r", recipients: "", ownerId: tUsers.owner, createdById: tUsers.owner };
    activityId = (await prisma.processingActivity.create({ data: { ...base, name: `Test 647t A ${suffix}`, systems: { create: [{ systemId: sysMine }, { systemId: sysOther }] } } })).id;
    ownedActivityId = (await prisma.processingActivity.create({ data: { ...base, name: `Test 647t B ${suffix}`, ownerId: tUsers.member, systems: { create: [{ systemId: sysOther }] } } })).id;
    tActivities.push(activityId, ownedActivityId);
    await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: groupId }, update: { value: groupId } });
  });

  afterAll(async () => {
    await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: groupId }, update: { value: groupId } });
    await prisma.processingActivity.deleteMany({ where: { id: { in: tActivities } } });
    await prisma.system.deleteMany({ where: { id: { in: [sysMine, sysOther] } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(tUsers) } } });
  });

  it("gives an eligible member a row per activity waiting on them, and nobody else", async () => {
    expect((await rows("member")).map((row) => [row.id, row.status, row.kind])).toEqual([
      [`${activityId}:privacy-screening`, "Needs screening", "Privacy screening"],
      [`${ownedActivityId}:privacy-screening`, "Needs screening", "Privacy screening"],
    ]);
    expect((await rows("member"))[0].href).toBe(`/systems/processing-activities/${activityId}`);
    // A member who owns a linked System, a non-member, and an Admin who isn't a member get none of that activity.
    expect(await asRows("memberSys")).toEqual([]);
    expect(await rows("plain")).toEqual([]);
    expect(await rows("admin")).toEqual([]);
    // Owning the activity alone doesn't remove it from a member's list: the owner is a member here.
    expect((await rows("member")).some((row) => row.id.startsWith(`${ownedActivityId}:`))).toBe(true);
  });

  it("follows the decisions: DPIA pending after a required screening, gone once decided, back after a re-opening", async () => {
    const decideRow = (step: "SCREENING" | "DPIA", outcome: "DPIA_REQUIRED" | "APPROVED", cycle: number) =>
      prisma.processingActivityDecision.create({ data: { activityId, cycle, step, outcome, reason: "r", deciderId: tUsers.member, ...(step === "DPIA" && { assessmentUrl: "https://docs.example.org/d" }) } });
    await decideRow("SCREENING", "DPIA_REQUIRED", 1);
    expect((await asRows("member")).map((row) => [row.id, row.status, row.kind])).toEqual([[`${activityId}:privacy-dpia`, "DPIA pending", "DPIA"]]);
    await decideRow("DPIA", "APPROVED", 1);
    expect(await asRows("member")).toEqual([]);
    await prisma.processingActivity.update({ where: { id: activityId }, data: { decisionCycle: 2 } });
    expect((await asRows("member")).map((row) => row.status)).toEqual(["Needs screening"]);
  });

  it("gives no rows while no Privacy Review Group is chosen", async () => {
    await prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } });
    try {
      expect(await rows("member")).toEqual([]);
    } finally {
      await prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value: groupId }, update: { value: groupId } });
    }
  });
});
