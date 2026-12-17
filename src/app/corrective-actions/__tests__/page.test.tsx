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

import CorrectiveActionQueuePage from "../page";

/**
 * The queue page (#595) as static markup: who sees which actions, what the selected action opens, and that an action the user can't
 * read is nowhere in the HTML, not even when its id is asked for. Fixtures only.
 */
describe("the Corrective Action queue page (#595)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let bso: string;
  const ids: Record<string, string> = {};
  const codes: Record<string, string> = {};
  const created: string[] = [];
  const GOOD = { description: "Enabled the control end to end", references: [{ url: "https://example.com/proof", note: "build 42" }] };
  const page = async (userId: string | null, selected?: string) => {
    acting.userId = userId;
    return renderToStaticMarkup(await CorrectiveActionQueuePage({ searchParams: Promise.resolve(selected ? { action: selected } : {}) } as never));
  };

  beforeAll(async () => {
    s = await createCheckUpScenario("595-page", { systemControls: 3, organizationControls: 1 });
    bso = (await prisma.user.create({ data: { email: `test-595-page-bso-${s.suffix}@example.com`, name: "Test 595 page bso", role: "VIEWER" } })).id;
    await prisma.system.update({ where: { id: s.systemId }, data: { businessSystemOwnerId: bso } });
    const auditor = { id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as const };
    const systemCheckUps = s.checkUps.filter((c) => c.target.kind === "system");
    const orgCheckUps = s.checkUps.filter((c) => c.target.kind === "organization");
    const plan: [string, (typeof s.checkUps)[number], string | null][] = [
      ["submitted", systemCheckUps[0], bso],
      ["open", systemCheckUps[1], bso],
      ["unassigned", systemCheckUps[2], null],
      ["org", orgCheckUps[0], s.roleUser.VIEWER],
    ];
    for (const [key, checkUp, assigneeId] of plan) {
      await s.answer(checkUp.id, checkUp.target.kind === "system" ? s.systemOwner : s.controlOwner);
      await evaluateCheckUp(checkUp.id, auditor, { outcome: "NONCONFORMITY", comment: `Finding of ${key}` });
      const row = await prisma.correctiveAction.update({ where: { checkUpId: checkUp.id }, data: { assigneeId, dueDate: new Date(Date.now() + 5 * 86_400_000) } });
      created.push(row.id);
      ids[key] = row.id;
      codes[key] = checkUp.control.code;
    }
    await submitRevision(ids.submitted, { id: bso, role: "VIEWER" }, GOOD);
  });
  afterAll(async () => {
    await prisma.system.update({ where: { id: s.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-595-page-" } } });
  });

  it("asks for an acting user first", async () => {
    expect(await page(null)).toContain("Pick a user to act as first");
  });

  it("shows an Internal Auditor every action, in its lanes, with the forms of the selected one in the panel", async () => {
    const html = await page(s.roleUser.INTERNAL_AUDITOR);
    for (const key of Object.keys(codes)) expect(html).toContain(codes[key]);
    for (const lane of ["To verify", "Needs the audit team", "With the assignee", "Paused", "Verified"]) expect(html).toContain(lane);
    expect(html).toContain("All actions, the audit team first");
    expect(html).toContain(s.auditTitle);
    expect(html).not.toContain("Only actions on targets you can open");
    expect(html).toContain("Pick an action from the queue");
    expect(html).toContain(`href="/corrective-actions?action=${ids.open}"`);

    const decide = await page(s.roleUser.INTERNAL_AUDITOR, ids.submitted);
    expect(decide).toContain('aria-label="Decide revision"');
    expect(decide).toContain('aria-label="Assignment"');
    expect(decide).toContain("Revision 1");
    expect(decide).toContain(`href="/check-ups/`);
    expect(decide).toMatch(new RegExp(`<a[^>]*aria-current="true"[^>]*href="/corrective-actions\\?action=${ids.submitted}"|<a[^>]*href="/corrective-actions\\?action=${ids.submitted}"[^>]*aria-current="true"`));
  });

  it("shows an assignee only their actions, with the sub-title, and nothing that names another", async () => {
    const html = await page(bso);
    expect(html).toContain("Only actions on targets you can open");
    expect(html).not.toContain(s.auditTitle);
    expect(html).toContain(codes.submitted);
    expect(html).toContain(codes.open);
    for (const key of ["unassigned", "org"]) {
      expect(html).not.toContain(codes[key]);
      expect(html).not.toContain(ids[key]);
    }
    // Their own, opened: the submit form (the Open one) and no forms of the audit team.
    const open = await page(bso, ids.open);
    expect(open).toContain('aria-label="Submit a revision"');
    expect(open).not.toContain('aria-label="Assignment"');
    expect(open).not.toContain('aria-label="Decide revision"');
    expect(open).not.toContain("/internal-audits/");
    expect(open).not.toContain("/check-ups/");
  });

  it("opens nothing, and says nothing, for an action the user can't read, however its id is asked for", async () => {
    const asked = await page(bso, ids.unassigned);
    expect(asked).toContain("Pick an action from the queue");
    expect(asked).not.toContain(ids.unassigned);
    expect(asked).not.toContain(codes.unassigned);
    expect(asked).not.toContain("Finding of unassigned");
    const missing = await page(bso, "no-such-action");
    expect(missing).toContain("Pick an action from the queue");
  });

  it("gives a user who can read none an empty state, not an error", async () => {
    for (const userId of [s.roleUser.ADMIN, s.roleUser.REVIEWER]) {
      const html = await page(userId);
      expect(html).toContain("No Corrective Actions on targets you can open");
      for (const key of Object.keys(codes)) expect(html).not.toContain(codes[key]);
      const asked = await page(userId, ids.open);
      expect(asked).toContain("No Corrective Actions on targets you can open");
      expect(asked).not.toContain("Revision history");
    }
  });

  it("lets the target owner follow, read-only", async () => {
    const owner = await page(s.systemOwner, ids.submitted);
    for (const key of ["submitted", "open", "unassigned"]) expect(owner).toContain(codes[key]);
    expect(owner).not.toContain(codes.org);
    expect(owner).not.toContain(s.auditTitle);
    expect(owner).toContain("You follow this action");
    expect(owner).not.toContain('aria-label="Assignment"');
    expect(owner).not.toContain('aria-label="Decide revision"');
  });

  it("shows a paused action in the Paused lane, read-only with no forms, and the forms again once the System is reopened", async () => {
    await prisma.system.update({ where: { id: s.systemId }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
    try {
      const paused = await page(s.roleUser.INTERNAL_AUDITOR, ids.open);
      expect(paused).toContain("Paused: the System is closed");
      expect(paused).not.toContain('aria-label="Assignment"');
      expect(paused).not.toContain('aria-label="Decide revision"');
      expect(paused).not.toContain('aria-label="Submit a revision"');
      expect(await page(bso, ids.open)).not.toContain('aria-label="Submit a revision"');
    } finally {
      await prisma.system.update({ where: { id: s.systemId }, data: { status: "DRAFT", evaluationClosedAt: null } });
    }
    expect(await page(s.roleUser.INTERNAL_AUDITOR, ids.open)).toContain('aria-label="Assignment"');
  });
});
