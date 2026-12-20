import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { usePagePalette } from "@/components/PaletteProvider";
import { AppHeader } from "../AppHeader";
import { PALETTE_KEY, resetPaletteStateForTests } from "@/lib/palette";
import { withHeader } from "./with-header";

let pathname = "/home";
const push = vi.fn();

vi.mock("next/navigation", () => ({
  usePathname: () => pathname,
  useRouter: () => ({ refresh: vi.fn(), push }),
}));

// A plain anchor that doesn't navigate (jsdom can't), so a click on a link only runs the header's own handlers.
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest} onClick={(event) => event.preventDefault()}>
      {children}
    </a>
  ),
}));

const acting = { id: "u1", name: "Ada Admin", email: "ada@example.com", role: "SYSTEM_OWNER" as const };
const asRole = (role: UserRole) => ({ ...acting, role });

function stubFetch() {
  vi.stubGlobal(
    "fetch",
    vi.fn((input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      const body = url.includes("/api/users") ? { users: [acting] } : { user: acting };
      return Promise.resolve(new Response(JSON.stringify(body), { status: 200 }));
    }),
  );
}

afterEach(cleanup);

describe("AppHeader", () => {
  beforeEach(() => {
    pathname = "/home";
    push.mockClear();
    stubFetch();
  });

  it("shows the wordmark and a static user chip when the dev stub is off", () => {
    render(<AppHeader devStub={false} user={acting} />);

    expect(screen.getByRole("link", { name: "ISMS - system onboarding" })).toHaveAttribute("href", "/home");
    expect(screen.getByText("Ada Admin")).toBeInTheDocument();
    expect(screen.getByText("SYSTEM OWNER")).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Acting as Ada Admin" })).not.toBeInTheDocument();
  });

  it("shows a Sign out button, a POST form to the sign-out route, when the dev stub is off (#494)", () => {
    const { container } = render(<AppHeader devStub={false} user={acting} />);

    const form = container.querySelector("form[action='/api/auth/sign-out']");
    expect(form).toHaveAttribute("method", "post");
    expect(within(form as HTMLElement).getByRole("button", { name: "Sign out" })).toHaveAttribute("type", "submit");
  });

  it("has no Sign out button when the dev stub is on", async () => {
    render(<AppHeader devStub user={acting} />);

    await screen.findByRole("button", { name: "Acting as Ada Admin" });
    expect(screen.queryByRole("button", { name: "Sign out" })).not.toBeInTheDocument();
  });

  it("shows the role switcher when the dev stub is on", async () => {
    render(<AppHeader devStub user={acting} />);

    expect(await screen.findByRole("button", { name: "Acting as Ada Admin" })).toBeInTheDocument();
  });

  it("shows only the wordmark on the sign-in page", () => {
    pathname = "/";
    render(<AppHeader devStub user={null} />);

    expect(screen.getByRole("link", { name: "ISMS - system onboarding" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("button")).not.toBeInTheDocument();
    expect(screen.queryByText(/Select a user/)).not.toBeInTheDocument();
  });
});

const mainNav = () => screen.getByRole("navigation", { name: "Main" });
const navLabels = () => [...mainNav().querySelectorAll("a, button")].map((el) => el.textContent?.replace("▾", "").trim());
const SHARED = ["Home", "Systems", "Information Types", "Document Requirements", "Controls", "Risks", "Check-ups", "SoA", "Boundaries", "Frameworks", "Help"];

describe("AppHeader: main navigation", () => {
  beforeEach(() => {
    pathname = "/home";
    push.mockClear();
    stubFetch();
  });

  const ITEMS_BY_ROLE: Record<UserRole, string[]> = {
    ADMIN: ["Home", "Systems", "Information Types", "Document Requirements", "Controls", "Risks", "Check-ups", "Internal Audits", "SoA", "Boundaries", "Frameworks", "Help", "Admin"],
    COMPLIANCE_MANAGER: ["Home", "Systems", "Information Types", "Document Requirements", "Controls", "Risks", "Check-ups", "Internal Audits", "SoA", "Boundaries", "Frameworks", "Help"],
    SYSTEM_OWNER: SHARED,
    RISK_OWNER: ["Home", "Systems", "Information Types", "Document Requirements", "Controls", "Risks", "Check-ups", "Internal Audits", "SoA", "Boundaries", "Frameworks", "Help"],
    REVIEWER: SHARED,
    BUSINESS_RISK_OWNER: [...SHARED, "My Business Risks"],
    VIEWER: SHARED,
    RISK_FACILITATOR: SHARED,
    INTERNAL_AUDITOR: ["Home", "Systems", "Information Types", "Document Requirements", "Controls", "Risks", "Check-ups", "Internal Audits", "Corrective actions", "SoA", "Boundaries", "Frameworks", "Help"],
  };

  it.each(Object.entries(ITEMS_BY_ROLE))("lists the pages %s may open, in order, and no others", (role, expected) => {
    render(<AppHeader devStub={false} user={asRole(role as UserRole)} />);
    expect(navLabels()).toEqual(expected);
  });

  it("links each item to its page", () => {
    render(<AppHeader devStub={false} user={asRole("BUSINESS_RISK_OWNER")} />);
    const href = (name: string) => within(mainNav()).getByRole("link", { name }).getAttribute("href");
    expect(href("Home")).toBe("/home");
    expect(href("Systems")).toBe("/systems");
    expect(href("Information Types")).toBe("/information-types");
    expect(href("Document Requirements")).toBe("/document-requirements");
    expect(href("Controls")).toBe("/controls");
    expect(href("Check-ups")).toBe("/check-ups");
    expect(href("SoA")).toBe("/statement-of-applicability");
    expect(href("Frameworks")).toBe("/frameworks");
    expect(href("Help")).toBe("/help");
    expect(href("My Business Risks")).toBe("/business-risk-owner");
    expect(within(mainNav()).getByRole("link", { name: "SoA" })).toHaveAttribute("title", "Statement of Applicability");
  });

  it("links Risks to the Risk register for every role, and Internal Audits to its page for a role that may open it", () => {
    render(<AppHeader devStub={false} user={asRole("RISK_OWNER")} />);
    expect(within(mainNav()).getByRole("link", { name: "Risks" })).toHaveAttribute("href", "/risks");
    expect(within(mainNav()).getByRole("link", { name: "Internal Audits" })).toHaveAttribute("href", "/internal-audits");
  });

  it("links Corrective actions to the queue, for an Internal Auditor only, and marks it for the queue and an action page (#595)", () => {
    pathname = "/corrective-actions";
    const { unmount } = render(<AppHeader devStub={false} user={asRole("INTERNAL_AUDITOR")} />);
    expect(within(mainNav()).getByRole("link", { name: "Corrective actions" })).toHaveAttribute("href", "/corrective-actions");
    expect([...mainNav().querySelectorAll("[aria-current]")].map((el) => el.textContent)).toEqual(["Corrective actions"]);
    unmount();
    pathname = "/corrective-actions/ca1";
    render(<AppHeader devStub={false} user={asRole("INTERNAL_AUDITOR")} />);
    expect([...mainNav().querySelectorAll("[aria-current]")].map((el) => el.textContent)).toEqual(["Corrective actions"]);
  });

  it("follows the acting user when the role changes", () => {
    const { rerender } = render(<AppHeader devStub={false} user={asRole("VIEWER")} />);
    expect(within(mainNav()).queryByRole("link", { name: "Internal Audits" })).not.toBeInTheDocument();
    rerender(<AppHeader devStub={false} user={asRole("RISK_OWNER")} />);
    expect(within(mainNav()).getByRole("link", { name: "Internal Audits" })).toBeInTheDocument();
  });

  it.each([
    ["/home", "Home"],
    ["/systems", "Systems"],
    ["/systems/abc", "Systems"],
    ["/comparisons", "Systems"],
    ["/comparisons/abc", "Systems"],
    ["/vendors", "Systems"],
    ["/vendors/v1", "Systems"],
    ["/information-types", "Information Types"],
    ["/controls", "Controls"],
    ["/risks", "Risks"],
    ["/risks/organization", "Risks"],
    ["/risks/xyz", "Risks"],
    ["/check-ups", "Check-ups"],
    ["/check-ups/c1", "Check-ups"],
    ["/internal-audits/a1", "Internal Audits"],
    ["/statement-of-applicability", "SoA"],
    ["/compliance-boundaries/b1", "Boundaries"],
    ["/leadership-reports", "Boundaries"],
    ["/leadership-reports/r1/print", "Boundaries"],
    ["/frameworks/f1", "Frameworks"],
    ["/help/tasks/compare-candidates", "Help"],
  ])("marks only the item for %s as current", (path, label) => {
    pathname = path;
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    const current = [...mainNav().querySelectorAll("[aria-current]")];
    expect(current.map((el) => [el.textContent?.replace("▾", "").trim(), el.getAttribute("aria-current")])).toEqual([[label, "page"]]);
  });

  it("marks My Business Risks for a Business Risk Owner", () => {
    pathname = "/business-risk-owner";
    render(<AppHeader devStub={false} user={asRole("BUSINESS_RISK_OWNER")} />);
    expect(within(mainNav()).getByRole("link", { name: "My Business Risks" })).toHaveAttribute("aria-current", "page");
  });

  it.each([
    ["COMPLIANCE_MANAGER", "/controls/new", "Controls"],
    ["COMPLIANCE_MANAGER", "/frameworks/x/edit", "Frameworks"],
    ["ADMIN", "/controls/new", "Controls"],
    ["ADMIN", "/frameworks/x/edit", "Frameworks"],
    ["ADMIN", "/admin/users", "Admin"],
  ])("for %s, %s marks %s (decision 4a)", (role, path, label) => {
    pathname = path;
    render(<AppHeader devStub={false} user={asRole(role as UserRole)} />);
    const current = [...mainNav().querySelectorAll("[aria-current]")];
    expect(current.map((el) => el.textContent?.replace("▾", "").trim())).toEqual([label]);
  });

  it("marks nothing on a page outside the list, such as the Organization Controls", () => {
    pathname = "/organization/controls";
    render(<AppHeader devStub={false} user={acting} />);
    expect(mainNav().querySelector("[aria-current]")).toBeNull();
  });

  it("shows no navigation, Jump to button or palette on the sign-in page", async () => {
    pathname = "/";
    render(withHeader(null, acting));
    expect(screen.queryByRole("navigation")).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Jump to" })).not.toBeInTheDocument();
    await userEvent.keyboard("{Control>}k{/Control}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});

describe("AppHeader: Admin menu", () => {
  beforeEach(() => {
    pathname = "/home";
    stubFetch();
  });

  const ADMIN_LINKS = [
    ["Deployment Facets", "/admin/deployment-facets"],
    ["Review Groups", "/admin/review-groups"],
    ["Business Units", "/admin/business-units"],
    ["Business Areas", "/admin/business-areas"],
    ["Users", "/admin/users"],
    ["Business Risk Owners", "/admin/business-risk-owners"],
    ["Legacy vendors", "/admin/legacy-vendors"],
    ["Vendor review questions", "/admin/vendor-review-template"],
    ["Settings", "/admin/settings"],
  ];

  it("is offered to an Admin only", () => {
    for (const role of ["COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER", "INTERNAL_AUDITOR"] as const) {
      const { unmount } = render(<AppHeader devStub={false} user={asRole(role)} />);
      expect(screen.queryByRole("button", { name: /Admin/ })).not.toBeInTheDocument();
      unmount();
    }
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    expect(within(mainNav()).getByRole("button", { name: /Admin/ })).toBeInTheDocument();
  });

  it("opens a menu of every Admin page, in order, and closes on Escape with focus back on the button", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    const button = within(mainNav()).getByRole("button", { name: /Admin/ });
    expect(button).toHaveAttribute("aria-expanded", "false");
    await user.click(button);
    expect(button).toHaveAttribute("aria-expanded", "true");
    const links = within(screen.getByRole("navigation", { name: "Admin pages" })).getAllByRole("link");
    expect(links.map((a) => [a.textContent, a.getAttribute("href")])).toEqual(ADMIN_LINKS);

    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(screen.queryByRole("navigation", { name: "Admin pages" })).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("closes on an outside click and on choosing a page", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    const button = within(mainNav()).getByRole("button", { name: /Admin/ });
    await user.click(button);
    await user.click(document.body);
    expect(button).toHaveAttribute("aria-expanded", "false");

    await user.click(button);
    await user.click(within(screen.getByRole("navigation", { name: "Admin pages" })).getByRole("link", { name: "Settings" }));
    expect(button).toHaveAttribute("aria-expanded", "false");
  });

  it("is marked current on any Admin path, and then so is the page in the menu", async () => {
    pathname = "/admin/users";
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    const button = within(mainNav()).getByRole("button", { name: /Admin/ });
    expect(button).toHaveAttribute("aria-current", "page");
    expect(within(mainNav()).getByRole("link", { name: "Frameworks" })).not.toHaveAttribute("aria-current");
    await userEvent.click(button);
    expect(within(screen.getByRole("navigation", { name: "Admin pages" })).getByRole("link", { name: "Users" })).toHaveAttribute("aria-current", "page");
    expect(within(screen.getByRole("navigation", { name: "Admin pages" })).queryByRole("link", { name: "Frameworks" })).not.toBeInTheDocument();
  });

  it("is not current on a page outside Admin", () => {
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    expect(within(mainNav()).getByRole("button", { name: /Admin/ })).not.toHaveAttribute("aria-current");
  });
});

describe("AppHeader: collapsed menu", () => {
  beforeEach(() => {
    pathname = "/systems/abc";
    stubFetch();
  });

  it("shows the current page's name on the menu button", () => {
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    expect(screen.getByRole("button", { name: "Systems" })).toHaveAttribute("aria-expanded", "false");
  });

  it("opens a Go to popover marking the current page, with the Admin pages as a group for an Admin", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub={false} user={asRole("ADMIN")} />);
    await user.click(screen.getByRole("button", { name: "Systems" }));
    const goTo = screen.getByRole("navigation", { name: "Go to" });
    expect(within(goTo).getAllByRole("link").map((a) => a.textContent)).toEqual([
      "Home",
      "Systems",
      "Information Types",
      "Document Requirements",
      "Controls",
      "Risks",
      "Check-ups",
      "Internal Audits",
      "Statement of Applicability",
      "Compliance Boundaries",
      "Frameworks",
      "Help",
    ]);
    expect(within(goTo).getByRole("link", { name: "Systems" })).toHaveAttribute("aria-current", "page");
    const admin = screen.getAllByRole("navigation", { name: "Admin pages" })[0];
    expect(within(admin).getByText("Admin")).toBeInTheDocument();
    expect(within(admin).getAllByRole("link")).toHaveLength(9);
  });

  it("has no Admin group for other roles", async () => {
    render(<AppHeader devStub={false} user={asRole("VIEWER")} />);
    await userEvent.click(screen.getByRole("button", { name: "Systems" }));
    expect(screen.getByRole("navigation", { name: "Go to" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Admin pages" })).not.toBeInTheDocument();
  });

  it("closes on Escape with focus back on the button, and on an outside click", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub={false} user={asRole("VIEWER")} />);
    const button = screen.getByRole("button", { name: "Systems" });
    await user.click(button);
    await user.keyboard("{Escape}");
    expect(button).toHaveAttribute("aria-expanded", "false");
    expect(button).toHaveFocus();

    await user.click(button);
    expect(screen.getByRole("navigation", { name: "Go to" })).toBeInTheDocument();
    await user.click(document.body);
    expect(screen.queryByRole("navigation", { name: "Go to" })).not.toBeInTheDocument();
  });

  it("is labelled Menu on a page outside the list", () => {
    pathname = "/organization/controls";
    render(<AppHeader devStub={false} user={asRole("VIEWER")} />);
    expect(screen.getByRole("button", { name: "Menu" })).toBeInTheDocument();
  });

  it("keeps one popover open at a time, the role switcher included", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub user={asRole("ADMIN")} />);
    const menu = screen.getByRole("button", { name: "Systems" });
    const admin = within(mainNav()).getByRole("button", { name: /Admin/ });
    const switcher = await screen.findByRole("button", { name: "Acting as Ada Admin" });

    await user.click(menu);
    await user.click(admin);
    expect(menu).toHaveAttribute("aria-expanded", "false");
    expect(admin).toHaveAttribute("aria-expanded", "true");

    await user.click(switcher);
    expect(admin).toHaveAttribute("aria-expanded", "false");
    expect(switcher).toHaveAttribute("aria-expanded", "true");
  });
});

function PageWithItems({ onSelect }: { onSelect?: () => void }) {
  usePagePalette({
    items: [{ group: "Tasks", icon: "check", label: "Review the cloud policy", meta: "due", href: "/x/1" }],
    onSelect,
    placeholder: "Jump to a task…",
  });
  return <p>page</p>;
}

describe("AppHeader: Ctrl+K palette", () => {
  beforeEach(() => {
    // A page outside the list, so no Go to entry is left out as the current one.
    pathname = "/organization/controls";
    push.mockClear();
  });

  it("opens exactly one palette with only the Go to pages on a page without items of its own", async () => {
    const user = userEvent.setup();
    render(withHeader(<p>page</p>, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    const dialogs = screen.getAllByRole("dialog");
    expect(dialogs).toHaveLength(1);
    const options = within(dialogs[0]).getAllByRole("option");
    expect(options.map((o) => o.querySelector("span")?.textContent)).toEqual([
      "Home",
      "Systems",
      "Comparisons",
      "Vendors",
      "Processing Activities",
      "Business Services",
      "Waiver Approvals",
      "Information Types",
      "Document Requirements",
      "Controls",
      "Policies",
      "Risks",
      "Check-ups",
      "Statement of Applicability",
      "Compliance Boundaries",
      "Frameworks",
      "Help",
      "Theme: Register",
      "Theme: High contrast",
      "Theme: Parchment",
      "Theme: Slate",
      "Theme: Forest",
    ]);
    expect(within(dialogs[0]).getByText("Go to")).toBeInTheDocument();
    await user.type(within(dialogs[0]).getByRole("combobox"), "help");
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/help");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("opens the same single palette from the Jump to button, and Ctrl+K again closes it", async () => {
    const user = userEvent.setup();
    render(withHeader(<p>page</p>, asRole("VIEWER")));
    const button = screen.getByRole("button", { name: "Jump to" });
    await user.click(button);
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
    expect(button).toHaveFocus();
  });

  it("lists the page's own items first, then the Go to pages, in one palette", async () => {
    const user = userEvent.setup();
    render(withHeader(<PageWithItems />, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getAllByRole("dialog")).toHaveLength(1);
    const dialog = screen.getByRole("dialog");
    const options = within(dialog).getAllByRole("option");
    expect(options[0]).toHaveTextContent("Review the cloud policy");
    expect(options).toHaveLength(23);
    expect(within(dialog).getByRole("combobox")).toHaveAttribute("placeholder", "Jump to a task…");
    const groups = within(dialog)
      .getAllByText(/^(Tasks|Go to|Theme)$/)
      .map((el) => el.textContent);
    expect(groups).toEqual(["Tasks", "Go to", "Theme"]);
  });

  it("hands a page item to the page's own handler, and a Go to page to the router", async () => {
    const onSelect = vi.fn();
    const user = userEvent.setup();
    render(withHeader(<PageWithItems onSelect={onSelect} />, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    await user.keyboard("{Enter}");
    expect(onSelect).toHaveBeenCalledWith(expect.objectContaining({ label: "Review the cloud policy" }));
    expect(push).not.toHaveBeenCalled();

    await user.keyboard("{Control>}k{/Control}");
    await user.type(screen.getByRole("combobox"), "systems");
    await user.keyboard("{Enter}");
    expect(push).toHaveBeenCalledWith("/systems");
  });

  it("closes when the page changes, so a palette can't outlive the page that registered its items", async () => {
    const user = userEvent.setup();
    const { rerender } = render(withHeader(<PageWithItems />, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    expect(screen.getByRole("dialog")).toBeInTheDocument();

    pathname = "/systems";
    rerender(withHeader(<p>other</p>, asRole("VIEWER")));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();

    // The next Ctrl+K opens fresh, without the old page's items.
    await user.keyboard("{Control>}k{/Control}");
    expect(within(screen.getByRole("dialog")).queryByText("Review the cloud policy")).not.toBeInTheDocument();
  });

  it("closes when the acting user changes", async () => {
    const user = userEvent.setup();
    const { rerender } = render(withHeader(<p>page</p>, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    rerender(withHeader(<p>page</p>, { ...asRole("ADMIN"), id: "u2" }));
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });

  it("calls the onSelect of the page the open palette's items came from", async () => {
    const first = vi.fn();
    const second = vi.fn();
    const user = userEvent.setup();
    const { rerender } = render(withHeader(<PageWithItems onSelect={first} />, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    // Another registration while the palette is open (same path and user): the open palette keeps its own.
    rerender(withHeader(<PageWithItems onSelect={second} />, asRole("VIEWER")));
    await user.keyboard("{Enter}");
    expect(first).toHaveBeenCalledTimes(1);
    expect(second).not.toHaveBeenCalled();
  });

  it("forgets the page's items when the page goes away", async () => {
    const user = userEvent.setup();
    const { rerender } = render(withHeader(<PageWithItems />, asRole("VIEWER")));
    rerender(withHeader(<p>other</p>, asRole("VIEWER")));
    await user.keyboard("{Control>}k{/Control}");
    expect(within(screen.getByRole("dialog")).queryByText("Review the cloud policy")).not.toBeInTheDocument();
  });

  it("leaves the page you are on out of Go to", async () => {
    pathname = "/systems/abc";
    render(withHeader(null, asRole("VIEWER")));
    await userEvent.keyboard("{Control>}k{/Control}");
    const labels = within(screen.getByRole("dialog"))
      .getAllByRole("option")
      .map((o) => o.querySelector("span")?.textContent);
    expect(labels.filter((label) => !label?.startsWith("Theme: "))).toEqual(["Home", "Comparisons", "Vendors", "Processing Activities", "Business Services", "Waiver Approvals", "Information Types", "Document Requirements", "Controls", "Policies", "Risks", "Check-ups", "Statement of Applicability", "Compliance Boundaries", "Frameworks", "Help"]);
  });

  it("lists Comparisons under Systems in Go to, with Systems as its meta, and leaves it out on its own pages", async () => {
    pathname = "/organization/controls";
    const { unmount } = render(withHeader(null, asRole("VIEWER")));
    await userEvent.keyboard("{Control>}k{/Control}");
    const option = within(screen.getByRole("dialog")).getByRole("option", { name: /Comparisons/ });
    expect(option).toHaveTextContent("Systems");
    unmount();
    pathname = "/comparisons/abc";
    render(withHeader(null, asRole("VIEWER")));
    await userEvent.keyboard("{Control>}k{/Control}");
    const labels = within(screen.getByRole("dialog")).getAllByRole("option").map((o) => o.querySelector("span")?.textContent);
    expect(labels).not.toContain("Comparisons");
    // Systems is the current page there, so it is left out too.
    expect(labels).not.toContain("Systems");
  });

  it("lists the Admin pages under Go to for an Admin only", async () => {
    const user = userEvent.setup();
    const { unmount } = render(withHeader(null, asRole("ADMIN")));
    await user.keyboard("{Control>}k{/Control}");
    const labels = within(screen.getByRole("dialog"))
      .getAllByRole("option")
      .map((o) => o.querySelector("span")?.textContent);
    expect(labels).toEqual(expect.arrayContaining(["Deployment Facets", "Review Groups", "Settings", "Business Risk Owners"]));
    unmount();

    render(withHeader(null, asRole("COMPLIANCE_MANAGER")));
    await user.keyboard("{Control>}k{/Control}");
    expect(within(screen.getByRole("dialog")).queryByText("Deployment Facets")).not.toBeInTheDocument();
  });
});

describe("AppHeader mode switch", () => {
  it("offers the mode switch next to the acting user", () => {
    pathname = "/home";
    stubFetch();
    render(<AppHeader devStub={false} user={acting} />);
    expect(screen.getAllByRole("group", { name: "Mode" }).length).toBeGreaterThan(0);
    expect(screen.getAllByRole("button", { name: "Dark" }).length).toBeGreaterThan(0);
  });

  it("hides the bar copy of the mode switch on narrow screens, with no display class that would beat `hidden`", () => {
    pathname = "/home";
    stubFetch();
    render(<AppHeader devStub={false} user={acting} />);
    const group = screen.getAllByRole("group", { name: "Mode" })[0];
    const classes = group.className.split(/\s+/);
    expect(classes).toContain("hidden");
    expect(classes).toContain("sm:inline-flex");
    expect(classes).not.toContain("inline-flex");
    expect(classes).not.toContain("flex");
  });

  it("stacks the Mode row in the Go to menu so it fits a narrow panel", async () => {
    pathname = "/home";
    stubFetch();
    render(<AppHeader devStub={false} user={acting} />);
    await userEvent.setup().click(screen.getByRole("button", { name: /Home/ }));
    const groups = screen.getAllByRole("group", { name: "Mode" });
    expect(groups).toHaveLength(2);
    const inMenu = groups.find((group) => group.className.includes("w-full"))!;
    expect(inMenu.className).toContain("w-full");
    expect(inMenu.parentElement?.className).toContain("grid");
    expect(inMenu.parentElement?.className).not.toContain("justify-between");
  });
});

describe("AppHeader theme menu", () => {
  beforeEach(() => {
    pathname = "/home";
    stubFetch();
    window.localStorage.clear();
    resetPaletteStateForTests();
    document.documentElement.removeAttribute("data-palette");
  });
  afterEach(() => document.documentElement.removeAttribute("data-palette"));

  it("puts the Theme button beside the Mode switch, hidden below 640px like the Mode copy", () => {
    render(<AppHeader devStub={false} user={acting} />);
    const button = screen.getByRole("button", { name: "Theme" });
    const classes = button.className.split(/\s+/);
    expect(classes).toContain("hidden");
    expect(classes).toContain("sm:inline-flex");
    const mode = screen.getAllByRole("group", { name: "Mode" })[0];
    expect(button.compareDocumentPosition(mode) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
  });

  it("opens from the Go to menu on narrow screens, closing the menu", async () => {
    const user = userEvent.setup();
    render(<AppHeader devStub={false} user={acting} />);
    await user.click(screen.getByRole("button", { name: /Home/ }));
    await user.click(screen.getByRole("button", { name: "Register" }));
    expect(screen.getByRole("dialog", { name: "Theme" })).toBeInTheDocument();
    expect(screen.queryByRole("navigation", { name: "Go to" })).not.toBeInTheDocument();
    await user.click(screen.getByRole("radio", { name: /^Forest/ }));
    expect(document.documentElement).toHaveAttribute("data-palette", "forest");
  });

  it("lists the themes in the Ctrl+K palette as Theme commands and applies one in place", async () => {
    const user = userEvent.setup();
    render(withHeader(null, acting));
    await user.keyboard("{Control>}k{/Control}");
    const dialog = screen.getByRole("dialog", { name: "Jump to" });
    const labels = within(dialog).getAllByRole("option").map((option) => option.textContent);
    expect(labels).toEqual(expect.arrayContaining([expect.stringContaining("Theme: Register"), expect.stringContaining("Theme: High contrast"), expect.stringContaining("Theme: Slate")]));
    expect(within(dialog).getByRole("option", { name: /Theme: Register/ })).toHaveTextContent("Current");

    await user.type(within(dialog).getByRole("combobox"), "theme: par");
    await user.keyboard("{Enter}");
    expect(push).not.toHaveBeenCalled();
    expect(document.documentElement).toHaveAttribute("data-palette", "parchment");
    expect(window.localStorage.getItem(PALETTE_KEY)).toBe("parchment");
    expect(screen.queryByRole("dialog")).not.toBeInTheDocument();
  });
});
