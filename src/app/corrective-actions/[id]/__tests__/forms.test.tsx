import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { SubmitRevisionForm } from "../SubmitRevisionForm";
import { DecisionForm } from "../DecisionForm";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

describe("SubmitRevisionForm (#588)", () => {
  async function fill(user: ReturnType<typeof userEvent.setup>) {
    await user.type(screen.getByLabelText("What did you fix?"), "Enabled MFA");
    await user.type(screen.getByLabelText("Reference 1 URL"), "https://example.com/mfa");
    await user.type(screen.getByLabelText("Reference 1 version or note"), "v2");
  }

  it("asks for a description and a reference before sending anything", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SubmitRevisionForm actionId="ca1" resubmitting={false} evidenceOf="the System's" />);
    await user.click(screen.getByRole("button", { name: "Submit for verification" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Describe what you fixed");
    await user.type(screen.getByLabelText("What did you fix?"), "Enabled MFA");
    await user.click(screen.getByRole("button", { name: "Submit for verification" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Add at least one evidence reference");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("posts the revision with blank rows left out and refreshes the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ revision: { id: "r1" } }, 201));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<SubmitRevisionForm actionId="ca1" resubmitting={false} evidenceOf="the System's" />);
    await fill(user);
    await user.click(screen.getByRole("button", { name: "+ Add another reference" }));
    expect(screen.getByLabelText("Reference 2 URL")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Submit for verification" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/corrective-actions/ca1/revisions");
    expect(JSON.parse(init.body)).toEqual({ description: "Enabled MFA", references: [{ url: "https://example.com/mfa", note: "v2" }] });
  });

  it("labels a resubmission, says the references stay off the Evidence, and shows the server's refusal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "A revision is already waiting for verification" }, 409)));
    const user = userEvent.setup();
    render(<SubmitRevisionForm actionId="ca1" resubmitting evidenceOf="the Control's" />);
    expect(screen.getByText(/not added to the Control's Evidence/)).toBeInTheDocument();
    await fill(user);
    await user.click(screen.getByRole("button", { name: "Resubmit for verification" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already waiting");
    expect(refresh).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Resubmit for verification" })).toBeEnabled();
  });
});

describe("DecisionForm (#588)", () => {
  it("verifies without a reason", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ correctiveAction: {} }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<DecisionForm actionId="ca1" revisionId="r1" revisionNumber={2} assigneeName="Sam" />);
    await user.click(screen.getByRole("button", { name: "Verify revision 2" }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/corrective-actions/ca1/revisions/r1/decision");
    expect(JSON.parse(init.body)).toEqual({ decision: "VERIFIED", reason: "" });
  });

  it("won't return without a reason, and returns with one", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ correctiveAction: {} }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<DecisionForm actionId="ca1" revisionId="r1" revisionNumber={1} assigneeName="Sam" />);
    await user.click(screen.getByRole("button", { name: "Return to Sam" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A reason is required to return a revision");
    expect(fetchMock).not.toHaveBeenCalled();
    await user.type(screen.getByLabelText(/Reason/), "The link is private");
    await user.click(screen.getByRole("button", { name: "Return to Sam" }));
    await vi.waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ decision: "RETURNED", reason: "The link is private" });
  });

  it("shows the refusal and reloads the page when another Internal Auditor decided first", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "This revision has already been decided" }, 409)));
    const user = userEvent.setup();
    render(<DecisionForm actionId="ca1" revisionId="r1" revisionNumber={1} assigneeName={null} />);
    await user.click(screen.getByRole("button", { name: "Verify revision 1" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already been decided");
    expect(refresh).toHaveBeenCalled();
  });
});
