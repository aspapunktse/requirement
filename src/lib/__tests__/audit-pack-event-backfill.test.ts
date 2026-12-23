import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";
import type { ChangeEventAction, Prisma } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { PACK_PURPOSES } from "@/lib/audit-pack-rules";

/**
 * The export pack backfill (#684): only the events written in the pack's own wording move to AUDIT_PACK_EXPORTED. The test runs the
 * migration file as it ships. The statement covers the whole table, so each run is inside a transaction that is rolled back: no other test
 * file's events change, and nothing is left behind.
 */

const sql = readFileSync(join(process.cwd(), "prisma", "migrations", "20261226100100_backfill_audit_pack_exported_change_events", "migration.sql"), "utf-8");

const PACK = "Audit Plan 2026, revision 1: export pack built with";

type Fixture = { detail: string; action?: ChangeEventAction; onSystem?: boolean };

const packs: Fixture[] = [
  { detail: `${PACK} 0 signed-off Workpapers` },
  { detail: `${PACK} 1 signed-off Workpaper` },
  { detail: "Audit Plan 2095, revision 12: export pack built with 14 signed-off Workpapers for Auditor Anna" },
  ...PACK_PURPOSES.map((purpose) => ({ detail: `${PACK} 2 signed-off Workpapers for Auditor Anna (${purpose})` })),
  { detail: `${PACK} 1 signed-off Workpaper (Customer audit)` },
  { detail: `${PACK} 3 signed-off Workpapers for Acme (Nordics): Anna\nand Bo (Other)` },
];

const others: Fixture[] = [
  // Overrides whose reason reads like a pack's line.
  { detail: "Audit Plan 2026, revision 1: moved X from score rank 3 to rank 1. Reason: export pack built with 1 signed-off Workpaper" },
  { detail: `Audit Plan 2026, revision 1: removed the override on X (score rank 3). Reason: ${PACK} 2 signed-off Workpapers for Anna (Other)` },
  { detail: `Audit Plan 2026, revision 1: moved X from score rank 3 to rank 1. Reason: see below\n${PACK} 0 signed-off Workpapers` },
  // Not the whole wording.
  { detail: "Audit Plan 2026, revision 1: export pack built" },
  { detail: `${PACK} 1 signed-off Workpaper, then removed` },
  { detail: `Note: ${PACK} 1 signed-off Workpaper` },
  // The pack's text on another action, or (below) on a System.
  { detail: `${PACK} 1 signed-off Workpaper`, action: "WORKPAPER_CHANGED" },
  { detail: `${PACK} 1 signed-off Workpaper`, onSystem: true },
];

/** Creates the fixtures, runs the migration twice and reads their actions back, all inside a rolled-back transaction. */
async function backfill(fixtures: Fixture[]) {
  const rollback = new Error("rollback");
  let result: { actions: ChangeEventAction[]; again: number } | undefined;
  await prisma
    .$transaction(async (tx: Prisma.TransactionClient) => {
      const stamp = `${process.pid}-${Date.now()}`;
      const owner = await tx.user.create({ data: { email: `test-684-${stamp}@example.com`, name: "Test 684 owner", role: "SYSTEM_OWNER" } });
      const system = await tx.system.create({ data: { name: `Test 684 ${stamp}`, ownerId: owner.id, integrityImpactLevel: "LOW", availabilityImpactLevel: "LOW" } });
      const ids: string[] = [];
      for (const { detail, action = "AUDIT_PLAN_CHANGED", onSystem } of fixtures) {
        ids.push((await tx.changeEvent.create({ data: { detail, action, actorId: owner.id, systemId: onSystem ? system.id : null } })).id);
      }
      await tx.$executeRawUnsafe(sql);
      const again = await tx.$executeRawUnsafe(sql);
      const rows = await tx.changeEvent.findMany({ where: { id: { in: ids } } });
      result = { actions: ids.map((id) => rows.find((row) => row.id === id)!.action), again };
      throw rollback;
    })
    .catch((error) => {
      if (error !== rollback) throw error;
    });
  return result!;
}

describe("the export pack Change Event backfill", () => {
  it("moves every form of the pack's wording and nothing else, and a second run changes nothing", async () => {
    const { actions, again } = await backfill([...packs, ...others]);
    packs.forEach((fixture, i) => expect(actions[i], fixture.detail).toBe("AUDIT_PACK_EXPORTED"));
    others.forEach((fixture, i) => expect(actions[packs.length + i], fixture.detail).toBe(fixture.action ?? "AUDIT_PLAN_CHANGED"));
    expect(again).toBe(0);
  });
});
