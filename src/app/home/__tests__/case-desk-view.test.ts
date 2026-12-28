import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { roleView } from "../role-view";
import { caseDeskExtraTasks, ownerlessRiskWhere } from "../case-desk-extras";
import { caseDeskView } from "../case-desk-view";

// Passes through; a test narrows it to choose how many Systems, so how many Risks, the count sees.
vi.mock("@/lib/system-visibility", async (original) => {
  const real = await original<typeof import("@/lib/system-visibility")>();
  return { ...real, visibleSystemsWhere: vi.fn(real.visibleSystemsWhere) };
});

describe("the new Home's own tasks (#721)", () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const userIds: string[] = [];
  const systemIds: string[] = [];
  const auditIds: string[] = [];

  async function makeUser(key: string, role: UserRole) {
    const user = await prisma.user.create({ data: { email: `test-casedesk-${key}-${suffix}@example.com`, name: `Test Case Desk ${key}`, role } });
    userIds.push(user.id);
    return user;
  }

  type Person = Awaited<ReturnType<typeof makeUser>>;
  let facilitator: Person;
  let auditor: Person;
  let colleague: Person;
  let owner: Person;
  let oneRiskSystemId: string;
  let ownDraftId: string;
  let otherDraftId: string;
  let launchedId: string;

  beforeAll(async () => {
    facilitator = await makeUser("facilitator", "RISK_FACILITATOR");
    auditor = await makeUser("auditor", "INTERNAL_AUDITOR");
    colleague = await makeUser("colleague", "INTERNAL_AUDITOR");
    owner = await makeUser("owner", "SYSTEM_OWNER");

    const system = await prisma.system.create({ data: { name: `Test Case Desk ${suffix}`, ownerId: owner.id } });
    systemIds.push(system.id);
    const risk = (title: string, data: { status?: "OPEN" | "ACCEPTED" | "CLOSED"; ownerId?: string }) =>
      prisma.risk.create({ data: { systemId: system.id, title: `${title} ${suffix}`, description: "d", severity: "LOW", likelihood: "LOW", ...data } });
    await Promise.all([risk("open", {}), risk("accepted", { status: "ACCEPTED" }), risk("closed", { status: "CLOSED" }), risk("owned", { ownerId: owner.id })]);

    const single = await prisma.system.create({ data: { name: `Test Case Desk one ${suffix}`, ownerId: owner.id } });
    systemIds.push(single.id);
    oneRiskSystemId = single.id;
    await prisma.risk.create({ data: { systemId: single.id, title: `single ${suffix}`, description: "d", severity: "LOW", likelihood: "LOW" } });

    // Ownerless Risks the facilitator can't assign an owner to: on a closed System, and on a System they own.
    for (const [title, ownerId, evaluationClosedAt] of [["closed-system", owner.id, new Date()], ["own-system", facilitator.id, null]] as const) {
      const other = await prisma.system.create({ data: { name: `Test Case Desk ${title} ${suffix}`, ownerId, evaluationClosedAt } });
      systemIds.push(other.id);
      await prisma.risk.create({ data: { systemId: other.id, title: `${title} ${suffix}`, description: "d", severity: "LOW", likelihood: "LOW" } });
    }

    const audit = async (title: string, createdById: string, status: "DRAFT" | "LAUNCHED") => {
      const row = await prisma.internalAudit.create({ data: { title: `Test Case Desk ${title} ${suffix}`, createdById, status, dueDate: new Date("2030-01-01") } });
      auditIds.push(row.id);
      return row.id;
    };
    ownDraftId = await audit("own draft", auditor.id, "DRAFT");
    otherDraftId = await audit("other draft", colleague.id, "DRAFT");
    launchedId = await audit("launched", auditor.id, "LAUNCHED");
  });

  afterAll(async () => {
    await prisma.internalAudit.deleteMany({ where: { id: { in: auditIds } } });
    await prisma.risk.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
  });

  it("counts open and accepted Risks without an owner, not closed or owned ones", async () => {
    const found = await prisma.risk.findMany({
      where: { AND: [await ownerlessRiskWhere(facilitator), { title: { endsWith: suffix } }, { NOT: { systemId: oneRiskSystemId } }] },
      select: { title: true },
    });
    expect(found.map((risk) => risk.title.split(" ")[0]).sort()).toEqual(["accepted", "open"]);
  });

  it("leaves out Risks on a closed System and on the facilitator's own", async () => {
    const found = await prisma.risk.findMany({
      where: { AND: [await ownerlessRiskWhere(facilitator), { title: { in: [`closed-system ${suffix}`, `own-system ${suffix}`] } }] },
      select: { title: true },
    });
    expect(found).toEqual([]);
  });

  it("gives a Risk Facilitator one row for them, which roleView does not have", async () => {
    const tasks = await caseDeskExtraTasks(facilitator);
    expect(tasks).toHaveLength(1);
    expect(tasks[0]).toMatchObject({ id: "risks-without-owner", href: "/risks", lane: "you", status: "No owner" });
    expect(tasks[0].title).toMatch(/^\d+ Risks have no owner$/);
    expect((await roleView(facilitator)).tasks.map((task) => task.id)).not.toContain("risks-without-owner");
  });

  it("has no Risk row when there is none, and says one in the singular", async () => {
    vi.mocked(visibleSystemsWhere).mockResolvedValueOnce({ id: { in: [] } });
    expect(await caseDeskExtraTasks(facilitator)).toEqual([]);
    vi.mocked(visibleSystemsWhere).mockResolvedValueOnce({ id: oneRiskSystemId });
    expect((await caseDeskExtraTasks(facilitator))[0].title).toBe("1 Risk has no owner");
  });

  it("gives an Internal Auditor every draft audit, once, as their move", async () => {
    const view = await caseDeskView(auditor);
    const rows = (id: string) => view.tasks.filter((task) => task.id === `${id}:audit`);

    expect(rows(ownDraftId)).toEqual([expect.objectContaining({ lane: "you", status: "Draft", subtitle: "Created by you", action: "Continue draft", href: `/internal-audits/${ownDraftId}` })]);
    expect(rows(otherDraftId)).toEqual([expect.objectContaining({ lane: "you", subtitle: "Created by Test Case Desk colleague" })]);
    expect(rows(launchedId).filter((task) => task.status === "Draft")).toEqual([]);
  });

  it("leaves roleView with the auditor's own draft only, in Coming up", async () => {
    const tasks = (await roleView(auditor)).tasks;
    expect(tasks.find((task) => task.id === `${ownDraftId}:audit`)?.lane).toBe("soon");
    expect(tasks.map((task) => task.id)).not.toContain(`${otherDraftId}:audit`);
  });

  it.each(["SYSTEM_OWNER", "ADMIN", "VIEWER", "RISK_OWNER"] as const)("adds nothing for a %s", async (role) => {
    expect(await caseDeskExtraTasks({ id: owner.id, role })).toEqual([]);
  });
});
