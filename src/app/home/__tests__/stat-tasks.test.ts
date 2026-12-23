import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { OnboardingStatus, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { raiseQuery, NAMED } from "@/lib/assessment-queries";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { roleView, type RoleView } from "../role-view";

/** The tasks a pressed stat card lists (#696): those whose ids the figure carries, as many as the figure says. */
function cardTasks(view: RoleView, label: string) {
  const stat = view.stats.find((s) => s.label === label);
  if (!stat?.taskIds) throw new Error(`No filtering stat card "${label}"`);
  const ids = new Set(stat.taskIds);
  const tasks = view.tasks.filter((task) => ids.has(task.id));
  expect(tasks, label).toHaveLength(stat.value as number);
  return tasks;
}

/** A seeded database's mandatory Controls make a fixture System that left Draft "need assessment" too; CI's has none. */
const notUnassessed = (tasks: { id: string }[]) => tasks.map((t) => t.id).filter((id) => !id.endsWith(":needs-assessment"));

describe("roleView: a stat card carries exactly the tasks it counts (#696)", () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const userIds: string[] = [];
  const systemIds: string[] = [];
  let authorId: string;
  let unitId: string;
  let facetId: string;
  let controlId: string;
  let mandatoryId: string;

  async function makeUser(key: string, role: UserRole, extra: object = {}) {
    const user = await prisma.user.create({ data: { email: `test-stat-tasks-${key}-${suffix}@example.com`, name: `Test Stat Tasks ${key}`, role, ...extra } });
    userIds.push(user.id);
    return user;
  }

  async function makeSystem(ownerId: string, name: string, status: OnboardingStatus = "DRAFT", extra: object = {}) {
    const system = await prisma.system.create({ data: { name: `Test Stat Tasks ${name} ${suffix}`, ownerId, status, ...extra } });
    systemIds.push(system.id);
    return system;
  }

  async function reject(systemId: string) {
    const round = await prisma.reviewRound.create({ data: { systemId } });
    await prisma.approval.create({ data: { systemId, reviewRoundId: round.id, approverId: authorId, decision: "REJECTED" } });
  }

  const openRisk = (systemId: string, title: string, ownerId?: string) =>
    prisma.risk.create({ data: { systemId, title: `Test Stat Tasks ${title} ${suffix}`, description: "desc", likelihood: "LOW", severity: "LOW", ...(ownerId && { ownerId }) } });

  beforeAll(async () => {
    authorId = (await makeUser("author", "REVIEWER")).id;
    unitId = (await prisma.businessUnit.create({ data: { name: `Test Stat Tasks unit ${suffix}` } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: `Test Stat Tasks facet ${suffix}` } })).id;
    const base = { description: "desc", category: "Security" };
    controlId = (await prisma.control.create({ data: { ...base, code: `TEST-ST-${suffix}`, title: `Test stat tasks Control ${suffix}`, applicability: "ORGANIZATIONAL" } })).id;
    mandatoryId = (
      await prisma.control.create({
        data: { ...base, code: `TEST-ST-MAND-${suffix}`, title: `Test stat tasks mandatory Control ${suffix}`, applicability: "PER_SYSTEM", mandatory: true, deploymentFacets: { connect: [{ id: facetId }] } },
      })
    ).id;
    await mapControlsToBase([mandatoryId]);
  });

  afterAll(async () => {
    await cleanupFixtureRequirements(); // before the Controls, so no fixture base Requirement is left unmapped (#231)
    await prisma.risk.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.assessmentQuery.deleteMany({ where: { controlAssessment: { systemId: { in: systemIds } } } });
    await prisma.controlAssessment.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.approval.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.control.deleteMany({ where: { id: { in: [controlId, mandatoryId] } } });
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await prisma.businessUnit.deleteMany({ where: { id: unitId } });
  });

  it("System Owner: 'Needing attention' leaves out the Systems in review", async () => {
    const owner = await makeUser("system-owner", "SYSTEM_OWNER");
    const rejected = await makeSystem(owner.id, "rejected");
    await reject(rejected.id);
    const inReview = await Promise.all([makeSystem(owner.id, "review one", "IN_REVIEW"), makeSystem(owner.id, "review two", "IN_REVIEW")]);

    const view = await roleView(owner);

    expect(view.tasks.map((t) => t.id)).toEqual(expect.arrayContaining(inReview.map((s) => `${s.id}:in-review`)));
    expect(notUnassessed(cardTasks(view, "Needing attention"))).toEqual([`${rejected.id}:rejected`]);
    expect(cardTasks(view, "Needing attention").map((t) => t.id).filter((id) => id.endsWith(":in-review"))).toEqual([]);
    expect(cardTasks(view, "Open questions")).toEqual([]);
  });

  it("counts and lists one task for a System with both Controls to assess and stale Assessments", async () => {
    const owner = await makeUser("two-reasons", "SYSTEM_OWNER");
    const system = await makeSystem(owner.id, "two reasons", "ONBOARDED", { deploymentFacets: { connect: [{ id: facetId }] } });
    // The unmapped Control applies to no System, so its Assessment is stale.
    await prisma.controlAssessment.create({ data: { systemId: system.id, controlId, status: "FULFILLED", assessedById: owner.id } });

    const view = await roleView(owner);

    const tasks = cardTasks(view, "Needing attention");
    expect(tasks).toEqual([expect.objectContaining({ id: `${system.id}:needs-assessment`, status: "Needs assessment" })]);
    expect(tasks[0].subtitle).toMatch(/need(s)? assessment · stale Assessments$/);
    expect(view.tasks.filter((t) => t.id.startsWith(system.id))).toHaveLength(1);
  });

  it("Admin who owns a System and has reviews to decide: the owner cards leave the reviews out", async () => {
    const admin = await makeUser("admin", "ADMIN");
    const own = await makeSystem(admin.id, "admin owned");
    await reject(own.id);
    await prisma.controlAssessment.create({ data: { systemId: own.id, controlId, status: "FULFILLED" } });
    const query = await raiseQuery(own, controlId, authorId, "Please explain", NAMED);
    const other = await makeUser("admin-other", "SYSTEM_OWNER");
    const toDecide = await makeSystem(other.id, "to decide", "IN_REVIEW");

    const view = await roleView(admin);

    expect(view.tasks.find((t) => t.id === toDecide.id)).toMatchObject({ kind: "System", status: "Awaiting review" });
    expect(cardTasks(view, "Your Systems needing attention").map((t) => t.id)).toEqual([`${own.id}:rejected`]);
    expect(cardTasks(view, "Open questions").map((t) => t.id)).toEqual([query.id]);
  });

  it("Reviewer: 'Awaiting review' lists the reviews, not their own rejected or in-review System", async () => {
    const reviewer = await makeUser("reviewer", "REVIEWER");
    const rejected = await makeSystem(reviewer.id, "reviewer rejected");
    await reject(rejected.id);
    const ownInReview = await makeSystem(reviewer.id, "reviewer own review", "IN_REVIEW");
    const other = await makeUser("reviewer-other", "SYSTEM_OWNER");
    const toDecide = await makeSystem(other.id, "for the reviewer", "IN_REVIEW");

    const view = await roleView(reviewer);

    const awaiting = cardTasks(view, "Awaiting review").map((t) => t.id);
    expect(awaiting).toContain(toDecide.id);
    expect(awaiting).not.toContain(`${rejected.id}:rejected`);
    expect(awaiting).not.toContain(`${ownInReview.id}:in-review`);
    expect(notUnassessed(cardTasks(view, "Your Systems needing attention"))).toEqual([`${rejected.id}:rejected`]);
    expect(cardTasks(view, "Open questions").every((t) => t.kind === "Query")).toBe(true);
  });

  it("Risk Owner: 'Open risks' lists every Open Risk once, their own included", async () => {
    const riskOwner = await makeUser("risk-owner", "RISK_OWNER");
    const other = await makeUser("risk-system-owner", "SYSTEM_OWNER");
    const system = await makeSystem(other.id, "risks");
    const [own, someoneElses] = await Promise.all([openRisk(system.id, "own", riskOwner.id), openRisk(system.id, "other")]);

    const view = await roleView(riskOwner);

    const risks = cardTasks(view, "Open risks");
    expect(risks.map((t) => t.id)).toEqual(expect.arrayContaining([own.id, someoneElses.id]));
    expect(risks.every((t) => t.kind === "Risk")).toBe(true);
    expect(cardTasks(view, "Open questions").every((t) => t.kind === "Query")).toBe(true);
  });

  it("marks the Risks a Risk Owner owns, and marks none for another role (#699)", async () => {
    const riskOwner = await makeUser("own-risk-owner", "RISK_OWNER");
    const admin = await makeUser("own-admin", "ADMIN");
    const system = await makeSystem(admin.id, "own risks");
    const own = await openRisk(system.id, "mine", riskOwner.id);
    const adminsOwn = await openRisk(system.id, "admin's", admin.id);

    const marked = (await roleView(riskOwner)).tasks.filter((t) => t.ownRisk).map((t) => t.id);

    expect(marked).toEqual([own.id]);
    const adminTasks = (await roleView(admin)).tasks;
    expect(adminTasks.map((t) => t.id)).toContain(adminsOwn.id);
    expect(adminTasks.filter((t) => t.ownRisk)).toEqual([]);
  });

  it("Business Risk Owner: 'Open risks in scope' leaves out a Risk they own outside the scope", async () => {
    const owner = await makeUser("bro", "BUSINESS_RISK_OWNER", { businessUnitScopes: { connect: [{ id: unitId }] } });
    const other = await makeUser("bro-system-owner", "SYSTEM_OWNER");
    const inScope = await makeSystem(other.id, "in scope", "DRAFT", { businessUnits: { connect: [{ id: unitId }] } });
    const outside = await makeSystem(other.id, "outside scope");
    const counted = await openRisk(inScope.id, "in scope");
    // Seen by a Business Risk Owner only through their own System, so the Risk is theirs and outside the portfolio.
    const ownSystem = await makeSystem(owner.id, "own outside scope");
    const uncounted = await openRisk(ownSystem.id, "own outside", owner.id);
    await openRisk(outside.id, "not theirs");

    const view = await roleView(owner);

    expect(view.tasks.map((t) => t.id)).toContain(uncounted.id);
    expect(cardTasks(view, "Open risks in scope").map((t) => t.id)).toEqual([counted.id]);
  });
});
