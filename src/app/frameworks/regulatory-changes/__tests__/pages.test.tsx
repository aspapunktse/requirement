import type { UserRole } from "@prisma/client";
import { renderToStaticMarkup } from "react-dom/server";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { prisma } from "@/lib/prisma";
import { loadFrameworkView, loadRegister } from "@/lib/regulatory-change-register";
import { createFixtureFramework } from "@/test/framework-fixtures";

const acting = vi.hoisted(() => ({ userId: null as string | null }));
vi.mock("@/lib/acting-user", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/acting-user")>();
  return { ...original, getActingUser: async () => (acting.userId ? prisma.user.findUnique({ where: { id: acting.userId } }) : null) };
});
vi.mock("next/navigation", () => ({
  notFound: () => {
    throw new Error("NOT_FOUND");
  },
  useRouter: () => ({ push: () => {}, refresh: () => {} }),
}));

import { ChangeDetailPanel } from "../ChangeDetailPanel";
import RegulatoryChangesPage from "../page";

// What the Regulatory Change pages show each role (#632). Fixtures are `Test 632 ...`, never the base Framework.
const suffix = `${process.pid}-${Date.now()}`;
const ROLES: Record<string, UserRole> = { cm: "COMPLIANCE_MANAGER", admin: "ADMIN", fo: "SYSTEM_OWNER", changeOwner: "SYSTEM_OWNER", stranger: "VIEWER" };
const users: Record<string, string> = {};
let mine: string;
let other: string;
let draft: string;
const changes: Record<string, string> = {};

const as = (key: string) => ({ id: users[key], role: ROLES[key] });
const page = async (key: string, query: Record<string, string> = {}) => {
  acting.userId = users[key];
  return renderToStaticMarkup(await RegulatoryChangesPage({ params: Promise.resolve({}), searchParams: Promise.resolve(query) }));
};
const ours = <T extends { id: string }>(rows: T[]) => rows.filter((row) => Object.values(changes).includes(row.id)).map((row) => row.id).sort();
const frameworkView = (key: string, framework: string | null = null, chosen: string | null = null) =>
  loadFrameworkView(as(key), { framework, draft: chosen, tab: "diff" });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-632-${key}-${suffix}@example.com`, name: `Test 632 ${key} ${suffix}`, role } })).id;
  }
  mine = (await createFixtureFramework("632 Mine")).id;
  other = (await createFixtureFramework("632 Other")).id;
  draft = (await createFixtureFramework("632 Secret Draft")).id;
  await prisma.framework.update({ where: { id: mine }, data: { ownerId: users.fo } });
  // A Draft superseding the Framework Owner's Framework, which that owner can't see (they don't own the Draft).
  await prisma.framework.update({ where: { id: draft }, data: { status: "DRAFT", supersedesId: mine } });
  for (const [key, frameworkId, ownerKey] of [
    ["mine", mine, "cm"],
    ["other", other, "changeOwner"],
  ]) {
    changes[key] = (
      await prisma.regulatoryChange.create({
        data: {
          frameworkId,
          sourceUrl: "https://example.org/a",
          title: `Test 632 ${key} ${suffix}`,
          summary: "Summary",
          publicationDate: new Date("2026-01-01"),
          effectiveDate: new Date("2026-02-01"),
          actionDeadline: new Date("2099-01-01"),
          ownerId: users[ownerKey],
          createdById: users.cm,
          status: "APPLIES",
          decisionReason: "Reason",
          decidedById: users.cm,
          decidedAt: new Date(),
          ...(key === "mine" && { answeringFrameworkId: draft }),
        },
      })
    ).id;
  }
});

afterAll(async () => {
  await prisma.regulatoryChange.deleteMany({ where: { title: { contains: suffix } } });
  await prisma.framework.updateMany({ where: { id: { in: [mine, other, draft] } }, data: { ownerId: null, supersedesId: null } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("what the Regulatory Change pages show (#632)", () => {
  it("lists and counts only the changes each User may read", async () => {
    expect(ours((await loadRegister(as("cm"))).items)).toEqual([changes.mine, changes.other].sort());
    expect(ours((await loadRegister(as("admin"))).items)).toEqual([changes.mine, changes.other].sort());
    const fo = await loadRegister(as("fo"));
    expect(fo).toMatchObject({ canCreate: true, canOpenFrameworkView: true });
    expect(fo.items.map((item) => item.id)).toEqual([changes.mine]);
    expect(fo.frameworkOwners).toEqual({ [mine]: `Test 632 fo ${suffix}` });
    const changeOwner = await loadRegister(as("changeOwner"));
    expect(changeOwner).toMatchObject({ canCreate: false, canOpenFrameworkView: false });
    expect(changeOwner.items.map((item) => item.id)).toEqual([changes.other]);
    expect(await loadRegister(as("stranger"))).toEqual({ items: [], canCreate: false, canOpenFrameworkView: false, frameworkOwners: {} });
  });

  it("gives a Framework Owner only their own non-base Framework, without naming a Draft they can't see", async () => {
    const data = (await frameworkView("fo", other))!;
    expect(data.cards.map((card) => card.id)).toEqual([mine]);
    expect(data.items.map((item) => item.id)).toEqual([changes.mine]);
    expect(data).toMatchObject({ drafts: [], draftId: null, diff: null });
    expect(JSON.stringify(data)).not.toContain("Secret Draft");
    // Asking for the hidden Draft by id changes nothing.
    expect((await frameworkView("fo", mine, draft))!.diff).toBeNull();
    const panel = renderToStaticMarkup(await ChangeDetailPanel({ user: as("fo"), changeId: changes.mine }));
    expect(panel).toContain("A Draft version you can&#x27;t see is linked.");
    expect(panel).not.toContain("Secret Draft");
  });

  it("gives a Compliance Manager and an Admin every Framework, with the diff of the Draft that supersedes it", async () => {
    for (const key of ["cm", "admin"]) {
      const data = (await frameworkView(key, mine))!;
      expect(data.cards.map((card) => card.id)).toEqual(expect.arrayContaining([mine, other]));
      // A Draft with no changes of its own is its Framework's version, not a card.
      expect(data.cards.map((card) => card.id)).not.toContain(draft);
      expect(data.draftId).toBe(draft);
      expect(data.diff!.linked.id).toBe(draft);
      expect(data.explainedBy.map((change) => change.id)).toEqual([changes.mine]);
    }
    const panel = renderToStaticMarkup(await ChangeDetailPanel({ user: as("admin"), changeId: changes.mine }));
    expect(panel).not.toContain("Decide applicability");
    expect(panel).not.toContain("Link the revised version");
    expect(panel).not.toContain(">Edit<");
  });

  it("refuses the Framework Owner view to who is neither, and leaks nothing to an unrelated User", async () => {
    for (const key of ["changeOwner", "stranger"]) {
      expect(await frameworkView(key)).toBeNull();
      await expect(page(key, { view: "frameworks" })).rejects.toThrow("NOT_FOUND");
    }
    const html = await page("stranger", { selected: changes.mine });
    expect(html).toContain("No Regulatory Changes to show.");
    expect(html).not.toContain("Test 632 mine");
    expect(html).not.toContain("Framework Owner view");
    expect(html).toContain("Pick a change in the register");
    const open = await page("stranger", { view: "open" });
    expect(open).toContain("Nothing is open.");
    expect(open).not.toContain("Test 632");
  });

  it("offers each role its views and writes", async () => {
    const fo = await page("fo", { view: "frameworks", framework: mine });
    expect(fo).toContain("Yours");
    expect(fo).not.toContain("Open per owner:");
    const admin = await page("admin");
    expect(admin).toContain("Framework Owner view");
    expect(admin).not.toContain("Record a change");
    expect(await page("cm")).toContain("Record a change");
  });
});
