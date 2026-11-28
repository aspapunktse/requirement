import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";

const getActingUser = vi.fn();
const getVisibleSystem = vi.fn();
const loadReleaseChanges = vi.fn();
const notFound = vi.fn(() => {
  throw new Error("NEXT_NOT_FOUND");
});
vi.mock("@/lib/acting-user", () => ({ getActingUser: () => getActingUser() }));
vi.mock("@/lib/system-visibility", () => ({ getVisibleSystem: (...a: unknown[]) => getVisibleSystem(...a) }));
vi.mock("@/lib/oscal/release-changes", () => ({ loadReleaseChanges: (...a: unknown[]) => loadReleaseChanges(...a) }));
vi.mock("next/navigation", () => ({ notFound: () => notFound() }));
vi.mock("next/link", () => ({ default: ({ href, children }: { href: string; children: React.ReactNode }) => <a href={href}>{children}</a> }));

import Page from "../page";

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

const run = (number = "2", search: Record<string, string> = {}) => Page({ params: Promise.resolve({ id: "s1", number }), searchParams: Promise.resolve(search) } as never).then((ui) => render(ui));
const rel = (number: number, day: string) => ({ number, createdAt: new Date(`2026-11-${day}T10:00:00.000Z`), trigger: "MANUAL" });
const empty = { scope: [], implementation: [], evidence: [], assessment: [], remediation: [] };

describe("the OSCAL Release Changes page (#467)", () => {
  it("is not found for an invisible System, a bad number, a bad or unknown against, or an unknown release", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue(null);
    await expect(run()).rejects.toThrow("NEXT_NOT_FOUND");
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    await expect(run("0")).rejects.toThrow("NEXT_NOT_FOUND");
    await expect(run("2", { against: "x" })).rejects.toThrow("NEXT_NOT_FOUND");
    loadReleaseChanges.mockResolvedValue(null);
    await expect(run("2", { against: "9" })).rejects.toThrow("NEXT_NOT_FOUND");
    expect(loadReleaseChanges).toHaveBeenCalledWith("s1", 2, 9);
  });

  it("says there are no changes when the comparison is empty, with a picker of the other releases", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    loadReleaseChanges.mockResolvedValue({ releases: [{ ...rel(2, "20") }, { ...rel(1, "04") }], pair: { from: rel(1, "04"), to: rel(2, "20") }, comparison: { from: 1, to: 2, sections: empty, total: 0 } });
    await run();
    expect(loadReleaseChanges).toHaveBeenCalledWith("s1", 2, null);
    expect(screen.getByRole("heading", { level: 1 })).toHaveTextContent("Changes from Release 1 to Release 2 of Payroll");
    expect(screen.getByRole("status")).toHaveTextContent("No changes between Release 1 and Release 2.");
    expect(screen.getByRole("option", { name: /Release 1/ })).toBeInTheDocument();
    expect(screen.getAllByText("No changes.")).toHaveLength(5);
  });

  it("lists a change with its details and the status history", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    const sections = {
      ...empty,
      implementation: [
        {
          key: "control:A.1",
          label: "A.1 Access",
          kind: "changed",
          details: [{ text: "Effective status", from: "Not started", to: "Fulfilled" }],
          history: [{ at: "2026-11-10T10:00:00.000Z", by: "Elena Voss", from: "NOT_STARTED", to: "FULFILLED" }],
        },
      ],
    };
    loadReleaseChanges.mockResolvedValue({ releases: [rel(2, "20"), rel(1, "04")], pair: { from: rel(1, "04"), to: rel(2, "20") }, comparison: { from: 1, to: 2, sections, total: 1 } });
    await run();
    expect(screen.getByText("A.1 Access")).toBeInTheDocument();
    expect(screen.getByText("Not started")).toBeInTheDocument();
    expect(screen.getByText("Fulfilled")).toBeInTheDocument();
    expect(screen.getByText(/Not started → Fulfilled, Elena Voss, 10 Nov 2026/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Print / Save as PDF" })).toBeInTheDocument();
  });

  it("explains that the first release has nothing earlier to compare with", async () => {
    getActingUser.mockResolvedValue({ id: "u1", role: "ADMIN" });
    getVisibleSystem.mockResolvedValue({ id: "s1", name: "Payroll" });
    loadReleaseChanges.mockResolvedValue({ releases: [rel(2, "20"), rel(1, "04")], pair: null, comparison: null });
    await run("1");
    expect(screen.getByText(/first release/)).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Print / Save as PDF" })).toBeNull();
  });
});
