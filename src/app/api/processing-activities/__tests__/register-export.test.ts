import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { CSV_BOM } from "@/lib/csv";
import { requestAs } from "@/test/provider-fixtures";
import { parseCsv } from "@/test/csv-parse";
import { GET as GET_LIST } from "../route";
import { GET as GET_EXPORT } from "../export/route";
import { GET as GET_FOR_SYSTEM } from "../../systems/[id]/processing-activities/route";

/**
 * The processing register export and the System's activity list (#648). Every fixture is created here (CI's DB is migrated, not
 * seeded) and removed in afterAll. The Privacy Review Group setting is global and is never touched in this file: the users here are
 * in no group, so the reader rules under test are the owner's, the System owner's and the Admin's.
 */

const suffix = `${process.pid}${Date.now()}`;
const users: Record<string, string> = {};
const ids = { onboarded: "", draft: "", mine: "", a: "", b: "", c: "", type: "", vendor: "" };
const NAME = (key: string) => `Test 648 ${key} ${suffix}`;

const download = async (userId: string | null) => {
  const response = await GET_EXPORT(requestAs("/api/processing-activities/export", userId, "GET"));
  return { response, text: await response.clone().text() };
};
const table = async (userId: string) => parseCsv((await download(userId)).text.replace(CSV_BOM, ""));
const mine = (rows: string[][]) => rows.slice(1).filter((row) => row[0].includes(suffix));
const forSystem = async (userId: string | null, systemId: string) => {
  const response = await GET_FOR_SYSTEM(requestAs(`/api/systems/${systemId}/processing-activities`, userId, "GET"), { params: Promise.resolve({ id: systemId }) } as never);
  return { status: response.status, json: await response.json() };
};

beforeAll(async () => {
  for (const [key, role] of [["viewer", "VIEWER"], ["admin", "ADMIN"], ["other", "SYSTEM_OWNER"], ["sysOwner", "SYSTEM_OWNER"], ["stranger", "VIEWER"]] as const) {
    users[key] = (await prisma.user.create({ data: { email: `test-648x-${key}-${suffix}@example.com`, name: `Test 648x ${key}`, role } })).id;
  }
  ids.onboarded = (await prisma.system.create({ data: { name: NAME("Visible System"), ownerId: users.sysOwner, status: "ONBOARDED" } })).id;
  ids.draft = (await prisma.system.create({ data: { name: NAME("Hidden Draft"), ownerId: users.other, status: "DRAFT" } })).id;
  ids.mine = (await prisma.system.create({ data: { name: NAME("Viewer's own"), ownerId: users.viewer, status: "DRAFT" } })).id;
  ids.type = (await prisma.informationType.create({ data: { name: NAME("Type"), sensitivityLevel: 2 } })).id;
  ids.vendor = (await prisma.vendor.create({ data: { name: NAME("Vendor") } })).id;
  const base = { categoriesOfPeople: "Employees", retention: "7 years", recipients: "", createdById: users.other };
  // A: the viewer's own, on a visible and a hidden System; screened and decided in the current cycle, with an earlier cycle behind it.
  ids.a = (
    await prisma.processingActivity.create({
      data: {
        ...base,
        name: `=${NAME("A, payroll")}`,
        purpose: 'Pay "everyone"\nand report',
        ownerId: users.viewer,
        decisionCycle: 2,
        systems: { create: [{ systemId: ids.onboarded }, { systemId: ids.draft }] },
        informationTypes: { create: [{ informationTypeId: ids.type }] },
        vendors: { create: [{ vendorId: ids.vendor }] },
        transfers: { create: [{ position: 0, country: "United States", safeguard: "STANDARD_CONTRACTUAL_CLAUSES", vendorId: ids.vendor }] },
        decisions: {
          create: [
            { cycle: 1, step: "SCREENING", outcome: "DPIA_NOT_REQUIRED", reason: "old", deciderId: users.other, decidedAt: new Date("2026-01-05T10:00:00Z") },
            { cycle: 2, step: "SCREENING", outcome: "DPIA_REQUIRED", reason: "Profiling", deciderId: users.other, decidedAt: new Date("2026-03-01T10:00:00Z") },
            { cycle: 2, step: "DPIA", outcome: "APPROVED_WITH_CONDITIONS", reason: "Encrypt", assessmentUrl: "https://docs.example.org/d", deciderId: users.other, decidedAt: new Date("2026-04-02T10:00:00Z") },
          ],
        },
      },
    })
  ).id;
  // B: someone else's, on the hidden System only. The viewer can't read it.
  ids.b = (await prisma.processingActivity.create({ data: { ...base, name: NAME("B, secret"), purpose: "Hidden", ownerId: users.other, systems: { create: [{ systemId: ids.draft }] } } })).id;
  // C: someone else's, but on a System the viewer owns, so the viewer reads it; its other System is one they can't see.
  ids.c = (await prisma.processingActivity.create({ data: { ...base, name: NAME("C, shared"), purpose: "Shared", ownerId: users.other, systems: { create: [{ systemId: ids.mine }, { systemId: ids.draft }] } } })).id;
});

afterAll(async () => {
  await prisma.processingActivity.deleteMany({ where: { id: { in: [ids.a, ids.b, ids.c] } } });
  await prisma.system.deleteMany({ where: { id: { in: [ids.onboarded, ids.draft, ids.mine] } } });
  await prisma.informationType.deleteMany({ where: { id: ids.type } });
  await prisma.vendor.deleteMany({ where: { id: ids.vendor } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("GET /api/processing-activities/export", () => {
  it("refuses a request without a user with 401 and sends no CSV", async () => {
    const { response, text } = await download(null);
    expect(response.status).toBe(401);
    expect(response.headers.get("Content-Type")).not.toContain("text/csv");
    expect(text).not.toContain(suffix);
  });

  it("sends a UTF-8 CSV attachment named for the register and the day", async () => {
    const { response } = await download(users.admin);
    expect(response.status).toBe(200);
    expect(response.headers.get("Content-Type")).toBe("text/csv; charset=utf-8");
    expect(response.headers.get("Content-Disposition")).toMatch(/^attachment; filename="processing-register-\d{4}-\d{2}-\d{2}\.csv"$/);
    expect(Array.from(new Uint8Array(await response.clone().arrayBuffer()).slice(0, 3))).toEqual([0xef, 0xbb, 0xbf]);
    expect((await table(users.admin))[0]).toEqual(expect.arrayContaining(["Name", "Systems", "Information Types", "Vendors", "Transfers", "State", "Screening date", "DPIA decision date"]));
  });

  it("gives a Viewer only the activities they own or whose System they own, and names no System they can't see", async () => {
    const { text } = await download(users.viewer);
    const rows = mine(await table(users.viewer));
    expect(rows.map((row) => row[0]).sort()).toEqual([`'=${NAME("A, payroll")}`, NAME("C, shared")].sort());
    expect(text).not.toContain(NAME("B, secret"));
    expect(text).not.toContain(NAME("Hidden Draft"));
    const cells = Object.fromEntries(rows.map((row) => [row[0].replace(/^'/, ""), row]));
    expect(cells[`=${NAME("A, payroll")}`][6]).toBe(NAME("Visible System"));
    expect(cells[NAME("C, shared")][6]).toBe(NAME("Viewer's own"));
  });

  it("holds exactly the activities the list route returns for that reader", async () => {
    for (const key of ["viewer", "admin", "sysOwner", "other"]) {
      const listed = (await (await GET_LIST(requestAs("/api/processing-activities", users[key], "GET"))).json()).activities.map((a: { name: string }) => a.name).filter((name: string) => name.includes(suffix));
      const exported = mine(await table(users[key])).map((row) => row[0].replace(/^'/, ""));
      expect(exported.sort(), key).toEqual(listed.sort());
    }
  });

  it("writes the record, links, transfers and the current cycle's decisions, escaping quotes, commas, newlines and formula starts", async () => {
    const row = mine(await table(users.admin)).find((r) => r[0].includes("A, payroll"))!;
    expect(row[0]).toBe(`'=${NAME("A, payroll")}`);
    expect(row[1]).toBe('Pay "everyone"\nand report');
    expect(row[2]).toBe("Test 648x viewer");
    expect(row[6].split("; ")).toEqual([NAME("Hidden Draft"), NAME("Visible System")]);
    expect(row[7]).toBe(NAME("Type"));
    expect(row[8]).toBe(NAME("Vendor"));
    expect(row[9]).toBe(`United States (Standard contractual clauses, ${NAME("Vendor")})`);
    expect(row.slice(10)).toEqual(["DPIA decided", "DPIA required", "2026-03-01", "Approved with conditions", "2026-04-02"]);
  });

  it("leaves the decision cells empty before screening", async () => {
    const row = mine(await table(users.admin)).find((r) => r[0].includes("B, secret"))!;
    expect(row.slice(10)).toEqual(["Needs screening", "", "", "", ""]);
  });
});

describe("GET /api/systems/[id]/processing-activities", () => {
  it("refuses a request without a user with 401", async () => {
    const result = await forSystem(null, ids.onboarded);
    expect(result.status).toBe(401);
    expect(JSON.stringify(result.json)).not.toContain(suffix);
  });

  it("is 404 for a System the reader can't see, like one that doesn't exist, and names no activity", async () => {
    const hidden = await forSystem(users.viewer, ids.draft);
    expect(hidden.status).toBe(404);
    expect(JSON.stringify(hidden.json)).not.toContain(suffix);
    expect((await forSystem(users.viewer, "no-such-system")).status).toBe(404);
  });

  it("lists the activities the reader may read, with the state and the current cycle's latest decision", async () => {
    const { status, json } = await forSystem(users.viewer, ids.onboarded);
    expect(status).toBe(200);
    expect(json.activities).toHaveLength(1);
    expect(json.activities[0]).toMatchObject({ id: ids.a, state: "DPIA_DECIDED", latestDecision: { step: "DPIA", outcome: "APPROVED_WITH_CONDITIONS", decidedAt: "2026-04-02T10:00:00.000Z" } });
  });

  it("neither lists nor counts an activity the reader may not read", async () => {
    const owned = await forSystem(users.viewer, ids.mine);
    expect(owned.json.activities.map((a: { id: string }) => a.id)).toEqual([ids.c]);
    expect(owned.json.activities[0]).toMatchObject({ state: "NEEDS_SCREENING", latestDecision: null });
    // The System's own owner reads A (it runs on their System); a reader with no tie to it sees the System but none of its activities.
    expect((await forSystem(users.sysOwner, ids.onboarded)).json.activities.map((a: { id: string }) => a.id)).toEqual([ids.a]);
    const stranger = await forSystem(users.stranger, ids.onboarded);
    expect(stranger.status).toBe(200);
    expect(stranger.json.activities).toEqual([]);
  });

  it("shows an Admin every activity on the System", async () => {
    expect((await forSystem(users.admin, ids.draft)).json.activities.map((a: { id: string }) => a.id).sort()).toEqual([ids.a, ids.b, ids.c].sort());
  });
});
