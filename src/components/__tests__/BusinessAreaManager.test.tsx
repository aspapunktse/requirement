import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { BusinessAreaManager } from "../BusinessAreaManager";

describe("BusinessAreaManager", () => {
  let areas: { id: string; name: string; description: string | null }[];

  beforeEach(() => {
    areas = [{ id: "a1", name: "Group Functions", description: null }];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: { method?: string; body?: string }) => {
        const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
        if (url === "/api/business-areas" && init?.method === "POST") {
          const { name } = JSON.parse(init.body!);
          areas = [...areas, { id: "a2", name, description: null }];
          return json({ businessArea: areas[1] }, 201);
        }
        if (url === "/api/business-areas") return json({ businessAreas: areas });
        if (url === "/api/business-units") return json({ businessUnits: [{ id: "u1", name: "Finance", description: null, businessAreaId: null }] });
        return json({}, 404);
      }),
    );
  });

  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("offers a newly added Business Area in each Business Unit's select without a reload", async () => {
    render(<BusinessAreaManager />);
    const select = await screen.findByLabelText("Business Area for Finance");
    expect(within(select).queryByRole("option", { name: "Revenue" })).toBeNull();

    await userEvent.type(screen.getByLabelText("Name"), "Revenue");
    await userEvent.click(screen.getByRole("button", { name: "Create" }));

    await waitFor(() => expect(within(screen.getByLabelText("Business Area for Finance")).getByRole("option", { name: "Revenue" })).toBeInTheDocument());
  });

  it("shows the error and not the loading text when the load fails", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: "boom" }), { status: 500 })));
    render(<BusinessAreaManager />);
    expect(await screen.findByText("Failed to load Business Areas and Business Units")).toBeInTheDocument();
    expect(screen.queryByText("Loading Business Units…")).toBeNull();
  });
});
