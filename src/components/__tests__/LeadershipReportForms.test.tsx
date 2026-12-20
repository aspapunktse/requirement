import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

import { LeadershipReportCreateForm } from "../LeadershipReportCreateForm";
import { CommentaryForm, ReportingDateForm } from "../LeadershipReportDraftEditor";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let fetchMock: ReturnType<typeof vi.fn>;
const lastCall = () => {
  const [url, init] = fetchMock.mock.calls[fetchMock.mock.calls.length - 1] as [string, { method: string; body: string }];
  return { url, method: init.method, body: JSON.parse(init.body) };
};

beforeEach(() => {
  push.mockClear();
  refresh.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("LeadershipReportCreateForm (#642)", () => {
  const props = { businessUnits: [{ value: "u1", label: "Finance" }], boundaries: [{ value: "b1", label: "Cloud" }], defaultMonth: "2026-10" };

  it("posts a Business Unit scope and the month, then opens the new draft", async () => {
    fetchMock.mockResolvedValue(json({ report: { id: "r1" } }, 201));
    render(<LeadershipReportCreateForm {...props} />);
    await userEvent.selectOptions(screen.getByLabelText("Scope"), "Finance");
    await userEvent.click(screen.getByRole("button", { name: "Create draft" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/leadership-reports/r1"));
    expect(lastCall()).toEqual({ url: "/api/leadership-reports", method: "POST", body: { businessUnitId: "u1", month: "2026-10" } });
  });

  it("posts a Compliance Boundary scope as boundaryId", async () => {
    fetchMock.mockResolvedValue(json({ report: { id: "r2" } }, 201));
    render(<LeadershipReportCreateForm {...props} />);
    await userEvent.selectOptions(screen.getByLabelText("Scope"), "Cloud");
    await userEvent.click(screen.getByRole("button", { name: "Create draft" }));
    await waitFor(() => expect(push).toHaveBeenCalled());
    expect(lastCall().body).toEqual({ boundaryId: "b1", month: "2026-10" });
  });

  it("shows the server's error and does not navigate when the create fails", async () => {
    fetchMock.mockResolvedValue(json({ error: "A Leadership Report for this scope and month already exists" }, 409));
    render(<LeadershipReportCreateForm {...props} />);
    await userEvent.selectOptions(screen.getByLabelText("Scope"), "Finance");
    await userEvent.click(screen.getByRole("button", { name: "Create draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
    expect(push).not.toHaveBeenCalled();
  });

  it("shows a generic error when the request itself fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render(<LeadershipReportCreateForm {...props} />);
    await userEvent.selectOptions(screen.getByLabelText("Scope"), "Finance");
    await userEvent.click(screen.getByRole("button", { name: "Create draft" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not create the Leadership Report");
  });

  it("says there is nothing to report on when the user has no scope", () => {
    render(<LeadershipReportCreateForm businessUnits={[]} boundaries={[]} defaultMonth="2026-10" />);
    expect(screen.getByText(/no Business Unit or Compliance Boundary/)).toBeInTheDocument();
  });
});

describe("ReportingDateForm (#642)", () => {
  it("patches the new date and refreshes the page", async () => {
    fetchMock.mockResolvedValue(json({ report: {} }));
    render(<ReportingDateForm reportId="r1" reportingDate="2026-10-31" month="2026-10" />);
    expect(screen.getByRole("button", { name: "Change" })).toBeDisabled();
    const input = screen.getByLabelText("Reporting date");
    await userEvent.clear(input);
    await userEvent.type(input, "2026-10-15");
    await userEvent.click(screen.getByRole("button", { name: "Change" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(lastCall()).toEqual({ url: "/api/leadership-reports/r1", method: "PATCH", body: { reportingDate: "2026-10-15" } });
  });

  it("shows the error and does not refresh when the save fails", async () => {
    fetchMock.mockResolvedValue(json({ error: "The reporting date must be inside the month" }, 400));
    render(<ReportingDateForm reportId="r1" reportingDate="2026-10-31" month="2026-10" />);
    const input = screen.getByLabelText("Reporting date");
    await userEvent.clear(input);
    await userEvent.type(input, "2026-10-15");
    await userEvent.click(screen.getByRole("button", { name: "Change" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("inside the month");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("CommentaryForm (#642)", () => {
  const render1 = () => render(<CommentaryForm reportId="r1" measureKey="OVERDUE_RISKS" label="Overdue Risks" commentary={null} />);

  it("patches the commentary of its measure and refreshes", async () => {
    fetchMock.mockResolvedValue(json({ report: {} }));
    render1();
    expect(screen.getByRole("button", { name: "Save commentary" })).toBeDisabled();
    await userEvent.type(screen.getByLabelText("Commentary on Overdue Risks"), "Two being fixed");
    await userEvent.click(screen.getByRole("button", { name: "Save commentary" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(lastCall()).toEqual({ url: "/api/leadership-reports/r1/measures/OVERDUE_RISKS", method: "PATCH", body: { commentary: "Two being fixed" } });
  });

  it("shows the error and does not refresh when the save fails", async () => {
    fetchMock.mockResolvedValue(json({ error: "This Leadership Report is frozen" }, 409));
    render1();
    await userEvent.type(screen.getByLabelText("Commentary on Overdue Risks"), "Late");
    await userEvent.click(screen.getByRole("button", { name: "Save commentary" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("frozen");
    expect(refresh).not.toHaveBeenCalled();
  });

  it("shows a generic error when the request itself fails", async () => {
    fetchMock.mockRejectedValue(new Error("offline"));
    render1();
    await userEvent.type(screen.getByLabelText("Commentary on Overdue Risks"), "Late");
    await userEvent.click(screen.getByRole("button", { name: "Save commentary" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Could not save the commentary");
  });
});
