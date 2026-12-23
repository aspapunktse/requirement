import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadCheckUpList } from "@/lib/check-up-list";
import { ALL_ROLES, createCheckUpScenario } from "@/test/check-up-fixtures";

/** The list beside the Check-up pages (#506): who sees which Check-ups. Fixtures only. */
describe("loadCheckUpList", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let ids: string[];
  let systemCheckUp: string;
  let organizationCheckUp: string;

  /** The scenario's Check-ups in what `userId` is listed (other test files have their own). */
  const listed = async (id: string, role: (typeof ALL_ROLES)[number]) => (await loadCheckUpList({ id, role })).rows.filter((row) => ids.includes(row.id));

  beforeAll(async () => {
    s = await createCheckUpScenario("506list", { systemControls: 1, organizationControls: 1 });
    ids = s.checkUps.map((c) => c.id);
    systemCheckUp = s.find(s.systemControls[0].code).id;
    organizationCheckUp = s.find(s.organizationControls[0].code, true).id;
    await s.answer(organizationCheckUp, s.controlOwner);
  });

  afterAll(async () => {
    await s.cleanup();
  });

  it("gives the Internal Auditor every Check-up of a launched audit, with its recipient", async () => {
    const list = await loadCheckUpList({ id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" });
    expect(list.seesAll).toBe(true);
    const rows = list.rows.filter((row) => ids.includes(row.id));
    expect(rows.map((row) => row.id).sort()).toEqual([...ids].sort());
    expect(rows.find((row) => row.id === systemCheckUp)).toMatchObject({ target: s.systemName, recipient: { name: "Test 506list system-owner" }, open: true, answered: false, outcome: null });
    expect(rows.find((row) => row.id === organizationCheckUp)).toMatchObject({ target: "Organization", recipient: { name: "Test 506list control-owner" }, open: false, answered: true });
  });

  it("gives every other role only the Check-ups addressed to them", async () => {
    for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
      const list = await loadCheckUpList({ id: s.roleUser[role], role });
      expect(list.seesAll, role).toBe(false);
      expect(await listed(s.roleUser[role], role), role).toEqual([]);
    }
    expect((await listed(s.systemOwner, "SYSTEM_OWNER")).map((r) => r.id)).toEqual([systemCheckUp]);
    const owned = await listed(s.controlOwner, "RISK_OWNER");
    expect(owned.map((r) => r.id)).toEqual([organizationCheckUp]);
    expect(owned[0].recipient).toBeNull();
  });

  it("drops a closed audit's Check-ups from the Internal Auditor's list, not from the recipient's", async () => {
    await prisma.internalAudit.update({ where: { id: s.auditId }, data: { status: "CLOSED" } });
    try {
      expect(await listed(s.roleUser.INTERNAL_AUDITOR, "INTERNAL_AUDITOR")).toEqual([]);
      expect((await listed(s.systemOwner, "SYSTEM_OWNER")).map((r) => r.id)).toEqual([systemCheckUp]);
    } finally {
      await prisma.internalAudit.update({ where: { id: s.auditId }, data: { status: "LAUNCHED" } });
    }
  });
});
