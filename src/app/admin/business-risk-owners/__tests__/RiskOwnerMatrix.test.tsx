import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { RiskOwnerMatrix } from "../RiskOwnerMatrix";
import type { RiskOwnerMatrixData } from "../risk-owner-data";

const owner = (id: string, name: string, data: Partial<RiskOwnerMatrixData["owners"][number]> = {}) => ({
  id,
  name,
  email: `${id}@example.com`,
  deactivatedAt: null,
  unitIds: [] as string[],
  areaIds: [] as string[],
  frameworkIds: [] as string[],
  ...data,
});
const data: RiskOwnerMatrixData = {
  owners: [
    owner("ada", "Ada Area", { areaIds: ["area"] }),
    owner("gone", "Gail Gone", { deactivatedAt: "2026-11-01T00:00:00.000Z", unitIds: ["retail"] }),
    owner("none", "Nina None"),
  ],
  areas: [{ id: "area", name: "Commerce" }],
  units: [
    { id: "retail", name: "Retail", businessAreaId: "area" },
    { id: "hr", name: "HR", businessAreaId: null },
  ],
  frameworks: [{ id: "base", name: "ISO", version: "2022", isBase: true }],
  systems: [
    { id: "s1", name: "Shop", unitIds: ["retail"], frameworkIds: [] },
    { id: "s2", name: "Payroll", unitIds: ["hr"], frameworkIds: [] },
  ],
};
const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const box = (name: string) => screen.getByRole("checkbox", { name });
const row = (name: string) => screen.getByRole("button", { name: new RegExp(name) }).closest("tr")!;

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("RiskOwnerMatrix", () => {
  it("counts units held through a Business Area in what an owner sees, without showing them as assigned", () => {
    render(<RiskOwnerMatrix data={data} />);
    expect(box("Ada Area: Business Area Commerce")).toBeChecked();
    expect(box("Ada Area: Business Unit Retail")).not.toBeChecked();
    expect(box("Ada Area: Business Unit Retail")).toHaveAccessibleDescription("through Commerce");
    expect(row("Ada Area")).toHaveTextContent("1 System");
    expect(screen.getByRole("heading", { name: "What Ada Area sees" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Shop" }).closest("li")).toHaveTextContent("via Retail (through Commerce)");
    // Only an active owner counts in the ring.
    expect(screen.getByRole("img", { name: "1 of 2 Systems in the portfolio of some active Business Risk Owner" })).toBeInTheDocument();
  });

  it("assigns through the existing routes and follows the answer in what the owner sees", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ frameworks: [{ id: "base" }] }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<RiskOwnerMatrix data={data} />);
    await userEvent.click(box("Nina None: Framework ISO:2022"));
    expect(fetchMock).toHaveBeenCalledWith("/api/users/none/framework-scopes", expect.objectContaining({ method: "POST", body: JSON.stringify({ frameworkId: "base" }) }));
    await waitFor(() => expect(row("Nina None")).toHaveTextContent("Every System"));
    expect(screen.getByRole("heading", { name: "What Nina None sees" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Payroll" }).closest("li")).toHaveTextContent("via ISO:2022");
  });

  it("removes a Business Area, and shows a refusal without changing the box", async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(json({ businessAreas: [] })).mockResolvedValueOnce(json({ error: "Only Admins" }, 403));
    vi.stubGlobal("fetch", fetchMock);
    render(<RiskOwnerMatrix data={data} />);
    await userEvent.click(box("Ada Area: Business Area Commerce"));
    expect(fetchMock).toHaveBeenCalledWith("/api/users/ada/business-area-scopes/area", expect.objectContaining({ method: "DELETE" }));
    await waitFor(() => expect(row("Ada Area")).toHaveTextContent("Nothing yet"));
    await userEvent.click(box("Ada Area: Business Unit HR"));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only Admins");
    expect(box("Ada Area: Business Unit HR")).not.toBeChecked();
  });

  it("marks a deactivated User, lets an existing scope be removed and blocks adding a new one (#365)", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ businessUnits: [] }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RiskOwnerMatrix data={data} />);
    expect(row("Gail Gone")).toHaveTextContent("Gail Gone (deactivated)");
    expect(box("Gail Gone: Business Unit HR")).toBeDisabled();
    expect(box("Gail Gone: Business Unit Retail")).toBeEnabled();
    await userEvent.click(box("Gail Gone: Business Unit Retail"));
    expect(fetchMock).toHaveBeenCalledWith("/api/users/gone/business-unit-scopes/retail", expect.objectContaining({ method: "DELETE" }));
    await waitFor(() => expect(box("Gail Gone: Business Unit Retail")).toBeDisabled());
  });

  it("filters the owners, and says when nobody has the role", async () => {
    render(<RiskOwnerMatrix data={data} />);
    const nothing = screen.getByRole("button", { name: /See nothing yet/ });
    await userEvent.click(nothing);
    expect(nothing).toHaveAttribute("aria-pressed", "true");
    expect(screen.queryByRole("checkbox", { name: "Ada Area: Business Unit HR" })).not.toBeInTheDocument();
    expect(box("Nina None: Business Unit HR")).toBeInTheDocument();
    cleanup();
    render(<RiskOwnerMatrix data={{ ...data, owners: [] }} />);
    expect(screen.getByText(/No Users have the Business Risk Owner role yet/)).toBeInTheDocument();
  });
});
