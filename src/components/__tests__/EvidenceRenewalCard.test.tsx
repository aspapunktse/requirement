import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { EvidenceRenewalCard } from "../EvidenceRenewalCard";
import type { RenewalView } from "@/lib/evidence-renewal-rules";

vi.setConfig({ testTimeout: 20_000 });

/** The Renewal card (#576): read-only for everyone but a Compliance Manager, who sets up, reassigns and disables it. */

const EMPTY: RenewalView = { canManage: true, readOnlyReason: null, setup: null, request: null, owner: { id: "o", name: "Olle Owner", deactivated: false }, problems: [], canSubmit: false, canReview: false, ineligibleReason: null, lastAccepted: null, history: [], reviewers: [{ id: "r1", name: "Rita Reviewer" }, { id: "r2", name: "Rolf Reviewer" }] };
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
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: { id: "q1", state: "OPEN", dueDate: "2027-03-31", overdue: false, revisions: [] } })));
    const { unmount } = render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect(await screen.findByText("Open, due 31 Mar 2027")).toBeTruthy();
    unmount();
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: { id: "q1", state: "OPEN", dueDate: "2027-03-31", overdue: true, revisions: [] } })));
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

  it("tells a Compliance Manager when the next renewal can't be scheduled", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, request: null, problems: ["NO_NEXT_DUE_DATE"] })));
    render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
    expect((await screen.findByRole("status")).textContent).toBe("Can't schedule the next renewal: the Control has no Evidence validity period");
  });

  describe("submission and review (#578)", () => {
    const REVISION = {
      id: "v1",
      number: 1,
      submittedById: "o",
      submittedBy: "Olle Owner",
      submittedAt: "2027-03-01T10:00:00.000Z",
      attestation: null,
      items: [
        { id: "i1", url: "https://example.com/a", title: "Policy scan", collectedAt: "2027-03-01", expiresAt: "2028-03-01", required: null },
        { id: "i2", url: "https://example.com/b", title: null, collectedAt: "2027-03-01", expiresAt: null, required: null },
      ],
      decision: null,
      decidedBy: null,
      decidedAt: null,
      returnReason: null,
      outcome: null,
    } as const;
    const withRequest = (state: string, extra: object) => ({ ...ENABLED, canManage: false, history: [], reviewers: [], request: { id: "q1", state, dueDate: "2027-03-31", overdue: false, revisions: [] }, ...extra });

    it("lets the owner submit Evidence and sends exactly what was typed", async () => {
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? json({ ok: true }) : json(withRequest("OPEN", { canSubmit: true }))));
      vi.stubGlobal("fetch", fetchMock);
      const user = userEvent.setup();
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      const submit = await screen.findByRole("button", { name: "Submit for review" });
      expect((submit as HTMLButtonElement).disabled).toBe(true);
      await user.type(screen.getByLabelText("Evidence link 1"), "https://example.com/policy");
      await user.type(screen.getByLabelText("Evidence title 1"), "Policy");
      await user.clear(screen.getByLabelText("Evidence collected date 1"));
      await user.type(screen.getByLabelText("Evidence collected date 1"), "2027-03-02");
      await user.click(screen.getByRole("button", { name: "Submit for review" }));
      const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(post?.[0]).toBe("/r/submit");
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ items: [{ url: "https://example.com/policy", title: "Policy", collectedAt: "2027-03-02", expiresAt: null }], attestation: null });
    });

    it("needs Evidence unless an attestation alone is allowed, and then needs the attestation text", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => json(withRequest("OPEN", { canSubmit: true, setup: { ...ENABLED.setup, allowAttestationOnly: false } }))));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      const user = userEvent.setup();
      await user.type(await screen.findByLabelText("Attestation for A.5.1"), "Checked the register");
      expect((screen.getByRole("button", { name: "Submit for review" }) as HTMLButtonElement).disabled).toBe(true);
      cleanup();
      vi.stubGlobal("fetch", vi.fn(async () => json(withRequest("OPEN", { canSubmit: true }))));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      await user.type(await screen.findByLabelText("Attestation for A.5.1"), "Checked the register");
      expect((screen.getByRole("button", { name: "Submit for review" }) as HTMLButtonElement).disabled).toBe(false);
    });

    it("shows the server's refusal when a submission is refused", async () => {
      vi.stubGlobal("fetch", vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? json({ error: "This renewal is already awaiting review" }, 409) : json(withRequest("OPEN", { canSubmit: true })))));
      const user = userEvent.setup();
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      await user.type(await screen.findByLabelText("Evidence link 1"), "https://example.com/x");
      await user.click(screen.getByRole("button", { name: "Submit for review" }));
      expect((await screen.findByRole("alert")).textContent).toBe("This renewal is already awaiting review");
    });

    it("shows the original due date while Awaiting review, and no form to someone who can't act", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => json(withRequest("AWAITING_REVIEW", {}))));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      expect(await screen.findByText("Awaiting review, due 31 Mar 2027")).toBeTruthy();
      expect(screen.queryByRole("button", { name: /Submit for review|Accept|Return to the owner/ })).toBeNull();
    });

    it("lets the reviewer mark items, defaulting to required, and accept", async () => {
      const view = withRequest("AWAITING_REVIEW", { canReview: true });
      (view.request as { revisions: unknown[] }).revisions = [REVISION];
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? json({ ok: true, outcome: "EVIDENCE" }) : json(view)));
      vi.stubGlobal("fetch", fetchMock);
      const user = userEvent.setup();
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      await screen.findByRole("form", { name: "Review revision 1 of A.5.1" });
      const optional = screen.getAllByRole("radio", { name: "Optional" })[1];
      await user.click(optional);
      await user.click(screen.getByRole("button", { name: "Accept" }));
      const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(post?.[0]).toBe("/r/review");
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ decision: "ACCEPT", revisionId: "v1", marks: [{ itemId: "i1", required: true }, { itemId: "i2", required: false }] });
    });

    it("blocks accepting with nothing required, and returns only with a reason", async () => {
      const view = withRequest("AWAITING_REVIEW", { canReview: true });
      (view.request as { revisions: unknown[] }).revisions = [{ ...REVISION, items: [REVISION.items[0]] }];
      const fetchMock = vi.fn(async (_url: string, init?: RequestInit) => (init?.method === "POST" ? json({ ok: true }) : json(view)));
      vi.stubGlobal("fetch", fetchMock);
      const user = userEvent.setup();
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      await user.click(await screen.findByRole("radio", { name: "Optional" }));
      expect((screen.getByRole("button", { name: "Accept" }) as HTMLButtonElement).disabled).toBe(true);
      const ret = screen.getByRole("button", { name: "Return to the owner" }) as HTMLButtonElement;
      expect(ret.disabled).toBe(true);
      await user.type(screen.getByLabelText("Return reason for A.5.1"), "Wrong period");
      await user.click(ret);
      const post = fetchMock.mock.calls.find(([, init]) => init?.method === "POST");
      expect(JSON.parse(String(post?.[1]?.body))).toEqual({ decision: "RETURN", revisionId: "v1", reason: "Wrong period" });
    });

    it("tells Accepted Evidence from an Accepted owner attestation, with the marks of a decided revision", async () => {
      const accepted = { ...REVISION, decision: "ACCEPTED", decidedBy: "Rita Reviewer", decidedAt: "2027-03-05T10:00:00.000Z", outcome: "EVIDENCE", items: [{ ...REVISION.items[0], required: true }, { ...REVISION.items[1], required: false }] };
      const view = withRequest("RETURNED", { lastAccepted: { at: "2027-03-05T10:00:00.000Z", outcome: "EVIDENCE" } });
      (view.request as { revisions: unknown[] }).revisions = [accepted, { ...REVISION, id: "v2", number: 2, decision: "ACCEPTED", decidedBy: "Rita Reviewer", decidedAt: "2027-03-06T10:00:00.000Z", outcome: "ATTESTATION", items: [], attestation: { checked: "Read the register", checkedOn: "2027-03-06" } }];
      vi.stubGlobal("fetch", vi.fn(async () => json(view)));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      expect(await screen.findByText("Accepted Evidence")).toBeTruthy();
      expect(screen.getByText("Accepted owner attestation")).toBeTruthy();
      expect(screen.getByText(/· Required/)).toBeTruthy();
      expect(screen.getByText(/· Optional/)).toBeTruthy();
      expect(screen.getByText(/Last renewal: Accepted Evidence/)).toBeTruthy();
    });
  });

  describe("a paused request (#579)", () => {
    it("shows Paused with its reason, offers no submit or review and is not marked overdue", async () => {
      const view: RenewalView = {
        ...ENABLED,
        request: { id: "q1", state: "PAUSED", dueDate: "2027-03-31", overdue: false, paused: { reason: "The System was rejected and is closed", since: "2027-04-02T10:00:00.000Z" }, revisions: [] },
      };
      vi.stubGlobal("fetch", vi.fn(async () => json(view)));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      expect(await screen.findByText("Paused, due 31 Mar 2027")).toBeTruthy();
      expect(screen.getByText(/Paused: The System was rejected and is closed/)).toBeTruthy();
      expect(screen.queryByText(/overdue/i)).toBeNull();
      expect(screen.queryByRole("button", { name: /Submit|Accept/ })).toBeNull();
    });

    it("says why renewal isn't requested here when the target is fully inherited and no request is open", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => json({ ...ENABLED, ineligibleReason: "Fully inherited from the Organization: renewal is requested there" })));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      expect(await screen.findByText(/Not requested here: Fully inherited from the Organization/)).toBeTruthy();
    });

    it("shows the note in place of the Set up button when no setup exists and the coverage is fully inherited", async () => {
      vi.stubGlobal("fetch", vi.fn(async () => json({ ...EMPTY, canManage: true, ineligibleReason: "Fully inherited from the Organization: renewal is requested there" })));
      render(<EvidenceRenewalCard endpoint="/r" controlCode="A.5.1" />);
      expect(await screen.findByText(/Not set up here: Fully inherited from the Organization/)).toBeTruthy();
      expect(screen.queryByRole("button", { name: "Set up renewal" })).toBeNull();
    });
  });
});
