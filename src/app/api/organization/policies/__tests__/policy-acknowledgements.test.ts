// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { PolicyRevision, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { createPolicy } from "@/lib/organization-policies";
import { loadPolicyAcknowledgements, readPolicyAcknowledgements } from "@/lib/organization-policy-acknowledgements";
import { readPolicyView } from "@/lib/organization-policies";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { getPolicyAcknowledgementTasks } from "@/lib/policy-acknowledgement-tasks";
import { acknowledgementChain, dayOf } from "@/lib/organization-policy-rules";
import { POST as ACKNOWLEDGE } from "../[id]/versions/[versionId]/acknowledge/route";
import { GET as OWNER_VIEW } from "../[id]/acknowledgements/route";

/**
 * Organization Policies, slice 3 (#612): acknowledging the exact version. A major version gives every reader an item, a minor one
 * carries acknowledgements over, the first version counts as major, a scheduled version gives nothing before its day, and readers
 * joining or leaving (new User, role change, deactivation, reactivation) change the items with no stored item. Every refusal asserts
 * the database is unchanged. CI is not seeded: every User and policy here is the test's own.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  admin: "ADMIN",
  cm: "COMPLIANCE_MANAGER",
  owner: "SYSTEM_OWNER",
  r1: "VIEWER",
  r2: "VIEWER",
  r3: "REVIEWER",
  outsider: "RISK_OWNER",
};
const users: Record<string, string> = {};
let controlId: string;
const policyIds: string[] = [];
const extraUsers: string[] = [];

const DAY_MS = 86_400_000;
const today = () => new Date(`${dayOf(new Date())}T00:00:00Z`);
const inDays = (n: number) => new Date(today().getTime() + n * DAY_MS);

const ctx = (id: string, versionId: string) => ({ params: Promise.resolve({ id, versionId }) });
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const ack = (who: string | null, policyId: string, versionId: string) =>
  ACKNOWLEDGE(requestAs(`/api/organization/policies/${policyId}/versions/${versionId}/acknowledge`, who ? users[who] : null, "POST"), ctx(policyId, versionId));
const ownerView = (who: string | null, policyId: string) => OWNER_VIEW(requestAs(`/api/organization/policies/${policyId}/acknowledgements`, who ? users[who] : null, "GET"), idCtx(policyId));
const tasksFor = async (who: string) => (await getPolicyAcknowledgementTasks({ id: users[who], role: ROLES[who] })).filter((row) => row.href.endsWith(`/organization/policies/${currentPolicy}`));
let currentPolicy = "";

async function newPolicy(roles: UserRole[] = ["VIEWER", "REVIEWER"]) {
  const result = await createPolicy(
    { id: users.admin, role: "ADMIN" },
    { title: `Test 612 Policy ${suffix} ${policyIds.length}`, ownerId: users.owner, controlIds: [controlId], readers: { audience: "ROLES", roles }, cadenceMonths: 12 },
  );
  if (!result.ok) throw new Error(result.error);
  policyIds.push(result.policyId);
  currentPolicy = result.policyId;
  return result.policyId;
}

let nextMinor = 0;
/** An approved version created directly (the approval flow has its own tests): `major.minor`, marked `revision`, published on `publishedOn`. */
async function version(policyId: string, major: number, minor: number, revision: PolicyRevision, publishedOn: Date = today()) {
  nextMinor += 1;
  return (
    await prisma.organizationPolicyVersion.create({
      data: {
        policyId,
        state: "APPROVED",
        documentUrl: `https://docs.example.test/612/${major}.${minor}.${nextMinor}`,
        authorId: users.admin,
        submittedById: users.admin,
        submittedAt: new Date(),
        approvedById: users.cm,
        approvedAt: new Date(),
        revision,
        versionMajor: major,
        versionMinor: minor,
        publishedOn,
      },
    })
  ).id;
}

const acknowledgementRows = () => prisma.organizationPolicyAcknowledgement.findMany({ where: { version: { policyId: { in: policyIds } } }, orderBy: { id: "asc" } });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-612-${key}-${suffix}@example.com`, name: `Test 612 ${key}`, role } })).id;
  }
  controlId = (await prisma.control.create({ data: { code: `TEST612-${suffix}`, title: "Test 612 control", description: "x", category: "Security", applicability: "ORGANIZATIONAL" } })).id;
});

afterAll(async () => {
  // Policies first: they cascade to their versions and acknowledgements, which reference the Users.
  await prisma.organizationPolicy.deleteMany({ where: { id: { in: policyIds } } });
  await prisma.control.deleteMany({ where: { id: controlId } });
  await prisma.user.deleteMany({ where: { id: { in: [...Object.values(users), ...extraUsers] } } });
});

describe("a major version (#612)", () => {
  it("gives every reader an item, and none to a User whose role is not among the readers", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    for (const who of ["r1", "r2", "r3"]) {
      const rows = await tasksFor(who);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ id: `${v1}:policy-acknowledgement`, kind: "Policy acknowledgement", status: "To acknowledge", title: `Test 612 Policy ${suffix} 0` });
    }
    // The owner, a Compliance Manager and an Admin are not readers of a policy for Viewers and Reviewers.
    for (const who of ["owner", "cm", "admin", "outsider"]) expect(await tasksFor(who)).toEqual([]);
  });

  it("records the User, the exact version and the time, and closes the item for that User only", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const before = Date.now();
    const response = await ack("r1", id, v1);
    expect(response.status).toBe(201);
    expect(await response.json()).toMatchObject({ label: "1.0" });
    const rows = await prisma.organizationPolicyAcknowledgement.findMany({ where: { versionId: v1 } });
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ userId: users.r1, versionId: v1 });
    expect(rows[0].acknowledgedAt.getTime()).toBeGreaterThanOrEqual(before - 1000);
    expect(await tasksFor("r1")).toEqual([]);
    expect(await tasksFor("r2")).toHaveLength(1);
  });

  it("asks everyone again, and keeps the earlier acknowledgements", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    expect((await ack("r1", id, v1)).status).toBe(201);
    expect((await ack("r2", id, v1)).status).toBe(201);
    const v2 = await version(id, 2, 0, "MAJOR");
    for (const who of ["r1", "r2", "r3"]) expect((await tasksFor(who))[0]).toMatchObject({ id: `${v2}:policy-acknowledgement` });
    expect(await prisma.organizationPolicyAcknowledgement.count({ where: { versionId: v1 } })).toBe(2);
    // The stale version can't be acknowledged any more.
    const before = await acknowledgementRows();
    const stale = await ack("r3", id, v1);
    expect(stale.status).toBe(409);
    expect(await acknowledgementRows()).toEqual(before);
    expect((await ack("r3", id, v2)).status).toBe(201);
  });
});

describe("a minor version (#612)", () => {
  it("carries acknowledgements over, keeps open items open on the current version, and refuses a second acknowledgement", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    expect((await ack("r1", id, v1)).status).toBe(201);
    const v11 = await version(id, 1, 1, "MINOR");
    expect(await tasksFor("r1")).toEqual([]);
    // r2 never acknowledged 1.0: the item stays open, now on 1.1.
    expect((await tasksFor("r2"))[0]).toMatchObject({ id: `${v11}:policy-acknowledgement` });

    // r1 is covered by their 1.0 acknowledgement: nothing to acknowledge, nothing written.
    const before = await acknowledgementRows();
    const covered = await ack("r1", id, v11);
    expect(covered.status).toBe(409);
    expect((await covered.json()).error).toMatch(/still covers/);
    expect(await acknowledgementRows()).toEqual(before);

    // r2 acknowledges the current minor version as that version; 1.0 is not current any more.
    expect((await ack("r2", id, v1)).status).toBe(409);
    expect((await ack("r2", id, v11)).status).toBe(201);
    expect(await prisma.organizationPolicyAcknowledgement.findFirst({ where: { userId: users.r2, versionId: v11 } })).not.toBeNull();
    expect(await tasksFor("r2")).toEqual([]);

    // A later major version asks all of them again; a minor one after it carries only acknowledgements of that major.
    const v2 = await version(id, 2, 0, "MAJOR");
    expect((await tasksFor("r1"))[0]).toMatchObject({ id: `${v2}:policy-acknowledgement` });
    expect((await ack("r1", id, v2)).status).toBe(201);
    await version(id, 2, 1, "MINOR");
    expect(await tasksFor("r1")).toEqual([]);
    expect(await tasksFor("r2")).toHaveLength(1);
  });

  it("counts the first approved version as major whatever it is marked", async () => {
    const id = await newPolicy();
    const first = await version(id, 1, 0, "MINOR");
    expect(await tasksFor("r1")).toHaveLength(1);
    expect((await ack("r1", id, first)).status).toBe(201);
    await version(id, 1, 1, "MINOR");
    expect(await tasksFor("r1")).toEqual([]);
    const versions = await prisma.organizationPolicyVersion.findMany({ where: { policyId: id } });
    // The chain stops at the first version rather than reaching past it.
    expect(acknowledgementChain(versions, new Date()).map((v) => `${v.versionMajor}.${v.versionMinor}`)).toEqual(["1.1", "1.0"]);
  });
});

describe("a version published later (#612)", () => {
  it("gives no item and can't be acknowledged before its day, while the version in force still can", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    expect((await ack("r1", id, v1)).status).toBe(201);
    const v2 = await version(id, 2, 0, "MAJOR", inDays(3));
    expect(await tasksFor("r1")).toEqual([]);
    expect((await tasksFor("r2"))[0]).toMatchObject({ id: `${v1}:policy-acknowledgement` });
    const before = await acknowledgementRows();
    expect((await ack("r2", id, v2)).status).toBe(409);
    expect(await acknowledgementRows()).toEqual(before);
    expect((await ack("r2", id, v1)).status).toBe(201);
    // On its day it becomes current: everyone has an item for it (checked as of that day).
    const later = inDays(3);
    const rows = await getPolicyAcknowledgementTasks({ id: users.r1, role: "VIEWER" }, later);
    expect(rows.find((row) => row.id === `${v2}:policy-acknowledgement`)).toBeDefined();
  });

  it("gives no item for a policy with no approved version", async () => {
    await newPolicy();
    expect(await tasksFor("r1")).toEqual([]);
  });
});

describe("refused acknowledgements (#612)", () => {
  it("refuses a duplicate with 409, a non-reader with 403, nobody signed in with 401, and an unknown policy or version with 404, each leaving the database unchanged", async () => {
    const id = await newPolicy();
    const other = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const otherVersion = await version(other, 1, 0, "MAJOR");
    expect((await ack("r1", id, v1)).status).toBe(201);
    const before = await acknowledgementRows();
    const duplicate = await ack("r1", id, v1);
    expect(duplicate.status).toBe(409);
    expect((await duplicate.json()).error).toMatch(/already/);
    expect((await ack("outsider", id, v1)).status).toBe(403);
    expect((await ack("owner", id, v1)).status).toBe(403);
    expect((await ack(null, id, v1)).status).toBe(401);
    expect((await ack("r2", id, "missing")).status).toBe(404);
    // A version of another policy is not a version of this one.
    expect((await ack("r2", id, otherVersion)).status).toBe(404);
    expect((await ack("r2", "missing", v1)).status).toBe(404);
    expect(await acknowledgementRows()).toEqual(before);
  });

  it("refuses a version that is not approved", async () => {
    const id = await newPolicy();
    await version(id, 1, 0, "MAJOR");
    const draft = await prisma.organizationPolicyVersion.create({ data: { policyId: id, state: "DRAFT", documentUrl: "https://docs.example.test/612/draft", authorId: users.admin } });
    const before = await acknowledgementRows();
    expect((await ack("r1", id, draft.id)).status).toBe(409);
    expect(await acknowledgementRows()).toEqual(before);
  });

  it("lets only one of two concurrent acknowledgements by the same User land", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const statuses = (await Promise.all([ack("r3", id, v1), ack("r3", id, v1)])).map((r) => r.status).sort();
    expect(statuses).toEqual([201, 409]);
    expect(await prisma.organizationPolicyAcknowledgement.count({ where: { userId: users.r3, versionId: v1 } })).toBe(1);
  });

  it("is backed by a unique index in the database", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    await prisma.organizationPolicyAcknowledgement.create({ data: { userId: users.r1, versionId: v1 } });
    await expect(prisma.organizationPolicyAcknowledgement.create({ data: { userId: users.r1, versionId: v1 } })).rejects.toMatchObject({ code: "P2002" });
  });
});

describe("readers joining and leaving (#612)", () => {
  it("gives a new User an item for the current version", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const created = await prisma.user.create({ data: { email: `test-612-new-${suffix}@example.com`, name: "Test 612 new", role: "VIEWER" } });
    extraUsers.push(created.id);
    const rows = (await getPolicyAcknowledgementTasks({ id: created.id, role: "VIEWER" })).filter((row) => row.id === `${v1}:policy-acknowledgement`);
    expect(rows).toHaveLength(1);
  });

  it("follows a role change in and out, and keeps the acknowledgements made", async () => {
    const id = await newPolicy(["REVIEWER"]);
    const v1 = await version(id, 1, 0, "MAJOR");
    const joiner = await prisma.user.create({ data: { email: `test-612-joiner-${suffix}@example.com`, name: "Test 612 joiner", role: "RISK_OWNER" } });
    extraUsers.push(joiner.id);
    const open = async () => (await getPolicyAcknowledgementTasks({ id: joiner.id, role: "REVIEWER" })).filter((row) => row.href.endsWith(`/${id}`)).length;
    expect(await open()).toBe(0);
    await prisma.user.update({ where: { id: joiner.id }, data: { role: "REVIEWER" } });
    expect(await open()).toBe(1);
    expect((await ackAs(joiner.id, id, v1)).status).toBe(201);
    expect(await open()).toBe(0);
    // Leaving the readers: no item, no right to acknowledge; the record stays. Coming back: still covered.
    await prisma.user.update({ where: { id: joiner.id }, data: { role: "RISK_OWNER" } });
    expect(await open()).toBe(0);
    expect(await prisma.organizationPolicyAcknowledgement.count({ where: { userId: joiner.id, versionId: v1 } })).toBe(1);
    await prisma.user.update({ where: { id: joiner.id }, data: { role: "REVIEWER" } });
    expect(await open()).toBe(0);
    // A role that was never acknowledged for a new major version: the item is back.
    await version(id, 2, 0, "MAJOR");
    expect(await open()).toBe(1);
  });

  it("drops the open item of a deactivated User, keeps their acknowledgements, and brings the item back on reactivation", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const leaver = await prisma.user.create({ data: { email: `test-612-leaver-${suffix}@example.com`, name: "Test 612 leaver", role: "VIEWER" } });
    const idle = await prisma.user.create({ data: { email: `test-612-idle-${suffix}@example.com`, name: "Test 612 idle", role: "VIEWER" } });
    extraUsers.push(leaver.id, idle.id);
    expect((await ackAs(leaver.id, id, v1)).status).toBe(201);
    const v2 = await version(id, 2, 0, "MAJOR");
    const tasks = (userId: string) => getPolicyAcknowledgementTasks({ id: userId, role: "VIEWER" }).then((rows) => rows.filter((row) => row.id === `${v2}:policy-acknowledgement`));
    expect(await tasks(idle.id)).toHaveLength(1);
    await prisma.user.updateMany({ where: { id: { in: [leaver.id, idle.id] } }, data: { deactivatedAt: new Date() } });
    expect(await tasks(idle.id)).toEqual([]);
    expect(await tasks(leaver.id)).toEqual([]);
    // A deactivated User can't acknowledge, and isn't listed among the readers.
    const before = await acknowledgementRows();
    expect([401, 403]).toContain((await ackAs(idle.id, id, v2)).status);
    expect(await acknowledgementRows()).toEqual(before);
    const listed = await loadPolicyAcknowledgements({ id: users.admin, role: "ADMIN" }, id);
    const names = [...listed!.owner!.acknowledged.map((r) => r.name), ...listed!.owner!.outstanding.map((r) => r.name)];
    expect(names).not.toContain("Test 612 idle");
    expect(names).not.toContain("Test 612 leaver");
    expect(await prisma.organizationPolicyAcknowledgement.count({ where: { userId: leaver.id, versionId: v1 } })).toBe(1);
    await prisma.user.updateMany({ where: { id: { in: [leaver.id, idle.id] } }, data: { deactivatedAt: null } });
    expect(await tasks(idle.id)).toHaveLength(1);
    expect(await tasks(leaver.id)).toHaveLength(1);
  });
});

/** Acknowledges as a User created inside a test (outside the `users` map). */
function ackAs(userId: string, policyId: string, versionId: string) {
  return ACKNOWLEDGE(requestAs(`/api/organization/policies/${policyId}/versions/${versionId}/acknowledge`, userId, "POST"), ctx(policyId, versionId));
}

describe("the owner view (#612)", () => {
  it("lists who acknowledged (with time and covering version) and who has not, for the owner, a Compliance Manager and an Admin", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    expect((await ack("r1", id, v1)).status).toBe(201);
    await version(id, 1, 1, "MINOR");
    for (const who of ["owner", "cm", "admin"]) {
      const response = await ownerView(who, id);
      expect(response.status).toBe(200);
      const { owner } = await response.json();
      expect(owner.label).toBe("1.1");
      expect(owner.acknowledged).toEqual(expect.arrayContaining([expect.objectContaining({ userId: users.r1, name: "Test 612 r1", versionLabel: "1.0", acknowledgedAt: expect.any(String) })]));
      const outstanding = owner.outstanding.map((r: { userId: string }) => r.userId);
      expect(outstanding).toEqual(expect.arrayContaining([users.r2, users.r3]));
      expect(outstanding).not.toContain(users.r1);
      // A User outside the readers is on neither list.
      const all = [...owner.acknowledged, ...owner.outstanding].map((r: { userId: string }) => r.userId);
      expect(all).not.toContain(users.outsider);
    }
  });

  it("is refused to everyone else, at the route and in what the page loads", async () => {
    const id = await newPolicy();
    await version(id, 1, 0, "MAJOR");
    for (const who of ["r1", "r3", "outsider"]) {
      const response = await ownerView(who, id);
      expect(response.status).toBe(403);
      expect(JSON.stringify(await response.json())).not.toMatch(/Test 612/);
    }
    expect((await ownerView(null, id)).status).toBe(401);
    // What the page loads for a reader carries their own item only: no names.
    const loaded = await loadPolicyAcknowledgements({ id: users.r1, role: "VIEWER" }, id);
    expect(loaded!.owner).toBeNull();
    expect(loaded!.mine).toMatchObject({ open: true, label: "1.0", covered: null });
    expect(JSON.stringify(loaded)).not.toMatch(/Test 612 r2/);
    // A manager asking about a policy that doesn't exist gets 404; anyone else 403.
    expect((await ownerView("admin", "missing")).status).toBe(404);
    expect((await ownerView("r1", "missing")).status).toBe(403);
  });

  it("has nothing to list while no version is current", async () => {
    const id = await newPolicy();
    await version(id, 1, 0, "MAJOR", inDays(2));
    const response = await ownerView("admin", id);
    expect(response.status).toBe(200);
    expect((await response.json()).owner).toBeNull();
  });
});

describe("what acknowledging touches (#612)", () => {
  it("writes no history row and no Change Event", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const history = () => prisma.organizationPolicyHistory.count({ where: { policyId: id } });
    const events = () => prisma.changeEvent.count({ where: { actorId: { in: Object.values(users) } } });
    const [h, e] = [await history(), await events()];
    expect((await ack("r2", id, v1)).status).toBe(201);
    expect(await history()).toBe(h);
    expect(await events()).toBe(e);
  });
});

describe("what the policy page reads (#612)", () => {
  it("targets the version it shows when an Admin approves a newer one between the two reads", async () => {
    const id = await newPolicy();
    const v1 = await version(id, 1, 0, "MAJOR");
    const now = new Date();
    const [view, acks] = await prisma.$transaction(async (tx) => {
      const shown = await readPolicyView(tx, { id: users.r1, role: ROLES.r1 }, id, now);
      // A newer major version lands, committed outside the page's snapshot.
      await version(id, 2, 0, "MAJOR");
      return [shown, await readPolicyAcknowledgements(tx, { id: users.r1, role: ROLES.r1 }, id, now)] as const;
    }, READ_SNAPSHOT);
    expect(view?.current?.id).toBe(v1);
    expect(acks?.mine?.versionId).toBe(v1);
  });
});
