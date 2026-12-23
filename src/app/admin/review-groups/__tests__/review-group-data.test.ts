import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createFixtureFramework } from "@/test/framework-fixtures";
import { loadReviewGroupRegister } from "../review-group-data";

const SUFFIX = `${process.pid}-${Date.now()}`;

describe("loadReviewGroupRegister", () => {
  const users: string[] = [];
  const systems: string[] = [];
  let groupId = "";
  let frameworkIds: string[] = [];
  let auditorId = "";
  let goneId = "";

  beforeAll(async () => {
    const user = async (tag: string, data: { role?: "REVIEWER" | "INTERNAL_AUDITOR"; deactivatedAt?: Date } = {}) => {
      const created = await prisma.user.create({ data: { email: `test-rgr-${tag}-${SUFFIX}@example.com`, name: `Test RGR ${tag}`, ...data } });
      users.push(created.id);
      return created.id;
    };
    const owner = await user("owner");
    auditorId = await user("auditor", { role: "INTERNAL_AUDITOR" });
    goneId = await user("gone", { deactivatedAt: new Date() });
    groupId = (await prisma.reviewGroup.create({ data: { name: `Test RGR group ${SUFFIX}`, members: { connect: { id: owner } } } })).id;
    const first = await createFixtureFramework(`Test RGR one ${SUFFIX}`);
    const second = await createFixtureFramework(`Test RGR two ${SUFFIX}`);
    frameworkIds = [first.id, second.id];
    await prisma.framework.updateMany({ where: { id: { in: frameworkIds } }, data: { reviewGroupId: groupId } });
    // One System declares both Frameworks and one only the first: two Systems in the group's scope, not three.
    for (const [tag, scope] of [["both", frameworkIds], ["one", [first.id]]] as const) {
      const system = await prisma.system.create({
        data: { name: `Test RGR ${tag} ${SUFFIX}`, ownerId: owner, frameworkScopes: { connect: scope.map((id) => ({ id })) } },
      });
      systems.push(system.id);
    }
  });

  afterAll(async () => {
    await prisma.system.deleteMany({ where: { id: { in: systems } } });
    await prisma.framework.updateMany({ where: { id: { in: frameworkIds } }, data: { reviewGroupId: null } });
    await prisma.reviewGroup.deleteMany({ where: { id: groupId } });
    await prisma.user.deleteMany({ where: { id: { in: users } } });
  });

  it("counts each System once per group, offers no Internal Auditor or deactivated User and no base Framework", async () => {
    const data = await loadReviewGroupRegister();
    expect(data.groups.find((group) => group.id === groupId)?.frameworks.map((f) => f.id).sort()).toEqual([...frameworkIds].sort());
    expect(data.systemsByGroup[groupId]).toBe(2);
    expect(data.systemsByFramework[frameworkIds[0]]).toBe(2);
    expect(data.systemsByFramework[frameworkIds[1]]).toBe(1);
    const offered = data.users.map((user) => user.id);
    expect(offered).toContain(users[0]);
    expect(offered).not.toContain(auditorId);
    expect(offered).not.toContain(goneId);
    const base = await prisma.framework.findFirst({ where: { isBase: true }, select: { id: true } });
    expect(data.frameworks.map((f) => f.id)).not.toContain(base?.id);
  });
});
