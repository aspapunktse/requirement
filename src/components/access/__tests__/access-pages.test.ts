import { readFileSync, readdirSync } from "node:fs";
import path from "node:path";
import type { ReactElement } from "react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { ACCESS_PAGES, ALL_ROLES, type AccessPageKey } from "@/components/access/access-pages";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});

/** Guards for the role-aware help pages (#506): no bare refusal line comes back, and the registry's roles are the pages' own. */
const APP = path.join(process.cwd(), "src/app");
const pageFiles = (readdirSync(APP, { recursive: true }) as string[])
  .map((file) => file.replaceAll("\\", "/"))
  .filter((file) => !file.includes("__tests__") && /(^|\/)(page|[A-Za-z]+PageBody)\.tsx$/.test(file));

/** Pages that send a reader with no acting user elsewhere instead of refusing: the sign-in page itself and Help. */
const NO_REFUSAL = ["page.tsx", "help/page.tsx", "help/[...path]/page.tsx"];

const SUFFIX = `${process.pid}-${Date.now()}`;
const users: Partial<Record<UserRole, string>> = {};

beforeAll(async () => {
  for (const role of ALL_ROLES) {
    users[role] = (await prisma.user.create({ data: { email: `test-506-pages-${role.toLowerCase()}-${SUFFIX}@example.com`, name: `Test506 pages ${role}`, role } })).id;
  }
});

afterAll(async () => {
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) as string[] } } });
});

describe("src/app pages", () => {
  it("are found by this guard", () => {
    expect(pageFiles.length).toBeGreaterThan(50);
  });

  it("refuse with the shared help page, never a bare line", () => {
    const bare = pageFiles.filter((file) => {
      const source = readFileSync(path.join(APP, file), "utf8").replace(/\/\*[\s\S]*?\*\/|\/\/.*$/gm, "");
      return /Pick a user|className="p-6|<Refusal|<EmptyState|>[^<{]*(not found|not available|Only [A-Z][^<{]* can )[^<{]*</.test(source);
    });
    expect(bare).toEqual([]);
  });

  it("use it wherever they ask who is acting", () => {
    const without = pageFiles.filter((file) => {
      const source = readFileSync(path.join(APP, file), "utf8");
      return !NO_REFUSAL.includes(file) && source.includes("getActingUser(") && !source.includes("accessState(");
    });
    expect(without).toEqual([]);
  });
});

/** Every restricted page without a route parameter, rendered as each role: it refuses exactly the roles the registry leaves out. */
const STATIC_PAGES: [AccessPageKey, () => Promise<{ default: unknown }>][] = [
  ["users", () => import("@/app/admin/users/page")],
  ["settings", () => import("@/app/admin/settings/page")],
  ["business-units", () => import("@/app/admin/business-units/page")],
  ["business-areas", () => import("@/app/admin/business-areas/page")],
  ["business-risk-owner-assignments", () => import("@/app/admin/business-risk-owners/page")],
  ["deployment-facets", () => import("@/app/admin/deployment-facets/page")],
  ["review-groups", () => import("@/app/admin/review-groups/page")],
  ["legacy-vendors", () => import("@/app/admin/legacy-vendors/page")],
  ["vendor-review-template", () => import("@/app/admin/vendor-review-template/page")],
  ["internal-audits", () => import("@/app/internal-audits/page")],
  ["internal-audit-new", () => import("@/app/internal-audits/new/page")],
  ["control-packs", () => import("@/app/internal-audits/control-packs/page")],
  ["recurring-audits", () => import("@/app/internal-audits/recurring/page")],
  ["audit-plan", () => import("@/app/audit-plans/AuditPlanPageBody").then((m) => ({ default: () => m.AuditPlanPageBody({ planId: null }) }))],
  ["organization-risks", () => import("@/app/risks/organization/page")],
  ["business-risk-owner", () => import("@/app/business-risk-owner/page")],
  ["boundary-new", () => import("@/app/compliance-boundaries/new/page")],
  ["control-new", () => import("@/app/controls/new/page")],
  ["framework-new", () => import("@/app/frameworks/new/page")],
  ["system-new", () => import("@/app/systems/new/page")],
];

describe("the suggested person's role may open the page", () => {
  it.each(STATIC_PAGES)("%s refuses exactly the roles the registry leaves out", async (key, load) => {
    const Page = (await load()).default as (props: unknown) => Promise<ReactElement<{ className?: string }>>;
    const refused: UserRole[] = [];
    for (const role of ALL_ROLES) {
      acting.userId = users[role]!;
      const element = await Page({ params: Promise.resolve({}), searchParams: Promise.resolve({}) });
      if (String(element.props.className ?? "").startsWith("hc ax")) refused.push(role);
    }
    expect(refused).toEqual(ALL_ROLES.filter((role) => !ACCESS_PAGES[key].roles.includes(role)));
  });
});
