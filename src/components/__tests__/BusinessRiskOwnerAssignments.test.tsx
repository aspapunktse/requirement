import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { BusinessRiskOwnerAssignments } from "../BusinessRiskOwnerAssignments";

/** The Business Risk Owner scopes screen (#55) keeps a deactivated User's scopes visible and removable (#365). */
const json = (body: unknown, status = 200) => Promise.resolve(new Response(JSON.stringify(body), { status }));
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  fetchMock = vi.fn((input: string | URL | Request, init?: RequestInit) => {
    const url = String(input);
    if (url.startsWith("/api/users?")) {
      return json({ users: [{ id: "u-gone", name: "Gail Gone", email: "gail@example.com", deactivatedAt: "2026-11-01T00:00:00.000Z" }] });
    }
    if (url === "/api/business-units") return json({ businessUnits: [{ id: "bu-1", name: "Retail" }, { id: "bu-2", name: "Wholesale" }] });
    if (url === "/api/frameworks") return json({ frameworks: [] });
    if (url.endsWith("/business-unit-scopes")) return json({ businessUnits: [{ id: "bu-1", name: "Retail" }] });
    if (url.endsWith("/framework-scopes")) return json({ frameworks: [] });
    if (url.includes("/business-unit-scopes/") && init?.method === "DELETE") return json({ businessUnits: [] });
    return json({}, 404);
  });
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("BusinessRiskOwnerAssignments with a deactivated User (#365)", () => {
  it("asks for deactivated Users, marks them, lets an existing scope be removed and blocks adding a new one", async () => {
    render(<BusinessRiskOwnerAssignments />);
    expect(await screen.findByText(/Gail Gone \(deactivated\)/)).toBeInTheDocument();
    expect(fetchMock.mock.calls[0][0]).toBe("/api/users?role=BUSINESS_RISK_OWNER&includeDeactivated=1");

    const retail = screen.getByRole("checkbox", { name: "Retail" });
    expect(retail).toBeChecked();
    expect(retail).toBeEnabled();
    expect(screen.getByRole("checkbox", { name: "Wholesale" })).toBeDisabled();

    await userEvent.click(retail);
    expect(fetchMock).toHaveBeenCalledWith("/api/users/u-gone/business-unit-scopes/bu-1", expect.objectContaining({ method: "DELETE" }));
    expect(await screen.findByRole("checkbox", { name: "Retail" })).not.toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Retail" })).toBeDisabled();
  });
});
