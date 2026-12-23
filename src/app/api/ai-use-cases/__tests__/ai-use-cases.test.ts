import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { NextRequest } from "next/server";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { isAiReviewGroupMember } from "@/lib/ai-use-cases";
import { loadAiRegister, loadUseCaseDetail } from "@/lib/ai-use-case-register";
import { laneOf } from "@/lib/ai-use-case-register-rules";
import { getAiDecisionTasks } from "@/lib/ai-decision-tasks";
import { roleView } from "@/app/home/role-view";
import { POST as DECIDE } from "../[id]/decisions/route";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";
import { GET as GET_SETTINGS, PATCH as PATCH_SETTING } from "@/app/api/settings/route";
import { DELETE as DELETE_TYPE } from "@/app/api/information-types/[id]/route";

/**
 * The AI Use Case record (#654, slice 1 of #559): who reads and edits, what must exist, the history and the AI Review Group setting;
 * and its review by the AI Review Group with reassessment (#655). Both live here because they share the `ai.reviewGroup` setting,
 * which this file owns for its run. Fixtures are `Test 654 ...` and removed in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const SETTING_KEY = "ai.reviewGroup";
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  member: "VIEWER", // in the AI Review Group
  owner: "SYSTEM_OWNER", // owns the use cases
  sysOwner: "SYSTEM_OWNER", // owns sysA
  other: "SYSTEM_OWNER", // sees sysA (Onboarded), owns nothing here
  stranger: "VIEWER",
  deactivated: "SYSTEM_OWNER",
};
const users: Record<string, string> = {};
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const useCaseIds: string[] = [];
let sysA: string; // onboarded, owned by sysOwner; declares typeA and typeB
let sysB: string; // onboarded, owned by admin; declares typeC
let draftSys: string; // a draft owned by admin: hidden from a System Owner who doesn't own it
let typeA: string;
let typeB: string;
let typeC: string;
let typeUndeclared: string;
let groupId: string;
let otherGroupId: string;

const body = (extra: Record<string, unknown> = {}) => ({
  name: `Test 654 Chatbot ${suffix}`,
  systemId: sysA,
  ownerId: users.owner,
  intendedUse: "Answer staff questions about leave",
  modelReference: "Vendor model v1",
  dataCategories: ["HR queries"],
  informationTypeIds: [typeA],
  humanOversight: "An HR officer reviews flagged answers",
  riskTier: "LIMITED",
  ...extra,
});
const create = async (userKey: string | null, extra: Record<string, unknown> = {}) => {
  const response = await POST(requestAs("/api/ai-use-cases", userKey ? users[userKey] : null, "POST", body(extra)));
  const json = await response.json();
  if (response.status === 201) useCaseIds.push(json.useCase.id);
  return { status: response.status, json };
};
const patch = async (userKey: string | null, id: string, payload: unknown) => {
  const response = await PATCH(requestAs(`/api/ai-use-cases/${id}`, userKey ? users[userKey] : null, "PATCH", payload), ctx(id));
  return { status: response.status, json: await response.json() };
};
const read = async (userKey: string | null, id: string) => {
  const response = await GET_ONE(requestAs(`/api/ai-use-cases/${id}`, userKey ? users[userKey] : null, "GET"), ctx(id));
  return { status: response.status, json: await response.json() };
};
const count = () => prisma.aiUseCase.count({ where: { name: { contains: suffix } } });
const snapshot = async (id: string) => JSON.stringify(await prisma.aiUseCase.findUnique({ where: { id }, include: { informationTypes: { orderBy: { informationTypeId: "asc" } }, history: { orderBy: { id: "asc" } } } }));
const setGroup = (value: string | null) =>
  value === null ? prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } }) : prisma.appSetting.upsert({ where: { key: SETTING_KEY }, create: { key: SETTING_KEY, value }, update: { value } });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-654-${key}-${suffix}@example.com`, name: `Test 654 ${key}`, role, deactivatedAt: key === "deactivated" ? new Date() : null } })).id;
  }
  typeA = (await prisma.informationType.create({ data: { name: `Test 654 Type A ${suffix}`, sensitivityLevel: 2 } })).id;
  typeB = (await prisma.informationType.create({ data: { name: `Test 654 Type B ${suffix}`, sensitivityLevel: 2 } })).id;
  typeC = (await prisma.informationType.create({ data: { name: `Test 654 Type C ${suffix}`, sensitivityLevel: 2 } })).id;
  typeUndeclared = (await prisma.informationType.create({ data: { name: `Test 654 Type Z ${suffix}`, sensitivityLevel: 2 } })).id;
  sysA = (await prisma.system.create({ data: { name: `Test 654 A ${suffix}`, ownerId: users.sysOwner, status: "ONBOARDED", informationTypes: { connect: [{ id: typeA }, { id: typeB }] } } })).id;
  sysB = (await prisma.system.create({ data: { name: `Test 654 B ${suffix}`, ownerId: users.admin, status: "ONBOARDED", informationTypes: { connect: [{ id: typeC }] } } })).id;
  draftSys = (await prisma.system.create({ data: { name: `Test 654 Secret Draft ${suffix}`, ownerId: users.admin, status: "DRAFT" } })).id;
  groupId = (await prisma.reviewGroup.create({ data: { name: `Test 654 AI ${suffix}`, members: { connect: { id: users.member } } } })).id;
  otherGroupId = (await prisma.reviewGroup.create({ data: { name: `Test 654 Other ${suffix}` } })).id;
  await setGroup(groupId);
});

afterAll(async () => {
  await prisma.aiUseCase.deleteMany({ where: { id: { in: useCaseIds } } });
  await prisma.aiUseCase.deleteMany({ where: { name: { contains: suffix } } });
  await prisma.appSetting.deleteMany({ where: { key: SETTING_KEY } });
  await prisma.changeEvent.deleteMany({ where: { actorId: { in: Object.values(users) } } });
  await prisma.system.deleteMany({ where: { id: { in: [sysA, sysB, draftSys] } } });
  await prisma.reviewGroup.deleteMany({ where: { id: { in: [groupId, otherGroupId] } } });
  await prisma.informationType.deleteMany({ where: { id: { in: [typeA, typeB, typeC, typeUndeclared] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("creating an AI Use Case", () => {
  it("records the use case as pending review with its Information Types and a CREATED history row", async () => {
    const { status, json } = await create("sysOwner", { informationTypeIds: [typeA, typeB], dataCategories: ["HR queries", "Payroll"] });
    expect(status).toBe(201);
    expect(json.useCase).toMatchObject({ riskTier: "LIMITED", reviewStatus: "PENDING_REVIEW", canEdit: true, dataCategories: ["HR queries", "Payroll"], system: { id: sysA } });
    expect(json.useCase.owner.id).toBe(users.owner);
    expect(json.useCase.informationTypes.map((t: { id: string }) => t.id).sort()).toEqual([typeA, typeB].sort());
    const history = await prisma.aiUseCaseHistory.findMany({ where: { useCaseId: json.useCase.id } });
    expect(history.map((h) => [h.kind, h.actorId])).toEqual([["CREATED", users.sysOwner]]);
  });

  it("lets an Admin and an AI Review Group member add one, and a System can hold several", async () => {
    expect((await create("admin")).status).toBe(201);
    expect((await create("member")).status).toBe(201);
    expect((await create("sysOwner", { name: `Test 654 Second ${suffix}` })).status).toBe(201);
    expect(await prisma.aiUseCase.count({ where: { systemId: sysA, name: { contains: suffix } } })).toBeGreaterThanOrEqual(3);
  });

  it("refuses an unsigned request with 401 and changes nothing", async () => {
    const before = await count();
    expect((await create(null)).status).toBe(401);
    expect(await count()).toBe(before);
  });

  it.each([["the use case's own owner who doesn't own the System", "owner"], ["another System Owner", "other"], ["a Viewer", "stranger"]])("refuses %s with 403 and writes nothing", async (_label, who) => {
    const before = await count();
    expect((await create(who)).status).toBe(403);
    expect(await count()).toBe(before);
  });

  it.each([
    ["an unknown tier", { riskTier: "MINOR" }],
    ["a lower-case tier", { riskTier: "high" }],
    ["a missing tier", { riskTier: undefined }],
    ["a blank name", { name: "   " }],
    ["a blank intended use", { intendedUse: "" }],
    ["a blank model reference", { modelReference: " " }],
    ["a blank human oversight", { humanOversight: "" }],
    ["a missing System", { systemId: undefined }],
    ["data categories that are not a list", { dataCategories: "HR" }],
    ["a blank data category", { dataCategories: ["HR", " "] }],
    ["a repeated data category", { dataCategories: ["HR", "hr"] }],
    ["Information Type ids that are not a list", { informationTypeIds: "type-a" }],
    ["the same Information Type twice", { informationTypeIds: ["type-a", "type-a"] }],
    ["an unknown field", { surprise: true }],
  ])("refuses %s with 400 and writes nothing", async (_label, extra) => {
    const before = await count();
    expect((await create("sysOwner", extra)).status).toBe(400);
    expect(await count()).toBe(before);
  });

  it("refuses a missing System, one the creator can't see, a deactivated owner and Information Types that don't exist or aren't declared", async () => {
    const before = await count();
    expect((await create("admin", { systemId: "missing-system" })).json.error).toMatch(/System does not exist/);
    expect((await create("sysOwner", { systemId: draftSys })).json.error).toMatch(/System does not exist/);
    expect((await create("sysOwner", { ownerId: users.deactivated })).json.error).toMatch(/active User/);
    expect((await create("sysOwner", { ownerId: "missing-user" })).json.error).toMatch(/active User/);
    expect((await create("sysOwner", { informationTypeIds: ["missing-type"] })).json.error).toMatch(/Information Type does not exist/);
    expect((await create("sysOwner", { informationTypeIds: [typeUndeclared] })).json.error).toMatch(/declared by the System/);
    expect((await create("sysOwner", { informationTypeIds: [typeC] })).json.error).toMatch(/declared by the System/);
    expect(await count()).toBe(before);
  });
});

describe("reading AI Use Cases", () => {
  let id: string;
  let hiddenId: string;
  beforeAll(async () => {
    id = (await create("sysOwner", { name: `Test 654 Readable ${suffix}` })).json.useCase.id;
    hiddenId = (await create("admin", { name: `Test 654 Hidden ${suffix}`, systemId: draftSys, informationTypeIds: [] })).json.useCase.id;
  });

  it("shows a reader who can see the System the record, and history only to editors", async () => {
    const asOther = await read("other", id);
    expect(asOther.status).toBe(200);
    expect(asOther.json.useCase).toMatchObject({ canEdit: false, history: null, groupSet: true });
    const asOwner = await read("sysOwner", id);
    expect(asOwner.json.useCase.canEdit).toBe(true);
    expect(asOwner.json.useCase.history.length).toBe(1);
    expect((await read("member", id)).json.useCase.canEdit).toBe(true);
    expect((await read("admin", id)).json.useCase.canEdit).toBe(true);
    expect((await read("owner", id)).json.useCase.canEdit).toBe(true);
  });

  it("answers 404 to a reader who can't see the System, as for a missing id, even the use case's owner", async () => {
    expect((await read("other", hiddenId)).status).toBe(404);
    expect((await read("stranger", "missing-id")).status).toBe(404);
    expect((await read(null, id)).status).toBe(401);
    // Name the draft System's owner... they can't see it, so they can't read it either.
    await prisma.aiUseCase.update({ where: { id: hiddenId }, data: { ownerId: users.other } });
    expect((await read("other", hiddenId)).status).toBe(404);
  });

  it("lists only the use cases on Systems the reader can see, with the group status", async () => {
    const asOther = await (await GET(requestAs("/api/ai-use-cases", users.other, "GET"))).json();
    const ids = asOther.useCases.map((u: { id: string }) => u.id);
    expect(ids).toContain(id);
    expect(ids).not.toContain(hiddenId);
    expect(asOther.groupSet).toBe(true);
    const asAdmin = await (await GET(requestAs("/api/ai-use-cases", users.admin, "GET"))).json();
    expect(asAdmin.useCases.map((u: { id: string }) => u.id)).toContain(hiddenId);
    const forSystem = await (await GET(new NextRequest(`http://localhost/api/ai-use-cases?systemId=${sysB}`, { headers: { cookie: `${ACTING_USER_COOKIE}=${users.admin}` } }))).json();
    expect(forSystem.useCases.every((u: { systemId: string }) => u.systemId === sysB)).toBe(true);
    expect((await GET(requestAs("/api/ai-use-cases", null, "GET"))).status).toBe(401);
  });
});

describe("changing an AI Use Case", () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("sysOwner", { name: `Test 654 Editable ${suffix}`, informationTypeIds: [typeA] })).json.useCase.id;
  });

  it.each([["the use case's owner", "owner"], ["the System's owner", "sysOwner"], ["an AI Review Group member", "member"], ["an Admin", "admin"]])("lets %s change it and writes one EDITED history row", async (_label, who) => {
    const before = await prisma.aiUseCaseHistory.count({ where: { useCaseId: id } });
    const { status, json } = await patch(who, id, { humanOversight: `Reviewed weekly by ${who}` });
    expect(status).toBe(200);
    expect(json).toMatchObject({ changed: true });
    expect(json.useCase.humanOversight).toBe(`Reviewed weekly by ${who}`);
    const history = await prisma.aiUseCaseHistory.findMany({ where: { useCaseId: id }, orderBy: { createdAt: "asc" } });
    expect(history.length).toBe(before + 1);
    expect(history.at(-1)).toMatchObject({ kind: "EDITED", actorId: users[who], detail: "Human oversight changed" });
  });

  it.each([["another System Owner", "other"], ["a Viewer", "stranger"]])("refuses %s with 403 and changes nothing", async (_label, who) => {
    const before = await snapshot(id);
    expect((await patch(who, id, { riskTier: "HIGH" })).status).toBe(403);
    expect(await snapshot(id)).toBe(before);
  });

  it("refuses an unsigned request (401) and a reader who can't see the System (404), changing nothing", async () => {
    const before = await snapshot(id);
    expect((await patch(null, id, { riskTier: "HIGH" })).status).toBe(401);
    expect((await patch("owner", "missing-id", { riskTier: "HIGH" })).status).toBe(404);
    const hidden = (await create("admin", { name: `Test 654 Hidden Two ${suffix}`, systemId: draftSys, informationTypeIds: [], ownerId: users.other })).json.useCase.id;
    const hiddenBefore = await snapshot(hidden);
    expect((await patch("other", hidden, { riskTier: "HIGH" })).status).toBe(404);
    expect(await snapshot(hidden)).toBe(hiddenBefore);
    expect(await snapshot(id)).toBe(before);
  });

  it.each([
    ["an unknown tier", { riskTier: "MINOR" }],
    ["a blank name", { name: " " }],
    ["no field at all", {}],
    ["the System", { systemId: "some-system" }],
    ["the review status", { reviewStatus: "APPROVED" }],
    ["an unknown field", { surprise: 1 }],
  ])("refuses %s with 400 and changes nothing", async (_label, payload) => {
    const before = await snapshot(id);
    expect((await patch("sysOwner", id, payload)).status).toBe(400);
    expect(await snapshot(id)).toBe(before);
  });

  it("refuses a deactivated or unknown owner and Information Types that don't exist or aren't declared, changing nothing", async () => {
    const before = await snapshot(id);
    expect((await patch("sysOwner", id, { ownerId: users.deactivated })).json.error).toMatch(/active User/);
    expect((await patch("sysOwner", id, { informationTypeIds: [typeA, "missing-type"] })).json.error).toMatch(/does not exist/);
    expect((await patch("sysOwner", id, { informationTypeIds: [typeA, typeUndeclared] })).json.error).toMatch(/declared by the System/);
    expect(await snapshot(id)).toBe(before);
  });

  it("records the tier, model, data categories, Information Types and owner in one history row, and the review status stays pending", async () => {
    const { json } = await patch("owner", id, { riskTier: "HIGH", modelReference: "Vendor model v2", dataCategories: ["Payroll"], informationTypeIds: [typeB], ownerId: users.sysOwner });
    expect(json.useCase).toMatchObject({ riskTier: "HIGH", modelReference: "Vendor model v2", dataCategories: ["Payroll"], reviewStatus: "PENDING_REVIEW" });
    expect(json.useCase.owner.id).toBe(users.sysOwner);
    expect(json.useCase.informationTypes.map((t: { id: string }) => t.id)).toEqual([typeB]);
    const last = (await prisma.aiUseCaseHistory.findMany({ where: { useCaseId: id }, orderBy: { createdAt: "desc" }, take: 1 }))[0];
    expect(last.detail).toContain("Risk tier changed from Limited to High");
    expect(last.detail).toContain('Model reference changed from "Vendor model v1" to "Vendor model v2"');
    expect(last.detail).toContain("Data categories: added Payroll; removed HR queries");
    expect(last.detail).toMatch(/Information Types: added Test 654 Type B .*; removed Test 654 Type A/);
    expect(last.detail).toContain("Owner changed from Test 654 owner to Test 654 sysOwner");
  });

  it("writes no history and says nothing changed when the values are the ones stored", async () => {
    const before = await snapshot(id);
    const { status, json } = await patch("sysOwner", id, { riskTier: "HIGH", dataCategories: ["Payroll"], informationTypeIds: [typeB] });
    expect(status).toBe(200);
    expect(json.changed).toBe(false);
    expect(await snapshot(id)).toBe(before);
  });

  it("keeps a linked Information Type the System stopped declaring, but won't newly link one", async () => {
    await prisma.system.update({ where: { id: sysA }, data: { informationTypes: { disconnect: [{ id: typeB }] } } });
    expect((await patch("sysOwner", id, { informationTypeIds: [typeB], name: `Test 654 Renamed ${suffix}` })).status).toBe(200);
    expect((await patch("sysOwner", id, { informationTypeIds: [typeB, typeA, typeUndeclared] })).status).toBe(400);
    await prisma.system.update({ where: { id: sysA }, data: { informationTypes: { connect: [{ id: typeB }] } } });
  });

  it("keeps the System's Control Assessments and ATO untouched", async () => {
    const before = await prisma.system.findUniqueOrThrow({ where: { id: sysA }, select: { status: true, evaluationStage: true, updatedAt: true } });
    const assessments = await prisma.controlAssessment.count({ where: { systemId: sysA } });
    await patch("sysOwner", id, { riskTier: "PROHIBITED" });
    const after = await prisma.system.findUniqueOrThrow({ where: { id: sysA }, select: { status: true, evaluationStage: true, updatedAt: true } });
    expect(after).toEqual(before);
    expect(await prisma.controlAssessment.count({ where: { systemId: sysA } })).toBe(assessments);
  });
});

describe("deleting an Information Type an AI Use Case links", () => {
  it("is refused with 409 and nothing is deleted", async () => {
    const created = await create("sysOwner", { name: `Test 654 Linked ${suffix}`, informationTypeIds: [typeA] });
    // A fixture type no System declares, linked straight in the DB, so only the use case can block the delete.
    const lone = await prisma.informationType.create({ data: { name: `Test 654 Lone ${suffix}`, sensitivityLevel: 2 } });
    await prisma.aiUseCaseInformationType.create({ data: { useCaseId: created.json.useCase.id, informationTypeId: lone.id } });
    const response = await DELETE_TYPE(requestAs(`/api/information-types/${lone.id}`, users.admin, "DELETE"), ctx(lone.id));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/AI Use Case/);
    expect(await prisma.informationType.count({ where: { id: lone.id } })).toBe(1);
    await prisma.aiUseCaseInformationType.deleteMany({ where: { informationTypeId: lone.id } });
    await prisma.informationType.delete({ where: { id: lone.id } });
  });
});

describe("the AI Review Group setting", () => {
  const save = async (userKey: string | null, value: unknown) => {
    const response = await PATCH_SETTING(requestAs("/api/settings", userKey ? users[userKey] : null, "PATCH", { key: SETTING_KEY, value }));
    return { status: response.status, json: await response.json() };
  };
  const stored = async () => (await prisma.appSetting.findUnique({ where: { key: SETTING_KEY } }))?.value;
  const inDb = (userId: string) => prisma.$transaction((tx) => isAiReviewGroupMember(userId, tx));

  it("is listed with the settings and is empty (unset) when nothing is saved", async () => {
    await setGroup(null);
    const { settings } = await (await GET_SETTINGS(requestAs("/api/settings", users.admin, "GET"))).json();
    expect(settings.find((s: { key: string }) => s.key === SETTING_KEY)).toMatchObject({ value: "", isDefault: true });
    await setGroup(groupId);
  });

  it("is set by an Admin only, to a group's id, and refused for anyone else with nothing written", async () => {
    await setGroup(null);
    expect((await save(null, otherGroupId)).status).toBe(401);
    for (const who of ["member", "owner", "sysOwner", "stranger"]) expect((await save(who, otherGroupId)).status).toBe(403);
    expect(await stored()).toBeUndefined();
    const changed = await save("admin", otherGroupId);
    expect(changed.status).toBe(200);
    expect(await stored()).toBe(otherGroupId);
    await setGroup(groupId);
  });

  it("refuses a group that doesn't exist and a value that isn't text, changing nothing", async () => {
    expect((await save("admin", "missing-group")).status).toBe(400);
    expect((await save("admin", 12)).status).toBe(400);
    expect(await stored()).toBe(groupId);
  });

  it("is kept by id: renaming the group doesn't change who decides", async () => {
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { name: `Test 654 Renamed Group ${suffix}` } });
    expect(await inDb(users.member)).toBe(true);
    expect((await patch("member", (await create("sysOwner", { name: `Test 654 After Rename ${suffix}` })).json.useCase.id, { riskTier: "HIGH" })).status).toBe(200);
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { name: `Test 654 AI ${suffix}` } });
  });

  it("gives membership only to the chosen group's members", async () => {
    expect(await inDb(users.member)).toBe(true);
    expect(await inDb(users.stranger)).toBe(false);
    await setGroup(otherGroupId);
    expect(await inDb(users.member)).toBe(false);
    await setGroup(groupId);
  });

  it("reads a deleted group as unset: no one is a member, the register says so and group members lose their extra rights", async () => {
    const doomed = (await prisma.reviewGroup.create({ data: { name: `Test 654 Doomed ${suffix}`, members: { connect: { id: users.stranger } } } })).id;
    await setGroup(doomed);
    expect(await inDb(users.stranger)).toBe(true);
    const id = (await create("sysOwner", { name: `Test 654 Doomed Case ${suffix}` })).json.useCase.id;
    expect((await patch("stranger", id, { riskTier: "HIGH" })).status).toBe(200);
    await prisma.reviewGroup.delete({ where: { id: doomed } });
    expect(await inDb(users.stranger)).toBe(false);
    expect((await read("stranger", id)).json.useCase).toMatchObject({ groupSet: false, canEdit: false });
    const before = await snapshot(id);
    expect((await patch("stranger", id, { riskTier: "MINIMAL" })).status).toBe(403);
    expect(await snapshot(id)).toBe(before);
    const { settings } = await (await GET_SETTINGS(requestAs("/api/settings", users.admin, "GET"))).json();
    expect(settings.find((s: { key: string }) => s.key === SETTING_KEY)).toMatchObject({ value: "", isDefault: true });
    expect((await GET(requestAs("/api/ai-use-cases", users.owner, "GET"))).status).toBe(200);
    await setGroup(groupId);
  });

  it("while no group is chosen, no one is a member, the register says so, and the owner, System owner and Admin still edit", async () => {
    await setGroup(null);
    expect(await inDb(users.member)).toBe(false);
    const id = (await create("sysOwner", { name: `Test 654 No Group ${suffix}` })).json.useCase.id;
    expect((await read("owner", id)).json.useCase.groupSet).toBe(false);
    expect((await patch("member", id, { riskTier: "HIGH" })).status).toBe(403);
    expect((await patch("owner", id, { riskTier: "HIGH" })).status).toBe(200);
    expect((await patch("admin", id, { riskTier: "LIMITED" })).status).toBe(200);
    expect((await GET(requestAs("/api/ai-use-cases", users.owner, "GET"))).status).toBe(200);
    expect((await (await GET(requestAs("/api/ai-use-cases", users.owner, "GET"))).json()).groupSet).toBe(false);
    await setGroup(groupId);
  });
});

describe("review by the AI Review Group (#655)", () => {
  let secondMember: string;
  let ownSys: string; // owned by the member
  let facetId: string;
  let controlId: string;
  let n = 0;

  const newCase = async (extra: Record<string, unknown> = {}, by = "sysOwner") => {
    const { status, json } = await create(by, { name: `Test 654 Review ${n++} ${suffix}`, ...extra });
    expect(status).toBe(201);
    return json.useCase.id as string;
  };
  const decide = async (userId: string | null, id: string, payload: unknown) => {
    const response = await DECIDE(requestAs(`/api/ai-use-cases/${id}/decisions`, userId, "POST", payload), ctx(id));
    return { status: response.status, json: await response.json() };
  };
  const approve = (extra: Record<string, unknown> = {}) => ({ outcome: "APPROVED", reason: "Oversight is adequate", cycle: 1, ...extra });
  const full = async (id: string) =>
    JSON.stringify(await prisma.aiUseCase.findUnique({ where: { id }, include: { informationTypes: { orderBy: { informationTypeId: "asc" } }, history: { orderBy: { id: "asc" } }, decisions: { orderBy: { cycle: "asc" } } } }));
  const stored = (id: string) => prisma.aiUseCase.findUniqueOrThrow({ where: { id }, include: { decisions: { orderBy: { cycle: "asc" } }, history: true } });
  const taskIds = async (userId: string, role: UserRole) => (await getAiDecisionTasks({ id: userId, role })).map((row) => row.id);
  const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

  beforeAll(async () => {
    await setGroup(groupId);
    secondMember = (await prisma.user.create({ data: { email: `test-654-second-${suffix}@example.com`, name: "Test 654 second", role: "VIEWER" } })).id;
    users.second = secondMember;
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { members: { connect: { id: secondMember } } } });
    ownSys = (await prisma.system.create({ data: { name: `Test 654 Own ${suffix}`, ownerId: users.member, status: "ONBOARDED" } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 654 Facet ${suffix}` } })).id;
    controlId = (
      await prisma.control.create({
        data: { code: `T654-${suffix}`, title: "Test 654 Control", description: "Fixture", category: "Security", applicability: "PER_SYSTEM", deploymentFacets: { connect: { id: facetId } } },
      })
    ).id;
  });

  afterAll(async () => {
    await prisma.aiUseCase.deleteMany({ where: { id: { in: useCaseIds } } });
    await prisma.controlAssessment.deleteMany({ where: { controlId } });
    await prisma.control.deleteMany({ where: { id: controlId } });
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.system.deleteMany({ where: { id: ownSys } });
  });

  it("records an approval with its reason, decider, group and cycle, one history row, and shows it to every reader", async () => {
    const id = await newCase();
    const { status, json } = await decide(users.member, id, approve({ reason: "  Oversight is adequate  " }));
    expect(status).toBe(201);
    expect(json.useCase).toMatchObject({ reviewStatus: "APPROVED", reviewCycle: 1, canDecide: false, blockedReason: null });
    const row = await stored(id);
    expect(row.reviewStatus).toBe("APPROVED");
    expect(row.decisions).toMatchObject([{ cycle: 1, outcome: "APPROVED", reason: "Oversight is adequate", deciderId: users.member, reviewGroupId: groupId, reviewGroupName: `Test 654 AI ${suffix}` }]);
    expect(row.history.filter((entry) => entry.kind === "DECIDED")).toMatchObject([{ actorId: users.member }]);

    const asReader = (await read("other", id)).json.useCase;
    expect(asReader).toMatchObject({ history: null, canDecide: false, isGroupMember: false });
    expect(asReader.decisions).toMatchObject([{ outcome: "APPROVED", reason: "Oversight is adequate", deciderName: "Test 654 member", groupName: `Test 654 AI ${suffix}`, cycle: 1 }]);
    const list = await (await GET(requestAs("/api/ai-use-cases", users.other, "GET"))).json();
    expect(list.useCases.find((u: { id: string }) => u.id === id)).toMatchObject({ reviewStatus: "APPROVED", canDecide: false, latestDecision: { outcome: "APPROVED", cycle: 1 } });
  });

  it("records a rejection with its reason", async () => {
    const rejected = await newCase({ riskTier: "MINIMAL" });
    expect((await decide(users.member, rejected, approve({ outcome: "REJECTED" }))).json.useCase.reviewStatus).toBe("REJECTED");
  });

  it("refuses to approve a Prohibited use case with 409 and nothing changed, but rejects it", async () => {
    const id = await newCase({ riskTier: "PROHIBITED" });
    const before = await full(id);
    const { status, json } = await decide(users.member, id, approve());
    expect(status).toBe(409);
    expect(json.error).toBe("A Prohibited AI use case can only be rejected");
    expect(await full(id)).toBe(before);
    expect((await decide(users.member, id, approve({ outcome: "REJECTED" }))).status).toBe(201);
    expect((await stored(id)).reviewStatus).toBe("REJECTED");
  });

  it("allows approval again once the tier is no longer Prohibited", async () => {
    const id = await newCase({ riskTier: "PROHIBITED" });
    await patch("sysOwner", id, { riskTier: "HIGH" });
    expect((await decide(users.member, id, approve({ cycle: 2 }))).status).toBe(201);
  });

  it("offers the decision to an eligible member only", async () => {
    const id = await newCase();
    expect((await read("member", id)).json.useCase).toMatchObject({ canDecide: true, blockedReason: null, isGroupMember: true });
    expect((await read("admin", id)).json.useCase).toMatchObject({ canDecide: false, blockedReason: expect.stringContaining("Admin who isn't a member") });
    expect((await read("sysOwner", id)).json.useCase.canDecide).toBe(false);
  });

  it.each([
    ["the use case's owner, a member", { extra: () => ({ ownerId: users.member }), who: "member", error: /You own this AI use case/ }],
    ["the System's owner, a member", { extra: () => ({ systemId: ownSys, informationTypeIds: [] }), who: "member", error: /You own this System/ }],
    ["a non-member", { extra: () => ({}), who: "other", error: /Only members/ }],
    ["an Admin who isn't a member", { extra: () => ({}), who: "admin", error: /Admin who isn't a member/ }],
  ])("refuses %s with 403 and changes nothing", async (_label, { extra, who, error }) => {
    const id = await newCase(extra(), "admin");
    const before = await full(id);
    const { status, json } = await decide(users[who], id, approve());
    expect(status).toBe(403);
    expect(json.error).toMatch(error);
    expect(await full(id)).toBe(before);
    expect(await taskIds(users[who], ROLES[who])).not.toContain(`${id}:ai-review`);
  });

  it("refuses a former member with 403 and changes nothing", async () => {
    const id = await newCase();
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { members: { disconnect: { id: secondMember } } } });
    const before = await full(id);
    expect((await decide(secondMember, id, approve())).status).toBe(403);
    expect(await full(id)).toBe(before);
    expect(await taskIds(secondMember, "VIEWER")).toEqual([]);
    await prisma.reviewGroup.update({ where: { id: groupId }, data: { members: { connect: { id: secondMember } } } });
  });

  it("refuses everyone while no group is chosen, with nothing changed and no task", async () => {
    const id = await newCase();
    await setGroup(null);
    const before = await full(id);
    const { status, json } = await decide(users.member, id, approve());
    expect(status).toBe(403);
    expect(json.error).toMatch(/No AI Review Group is chosen/);
    expect(await full(id)).toBe(before);
    expect(await taskIds(users.member, "VIEWER")).toEqual([]);
    await setGroup(groupId);
  });

  it("answers 404 for a System the member can't see or a missing id, and 401 unsigned, changing nothing", async () => {
    const hidden = await newCase({ systemId: draftSys, informationTypeIds: [] }, "admin");
    const before = await full(hidden);
    expect((await decide(users.member, hidden, approve())).status).toBe(404);
    expect((await decide(users.member, "missing-id", approve())).status).toBe(404);
    expect((await decide(null, hidden, approve())).status).toBe(401);
    expect(await full(hidden)).toBe(before);
    expect(await taskIds(users.member, "VIEWER")).not.toContain(`${hidden}:ai-review`);
  });

  it.each([
    ["no outcome", { reason: "x", cycle: 1 }],
    ["pending review as outcome", { outcome: "PENDING_REVIEW", reason: "x", cycle: 1 }],
    ["a blank reason", { outcome: "APPROVED", reason: "   ", cycle: 1 }],
    ["an overlong reason", { outcome: "APPROVED", reason: "x".repeat(2001), cycle: 1 }],
    ["no cycle", { outcome: "APPROVED", reason: "x" }],
    ["a cycle that is text", { outcome: "APPROVED", reason: "x", cycle: "1" }],
    ["an unknown field", { outcome: "APPROVED", reason: "x", cycle: 1, deciderId: "me" }],
  ])("refuses %s with 400 and changes nothing", async (_label, payload) => {
    const id = await newCase();
    const before = await full(id);
    expect((await decide(users.member, id, payload)).status).toBe(400);
    expect(await full(id)).toBe(before);
  });

  it("refuses a second decision and a stale cycle with 409 and reload wording, changing nothing", async () => {
    const id = await newCase();
    await decide(users.member, id, approve());
    let before = await full(id);
    const again = await decide(secondMember, id, approve({ outcome: "REJECTED" }));
    expect(again.status).toBe(409);
    expect(again.json.error).toMatch(/Reload/);
    expect(await full(id)).toBe(before);

    const pending = await newCase();
    await patch("sysOwner", pending, { riskTier: "HIGH" }); // still pending, but the content moved on
    expect((await stored(pending)).reviewCycle).toBe(2);
    before = await full(pending);
    const stale = await decide(users.member, pending, approve());
    expect(stale.status).toBe(409);
    expect(stale.json.error).toMatch(/changed since you opened it. Reload/);
    expect(await full(pending)).toBe(before);
    expect((await decide(users.member, pending, approve({ cycle: 2 }))).status).toBe(201);
  });

  it("lets exactly one of two concurrent decisions through", async () => {
    for (let round = 0; round < 3; round++) {
      const id = await newCase();
      const results = await Promise.all([decide(users.member, id, approve()), decide(secondMember, id, approve({ outcome: "REJECTED" }))]);
      expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
      const row = await stored(id);
      expect(row.decisions).toHaveLength(1);
      expect(row.reviewStatus).toBe(row.decisions[0].outcome);
      expect(row.history.filter((entry) => entry.kind === "DECIDED")).toHaveLength(1);
    }
  });

  it("never leaves changed content approved when a decision races a trigger edit", async () => {
    for (let round = 0; round < 3; round++) {
      const id = await newCase();
      const [decision, edit] = await Promise.all([decide(users.member, id, approve()), patch("sysOwner", id, { modelReference: `Model ${round}` })]);
      expect(edit.status).toBe(200);
      expect([201, 409]).toContain(decision.status);
      const row = await stored(id);
      expect(row).toMatchObject({ reviewStatus: "PENDING_REVIEW", reviewCycle: 2 });
      expect(row.decisions.map((entry) => entry.cycle)).toEqual(decision.status === 201 ? [1] : []);
    }
  });

  it("waits for an edit in progress and refuses the decision made on the old content", async () => {
    const id = await newCase();
    let pending: ReturnType<typeof decide> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.aiUseCase.update({ where: { id }, data: { reviewCycle: 2 } });
      pending = decide(users.member, id, approve());
      await sleep(300);
    });
    expect((await pending!).status).toBe(409);
    expect((await stored(id)).decisions).toEqual([]);
  });

  it("refuses a member who is becoming the System's owner while deciding", async () => {
    const id = await newCase();
    let pending: ReturnType<typeof decide> | undefined;
    await prisma.$transaction(async (tx) => {
      await tx.system.update({ where: { id: sysA }, data: { ownerId: users.member } });
      pending = decide(users.member, id, approve());
      await sleep(300);
    });
    try {
      expect((await pending!).status).toBe(403);
      expect((await stored(id)).reviewStatus).toBe("PENDING_REVIEW");
    } finally {
      await prisma.system.update({ where: { id: sysA }, data: { ownerId: users.sysOwner } });
    }
  });

  it.each([
    ["the model reference", () => ({ modelReference: "Vendor model v9" }), "model reference"],
    ["the data categories", () => ({ dataCategories: ["HR queries", "Health"] }), "data categories"],
    ["the Information Types", () => ({ informationTypeIds: [typeA, typeB] }), "Information Types"],
    ["the risk tier", () => ({ riskTier: "HIGH" }), "risk tier"],
  ])("puts an approved use case back to review when %s change, keeping the decision", async (_label, change, field) => {
    const id = await newCase();
    await decide(users.member, id, approve());
    const before = (await stored(id)).decisions;
    expect((await patch("sysOwner", id, change())).json.useCase).toMatchObject({ reviewStatus: "PENDING_REVIEW", reviewCycle: 2, decisions: [{ cycle: 1 }] });
    const row = await stored(id);
    expect(row.decisions).toEqual(before);
    expect(row.history.filter((entry) => entry.kind === "REOPENED").map((entry) => entry.detail)).toEqual([`Back to pending review: ${field} changed. The earlier decisions stay as history`]);
    expect(await taskIds(users.member, "VIEWER")).toContain(`${id}:ai-review`);
    expect((await decide(users.member, id, approve({ outcome: "REJECTED", cycle: 2 }))).status).toBe(201);
    expect((await stored(id)).decisions.map((entry) => entry.cycle)).toEqual([1, 2]);
  });

  it("re-opens a rejected use case once for an edit mixing several trigger and other fields", async () => {
    const id = await newCase();
    await decide(users.member, id, approve({ outcome: "REJECTED" }));
    await patch("sysOwner", id, { riskTier: "MINIMAL", modelReference: "Vendor model v3", intendedUse: "Something else" });
    const row = await stored(id);
    expect(row).toMatchObject({ reviewStatus: "PENDING_REVIEW", reviewCycle: 2 });
    expect(row.history.filter((entry) => entry.kind === "REOPENED").map((entry) => entry.detail)).toEqual([expect.stringContaining("model reference, risk tier changed")]);
  });

  it.each([
    ["the name", () => ({ name: `Test 654 Review renamed ${suffix}` })],
    ["the owner", () => ({ ownerId: users.sysOwner })],
    ["the intended use", () => ({ intendedUse: "Draft job adverts" })],
    ["the human oversight", () => ({ humanOversight: "Two officers review" })],
    ["nothing at all", () => ({ riskTier: "LIMITED", modelReference: "Vendor model v1", informationTypeIds: [typeA], dataCategories: ["HR queries", "Payroll"] })],
    ["only the order of the data categories", () => ({ dataCategories: ["Payroll", "HR queries"] })],
    ["only the letter case of the data categories", () => ({ dataCategories: ["hr queries", "PAYROLL"] })],
  ])("keeps the approval when an edit changes %s", async (_label, change) => {
    const id = await newCase({ dataCategories: ["HR queries", "Payroll"] });
    await decide(users.member, id, approve());
    expect((await patch("sysOwner", id, change())).status).toBe(200);
    const row = await stored(id);
    expect(row).toMatchObject({ reviewStatus: "APPROVED", reviewCycle: 1 });
    expect(row.history.filter((entry) => entry.kind === "REOPENED")).toEqual([]);
  });

  it("keeps a past decision as it was after the setting changes and the group is renamed and deleted", async () => {
    const doomed = (await prisma.reviewGroup.create({ data: { name: `Test 654 Doomed Deciders ${suffix}`, members: { connect: { id: users.stranger } } } })).id;
    await setGroup(doomed);
    const id = await newCase();
    expect((await decide(users.stranger, id, approve())).status).toBe(201);
    const before = (await stored(id)).decisions;
    const expectUnchanged = async () => {
      expect((await stored(id)).decisions).toEqual(before);
      expect((await read("sysOwner", id)).json.useCase).toMatchObject({ reviewStatus: "APPROVED", decisions: [{ groupName: `Test 654 Doomed Deciders ${suffix}`, deciderName: "Test 654 stranger" }] });
    };
    await setGroup(otherGroupId);
    await expectUnchanged();
    await prisma.reviewGroup.update({ where: { id: doomed }, data: { name: `Test 654 Doomed Renamed ${suffix}` } });
    await expectUnchanged();
    await prisma.reviewGroup.delete({ where: { id: doomed } });
    await expectUnchanged();
    await setGroup(groupId);
  });

  it("changes no ATO, gate decision, Control Assessment, Change Review or Change Event when deciding, rejecting or re-opening", async () => {
    await prisma.controlAssessment.create({ data: { systemId: sysA, controlId } });
    await prisma.changeReview.create({ data: { systemId: sysA } });
    await prisma.gateDecision.create({ data: { systemId: sysA, gate: "OG1", outcome: "AUTHORIZE", comment: "Test 654", decidedById: users.admin } });
    const picture = async () =>
      JSON.stringify([
        await prisma.system.findUnique({ where: { id: sysA } }),
        await prisma.controlAssessment.findMany({ where: { systemId: sysA }, orderBy: { id: "asc" } }),
        await prisma.gateDecision.findMany({ where: { systemId: sysA }, orderBy: { id: "asc" } }),
        await prisma.approval.findMany({ where: { systemId: sysA }, orderBy: { id: "asc" } }),
        await prisma.changeReview.findMany({ where: { systemId: sysA }, include: { controls: true }, orderBy: { id: "asc" } }),
        await prisma.changeEvent.findMany({ where: { OR: [{ systemId: sysA }, { actorId: { in: [users.member, users.sysOwner] } }] }, orderBy: { id: "asc" } }),
      ]);
    const before = await picture();
    const id = await newCase();
    await decide(users.member, id, approve());
    await patch("sysOwner", id, { riskTier: "PROHIBITED" });
    await decide(users.member, id, approve({ outcome: "REJECTED", cycle: 2 }));
    await patch("sysOwner", id, { riskTier: "HIGH" });
    expect((await stored(id)).reviewCycle).toBe(3);
    expect(await picture()).toBe(before);
  });

  it("gives each eligible member a My tasks row that goes once decided", async () => {
    const id = await newCase();
    const rowId = `${id}:ai-review`;
    expect(await taskIds(users.member, "VIEWER")).toContain(rowId);
    expect(await taskIds(secondMember, "VIEWER")).toContain(rowId);
    for (const who of ["admin", "other", "sysOwner", "owner"]) expect(await taskIds(users[who], ROLES[who])).toEqual([]);
    const home = await roleView({ id: users.member, name: "Test 654 member", role: "VIEWER" });
    expect(home.tasks?.find((task) => task.id === rowId)).toMatchObject({ kind: "AI use case review", href: `/systems/ai-use-cases/${id}` });
    await decide(users.member, id, approve());
    expect(await taskIds(users.member, "VIEWER")).not.toContain(rowId);
    expect(await taskIds(secondMember, "VIEWER")).not.toContain(rowId);
  });
});

describe("the register and detail loaders (#656)", () => {
  const as = (key: string) => ({ id: users[key], role: ROLES[key] });
  const mine = <T extends { name: string }>(list: T[]) => list.filter((entry) => entry.name.includes(suffix));
  let onA: string;
  let onDraft: string;

  beforeAll(async () => {
    await setGroup(groupId);
    onA = (await create("sysOwner", { name: `Test 654 Loader A ${suffix}` })).json.useCase.id;
    onDraft = (await create("admin", { name: `Test 654 Loader Secret ${suffix}`, systemId: draftSys, informationTypeIds: [] })).json.useCase.id;
  });

  it("gives a System Owner their own Systems first and nothing from a System they can't see", async () => {
    const data = await loadAiRegister(as("sysOwner"));
    expect(data.systems[0]).toMatchObject({ id: sysA, canRegister: true });
    expect(data.systems.map((system) => system.id)).not.toContain(draftSys);
    expect(data.systems.find((system) => system.id === sysB)).toMatchObject({ canRegister: false });
    expect(data.items.map((item) => item.id)).toContain(onA);
    expect(data.items.map((item) => item.id)).not.toContain(onDraft);
  });

  it("lets a group member register and decide, and keeps an Admin who isn't a member from deciding", async () => {
    const member = await loadAiRegister(as("member"));
    expect(member.isGroupMember).toBe(true);
    expect(mine(member.systems).every((system) => system.canRegister)).toBe(true);
    expect(member.items.find((item) => item.id === onA)).toMatchObject({ canDecide: true });
    const admin = await loadAiRegister(as("admin"));
    expect(admin.isGroupMember).toBe(false);
    expect(admin.items.filter((item) => item.canDecide)).toEqual([]);
    expect(admin.items.map((item) => item.id)).toContain(onDraft);
  });

  it("leaks no counts to an unrelated User", async () => {
    const data = await loadAiRegister(as("stranger"));
    const visible = new Set(data.systems.map((system) => system.id));
    expect(visible.has(draftSys)).toBe(false);
    expect(data.items.every((item) => visible.has(item.systemId))).toBe(true);
    expect(data.systems.every((system) => !system.canRegister)).toBe(true);
    expect(await loadUseCaseDetail(as("stranger"), onDraft)).toBeNull();
  });

  it("loads the change form's choices and history for the use case owner only", async () => {
    const owner = await loadUseCaseDetail(as("owner"), onA);
    expect(owner!.systemStatus).toBe("ONBOARDED");
    expect(owner!.systemUseCaseCount).toBe(await prisma.aiUseCase.count({ where: { systemId: sysA } }));
    expect(owner!.choices!.systems).toMatchObject([{ id: sysA, informationTypes: [{ id: typeA }, { id: typeB }] }]);
    expect(owner!.choices!.users.map((entry) => entry.id)).not.toContain(users.deactivated);
    expect(owner!.useCase.history).not.toBeNull();
    const reader = await loadUseCaseDetail(as("stranger"), onA);
    expect(reader!.choices).toBeNull();
    expect(reader!.useCase.history).toBeNull();
  });

  it("reads a use case changed after a decision as back in review", async () => {
    await DECIDE(requestAs(`/api/ai-use-cases/${onA}/decisions`, users.member, "POST", { outcome: "APPROVED", reason: "Fine", cycle: 1 }), ctx(onA));
    await patch("owner", onA, { modelReference: "Vendor model v2" });
    const listed = (await loadAiRegister(as("owner"))).items.find((item) => item.id === onA)!;
    expect(laneOf(listed)).toBe("back");
    expect(listed.latestDecision).toMatchObject({ cycle: 1 });
  });
});
