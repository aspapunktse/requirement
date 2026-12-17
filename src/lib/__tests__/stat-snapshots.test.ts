import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { RoleView } from "@/app/home/role-view";
import type { SystemRow } from "@/app/systems/systems-types";
import { prisma } from "@/lib/prisma";
import { recordStatSnapshots } from "@/app/api/cron/stat-snapshots/stat-snapshots";
import { roleView } from "@/app/home/role-view";
import { statNumber } from "@/app/home/home-snapshots";
import { utcDay } from "@/lib/utc-day";
import { weekEnds } from "@/app/home/home-trends";
import { systemsStatKey } from "@/app/systems/systems-trends";
import { viewCounts } from "@/app/systems/systems-logic";
import { VIEW_KEYS } from "@/app/systems/systems-types";

// What the recording itself computed, per User: it calls these two loaders, and the test compares the stored
// rows with their results. Reading them again afterwards would be a second read of figures over every System
// in the database, which other test files change in the meantime (the flake this replaces).
const computed = vi.hoisted(() => ({ views: new Map<string, RoleView>(), systemRows: new Map<string, SystemRow[]>() }));
vi.mock("@/app/home/role-view", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/home/role-view")>();
  return {
    ...actual,
    roleView: async (...args: Parameters<typeof actual.roleView>) => {
      const view = await actual.roleView(...args);
      computed.views.set(args[0].id, view);
      return view;
    },
  };
});
vi.mock("@/app/systems/systems-data", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/app/systems/systems-data")>();
  return {
    ...actual,
    loadSystemRowsForCounts: async (...args: Parameters<typeof actual.loadSystemRowsForCounts>) => {
      const systemRows = await actual.loadSystemRowsForCounts(...args);
      computed.systemRows.set(args[0].id, systemRows);
      return systemRows;
    },
  };
});

const suffix = `${process.pid}-${Date.now()}`;
const emails = [`test-snap-a-${suffix}@example.com`, `test-snap-b-${suffix}@example.com`];
type Viewer = { id: string; name: string; role: "VIEWER" };
let a: Viewer;
let b: Viewer;
const now = new Date();

const rows = (userId: string) => prisma.statSnapshot.findMany({ where: { userId }, orderBy: [{ statKey: "asc" }, { day: "asc" }] });
// The Systems list's cards are recorded under `systems:` keys beside Home's (#232).
const SYSTEMS_KEYS = VIEW_KEYS.length;
const homeRows = async (userId: string) => (await rows(userId)).filter((row) => !row.statKey.startsWith("systems:"));

beforeAll(async () => {
  a = (await prisma.user.create({ data: { email: emails[0], name: "Test Snapshot A", role: "VIEWER" } })) as Viewer;
  b = (await prisma.user.create({ data: { email: emails[1], name: "Test Snapshot B", role: "VIEWER" } })) as Viewer;
});

afterAll(async () => {
  // StatSnapshot rows go with their User (onDelete Cascade).
  await prisma.user.deleteMany({ where: { email: { in: emails } } });
});

describe("recording the daily stat snapshots (#227)", () => {
  it("stores the figures /home shows, per user, for today's UTC day", async () => {
    const run = await recordStatSnapshots(now, { userIds: [a.id] });
    // The figures /home shows, as the run computed them with roleView.
    const view = computed.views.get(a.id)!;
    const stored = await homeRows(a.id);
    expect(run.failedUsers).toBe(0);
    expect(run.recorded).toBe(view.stats.length + SYSTEMS_KEYS);
    expect(stored).toHaveLength(view.stats.length);
    for (const stat of view.stats) {
      const row = stored.find((r) => r.statKey === stat.label);
      expect(row?.value).toBe(statNumber(stat));
      expect(row?.day.getTime()).toBe(utcDay(now).getTime());
    }
    expect(await rows(b.id)).toHaveLength(0);
  });

  it("turns Oldest waiting into days, with none as 0", () => {
    expect(statNumber({ value: "5 d" })).toBe(5);
    expect(statNumber({ value: "none" })).toBe(0);
    expect(statNumber({ value: 7 })).toBe(7);
  });

  it("changes nothing when run a second time on the same day, keeping the first values", async () => {
    const before = await rows(a.id);
    const again = await recordStatSnapshots(now, { userIds: [a.id] });
    expect(again.recorded).toBe(0);
    expect(await rows(a.id)).toEqual(before);

    const first = before[0];
    await prisma.statSnapshot.update({ where: { id: first.id }, data: { value: 4242 } });
    await recordStatSnapshots(now, { userIds: [a.id] });
    expect((await prisma.statSnapshot.findUniqueOrThrow({ where: { id: first.id } })).value).toBe(4242);
    expect(await rows(a.id)).toHaveLength(before.length);
  });

  it("records another row set on another day", async () => {
    const before = (await rows(a.id)).length;
    await recordStatSnapshots(new Date(now.getTime() + 86_400_000), { userIds: [a.id] });
    expect(await rows(a.id)).toHaveLength(before * 2);
  });
});

// The other points of a trend are derived live from every System in the database, which other test files
// change between two reads. So a snapshot that must be ignored is checked by its planted value not showing,
// never by comparing with an earlier read. Planted values are far above any real count.
const PLANTED = { used: 900_987, live: 900_654, offDay: 900_321, otherUser: 900_555, otherRole: 900_111, currentRole: 900_222 };

describe("trends read the snapshots (#227)", () => {
  it("uses the snapshot on a week-end's exact day and derived values elsewhere; the last point stays live", async () => {
    await prisma.statSnapshot.deleteMany({ where: { userId: a.id } });
    const stat = (await roleView(a, now)).stats[0];
    const ends = weekEnds(now);
    await prisma.statSnapshot.createMany({
      data: [
        { userId: a.id, role: "VIEWER", statKey: stat.label, value: PLANTED.used, day: utcDay(ends[3]) },
        // The live day's snapshot must not replace the live value.
        { userId: a.id, role: "VIEWER", statKey: stat.label, value: PLANTED.live, day: utcDay(ends[6]) },
        // A day that is not a week end is ignored.
        { userId: a.id, role: "VIEWER", statKey: stat.label, value: PLANTED.offDay, day: utcDay(new Date(ends[2].getTime() + 86_400_000)) },
      ],
    });
    const trend = (await roleView(a, now)).stats.find((s) => s.label === stat.label)?.trend as number[];
    expect(trend).toHaveLength(7);
    expect(trend[3]).toBe(PLANTED.used);
    expect(trend).not.toContain(PLANTED.live);
    expect(trend).not.toContain(PLANTED.offDay);
  });

  it("never reads another user's snapshots", async () => {
    await prisma.statSnapshot.deleteMany({ where: { userId: { in: [a.id, b.id] } } });
    const stat = (await roleView(a, now)).stats[0];
    const ends = weekEnds(now);
    await prisma.statSnapshot.create({ data: { userId: b.id, role: "VIEWER", statKey: stat.label, value: PLANTED.otherUser, day: utcDay(ends[4]) } });
    const trend = (await roleView(a, now)).stats.find((s) => s.label === stat.label)?.trend as number[];
    expect(trend).not.toContain(PLANTED.otherUser);
    const bTrend = (await roleView(b, now)).stats.find((s) => s.label === stat.label)?.trend as number[];
    expect(bTrend[4]).toBe(PLANTED.otherUser);
  });
});

describe("a role change (#227)", () => {
  it("ignores snapshots recorded under another role and uses those of the current role", async () => {
    await prisma.statSnapshot.deleteMany({ where: { userId: a.id } });
    const stat = (await roleView(a, now)).stats[0];
    const ends = weekEnds(now);
    await prisma.statSnapshot.createMany({
      data: [
        { userId: a.id, role: "ADMIN", statKey: stat.label, value: PLANTED.otherRole, day: utcDay(ends[2]) },
        { userId: a.id, role: "VIEWER", statKey: stat.label, value: PLANTED.currentRole, day: utcDay(ends[3]) },
      ],
    });
    const trend = (await roleView(a, now)).stats.find((s) => s.label === stat.label)?.trend as number[];
    expect(trend).not.toContain(PLANTED.otherRole);
    expect(trend[3]).toBe(PLANTED.currentRole);
  });
});

describe("recording the Systems list's stat cards (#232)", () => {
  const systemsRows = async (userId: string) => (await rows(userId)).filter((row) => row.statKey.startsWith("systems:"));
  const names: string[] = [];
  let ownerA: string;
  let ownerB: string;
  let systemIds: string[] = [];

  beforeAll(async () => {
    // Two System Owners: each sees their own Systems plus the Onboarded ones, so their counts differ.
    const make = async (key: string) => {
      const email = `test-snap-sys-${key}-${suffix}@example.com`;
      names.push(email);
      return (await prisma.user.create({ data: { email, name: `Test Snapshot Systems ${key}`, role: "SYSTEM_OWNER" } })).id;
    };
    ownerA = await make("a");
    ownerB = await make("b");
    const system = async (name: string, ownerId: string, status: "DRAFT" | "ONBOARDED", isProvider = false) =>
      (await prisma.system.create({ data: { name: `Test Snapshot System ${name} ${suffix}`, ownerId, status, isProvider } })).id;
    systemIds = [
      await system("A1", ownerA, "DRAFT", true), // unclassified, provider
      await system("A2", ownerA, "DRAFT"),
      await system("B1", ownerB, "DRAFT"),
    ];
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.user.deleteMany({ where: { email: { in: names } } });
  });

  it("stores one row per saved view under its own systems: key, with the counts the page shows to that user", async () => {
    const run = await recordStatSnapshots(now, { userIds: [ownerA] });
    expect(run.failedUsers).toBe(0);
    // The counts the Systems list shows, over the rows the run read for that user.
    const counts = viewCounts(computed.systemRows.get(ownerA)!);
    const stored = await systemsRows(ownerA);
    expect(stored).toHaveLength(SYSTEMS_KEYS);
    for (const view of VIEW_KEYS) {
      const row = stored.find((r) => r.statKey === systemsStatKey(view));
      expect(row?.value, view).toBe(counts[view]);
      expect(row?.role).toBe("SYSTEM_OWNER");
      expect(row?.day.getTime()).toBe(utcDay(now).getTime());
    }
    // Namespaced: none of them is a Home stat label.
    const homeLabels = new Set((await roleView({ id: ownerA, name: "x", role: "SYSTEM_OWNER" }, now)).stats.map((s) => s.label));
    expect(stored.some((r) => homeLabels.has(r.statKey))).toBe(false);
  });

  it("counts what that user can see: a Draft of another owner is not in the counts", async () => {
    await recordStatSnapshots(now, { userIds: [ownerB] });
    // Asserted on this file's own Systems: the Onboarded Systems both owners see come and go with other files.
    const [a1, a2, b1] = systemIds;
    const idsOf = (userId: string) => new Set(computed.systemRows.get(userId)!.map((row) => row.id));
    const providersOf = (userId: string) => new Set(computed.systemRows.get(userId)!.filter((row) => row.isProvider).map((row) => row.id));
    expect([a1, a2, b1].map((id) => idsOf(ownerA).has(id))).toEqual([true, true, false]);
    expect([a1, a2, b1].map((id) => idsOf(ownerB).has(id))).toEqual([false, false, true]);
    // A's Draft Provider counts for A and is invisible to B.
    expect(providersOf(ownerA).has(a1)).toBe(true);
    expect(providersOf(ownerB).has(a1)).toBe(false);
    // And B's stored counts are those rows' counts.
    const counts = viewCounts(computed.systemRows.get(ownerB)!);
    for (const view of VIEW_KEYS) expect((await systemsRows(ownerB)).find((r) => r.statKey === systemsStatKey(view))?.value, view).toBe(counts[view]);
  });

  it("changes nothing when run again on the same day, and records another set on another day", async () => {
    const before = await systemsRows(ownerA);
    const again = await recordStatSnapshots(now, { userIds: [ownerA] });
    expect(again.recorded).toBe(0);
    expect(await systemsRows(ownerA)).toEqual(before);

    const first = before[0];
    await prisma.statSnapshot.update({ where: { id: first.id }, data: { value: 4242 } });
    await recordStatSnapshots(now, { userIds: [ownerA] });
    expect((await prisma.statSnapshot.findUniqueOrThrow({ where: { id: first.id } })).value).toBe(4242);

    await recordStatSnapshots(new Date(now.getTime() + 86_400_000), { userIds: [ownerA] });
    expect(await systemsRows(ownerA)).toHaveLength(SYSTEMS_KEYS * 2);
  });
});
