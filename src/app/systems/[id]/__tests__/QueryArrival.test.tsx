import { act, cleanup, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { queryHref } from "../system-page-logic";
import { writeHash } from "../system-hash";
import { assessment, control, json, openQuery, renderControls, rowOf, stubApi } from "./controls-test-utils";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }) }));
vi.setConfig({ testTimeout: 20_000 });

const A51 = control("A.5.1", { title: "Policies for information security" });
const A52 = control("A.5.2", { title: "Roles and responsibilities" });
const own = assessment("IN_PROGRESS", {
  queries: [openQuery("q1", "First question"), openQuery("q2", "Second question"), openQuery("q3", "Settled", { resolved: true })],
});
const ROWS = [rowOf(A51, own), rowOf(A52, assessment("IN_PROGRESS", { queries: [openQuery("q9", "Elsewhere")] }))];

/** What was scrolled into view: each call's Query id and behaviour. */
let scrolls: { id: string | undefined; behavior?: string }[] = [];

beforeEach(() => {
  scrolls = [];
  Element.prototype.scrollIntoView = function (this: HTMLElement, options?: boolean | ScrollIntoViewOptions) {
    scrolls.push({ id: this.dataset.queryId, behavior: (options as ScrollIntoViewOptions | undefined)?.behavior });
  };
  stubApi(ROWS, { handle: (call) => (call.method === "PATCH" ? json({ assessment: { ...own, status: "FULFILLED" } }) : undefined) });
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
});

/** Opens the page at the Query. The drawer takes focus in an effect after it appears, so assert focus with `waitFor`. */
const arrive = async (queryId: string, props: Parameters<typeof renderControls>[0] = {}) => {
  window.history.replaceState(null, "", queryHref("s1", "A.5.1", queryId));
  renderControls(props);
  return screen.findByRole("dialog", { name: "Policies for information security" });
};
const thread = (dialog: HTMLElement, id: string) => dialog.querySelector<HTMLElement>(`[data-query-id="${id}"]`)!;
const scrolledTo = () => [...new Set(scrolls.map((scroll) => scroll.id))];

describe("Arriving at an Assessment Query from a task (#695)", () => {
  it("opens the Control's drawer and brings the named Query of two into view, with its reply box focused", async () => {
    const dialog = await arrive("q2");
    await waitFor(() => expect(scrolledTo()).toEqual(["q2"]));
    expect(scrolls[0].behavior).toBe("smooth");
    await waitFor(() => expect(within(thread(dialog, "q2")).getByRole("textbox", { name: "Reply" })).toHaveFocus());
  });

  it("focuses the Query itself for someone who can't reply, and keeps Tab inside the drawer", async () => {
    const dialog = await arrive("q2", { userRole: "VIEWER", currentUserId: "someone", readOnly: true });
    await waitFor(() => expect(thread(dialog, "q2")).toHaveFocus());
    await userEvent.tab();
    expect(dialog.contains(document.activeElement)).toBe(true);
    thread(dialog, "q2").focus();
    await userEvent.tab({ shift: true });
    expect(dialog.contains(document.activeElement)).toBe(true);
  });

  it("jumps instead of gliding for someone who prefers reduced motion", async () => {
    vi.stubGlobal("matchMedia", (media: string) => ({ matches: media === "(prefers-reduced-motion: reduce)" }));
    await arrive("q1");
    await waitFor(() => expect(scrolls[0]).toEqual({ id: "q1", behavior: "auto" }));
  });

  it.each(["nope", "q3", "q9", '"]'])("ignores a Query that is unknown, resolved, another Control's or malformed (%s)", async (id) => {
    const dialog = await arrive(id);
    await waitFor(() => expect(within(dialog).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(scrolls).toEqual([]);
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("keeps the Query in view while sections above it appear, until the user does something", async () => {
    const dialog = await arrive("q2");
    await waitFor(() => expect(scrolls.length).toBeGreaterThan(0));
    const before = scrolls.length;
    act(() => void dialog.querySelector(".sc-dbody")!.prepend(document.createElement("div")));
    await waitFor(() => expect(scrolls.length).toBeGreaterThan(before));
    await userEvent.click(within(dialog).getByText("Description of A.5.1."));
    const after = scrolls.length;
    await act(async () => void dialog.querySelector(".sc-dbody")!.prepend(document.createElement("div")));
    expect(scrolls).toHaveLength(after);
  });

  it("moves there on arrival only: not after a save, nor when the Control is opened again", async () => {
    const dialog = await arrive("q2");
    await waitFor(() => expect(scrolls.length).toBeGreaterThan(0));
    const save = within(dialog).getByRole("button", { name: "Save" });
    await userEvent.click(save);
    await within(dialog).findByText("Saved");
    const count = scrolls.length;
    await act(async () => void dialog.querySelector(".sc-dbody")!.append(document.createElement("div")));
    expect(scrolls).toHaveLength(count);

    await userEvent.click(within(dialog).getByRole("button", { name: "Close" }));
    act(() => writeHash("#controls/A.5.1"));
    const again = await screen.findByRole("dialog");
    await waitFor(() => expect(within(again).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(scrolls).toHaveLength(count);
  });

  it("doesn't move to a Query when the user opens another Control", async () => {
    await arrive("q2");
    await waitFor(() => expect(scrolls.length).toBeGreaterThan(0));
    const count = scrolls.length;
    act(() => writeHash("#controls/A.5.2"));
    const other = await screen.findByRole("dialog", { name: "Roles and responsibilities" });
    await waitFor(() => expect(within(other).getByRole("button", { name: "Close" })).toHaveFocus());
    expect(scrolls).toHaveLength(count);
  });

  it("opens from a client-side navigation, where the URL is written after the first render", async () => {
    window.history.replaceState(null, "", "/home");
    renderControls();
    // As Next does: history is updated once the new page has rendered, with no event.
    window.history.replaceState(null, "", queryHref("s1", "A.5.1", "q2"));
    const dialog = await screen.findByRole("dialog", { name: "Policies for information security" });
    await waitFor(() => expect(scrolledTo()).toEqual(["q2"]));
    await waitFor(() => expect(within(thread(dialog, "q2")).getByRole("textbox", { name: "Reply" })).toHaveFocus());
  });
});
