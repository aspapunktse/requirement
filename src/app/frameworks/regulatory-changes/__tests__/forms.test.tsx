import { afterEach, describe, expect, it, vi } from "vitest";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { DecisionForm } from "../DecisionForm";
import { RegulatoryChangeForm } from "../RegulatoryChangeForm";

const push = vi.fn();
const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ push, refresh }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  push.mockClear();
  refresh.mockClear();
});

const frameworks = [
  { id: "a", label: "Framework A", owners: [{ id: "me", name: "Me" }, { id: "fo", name: "Owner A" }] },
  { id: "b", label: "Framework B", owners: [{ id: "me", name: "Me" }] },
];

const fill = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

describe("Regulatory Change forms (#630)", () => {
  it("offers the chosen Framework's owners and posts the change", async () => {
    const fetchMock = vi.fn(async () => Response.json({ change: { id: "new" } }, { status: 201 }));
    vi.stubGlobal("fetch", fetchMock);
    render(<RegulatoryChangeForm frameworks={frameworks} currentUserId="me" />);

    fill("Framework", "a");
    fill("Owner", "fo");
    fill("Framework", "b");
    expect((screen.getByLabelText("Owner") as HTMLSelectElement).value).toBe("me");
    expect(screen.queryByRole("option", { name: "Owner A" })).toBeNull();

    fill("Title", "T");
    fill("Source link", "https://example.org");
    fill("Summary", "S");
    fill("Publication date", "2026-01-01");
    fill("Effective date", "2026-02-01");
    fill("Action deadline", "2026-03-01");
    fireEvent.submit(screen.getByRole("form"));

    await waitFor(() => expect(push).toHaveBeenCalledWith("/frameworks/regulatory-changes/new"));
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe("/api/regulatory-changes");
    expect(JSON.parse(init.body as string)).toMatchObject({ frameworkId: "b", ownerId: "me", title: "T", actionDeadline: "2026-03-01" });
  });

  it("shows why a decision was refused", async () => {
    vi.stubGlobal("fetch", vi.fn(async () => Response.json({ error: "Applicability has already been decided" }, { status: 409 })));
    render(<DecisionForm changeId="c1" />);
    fireEvent.click(screen.getByLabelText("Applies"));
    fill("Reason", "Because");
    fireEvent.submit(screen.getByRole("form"));
    expect((await screen.findByRole("alert")).textContent).toContain("already been decided");
    expect(refresh).not.toHaveBeenCalled();
  });
});
