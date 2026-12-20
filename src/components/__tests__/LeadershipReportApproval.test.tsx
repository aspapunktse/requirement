import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh }) }));

import { ApproveButton, SharePanel } from "../LeadershipReportApproval";

const json = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
let fetchMock: ReturnType<typeof vi.fn>;

beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn();
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

describe("ApproveButton (#643)", () => {
  it("asks first, then POSTs the approval and refreshes", async () => {
    fetchMock.mockResolvedValue(json({ report: {} }));
    render(<ApproveButton reportId="r1" />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    expect(fetchMock).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock.mock.calls[0][0]).toBe("/api/leadership-reports/r1/approve");
    expect(fetchMock.mock.calls[0][1].method).toBe("POST");
  });

  it("sends nothing when the confirm is cancelled", async () => {
    render(<ApproveButton reportId="r1" />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await userEvent.click(screen.getByRole("button", { name: "Cancel" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("button", { name: "Approve" })).toBeTruthy();
  });

  it("shows a loading state while waiting, and the server's error without refreshing", async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    render(<ApproveButton reportId="r1" />);
    await userEvent.click(screen.getByRole("button", { name: "Approve" }));
    await userEvent.click(screen.getByRole("button", { name: "Yes, approve" }));
    expect((screen.getByRole("button", { name: "Approving…" }) as HTMLButtonElement).disabled).toBe(true);
    resolve(json({ error: "This Leadership Report is already approved." }, 409));
    expect((await screen.findByRole("alert")).textContent).toBe("This Leadership Report is already approved.");
    expect(refresh).not.toHaveBeenCalled();
  });
});

describe("SharePanel (#643)", () => {
  const candidates = [
    { id: "u1", name: "Ada", email: "ada@example.com" },
    { id: "u2", name: "Bo", email: "bo@example.com" },
    { id: "u3", name: "Cy", email: "cy@example.com" },
  ];
  const shares = [{ userId: "u3", name: "Cy", email: "cy@example.com", sharedAt: "2026-12-01T00:00:00.000Z", sharedByName: "Admin" }];

  it("POSTs the selected Users, leaves out those already shared, and refreshes", async () => {
    fetchMock.mockResolvedValue(json({ report: {} }, 201));
    render(<SharePanel reportId="r1" shares={shares} candidates={candidates} />);
    expect(screen.queryByRole("option", { name: /Cy/ })).toBeNull();
    expect((screen.getByRole("button", { name: "Share" }) as HTMLButtonElement).disabled).toBe(true);
    await userEvent.selectOptions(screen.getByLabelText("Share with"), ["u1", "u2"]);
    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe("/api/leadership-reports/r1/shares");
    expect(init.method).toBe("POST");
    expect(JSON.parse(init.body)).toEqual({ userIds: ["u1", "u2"] });
  });

  it("DELETEs the right share on Remove", async () => {
    fetchMock.mockResolvedValue(json({ report: {} }));
    render(<SharePanel reportId="r1" shares={shares} candidates={candidates} />);
    await userEvent.click(screen.getByRole("button", { name: "Remove Cy" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe("/api/leadership-reports/r1/shares/u3");
    expect(fetchMock.mock.calls[0][1].method).toBe("DELETE");
  });

  it("shows a loading state while sharing and the server's error afterwards", async () => {
    let resolve!: (response: Response) => void;
    fetchMock.mockReturnValue(new Promise<Response>((r) => (resolve = r)));
    render(<SharePanel reportId="r1" shares={[]} candidates={candidates} />);
    await userEvent.selectOptions(screen.getByLabelText("Share with"), ["u1"]);
    await userEvent.click(screen.getByRole("button", { name: "Share" }));
    expect((screen.getByRole("button", { name: "Sharing…" }) as HTMLButtonElement).disabled).toBe(true);
    resolve(json({ error: "Only an approved Leadership Report can be shared." }, 409));
    expect((await screen.findByRole("alert")).textContent).toBe("Only an approved Leadership Report can be shared.");
    expect(refresh).not.toHaveBeenCalled();
  });
});
