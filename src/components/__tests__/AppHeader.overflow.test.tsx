import { act, cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { renderToString } from "react-dom/server";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { AppHeader } from "../AppHeader";

let pathname = "/home";

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }),
}));

vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest} onClick={(event) => event.preventDefault()}>
      {children}
    </a>
  ),
}));

// jsdom has no layout: the nav is `available` wide, every measured item and "More" `itemWidth` wide.
let available = 0;
let itemWidth = 100;
const observers = new Set<() => void>();
const resize = () => act(() => observers.forEach((notify) => notify()));

/** Room for this many items beside "More" (the gap is 2px). */
const roomFor = (count: number) => 100 + count * 102;

const user = (role: UserRole) => ({ id: "u1", name: "Test User", email: "test@example.com", role });
const header = (role: UserRole) => <AppHeader devStub={false} user={user(role)} />;

const mainNav = () => screen.getByRole("navigation", { name: "Main" });
// The inline row: the nav's first child. The hidden measuring copy is beside it.
const inline = () => [...mainNav().firstElementChild!.querySelectorAll(":scope > a, :scope > div > button")].map((el) => el.textContent?.replace("▾", ""));
const more = () => within(mainNav()).queryByRole("button", { name: /^More/ });
const moreLinks = () => within(more()!.parentElement!).getAllByRole("link").map((a) => a.textContent);

beforeEach(() => {
  pathname = "/home";
  available = 5000;
  itemWidth = 100;
  observers.clear();
  vi.stubGlobal(
    "ResizeObserver",
    class {
      private notify: () => void;
      constructor(callback: () => void) {
        this.notify = callback;
      }
      observe() {
        observers.add(this.notify);
      }
      disconnect() {
        observers.delete(this.notify);
      }
    },
  );
  vi.spyOn(HTMLElement.prototype, "getBoundingClientRect").mockImplementation(function (this: HTMLElement) {
    const width = this.getAttribute("aria-label") === "Main" ? available : this.parentElement?.hasAttribute("data-nav-measure") ? itemWidth : 0;
    return { width } as DOMRect;
  });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe("AppHeader: More menu (#697)", () => {
  it("has no More button when everything fits", () => {
    render(header("VIEWER"));
    expect(inline()).toHaveLength(11);
    expect(more()).not.toBeInTheDocument();
  });

  it("moves the items that don't fit into More, each one once, reachable by keyboard", async () => {
    available = roomFor(3);
    const events = userEvent.setup();
    render(header("VIEWER"));
    expect(inline()).toEqual(["Home", "Systems", "Information Types", "More"]);
    expect(within(mainNav()).queryByRole("link", { name: "Help" })).not.toBeInTheDocument();

    more()!.focus();
    await events.keyboard("{Enter}");
    expect(more()).toHaveAttribute("aria-expanded", "true");
    expect(moreLinks()).toEqual(["Document Requirements", "Controls", "Risks", "Check-ups", "Statement of Applicability", "Compliance Boundaries", "Frameworks", "Help"]);
    await events.tab();
    expect(within(mainNav()).getByRole("link", { name: "Document Requirements" })).toHaveFocus();

    await events.keyboard("{Escape}");
    expect(more()).toHaveAttribute("aria-expanded", "false");
    expect(more()).toHaveFocus();
  });

  it("keeps the measuring copy out of the accessibility tree and the tab order", () => {
    render(header("ADMIN"));
    const copy = mainNav().querySelector("[data-nav-measure]")!;
    expect(copy.closest("[aria-hidden='true'][inert]")).not.toBeNull();
    expect(copy.querySelector("a, button")).toBeNull();
    expect(screen.getAllByRole("link", { name: "Help" })).toHaveLength(1);
  });

  it("marks More, and the item in it, when the current page is there", async () => {
    pathname = "/frameworks/f1";
    available = roomFor(3);
    render(header("VIEWER"));
    expect(more()).toHaveAttribute("aria-current", "page");
    expect(more()).toHaveAccessibleName(/^More ?, holds the current page$/);
    await userEvent.click(more()!);
    expect(within(mainNav()).getByRole("link", { name: "Frameworks" })).toHaveAttribute("aria-current", "page");
  });

  it("does not mark More when the current page's item is inline", () => {
    available = roomFor(3);
    render(header("VIEWER"));
    expect(more()).not.toHaveAttribute("aria-current");
    expect(more()).toHaveAccessibleName("More");
  });

  it("lists the Admin pages in More when Admin is there, and marks More on one of them", async () => {
    pathname = "/admin/users";
    available = roomFor(3);
    render(header("ADMIN"));
    expect(more()).toHaveAttribute("aria-current", "page");
    await userEvent.click(more()!);
    const admin = within(mainNav()).getByRole("navigation", { name: "Admin pages" });
    expect(within(admin).getByText("Admin")).toBeInTheDocument();
    expect(within(admin).getAllByRole("link")).toHaveLength(9);
    expect(within(admin).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
  });

  it("measures again when the width changes and when the items' widths do (a new font)", () => {
    render(header("VIEWER"));
    available = roomFor(3);
    resize();
    expect(inline()).toHaveLength(4);
    available = roomFor(5);
    resize();
    expect(inline()).toHaveLength(6);
    itemWidth = 200;
    resize();
    expect(inline()).toHaveLength(3);
    available = 5000;
    resize();
    expect(inline()).toHaveLength(11);
    expect(more()).not.toBeInTheDocument();
  });

  it("measures again when the role changes", () => {
    available = 1140; // the eleven shared items (1120), not Admin's thirteen
    const { rerender } = render(header("VIEWER"));
    expect(more()).not.toBeInTheDocument();
    rerender(header("ADMIN"));
    expect(more()).toBeInTheDocument();
    rerender(header("VIEWER"));
    expect(more()).not.toBeInTheDocument();
  });

  it("keeps every item while the navigation is hidden and has no width", () => {
    available = 0;
    render(header("VIEWER"));
    expect(inline()).toHaveLength(11);
    expect(more()).not.toBeInTheDocument();
  });

  it("renders every item and no measuring copy on the server", () => {
    available = roomFor(3);
    const html = renderToString(header("VIEWER"));
    expect(html).toContain('href="/help"');
    expect(html).not.toContain("data-nav-measure");
    expect(html).toContain("overflow-hidden");
  });
});
