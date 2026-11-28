import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getActingUser = vi.fn();
const getVisibleSystem = vi.fn();
const loadPostureBrief = vi.fn();
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("@/lib/acting-user", () => ({ getActingUser: () => getActingUser() }));
vi.mock("@/lib/system-visibility", () => ({ getVisibleSystem: (...a: unknown[]) => getVisibleSystem(...a) }));
vi.mock("@/lib/posture-brief", async (importOriginal) => ({ ...(await importOriginal<typeof import("@/lib/posture-brief")>()), loadPostureBrief: (...a: unknown[]) => loadPostureBrief(...a) }));
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import Page from "../page";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const run = (search: Record<string, string> = { from: "2026-11-01", to: "2026-11-20" }) => Page({ params: Promise.resolve({ id: "s1" }), searchParams: Promise.resolve(search) } as never).then((ui) => render(ui));
const d = (s: string) => new Date(`${s}T10:00:00.000Z`);
const coverage = { state: "full", uncoveredDays: 0, gaps: [] };
const base = { system: { id: "s1", name: "Payroll" }, period: { from: "2026-11-01", to: "2026-11-20", days: 20 }, controls: [], risks: [], trends: [], releases: [], historyBeganAt: d("2026-10-01") };

describe("the posture brief page (#468)", () => {
  it("is not found for an invisible System", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "SYSTEM_OWNER" });
    getVisibleSystem.mockResolvedValue(null);
    await expect(run()).rejects.toThrow("NEXT_NOT_FOUND");
    expect(loadPostureBrief).not.toHaveBeenCalled();
  });

  it("shows a message and no brief for an invalid period", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    await run({ from: "2026-11-10", to: "2026-11-01" });
    expect(screen.getByRole("alert")).toHaveTextContent("The end date is before the start date.");
    expect(loadPostureBrief).not.toHaveBeenCalled();
  });

  it("reports a Control that was not continuously Fulfilled, with its changes and authors, and one with no history", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    loadPostureBrief.mockResolvedValue({
      ...base,
      controls: [
        {
          controlId: "c1",
          code: "A.1",
          title: "Access",
          currentStatus: "FULFILLED",
          timeline: {
            kind: "known",
            startStatus: "FULFILLED",
            endStatus: "FULFILLED",
            continuous: false,
            fulfilledDays: 12,
            gaps: [],
            unknownDays: 0,
            changes: [
              { at: d("2026-11-10"), from: "FULFILLED", to: "IN_PROGRESS", by: "Bo Berg" },
              { at: d("2026-11-18"), from: "IN_PROGRESS", to: "FULFILLED", by: "Ann Ek" },
            ],
          },
          evidence: { coverage, items: [], validityMonths: null },
          findings: [{ outcome: "CONFORMING", comment: "", evaluatedAt: d("2026-11-12"), evaluatedBy: "Ines Audit", auditId: "a1", auditTitle: "Q4 audit" }],
          selfAssessment: { answer: "YES", assessedAt: d("2026-11-02") },
        },
        { controlId: "c2", code: "A.2", title: "Backups", currentStatus: "IN_PROGRESS", timeline: { kind: "unknown" }, evidence: { coverage: { state: "none", uncoveredDays: 20, gaps: [] }, items: [], validityMonths: null }, findings: [], selfAssessment: null },
      ],
      releases: [{ number: 2, createdAt: d("2026-11-15"), trigger: "MANUAL", auditTitle: null }],
    });
    await run();
    expect(loadPostureBrief).toHaveBeenCalledWith({ id: "s1", name: "Payroll" }, expect.objectContaining({ from: "2026-11-01", to: "2026-11-20" }));
    expect(screen.getByText("Not continuously Fulfilled: 12 days")).toBeInTheDocument();
    expect(screen.getByText(/Fulfilled → In progress, Bo Berg, 10 Nov 2026/)).toBeInTheDocument();
    expect(screen.getByText(/In progress → Fulfilled, Ann Ek, 18 Nov 2026/)).toBeInTheDocument();
    expect(screen.getByText("Conforming")).toBeInTheDocument();
    expect(screen.getByText(/Self-assessment \(not counted as verified\)/)).toBeInTheDocument();
    expect(screen.getAllByText("History not recorded")).toHaveLength(2);
    expect(screen.getByText(/so its status before today is not known/)).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Release 2" })).toHaveAttribute("href", "/systems/s1/oscal-releases/2");
    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeInTheDocument();
  });

  it("shows a removed Assessment's gap and that the Control no longer applies", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    loadPostureBrief.mockResolvedValue({
      ...base,
      controls: [
        {
          controlId: "c3",
          code: "A.3",
          title: "Old",
          currentStatus: null,
          timeline: { kind: "known", startStatus: "UNKNOWN", endStatus: "UNKNOWN", continuous: false, fulfilledDays: 0, changes: [], gaps: [{ from: d("2026-11-01"), to: d("2026-11-21") }], unknownDays: 20 },
          evidence: { coverage: { state: "none", uncoveredDays: 20, gaps: [] }, items: [], validityMonths: null },
          findings: [],
          selfAssessment: null,
        },
      ],
    });
    await run();
    expect(screen.getByText("Status unknown for 20 days")).toBeInTheDocument();
    expect(screen.getByText(/No longer applies to the System/)).toBeInTheDocument();
    expect(screen.getByText(/Status unknown from 1 Nov 2026/)).toBeInTheDocument();
  });

  it("says so when the System has no status history, and when there are no risks, trends or releases", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    loadPostureBrief.mockResolvedValue({ ...base, historyBeganAt: null });
    await run();
    expect(screen.getByRole("status")).toHaveTextContent("no status history at all");
    expect(screen.getByText("No Risk was opened or changed status in the period.")).toBeInTheDocument();
    expect(screen.getByText("No compliance snapshot was recorded for this System in the period.")).toBeInTheDocument();
    expect(screen.getByText("No release was made in the period.")).toBeInTheDocument();
  });
});
