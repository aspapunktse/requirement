import { afterEach, describe, expect, it, vi } from "vitest";
import { render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";

const refresh = vi.hoisted(() => vi.fn());
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh }) }));

import { BoundaryReleases, type BoundaryReleaseRow } from "../[id]/BoundaryReleases";

const release = (number: number): BoundaryReleaseRow => ({ id: `r${number}`, number, createdAt: "2026-11-28T10:00:00.000Z", createdBy: { id: "u1", name: "Olle" }, sha256: "ab".repeat(32), systemCount: 3 });

afterEach(() => {
  vi.unstubAllGlobals();
  refresh.mockReset();
});

describe("BoundaryReleases", () => {
  it("lists the releases with a download link each when the reader may download, and no make button", () => {
    render(<BoundaryReleases boundaryId="b1" releases={[release(2), release(1)]} canMake={false} canDownload />);
    expect(screen.getByText("Release 2")).toBeInTheDocument();
    expect(screen.getAllByText("Olle")).toHaveLength(2);
    expect(screen.getByRole("link", { name: "Download Boundary release 2" })).toHaveAttribute("href", "/api/compliance-boundaries/b1/oscal-releases/2");
    expect(screen.queryByRole("button", { name: /Make Boundary release/ })).not.toBeInTheDocument();
  });

  it("shows the releases without download links, and says who can download, when canDownload is false", () => {
    render(<BoundaryReleases boundaryId="b1" releases={[release(2), release(1)]} canMake={false} canDownload={false} />);
    expect(screen.getByText("Release 2")).toBeInTheDocument();
    expect(screen.queryByRole("link", { name: /Download Boundary release/ })).not.toBeInTheDocument();
    expect(screen.getByText("Only the Boundary Owner, a Compliance Manager or an Admin can download a Boundary release.")).toBeInTheDocument();
  });

  it("says when there is none yet", () => {
    render(<BoundaryReleases boundaryId="b1" releases={[]} canMake />);
    expect(screen.getByText("No Boundary release has been made yet.")).toBeInTheDocument();
  });

  it("makes a release for an allowed role and refreshes the page", async () => {
    const fetchMock = vi.fn().mockResolvedValue({ ok: true, json: async () => ({}) });
    vi.stubGlobal("fetch", fetchMock);
    render(<BoundaryReleases boundaryId="b1" releases={[]} canMake />);
    await userEvent.click(screen.getByRole("button", { name: "Make Boundary release" }));
    await waitFor(() => expect(refresh).toHaveBeenCalled());
    expect(fetchMock).toHaveBeenCalledWith("/api/compliance-boundaries/b1/oscal-releases", { method: "POST" });
  });

  it("shows the server's refusal and does not refresh", async () => {
    vi.stubGlobal("fetch", vi.fn().mockResolvedValue({ ok: false, json: async () => ({ error: "This Compliance Boundary has no counted System." }) }));
    render(<BoundaryReleases boundaryId="b1" releases={[]} canMake />);
    await userEvent.click(screen.getByRole("button", { name: "Make Boundary release" }));
    expect(await screen.findByRole("alert")).toHaveTextContent("no counted System");
    expect(refresh).not.toHaveBeenCalled();
  });
});
