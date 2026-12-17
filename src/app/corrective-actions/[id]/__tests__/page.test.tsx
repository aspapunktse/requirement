import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { decideRevision, submitRevision } from "@/lib/corrective-action-revisions";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));

import CorrectiveActionPage from "../page";

/** The Corrective Action page through submission and verification (#588), as static markup. Fixtures only. */
describe("Corrective Action page (#588)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  const created: string[] = [];
  const auditor = () => ({ id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" as const });
  const page = async (userId: string, id: string) => {
    acting.userId = userId;
    return renderToStaticMarkup(await CorrectiveActionPage({ params: Promise.resolve({ id }) } as never));
  };
  const GOOD = { description: "Enabled the control end to end", references: [{ url: "https://example.com/proof", note: "build 42" }] };

  async function action(index: number) {
    const checkUp = s.checkUps.filter((c) => c.target.kind === "organization")[index];
    await s.answer(checkUp.id, s.controlOwner);
    await evaluateCheckUp(checkUp.id, auditor(), { outcome: "NONCONFORMITY", comment: "Broken" });
    const row = await prisma.correctiveAction.update({ where: { checkUpId: checkUp.id }, data: { assigneeId: s.roleUser.VIEWER, dueDate: new Date(Date.now() + 5 * 86_400_000) } });
    created.push(row.id);
    return row.id;
  }

  beforeAll(async () => {
    s = await createCheckUpScenario("588-page", { systemControls: 1, organizationControls: 4 });
  });
  afterAll(async () => {
    await prisma.correctiveAction.deleteMany({ where: { id: { in: created } } });
    await s.cleanup();
  });

  it("gives the assignee the submission form, then a waiting note, and the audit team the decision form", async () => {
    const id = await action(0);
    const assignee = s.roleUser.VIEWER;
    let html = await page(assignee, id);
    expect(html).toContain('aria-label="Submit a revision"');
    expect(html).not.toContain('aria-label="Decide revision"');
    expect(html).toContain("No revision has been submitted yet");
    expect(await page(s.roleUser.INTERNAL_AUDITOR, id)).not.toContain('aria-label="Submit a revision"');

    await submitRevision(id, { id: assignee, role: "VIEWER" }, GOOD);
    html = await page(assignee, id);
    expect(html).toContain("With the audit team");
    // The assignee gets the one neutral note, not the self-verification wording meant for an Internal Auditor.
    expect(html).toContain("Your revision 1 waits for an Internal Auditor to verify it");
    expect(html).not.toContain("You submitted this revision");
    expect(html).not.toContain("border-rg-danger");
    expect(html).not.toContain('aria-label="Submit a revision"');
    expect(html).toContain("Revision 1");
    expect(html).toContain(GOOD.description);
    expect(html).toContain('href="https://example.com/proof"');
    expect(html).toContain("build 42");
    expect(html).toContain("Waiting for an Internal Auditor");
    const audit = await page(s.roleUser.INTERNAL_AUDITOR, id);
    expect(audit).toContain('aria-label="Decide revision"');
    expect(audit).toContain("Verify revision 1");
    expect(audit).toContain("Awaiting verification");
    expect(await page(s.secondAuditor, id)).toContain('aria-label="Decide revision"');
    // Someone who can't read the action sees nothing of it.
    expect(await page(s.roleUser.ADMIN, id)).toContain("not available to you");
  });

  it("shows the reason of a return to the assignee, who can resubmit, and keeps the history", async () => {
    const id = await action(1);
    const assignee = s.roleUser.VIEWER;
    await submitRevision(id, { id: assignee, role: "VIEWER" }, GOOD);
    const [revision] = await prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: id } });
    await decideRevision(id, revision.id, auditor(), "RETURNED", "The proof link is private");
    const html = await page(assignee, id);
    expect(html).toContain("Returned by");
    expect(html).toContain("The proof link is private");
    expect(html).toContain('aria-label="Submit a revision"');
    expect(html).toContain("Resubmit for verification");
    expect(html).toContain("Returned</b> by Test 588-page");
    expect(await page(s.roleUser.INTERNAL_AUDITOR, id)).not.toContain('aria-label="Decide revision"');
  });

  it("marks a revision the viewer submitted themselves, without a decision form for them", async () => {
    const id = await action(2);
    const assignee = s.roleUser.VIEWER;
    await submitRevision(id, { id: assignee, role: "VIEWER" }, GOOD);
    await prisma.user.update({ where: { id: assignee }, data: { role: "INTERNAL_AUDITOR" } });
    try {
      const html = await page(assignee, id);
      expect(html).toContain("You submitted this revision");
      expect(html).not.toContain('aria-label="Decide revision"');
      expect(await page(s.secondAuditor, id)).toContain('aria-label="Decide revision"');
    } finally {
      await prisma.user.update({ where: { id: assignee }, data: { role: "VIEWER" } });
    }
  });

  it("shows a Verified action as final: no forms for anyone, the history kept", async () => {
    const id = await action(3);
    const assignee = s.roleUser.VIEWER;
    await submitRevision(id, { id: assignee, role: "VIEWER" }, GOOD);
    const [revision] = await prisma.correctiveActionRevision.findMany({ where: { correctiveActionId: id } });
    await decideRevision(id, revision.id, auditor(), "VERIFIED", "");
    for (const userId of [assignee, s.roleUser.INTERNAL_AUDITOR, s.secondAuditor]) {
      const html = await page(userId, id);
      expect(html).toContain("It is final");
      for (const form of ["Submit a revision", "Decide revision", "Assignment"]) expect(html).not.toContain(`aria-label="${form}"`);
      expect(html).toContain("Verified</b> by Test 588-page");
      expect(html).toContain(GOOD.description);
    }
  });
});
