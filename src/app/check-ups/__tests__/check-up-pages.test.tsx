import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { launchInternalAudit } from "@/lib/check-ups";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { createFixtureFramework, mapControlsToFramework } from "@/test/framework-fixtures";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({
  useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }),
  useSelectedLayoutSegment: () => null,
  redirect: (url: string) => {
    throw new Error(`redirect:${url}`);
  },
}));

import CheckUpPage from "../[id]/page";
import CheckUpsPage from "../page";
import CheckUpsLayout from "../layout";
import CorrectiveActionPage from "@/app/corrective-actions/[id]/page";
import InternalAuditPage from "@/app/internal-audits/[id]/page";

/** The Check-up page, the list beside it (#506) and the audit page's progress (#155), as static markup. Fixtures only. */
const SUFFIX = `${process.pid}-${Date.now()}`;
const ROLES: UserRole[] = ["INTERNAL_AUDITOR", "ADMIN", "VIEWER", "SYSTEM_OWNER"];

describe("Check-up pages (#155)", () => {
  const users: Record<string, string> = {};
  let recipientId: string;
  let auditId: string;
  let answeredId: string;
  let openId: string;

  async function render(userId: string, element: (id: string) => Promise<React.ReactElement>, id = "") {
    acting.userId = userId;
    return renderToStaticMarkup(await element(id));
  }
  const checkUpPage = (userId: string, id: string) => render(userId, (i) => CheckUpPage({ params: Promise.resolve({ id: i }) } as never), id);

  beforeAll(async () => {
    for (const role of ROLES) {
      users[role] = (await prisma.user.create({ data: { email: `test-155-page-${role.toLowerCase()}-${SUFFIX}@example.com`, name: `Test 155 page ${role}`, role } })).id;
    }
    recipientId = (await prisma.user.create({ data: { email: `test-155-page-recipient-${SUFFIX}@example.com`, name: "Test 155 page recipient", role: "SYSTEM_OWNER" } })).id;
    const cA = await prisma.control.create({ data: { code: `TEST-155-PAGE-A-${SUFFIX}`, title: "Test 155 page Control A", description: "d", category: "Security", applicability: "PER_SYSTEM" } });
    const cB = await prisma.control.create({ data: { code: `TEST-155-PAGE-B-${SUFFIX}`, title: "Test 155 page Control B", description: "d", category: "Security", applicability: "PER_SYSTEM" } });
    const framework = await createFixtureFramework("155 page");
    await mapControlsToFramework(framework.id, [cA.id, cB.id]);
    const systemId = (await prisma.system.create({ data: { name: `Test 155 page System ${SUFFIX}`, ownerId: recipientId, frameworkScopes: { connect: [{ id: framework.id }] } } })).id;
    const audit = await prisma.internalAudit.create({
      data: {
        title: `Test 155 page audit ${SUFFIX}`,
        dueDate: new Date("2999-01-01T00:00:00Z"),
        createdById: users.INTERNAL_AUDITOR,
        controls: {
          create: [cA, cB].map((c) => ({ controlId: c.id, questions: { create: [{ position: 1, text: "Is it in place?" }, { position: 2, text: "Is it tested?" }] } })),
        },
        systems: { create: [{ systemId }] },
      },
    });
    auditId = audit.id;
    await launchInternalAudit(auditId, users.INTERNAL_AUDITOR);
    const checkUps = await prisma.checkUp.findMany({ where: { internalAuditId: auditId }, include: { control: true, questions: { orderBy: { position: "asc" } } } });
    const answered = checkUps.find((c) => c.control.id === cA.id)!;
    answeredId = answered.id;
    openId = checkUps.find((c) => c.control.id === cB.id)!.id;
    await prisma.checkUpResponse.create({
      data: {
        checkUpId: answeredId,
        respondedById: recipientId,
        lastChangedById: recipientId,
        // A stored value that isn't http(s) must never become a link.
        evidenceLinks: ["https://example.com/policy.pdf", "javascript:alert(1)"],
        answers: {
          create: [
            { questionId: answered.questions[0].id, answer: "YES", description: "" },
            { questionId: answered.questions[1].id, answer: "NO", description: "Tested only in staging" },
          ],
        },
      },
    });
  });

  afterAll(async () => {
    const audits = await prisma.internalAudit.findMany({ where: { createdById: users.INTERNAL_AUDITOR }, select: { id: true } });
    // The System-less Change Event of the evaluation test (#156) names this run through the audit title and Control code.
    await prisma.changeEvent.deleteMany({ where: { systemId: null, action: "CHECK_UP_EVALUATED", detail: { contains: SUFFIX } } });
    // A Nonconformity's Risk (#157) is Restrict on its Check-up.
    await prisma.risk.deleteMany({ where: { checkUp: { internalAuditId: { in: audits.map((a) => a.id) } } } });
    // So is its Corrective Action (#586).
    await prisma.correctiveAction.deleteMany({ where: { checkUp: { internalAuditId: { in: audits.map((a) => a.id) } } } });
    await prisma.checkUp.deleteMany({ where: { internalAuditId: { in: audits.map((a) => a.id) } } });
    await prisma.internalAudit.deleteMany({ where: { id: { in: audits.map((a) => a.id) } } });
    await prisma.system.deleteMany({ where: { name: { endsWith: SUFFIX } } });
    await prisma.control.deleteMany({ where: { code: { endsWith: SUFFIX } } });
    await prisma.user.deleteMany({ where: { email: { startsWith: "test-155-page-", endsWith: `${SUFFIX}@example.com` } } });
  });

  it("gives the recipient the answer form for an open Check-up, without the audit", async () => {
    const html = await checkUpPage(recipientId, openId);
    expect(html).toContain("Submit response");
    expect(html).toContain("Is it tested?");
    expect(html).not.toContain(`/internal-audits/${auditId}`);
  });

  it("gives the recipient the form filled in for an answered Check-up, to change it", async () => {
    const html = await checkUpPage(recipientId, answeredId);
    expect(html).toContain("Save changes");
    expect(html).toContain("Tested only in staging");
    expect(html).toContain("https://example.com/policy.pdf");
    expect(html).not.toContain("javascript:");
  });

  it("shows the reading roles the response read-only, with safe evidence links that open in a new tab", async () => {
    for (const role of ["ADMIN", "INTERNAL_AUDITOR"]) {
      const html = await checkUpPage(users[role], answeredId);
      expect(html).not.toContain("Save changes");
      expect(html).not.toContain("Submit response");
      expect(html).toContain("Tested only in staging");
      expect(html).toContain("No");
      expect(html).toMatch(/<a [^>]*href="https:\/\/example\.com\/policy\.pdf"[^>]*>/);
      expect(html).toMatch(/target="_blank"/);
      expect(html).toMatch(/rel="noopener noreferrer"/);
      expect(html).not.toContain("javascript:");
      expect(html).toContain(`/internal-audits/${auditId}`);
    }
  });

  it("says an open Check-up is not answered yet to a reading role", async () => {
    expect(await checkUpPage(users.ADMIN, openId)).toContain("Not answered yet");
  });

  it("shows nothing to anyone else, nor whether the Check-up exists", async () => {
    for (const role of ["VIEWER", "SYSTEM_OWNER"]) {
      const html = await checkUpPage(users[role], answeredId);
      expect(html).toContain("not available to you");
      expect(html).not.toContain("Tested only in staging");
    }
    expect(await checkUpPage(users.VIEWER, "no-such-check-up")).toBe(await checkUpPage(users.VIEWER, answeredId));
  });

  it("lists the recipient's Check-ups, open and answered, and nobody else's", async () => {
    const mine = await render(recipientId, () => CheckUpsLayout({ children: null }));
    expect(mine).toContain("Your Check-ups");
    expect(mine).toContain(`/check-ups/${answeredId}`);
    expect(mine).toContain(`/check-ups/${openId}`);
    expect(mine).toContain("Answered");
    for (const role of ["ADMIN", "VIEWER", "SYSTEM_OWNER"]) {
      const other = await render(users[role], () => CheckUpsLayout({ children: null }));
      expect(other, role).toContain("No Check-ups are addressed to you");
      expect(other, role).not.toContain(SUFFIX);
    }
  });

  it("opens the first Check-up of the list at its own URL, and nothing when the list is empty", async () => {
    await expect(render(recipientId, () => CheckUpsPage() as Promise<React.ReactElement>)).rejects.toThrow(`redirect:/check-ups/${openId}`);
    expect(await render(users.VIEWER, () => CheckUpsPage() as Promise<React.ReactElement>)).toContain("Nothing selected");
  });

  it("shows the audit's progress and links every Check-up row to its response", async () => {
    acting.userId = users.INTERNAL_AUDITOR;
    const html = renderToStaticMarkup(await InternalAuditPage({ params: Promise.resolve({ id: auditId }) } as never));
    expect(html).toContain("<b>1</b> awaiting evaluation");
    expect(html).toContain("<b>0</b> evaluated");
    expect(html).toContain("<b>1</b> not answered");
    expect(html).toContain("2 of 2");
    expect(html).toContain("Answered");
    expect(html).toContain("Not answered");
    // The panel links the picked Check-up (the first open one) to its own page.
    expect(html.includes(`/check-ups/${openId}`) || html.includes(`/check-ups/${answeredId}`)).toBe(true);
  });

  describe("evaluating (#156)", () => {
    const auditPage = async (userId: string) => {
      acting.userId = userId;
      return renderToStaticMarkup(await InternalAuditPage({ params: Promise.resolve({ id: auditId }) } as never));
    };

    it("offers an Internal Auditor the evaluation form on an answered Check-up only, and nobody else", async () => {
      const html = await checkUpPage(users.INTERNAL_AUDITOR, answeredId);
      expect(html).toContain("Evaluate this Check-up");
      expect(html).toContain("Record evaluation");
      expect(html).toContain("evaluation is final");
      expect(await checkUpPage(users.INTERNAL_AUDITOR, openId)).not.toContain("Record evaluation");
      for (const userId of [users.ADMIN, recipientId]) {
        const other = await checkUpPage(userId, answeredId);
        expect(other).not.toContain("Record evaluation");
      }
      expect(await checkUpPage(users.ADMIN, answeredId)).toContain("Not evaluated yet");
    });

    it("tells the audit page how many await evaluation, and links the next one for an Internal Auditor only", async () => {
      const auditor = await auditPage(users.INTERNAL_AUDITOR);
      expect(auditor).toContain("<b>1</b> awaiting evaluation");
      expect(auditor).toContain("Awaiting evaluation");
      const admin = await auditPage(users.ADMIN);
      expect(admin).toContain("<b>1</b> awaiting evaluation");
      expect(admin).not.toContain("Withdraw…");
    });

    it("shows an evaluated Check-up's outcome and comment to everyone who can read it, with the response frozen", async () => {
      await evaluateCheckUp(answeredId, { id: users.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" }, { outcome: "NONCONFORMITY", comment: "Only tested in staging" });

      for (const userId of [recipientId, users.INTERNAL_AUDITOR, users.ADMIN]) {
        const html = await checkUpPage(userId, answeredId);
        expect(html).toContain("Nonconformity");
        expect(html).toContain("Only tested in staging");
        expect(html).toContain("Test 155 page INTERNAL_AUDITOR");
        expect(html).toContain("Tested only in staging");
        expect(html).not.toContain("Save changes");
        expect(html).not.toContain("Record evaluation");
        expect(html).toContain("can no longer be changed");
      }
      expect(await checkUpPage(users.VIEWER, answeredId)).toContain("not available to you");
    });

    it("shows the Risk a Nonconformity opened to the audit readers, with what the evaluation did to the target, and not to the recipient", async () => {
      for (const userId of [users.INTERNAL_AUDITOR, users.ADMIN]) {
        const html = await checkUpPage(userId, answeredId);
        expect(html).toContain("Risk opened");
        expect(html).toContain("Internal Audit Nonconformity)");
        expect(html).toContain("Only tested in staging");
        // The target had no stored Assessment, so nothing was set back and the page says so.
        expect(html).toContain("Not changed: the System");
      }
      expect(await checkUpPage(recipientId, answeredId)).not.toContain("Risk opened");
    });

    it("links the Corrective Action a Nonconformity created to the Internal Auditor and the Check-up's recipient (the target owner), and to nobody else", async () => {
      const action = await prisma.correctiveAction.findUniqueOrThrow({ where: { checkUpId: answeredId } });
      const html = await checkUpPage(users.INTERNAL_AUDITOR, answeredId);
      expect(html).toContain(`/corrective-actions/${action.id}`);
      expect(html).not.toContain("Create Corrective Action");
      expect(await checkUpPage(users.ADMIN, answeredId)).not.toContain("Corrective Action");
      const recipientHtml = await checkUpPage(recipientId, answeredId);
      expect(recipientHtml).toContain(`/corrective-actions/${action.id}`);
      expect(recipientHtml).not.toContain("Create Corrective Action");
    });

    it("shows the Corrective Action page to Internal Auditors, its eligible assignee and the target owner only", async () => {
      const action = await prisma.correctiveAction.findUniqueOrThrow({ where: { checkUpId: answeredId } });
      const page = (userId: string) => render(userId, () => CorrectiveActionPage({ params: Promise.resolve({ id: action.id }) } as never));
      const html = await page(users.INTERNAL_AUDITOR);
      expect(html).toContain("Corrective Action:");
      expect(html).toContain("Open");
      expect(html).toContain(`/check-ups/${answeredId}`);
      expect(html).toContain("Only tested in staging");
      expect(html).toContain("Test 155 page recipient");
      // The assignment controls (#587), for the audit team only: an Assignee select and a Due date input.
      expect(html).toContain('aria-label="Assignment"');
      expect(html).toContain('type="date"');
      expect(html).not.toContain("Needs reassignment");
      for (const userId of [users.ADMIN, users.VIEWER]) expect(await page(userId)).toContain("not available to you");
      // The assignee (the recipient, assigned on evaluation) reads it while eligible (#587), without the assignment controls.
      const own = await page(recipientId);
      expect(own).toContain("Corrective Action:");
      expect(own).not.toContain('aria-label="Assignment"');
      // The recipient is also the System's owner, the target owner, who keeps reading it whatever happens to the assignment (#589).
      // The assignee who stops being eligible but isn't the target owner gets the refusal (see the #589 tests), and the action keeps its assignee.
    });

    it("shows the outcome in the recipient's list and the audit page, which counts it as evaluated", async () => {
      const mine = await render(recipientId, () => CheckUpsLayout({ children: null }));
      expect(mine).toContain("Nonconformity");
      const html = await auditPage(users.INTERNAL_AUDITOR);
      expect(html).toContain("<b>1</b> evaluated");
      expect(html).toContain("<b>0</b> awaiting evaluation");
      expect(html).toContain("Nonconformity");
    });
  });
});
