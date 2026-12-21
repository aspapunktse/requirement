import { render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";

const push = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: () => {}, push }) }));

import { BusinessServiceForm } from "../BusinessServiceForm";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
const choices = { systems: [{ id: "s1", name: "Payroll" }, { id: "s2", name: "HR Core" }], vendors: [{ id: "v1", name: "Bank Co" }], users: [{ id: "u1", name: "Ada" }] };

afterEach(() => {
  vi.unstubAllGlobals();
  push.mockClear();
});

describe("BusinessServiceForm (#650)", () => {
  it("sends whole-number targets, the primary System and a Vendor dependency, then opens the service", async () => {
    const fetchMock = vi.fn().mockResolvedValue(json({ service: { id: "bs1" } }, 201));
    vi.stubGlobal("fetch", fetchMock);
    render(<BusinessServiceForm choices={choices} currentUserId="u1" />);
    await userEvent.type(screen.getByLabelText("Name"), "Payroll runs");
    await userEvent.type(screen.getByLabelText("Summary"), "Salaries");
    await userEvent.type(screen.getByLabelText("Impact note"), "Late pay is a breach");
    await userEvent.click(screen.getByRole("button", { name: "Add a System" }));
    await userEvent.selectOptions(screen.getByLabelText("System"), "Payroll");
    await userEvent.click(screen.getByRole("button", { name: "Add a Vendor" }));
    await userEvent.selectOptions(screen.getByLabelText("Vendor"), "Bank Co");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    await waitFor(() => expect(push).toHaveBeenCalledWith("/systems/business-services/bs1"));
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/business-services");
    expect(JSON.parse(init.body)).toMatchObject({
      name: "Payroll runs",
      ownerId: "u1",
      recoveryTimeHours: 8,
      recoveryPointMinutes: 60,
      systems: [{ systemId: "s1", role: "PRIMARY", recoveryTimeHours: 8, recoveryPointMinutes: 60 }],
      vendors: [{ vendorId: "v1", role: "EXTERNAL_PROVIDER" }],
    });
  });

  it("moves the Primary role to the System picked as primary, so there is only one", async () => {
    vi.stubGlobal("fetch", vi.fn());
    render(<BusinessServiceForm choices={choices} currentUserId="u1" />);
    await userEvent.click(screen.getByRole("button", { name: "Add a System" }));
    await userEvent.click(screen.getByRole("button", { name: "Add a System" }));
    const roles = screen.getAllByLabelText("Recovery role");
    expect(roles.map((role) => (role as HTMLSelectElement).value)).toEqual(["PRIMARY", "SUPPORTING"]);
    await userEvent.selectOptions(roles[1], "Primary");
    expect(screen.getAllByLabelText("Recovery role").map((role) => (role as HTMLSelectElement).value)).toEqual(["SUPPORTING", "PRIMARY"]);
  });

  it("shows the server's refusal and stays on the form", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Exactly one System is the primary" }, 400)));
    render(<BusinessServiceForm choices={choices} currentUserId="u1" />);
    await userEvent.type(screen.getByLabelText("Name"), "X");
    await userEvent.type(screen.getByLabelText("Summary"), "Y");
    await userEvent.type(screen.getByLabelText("Impact note"), "Z");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Exactly one System is the primary");
    expect(push).not.toHaveBeenCalled();
    expect(within(screen.getByRole("form")).getByRole("button", { name: "Create" })).toBeEnabled();
  });
});
