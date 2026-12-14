import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvidencePanel } from "../EvidencePanel";

/** The Evidence links and Renewal card behind one button on an Organization Control's row (#576). */
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
const VIEW = { canManage: false, readOnlyReason: null, setup: null, owner: null, problems: [], history: [], reviewers: [] };
const ITEM = { id: "e1", kind: "LINK", url: "https://wiki.example.com/policy", title: "Policy", systemDocumentId: null, documentRequirementId: null, documentLink: null, documentHasFile: false, collectedAt: "2026-01-10T00:00:00.000Z", expiresAt: null, effectiveExpiresAt: "2027-01-10T00:00:00.000Z", stale: false };

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("EvidencePanel", () => {
  it("fetches nothing until opened, then shows the links (no document picker) and the Renewal card", async () => {
    const fetchMock = vi.fn(async () => json(VIEW));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<EvidencePanel controlId="c1" code="A.5.1" validityMonths={12} items={[ITEM] as never} canEdit onChange={() => {}} />);
    expect(fetchMock).not.toHaveBeenCalled();
    await user.click(screen.getByRole("button", { name: "Evidence and renewal (1)" }));
    expect(await screen.findByText("Evidence renewal is not set up on this target.")).toBeTruthy();
    expect(fetchMock).toHaveBeenCalledWith("/api/organization/controls/c1/renewal");
    expect(screen.getByText("Policy")).toBeTruthy();
    expect(screen.queryByRole("button", { name: "Document" })).toBeNull();
  });
});
