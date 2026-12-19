import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { WaiverEndForm } from "../WaiverEndForm";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

afterEach(() => {
  cleanup();
  refresh.mockClear();
  vi.unstubAllGlobals();
});

const json = (body: unknown, status: number) => new Response(JSON.stringify(body), { status });

describe("WaiverEndForm (#605)", () => {
  it("asks for a reason before sending anything", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverEndForm mode="withdraw" approvalId="w1" controlCode="A.1" />);
    await user.click(screen.getByRole("button", { name: "Withdraw the request" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("A written reason is required");
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it.each([
    ["withdraw", "Withdraw the request", "withdrawal"],
    ["revoke", "Revoke the approval", "revocation"],
  ] as const)("%s posts the reason to its own route and refreshes", async (mode, button, path) => {
    const fetchMock = vi.fn().mockResolvedValue(json({ waiverApproval: { id: "w1" } }, 200));
    vi.stubGlobal("fetch", fetchMock);
    const user = userEvent.setup();
    render(<WaiverEndForm mode={mode} approvalId="w1" controlCode="A.1" />);
    await user.type(screen.getByLabelText(/^Reason/), "Because");
    await user.click(screen.getByRole("button", { name: button }));
    await vi.waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe(`/api/waiver-approvals/w1/${path}`);
    expect(JSON.parse(init.body)).toEqual({ reason: "Because" });
  });

  it("shows a refusal and refreshes to the server's state after a 409", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(json({ error: "Only a current approval can be revoked" }, 409)));
    const user = userEvent.setup();
    render(<WaiverEndForm mode="revoke" approvalId="w1" controlCode="A.1" />);
    await user.type(screen.getByLabelText(/^Reason/), "Because");
    await user.click(screen.getByRole("button", { name: "Revoke the approval" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only a current approval can be revoked");
    expect(refresh).toHaveBeenCalled();
  });
});
