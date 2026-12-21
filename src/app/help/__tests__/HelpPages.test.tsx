import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { getActingUser } from "@/lib/acting-user";
import HelpPage from "../page";
import HelpReaderPage from "../[...path]/page";
import { helpMarkdownHref, loadHelpCatalog, loadHelpGuide, resolveHelpPath } from "../help-content";

const { push } = vi.hoisted(() => ({ push: vi.fn() }));
vi.mock("next/navigation", () => ({
  redirect: (href: string) => { throw new Error(`Redirect to ${href}`); },
  notFound: () => { throw new Error("Not found"); },
  useRouter: () => ({ push }),
}));
vi.mock("next/link", () => ({
  default: ({ href, prefetch, ...attrs }: React.AnchorHTMLAttributes<HTMLAnchorElement> & { prefetch?: boolean }) => {
    void prefetch;
    return <a href={href} {...attrs} />;
  },
}));
vi.mock("@/lib/acting-user", () => ({ getActingUser: vi.fn() }));

const user = { id: "test-viewer", role: "VIEWER" } as Awaited<ReturnType<typeof getActingUser>>;

function reader(...path: string[]) {
  return HelpReaderPage({ params: Promise.resolve({ path }), searchParams: Promise.resolve({}) });
}

beforeEach(() => {
  vi.mocked(getActingUser).mockResolvedValue(user);
  push.mockClear();
});
afterEach(cleanup);

describe("Help pages", () => {
  it("requires a signed-in user on the landing page, index, and direct guide", async () => {
    vi.mocked(getActingUser).mockResolvedValue(null);
    await expect(HelpPage()).rejects.toThrow("Redirect to /");
    await expect(reader("roles")).rejects.toThrow("Redirect to /");
    await expect(reader("roles", "admin")).rejects.toThrow("Redirect to /");
  });

  it("offers the three Help paths and common shortcuts to a Viewer", async () => {
    render(await HelpPage());
    expect(screen.getByRole("heading", { name: "Help", level: 1 })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: /^How it works/ })).toHaveAttribute("href", "/help/how-it-works/system-lifecycle");
    expect(screen.getByRole("link", { name: /^Task guides/ })).toHaveAttribute("href", "/help/tasks");
    expect(screen.getByRole("link", { name: /^Role guides/ })).toHaveAttribute("href", "/help/roles");
    expect(screen.getByRole("link", { name: "Compare Candidates" })).toHaveAttribute("href", "/help/tasks/compare-candidates");
    expect(screen.getByRole("link", { name: "Compliance Manager" })).toHaveAttribute("href", "/help/roles/compliance-manager");
  });

  it("uses the reader for indexes and articles, with the current guide marked", async () => {
    const { rerender } = render(await reader("tasks"));
    const sidebar = () => screen.getByRole("navigation", { name: "Help guides" });
    expect(within(sidebar()).getByRole("link", { name: "Task guides" })).toHaveAttribute("aria-current", "page");
    expect(screen.getByRole("heading", { name: "Task guides", level: 1 })).toBeInTheDocument();

    rerender(await reader("tasks", "compare-candidates"));
    expect(within(sidebar()).getByRole("link", { name: "Compare Candidates" })).toHaveAttribute("aria-current", "page");
    const article = screen.getByRole("article");
    expect(within(article).getByRole("heading", { name: "Compare Candidates" })).toBeInTheDocument();
    expect(within(article).getByRole("table")).toBeInTheDocument();
  });

  it("lets a Viewer read the Admin guide and choose another guide in the mobile picker", async () => {
    render(await reader("roles", "admin"));
    expect(screen.getByRole("heading", { name: "Admin", level: 1 })).toBeInTheDocument();
    expect(within(screen.getByRole("article")).getByRole("link", { name: /enable staged evaluation/ })).toHaveAttribute("href", "/help/tasks/enable-staged-evaluation");
    const picker = screen.getByRole("combobox", { name: "Browse Help" });
    expect(picker).toHaveValue("/help/roles/admin");
    await userEvent.selectOptions(picker, "/help/tasks/answer-check-up");
    expect(push).not.toHaveBeenCalled();
    await userEvent.click(screen.getByRole("button", { name: "Open" }));
    expect(push).toHaveBeenCalledWith("/help/tasks/answer-check-up");
  });

  it.each([
    ["how-it-works", "system-lifecycle", "control-applicability", "Which Controls apply to a System?"],
    ["how-it-works", "system-lifecycle", "staged-evaluation", "Staged evaluation with Self and Full tracks"],
    ["tasks", "evaluate-check-up", "check-up-handoff", "Who acts on a Check-up?"],
  ])("loads the %s/%s diagram %s only when explored", async (section, slug, id, title) => {
    render(await reader(section, slug));
    const explore = screen.getByRole("button", { name: `Explore diagram — ${title}` });
    const figure = explore.closest("figure");
    expect(figure?.querySelector("img")).toHaveAttribute("src", `/help-diagrams/${id}.svg`);
    expect(figure?.querySelector("img")?.alt).toBeTruthy();
    expect(explore).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();

    await userEvent.click(explore);
    expect(explore).toHaveAttribute("aria-expanded", "true");
    expect(screen.getByTitle(title)).toHaveAttribute("src", `/help/diagrams/${id}`);
    expect(screen.getByTitle(title)).toHaveAttribute("sandbox", "allow-scripts");

    await userEvent.click(screen.getByRole("button", { name: `Close diagram — ${title}` }));
    expect(explore).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByTitle(title)).not.toBeInTheDocument();
  });

  it("returns not found for an unknown section, guide, or extra path segments", async () => {
    await expect(reader("unknown")).rejects.toThrow("Not found");
    await expect(reader("tasks", "unknown")).rejects.toThrow("Not found");
    await expect(reader("tasks", "compare-candidates", "extra")).rejects.toThrow("Not found");
    await expect(reader("tasks", "../README")).rejects.toThrow("Not found");
  });
});

describe("Help catalog", () => {
  it("lists app roles separately from assigned responsibilities", async () => {
    const roles = (await loadHelpCatalog()).find(({ section }) => section === "roles");
    expect(roles?.groups[0].guides).toHaveLength(9);
    expect(roles?.groups[1].guides.map(({ title }) => title)).toEqual(expect.arrayContaining([
      "Privacy Review Group member", "Processing Activity owner", "Business Service owner", "Vendor relationship owner", "Policy owner", "Corrective Action assignee",
    ]));
  });

  it("renders relative Markdown links as known guide URLs", async () => {
    const catalog = await loadHelpCatalog();
    const guideRoutes = new Set(catalog.flatMap(({ groups }) => groups.flatMap(({ guides }) => guides.map(({ href }) => href))));
    for (const href of guideRoutes) {
      const entry = resolveHelpPath(href.split("/").slice(2));
      expect(entry?.slug).toBeTruthy();
      if (!entry?.slug) continue;
      const { markdown } = await loadHelpGuide(entry.section, entry.slug);
      for (const match of markdown.matchAll(/\]\(([^)]+\.md(?:#[^)]*)?)\)/g)) {
        const target = helpMarkdownHref(match[1], entry.section);
        expect(guideRoutes.has(target.split("#")[0]), `${href} links to ${match[1]}`).toBe(true);
      }
    }
  });
});
