import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { evaluateCheckUp } from "@/lib/check-up-evaluations";
import { createCheckUpScenario } from "@/test/check-up-fixtures";
import type { OrganizationRisk } from "@/components/OrganizationRiskList";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});

import OrganizationRisksPage from "../page";

type Props = { initialRisks: OrganizationRisk[]; canManage: boolean; canOpenCheckUp: boolean; owners: unknown[] };

/** The Organization Risks page (#157, #506) as each role gets it: the refusals and what is loaded for the register. Fixtures only. */
describe("Organization Risks page (#157)", () => {
  let s: Awaited<ReturnType<typeof createCheckUpScenario>>;
  let checkUpId: string;
  let riskId: string;

  const page = async (userId: string | null) => {
    acting.userId = userId;
    return OrganizationRisksPage();
  };
  const loaded = async (userId: string) => {
    const props = (await page(userId)).props as Props;
    return { ...props, risk: props.initialRisks.find((r) => r.id === riskId)! };
  };

  beforeAll(async () => {
    s = await createCheckUpScenario("157p", { systemControls: 1, organizationControls: 1 });
    const checkUp = s.find(s.organizationControls[0].code, true);
    checkUpId = checkUp.id;
    await s.answer(checkUp.id, s.controlOwner);
    await evaluateCheckUp(checkUp.id, { id: s.roleUser.INTERNAL_AUDITOR, role: "INTERNAL_AUDITOR" }, { outcome: "NONCONFORMITY", comment: "Gap found" });
    riskId = (await prisma.risk.findFirstOrThrow({ where: { checkUp: { id: checkUpId } } })).id;
    await prisma.risk.update({ where: { id: riskId }, data: { deadline: new Date("2026-03-01T00:00:00Z"), milestones: { create: [{ title: "Test 506 step", plannedDate: new Date("2026-02-01T00:00:00Z") }] } } });
  });

  afterAll(async () => {
    await prisma.riskMilestone.deleteMany({ where: { riskId } });
    await s.cleanup();
  });

  it("gives a Risk Owner and an Admin the Risk to manage, with its Control, deadline and milestones", async () => {
    for (const role of ["RISK_OWNER", "ADMIN"] as const) {
      const { risk, canManage, owners } = await loaded(s.roleUser[role]);
      expect(canManage, role).toBe(true);
      expect(owners.length, role).toBeGreaterThan(0);
      expect(risk.controlCode).toBe(s.organizationControls[0].code);
      expect(risk.deadline).toBe("2026-03-01T00:00:00.000Z");
      expect(risk.milestones).toMatchObject([{ title: "Test 506 step" }]);
      expect(risk.checkUp?.id).toBe(checkUpId);
      // Corrective Actions are not theirs to read.
      expect(risk.checkUp?.correctiveAction, role).toBeNull();
      expect(renderToStaticMarkup(await page(s.roleUser[role]))).toContain(s.organizationControls[0].code);
    }
  });

  it("lets the Internal Auditor read the Risk, its finding and its Corrective Action, and manage nothing", async () => {
    const { risk, canManage, canOpenCheckUp, owners } = await loaded(s.roleUser.INTERNAL_AUDITOR);
    expect([canManage, canOpenCheckUp, owners]).toEqual([false, true, []]);
    expect(risk.checkUp?.correctiveAction?.id).toBeTruthy();
    const html = renderToStaticMarkup(await page(s.roleUser.INTERNAL_AUDITOR));
    expect(html).toContain("a Risk Owner or an Admin manages them");
  });

  it("shows nothing to everyone else", async () => {
    for (const role of ["COMPLIANCE_MANAGER", "SYSTEM_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER", "RISK_FACILITATOR"] as const) {
      const html = renderToStaticMarkup(await page(s.roleUser[role]));
      expect(html, role).toContain("can see Organization Risks");
      expect(html, role).not.toContain(s.organizationControls[0].code);
    }
    expect(renderToStaticMarkup(await page(null))).toContain("Pick a user to act as first");
  });
});
