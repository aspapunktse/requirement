import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { submitRevision } from "@/lib/corrective-action-revisions";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));

import CorrectiveActionPage from "../page";
import CheckUpPage from "@/app/check-ups/[id]/page";

/** The Corrective Action page: who sees what, and the paused state of a closed System (#589), as static markup. Fixtures only. */
describe("Corrective Action page visibility and pause (#589)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let bso: string;
  let systemActionId: string;
  let orgActionId: string;
  let systemCheckUpId: string;
  let riskTitle: string;
  const created: string[] = [];
  const page = async (userId: string, id: string) => {
    acting.userId = userId;
    return renderToStaticMarkup(await CorrectiveActionPage({ params: Promise.resolve({ id }) } as never));
  };
  const checkUpPage = async (userId: string, id: string) => {
    acting.userId = userId;
    return renderToStaticMarkup(await CheckUpPage({ params: Promise.resolve({ id }) } as never));
  };
  const GOOD = { description: "Enabled the control end to end", references: [{ url: "https://example.com/proof", note: "build 42" }] };

  beforeAll(async () => {
    s = await createCheckUpScenario("589-page", { systemControls: 1, organizationControls: 1 });
    bso = (await prisma.user.create({ data: { email: `test-589-page-bso-${s.suffix}@example.com`, name: "Test 589 page bso", role: "VIEWER" } })).id;
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
    const auditor = { id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as const };
    for (const checkUp of s.checkUps) {
      await s.answer(checkUp.id, checkUp.target.kind === "system" ? s.systemOwner : s.controlOwner);
      await evaluateCheckUp(checkUp.id, auditor, { outcome: "NONCONFORMITY", comment: "Broken in a way only the finding explains" });
      const row = await prisma.correctiveAction.update({
        where: { checkUpId: checkUp.id },
        data: { assigneeId: checkUp.target.kind === "system" ? bso : s.roleUser.VIEWER, dueDate: new Date(Date.now() + 5 * 86_400_000) },
      });
      created.push(row.id);
      if (checkUp.target.kind === "system") {
        systemActionId = row.id;
        systemCheckUpId = checkUp.id;
      } else orgActionId = row.id;
    }
    riskTitle = (await prisma.risk.findFirstOrThrow({ where: { checkUpId: systemCheckUpId } })).title;
  });
  afterAll(async () => {
    await prisma.system.update({ where: { id: s.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-589-page-" } } });
  });

  it("gives a delegated assignee the finding, the history and the evidence, and no link to the Check-up, the audit or the Risk", async () => {
    await submitRevision(systemActionId, { id: bso, role: "VIEWER" }, GOOD);
    for (const [userId, id] of [[bso, systemActionId], [s.roleUser.VIEWER, orgActionId]] as const) {
      const html = await page(userId, id);
      expect(html).toContain("Corrective Action:");
      expect(html).toContain("Broken in a way only the finding explains");
      expect(html).toContain('aria-label="Revision history"');
      expect(html).not.toContain("/check-ups/");
      expect(html).not.toContain("/internal-audits/");
      expect(html).not.toContain('aria-label="Risk"');
      expect(html).not.toContain("/systems/");
      expect(html).not.toContain("/risks/");
      expect(html).not.toContain(s.auditTitle);
    }
    const withEvidence = await page(bso, systemActionId);
    expect(withEvidence).toContain('href="https://example.com/proof"');
    expect(withEvidence).toContain("build 42");
    // The Internal Auditor reaches all of them, as before.
    const audit = await page(s.roleUser.INTERNAL_AUDITOR, systemActionId);
    expect(audit).toContain(`/check-ups/${systemCheckUpId}`);
    expect(audit).toContain(`/internal-audits/${s.auditId}`);
    expect(audit).toContain('aria-label="Risk"');
    expect(audit).toContain(riskTitle);
  });

  it("keeps the Check-up, the Risk and the audit refused to the delegated assignee: assignment grants no access", async () => {
    expect(await checkUpPage(bso, systemCheckUpId)).toContain("not available to you");
    expect(await checkUpPage(s.roleUser.VIEWER, systemCheckUpId)).toContain("not available to you");
  });

  it("lets the target owner follow it read-only, with a link to the Check-up they already read and none to the audit or the Risk", async () => {
    const html = await page(s.systemOwner, systemActionId);
    expect(html).toContain("You follow this action");
    expect(html).toContain(`/check-ups/${systemCheckUpId}`);
    expect(html).not.toContain("/internal-audits/");
    expect(html).not.toContain('aria-label="Risk"');
    expect(html).not.toContain('aria-label="Submit a revision"');
    expect(html).not.toContain('aria-label="Assignment"');
    expect(html).not.toContain('aria-label="Decide revision"');
    expect(html).toContain("Revision 1");
    // The Organization finding's target owner is its Control Owner.
    const org = await page(s.controlOwner, orgActionId);
    expect(org).toContain("You follow this action");
    expect(org).not.toContain('aria-label="Submit a revision"');
  });

  it("refuses everyone else, a former assignee included, without saying the action exists", async () => {
    for (const userId of [s.roleUser.ADMIN, s.roleUser.REVIEWER, s.roleUser.COMPLIANCE_MANAGER, s.roleUser.RISK_OWNER]) {
      expect(await page(userId, systemActionId)).toContain("This Corrective Action is not available to you");
    }
    await prisma.correctiveAction.update({ where: { id: orgActionId }, data: { assigneeId: s.roleUser.COMPLIANCE_MANAGER } });
    expect(await page(s.roleUser.VIEWER, orgActionId)).toContain("not available to you");
    expect(await page(s.roleUser.COMPLIANCE_MANAGER, orgActionId)).toContain("Corrective Action:");
  });

  it("shows a paused action read-only with the history kept, and the forms again once the System is reopened", async () => {
    const open = await page(s.roleUser.INTERNAL_AUDITOR, systemActionId);
    expect(open).toContain('aria-label="Decide revision"');
    expect(open).toContain('aria-label="Assignment"');
    expect(open).not.toContain("Paused: the System is closed");

    await prisma.system.update({ where: { id: s.systemId }, data: { status: "NOT_SELECTED", evaluationClosedAt: new Date() } });
    try {
      for (const userId of [s.roleUser.INTERNAL_AUDITOR, bso, s.systemOwner]) {
        const html = await page(userId, systemActionId);
        expect(html).toContain("Paused: the System is closed");
        expect(html).not.toContain('aria-label="Decide revision"');
        expect(html).not.toContain('aria-label="Assignment"');
        expect(html).not.toContain('aria-label="Submit a revision"');
        expect(html).toContain("Revision 1");
        expect(html).toContain(GOOD.description);
        expect(html).toContain("Awaiting verification");
      }
      expect(await page(s.roleUser.ADMIN, systemActionId)).toContain("not available to you");
      // An Organization action on the same closed System is not paused.
      expect(await page(s.roleUser.INTERNAL_AUDITOR, orgActionId)).not.toContain("Paused");
    } finally {
      await prisma.system.update({ where: { id: s.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    }
    const resumed = await page(s.roleUser.INTERNAL_AUDITOR, systemActionId);
    expect(resumed).toContain('aria-label="Decide revision"');
    expect(resumed).not.toContain("Paused");
  });
});
