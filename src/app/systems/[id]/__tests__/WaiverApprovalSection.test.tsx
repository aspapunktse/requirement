import { afterEach, describe, expect, it, vi } from "vitest";
import { act, cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaiverApprovalSection } from "../WaiverApprovalSection";

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const item = { id: "w1", state: "APPROVED", requestedAt: "2026-12-01T10:00:00.000Z", requestedBy: { name: "Olle Owner" }, requestedExpiry: "2027-01-10", expiresOn: "2027-01-10" };
const options = { compensatingControls: [{ id: "c2", code: "B.2", title: "Backups" }], risks: [{ id: "r1", title: "Open port" }], waivedAssessmentId: "a1", hasPending: false, currentApprovalId: null };

describe("WaiverApprovalSection (#603)", () => {
  it("lists the Control's approvals read-only, with a link to each record, and no form for a non-owner", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ waiverApprovals: [item], requestOptions: null })));
    render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest={false} />);
    expect(await screen.findByText(/requested by Olle Owner/)).toBeInTheDocument();
    expect(screen.getByText("Approved")).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Open" })).toHaveAttribute("href", "/waiver-approvals/w1");
    expect(screen.queryByRole("button", { name: "Request a waiver approval" })).not.toBeInTheDocument();
  });

  it("renders nothing when there is nothing to show and nothing the reader may request", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ waiverApprovals: [], requestOptions: null })));
    const { container } = render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest={false} />);
    await vi.waitFor(() => expect(fetch).toHaveBeenCalled());
    await act(async () => {});
    expect(container).toBeEmptyDOMElement();
  });

  it("lets the owner fill in and send a request, then reloads the list", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ waiverApprovals: [], requestOptions: options }))
      .mockResolvedValueOnce(json({ waiverApproval: { id: "w2" } }, 201))
      .mockResolvedValueOnce(json({ waiverApprovals: [{ ...item, id: "w2", state: "PENDING", expiresOn: null }], requestOptions: { ...options, hasPending: true } }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest />);
    await user.click(await screen.findByRole("button", { name: "Request a waiver approval" }));
    await user.type(screen.getByLabelText("Rationale"), "Patch ships next quarter");
    await user.type(screen.getByLabelText("Residual exposure"), "Reachable from the office network");
    await user.type(screen.getByLabelText(/Requested expiry/), "2027-01-10");
    await user.type(screen.getByLabelText(/Explanation/), "No other Control applies");
    await user.click(screen.getByRole("checkbox"));
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByText("Pending")).toBeInTheDocument();
    const [url, init] = fetchMock.mock.calls[1];
    expect(url).toBe("/api/systems/s1/waiver-approvals");
    expect(JSON.parse(init.body)).toMatchObject({
      controlId: "c1",
      rationale: "Patch ships next quarter",
      requestedExpiry: "2027-01-10",
      compensatingControlIds: [],
      compensatingExplanation: "No other Control applies",
      controlAssessmentId: "a1",
      riskId: null,
    });
    expect(screen.getByText("A request is waiting for a decision.")).toBeInTheDocument();
  });

  it("shows the server's refusal in the form", async () => {
    vi.stubGlobal(
      "fetch",
      vi
        .fn()
        .mockResolvedValueOnce(json({ waiverApprovals: [], requestOptions: options }))
        .mockResolvedValueOnce(json({ error: "The requested expiry can be at most 90 days ahead" }, 400)),
    );
    const user = userEvent.setup();
    render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest />);
    await user.click(await screen.findByRole("button", { name: "Request a waiver approval" }));
    await user.type(screen.getByLabelText("Rationale"), "r");
    await user.type(screen.getByLabelText("Residual exposure"), "e");
    await user.type(screen.getByLabelText(/Requested expiry/), "2027-12-31");
    await user.click(screen.getByRole("button", { name: "Send request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("at most 90 days");
  });

  it("offers the owner a renewal while an approval is current, sending it linked to that approval (#604)", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ waiverApprovals: [item], requestOptions: { ...options, currentApprovalId: "w1" } }))
      .mockResolvedValueOnce(json({ waiverApproval: { id: "w2" } }, 201))
      .mockResolvedValueOnce(json({ waiverApprovals: [{ ...item, id: "w2", state: "PENDING", expiresOn: null }, item], requestOptions: { ...options, hasPending: true, currentApprovalId: "w1" } }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest />);
    expect(screen.queryByRole("button", { name: "Request a waiver approval" })).not.toBeInTheDocument();
    await user.click(await screen.findByRole("button", { name: "Request a renewal" }));
    await user.type(screen.getByLabelText("Rationale"), "Still not patched");
    await user.type(screen.getByLabelText("Residual exposure"), "Same as before");
    await user.type(screen.getByLabelText(/Requested expiry/), "2027-03-01");
    await user.type(screen.getByLabelText(/Explanation/), "Nothing else applies");
    await user.click(screen.getByRole("button", { name: "Send renewal request" }));
    expect(await screen.findByText(/The current approval stands until it is approved/)).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toMatchObject({ controlId: "c1", renewsId: "w1" });
  });

  it("sends no renewal link for a fresh request after expiry", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(json({ waiverApprovals: [{ ...item, state: "EXPIRED" }], requestOptions: options }))
      .mockResolvedValueOnce(json({ waiverApproval: { id: "w2" } }, 201))
      .mockResolvedValueOnce(json({ waiverApprovals: [], requestOptions: null }));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverApprovalSection systemId="s1" controlId="c1" canRequest />);
    await user.click(await screen.findByRole("button", { name: "Request a waiver approval" }));
    await user.type(screen.getByLabelText("Rationale"), "r");
    await user.type(screen.getByLabelText("Residual exposure"), "e");
    await user.type(screen.getByLabelText(/Requested expiry/), "2027-03-01");
    await user.type(screen.getByLabelText(/Explanation/), "x");
    await user.click(screen.getByRole("button", { name: "Send request" }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(3));
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).not.toHaveProperty("renewsId");
  });
});
