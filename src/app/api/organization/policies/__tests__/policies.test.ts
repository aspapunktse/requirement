import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";
import { loadControlPageView } from "@/app/controls/[code]/control-page-data";
import { PATCH as PATCH_DRAFT, POST as POST_DRAFT } from "../[id]/draft/route";

/** Organization Policies (#610): create and edit a policy, its one draft, who may do what, validation, history and concurrency. */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  owner: "SYSTEM_OWNER",
  other: "SYSTEM_OWNER",
  viewer: "VIEWER",
  auditor: "INTERNAL_AUDITOR",
  riskOwner: "RISK_OWNER",
};
const users: Record<string, string> = {};
const controls: Record<string, string> = {};
let deactivatedId: string;
let facetId: string;
const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const json = (response: Response) => response.json();
const policyIds: string[] = [];

const URL_V1 = "https://docs.example.test/aup/v1";
/** A version approved and published yesterday (slice 2, #611, records who approved it, the number and the dates; the database requires them). */
const APPROVED_V1 = () => ({
  state: "APPROVED" as const,
  documentUrl: URL_V1,
  revision: "MAJOR" as const,
  versionMajor: 1,
  versionMinor: 0,
  submittedById: users.admin,
  submittedAt: new Date(Date.now() - 2 * 86_400_000),
  approvedById: users.cm,
  approvedAt: new Date(Date.now() - 86_400_000),
  publishedOn: new Date(Date.UTC(2026, 0, 1)),
});

async function create(who: string, body: Record<string, unknown> = {}) {
  const response = await POST(
    requestAs("/api/organization/policies", users[who], "POST", {
      title: `Test 610 Policy ${suffix}`,
      ownerId: users.owner,
      controlIds: [controls.a],
      readers: { audience: "ALL_USERS" },
      ...body,
    }),
  );
  const payload = await json(response);
  if (response.status === 201) policyIds.push(payload.id);
  return { status: response.status, payload, id: payload.id as string };
}

const counts = async () => ({
  policies: await prisma.organizationPolicy.count({ where: { id: { in: policyIds } } }),
  allPolicies: await prisma.organizationPolicy.count({ where: { title: { startsWith: "Test 610" } } }),
  versions: await prisma.organizationPolicyVersion.count({ where: { policyId: { in: policyIds } } }),
  history: await prisma.organizationPolicyHistory.count({ where: { policyId: { in: policyIds } } }),
  links: await prisma.organizationPolicyControl.count({ where: { policyId: { in: policyIds } } }),
  // Anything written by this file's Users: a policy writes no Change Event.
  events: await prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } }),
});

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-610-${key}-${suffix}@example.com`, name: `Test 610 ${key}`, role } })).id;
  }
  deactivatedId = (await prisma.user.create({ data: { email: `test-610-gone-${suffix}@example.com`, name: "Test 610 gone", role: "VIEWER", deactivatedAt: new Date() } })).id;
  users.gone = deactivatedId;
  // Controls assessed per System are scoped to a private Deployment Facet so they don't leak into other test files.
  facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 610 Facet ${suffix}` } })).id;
  const make = async (key: string, applicability: "ORGANIZATIONAL" | "PER_SYSTEM" | "BOTH") =>
    (controls[key] = (
      await prisma.control.create({
        data: {
          code: `TEST610-${key}-${suffix}`,
          title: `Test 610 ${key}`,
          description: "x",
          category: "Security",
          applicability,
          deploymentFacets: applicability === "ORGANIZATIONAL" ? undefined : { connect: [{ id: facetId }] },
        },
      })
    ).id);
  await make("a", "ORGANIZATIONAL");
  await make("b", "ORGANIZATIONAL");
  await make("perSystem", "PER_SYSTEM");
  await make("both", "BOTH");
  await make("solo", "ORGANIZATIONAL");
});

afterAll(async () => {
  await prisma.organizationPolicy.deleteMany({ where: { id: { in: policyIds } } });
  await prisma.control.deleteMany({ where: { id: { in: Object.values(controls) } } });
  await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("POST /api/organization/policies", { timeout: 30_000 }, () => {
  it.each(["admin", "cm"])("lets %s create a policy and writes a POLICY_CREATED history row", async (who) => {
    const { status, id } = await create(who, { title: `Test 610 Created by ${who} ${suffix}`, controlIds: [controls.a, controls.b, controls.a], readers: { audience: "ROLES", roles: ["VIEWER", "ADMIN", "VIEWER"] }, cadenceMonths: 6 });
    expect(status).toBe(201);
    const policy = await prisma.organizationPolicy.findUniqueOrThrow({ where: { id }, include: { controls: true, history: true } });
    expect(policy).toMatchObject({ ownerId: users.owner, audience: "ROLES", cadenceMonths: 6, createdById: users[who] });
    expect(policy.audienceRoles).toEqual(["ADMIN", "VIEWER"]);
    expect(policy.controls.map((c) => c.controlId).sort()).toEqual([controls.a, controls.b].sort());
    expect(policy.history).toHaveLength(1);
    expect(policy.history[0]).toMatchObject({ kind: "POLICY_CREATED", actorId: users[who] });
    expect(policy.history[0].detail).toContain("review every 6 months");
  });

  it("defaults the cadence to 12 months and stores no roles for all Users", async () => {
    const { id } = await create("admin", { readers: { audience: "ALL_USERS", roles: ["VIEWER"] } });
    expect(await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } })).toMatchObject({ cadenceMonths: 12, audience: "ALL_USERS", audienceRoles: [] });
  });

  it.each(["owner", "other", "viewer", "auditor", "riskOwner"])("refuses %s with 403 and changes nothing", async (who) => {
    const before = await counts();
    const { status } = await create(who);
    expect(status).toBe(403);
    expect(await counts()).toEqual(before);
  });

  it("refuses a request with no acting User with 401", async () => {
    const before = await counts();
    const response = await POST(requestAs("/api/organization/policies", null, "POST", { title: "x" }));
    expect(response.status).toBe(401);
    expect(await counts()).toEqual(before);
  });

  it("refuses a Control that is not Organizational (per-System, and Both) with nothing changed", async () => {
    const before = await counts();
    for (const key of ["perSystem", "both"]) {
      const { status, payload } = await create("admin", { controlIds: [controls.a, controls[key]] });
      expect(status).toBe(400);
      expect(payload.error).toContain("Organizational");
    }
    expect(await counts()).toEqual(before);
  });

  it.each([
    ["no Controls", { controlIds: [] }],
    ["an unknown Control", { controlIds: ["nope"] }],
    ["roles with no role", { readers: { audience: "ROLES", roles: [] } }],
    ["roles left out", { readers: { audience: "ROLES" } }],
    ["a role that does not exist", { readers: { audience: "ROLES", roles: ["WIZARD"] } }],
    ["no readers", { readers: undefined }],
    ["a zero cadence", { cadenceMonths: 0 }],
    ["a negative cadence", { cadenceMonths: -3 }],
    ["a fractional cadence", { cadenceMonths: 1.5 }],
    ["a text cadence", { cadenceMonths: "12" }],
    ["a blank title", { title: "   " }],
    ["no owner", { ownerId: undefined }],
    ["an unknown owner", { ownerId: "nobody" }],
  ])("refuses %s with 400 and changes nothing", async (_label, body) => {
    const before = await counts();
    const { status } = await create("admin", body);
    expect(status).toBe(400);
    expect(await counts()).toEqual(before);
  });

  it("refuses a deactivated owner with nothing changed", async () => {
    const before = await counts();
    const { status, payload } = await create("cm", { ownerId: deactivatedId });
    expect(status).toBe(400);
    expect(payload.error).toMatch(/deactivated/);
    expect(await counts()).toEqual(before);
  });

  it("is not a Change Event and changes no Control, System or Organization implementation", async () => {
    const before = await counts();
    const implBefore = await prisma.organizationControlImplementation.count({ where: { controlId: { in: Object.values(controls) } } });
    await create("admin", { title: `Test 610 Silent ${suffix}` });
    expect((await counts()).events).toBe(before.events);
    expect(await prisma.organizationControlImplementation.count({ where: { controlId: { in: Object.values(controls) } } })).toBe(implBefore);
  });
});

describe("PATCH /api/organization/policies/[id]", { timeout: 30_000 }, () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("admin", { title: `Test 610 Editable ${suffix}`, controlIds: [controls.a] })).id;
  });
  const patch = (who: string, body: unknown, policyId = id) => PATCH(requestAs(`/api/organization/policies/${policyId}`, users[who], "PATCH", body), ctx(policyId));

  it("edits every field and writes one POLICY_UPDATED row naming what changed", async () => {
    const historyBefore = await prisma.organizationPolicyHistory.count({ where: { policyId: id } });
    const response = await patch("cm", {
      title: `Test 610 Renamed ${suffix}`,
      ownerId: users.other,
      controlIds: [controls.b],
      readers: { audience: "ROLES", roles: ["VIEWER"] },
      cadenceMonths: 24,
    });
    expect(response.status).toBe(200);
    expect((await json(response)).changed).toBe(true);
    const policy = await prisma.organizationPolicy.findUniqueOrThrow({ where: { id }, include: { controls: true, history: { orderBy: { createdAt: "desc" } } } });
    expect(policy).toMatchObject({ title: `Test 610 Renamed ${suffix}`, ownerId: users.other, audience: "ROLES", audienceRoles: ["VIEWER"], cadenceMonths: 24 });
    expect(policy.controls.map((c) => c.controlId)).toEqual([controls.b]);
    expect(policy.history).toHaveLength(historyBefore + 1);
    expect(policy.history[0].kind).toBe("POLICY_UPDATED");
    expect(policy.history[0].detail).toContain("owner Test 610 owner to Test 610 other");
    expect(policy.history[0].detail).toContain("review cadence 12 months to 24 months");
  });

  it("writes nothing when the body repeats what is stored", async () => {
    const before = await counts();
    const response = await patch("admin", { cadenceMonths: 24, ownerId: users.other });
    expect(response.status).toBe(200);
    expect((await json(response)).changed).toBe(false);
    expect(await counts()).toEqual(before);
  });

  it.each(["owner", "other", "viewer", "auditor"])("refuses %s with 403 and changes nothing", async (who) => {
    const before = await counts();
    const row = await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } });
    expect((await patch(who, { cadenceMonths: 3 })).status).toBe(403);
    expect(await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } })).toEqual(row);
    expect(await counts()).toEqual(before);
  });

  it("refuses an empty body, a non-Organizational Control, an empty role list and a bad cadence with nothing changed", async () => {
    const before = await counts();
    const row = await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } });
    for (const body of [{}, { controlIds: [controls.perSystem] }, { controlIds: [] }, { readers: { audience: "ROLES", roles: [] } }, { cadenceMonths: 0 }, { cadenceMonths: 2.5 }, { title: "" }]) {
      expect((await patch("admin", body)).status).toBe(400);
    }
    expect(await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } })).toEqual(row);
    expect(await counts()).toEqual(before);
  });

  it("refuses a new deactivated owner, but a deactivated current owner stays and the policy stays editable", async () => {
    const gone = (await create("admin", { title: `Test 610 Orphan ${suffix}` })).id;
    await prisma.organizationPolicy.update({ where: { id: gone }, data: { ownerId: deactivatedId } });
    expect((await patch("cm", { ownerId: deactivatedId }, gone)).status).toBe(200);
    expect((await patch("cm", { cadenceMonths: 9 }, gone)).status).toBe(200);
    expect((await prisma.organizationPolicy.findUniqueOrThrow({ where: { id: gone } })).cadenceMonths).toBe(9);
    const before = await counts();
    expect((await patch("cm", { ownerId: users.other }, id)).status).toBe(200);
    expect((await patch("cm", { ownerId: deactivatedId }, id)).status).toBe(400);
    expect((await prisma.organizationPolicy.findUniqueOrThrow({ where: { id } })).ownerId).toBe(users.other);
    expect((await counts()).policies).toBe(before.policies);
  });

  it("answers 404 for a missing policy", async () => {
    expect((await patch("admin", { cadenceMonths: 3 }, "missing")).status).toBe(404);
  });
});

describe("the draft", { timeout: 30_000 }, () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("admin", { title: `Test 610 Drafted ${suffix}`, ownerId: users.owner })).id;
  });
  const post = (who: string, body: unknown, policyId = id) => POST_DRAFT(requestAs(`/api/organization/policies/${policyId}/draft`, users[who], "POST", body), ctx(policyId));
  const patchDraft = (who: string, body: unknown, policyId = id) => PATCH_DRAFT(requestAs(`/api/organization/policies/${policyId}/draft`, users[who], "PATCH", body), ctx(policyId));

  it.each(["other", "viewer", "auditor", "riskOwner"])("refuses %s with 403 and writes nothing, even with a bad body", async (who) => {
    const before = await counts();
    expect((await post(who, { documentUrl: URL_V1 })).status).toBe(403);
    expect((await post(who, {})).status).toBe(403);
    expect((await patchDraft(who, { summary: "x" })).status).toBe(403);
    expect(await counts()).toEqual(before);
  });

  it("refuses the draft of a missing policy: 403 for a non-manager, 404 for a manager", async () => {
    expect((await post("viewer", { documentUrl: URL_V1 }, "missing")).status).toBe(403);
    expect((await post("admin", { documentUrl: URL_V1 }, "missing")).status).toBe(404);
  });

  it("requires a web link, and an optional summary", async () => {
    const before = await counts();
    for (const body of [{}, { documentUrl: "" }, { documentUrl: "not a link" }, { documentUrl: "ftp://x.example/a" }, { documentUrl: URL_V1, summary: "x".repeat(2001) }]) {
      expect((await post("owner", body)).status).toBe(400);
    }
    expect(await counts()).toEqual(before);
  });

  it("lets the owner create the draft and records DRAFT_CREATED with the version id", async () => {
    const response = await post("owner", { documentUrl: ` ${URL_V1} `, summary: "  First version  " });
    expect(response.status).toBe(201);
    const draftId = (await json(response)).id;
    const draft = await prisma.organizationPolicyVersion.findUniqueOrThrow({ where: { id: draftId } });
    expect(draft).toMatchObject({ policyId: id, state: "DRAFT", documentUrl: URL_V1, summary: "First version", authorId: users.owner });
    const history = await prisma.organizationPolicyHistory.findMany({ where: { policyId: id, kind: "DRAFT_CREATED" } });
    expect(history).toHaveLength(1);
    expect(history[0]).toMatchObject({ versionId: draftId, actorId: users.owner });
  });

  it("refuses a second draft with 409 and changes nothing", async () => {
    const before = await counts();
    expect((await post("admin", { documentUrl: URL_V1 })).status).toBe(409);
    expect(await counts()).toEqual(before);
  });

  it("lets the owner, a Compliance Manager and an Admin edit the draft, one DRAFT_UPDATED row each, and none when nothing changes", async () => {
    for (const [who, summary] of [["owner", "By owner"], ["cm", "By cm"], ["admin", "By admin"]] as const) {
      const before = await counts();
      const response = await patchDraft(who, { documentUrl: `${URL_V1}?by=${who}`, summary });
      expect(response.status).toBe(200);
      expect((await json(response)).changed).toBe(true);
      expect((await counts()).history).toBe(before.history + 1);
    }
    const draft = await prisma.organizationPolicyVersion.findFirstOrThrow({ where: { policyId: id } });
    expect(draft).toMatchObject({ documentUrl: `${URL_V1}?by=admin`, summary: "By admin" });
    const before = await counts();
    expect((await json(await patchDraft("admin", { summary: "By admin" }))).changed).toBe(false);
    expect(await counts()).toEqual(before);
    expect((await patchDraft("admin", { summary: "" })).status).toBe(200);
    expect((await prisma.organizationPolicyVersion.findFirstOrThrow({ where: { policyId: id } })).summary).toBeNull();
    expect(await prisma.organizationPolicyHistory.count({ where: { policyId: id, kind: "DRAFT_UPDATED" } })).toBe(4);
  });

  it("refuses an edit with no change fields, and an edit of a policy with no draft", async () => {
    expect((await patchDraft("admin", {})).status).toBe(400);
    const bare = (await create("admin", { title: `Test 610 Bare ${suffix}` })).id;
    expect((await patchDraft("admin", { summary: "x" }, bare)).status).toBe(404);
  });

  it("lets a Compliance Manager and an Admin create the draft of a policy someone else owns", async () => {
    for (const who of ["cm", "admin"]) {
      const other = (await create("admin", { title: `Test 610 Other ${who} ${suffix}` })).id;
      expect((await post(who, { documentUrl: URL_V1 }, other)).status).toBe(201);
    }
  });

  it("keeps a policy to one draft under concurrent creates", async () => {
    const other = (await create("admin", { title: `Test 610 Race ${suffix}` })).id;
    const responses = await Promise.all(Array.from({ length: 6 }, (_, i) => post(i % 2 ? "cm" : "owner", { documentUrl: `${URL_V1}?n=${i}` }, other)));
    const statuses = responses.map((r) => r.status).sort();
    expect(statuses.filter((s) => s === 201)).toHaveLength(1);
    expect(statuses.filter((s) => s === 409)).toHaveLength(5);
    expect(await prisma.organizationPolicyVersion.count({ where: { policyId: other, state: "DRAFT" } })).toBe(1);
    expect(await prisma.organizationPolicyHistory.count({ where: { policyId: other, kind: "DRAFT_CREATED" } })).toBe(1);
  });

  it("is refused by the database itself when a second draft is written around the API", async () => {
    await expect(prisma.organizationPolicyVersion.create({ data: { policyId: id, state: "DRAFT", documentUrl: URL_V1, authorId: users.admin } })).rejects.toThrow();
  });
});

describe("database rules", () => {
  it("rejects a non-positive cadence and inconsistent readers written around the API", async () => {
    const base = { title: "Test 610 Raw", ownerId: users.owner, createdById: users.admin };
    await expect(prisma.organizationPolicy.create({ data: { ...base, audience: "ALL_USERS", cadenceMonths: 0 } })).rejects.toThrow();
    await expect(prisma.organizationPolicy.create({ data: { ...base, audience: "ROLES", audienceRoles: [] } })).rejects.toThrow();
    await expect(prisma.organizationPolicy.create({ data: { ...base, audience: "ALL_USERS", audienceRoles: ["VIEWER"] } })).rejects.toThrow();
    expect(await prisma.organizationPolicy.count({ where: { title: "Test 610 Raw" } })).toBe(0);
  });
});

describe("reading", { timeout: 30_000 }, () => {
  let id: string;
  beforeAll(async () => {
    id = (await create("admin", { title: `Test 610 Readable ${suffix}`, ownerId: users.owner, readers: { audience: "ROLES", roles: ["VIEWER"] } })).id;
    await POST_DRAFT(requestAs(`/api/organization/policies/${id}/draft`, users.owner, "POST", { documentUrl: URL_V1 }), ctx(id));
  });
  const get = (who: string | null, policyId = id) => GET_ONE(requestAs(`/api/organization/policies/${policyId}`, who ? users[who] : null, "GET"), ctx(policyId));
  const list = async (who: string) => (await json(await GET(requestAs("/api/organization/policies", users[who], "GET")))).policies as { id: string }[];

  it.each(["owner", "cm", "admin"])("lets %s read the policy with its draft and history", async (who) => {
    const response = await get(who);
    expect(response.status).toBe(200);
    const { policy } = await json(response);
    expect(policy).toMatchObject({ id, hasDraft: true, canEditDraft: true, owner: { id: users.owner, deactivated: false } });
    expect(policy.draft.documentUrl).toBe(URL_V1);
    expect(policy.history.map((h: { kind: string }) => h.kind)).toEqual(["DRAFT_CREATED", "POLICY_CREATED"]);
    expect((await list(who)).map((p) => p.id)).toContain(id);
  });

  it.each(["other", "viewer", "auditor"])("hides the policy from %s until a version is approved: 404 and absent from the list", async (who) => {
    expect((await get(who)).status).toBe(404);
    expect((await list(who)).map((p) => p.id)).not.toContain(id);
  });

  it("answers 401 with no acting User", async () => {
    expect((await get(null)).status).toBe(401);
  });

  it("shows a deactivated owner as deactivated", async () => {
    const gone = (await create("admin", { title: `Test 610 Gone Owner ${suffix}` })).id;
    await prisma.organizationPolicy.update({ where: { id: gone }, data: { ownerId: deactivatedId } });
    expect((await json(await get("cm", gone))).policy.owner).toMatchObject({ id: deactivatedId, deactivated: true });
  });

  it("will show an approved policy to its readers only (the rule slice 2 relies on)", async () => {
    const approved = (await create("admin", { title: `Test 610 Approved ${suffix}`, readers: { audience: "ROLES", roles: ["VIEWER"] } })).id;
    await prisma.organizationPolicyVersion.create({ data: { policyId: approved, ...APPROVED_V1(), authorId: users.admin } });
    expect((await get("viewer", approved)).status).toBe(200);
    expect((await get("auditor", approved)).status).toBe(404);
    const { policy } = await json(await get("viewer", approved));
    expect(policy).toMatchObject({ draft: null, history: [], canEditDraft: false, canEdit: false });
    const everyone = (await create("admin", { title: `Test 610 Approved All ${suffix}`, readers: { audience: "ALL_USERS" } })).id;
    await prisma.organizationPolicyVersion.create({ data: { policyId: everyone, ...APPROVED_V1(), authorId: users.admin } });
    expect((await get("auditor", everyone)).status).toBe(200);
  });
});

describe("the Policies line of a Control's page", { timeout: 30_000 }, () => {
  it("lists the linked policies the viewer may read, and none that they may not", async () => {
    const title = `Test 610 Linked ${suffix}`;
    const id = (await create("admin", { title, controlIds: [controls.solo], readers: { audience: "ALL_USERS" } })).id;
    const code = `TEST610-solo-${suffix}`;
    const as = (key: string, role: UserRole) => ({ id: users[key], name: key, role });
    const linked = async (key: string, role: UserRole) => (await loadControlPageView(as(key, role), code))?.policies.map((policy) => ({ id: policy.id, title: policy.title }));
    expect(await linked("cm", "COMPLIANCE_MANAGER")).toEqual([{ id, title }]);
    expect(await linked("owner", "SYSTEM_OWNER")).toEqual([{ id, title }]);
    expect(await linked("viewer", "VIEWER")).toEqual([]);
    await prisma.organizationPolicyVersion.create({ data: { policyId: id, ...APPROVED_V1(), authorId: users.admin } });
    expect(await linked("viewer", "VIEWER")).toEqual([{ id, title }]);
    // A reader gets the current version but no review or acknowledgement counts; staff get both (#613).
    const asReader = (await loadControlPageView(as("viewer", "VIEWER"), code))?.policies[0];
    expect(asReader).toMatchObject({ currentLabel: "1.0", review: null, acknowledgements: null });
    const asManager = (await loadControlPageView(as("cm", "COMPLIANCE_MANAGER"), code))?.policies[0];
    expect(asManager?.review).not.toBeNull();
    expect(asManager?.acknowledgements).not.toBeNull();
  });
});
