import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { GET } from "../route";

/**
 * The Risk appetite roll-up (#636). Fixtures only (CI's database is migrated, not seeded). Residual scores are 25 (above any threshold,
 * which is at most 24) and 1 (never above one, which is at least 1), so the figures don't depend on the Organization-wide threshold,
 * a global setting other test files change. Layout:
 *   Area A: unit u1 (systems s1, s2), unit u2 (system s2: so s2 is in two of the area's units)
 *   Area B: unit u3 (system s3)        unit u4 has no area (system s4)
 *   bro: area A + unit u4 directly; broUnit: unit u1 only; broNone: nothing.
 */
const suffix = `${process.pid}-${Date.now()}`;
const requestAs = (userId: string | null, query = "") =>
  new NextRequest(`http://localhost/api/business-risk-owner/risk-appetite${query}`, {
    headers: userId ? { cookie: `${ACTING_USER_COOKIE}=${userId}` } : {},
  });

type Rollup = {
  threshold: number;
  businessUnits: { id: string; name: string; rated: number; notRated: number; inBreach: number; systems: { id: string; name: string; rated: number; notRated: number; inBreach: number }[] }[];
  businessAreas: { id: string; name: string }[];
  area: null | {
    id: string;
    units: { id: string; rated: number; notRated: number; inBreach: number }[];
    total: { rated: number; notRated: number; inBreach: number; systemCount: number };
  };
};

describe("GET /api/business-risk-owner/risk-appetite (#636)", { timeout: 60_000 }, () => {
  const id: Record<string, string> = {};
  const userIds: string[] = [];
  const systemIds: string[] = [];
  const unitIds: string[] = [];
  const areaIds: string[] = [];
  let rubricId: string;
  let clock = Date.parse("2026-12-01T00:00:00Z");

  const makeUser = async (key: string, role: "BUSINESS_RISK_OWNER" | "ADMIN" | "VIEWER" | "SYSTEM_OWNER", extra: object = {}) => {
    const user = await prisma.user.create({ data: { email: `test-ra-${key}-${suffix}@example.com`, name: `Test RA ${key}`, role, ...extra } });
    id[key] = user.id;
    userIds.push(user.id);
  };
  const makeSystem = async (key: string, units: string[]) => {
    const system = await prisma.system.create({
      data: { name: `Test RA ${key} ${suffix}`, ownerId: id.owner, status: "ONBOARDED", businessUnits: { connect: units.map((unit) => ({ id: id[unit] })) } },
    });
    id[key] = system.id;
    systemIds.push(system.id);
  };
  const makeRisk = async (system: string, title: string, rating: "none" | "half" | number, status: "OPEN" | "CLOSED" = "OPEN") => {
    const risk = await prisma.risk.create({ data: { systemId: id[system], status, severity: "LOW", likelihood: "LOW", title: `Test RA ${title} ${suffix}`, description: "d" } });
    if (rating !== "none") {
      const residual = rating === "half" ? null : rating === 25 ? 5 : 1;
      await prisma.riskRating.create({
        data: {
          riskId: risk.id,
          rubricId,
          inherentLikelihood: 5,
          inherentImpact: 5,
          residualLikelihood: residual,
          residualImpact: residual,
          treatment: rating === "half" ? null : "MITIGATE",
          treatmentDecidedOn: rating === "half" ? null : new Date("2026-12-01"),
          ratedAt: new Date((clock += 60_000)),
        },
      });
    }
  };
  const read = async (userId: string | null, query = "") => {
    const response = await GET(requestAs(userId, query));
    return { status: response.status, body: await response.json() };
  };
  const unit = (rollup: Rollup, key: string) => rollup.businessUnits.find((u) => u.id === id[key]);

  beforeAll(async () => {
    rubricId = (await prisma.riskRubric.findFirstOrThrow({ orderBy: { version: "desc" } })).id;
    await makeUser("owner", "SYSTEM_OWNER");
    await makeUser("admin", "ADMIN");
    await makeUser("viewer", "VIEWER");
    for (const [key, name] of [["areaA", "Area A"], ["areaB", "Area B"]] as const) {
      const area = await prisma.businessArea.create({ data: { name: `Test RA ${name} ${suffix}` } });
      id[key] = area.id;
      areaIds.push(area.id);
    }
    for (const [key, area] of [["u1", "areaA"], ["u2", "areaA"], ["u3", "areaB"], ["u4", null]] as const) {
      const created = await prisma.businessUnit.create({ data: { name: `Test RA ${key} ${suffix}`, ...(area ? { businessAreaId: id[area] } : {}) } });
      id[key] = created.id;
      unitIds.push(created.id);
    }
    await makeSystem("s1", ["u1"]);
    await makeSystem("s2", ["u1", "u2"]);
    await makeSystem("s3", ["u3"]);
    await makeSystem("s4", ["u4"]);
    await makeUser("bro", "BUSINESS_RISK_OWNER", { businessAreaScopes: { connect: [{ id: id.areaA }] }, businessUnitScopes: { connect: [{ id: id.u4 }] } });
    await makeUser("broUnit", "BUSINESS_RISK_OWNER", { businessUnitScopes: { connect: [{ id: id.u1 }] } });
    await makeUser("broNone", "BUSINESS_RISK_OWNER");

    await makeRisk("s1", "s1 breach", 25);
    await makeRisk("s1", "s1 within", 1);
    await makeRisk("s1", "s1 legacy", "none");
    await makeRisk("s1", "s1 closed", 25, "CLOSED");
    await makeRisk("s2", "s2 breach", 25);
    await makeRisk("s2", "s2 half", "half");
    await makeRisk("s3", "s3 breach", 25);
    await makeRisk("s4", "s4 within", 1);
  });

  afterAll(async () => {
    await prisma.risk.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: { in: unitIds } } });
    await prisma.businessArea.deleteMany({ where: { id: { in: areaIds } } });
  });

  it("counts, per Business Unit of the portfolio, the open Risks rated, not rated and in breach, summed over its Systems", async () => {
    const { status, body } = await read(id.bro);
    expect(status).toBe(200);
    const rollup = body as Rollup;
    // The portfolio is area A's units (u1, u2) plus u4; u3 is in the other area.
    expect(rollup.businessUnits.map((u) => u.id).sort()).toEqual([id.u1, id.u2, id.u4].sort());
    // s1: 2 rated (one breach), 1 not rated; s2: 1 rated (breach), 1 not rated (a half-done rating). The closed Risk is not counted.
    expect(unit(rollup, "u1")).toMatchObject({ rated: 3, notRated: 2, inBreach: 2 });
    expect(unit(rollup, "u2")).toMatchObject({ rated: 1, notRated: 1, inBreach: 1 });
    expect(unit(rollup, "u4")).toMatchObject({ rated: 1, notRated: 0, inBreach: 0 });
    expect(rollup.area).toBeNull();
    expect(rollup.threshold).toBeGreaterThanOrEqual(1);
  });

  it("makes each unit's figures the sum of its Systems' figures", async () => {
    const rollup = (await read(id.bro)).body as Rollup;
    for (const u of rollup.businessUnits) {
      const sum = (field: "rated" | "notRated" | "inBreach") => u.systems.reduce((total, s) => total + s[field], 0);
      expect({ rated: u.rated, notRated: u.notRated, inBreach: u.inBreach }).toEqual({ rated: sum("rated"), notRated: sum("notRated"), inBreach: sum("inBreach") });
    }
    expect(unit(rollup, "u1")!.systems.find((s) => s.id === id.s1)).toMatchObject({ rated: 2, notRated: 1, inBreach: 1 });
    expect(unit(rollup, "u1")!.systems.find((s) => s.id === id.s2)).toMatchObject({ rated: 1, notRated: 1, inBreach: 1 });
  });

  it("never counts or names a System outside the portfolio", async () => {
    for (const query of ["", `?businessAreaId=${id.areaA}`]) {
      const text = JSON.stringify((await read(id.bro, query)).body);
      expect(text).not.toContain(id.s3);
      expect(text).not.toContain(id.u3);
      expect(text).not.toContain(id.areaB);
    }
    // The Business Risk Owner assigned only u1 sees u1 alone, with no s4 and no u2.
    const rollup = (await read(id.broUnit)).body as Rollup;
    expect(rollup.businessUnits.map((u) => u.id)).toEqual([id.u1]);
    expect(JSON.stringify(rollup)).not.toContain(id.s4);
    expect(rollup.businessAreas).toEqual([]);
  });

  it("counts a System in two of a Business Area's units once in the area total, so the total can be below the sum of the cards", async () => {
    const { status, body } = await read(id.bro, `?businessAreaId=${id.areaA}`);
    expect(status).toBe(200);
    const rollup = body as Rollup;
    expect(rollup.businessAreas.map((a) => a.id)).toEqual([id.areaA]);
    expect(rollup.area!.units.map((u) => u.id).sort()).toEqual([id.u1, id.u2].sort());
    // s1 and s2 once each: 3 + 1 rated, minus s2's Risks counted twice.
    expect(rollup.area!.total).toEqual({ rated: 3, notRated: 2, inBreach: 2, systemCount: 2 });
    const cards = rollup.area!.units.reduce((sum, u) => ({ rated: sum.rated + u.rated, notRated: sum.notRated + u.notRated, inBreach: sum.inBreach + u.inBreach }), { rated: 0, notRated: 0, inBreach: 0 });
    expect(cards).toEqual({ rated: 4, notRated: 3, inBreach: 3 });
    expect(rollup.area!.total.rated).toBeLessThan(cards.rated);
  });

  it("refuses a Business Area that isn't assigned (403) and says 404 for an unknown one, with no figures in either", async () => {
    const before = await prisma.riskRating.count({ where: { riskId: { in: (await prisma.risk.findMany({ where: { systemId: { in: systemIds } }, select: { id: true } })).map((r) => r.id) } } });
    const forbidden = await read(id.bro, `?businessAreaId=${id.areaB}`);
    expect(forbidden.status).toBe(403);
    expect(forbidden.body).toEqual({ error: "Not assigned to that Business Area" });
    expect((await read(id.broUnit, `?businessAreaId=${id.areaA}`)).status).toBe(403);
    expect((await read(id.broNone, `?businessAreaId=${id.areaA}`)).status).toBe(403);
    expect((await read(id.bro, "?businessAreaId=does-not-exist")).status).toBe(404);
    const after = await prisma.riskRating.count({ where: { riskId: { in: (await prisma.risk.findMany({ where: { systemId: { in: systemIds } }, select: { id: true } })).map((r) => r.id) } } });
    expect(after).toBe(before);
  });

  it("gives a Business Risk Owner with no Business Area no Business Area view, and one with nothing assigned nothing", async () => {
    const unitOnly = (await read(id.broUnit)).body as Rollup;
    expect(unitOnly.businessAreas).toEqual([]);
    const none = (await read(id.broNone)).body as Rollup;
    expect(none.businessUnits).toEqual([]);
    expect(none.businessAreas).toEqual([]);
  });

  it("shows an Admin every Business Unit and Business Area", async () => {
    const rollup = (await read(id.admin, `?businessAreaId=${id.areaB}`)).body as Rollup;
    for (const key of ["u1", "u2", "u3", "u4"]) expect(unit(rollup, key), key).toBeDefined();
    expect(unit(rollup, "u3")).toMatchObject({ rated: 1, notRated: 0, inBreach: 1 });
    expect(rollup.businessAreas.map((a) => a.id)).toEqual(expect.arrayContaining([id.areaA, id.areaB]));
    expect(rollup.area!.total).toEqual({ rated: 1, notRated: 0, inBreach: 1, systemCount: 1 });
  });

  it("refuses everyone else and a request with no acting user", async () => {
    expect((await read(id.viewer)).status).toBe(403);
    expect((await read(id.owner)).status).toBe(403);
    expect((await read(null)).status).toBe(401);
  });
});
