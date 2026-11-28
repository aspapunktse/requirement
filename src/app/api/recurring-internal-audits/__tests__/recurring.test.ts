import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { requestAs } from "@/test/provider-fixtures";
import { createDueRecurringRuns, createRunInTransaction } from "@/lib/recurring-audits";
import { getInternalAudit } from "@/lib/internal-audits";
import { loadInternalAuditList } from "@/lib/internal-audit-list";
import { launchInternalAudit } from "@/lib/check-ups";
import { GET as listTemplates, POST as createTemplate } from "../route";
import { DELETE as deleteTemplate, GET as getTemplate, PATCH as patchTemplate } from "../[id]/route";

/**
 * Recurring Internal Audits (#475) against real Postgres. Fixtures only (`Test 475...`): one fixture Framework that only the
 * fixture Systems have in scope, so a template's Framework filter matches exactly them. The scenario also makes one ordinary
 * launched audit, which proves a template leaves ad-hoc audits alone. Every template here is found through the scenario's Internal Auditor.
 */

const ctx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;
const READING: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "RISK_OWNER", "INTERNAL_AUDITOR"];

describe("Recurring Internal Audits (#475)", { timeout: 120_000 }, () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let other: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let auditor: string;
  const as = (role: UserRole, method: string, url: string, body?: unknown) => requestAs(url, s.roleUser[role], method, body);
  const NOV = new Date("2026-11-28T10:00:00Z");
  const DEC = new Date("2026-12-02T10:00:00Z"); // the next month
  // Only this file's templates, since other files' share the database.
  const runDue = (now: Date) => createDueRecurringRuns(now, { createdByIds: [auditor] });
  const q = (...texts: string[]) => texts.map((text) => ({ text }));

  const body = (over: Record<string, unknown> = {}) => ({
    title: `Test 475 Access review ${s.suffix}`,
    frequency: "MONTHLY",
    dueAfterDays: 14,
    filter: { frameworkId: s.frameworkId },
    controls: [{ controlId: s.systemControls[0].id, questions: q("Is access reviewed?", "Who signs it off?") }],
    ...over,
  });

  async function newTemplate(over: Record<string, unknown> = {}) {
    const response = await createTemplate(as("INTERNAL_AUDITOR", "POST", "/api/recurring-internal-audits", body(over)));
    expect(response.status).toBe(201);
    return (await response.json()).template as { id: string };
  }
  const runsOf = (templateId: string) => prisma.internalAudit.findMany({ where: { recurringTemplateId: templateId }, orderBy: { periodStart: "asc" } });
  const events = (action: "RECURRING_AUDIT_TEMPLATE_CHANGED" | "RECURRING_AUDIT_RUN_CREATED") =>
    prisma.changeEvent.findMany({ where: { action, detail: { contains: s.suffix } }, orderBy: { createdAt: "asc" } });

  beforeAll(async () => {
    s = await createCheckUpScenario("475a", { systemControls: 2, organizationControls: 0, extraSystems: 1 });
    other = await createCheckUpScenario("475b", { systemControls: 1, organizationControls: 0 });
    auditor = s.roleUser.INTERNAL_AUDITOR;
  });

  afterAll(async () => {
    await prisma.recurringInternalAudit.deleteMany({ where: { createdById: { in: [auditor, other.roleUser.INTERNAL_AUDITOR] } } });
    await other.cleanup();
    await s.cleanup();
  });

  describe("who may manage templates", () => {
    it("refuses every role but the Internal Auditor on create, change and delete, and changes nothing", async () => {
      const template = await newTemplate({ title: `Test 475 Guarded ${s.suffix}` });
      const before = JSON.stringify(await prisma.recurringInternalAudit.findMany({ orderBy: { id: "asc" } }));
      const eventsBefore = (await events("RECURRING_AUDIT_TEMPLATE_CHANGED")).length;
      const roles = ["ADMIN", "COMPLIANCE_MANAGER", "RISK_OWNER", "SYSTEM_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER"] as UserRole[];
      for (const role of roles) {
        expect((await createTemplate(as(role, "POST", "/api/recurring-internal-audits", body()))).status).toBe(403);
        expect((await patchTemplate(as(role, "PATCH", `/api/recurring-internal-audits/${template.id}`, { title: "x" }), ctx(template.id))).status).toBe(403);
        expect((await deleteTemplate(as(role, "DELETE", `/api/recurring-internal-audits/${template.id}`), ctx(template.id))).status).toBe(403);
      }
      const anonymous = await createTemplate(requestAs("/api/recurring-internal-audits", null, "POST", body()));
      expect(anonymous.status).toBe(401);
      expect(JSON.stringify(await prisma.recurringInternalAudit.findMany({ orderBy: { id: "asc" } }))).toBe(before);
      expect((await events("RECURRING_AUDIT_TEMPLATE_CHANGED")).length).toBe(eventsBefore);
    });

    it("lets the roles that read Internal Audits read templates, and no one else", async () => {
      const template = await newTemplate({ title: `Test 475 Readable ${s.suffix}` });
      for (const role of READING) {
        const list = await listTemplates(as(role, "GET", "/api/recurring-internal-audits"));
        expect(list.status).toBe(200);
        expect((await list.json()).templates.some((t: { id: string }) => t.id === template.id)).toBe(true);
        expect((await getTemplate(as(role, "GET", `/api/recurring-internal-audits/${template.id}`), ctx(template.id))).status).toBe(200);
      }
      for (const role of ["SYSTEM_OWNER", "REVIEWER", "VIEWER"] as UserRole[]) {
        expect((await listTemplates(as(role, "GET", "/api/recurring-internal-audits"))).status).toBe(403);
      }
    });
  });

  describe("creating and validating a template", () => {
    it("refuses an invalid body and writes nothing", async () => {
      const count = () => prisma.recurringInternalAudit.count();
      const before = await count();
      const post = (b: unknown) => createTemplate(as("INTERNAL_AUDITOR", "POST", "/api/recurring-internal-audits", b));
      expect((await post(body({ title: " " }))).status).toBe(400);
      expect((await post(body({ controls: [] }))).status).toBe(400);
      expect((await post(body({ frequency: "WEEKLY" }))).status).toBe(400);
      expect((await post(body({ frequency: undefined }))).status).toBe(400);
      expect((await post(body({ dueAfterDays: 0 }))).status).toBe(400);
      expect((await post(body({ filter: { status: "NOPE" } }))).status).toBe(400);
      expect((await post(body({ filter: { frameworkId: "missing" } }))).status).toBe(400);
      expect((await post(body({ controls: [{ controlId: "missing" }] }))).status).toBe(400);
      expect((await post(body({ controls: [{ controlId: s.systemControls[0].id, questions: [{ text: "  " }] }] }))).status).toBe(400);
      expect(await count()).toBe(before);
    });

    it("starts a Control without given questions from its Self-Assessment Question, and records a Change Event", async () => {
      const title = `Test 475 Defaults ${s.suffix}`;
      const response = await createTemplate(as("INTERNAL_AUDITOR", "POST", "/api/recurring-internal-audits", body({ title, controls: [{ controlId: s.systemControls[1].id }] })));
      const { template } = await response.json();
      expect(template.controls[0].questions).toEqual([{ text: `Is SYS2 in place?`, guidance: null }]);
      expect(template.filter).toEqual({ frameworkId: s.frameworkId });
      const created = (await events("RECURRING_AUDIT_TEMPLATE_CHANGED")).filter((e) => e.detail.includes(title));
      expect(created).toHaveLength(1);
      expect(created[0]).toMatchObject({ systemId: null, actorId: auditor });
    });
  });

  describe("the schedule", () => {
    it("makes a draft Internal Audit from the template: Controls, copied questions, the filter's Systems now, a due date, nothing launched", async () => {
      const template = await newTemplate({ title: `Test 475 Monthly ${s.suffix}` });
      const summary = await runDue(NOV);
      expect(summary.failed).toBe(0);
      const [run, ...rest] = await runsOf(template.id);
      expect(rest).toHaveLength(0);
      expect(run).toMatchObject({ status: "DRAFT", createdById: auditor, frequency: "MONTHLY", launchedAt: null, includeOrganization: false });
      expect(run.title).toBe(`Test 475 Monthly ${s.suffix} · November 2026`);
      expect(run.periodStart).toEqual(new Date("2026-11-01T00:00:00Z"));
      expect(run.dueDate).toEqual(new Date("2026-12-12T00:00:00Z"));
      const detail = (await getInternalAudit(run.id))!;
      expect(detail.controls.map((c) => c.questions)).toEqual([["Is access reviewed?", "Who signs it off?"]]);
      expect(detail.systems.map((x) => x.id).sort()).toEqual([s.systemId, ...s.extraSystemIds].sort());
      expect(detail.recurring).toMatchObject({ templateId: template.id, frequency: "MONTHLY", period: "November 2026", earlierRunOpen: false });
      expect(await prisma.checkUp.count({ where: { internalAuditId: run.id } })).toBe(0);
      const made = (await events("RECURRING_AUDIT_RUN_CREATED")).filter((e) => e.detail.includes("Test 475 Monthly"));
      expect(made).toHaveLength(1);
      expect(made[0]).toMatchObject({ systemId: null, actorId: "system" });
    });

    it("makes at most one run per template and period, whether the cron fires twice or at once", async () => {
      const template = await newTemplate({ title: `Test 475 Twice ${s.suffix}` });
      const [a, b] = await Promise.all([runDue(NOV), runDue(NOV)]);
      expect(a.failed + b.failed).toBe(0);
      expect(a.created + b.created).toBeGreaterThanOrEqual(1);
      expect(await runsOf(template.id)).toHaveLength(1);
      const again = await runDue(new Date("2026-11-30T23:00:00Z"));
      expect(again.created).toBe(0);
      expect(await runsOf(template.id)).toHaveLength(1);
      expect((await events("RECURRING_AUDIT_RUN_CREATED")).filter((e) => e.detail.includes("Test 475 Twice"))).toHaveLength(1);
      // The unique pair is the backstop: a second row for the same period is refused by the database.
      const [run] = await runsOf(template.id);
      await expect(
        prisma.internalAudit.create({
          data: { title: "dup", dueDate: run.dueDate, createdById: auditor, recurringTemplateId: template.id, periodStart: run.periodStart, frequency: "MONTHLY" },
        }),
      ).rejects.toMatchObject({ code: "P2002" });
    });

    it("a paused template makes no run, and resuming it does", async () => {
      const template = await newTemplate({ title: `Test 475 Paused ${s.suffix}`, active: false });
      await runDue(NOV);
      expect(await runsOf(template.id)).toHaveLength(0);
      const resumed = await patchTemplate(as("INTERNAL_AUDITOR", "PATCH", `/api/recurring-internal-audits/${template.id}`, { active: true }), ctx(template.id));
      expect(resumed.status).toBe(200);
      await runDue(NOV);
      expect(await runsOf(template.id)).toHaveLength(1);
      expect((await events("RECURRING_AUDIT_TEMPLATE_CHANGED")).some((e) => e.detail.includes("Test 475 Paused") && e.detail.includes("resumed it"))).toBe(true);
    });

    it("skips, without failing, a template whose filter matches no System and that leaves out the Organization", async () => {
      const template = await newTemplate({ title: `Test 475 Empty ${s.suffix}`, filter: { frameworkId: other.frameworkId, status: "ONBOARDED" } });
      const summary = await runDue(NOV);
      expect(summary.failed).toBe(0);
      expect(summary.skipped).toBeGreaterThanOrEqual(1);
      expect(await runsOf(template.id)).toHaveLength(0);
    });

    it("re-evaluates the filter at each run: a System that joined is in the next run, not in the earlier one", async () => {
      const template = await newTemplate({ title: `Test 475 Joins ${s.suffix}` });
      await runDue(NOV);
      const joiner = await prisma.system.create({
        data: { name: `Test 475 Joiner System ${s.suffix}`, ownerId: s.systemOwner, frameworkScopes: { connect: [{ id: s.frameworkId }] } },
      });
      await runDue(DEC);
      const [nov, dec] = await runsOf(template.id);
      const systemsOf = async (id: string) => (await getInternalAudit(id))!.systems.map((x) => x.id);
      expect(await systemsOf(nov.id)).not.toContain(joiner.id);
      expect(await systemsOf(dec.id)).toContain(joiner.id);
    });

    it("an open run does not block the next one, but is flagged on the template and on the later run", async () => {
      const template = await newTemplate({ title: `Test 475 Flag ${s.suffix}` });
      await runDue(NOV);
      await runDue(DEC);
      const [nov, dec] = await runsOf(template.id);
      expect(dec.id).not.toBe(nov.id);
      expect((await getInternalAudit(nov.id))!.recurring!.earlierRunOpen).toBe(false);
      expect((await getInternalAudit(dec.id))!.recurring!.earlierRunOpen).toBe(true);
      const list = await loadInternalAuditList();
      expect(list.audits.find((a) => a.id === dec.id)!.recurring).toMatchObject({ earlierRunOpen: true, period: "December 2026" });
      const asApi = (await (await getTemplate(as("ADMIN", "GET", `/api/recurring-internal-audits/${template.id}`), ctx(template.id))).json()).template;
      expect(asApi.openRunCount).toBe(2);
      // Once the earlier run is closed the flag goes: close it directly (the close rules have their own tests).
      await prisma.internalAudit.update({ where: { id: nov.id }, data: { status: "CLOSED", closedAt: new Date(), closedById: auditor, launchedAt: new Date(), launchedById: auditor } });
      expect((await getInternalAudit(dec.id))!.recurring!.earlierRunOpen).toBe(false);
    });

    it("an ordinary audit of the scenario is left alone, and a run is an ordinary audit: it launches into Check-ups", async () => {
      const template = await newTemplate({ title: `Test 475 Launch ${s.suffix}`, filter: { frameworkId: s.frameworkId } });
      await runDue(NOV);
      const [run] = await runsOf(template.id);
      expect((await getInternalAudit(s.auditId))!.recurring).toBeNull();
      await launchInternalAudit(run.id, auditor, NOV);
      expect((await prisma.internalAudit.findUniqueOrThrow({ where: { id: run.id } })).status).toBe("LAUNCHED");
      expect(await prisma.checkUp.count({ where: { internalAuditId: run.id } })).toBe((await getInternalAudit(run.id))!.systems.length);
    });
  });

  describe("changing the template", () => {
    it("never changes a run already made: Controls, questions and frequency stay frozen; the next run takes the new ones", async () => {
      const template = await newTemplate({ title: `Test 475 Frozen ${s.suffix}` });
      await runDue(NOV);
      const [first] = await runsOf(template.id);
      // Everything of the run except the template's live title (a run shows which template it came from, by its current name).
      const snapshot = async () => {
        const detail = (await getInternalAudit(first.id))!;
        return JSON.stringify({ detail: { ...detail, recurring: { ...detail.recurring!, templateTitle: null } }, row: await prisma.internalAudit.findUniqueOrThrow({ where: { id: first.id } }) });
      };
      const frozen = await snapshot();

      const response = await patchTemplate(
        as("INTERNAL_AUDITOR", "PATCH", `/api/recurring-internal-audits/${template.id}`, {
          title: `Test 475 Frozen renamed ${s.suffix}`,
          frequency: "QUARTERLY",
          dueAfterDays: 90,
          controls: [
            { controlId: s.systemControls[0].id, questions: q("A new question?") },
            { controlId: s.systemControls[1].id },
          ],
        }),
        ctx(template.id),
      );
      expect(response.status).toBe(200);
      const changed = (await response.json()).template;
      expect(changed.frequency).toBe("QUARTERLY");
      expect(changed.controls.map((c: { questions: unknown[] }) => c.questions.length)).toEqual([1, 1]);
      expect(await snapshot()).toBe(frozen);

      await runDue(DEC);
      const runs = await runsOf(template.id);
      expect(runs).toHaveLength(2);
      const second = runs.find((run) => run.id !== first.id)!;
      expect(second.frequency).toBe("QUARTERLY");
      expect(second.title).toBe(`Test 475 Frozen renamed ${s.suffix} · 2026 Q4`);
      expect((await getInternalAudit(second.id))!.controls.map((c) => c.questions)).toEqual([["A new question?"], ["Is SYS2 in place?"]]);
      expect((await events("RECURRING_AUDIT_TEMPLATE_CHANGED")).some((e) => e.detail.includes("Test 475 Frozen") && e.detail.includes("frequency to quarterly"))).toBe(true);
    });

    it("keeps a Control's questions when the change leaves them out, and answers 404 for a missing template", async () => {
      const template = await newTemplate({ title: `Test 475 Keep ${s.suffix}` });
      const response = await patchTemplate(as("INTERNAL_AUDITOR", "PATCH", `/api/recurring-internal-audits/${template.id}`, { controls: [{ controlId: s.systemControls[0].id }] }), ctx(template.id));
      expect((await response.json()).template.controls[0].questions.map((x: { text: string }) => x.text)).toEqual(["Is access reviewed?", "Who signs it off?"]);
      expect((await patchTemplate(as("INTERNAL_AUDITOR", "PATCH", "/api/recurring-internal-audits/missing", { title: "x" }), ctx("missing"))).status).toBe(404);
    });

    it("deleting a template leaves its runs as ordinary Internal Audits", async () => {
      const template = await newTemplate({ title: `Test 475 Deleted ${s.suffix}` });
      await runDue(NOV);
      const [run] = await runsOf(template.id);
      expect((await deleteTemplate(as("INTERNAL_AUDITOR", "DELETE", `/api/recurring-internal-audits/${template.id}`), ctx(template.id))).status).toBe(204);
      const kept = await prisma.internalAudit.findUniqueOrThrow({ where: { id: run.id } });
      expect(kept.recurringTemplateId).toBeNull();
      expect(await prisma.recurringInternalAudit.count({ where: { id: template.id } })).toBe(0);
      expect((await deleteTemplate(as("INTERNAL_AUDITOR", "DELETE", `/api/recurring-internal-audits/${template.id}`), ctx(template.id))).status).toBe(404);
    });
  });

  it("makes no run, and writes nothing, when a transaction making one is rolled back", async () => {
    const template = await newTemplate({ title: `Test 475 Rollback ${s.suffix}` });
    const before = (await events("RECURRING_AUDIT_RUN_CREATED")).length;
    await expect(
      prisma.$transaction(async (tx) => {
        expect((await createRunInTransaction(tx, template.id, NOV)).outcome).toBe("created");
        throw new Error("rollback");
      }),
    ).rejects.toThrow("rollback");
    expect(await runsOf(template.id)).toHaveLength(0);
    expect((await events("RECURRING_AUDIT_RUN_CREATED")).length).toBe(before);
  });
});
