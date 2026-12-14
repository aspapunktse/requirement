import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { ReviewPageView } from "@/lib/vendor-review-submission";
import { VendorReviewPage } from "../[reviewId]/VendorReviewPage";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const view = (over: Partial<ReviewPageView> = {}, can: Partial<ReviewPageView["can"]> = {}): ReviewPageView => ({
  review: {
    id: "r1",
    vendorId: "v1",
    vendorName: "Acme",
    dueDate: "2027-05-31",
    state: "OPEN",
    owner: { id: "u1", name: "Olga Owner" },
    reviewer: { id: "u2", name: "Rita Reviewer" },
    submittedAt: null,
    returnedAt: null,
    returnComment: null,
    templateVersion: 1,
  },
  can: { answer: true, submit: true, return: false, changeScope: false, decide: false, acknowledge: false, scopeChangedSinceSubmission: false, ...can },
  questions: [
    { id: "q1", text: "ISO 27001?", helpText: "Attach it", answerType: "YES_NO_NA" },
    { id: "q2", text: "Incident process", helpText: null, answerType: "FREE_TEXT" },
  ],
  answers: [],
  evidence: [{ id: "e1", title: "SOC 2", url: "https://example.com/soc2", reference: null, systems: [{ id: "s1", name: "Payroll" }] }],
  scope: [{ id: "s1", name: "Payroll", closed: false }, { id: "s2", name: "Intranet", closed: true }],
  gaps: [{ id: "s2", name: "Intranet" }],
  hiddenGapCount: 0,
  addable: [{ id: "s3", name: "Wiki" }],
  decision: null,
  followUps: [],
  carriedFollowUps: [],
  decideOptions: null,
  revisions: [],
  history: [],
  ...over,
});
const bodyOf = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body as string);

describe("VendorReviewPage", () => {
  it("names every radio, and the evidence fields", () => {
    render(<VendorReviewPage view={view()} />);
    for (const name of ["Yes", "No", "Not applicable"]) expect(screen.getByRole("radio", { name })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "Title" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: "URL" })).toBeInTheDocument();
    expect(screen.getByRole("textbox", { name: /^Reference/ })).toBeInTheDocument();
  });

  it("doesn't claim full coverage while a gap on a System the reader can't see remains", () => {
    const { rerender } = render(<VendorReviewPage view={view({ gaps: [], hiddenGapCount: 1 })} />);
    expect(screen.queryByText(/Every System in scope is covered/)).not.toBeInTheDocument();
    expect(screen.getByText("1 gap on a System you can't see. The reviewer can see it.")).toBeInTheDocument();
    rerender(<VendorReviewPage view={view({ hiddenGapCount: 2 })} />);
    expect(screen.getByText("2 more gaps on Systems you can't see. The reviewer can see them.")).toBeInTheDocument();
    rerender(<VendorReviewPage view={view({ gaps: [], hiddenGapCount: 0 })} />);
    expect(screen.getByText("Every System in scope is covered by evidence.")).toBeInTheDocument();
  });

  it("shows the questions, evidence, scope and gaps", () => {
    render(<VendorReviewPage view={view()} />);
    expect(screen.getByText(/ISO 27001\?/)).toBeInTheDocument();
    expect(screen.getByRole("list", { name: "Evidence references" })).toHaveTextContent("SOC 2");
    expect(screen.getByRole("list", { name: "Evidence references" })).toHaveTextContent("Payroll");
    expect(screen.getByRole("list", { name: "Systems in scope" })).toHaveTextContent("Intranet Closed");
    expect(screen.getByRole("list", { name: "Coverage gaps" })).toHaveTextContent("Intranet: no evidence covers this System");
  });

  it("saves the answers and then submits", async () => {
    const user = userEvent.setup();
    render(<VendorReviewPage view={view()} />);
    await user.click(screen.getByRole("radio", { name: "Yes" }));
    await user.type(screen.getByLabelText("Comment on question 1"), "Cert 2025");
    await user.type(screen.getByLabelText("Answer to question 2"), "Runbook");
    await user.click(screen.getByRole("button", { name: "Submit for review" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/reviews/r1/answers");
    expect(bodyOf(0)).toEqual({ answers: [{ questionId: "q1", choice: "YES", comment: "Cert 2025" }, { questionId: "q2", text: "Runbook" }] });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/vendors/v1/reviews/r1/submit");
  });

  it("adds a System-specific reference", async () => {
    const user = userEvent.setup();
    render(<VendorReviewPage view={view()} />);
    await user.type(screen.getByRole("textbox", { name: "Title" }), "Pen test");
    await user.type(screen.getByRole("textbox", { name: "URL" }), "https://example.com/pt");
    await user.click(screen.getByRole("checkbox", { name: "Covers particular Systems only" }));
    await user.click(screen.getByRole("checkbox", { name: "Intranet" }));
    await user.click(screen.getByRole("button", { name: "Add reference" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(bodyOf(0)).toEqual({ title: "Pen test", url: "https://example.com/pt", reference: null, systemIds: ["s2"] });
  });

  it("gives the owner no edit controls once submitted, and the reviewer a scope change that needs a reason", async () => {
    const user = userEvent.setup();
    const { rerender } = render(<VendorReviewPage view={view({}, { answer: false, submit: false })} />);
    expect(screen.queryByRole("button", { name: "Submit for review" })).toBeNull();
    expect(screen.queryByRole("button", { name: /^Remove SOC 2/ })).toBeNull();
    rerender(<VendorReviewPage view={view({}, { answer: false, submit: false, changeScope: true, return: true, decide: false, acknowledge: false })} />);
    await user.click(screen.getByRole("button", { name: "Remove Intranet from the scope" }));
    const submit = screen.getByRole("button", { name: "Remove from scope" });
    expect(submit).toBeDisabled();
    await user.type(screen.getByLabelText("Reason"), "Decommissioned");
    await user.click(submit);
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/reviews/r1/scope");
    expect(bodyOf(0)).toEqual({ action: "remove", systemId: "s2", reason: "Decommissioned" });
  });

  it("returns a submitted review with a comment and shows the return comment to the owner", async () => {
    const user = userEvent.setup();
    render(<VendorReviewPage view={view({}, { answer: false, submit: false, return: true })} />);
    await user.click(screen.getByRole("button", { name: "Return for updates" }));
    await user.type(screen.getByLabelText("Comment for the owner"), "Add the Wiki evidence");
    await user.click(screen.getByRole("button", { name: "Return for updates" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(bodyOf(0)).toEqual({ comment: "Add the Wiki evidence" });
    cleanup();
    const returned = view().review;
    render(<VendorReviewPage view={view({ review: { ...returned, returnedAt: "2027-05-02T00:00:00.000Z", returnComment: "Add the Wiki evidence" } })} />);
    expect(screen.getByRole("status")).toHaveTextContent("Add the Wiki evidence");
  });

  it("shows an error from the server", async () => {
    fetchMock.mockImplementationOnce(() => Promise.resolve(new Response(JSON.stringify({ error: "The review is submitted" }), { status: 409 })));
    const user = userEvent.setup();
    render(<VendorReviewPage view={view()} />);
    await user.click(screen.getByRole("button", { name: "Submit for review" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("The review is submitted");
  });
  describe("the decision (#570)", () => {
    const options = { people: [{ id: "u9", name: "Dana Doer" }], recipients: [{ id: "u7", name: "Ada Admin" }], risks: [{ id: "k1", title: "Supplier outage" }] };
    const deciding = (over: Partial<ReviewPageView> = {}) => view({ decideOptions: options, ...over }, { answer: false, submit: false, return: true, decide: true });

    it("blocks a plain Approved while there is a gap, and sends an escalation with its recipient", async () => {
      const user = userEvent.setup();
      render(<VendorReviewPage view={deciding()} />);
      expect(screen.getByRole("radio", { name: "Approved" })).toBeDisabled();
      expect(screen.getByText(/coverage gap/)).toBeInTheDocument();
      await user.click(screen.getByRole("radio", { name: "Escalated" }));
      const submit = screen.getByRole("button", { name: "Record the decision" });
      expect(submit).toBeDisabled();
      await user.type(screen.getByLabelText("Rationale"), "No certificate");
      expect(submit).toBeDisabled();
      await user.selectOptions(screen.getByLabelText("Escalate to"), "u7");
      await user.click(submit);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/reviews/r1/decision");
      expect(bodyOf(0)).toEqual({ decision: "ESCALATED", rationale: "No certificate", escalateToId: "u7" });
      expect(refresh).toHaveBeenCalled();
    });

    it("sends each follow-up with an owner, a date and an optional Risk, and needs them all", async () => {
      const user = userEvent.setup();
      render(<VendorReviewPage view={deciding({ gaps: [], hiddenGapCount: 0 })} />);
      expect(screen.getByRole("radio", { name: "Approved" })).toBeEnabled();
      await user.click(screen.getByRole("radio", { name: "Approved with follow-up" }));
      await user.type(screen.getByLabelText("Rationale"), "Open actions");
      const submit = screen.getByRole("button", { name: "Record the decision" });
      expect(submit).toBeDisabled();
      await user.type(screen.getByLabelText("Action"), "Renew the DPA");
      await user.selectOptions(screen.getByLabelText("Owner"), "u9");
      expect(submit).toBeDisabled();
      await user.type(screen.getByLabelText("Due date"), "2027-09-01");
      await user.selectOptions(screen.getByLabelText("Linked Risk (optional)"), "k1");
      await user.click(submit);
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(bodyOf(0)).toEqual({ decision: "APPROVED_WITH_FOLLOW_UP", rationale: "Open actions", followUps: [{ title: "Renew the DPA", ownerId: "u9", dueDate: "2027-09-01", riskId: "k1" }] });
    });

    it("shows a message instead of the form when the scope changed after submission", () => {
      render(<VendorReviewPage view={view({ decideOptions: null }, { answer: false, submit: false, return: true, decide: false, scopeChangedSinceSubmission: true })} />);
      expect(screen.getByText(/The scope changed after submission: return the review so the owner can resubmit/)).toBeInTheDocument();
      expect(screen.queryByRole("button", { name: "Record the decision" })).toBeNull();
    });

    it("shows no decision form to anyone who can't decide", () => {
      render(<VendorReviewPage view={view()} />);
      expect(screen.queryByRole("form", { name: "Decide the review" })).toBeNull();
    });

    it("shows the decision, lets the recipient acknowledge it, and lists follow-ups with a Risk link only when given", async () => {
      const user = userEvent.setup();
      const followUp = { id: "f1", title: "Renew the DPA", owner: { id: "u9", name: "Dana Doer" }, dueDate: "2027-09-01", overdue: false, done: null, risk: null, canMarkDone: true, fromReviewDue: "2027-05-31" };
      render(
        <VendorReviewPage
          view={view(
            {
              review: { ...view().review, state: "COMPLETED" },
              decision: { kind: "ESCALATED", rationale: "No certificate", decidedBy: "Rita Reviewer", decidedAt: "2027-05-20T00:00:00.000Z", escalatedTo: { id: "u7", name: "Ada Admin" }, acknowledged: null },
              followUps: [followUp, { ...followUp, id: "f2", title: "Pen test", canMarkDone: false, risk: { id: "k1", title: "Supplier outage", href: "/systems/s1#risk-k1" } }],
            },
            { answer: false, submit: false, acknowledge: true },
          )}
        />,
      );
      expect(screen.getByText("No certificate")).toBeInTheDocument();
      expect(screen.getByText(/Not acknowledged yet/)).toBeInTheDocument();
      expect(screen.getByRole("link", { name: "Supplier outage" })).toHaveAttribute("href", "/systems/s1#risk-k1");
      expect(screen.getAllByRole("button", { name: /^Mark .* done$/ })).toHaveLength(1);
      await user.click(screen.getByRole("button", { name: "Acknowledge the escalation" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalled());
      expect(fetchMock.mock.calls[0][0]).toBe("/api/vendors/v1/reviews/r1/acknowledge");
      await user.click(screen.getByRole("button", { name: "Mark Renew the DPA done" }));
      await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
      expect(fetchMock.mock.calls[1][0]).toBe("/api/vendors/v1/follow-ups/f1/done");
    });
  });
});
