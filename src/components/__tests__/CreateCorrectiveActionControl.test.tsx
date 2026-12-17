import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { CreateCorrectiveActionControl } from "../CreateCorrectiveActionControl";

const push = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh: vi.fn() }) }));

afterEach(() => {
  cleanup();
  push.mockClear();
  vi.unstubAllGlobals();
});

describe("CreateCorrectiveActionControl (#586)", () => {
  it("shows an error and re-enables the button when the request itself fails", async () => {
    vi.stubGlobal("fetch", vi.fn().mockRejectedValue(new TypeError("network down")));
    const user = userEvent.setup();
    render(<CreateCorrectiveActionControl checkUpId="cu1" />);
    await user.click(screen.getByRole("button", { name: "Create Corrective Action" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(/didn't reach the server/);
    expect(screen.getByRole("button", { name: "Create Corrective Action" })).toBeEnabled();
    expect(push).not.toHaveBeenCalled();
  });

  it("shows the server's refusal", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ error: "This Check-up already has a Corrective Action" }), { status: 409 })));
    const user = userEvent.setup();
    render(<CreateCorrectiveActionControl checkUpId="cu1" />);
    await user.click(screen.getByRole("button", { name: "Create Corrective Action" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("already has a Corrective Action");
  });

  it("goes to the new action on success", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({ correctiveAction: { id: "ca1" } }), { status: 201 })));
    const user = userEvent.setup();
    render(<CreateCorrectiveActionControl checkUpId="cu1" />);
    await user.click(screen.getByRole("button", { name: "Create Corrective Action" }));
    await vi.waitFor(() => expect(push).toHaveBeenCalledWith("/corrective-actions/ca1"));
  });
});
