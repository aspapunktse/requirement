import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvidenceRenewalCard } from "../EvidenceRenewalCard";
import type { RenewalView } from "@/lib/evidence-renewal-rules";

vi.setConfig({ testTimeout: 20_000 });

/** The Renewal card (#576): read-only for everyone but a Compliance Manager, who sets up, reassigns and disables it. */

const EMPTY: RenewalView = { canManage: true, readOnlyReason: null, setup: null, request: null, owner: { id: "o", name: "Olle Owner", deactivated: false }, problems: [], history: [], reviewers: [{ id: "r1", name: "Rita Reviewer" }, { id: "r2", name: "Rolf Reviewer" }] };
const ENABLED: RenewalView = {
  ...EMPTY,
  setup: { enabled: true, reviewer: { id: "r1", name: "Rita Reviewer" }, mode: "CADENCE", cadenceMonths: 6, firstDueDate: "2027-03-01", allowAttestationOnly: true },
  history: [{ at: "2026-12-01T10:00:00.000Z", by: "Cora CM", kind: "ENABLED", detail: "Enabled renewal", reason: "Quarterly" }],
};

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { "Content-Type": "application/json" } });
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("EvidenceRenewalCard", () => {
  it("shows a loading state, then the setup read-only for someone who can't manage it", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, canManage: false, history: [], reviewers: [] })));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect(screen.getByText("Loading…")).toBeTruthy();
    expect(await screen.findByText("Enabled")).toBeTruthy();
    expect(screen.getByText("Rita Reviewer")).toBeTruthy();
    expect(screen.getByText("Allowed")).toBeTruthy();
    expect(screen.getByText(/Every 6 months from/)).toBeTruthy();
    expect(screen.queryByRole("button", { name: /Edit setup|Reassign|Disable|Set up/ })).toBeNull();
  });

  it("shows the open request's due date, flags it overdue, and says when none is open (#577)", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: { state: "OPEN", dueDate: "2027-03-31", overdue: false } })));
    const { unmount } = render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect(await screen.findByText("Open, due 31 Mar 2027")).toBeTruthy();
    unmount();
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: { state: "OPEN", dueDate: "2027-03-31", overdue: true } })));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect(await screen.findByText("Open, due 31 Mar 2027 (overdue)")).toBeTruthy();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: null })));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect(await screen.findByText(/None open/)).toBeTruthy();
  });

  it("shows an error when it can't load, without crashing", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ error: "Not found" }, 404)));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect((await screen.findByText("Not found")).textContent).toBe("Not found");
  });

  it("names what is wrong: a missing owner and an unavailable reviewer", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, owner: null, problems: ["OWNER_MISSING", "REVIEWER_UNAVAILABLE"] })));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    await screen.findByText("Enabled");
    expect(screen.getAllByRole("status")).toHaveLength(2);
    expect(screen.getByText("No owner")).toBeTruthy();
  });

  it("lets a Compliance Manager enable renewal, then reloads the card", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    let enabled = false;
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (init?.method === "PUT") {
          enabled = true;
          return json({ ok: true });
        }
        return json(enabled ? ENABLED : EMPTY);
      }),
    );
    const user = userEvent.setup();
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    await user.click(await screen.findByRole("button", { name: "Set up renewal" }));
    const form = screen.getByRole("form", { name: "Renewal setup for A.5.1" });
    await user.selectOptions(within(form).getByLabelText("Renewal reviewer for A.5.1"), "r1");
    await user.click(within(form).getByRole("button", { name: "Enable renewal" }));
    await waitFor(() => expect(screen.getByText("Enabled")).toBeTruthy());
    const put = calls.find((c) => c.init?.method === "PUT");
    expect(JSON.parse(String(put?.init?.body))).toMatchObject({ reviewerId: "r1", mode: "EXPIRY", cadenceMonths: null, allowAttestationOnly: false });
    expect(screen.getByText("History (1)")).toBeTruthy();
  });

  it("needs a reason to reassign or disable, and shows a refusal from the server", async () => {
    const fetchMock = vi.fn(async (url: string, init?: RequestInit) => (init?.method === "POST" ? json({ error: "That reviewer is the owner" }, 400) : json(ENABLED)));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    await user.click(await screen.findByRole("button", { name: "Reassign reviewer" }));
    const form = screen.getByRole("form", { name: "Reassign the renewal reviewer of A.5.1" });
    expect((within(form).getByRole("button", { name: "Reassign" }) as HTMLButtonElement).disabled).toBe(true);
    await user.selectOptions(within(form).getByLabelText("New renewal reviewer for A.5.1"), "r2");
    await user.type(within(form).getByLabelText("Reassignment reason for A.5.1"), "Rota");
    await user.click(within(form).getByRole("button", { name: "Reassign" }));
    expect((await screen.findByRole("alert")).textContent).toBe("That reviewer is the owner");
    expect(JSON.parse(String(fetchMock.mock.calls.find(([, init]) => init?.method === "POST")?.[1]?.body))).toEqual({ reviewerId: "r2", reason: "Rota" });

    await user.click(within(form).getByRole("button", { name: "Cancel" }));
    await user.click(screen.getByRole("button", { name: "Disable renewal" }));
    const disable = screen.getByRole("form", { name: "Disable renewal of A.5.1" });
    expect((within(disable).getByRole("button", { name: "Disable renewal" }) as HTMLButtonElement).disabled).toBe(true);
  });
});
