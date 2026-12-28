import { cleanup, render, screen, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { UserRole } from "@prisma/client";
import { AppHeader } from "../AppHeader";
import { NAV_ITEMS, NAV_LAYOUT, navItemsFor, navSectionsFor } from "../app-nav";

let pathname = "/controls";
vi.mock("next/navigation", () => ({ usePathname: () => pathname, useRouter: () => ({ refresh: vi.fn(), push: vi.fn() }) }));
vi.mock("next/link", () => ({
  default: ({ href, children, ...rest }: { href: string; children: React.ReactNode } & React.AnchorHTMLAttributes<HTMLAnchorElement>) => (
    <a href={href} {...rest} onClick={(event) => event.preventDefault()}>
      {children}
    </a>
  ),
}));

const user = (role: UserRole) => ({ id: "u1", name: "Ada", email: "ada@example.com", role });
const main = () => within(screen.getByRole("navigation", { name: "Main" }));

beforeEach(() => {
  pathname = "/controls";
  vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ users: [] }), { status: 200 })));
});
afterEach(cleanup);

describe("the navigation groups (#721)", () => {
  it("put every navigation item in exactly one place", () => {
    const placed = NAV_LAYOUT.flatMap((section) => section.keys);
    expect([...placed].sort()).toEqual(NAV_ITEMS.map((item) => item.key).sort());
  });

  it.each(Object.values(UserRole))("hold what a %s may open, and no more", (role) => {
    const grouped = navSectionsFor(role).flatMap((section) => section.items.map((item) => item.key));
    expect([...grouped].sort()).toEqual(navItemsFor(role).map((item) => item.key).sort());
  });

  it("follow the role rules", () => {
    const keys = (role: UserRole, label: string) => navSectionsFor(role).find((s) => s.label === label)!.items.map((i) => i.key);
    expect(keys("SYSTEM_OWNER", "Risks and checks")).toEqual(["risks", "check-ups"]);
    expect(keys("INTERNAL_AUDITOR", "Risks and checks")).toEqual(["risks", "check-ups", "internal-audits", "corrective-actions"]);
    expect(keys("BUSINESS_RISK_OWNER", "Risks and checks")).toContain("business-risk-owner");
    expect(navSectionsFor(null)).toEqual([]);
  });
});

describe("AppHeader, grouped (#721)", () => {
  it("opens a group's pages by their full titles and marks the group of the current page", async () => {
    const actor = userEvent.setup();
    render(<AppHeader devStub={false} user={user("SYSTEM_OWNER")} grouped />);

    const rules = main().getByRole("button", { name: /Rules we follow/ });
    expect(rules).toHaveAttribute("aria-current", "page");
    expect(rules).toHaveTextContent("holds the current page");
    expect(main().getByRole("button", { name: /Systems and data/ })).not.toHaveAttribute("aria-current");
    expect(main().getByRole("link", { name: "Help" })).toHaveAttribute("href", "/help");

    await actor.click(rules);
    const links = within(screen.getByRole("navigation", { name: "Rules we follow" })).getAllByRole("link");
    expect(links.map((link) => link.textContent)).toEqual(["Frameworks", "Controls", "Statement of Applicability", "Compliance Boundaries"]);
    expect(links[1]).toHaveAttribute("aria-current", "page");
  });

  it("shows the same groups, with labels, in the compact menu", async () => {
    const actor = userEvent.setup();
    render(<AppHeader devStub={false} user={user("ADMIN")} grouped />);

    await actor.click(screen.getByRole("button", { name: /^Controls/ }));
    const menu = within(screen.getByRole("navigation", { name: "Go to" }));
    expect(menu.getAllByRole("group").map((group) => group.getAttribute("aria-label"))).toEqual(["Systems and data", "Rules we follow", "Risks and checks"]);
    expect(menu.getByRole("link", { name: "Help" })).toBeInTheDocument();
    expect(screen.getByRole("navigation", { name: "Admin pages" })).toBeInTheDocument();
  });

  it("leaves the header as it was with the new Home off", () => {
    render(<AppHeader devStub={false} user={user("SYSTEM_OWNER")} />);

    expect(main().getByRole("link", { name: "Systems" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Rules we follow/ })).not.toBeInTheDocument();
    // The inline Light/Dark switch, which the grouped header leaves to the Theme menu.
    expect(screen.getByRole("button", { name: "Dark" })).toBeInTheDocument();
  });

  it("leaves Mode to the Theme menu when grouped", () => {
    render(<AppHeader devStub={false} user={user("SYSTEM_OWNER")} grouped />);
    expect(screen.queryByRole("button", { name: "Dark" })).not.toBeInTheDocument();
  });
});
