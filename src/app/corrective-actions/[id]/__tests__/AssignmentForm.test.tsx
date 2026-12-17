import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";

vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { AssignmentForm } from "../AssignmentForm";

const assignees = [{ id: "u1", name: "Ada" }, { id: "u2", name: "Bo" }];
const stale = { id: "gone", name: "Gone", eligible: false };

function setup(dueDate: string | null = "2030-01-01") {
  const fetchMock = vi.fn(async () => new Response("{}", { status: 200 }));
  vi.stubGlobal("fetch", fetchMock);
  render(<AssignmentForm actionId="a1" assignees={assignees} current={stale} dueDate={dueDate} />);
  return fetchMock;
}
const sent = (fetchMock: ReturnType<typeof setup>) => JSON.parse((fetchMock.mock.calls[0] as unknown as [string, { body: string }])[1].body);

describe("AssignmentForm (#587)", () => {
  afterEach(() => {
    cleanup();
    vi.unstubAllGlobals();
  });

  it("sends only the due date when only it changed, so a stale assignee isn't resent", async () => {
    const fetchMock = setup();
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "2030-02-02" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sent(fetchMock)).toEqual({ dueDate: "2030-02-02" });
  });

  it("sends only the assignee when only it changed, and null when the date is cleared", async () => {
    const fetchMock = setup();
    fireEvent.change(screen.getByLabelText("Assignee"), { target: { value: "u2" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));
    expect(sent(fetchMock)).toEqual({ assigneeId: "u2" });
    fireEvent.change(screen.getByLabelText("Due date"), { target: { value: "" } });
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect((JSON.parse((fetchMock.mock.calls[1] as unknown as [string, { body: string }])[1].body))).toEqual({ assigneeId: "u2", dueDate: null });
  });

  it("sends nothing when nothing changed", () => {
    const fetchMock = setup();
    fireEvent.click(screen.getByRole("button", { name: "Save" }));
    expect(fetchMock).not.toHaveBeenCalled();
    expect(screen.getByRole("alert").textContent).toBe("Nothing to save");
  });
});
