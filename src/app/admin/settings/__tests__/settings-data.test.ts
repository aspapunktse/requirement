import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { APP_SETTINGS, definitionOf } from "@/lib/app-settings";
import { needsAttention } from "@/app/systems/systems-data";
import { loadSettingsPage } from "../settings-data";
import { settingEffect } from "../settings-effects";

const SUFFIX = `${process.pid}-${Date.now()}`;
const DAY = 86_400_000;

describe("loadSettingsPage", () => {
  let adminId = "";
  let groupId = "";
  let systemId = "";
  let typeId = "";
  const name = `Test SET stale ${SUFFIX}`;

  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: `test-set-${SUFFIX}@example.com`, name: "Test SET admin", role: "ADMIN" } })).id;
    groupId = (await prisma.reviewGroup.create({ data: { name: `Test SET group ${SUFFIX}`, members: { connect: { id: adminId } } } })).id;
    systemId = (await prisma.system.create({ data: { name, ownerId: adminId, sensitivityLevel: 4, updatedAt: new Date(Date.now() - 40 * DAY) } })).id;
    typeId = (await prisma.informationType.create({ data: { name: `Test SET type ${SUFFIX}`, sensitivityLevel: 4 } })).id;
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: systemId } });
    await prisma.informationType.deleteMany({ where: { id: typeId } });
    await prisma.reviewGroup.deleteMany({ where: { id: groupId } });
    await prisma.user.deleteMany({ where: { id: adminId } });
  });

  it("reads every setting, the groups with their sizes, the level usage and the figures behind the effects", async () => {
    const data = await loadSettingsPage({ id: adminId, role: "ADMIN" });
    expect(data.values.map((value) => value.key)).toEqual(APP_SETTINGS.map((setting) => setting.key));
    expect(data.levels).toHaveLength(5);
    expect(data.facts.reviewGroups).toContainEqual({ id: groupId, name: `Test SET group ${SUFFIX}`, members: 1 });
    expect(data.levelUsage[4].systems).toBeGreaterThanOrEqual(1);
    expect(data.levelUsage[4].informationTypes).toBeGreaterThanOrEqual(1);

    const row = data.facts.systems.find((system) => system.name === name)!;
    expect(row.status).toBe("DRAFT");
    // The effect counts by the rule the Systems list applies.
    expect(needsAttention({ ...row, openQuestions: 0 }, new Date(data.facts.now), 30)).toBe(true);
    const stale = definitionOf("systems.staleDraftDays");
    const facts = { ...data.facts, systems: [row] };
    expect(settingEffect(stale, 30, 60, facts)).toEqual({
      text: "1 of 1 Draft System would need attention for being unchanged over 30 days. Now 0 at 60 days.",
      items: [name],
    });
    expect(settingEffect(definitionOf("privacy.reviewGroup"), groupId, "", data.facts).text).toContain(`1 member of Test SET group ${SUFFIX}`);
  });
});
