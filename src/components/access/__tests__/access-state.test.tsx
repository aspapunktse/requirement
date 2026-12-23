import { cleanup, fireEvent, render, screen, within } from "@testing-library/react";
import { readFileSync } from "node:fs";
import path from "node:path";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, afterEach, beforeAll, describe, expect, it, vi } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { NAV_ITEMS } from "@/components/app-nav";
import { ACCESS_PAGES, ALL_ROLES, HELP_GUIDES, type AccessPageKey } from "@/components/access/access-pages";
import { POLICY_ROLE_LABEL as ROLE_LABEL } from "@/lib/organization-policy-rules";

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn() }), notFound: vi.fn(), redirect: vi.fn() }));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

import { accessState, type AccessStateProps } from "../access-state";
import { CopyMessage } from "../CopyMessage";

/** The role-aware help of refused, no acting user, not found and closed pages (#506). Fixtures only. */
const SUFFIX = `${process.pid}-${Date.now()}`;
const ids: string[] = [];
let viewer: { id: string; name: string; role: UserRole };
let admin: { id: string; name: string; role: UserRole };

beforeAll(async () => {
  const make = async (role: UserRole) => {
    const user = await prisma.user.create({ data: { email: `test-506-access-${role.toLowerCase()}-${SUFFIX}@example.com`, name: `Test506 ${role}`, role } });
    ids.push(user.id);
    return { id: user.id, name: user.name, role };
  };
  viewer = await make("VIEWER");
  admin = await make("ADMIN");
  // One active User per role, so every page has somebody to suggest on an unseeded database.
  for (const role of ALL_ROLES.filter((r) => r !== "VIEWER" && r !== "ADMIN")) await make(role);
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: ids } } });
});

afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.unstubAllEnvs();
});

/** Prisma's delegate can't be spied on and restored, so it is swapped by hand: `find` records the query and, unless told otherwise, runs it. */
const realFindFirst = prisma.user.findFirst.bind(prisma.user);
function watchFindFirst() {
  const find = vi.fn((args: Parameters<typeof realFindFirst>[0]) => realFindFirst(args));
  prisma.user.findFirst = find as unknown as typeof prisma.user.findFirst;
  return find;
}
afterEach(() => {
  prisma.user.findFirst = realFindFirst as typeof prisma.user.findFirst;
});

const show = async (props: AccessStateProps) => render(await accessState(props));
const html = async (props: AccessStateProps) => renderToStaticMarkup(await accessState(props));
const who = () => screen.getByRole("region", { name: /Who can/ });
const restricted = (Object.keys(ACCESS_PAGES) as AccessPageKey[]).filter((key) => ACCESS_PAGES[key].roles.length < ALL_ROLES.length);

describe("a page refused by role", () => {
  it("says who can, suggests an active person by role with a message to copy, and offers only pages the reader may open", async () => {
    const find = watchFindFirst();
    await show({ page: "users", state: "role", user: viewer, path: "/admin/users" });
    expect(screen.getByRole("heading", { level: 1, name: "Users is work for one role" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Only Admins can manage Users. You are acting as Viewer.");
    expect(within(who()).getByText("Admin")).toBeInTheDocument();
    expect(who()).toHaveTextContent(/Hi \S+, I'm Test506 VIEWER \(Viewer\)\. I need to manage Users\. .*Page: \/admin\/users/);
    expect(within(who()).getByRole("button", { name: "Copy message" })).toBeInTheDocument();

    expect(find).toHaveBeenCalledWith({
      where: { deactivatedAt: null, role: { in: ["ADMIN"] }, id: { not: viewer.id } },
      orderBy: [{ createdAt: "asc" }, { id: "asc" }],
      select: { name: true, role: true },
    });

    const meanwhile = screen.getByRole("complementary", { name: "What you can do meanwhile" });
    const links = within(within(meanwhile).getByRole("list")).getAllByRole("link");
    expect(links.length).toBeGreaterThan(0);
    expect(links.length).toBeLessThanOrEqual(4);
    const allowed = NAV_ITEMS.filter((item) => item.allows("VIEWER")).map((item) => item.href);
    for (const link of links) expect(allowed).toContain(link.getAttribute("href"));
    expect(within(meanwhile).getByRole("link", { name: /Guide: Manage Users and roles/ })).toHaveAttribute("href", "/help/tasks/manage-users");
    expect(within(meanwhile).getByRole("link", { name: "Back to Home" })).toHaveAttribute("href", "/home");
  });

  it("names the role and nobody when no active User has it", async () => {
    watchFindFirst().mockResolvedValue(null as never);
    await show({ page: "users", state: "role", user: viewer, path: "/admin/users" });
    expect(who()).toHaveTextContent("Someone with the role Admin.");
    expect(screen.queryByRole("button", { name: "Copy message" })).not.toBeInTheDocument();
  });

  it.each(restricted)("on %s suggests only a role that may open the page, and never an email", async (key) => {
    const refused = ALL_ROLES.find((role) => !ACCESS_PAGES[key].roles.includes(role))!;
    const markup = await html({ page: key, state: "role", user: { ...viewer, role: refused }, path: "/x" });
    const suggested = /<small>([^<]+)<\/small><\/span><\/div>/.exec(markup)?.[1];
    expect(ACCESS_PAGES[key].roles.map((role) => ROLE_LABEL[role])).toContain(suggested);
    expect(markup).not.toContain("@");
  });
});

describe("no acting user", () => {
  it("offers choosing a user with the dev sign-in while the stub is on", async () => {
    const fetched = vi.fn(async () => ({ json: async () => ({ users: [{ id: "u1", name: "Test Ola", email: "o@example.com", role: "VIEWER" }] }) }) as Response);
    vi.stubGlobal("fetch", fetched);
    await show({ page: "home", state: "no-user" });
    expect(screen.getByRole("status")).toHaveTextContent("Pick a user to act as first.");
    expect(await screen.findByRole("radio")).toBeInTheDocument();
    expect(screen.queryByRole("complementary")).not.toBeInTheDocument();
  });

  it("links to sign in and lists no User when the stub is off", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("ALLOW_DEV_AUTH_STUB", "");
    const fetched = vi.fn();
    vi.stubGlobal("fetch", fetched);
    await show({ page: "home", state: "no-user" });
    expect(screen.getByRole("heading", { name: "Sign in to continue" })).toBeInTheDocument();
    expect(screen.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/");
    expect(screen.queryByRole("radiogroup")).not.toBeInTheDocument();
    expect(fetched).not.toHaveBeenCalled();
  });
});

describe("not found, unavailable and closed", () => {
  it("says a record is not there, and whom to ask where the page already tells missing from forbidden", async () => {
    await show({ page: "review-groups", state: "missing", user: viewer, path: "/admin/review-groups/x", thing: "Review Group" });
    expect(screen.getByRole("heading", { name: "Review Group not found" })).toBeInTheDocument();
    expect(who()).toHaveTextContent("Admin");
  });

  it("keeps one answer for missing and forbidden: nobody is named and no User is read", async () => {
    const find = watchFindFirst();
    await show({ page: "check-ups", state: "unavailable", user: viewer, thing: "Check-up", embedded: true });
    expect(screen.getByRole("heading", { level: 2, name: "This Check-up is not available to you" })).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("the page doesn't say which");
    expect(screen.queryByRole("region", { name: /Who can/ })).not.toBeInTheDocument();
    expect(screen.queryByRole("button", { name: "Copy message" })).not.toBeInTheDocument();
    expect(find).not.toHaveBeenCalled();
  });

  it("answers notFound() and unknown addresses the same way", async () => {
    vi.resetModules();
    vi.doMock("@/lib/acting-user", () => ({ getActingUser: async () => viewer, isDevAuthStubEnabled: () => true }));
    const { default: NotFound } = await import("@/app/not-found");
    render(await NotFound());
    expect(screen.getByRole("heading", { name: "This page is not available to you" })).toBeInTheDocument();
    expect(screen.queryByRole("region", { name: /Who can/ })).not.toBeInTheDocument();
    vi.doUnmock("@/lib/acting-user");
  });

  it("says who can reopen a closed record, or that nobody can", async () => {
    const closed = { page: "oscal-package", state: "closed", user: viewer, path: "/systems/s1/oscal-package", title: "OSCAL Package is closed", text: "Closed." } as const;
    await show({ ...closed, askRoles: ["ADMIN"] });
    expect(who()).toHaveTextContent("Who can reopen it");
    expect(who()).toHaveTextContent("I need to have this reopened.");
    cleanup();
    await show({ ...closed, askRoles: "nobody" });
    expect(who()).toHaveTextContent("Nobody. This is final.");
    expect(screen.queryByRole("button", { name: "Copy message" })).not.toBeInTheDocument();
  });

  it("never renders an email address", async () => {
    expect(await html({ page: "oscal-package", state: "closed", user: admin, path: "/p", title: "t", text: "x", askRoles: ["VIEWER"] })).not.toContain("@");
  });
});

describe("Copy message", () => {
  const press = () => fireEvent.click(screen.getByRole("button", { name: "Copy message" }));

  it("copies and says nothing was sent", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal("navigator", { clipboard: { writeText } });
    render(<CopyMessage message="Hi there" />);
    press();
    expect(await screen.findByText("Message copied. Nothing was sent.")).toHaveAttribute("aria-live", "polite");
    expect(writeText).toHaveBeenCalledWith("Hi there");
  });

  it.each([
    ["rejects", { clipboard: { writeText: () => Promise.reject(new Error("denied")) } }],
    ["is missing", {}],
  ])("keeps the message and says so when the clipboard %s", async (_, navigatorStub) => {
    vi.stubGlobal("navigator", navigatorStub);
    render(<CopyMessage message="Hi there" />);
    press();
    expect(await screen.findByText(/Could not copy/)).toHaveAttribute("aria-live", "polite");
    expect(screen.getByText("Hi there")).toBeInTheDocument();
  });
});

describe("the registry", () => {
  it("links only Help guides that exist, by their headings", () => {
    for (const [slug, title] of Object.entries(HELP_GUIDES)) {
      expect(readFileSync(path.join(process.cwd(), "docs/help", `${slug}.md`), "utf8").split(/\r?\n/)[0]).toBe(`# ${title}`);
    }
  });
});
