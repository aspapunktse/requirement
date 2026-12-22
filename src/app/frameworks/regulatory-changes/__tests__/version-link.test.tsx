// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import { VersionLink } from "../VersionLink";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  refresh.mockReset();
});

describe("VersionLink (#631)", () => {
  it("links the picked Draft and unlinks the linked one", async () => {
    const fetch = vi.fn(async () => ({ ok: true, json: async () => ({}) }));
    vi.stubGlobal("fetch", fetch);
    render(<VersionLink changeId="c1" options={[{ id: "d1", label: "Draft one" }, { id: "d2", label: "Draft two" }]} linkedId="d1" />);
    fireEvent.change(screen.getByLabelText("Replace with"), { target: { value: "d2" } });
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(1));
    expect(fetch).toHaveBeenLastCalledWith("/api/regulatory-changes/c1/version", expect.objectContaining({ method: "PUT", body: JSON.stringify({ frameworkId: "d2" }) }));
    await waitFor(() => expect(screen.getByRole("button", { name: "Unlink" })).toBeEnabled());
    fireEvent.click(screen.getByRole("button", { name: "Unlink" }));
    await waitFor(() => expect(refresh).toHaveBeenCalledTimes(2));
    expect(fetch).toHaveBeenLastCalledWith("/api/regulatory-changes/c1/version", { method: "DELETE" });
  });

  it("says when there is nothing to link, and shows a refusal", async () => {
    render(<VersionLink changeId="c1" options={[]} linkedId={null} />);
    expect(screen.getByText(/no Draft Framework/)).toBeInTheDocument();
    cleanup();
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: false, json: async () => ({ error: "Only a Draft Framework can be linked" }) })));
    render(<VersionLink changeId="c1" options={[{ id: "d1", label: "Draft one" }]} linkedId={null} />);
    fireEvent.change(screen.getByLabelText("Draft version"), { target: { value: "d1" } });
    fireEvent.click(screen.getByRole("button", { name: "Link" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("Only a Draft Framework can be linked");
    expect(refresh).not.toHaveBeenCalled();
  });
});
