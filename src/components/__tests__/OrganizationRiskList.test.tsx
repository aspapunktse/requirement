import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { OrganizationRiskList, type OrganizationRisk } from "../OrganizationRiskList";

const risk: OrganizationRisk = {
  id: "r1",
  title: "A.5.1: Policies (Internal Audit Nonconformity)",
  description: "Found wanting",
  severity: "MEDIUM",
  likelihood: "MEDIUM",
  status: "OPEN",
  source: "AD_HOC",
  mitigationPlan: null,
  ownerId: null,
  owner: null,
  controlAssessment: null,
  checkUp: { id: "c1" },
  controlCode: "A.5.1",
  createdAt: "2026-01-02T00:00:00.000Z",
};
const TODAY = "2026-06-01";
const open = (user: ReturnType<typeof userEvent.setup>, title = risk.title) => user.click(screen.getByRole("button", { name: title }));
const owners = [{ id: "u1", name: "Rita Risk" }];

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("OrganizationRiskList (#157)", () => {
  it("saves status, mitigation plan and owner to /api/risks/[id] and shows the saved Risk", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce({ ok: true, json: async () => ({ risk: { ...risk, status: "MITIGATED", mitigationPlan: "Rewrite" } }) })
      .mockResolvedValueOnce({
        ok: true,
        json: async () => ({ risk: { ...risk, status: "MITIGATED", mitigationPlan: "Rewrite", ownerId: "u1", owner: { id: "u1", name: "Rita Risk" } } }),
      });
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<OrganizationRiskList initialRisks={[risk]} canManage canOpenCheckUp owners={owners} today={TODAY} />);
    await open(user);
    expect(screen.getByRole("heading", { name: "Manage the Risk" })).toHaveFocus();

    expect(screen.getByRole("link", { name: "see the finding" })).toHaveAttribute("href", "/check-ups/c1");
    await user.selectOptions(screen.getByLabelText(`Status for ${risk.title}`), "MITIGATED");
    await user.type(screen.getByLabelText(`Mitigation plan for ${risk.title}`), "Rewrite");
    await user.click(screen.getByRole("button", { name: "Save" }));

    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    expect(url).toBe("/api/risks/r1");
    expect(init.method).toBe("PATCH");
    expect(JSON.parse(init.body as string)).toEqual({ status: "MITIGATED", mitigationPlan: "Rewrite" });

    // The owner is saved on its own (#360).
    await user.selectOptions(await screen.findByLabelText(`Owner for ${risk.title}`), "u1");
    await user.click(screen.getByRole("button", { name: "Save owner" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    const [ownerUrl, ownerInit] = fetchMock.mock.calls[1] as [string, RequestInit];
    expect(ownerUrl).toBe("/api/risks/r1");
    expect(JSON.parse(ownerInit.body as string)).toEqual({ ownerId: "u1" });
    await waitFor(() => expect(screen.getByLabelText(`Owner for ${risk.title}`)).toHaveValue("u1"));
    expect(screen.getByRole("button", { name: "Save owner" })).toBeDisabled();
  });

  it("shows the Risk Source (#322)", async () => {
    const user = userEvent.setup();
    render(<OrganizationRiskList initialRisks={[{ ...risk, source: "AUDIT_FINDING" }]} canManage={false} canOpenCheckUp={false} owners={owners} today={TODAY} />);
    await open(user);
    expect(screen.getByText("Source: Audit finding")).toBeInTheDocument();
  });

  it("is read-only without canManage, and links the finding only to those who may open it", async () => {
    const user = userEvent.setup();
    render(<OrganizationRiskList initialRisks={[risk]} canManage={false} canOpenCheckUp={false} owners={owners} today={TODAY} />);
    await open(user);
    expect(screen.queryByLabelText(`Owner for ${risk.title}`)).toBeNull();
    expect(screen.queryByRole("button", { name: "Save" })).toBeNull();
    expect(screen.queryByRole("link", { name: "see the finding" })).toBeNull();
    expect(screen.getByText(/Opened by an Internal Audit Nonconformity/)).toBeInTheDocument();
  });

  it("says so when there are none", () => {
    render(<OrganizationRiskList initialRisks={[]} canManage canOpenCheckUp owners={owners} today={TODAY} />);
    expect(screen.getByText(/No Organization Risks/)).toBeInTheDocument();
  });

  it("filters by stat card and selects, links the System register and closes the panel back to its row", async () => {
    const user = userEvent.setup();
    const late = { ...risk, id: "r2", title: "Late one", severity: "HIGH" as const, deadline: "2026-05-01", ownerId: "u1", owner: owners[0] };
    const done = { ...risk, id: "r3", title: "Done one", status: "MITIGATED" as const, deadline: "2026-05-01" };
    render(<OrganizationRiskList initialRisks={[risk, late, done]} canManage canOpenCheckUp owners={owners} today={TODAY} />);
    const titles = () => [risk.title, late.title, done.title].filter((t) => screen.queryByRole("button", { name: t }));
    const stat = (name: RegExp) => within(screen.getByRole("region", { name: "Filter Risks" })).getByRole("button", { name });

    expect(screen.getByRole("link", { name: "System Risks" })).toHaveAttribute("href", "/risks");
    await user.click(stat(/^Past deadline/));
    expect(stat(/^Past deadline/)).toHaveAttribute("aria-pressed", "true");
    expect(titles()).toEqual([late.title]);
    await user.click(stat(/^Unassigned/));
    expect(titles()).toEqual([risk.title]);
    await user.click(stat(/^Unassigned/));
    await user.selectOptions(screen.getByLabelText("Filter by owner"), "u1");
    expect(titles()).toEqual([late.title]);
    await user.selectOptions(screen.getByLabelText("Filter by severity"), "MEDIUM");
    expect(screen.getByText("No Organization Risks match these filters.")).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Clear filters" }));
    await user.selectOptions(screen.getByLabelText("Filter by status"), "MITIGATED");
    expect(titles()).toEqual([done.title]);

    await open(user, done.title);
    expect(screen.getByRole("button", { name: done.title }).closest("tr")).toHaveAttribute("aria-current", "true");
    await user.click(screen.getByRole("button", { name: "Close" }));
    expect(screen.getByRole("button", { name: done.title })).toHaveFocus();
    expect(screen.queryByRole("heading", { name: "Manage the Risk" })).toBeNull();
  });
});
