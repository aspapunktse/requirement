import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, describe, expect, it, vi } from "vitest";
import { withHeader } from "@/components/__tests__/with-header";
import type { HomeTask, HomeView } from "@/components/home-types";
import { CaseDesk } from "../CaseDesk";

const USER = { id: "u1", name: "Ada", email: "ada@example.com", role: "SYSTEM_OWNER" as const };
vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), usePathname: () => "/home" }));

const task = (over: Partial<HomeTask> & Pick<HomeTask, "id" | "title">): HomeTask => ({
  kind: "System",
  tone: "warn",
  status: "Rejected",
  href: `/x/${over.id}`,
  lane: "you",
  days: 1,
  action: "Fix and resubmit",
  ...over,
});

const view = (over: Partial<HomeView> = {}): HomeView => ({
  name: "Ada",
  role: "SYSTEM_OWNER",
  roleLabel: "System Owner",
  lede: "Track the Systems you own.",
  stats: [{ label: "Needing attention", value: 2 }],
  tasks: [
    task({ id: "a", title: "Query on logging", kind: "Query", status: "Awaiting your reply", tone: "accent", action: "Reply", days: null }),
    task({ id: "b", title: "Payroll Portal" }),
    task({ id: "c", title: "Danger System", tone: "danger", subtitle: "Rejected by Sara", days: 4 }),
    task({ id: "w", title: "HR Archive", lane: "waiting", status: "In review" }),
    task({ id: "s", title: "Logging check", lane: "soon", status: "Open", kind: "Check-up" }),
  ],
  tiles: [{ title: "Create a System", description: "Start onboarding.", href: "/systems/new", icon: "plus", primary: true }],
  picture: { type: "mosaic", title: "Overview", note: "", empty: "", groups: [] },
  activity: [{ id: "e1", who: "Sara", what: "rejected", target: "Payroll Portal", href: "/systems/1", days: 0, tone: "warn" }],
  ...over,
});

const mount = (over: Partial<HomeView> = {}) => render(withHeader(<CaseDesk view={view(over)} />, USER));
const main = () => document.querySelector(".cd") as HTMLElement;
const queue = () => within(screen.getByRole("region", { name: "For you to do" }));
const heading = () => screen.getByRole("heading", { level: 1 }).textContent;

afterEach(cleanup);

describe("CaseDesk (#721)", () => {
  it("counts the user's tasks and opens the most urgent one", () => {
    mount();

    expect(heading()).toBe("3 tasks for you");
    const rows = queue().getAllByRole("button");
    expect(rows.map((row) => row.querySelector("b")!.textContent)).toEqual(["Danger System", "Payroll Portal", "Query on logging"]);
    expect(rows[0]).toHaveAttribute("aria-current", "true");
    expect(rows[1]).not.toHaveAttribute("aria-current");
    const open = within(screen.getByRole("region", { name: "Danger System" }));
    expect(open.getByRole("link", { name: "Fix and resubmit: Danger System" })).toHaveAttribute("href", "/x/c");
    expect(open.getByText("Rejected by Sara")).toBeInTheDocument();
    expect(open.getByRole("heading", { level: 3, name: "What happens next" })).toBeInTheDocument();
  });

  it("opens the task chosen from the queue, by keyboard too", async () => {
    const user = userEvent.setup();
    mount();

    queue().getByRole("button", { name: /Query on logging/ }).focus();
    await user.keyboard("{Enter}");

    expect(queue().getByRole("button", { name: /Query on logging/ })).toHaveAttribute("aria-current", "true");
    const open = within(screen.getByRole("region", { name: "Query on logging" }));
    expect(open.getByRole("link", { name: "Reply: Query on logging" })).toHaveAttribute("href", "/x/a");
    // No date on the row, no invented one.
    expect(open.queryByText("Last changed")).not.toBeInTheDocument();
  });

  it("on one column, moves focus to the opened task and brings it into view", async () => {
    const user = userEvent.setup();
    const scrolled = vi.fn();
    vi.stubGlobal("matchMedia", (query: string) => ({ matches: query === "(max-width: 900px)", addEventListener: vi.fn(), removeEventListener: vi.fn() }));
    Element.prototype.scrollIntoView = scrolled;
    mount();

    await user.click(queue().getByRole("button", { name: /Payroll Portal/ }));

    expect(screen.getByRole("heading", { level: 2, name: "Payroll Portal" })).toHaveFocus();
    expect(scrolled).toHaveBeenCalledWith({ block: "start" });
    vi.unstubAllGlobals();
    delete (Element.prototype as { scrollIntoView?: unknown }).scrollIntoView;
  });

  it("lists waiting and coming tasks as links, with figures and changes", () => {
    mount();
    const region = (name: string) => within(screen.getByRole("region", { name }));

    expect(region("Waiting for someone else").getByRole("link", { name: /HR Archive/ })).toHaveAttribute("href", "/x/w");
    expect(region("Coming up").getByRole("link", { name: /Logging check/ })).toHaveAttribute("href", "/x/s");
    expect(region("Your figures").getByText("Needing attention")).toBeInTheDocument();
    expect(region("Latest changes").getByRole("link", { name: "Payroll Portal" })).toHaveAttribute("href", "/systems/1");
    expect(region("System Owner shortcuts").getByRole("link", { name: /Create a System/ })).toHaveAttribute("href", "/systems/new");
  });

  it("caps a long queue behind Show all", async () => {
    const user = userEvent.setup();
    mount({ tasks: Array.from({ length: 30 }, (_, i) => task({ id: `t${i}`, title: `Task ${i}`, days: 40 - i })) });

    expect(heading()).toBe("30 tasks for you");
    const rows = () => within(document.getElementById("cd-queue")!).getAllByRole("button");
    expect(rows()).toHaveLength(8);
    await user.click(queue().getByRole("button", { name: "Show all 30" }));
    expect(rows()).toHaveLength(30);
    await user.click(queue().getByRole("button", { name: "Show fewer" }));
    expect(rows()).toHaveLength(8);
  });

  it("says one task in the singular", () => {
    mount({ tasks: [task({ id: "a", title: "Only one" })] });
    expect(heading()).toBe("1 task for you");
  });

  it("with no tasks, shows the shortcuts in place of a task", () => {
    mount({ tasks: [] });

    expect(heading()).toBe("No tasks for you right now");
    expect(screen.queryByRole("region", { name: "For you to do" })).not.toBeInTheDocument();
    expect(screen.getByRole("region", { name: "What you can do here" })).toHaveTextContent("Track the Systems you own");
    expect(within(screen.getByRole("region", { name: "System Owner shortcuts" })).getByRole("link", { name: /Create a System/ })).toBeInTheDocument();
  });

  it("tells a Viewer with no tasks to find what they need", () => {
    mount({ tasks: [], role: "VIEWER", roleLabel: "Viewer" });
    expect(heading()).toBe("Find what you need");
  });

  it("maps the areas the role may open, in the navigation's groups", () => {
    mount();
    const map = within(screen.getByRole("region", { name: "All areas" }));

    expect(map.getAllByRole("heading", { level: 3 }).map((h) => h.textContent)).toEqual(["Systems and data", "Rules we follow", "Risks and checks"]);
    expect(map.getByRole("link", { name: /Statement of Applicability/ })).toHaveAttribute("href", "/statement-of-applicability");
    expect(map.getByRole("link", { name: /^Help/ })).toHaveAttribute("href", "/help");
    expect(map.queryByRole("link", { name: /^Admin/ })).not.toBeInTheDocument();
    expect(map.queryByRole("link", { name: /Internal Audits/ })).not.toBeInTheDocument();
    expect(main()).not.toHaveTextContent("Good morning");
  });

  it("gives an Admin the Admin area", () => {
    mount({ role: "ADMIN", roleLabel: "Admin" });
    expect(within(screen.getByRole("region", { name: "All areas" })).getByRole("link", { name: /^Admin/ })).toHaveAttribute("href", "/admin/deployment-facets");
  });
});
