import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { UNIT_HAS_REPORTS_ERROR, UNIT_IN_USE_ERROR } from "@/lib/business-unit-rules";
import { BusinessUnitRegister } from "../BusinessUnitRegister";
import type { BusinessUnitRow } from "../business-unit-data";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

const unit = (id: string, name: string, data: Partial<BusinessUnitRow> = {}): BusinessUnitRow => ({ id, name, description: null, systems: 0, leadershipReports: 0, owners: [], ...data });
const units = [
  unit("a", "Finance", { description: "Money", systems: 3, owners: [{ id: "o1", name: "Olga Owner", deactivatedAt: null, areaName: "Group Functions" }] }),
  unit("b", "Legal", { leadershipReports: 1 }),
  unit("c", "Retail", { owners: [{ id: "o2", name: "Nils Owner", deactivatedAt: "2026-11-01T00:00:00.000Z", areaName: null }] }),
];
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const renderRegister = (fetchMock = vi.fn()) => {
  vi.stubGlobal("fetch", fetchMock);
  render(<BusinessUnitRegister units={units} />);
  return fetchMock;
};
const row = (name: string) => screen.getByRole("button", { name: `Edit ${name}` }).closest("tr")!;

describe("BusinessUnitRegister", () => {
  it("shows usage and owners, saying who holds a unit through a Business Area, and filters", async () => {
    renderRegister();
    expect(row("Finance")).toHaveTextContent(/3 Systems.*Olga Owner.*through Group Functions/);
    expect(row("Retail")).toHaveTextContent(/Unused.*Nils Owner \(deactivated\)/);
    expect(screen.getByRole("img", { name: "1 of 3 Business Units in use" })).toBeInTheDocument();
    const unused = screen.getByRole("button", { name: /^Unused/ });
    await userEvent.click(unused);
    expect(unused).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("button", { name: "Edit Finance" })).not.toBeInTheDocument();
    await userEvent.type(screen.getByRole("searchbox", { name: "Search Business Units" }), "leg");
    expect(screen.queryByRole("button", { name: "Edit Retail" })).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Edit Legal" })).toBeInTheDocument();
  });

  it("refuses in the row, with the reason, for a unit Systems declare or with Leadership Reports", async () => {
    const fetchMock = renderRegister();
    await userEvent.click(screen.getByRole("button", { name: "Retire Finance" }));
    expect(screen.getByRole("alert")).toHaveTextContent(UNIT_IN_USE_ERROR);
    await userEvent.click(screen.getByRole("button", { name: "Retire Legal" }));
    expect(screen.getByRole("alert")).toHaveTextContent(UNIT_HAS_REPORTS_ERROR);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it("confirms in the row before retiring, and shows the server's refusal if it is in use by then", async () => {
    const fetchMock = renderRegister(vi.fn().mockResolvedValueOnce(json({ error: UNIT_IN_USE_ERROR }, 409)).mockResolvedValueOnce(new Response(null, { status: 204 })));
    await userEvent.click(screen.getByRole("button", { name: "Retire Retail" }));
    const confirm = screen.getByRole("group", { name: "Retire Retail?" });
    expect(confirm).toHaveTextContent("the Business Risk Owners assigned to it lose it");
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(within(confirm).getByRole("button", { name: "Retire" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(UNIT_IN_USE_ERROR);

    await userEvent.click(screen.getByRole("button", { name: "Retire Retail" }));
    await userEvent.click(within(screen.getByRole("group", { name: "Retire Retail?" })).getByRole("button", { name: "Retire" }));
    await waitFor(() => expect(screen.queryByRole("button", { name: "Edit Retail" })).not.toBeInTheDocument());
    expect(fetchMock).toHaveBeenLastCalledWith("/api/business-units/c", { method: "DELETE" });
  });

  it("edits in the row, keeping the fields and showing the reason when refused", async () => {
    const fetchMock = renderRegister(
      vi.fn()
        .mockResolvedValueOnce(json({ error: "A Business Unit with that name already exists" }, 409))
        .mockResolvedValueOnce(json({ businessUnit: { id: "c", name: "Stores", description: "Shops" } })),
    );
    await userEvent.click(screen.getByRole("button", { name: "Edit Retail" }));
    await userEvent.clear(screen.getByLabelText("Name for Retail"));
    await userEvent.type(screen.getByLabelText("Name for Retail"), "Stores");
    await userEvent.type(screen.getByLabelText("Description for Retail"), "Shops");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already exists");
    expect(screen.getByLabelText("Name for Retail")).toHaveValue("Stores");
    await userEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(await screen.findByRole("button", { name: "Edit Stores" })).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[1][1].body)).toEqual({ name: "Stores", description: "Shops" });
  });

  it("adds a unit", async () => {
    const fetchMock = renderRegister(vi.fn().mockResolvedValue(json({ businessUnit: { id: "d", name: "HR", description: null } }, 201)));
    await userEvent.click(screen.getByRole("button", { name: "Add a Business Unit" }));
    await userEvent.type(screen.getByLabelText("Name"), "HR");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("button", { name: "Edit HR" })).toBeInTheDocument();
    expect(JSON.parse(fetchMock.mock.calls[0][1].body)).toEqual({ name: "HR" });
  });
});
