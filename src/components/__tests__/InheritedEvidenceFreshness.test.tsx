// @vitest-environment jsdom
import { cleanup, render, screen } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { InheritedEvidenceFreshness } from "../InheritedEvidenceFreshness";
import type { InheritedFreshness } from "@/lib/inherited-freshness";

/** The freshness summary of a fully inherited Control (#579): dates and states only, and nothing for a Provider the viewer can't open. */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});
const row = (over: Partial<InheritedFreshness> = {}): InheritedFreshness => ({
  controlId: "c1",
  source: { kind: "PROVIDER", name: "Landing Zone" },
  readable: true,
  freshness: "EXPIRING",
  evidenceCount: 2,
  earliestExpiry: "2027-02-01",
  renewal: { state: "AWAITING_REVIEW", dueDate: "2027-02-01", overdue: false },
  ...over,
});

describe("InheritedEvidenceFreshness", () => {
  it("shows the source, the freshness, the earliest expiry and the source's renewal request", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ controls: [row()] })));
    render(<InheritedEvidenceFreshness systemId="s1" controlId="c1" controlCode="A.5.1" />);
    expect(await screen.findByText(/Covered by Provider Landing Zone/)).toBeTruthy();
    expect(screen.getByText("Expiring soon (2 items)")).toBeTruthy();
    expect(screen.getByText("1 Feb 2027")).toBeTruthy();
    expect(screen.getByText("Awaiting review, due 1 Feb 2027")).toBeTruthy();
  });

  it("shows only who it is inherited from for a Provider the viewer can't open", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ controls: [row({ readable: false, freshness: null, evidenceCount: null, earliestExpiry: null, renewal: null })] })));
    render(<InheritedEvidenceFreshness systemId="s1" controlId="c1" controlCode="A.5.1" />);
    expect(await screen.findByText(/You can't open this Provider/)).toBeTruthy();
    expect(screen.queryByText("Freshness")).toBeNull();
    expect(screen.queryByText("Earliest expiry")).toBeNull();
  });

  it("shows nothing for a Control that is not in the summary, and an error line when it can't load", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ controls: [] })));
    const { container, unmount } = render(<InheritedEvidenceFreshness systemId="s1" controlId="c1" controlCode="A.5.1" />);
    await vi.waitFor(() => expect(container.textContent).toBe(""));
    unmount();
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "no" }, 500)));
    render(<InheritedEvidenceFreshness systemId="s1" controlId="c1" controlCode="A.5.1" />);
    expect(await screen.findByText(/couldn't be loaded/)).toBeTruthy();
  });
});
