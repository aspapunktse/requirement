import { cleanup, render, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { TemplateView } from "@/lib/vendor-review-submission";
import { ReviewTemplateEditor } from "../ReviewTemplateEditor";

const refresh = vi.fn();
vi.mock("next/navigation", () => ({ useRouter: () => ({ refresh, push: vi.fn() }) }));

let fetchMock: ReturnType<typeof vi.fn>;
beforeEach(() => {
  refresh.mockClear();
  fetchMock = vi.fn(() => Promise.resolve(new Response(JSON.stringify({ ok: true }), { status: 200 })));
  vi.stubGlobal("fetch", fetchMock);
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

const published = { version: 2, publishedAt: "2027-01-02T00:00:00.000Z", questions: [{ text: "ISO 27001?", helpText: null, answerType: "YES_NO_NA" as const }, { text: "Process", helpText: "Describe", answerType: "FREE_TEXT" as const }] };
const view = (over: Partial<TemplateView> = {}): TemplateView => ({
  canEdit: true,
  published,
  draft: null,
  versions: [{ version: 2, publishedAt: published.publishedAt, publishedBy: "Cora Manager", questionCount: 2 }],
  ...over,
});
const bodyOf = (call: number) => JSON.parse(fetchMock.mock.calls[call][1].body as string);

describe("ReviewTemplateEditor", () => {
  it("starts from the published questions, and saves a reworded, reordered and retired list then publishes it", async () => {
    const user = userEvent.setup();
    render(<ReviewTemplateEditor view={view()} />);
    expect(screen.getAllByLabelText("Question")).toHaveLength(2);
    expect(screen.getAllByRole("textbox", { name: "Question" })).toHaveLength(2);
    expect(screen.getAllByRole("textbox", { name: /^Help text/ })).toHaveLength(2);
    expect(screen.getAllByRole("combobox", { name: "Answer type" })).toHaveLength(2);
    expect(screen.getByText("Vendors", { selector: ".hc-eyebrow" })).toBeInTheDocument();
    await user.click(screen.getByRole("button", { name: "Move question 2 up" }));
    await user.click(screen.getByRole("button", { name: "Retire question 2" }));
    await user.type(screen.getAllByLabelText("Question")[0], " (reworded)");
    await user.click(screen.getByRole("button", { name: "Add a question" }));
    await user.type(screen.getAllByLabelText("Question")[1], "Where is data stored?");
    await user.click(screen.getByRole("button", { name: "Publish as the next version" }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    expect(fetchMock.mock.calls[0][0]).toBe("/api/vendor-review-template/draft");
    expect(bodyOf(0)).toEqual({
      questions: [
        { text: "Process (reworded)", helpText: "Describe", answerType: "FREE_TEXT" },
        { text: "Where is data stored?", helpText: null, answerType: "FREE_TEXT" },
      ],
    });
    expect(fetchMock.mock.calls[1][0]).toBe("/api/vendor-review-template/publish");
  });

  it("is read-only for an Admin", () => {
    render(<ReviewTemplateEditor view={view({ canEdit: false })} />);
    expect(screen.queryByRole("button", { name: "Add a question" })).toBeNull();
    expect(screen.getByRole("list", { name: "Published questions" }) ?? screen.getByLabelText("Published questions")).toHaveTextContent("ISO 27001?");
  });

  it("shows that nothing is published yet", () => {
    render(<ReviewTemplateEditor view={view({ published: null, versions: [] })} />);
    expect(screen.getByText(/No version is published yet/)).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Publish as the next version" })).toBeDisabled();
  });
});
