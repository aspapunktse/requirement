import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { getAssignedScope } from "@/lib/business-risk-owner";
import { systemsOfBusinessArea } from "@/lib/business-area";
import { loadUserHeld } from "@/lib/user-deactivation";
import { GET as listAreas, POST as createArea } from "../route";
import { PATCH as patchArea, DELETE as deleteArea } from "../[id]/route";
import { POST as placeUnit } from "../[id]/business-units/route";
import { DELETE as takeOutUnit } from "../[id]/business-units/[businessUnitId]/route";
import { POST as assignArea } from "../../users/[id]/business-area-scopes/route";
import { DELETE as unassignArea } from "../../users/[id]/business-area-scopes/[businessAreaId]/route";
import { GET as portfolio } from "../../business-risk-owner/portfolio/route";

const suffix = Date.now();
const email = (n: string) => `test-business-areas-${n}-${suffix}@example.com`;
const ROLES = ["VIEWER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR", "BUSINESS_RISK_OWNER"] as const;

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, {
    method: init?.method,
    headers,
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
}
const ctx = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

describe("Business Areas (#665)", () => {
  let adminId: string;
  let ownerId: string;
  let broId: string;
  const roleUserIds: Record<string, string> = {};
  let areaA: string;
  let areaB: string;
  let buOne: string;
  let buTwo: string;
  let buThree: string;
  let buOutside: string;
  let sysBoth: string; // declares buOne and buTwo
  let sysThree: string;
  let sysOutside: string;
  const eventDetails = () => prisma.changeEvent.findMany({ where: { action: "BUSINESS_AREA_CHANGED", actorId: adminId }, orderBy: { createdAt: "asc" } });

  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: email("admin"), name: "Test BA Admin", role: "ADMIN" } })).id;
    ownerId = (await prisma.user.create({ data: { email: email("owner"), name: "Test BA Owner", role: "SYSTEM_OWNER" } })).id;
    broId = (await prisma.user.create({ data: { email: email("bro"), name: "Test BA BRO", role: "BUSINESS_RISK_OWNER" } })).id;
    for (const role of ROLES) {
      roleUserIds[role] = (await prisma.user.create({ data: { email: email(role.toLowerCase()), name: `Test BA ${role}`, role } })).id;
    }
    areaA = (await prisma.businessArea.create({ data: { name: `Test BA Area A ${suffix}` } })).id;
    areaB = (await prisma.businessArea.create({ data: { name: `Test BA Area B ${suffix}` } })).id;
    const unit = async (n: string, businessAreaId?: string) =>
      (await prisma.businessUnit.create({ data: { name: `Test BA Unit ${n} ${suffix}`, businessAreaId } })).id;
    buOne = await unit("One", areaA);
    buTwo = await unit("Two", areaA);
    buThree = await unit("Three");
    buOutside = await unit("Outside");
    const system = async (n: string, units: string[]) =>
      (
        await prisma.system.create({
          data: { name: `Test BA System ${n} ${suffix}`, vendor: "v", ownerId, status: "ONBOARDED", businessUnits: { connect: units.map((id) => ({ id })) } },
        })
      ).id;
    sysBoth = await system("Both", [buOne, buTwo]);
    sysThree = await system("Three", [buThree]);
    sysOutside = await system("Outside", [buOutside]);
  });

  afterAll(async () => {
    await prisma.changeEvent.deleteMany({ where: { actorId: adminId } });
    await prisma.system.deleteMany({ where: { id: { in: [sysBoth, sysThree, sysOutside] } } });
    await prisma.businessUnit.deleteMany({ where: { name: { startsWith: "Test BA " } } });
    await prisma.businessArea.deleteMany({ where: { name: { startsWith: "Test BA " } } });
    await prisma.user.deleteMany({ where: { email: { contains: `test-business-areas-` } } });
  });

  async function snapshot() {
    const areas = await prisma.businessArea.findMany({ where: { name: { startsWith: "Test BA " } }, orderBy: { name: "asc" } });
    const units = await prisma.businessUnit.findMany({ where: { name: { startsWith: "Test BA " } }, orderBy: { name: "asc" } });
    const scopes = await prisma.user.findUnique({ where: { id: broId }, select: { businessAreaScopes: { select: { id: true } } } });
    const events = await prisma.changeEvent.count({ where: { action: "BUSINESS_AREA_CHANGED" } });
    return JSON.stringify({ areas, units, scopes, events });
  }

  describe("only an Admin changes areas, membership and assignment", () => {
    it("refuses an unauthenticated caller with 401 and changes nothing", async () => {
      const before = await snapshot();
      expect((await createArea(requestAs(null, "/api/business-areas", { method: "POST", body: { name: `Test BA X ${suffix}` } }))).status).toBe(401);
      expect((await listAreas(requestAs(null, "/api/business-areas"))).status).toBe(401);
      expect(await snapshot()).toBe(before);
    });

    it.each(ROLES)("refuses %s with 403 on every write and changes nothing", async (role) => {
      const id = roleUserIds[role];
      const before = await snapshot();
      const responses = await Promise.all([
        createArea(requestAs(id, "/api/business-areas", { method: "POST", body: { name: `Test BA X ${suffix}` } })),
        patchArea(requestAs(id, `/api/business-areas/${areaA}`, { method: "PATCH", body: { name: `Test BA Renamed ${suffix}` } }), ctx({ id: areaA })),
        placeUnit(requestAs(id, `/api/business-areas/${areaA}/business-units`, { method: "POST", body: { businessUnitId: buThree } }), ctx({ id: areaA })),
        takeOutUnit(requestAs(id, `/api/business-areas/${areaA}/business-units/${buOne}`, { method: "DELETE" }), ctx({ id: areaA, businessUnitId: buOne })),
        assignArea(requestAs(id, `/api/users/${broId}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaA } }), ctx({ id: broId })),
        unassignArea(requestAs(id, `/api/users/${broId}/business-area-scopes/${areaA}`, { method: "DELETE" }), ctx({ id: broId, businessAreaId: areaA })),
        deleteArea(requestAs(id, `/api/business-areas/${areaA}`, { method: "DELETE" }), ctx({ id: areaA })),
      ]);
      expect(responses.map((r) => r.status)).toEqual([403, 403, 403, 403, 403, 403, 403]);
      expect(await snapshot()).toBe(before);
    });

    it("lets any signed-in role read the list", async () => {
      const response = await listAreas(requestAs(roleUserIds.VIEWER, "/api/business-areas"));
      expect(response.status).toBe(200);
      const body = await response.json();
      const a = body.businessAreas.find((x: { id: string }) => x.id === areaA);
      expect(a.businessUnits.map((u: { id: string }) => u.id).sort()).toEqual([buOne, buTwo].sort());
    });
  });

  describe("Admin changes", () => {
    it("creates, renames and refuses a duplicate name, each change a Change Event", async () => {
      const name = `Test BA Created ${suffix}`;
      const created = await createArea(requestAs(adminId, "/api/business-areas", { method: "POST", body: { name } }));
      expect(created.status).toBe(201);
      const { businessArea } = await created.json();
      expect((await createArea(requestAs(adminId, "/api/business-areas", { method: "POST", body: { name } }))).status).toBe(409);
      expect((await createArea(requestAs(adminId, "/api/business-areas", { method: "POST", body: { name: "  " } }))).status).toBe(400);

      const renamed = await patchArea(
        requestAs(adminId, `/api/business-areas/${businessArea.id}`, { method: "PATCH", body: { name: `Test BA Renamed ${suffix}` } }),
        ctx({ id: businessArea.id }),
      );
      expect(renamed.status).toBe(200);
      expect((await patchArea(requestAs(adminId, `/api/business-areas/missing`, { method: "PATCH", body: { name: "Test BA Nope" } }), ctx({ id: "missing" }))).status).toBe(404);

      const details = (await eventDetails()).map((e) => e.detail);
      expect(details).toContain(`Business Area "${name}" created`);
      expect(details).toContain(`Business Area "${name}" renamed to "Test BA Renamed ${suffix}"`);
      expect((await eventDetails()).every((e) => e.systemId === null)).toBe(true);

      expect((await deleteArea(requestAs(adminId, `/api/business-areas/${businessArea.id}`, { method: "DELETE" }), ctx({ id: businessArea.id }))).status).toBe(204);
    });

    it("moving a Business Unit to another area replaces its area: it is never in two", async () => {
      const response = await placeUnit(requestAs(adminId, `/api/business-areas/${areaB}/business-units`, { method: "POST", body: { businessUnitId: buOne } }), ctx({ id: areaB }));
      expect(response.status).toBe(201);
      expect((await prisma.businessUnit.findUniqueOrThrow({ where: { id: buOne } })).businessAreaId).toBe(areaB);
      expect(await prisma.businessUnit.count({ where: { businessAreaId: areaA, id: buOne } })).toBe(0);
      expect((await eventDetails()).map((e) => e.detail)).toContain(`Business Unit "Test BA Unit One ${suffix}" moved from Business Area "Test BA Area A ${suffix}" to "Test BA Area B ${suffix}"`);
      // Put it back for the later cases.
      await placeUnit(requestAs(adminId, `/api/business-areas/${areaA}/business-units`, { method: "POST", body: { businessUnitId: buOne } }), ctx({ id: areaA }));
      expect((await prisma.businessUnit.findUniqueOrThrow({ where: { id: buOne } })).businessAreaId).toBe(areaA);
    });

    it("refuses an unknown Business Unit or area and changes nothing", async () => {
      const before = await snapshot();
      expect((await placeUnit(requestAs(adminId, `/api/business-areas/${areaA}/business-units`, { method: "POST", body: { businessUnitId: "nope" } }), ctx({ id: areaA }))).status).toBe(400);
      expect((await placeUnit(requestAs(adminId, `/api/business-areas/nope/business-units`, { method: "POST", body: { businessUnitId: buThree } }), ctx({ id: "nope" }))).status).toBe(404);
      expect((await placeUnit(requestAs(adminId, `/api/business-areas/${areaA}/business-units`, { method: "POST", body: {} }), ctx({ id: areaA }))).status).toBe(400);
      expect(await snapshot()).toBe(before);
    });

    it("taking a unit out of an area it isn't in is a 404: it stays in its own area and no event is written", async () => {
      const before = await snapshot();
      const response = await takeOutUnit(requestAs(adminId, `/api/business-areas/${areaB}/business-units/${buOne}`, { method: "DELETE" }), ctx({ id: areaB, businessUnitId: buOne }));
      expect(response.status).toBe(404);
      expect((await prisma.businessUnit.findUniqueOrThrow({ where: { id: buOne } })).businessAreaId).toBe(areaA);
      expect(await snapshot()).toBe(before);
    });

    it("assigning an area to a non-Business Risk Owner is refused", async () => {
      const before = await snapshot();
      const response = await assignArea(requestAs(adminId, `/api/users/${roleUserIds.VIEWER}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaA } }), ctx({ id: roleUserIds.VIEWER }));
      expect(response.status).toBe(400);
      expect(await snapshot()).toBe(before);
    });
  });

  describe("helper and portfolio", () => {
    it("systemsOfBusinessArea counts a System declaring two of the area's units once", async () => {
      const systems = await systemsOfBusinessArea(areaA);
      expect(systems.map((s) => s.id)).toEqual([sysBoth]);
      expect(await prisma.$transaction((tx) => systemsOfBusinessArea(areaA, tx), { isolationLevel: "RepeatableRead" })).toEqual(systems);
    });

    it("a Business Risk Owner assigned only an area sees the Systems of every unit in it, later ones too, and nothing else", async () => {
      const assigned = await assignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaA } }), ctx({ id: broId }));
      expect(assigned.status).toBe(201);
      // Assigning again is a no-op.
      await assignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaA } }), ctx({ id: broId }));
      expect(await prisma.businessUnit.count({ where: { riskOwners: { some: { id: broId } } } })).toBe(0);

      const ids = async () => {
        const body = await (await portfolio(requestAs(broId, "/api/business-risk-owner/portfolio"))).json();
        return (body.portfolio as { id: string }[]).map((s) => s.id).filter((id) => [sysBoth, sysThree, sysOutside].includes(id)).sort();
      };
      expect(await ids()).toEqual([sysBoth]);
      expect((await getAssignedScope(broId)).businessUnitIds.sort()).toEqual([buOne, buTwo].sort());
      expect((await getAssignedScope(broId)).businessAreaIds).toEqual([areaA]);

      // A unit added to the area after the assignment.
      await placeUnit(requestAs(adminId, `/api/business-areas/${areaA}/business-units`, { method: "POST", body: { businessUnitId: buThree } }), ctx({ id: areaA }));
      expect(await ids()).toEqual([sysBoth, sysThree].sort());
      expect(await prisma.businessUnit.count({ where: { riskOwners: { some: { id: broId } } } })).toBe(0);

      // The same Business Unit filter works for a unit reached through the area, and not for one outside it.
      expect((await portfolio(requestAs(broId, `/api/business-risk-owner/portfolio?businessUnitId=${buThree}`))).status).toBe(200);
      expect((await portfolio(requestAs(broId, `/api/business-risk-owner/portfolio?businessUnitId=${buOutside}`))).status).toBe(403);

      // A unit leaving the area leaves the portfolio.
      await takeOutUnit(requestAs(adminId, `/api/business-areas/${areaA}/business-units/${buThree}`, { method: "DELETE" }), ctx({ id: areaA, businessUnitId: buThree }));
      expect(await ids()).toEqual([sysBoth]);
    });

    it("removing an area leaves its units in no area and keeps the direct Business Unit assignments", async () => {
      await prisma.user.update({ where: { id: broId }, data: { businessUnitScopes: { connect: { id: buOutside } } } });
      const response = await deleteArea(requestAs(adminId, `/api/business-areas/${areaA}`, { method: "DELETE" }), ctx({ id: areaA }));
      expect(response.status).toBe(204);

      const units = await prisma.businessUnit.findMany({ where: { id: { in: [buOne, buTwo] } } });
      expect(units).toHaveLength(2);
      expect(units.every((u) => u.businessAreaId === null)).toBe(true);
      const scope = await getAssignedScope(broId);
      expect(scope.businessAreaIds).toEqual([]);
      expect(scope.businessUnitIds).toEqual([buOutside]);
      const body = await (await portfolio(requestAs(broId, "/api/business-risk-owner/portfolio"))).json();
      expect((body.portfolio as { id: string }[]).map((s) => s.id).filter((id) => [sysBoth, sysThree, sysOutside].includes(id))).toEqual([sysOutside]);
      expect((await deleteArea(requestAs(adminId, `/api/business-areas/${areaA}`, { method: "DELETE" }), ctx({ id: areaA }))).status).toBe(404);
    });

    it("an assigned area is held by the Business Risk Owner, so a leaver needs a new owner for it", async () => {
      await assignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaB } }), ctx({ id: broId }));
      const scopes = (await loadUserHeld(prisma, broId)).find((g) => g.key === "scopes");
      expect(scopes?.items.map((i) => i.label)).toContain(`Business Area Test BA Area B ${suffix}`);
      await unassignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes/${areaB}`, { method: "DELETE" }), ctx({ id: broId, businessAreaId: areaB }));
    });

    it("unassigning an area removes it from the portfolio", async () => {
      await assignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes`, { method: "POST", body: { businessAreaId: areaB } }), ctx({ id: broId }));
      expect((await getAssignedScope(broId)).businessAreaIds).toEqual([areaB]);
      const response = await unassignArea(requestAs(adminId, `/api/users/${broId}/business-area-scopes/${areaB}`, { method: "DELETE" }), ctx({ id: broId, businessAreaId: areaB }));
      expect(response.status).toBe(200);
      expect((await getAssignedScope(broId)).businessAreaIds).toEqual([]);
    });
  });
});
