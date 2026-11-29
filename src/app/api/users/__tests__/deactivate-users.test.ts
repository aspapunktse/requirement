import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { deactivateUser, LAST_ACTIVE_ADMIN_REFUSAL } from "@/lib/user-deactivation";
import { LAST_ADMIN_REFUSAL, updateUser } from "@/lib/user-admin";
import { changeSystemOwners } from "@/lib/system-owner";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { getNeedsNewOwnerTasks } from "@/lib/needs-new-owner-tasks";
import { DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { POST as createUserRoute, GET as listUsers } from "../route";
import { POST as deactivate } from "../[id]/deactivate/route";
import { POST as reactivate } from "../[id]/reactivate/route";
import { GET as held } from "../[id]/held/route";
import { POST as addScope } from "../[id]/business-unit-scopes/route";
import { DELETE as removeScope } from "../[id]/business-unit-scopes/[businessUnitId]/route";
import { POST as addMember } from "@/app/api/review-groups/[id]/members/route";
import { POST as switchUser } from "@/app/api/session/acting-user/route";

/**
 * Deactivating Users (#365), against real Postgres. Every User, System and Review Group is a `Test 365` fixture with a unique name; no seeded User
 * is touched. The last-Admin rule is checked through `deactivateUser` with a controlled admin count, because other test files create Admins.
 */
const suffix = `${process.pid}-${Date.now()}`;
const email = (label: string) => `test-365-${label}-${suffix}@example.com`;

describe("Deactivating Users", () => {
  let adminId: string;
  let admin2Id: string;
  let managerId: string;
  let viewerId: string;
  let leaverId: string;
  let bystanderId: string;
  let bruId: string;
  let systemId: string;
  let groupId: string;
  let group2Id: string;
  const actorIds = () => [adminId, admin2Id, managerId, viewerId];

  const asRequest = (userId: string | null, url: string, method: string, body?: unknown) => {
    const headers = new Headers();
    if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
    return new NextRequest(url, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
  };
  const idCtx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
  const deactivateAs = (actor: string | null, id: string) => deactivate(asRequest(actor, `http://localhost/api/users/${id}/deactivate`, "POST"), idCtx(id));
  const reactivateAs = (actor: string | null, id: string) => reactivate(asRequest(actor, `http://localhost/api/users/${id}/reactivate`, "POST"), idCtx(id));
  const userRow = (id: string) => prisma.user.findUniqueOrThrow({ where: { id } });
  const events = (actions: string[]) =>
    prisma.changeEvent.findMany({ where: { actorId: { in: actorIds() }, action: { in: actions as never[] } }, orderBy: { createdAt: "asc" } });
  const makeUser = async (label: string, role: "ADMIN" | "VIEWER" | "COMPLIANCE_MANAGER" | "SYSTEM_OWNER" | "BUSINESS_RISK_OWNER") =>
    (await prisma.user.create({ data: { email: email(label), name: `Test 365 ${label}`, role } })).id;

  beforeAll(async () => {
    adminId = await makeUser("admin", "ADMIN");
    admin2Id = await makeUser("admin2", "ADMIN");
    managerId = await makeUser("manager", "COMPLIANCE_MANAGER");
    viewerId = await makeUser("viewer", "VIEWER");
    leaverId = await makeUser("leaver", "SYSTEM_OWNER");
    bystanderId = await makeUser("bystander", "SYSTEM_OWNER");
    bruId = await makeUser("bru", "BUSINESS_RISK_OWNER");
    systemId = (await prisma.system.create({ data: { name: `Test 365 System ${suffix}`, ownerId: leaverId } })).id;
    groupId = (await prisma.reviewGroup.create({ data: { name: `Test 365 Group A ${suffix}`, members: { connect: [{ id: leaverId }, { id: bystanderId }] } } })).id;
    group2Id = (await prisma.reviewGroup.create({ data: { name: `Test 365 Group B ${suffix}`, members: { connect: [{ id: leaverId }] } } })).id;
  });

  afterAll(async () => {
    await prisma.changeEvent.deleteMany({ where: { actorId: { in: actorIds() } } });
    await prisma.system.deleteMany({ where: { name: { contains: suffix } } });
    await prisma.reviewGroup.deleteMany({ where: { name: { contains: suffix } } });
    await prisma.user.deleteMany({ where: { email: { contains: suffix } } });
  });

  it("refuses a non-Admin with nothing changed (401 without a User, 403 for others)", async () => {
    expect((await deactivateAs(null, leaverId)).status).toBe(401);
    expect((await deactivateAs(viewerId, leaverId)).status).toBe(403);
    expect((await deactivateAs(managerId, leaverId)).status).toBe(403);
    expect((await userRow(leaverId)).deactivatedAt).toBeNull();
    expect(await prisma.reviewGroup.count({ where: { id: groupId, members: { some: { id: leaverId } } } })).toBe(1);
    expect(await events(["USER_DEACTIVATED", "REVIEW_GROUP_MEMBER_REMOVED"])).toEqual([]);
  });

  it("lists what the User holds, for an Admin only", async () => {
    expect((await held(asRequest(viewerId, "http://localhost/x", "GET"), idCtx(leaverId))).status).toBe(403);
    const response = await held(asRequest(adminId, "http://localhost/x", "GET"), idCtx(leaverId));
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.held).toEqual([expect.objectContaining({ key: "systems", items: [expect.objectContaining({ id: systemId, label: `Test 365 System ${suffix}` })] })]);
    expect(body.reviewGroups.map((group: { id: string }) => group.id).sort()).toEqual([groupId, group2Id].sort());
    expect((await held(asRequest(adminId, "http://localhost/x", "GET"), idCtx("nope"))).status).toBe(404);
  });

  it("deactivates, though the User holds a System, removes Review Group seats and writes Change Events", async () => {
    const response = await deactivateAs(adminId, leaverId);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.changed).toBe(true);
    expect(body.user.deactivatedAt).not.toBeNull();
    expect(body.removedReviewGroups.sort()).toEqual([`Test 365 Group A ${suffix}`, `Test 365 Group B ${suffix}`]);

    const row = await userRow(leaverId);
    expect(row.deactivatedAt).not.toBeNull();
    expect(row.deactivatedById).toBe(adminId);
    expect(row.role).toBe("SYSTEM_OWNER");
    // The System stays theirs; the bystander keeps their seat.
    expect((await prisma.system.findUniqueOrThrow({ where: { id: systemId } })).ownerId).toBe(leaverId);
    expect(await prisma.reviewGroup.count({ where: { members: { some: { id: leaverId } } } })).toBe(0);
    expect(await prisma.reviewGroup.count({ where: { id: groupId, members: { some: { id: bystanderId } } } })).toBe(1);

    const deactivated = await events(["USER_DEACTIVATED"]);
    expect(deactivated).toHaveLength(1);
    expect(deactivated[0]).toMatchObject({ systemId: null, actorId: adminId });
    expect(deactivated[0].detail).toContain("Test 365 leaver");
    expect(deactivated[0].detail).toContain("1 owned system");
    expect(await events(["REVIEW_GROUP_MEMBER_REMOVED"])).toHaveLength(2);

    // Doing it again changes nothing and writes nothing more.
    const again = await (await deactivateAs(adminId, leaverId)).json();
    expect(again.changed).toBe(false);
    expect(await events(["USER_DEACTIVATED"])).toHaveLength(1);
  });

  it("refuses every request from a deactivated User with 401, even an Admin's, and changes nothing", async () => {
    const before = await prisma.user.count({ where: { email: { contains: suffix } } });
    await prisma.user.update({ where: { id: admin2Id }, data: { deactivatedAt: new Date() } });
    try {
      const response = await createUserRoute(asRequest(admin2Id, "http://localhost/api/users", "POST", { name: "Test 365 Nope", email: email("nope"), role: "VIEWER" }));
      expect(response.status).toBe(401);
      expect((await deactivateAs(admin2Id, viewerId)).status).toBe(401);
      expect((await userRow(viewerId)).deactivatedAt).toBeNull();
      expect(await prisma.user.count({ where: { email: { contains: suffix } } })).toBe(before);
    } finally {
      await prisma.user.update({ where: { id: admin2Id }, data: { deactivatedAt: null } });
    }
  });

  it("refuses to switch to a deactivated User, and hides them from the lists", async () => {
    const response = await switchUser(asRequest(null, "http://localhost/api/session/acting-user", "POST", { userId: leaverId }));
    expect(response.status).toBe(403);
    expect((await response.json()).error).toBe(DEACTIVATED_ASSIGNEE_ERROR);
    expect(response.headers.get("set-cookie")).toBeNull();

    const switcher = await (await listUsers(asRequest(null, "http://localhost/api/users", "GET"))).json();
    const ids = switcher.users.map((user: { id: string }) => user.id);
    expect(ids).not.toContain(leaverId);
    expect(ids).toContain(bystanderId);
    const forAdmin = await (await listUsers(asRequest(adminId, "http://localhost/api/users", "GET"))).json();
    expect(forAdmin.users.map((user: { id: string }) => user.id)).not.toContain(leaverId);
  });

  it("refuses to assign a deactivated User, with nothing changed", async () => {
    // A Review Group member.
    const member = await addMember(asRequest(adminId, "http://localhost/x", "POST", { userId: leaverId }), idCtx(groupId));
    expect(member.status).toBe(400);
    expect(await prisma.reviewGroup.count({ where: { id: groupId, members: { some: { id: leaverId } } } })).toBe(0);
    // A new System owner.
    const other = (await prisma.system.create({ data: { name: `Test 365 Other ${suffix}`, ownerId: bystanderId } })).id;
    const handOver = await changeSystemOwners({ id: adminId, role: "ADMIN" }, [other], leaverId);
    expect(handOver).toMatchObject({ ok: false, status: 400, error: DEACTIVATED_ASSIGNEE_ERROR });
    expect((await prisma.system.findUniqueOrThrow({ where: { id: other } })).ownerId).toBe(bystanderId);
    // A Business Risk Owner scope.
    await prisma.user.update({ where: { id: bruId }, data: { deactivatedAt: new Date() } });
    const unit = await prisma.businessUnit.create({ data: { name: `Test 365 Unit ${suffix}` } });
    try {
      const scope = await addScope(asRequest(adminId, "http://localhost/x", "POST", { businessUnitId: unit.id }), idCtx(bruId));
      expect(scope.status).toBe(400);
      expect(await prisma.businessUnit.count({ where: { id: unit.id, riskOwners: { some: {} } } })).toBe(0);
    } finally {
      await prisma.businessUnit.delete({ where: { id: unit.id } });
      await prisma.user.update({ where: { id: bruId }, data: { deactivatedAt: null } });
    }
  });

  it("gives Admins and Compliance Managers a 'needs a new owner' row for a deactivated User who still holds something, nobody else", async () => {
    for (const role of ["ADMIN", "COMPLIANCE_MANAGER"] as const) {
      const rows = (await getNeedsNewOwnerTasks({ role })).filter((row) => row.id.startsWith(leaverId));
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ kind: "User", status: "Needs a new owner", title: "Test 365 leaver (deactivated)" });
      expect(rows[0].subtitle).toBe("Still holds 1 owned system");
    }
    expect(await getNeedsNewOwnerTasks({ role: "VIEWER" })).toEqual([]);
    expect(await getNeedsNewOwnerTasks({ role: "SYSTEM_OWNER" })).toEqual([]);

    // Handing the System over clears the row.
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: bystanderId } });
    expect((await getNeedsNewOwnerTasks({ role: "ADMIN" })).filter((row) => row.id.startsWith(leaverId))).toEqual([]);
  });

  it("reactivates with the old role, and nothing handed over comes back; non-Admins are refused", async () => {
    expect((await reactivateAs(viewerId, leaverId)).status).toBe(403);
    expect((await userRow(leaverId)).deactivatedAt).not.toBeNull();

    const response = await reactivateAs(adminId, leaverId);
    expect(response.status).toBe(200);
    expect((await response.json()).changed).toBe(true);
    const row = await userRow(leaverId);
    expect(row).toMatchObject({ deactivatedAt: null, deactivatedById: null, role: "SYSTEM_OWNER" });
    expect((await prisma.system.findUniqueOrThrow({ where: { id: systemId } })).ownerId).toBe(bystanderId);
    expect(await prisma.reviewGroup.count({ where: { members: { some: { id: leaverId } } } })).toBe(0);
    const written = await events(["USER_REACTIVATED"]);
    expect(written).toHaveLength(1);
    expect(written[0].detail).toContain("System Owner");
    expect((await reactivateAs(adminId, "nope")).status).toBe(404);
  });

  it("refuses to deactivate the last active Admin (409) with nothing changed, and a deactivated Admin doesn't count", async () => {
    const attempt = prisma.$transaction((tx) => deactivateUser(tx, adminId, adminId, { countOtherActiveAdmins: async () => 0 }));
    expect(await attempt).toEqual({ ok: false, status: 409, error: LAST_ACTIVE_ADMIN_REFUSAL });
    expect((await userRow(adminId)).deactivatedAt).toBeNull();
    expect(await events(["USER_DEACTIVATED"])).toHaveLength(1); // only the earlier one

    // Through the route, with another active Admin around (admin2), one Admin can go...
    expect((await deactivateAs(adminId, admin2Id)).status).toBe(200);
    // ...and a deactivated Admin doesn't count for "the last Admin can't be demoted".
    const demote = await updateUser(adminId, adminId, { role: "VIEWER" }, async (tx, id) => tx.user.count({ where: { role: "ADMIN", deactivatedAt: null, id: { not: id }, email: { contains: suffix } } }));
    expect(demote).toMatchObject({ ok: false, status: 409, error: LAST_ADMIN_REFUSAL });
    expect((await userRow(adminId)).role).toBe("ADMIN");
    await reactivateAs(adminId, admin2Id);
  });

  it("counts owned Frameworks as holdings, in the held list and the Home row, and a handed-over Framework clears it (#365)", async () => {
    const holder = await makeUser("fw-holder", "COMPLIANCE_MANAGER");
    const framework = await prisma.framework.create({ data: { name: `Test 365 Framework ${suffix}`, version: "1", ownerId: holder } });
    try {
      await prisma.user.update({ where: { id: holder }, data: { deactivatedAt: new Date() } });
      const body = await (await held(asRequest(adminId, "http://localhost/x", "GET"), idCtx(holder))).json();
      expect(body.held).toEqual([
        expect.objectContaining({ key: "owned-frameworks", label: "Owned Frameworks", items: [expect.objectContaining({ id: framework.id, href: `/frameworks/${framework.id}/coverage` })] }),
      ]);
      const rows = (await getNeedsNewOwnerTasks({ role: "ADMIN" })).filter((row) => row.id.startsWith(holder));
      expect(rows).toHaveLength(1);
      expect(rows[0].subtitle).toBe("Still holds 1 owned Framework");

      await prisma.framework.update({ where: { id: framework.id }, data: { ownerId: null } });
      expect((await getNeedsNewOwnerTasks({ role: "ADMIN" })).filter((row) => row.id.startsWith(holder))).toEqual([]);
    } finally {
      await prisma.framework.delete({ where: { id: framework.id } });
    }
  });

  it("lists deactivated Business Risk Owners only when an Admin or Compliance Manager asks for them, so their scopes can be removed (#365)", async () => {
    await prisma.user.update({ where: { id: bruId }, data: { deactivatedAt: new Date() } });
    const unit = await prisma.businessUnit.create({ data: { name: `Test 365 Scope Unit ${suffix}`, riskOwners: { connect: { id: bruId } } } });
    try {
      const url = "http://localhost/api/users?role=BUSINESS_RISK_OWNER";
      const idsOf = async (actor: string | null, query: string) => ((await (await listUsers(asRequest(actor, url + query, "GET"))).json()).users ?? []).map((user: { id: string }) => user.id);
      expect(await idsOf(adminId, "")).not.toContain(bruId);
      expect(await idsOf(adminId, "&includeDeactivated=1")).toContain(bruId);
      expect(await idsOf(managerId, "&includeDeactivated=1")).toContain(bruId);
      const listed = (await (await listUsers(asRequest(adminId, url + "&includeDeactivated=1", "GET"))).json()).users.find((user: { id: string }) => user.id === bruId);
      expect(listed.deactivatedAt).not.toBeNull();
      // Nobody else gets them, whatever they ask for.
      expect(await idsOf(viewerId, "&includeDeactivated=1")).not.toContain(bruId);
      expect(await idsOf(null, "&includeDeactivated=1")).not.toContain(bruId);

      // Removing the scope works for a deactivated User.
      const removed = await removeScope(asRequest(adminId, "http://localhost/x", "DELETE"), { params: Promise.resolve({ id: bruId, businessUnitId: unit.id }) } as never);
      expect(removed.status).toBe(200);
      expect(await prisma.businessUnit.count({ where: { id: unit.id, riskOwners: { some: {} } } })).toBe(0);
    } finally {
      await prisma.businessUnit.delete({ where: { id: unit.id } });
      await prisma.user.update({ where: { id: bruId }, data: { deactivatedAt: null } });
    }
  });

  it("doesn't count a System closed at OG3 as a holding: it can't be handed over (#365)", async () => {
    const onlyClosed = await makeUser("closed-only", "SYSTEM_OWNER");
    const both = await makeUser("closed-and-open", "SYSTEM_OWNER");
    const closed = { evaluationClosedAt: new Date(), status: "REJECTED" as const };
    const a = await prisma.system.create({ data: { name: `Test 365 Closed A ${suffix}`, ownerId: onlyClosed, businessSystemOwnerId: onlyClosed, ...closed } });
    const b = await prisma.system.create({ data: { name: `Test 365 Closed B ${suffix}`, ownerId: both, ...closed } });
    const open = await prisma.system.create({ data: { name: `Test 365 Open ${suffix}`, ownerId: both } });
    try {
      await prisma.user.updateMany({ where: { id: { in: [onlyClosed, both] } }, data: { deactivatedAt: new Date() } });
      const heldOf = async (id: string) => (await (await held(asRequest(adminId, "http://localhost/x", "GET"), idCtx(id))).json()).held;
      expect(await heldOf(onlyClosed)).toEqual([]);
      const rows = (await getNeedsNewOwnerTasks({ role: "ADMIN" })).filter((row) => row.id.startsWith(onlyClosed) || row.id.startsWith(both));
      expect(rows.map((row) => row.id)).toEqual([`${both}:needs-new-owner`]);
      expect(rows[0].subtitle).toBe("Still holds 1 owned system");
      const groups = await heldOf(both);
      expect(groups).toHaveLength(1);
      expect(groups[0].items.map((item: { id: string }) => item.id)).toEqual([open.id]);
      // The historical assignments are untouched.
      expect((await prisma.system.findUniqueOrThrow({ where: { id: a.id } })).ownerId).toBe(onlyClosed);
      expect((await prisma.system.findUniqueOrThrow({ where: { id: b.id } })).ownerId).toBe(both);
    } finally {
      await prisma.system.deleteMany({ where: { id: { in: [a.id, b.id, open.id] } } });
    }
  });

  it("doesn't count an Open Risk on a closed System, but keeps an Organization Risk and one on an open System (#365)", async () => {
    const onlyClosed = await makeUser("risk-closed", "SYSTEM_OWNER");
    const mixed = await makeUser("risk-mixed", "SYSTEM_OWNER");
    const closedSystem = await prisma.system.create({ data: { name: `Test 365 Risk Closed ${suffix}`, ownerId: bystanderId, evaluationClosedAt: new Date(), status: "REJECTED" } });
    const openSystem = await prisma.system.create({ data: { name: `Test 365 Risk Open ${suffix}`, ownerId: bystanderId } });
    const risk = (title: string, ownerId: string, systemId: string | null) =>
      prisma.risk.create({ data: { title: `Test 365 ${title} ${suffix}`, description: "d", severity: "LOW", likelihood: "LOW", ownerId, systemId } });
    const closedRisk = await risk("closed", onlyClosed, closedSystem.id);
    const closedRisk2 = await risk("closed2", mixed, closedSystem.id);
    const openRisk = await risk("open", mixed, openSystem.id);
    // An Organization Risk comes from an Organization-level Nonconformity (the database refuses a Risk with neither System nor Check-up).
    const scenario = await createCheckUpScenario("365r", { systemControls: 0, organizationControls: 1 });
    const orgCheckUp = scenario.find(scenario.organizationControls[0].code, true);
    await scenario.answer(orgCheckUp.id, scenario.controlOwner);
    await evaluateCheckUp(orgCheckUp.id, { id: scenario.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" }, { outcome: "NONCONFORMITY", comment: "Test 365 gap" });
    const orgRisk = await prisma.risk.update({ where: { checkUpId: orgCheckUp.id }, data: { ownerId: mixed } });
    try {
      await prisma.user.updateMany({ where: { id: { in: [onlyClosed, mixed] } }, data: { deactivatedAt: new Date() } });
      const heldOf = async (id: string) => (await (await held(asRequest(adminId, "http://localhost/x", "GET"), idCtx(id))).json()).held;
      expect(await heldOf(onlyClosed)).toEqual([]);
      const groups = await heldOf(mixed);
      expect(groups).toHaveLength(1);
      expect(groups[0].items.map((item: { id: string }) => item.id).sort()).toEqual([openRisk.id, orgRisk.id].sort());
      const rows = (await getNeedsNewOwnerTasks({ role: "ADMIN" })).filter((row) => row.id.startsWith(onlyClosed) || row.id.startsWith(mixed));
      expect(rows.map((row) => row.id)).toEqual([`${mixed}:needs-new-owner`]);
      expect(rows[0].subtitle).toBe("Still holds 2 open Risks");
      expect((await prisma.risk.findUniqueOrThrow({ where: { id: closedRisk.id } })).ownerId).toBe(onlyClosed);
      expect((await prisma.risk.findUniqueOrThrow({ where: { id: closedRisk2.id } })).ownerId).toBe(mixed);
    } finally {
      await prisma.risk.deleteMany({ where: { id: { in: [closedRisk.id, closedRisk2.id, openRisk.id] } } });
      await prisma.system.deleteMany({ where: { id: { in: [closedSystem.id, openSystem.id] } } });
      await scenario.cleanup();
    }
  });
});
