// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { requestAs } from "@/test/provider-fixtures";
import { loadOscalPackage, OSCAL_APP_NS } from "@/lib/oscal/package-builder";
import { packageExtensibleValueNotes, validateOscalPackage, type OscalPackage } from "@/lib/oscal/validate";
import { POST as postClose } from "@/app/api/internal-audits/[id]/close/route";
import { POST as postEvaluation } from "@/app/api/check-ups/[id]/evaluation/route";
import { launchInternalAudit } from "@/lib/check-ups";
import { createDueRecurringRuns, createRecurringTemplate } from "@/lib/recurring-audits";

/**
 * The Assessment Plan of a run of a Recurring Internal Audit carries `timing.at-frequency` (#475), against real Postgres. A run is made
 * by the schedule from a template, launched, answered, evaluated and closed through the ordinary routes, so it is the real path; the
 * package still validates with zero errors, and an ad-hoc audit keeps its date range.
 */

type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) }) as never;

describe("Assessment Plan of a recurring run (#475)", { timeout: 120_000 }, () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let templateId = "";
  let runId = "";
  const admin = () => ({ id: s.roleUser.ADMIN, role: "ADMIN" as const });

  beforeAll(async () => {
    s = await createCheckUpScenario("475c", { systemControls: 1, organizationControls: 0 });
    const auditor = s.roleUser.INTERNAL_AUDITOR;
    // The scenario's own audit stays launched and untouched: the run is a second audit on the same System.
    templateId = await createRecurringTemplate(
      { title: `Test 475c Quarterly ${s.suffix}`, frequency: "QUARTERLY", dueAfterDays: 20, filter: { frameworkId: s.frameworkId }, controls: [{ controlId: s.systemControls[0].id }] },
      auditor,
    );
    await createDueRecurringRuns(new Date(), { createdByIds: [auditor] });
    runId = (await prisma.internalAudit.findFirstOrThrow({ where: { recurringTemplateId: templateId } })).id;
    await launchInternalAudit(runId, auditor);
    const checkUp = await prisma.checkUp.findFirstOrThrow({ where: { internalAuditId: runId, systemId: s.systemId } });
    await s.answer(checkUp.id, s.systemOwner);
    const evaluated = await postEvaluation(requestAs(`/api/check-ups/${checkUp.id}/evaluation`, auditor, "POST", { outcome: "CONFORMING" }), idCtx(checkUp.id));
    expect(evaluated.status).toBe(201);
    const closed = await postClose(requestAs(`/api/internal-audits/${runId}/close`, auditor, "POST"), idCtx(runId));
    expect(closed.status).toBe(200);
  });

  afterAll(async () => {
    await prisma.oscalRelease.deleteMany({ where: { system: { name: { endsWith: s.suffix } } } });
    await prisma.recurringInternalAudit.deleteMany({ where: { id: templateId } });
    await s.cleanup();
  }, 60_000);

  it("the run's task is timed by its frequency, still validates with zero errors, and closing it made the release", async () => {
    const result = await loadOscalPackage(s.systemId, admin());
    if (result.kind !== "ok" || !("assessmentPlan" in result.pkg)) throw new Error("expected a package with an Assessment Plan");
    const pkg = result.pkg as OscalPackage & { assessmentPlan: Doc };
    const task = pkg.assessmentPlan["assessment-plan"].tasks[0] as Doc;
    expect(task.timing).toEqual({ "at-frequency": { period: 3, unit: "months" } });
    expect(task.timing["within-date-range"]).toBeUndefined();
    expect(task.props).toContainEqual({ name: "recurring-period-start", ns: OSCAL_APP_NS, value: expect.stringMatching(/^\d{4}-\d{2}-01$/) });
    expect(task.props.some((p: Doc) => p.name === "internal-audit-due-date")).toBe(true);
    expect(validateOscalPackage(pkg)).toEqual([]);
    expect(packageExtensibleValueNotes(pkg)).toEqual([]);
    expect(await prisma.oscalRelease.count({ where: { systemId: s.systemId, internalAuditId: runId } })).toBeGreaterThan(0);
  });
});
