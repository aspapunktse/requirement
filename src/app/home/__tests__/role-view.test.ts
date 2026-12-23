import { homeTiles } from "../home-view";
import { paletteItems } from "@/components/JumpPalette";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { addQueryMessage, raiseQuery, NAMED } from "@/lib/assessment-queries";
import { roleView } from "../role-view";

describe("roleView: owner tasks for any role (#98)", () => {
  const suffix = `${process.pid}-${Date.now()}`;
  const emails: string[] = [];
  const systemIds: string[] = [];
  let approverId: string;
  let controlId: string;

  async function makeUser(key: string, role: UserRole) {
    const email = `test-home-owner-${key}-${suffix}@example.com`;
    emails.push(email);
    return prisma.user.create({ data: { email, name: `Test Home ${key}`, role } });
  }

  async function makeSystem(ownerId: string, name: string, status: "DRAFT" | "IN_REVIEW" = "DRAFT") {
    const system = await prisma.system.create({ data: { name: `Test Home ${name} ${suffix}`, ownerId, status } });
    systemIds.push(system.id);
    return system;
  }

  /** A rejected Draft owned by `ownerId`, plus a Query on it awaiting the owner's reply. */
  async function ownedSystemWithQuery(ownerId: string, name: string) {
    const system = await makeSystem(ownerId, name);
    await prisma.approval.create({ data: { systemId: system.id, reviewRoundId: (await prisma.reviewRound.create({ data: { systemId: system.id } })).id, approverId, decision: "REJECTED" } });
    const query = await raiseQuery(system, controlId, approverId, "Please explain", NAMED);
    return { system, query };
  }

  const ids = (view: { tasks?: { id: string }[] }) => (view.tasks ?? []).map((t) => t.id);
  const labels = (view: { stats: { label: string }[] }) => view.stats.map((s) => s.label);
  /** The stats without the interaction hints (`filter`, `tone`) the Home page adds. */
  const figures = (view: { stats: { label: string; value: number | string }[] }) => view.stats.map(({ label, value }) => ({ label, value }));

  // Other test files run against the same database, and some task rows come from records that don't name the User: every reader of a
  // Policy (#713), and the shared queues of a role. These are the kinds that reach the roles whose whole list is checked below.
  const EVERY_ROLE_SHARED_KINDS = ["Policy acknowledgement"];
  const ROLE_SHARED_KINDS: Partial<Record<UserRole, string[]>> = {
    INTERNAL_AUDITOR: ["Corrective Action", "Workpaper", "Audit Plan"],
    // Things a leaver or a reassigned reviewer left behind, for any Compliance Manager to sort out.
    COMPLIANCE_MANAGER: ["User", "Policy", "Vendor review", "Vendor follow-up", "Evidence renewal"],
  };

  /** The User's task rows without other test files' shared ones. A row of a shared kind that names this file's records stays. */
  function ownTasks(user: { role: UserRole }, view: Awaited<ReturnType<typeof roleView>>) {
    const shared = [...EVERY_ROLE_SHARED_KINDS, ...(ROLE_SHARED_KINDS[user.role] ?? [])];
    const namesOurs = (row: object) => [suffix, ...systemIds].some((ours) => JSON.stringify(row).includes(ours));
    return view.tasks?.filter((task) => !shared.includes(task.kind) || namesOurs(task));
  }

  beforeAll(async () => {
    approverId = (await makeUser("approver", "REVIEWER")).id;
    const control = await prisma.control.create({
      data: {
        code: `TEST-HOME-${suffix}`,
        title: `Test home Control ${suffix}`,
        description: "desc",
        category: "Security",
        applicability: "ORGANIZATIONAL",
      },
    });
    controlId = control.id;
  });

  afterAll(async () => {
    await prisma.assessmentQuery.deleteMany({ where: { controlAssessment: { systemId: { in: systemIds } } } });
    await prisma.controlAssessment.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.approval.deleteMany({ where: { systemId: { in: systemIds } } });
    await prisma.system.deleteMany({ where: { id: { in: systemIds } } });
    await prisma.control.deleteMany({ where: { id: controlId } });
    await prisma.user.deleteMany({ where: { email: { in: emails } } });
  });

  it("shows an owning REVIEWER the owner rows first, then their own, with each Query once", async () => {
    const reviewer = await makeUser("reviewer", "REVIEWER");
    const { system, query } = await ownedSystemWithQuery(reviewer.id, "reviewer-owned");
    // The REVIEWER's own task: someone else's System awaiting review.
    const otherOwner = await makeUser("reviewer-other-owner", "SYSTEM_OWNER");
    const awaiting = await makeSystem(otherOwner.id, "awaiting review", "IN_REVIEW");

    const view = await roleView(reviewer);
    const taskIds = ids(view);

    // The reviewer's all-Systems Query list also contains this Query (owner-side semantics on an owned System):
    // it must appear once, as the owner's row.
    expect(taskIds.filter((id) => id === query.id)).toHaveLength(1);
    expect(view.tasks?.find((t) => t.id === query.id)?.status).toBe("Awaiting your reply");
    expect(new Set(taskIds).size).toBe(taskIds.length);

    expect(taskIds).toContain(`${system.id}:rejected`);
    expect(taskIds).toContain(awaiting.id);
    // Owner rows come before the role's own.
    expect(taskIds.indexOf(`${system.id}:rejected`)).toBeLessThan(taskIds.indexOf(awaiting.id));
    expect(taskIds.indexOf(query.id)).toBeLessThan(taskIds.indexOf(awaiting.id));
    expect(view.tasks?.find((t) => t.id === awaiting.id)?.status).toBe("Awaiting review");

    // Role stats kept; one owner stat added; "Open questions" not repeated.
    expect(labels(view)).toEqual(["Awaiting review", "Open questions", "Oldest waiting", "Your Systems needing attention"]);
    expect(view.stats.find((s) => s.label === "Your Systems needing attention")?.value).toBe(1);
    expect(view.tiles.map((t) => t.title)).toEqual(["Browse Systems", "Control Library", "Statement of Applicability"]);
  });

  it.each(["REVIEWER", "RISK_OWNER"] as const)("links a %s's Query task to the question itself, not the System (#695)", async (role) => {
    const user = await makeUser(`query-link-${role}`, role);
    const owner = await makeUser(`query-link-owner-${role}`, "SYSTEM_OWNER");
    const system = await makeSystem(owner.id, `query link ${role}`);
    const query = await raiseQuery(system, controlId, approverId, "Please explain", NAMED);
    // The owner has replied, so it is the reviewing side's turn.
    await addQueryMessage(query.id, owner.id, "Here you go", NAMED);

    const task = (await roleView(user)).tasks?.find((t) => t.id === query.id);
    expect(task).toMatchObject({ kind: "Query", status: "Your turn", href: `/systems/${system.id}?query=${query.id}#controls/TEST-HOME-${suffix}` });
  });

  it("creates the My tasks list for an owning VIEWER, who has none today", async () => {
    const viewer = await makeUser("viewer", "VIEWER");
    const { system, query } = await ownedSystemWithQuery(viewer.id, "viewer-owned");

    const view = await roleView(viewer);
    expect(ids({ tasks: ownTasks(viewer, view) }).sort()).toEqual([`${system.id}:rejected`, query.id].sort());
    expect(labels(view)).toEqual(["Onboarded systems", "Your Systems needing attention", "Open questions"]);
    expect(view.stats.find((s) => s.label === "Open questions")?.value).toBe(1);
  });

  it("shows an owning ADMIN, RISK_OWNER and BUSINESS_RISK_OWNER the owner rows without duplicates", async () => {
    for (const role of ["ADMIN", "RISK_OWNER", "BUSINESS_RISK_OWNER"] as const) {
      const user = await makeUser(`owning-${role}`, role);
      const { system, query } = await ownedSystemWithQuery(user.id, `${role}-owned`);
      const view = await roleView(user);
      const taskIds = ids(view);
      expect(taskIds, role).toContain(`${system.id}:rejected`);
      expect(taskIds.filter((id) => id === query.id), role).toHaveLength(1);
      expect(new Set(taskIds).size, role).toBe(taskIds.length);
    }
  });

  it("leaves a user who owns no System with exactly their role view", async () => {
    // Someone else's rejected System must not leak into a non-owner's view.
    const stranger = await makeUser("stranger-owner", "SYSTEM_OWNER");
    await ownedSystemWithQuery(stranger.id, "stranger-owned");

    for (const role of ["VIEWER", "ADMIN", "REVIEWER"] as const) {
      const user = await makeUser(`none-${role}`, role);
      const view = await roleView(user);
      expect(labels(view), role).not.toContain("Your Systems needing attention");
      expect(ids(view).filter((id) => id.endsWith(":rejected")), role).toEqual([]);
    }
    const bystander = await makeUser("none-viewer-2", "VIEWER");
    const viewer = await roleView(bystander);
    expect(ownTasks(bystander, viewer)).toEqual([]);
    expect(labels(viewer)).toEqual(["Onboarded systems"]);
  });

  it("gives a COMPLIANCE_MANAGER no owner tasks even when recorded as an owner", async () => {
    const manager = await makeUser("compliance", "COMPLIANCE_MANAGER");
    await ownedSystemWithQuery(manager.id, "compliance-owned");
    const view = await roleView(manager);
    expect(ownTasks(manager, view)).toEqual([]);
    expect(labels(view)).toEqual(["Controls", "Frameworks"]);
  });

  it("points the Frameworks tile at the catalog, and no tile at the retired /admin/frameworks (#413)", async () => {
    const manager = await makeUser("frameworks-tile-cm", "COMPLIANCE_MANAGER");
    expect((await roleView(manager)).tiles.filter((t) => t.title === "Frameworks").map((t) => t.href)).toEqual(["/frameworks"]);
    for (const role of ["ADMIN", "COMPLIANCE_MANAGER", "VIEWER"] as const) {
      const user = await makeUser(`frameworks-tile-${role}`, role);
      expect((await roleView(user)).tiles.some((t) => t.href.startsWith("/admin/frameworks")), role).toBe(false);
    }
  });

  it("gives only an ADMIN the Settings shortcut (#240), which the Ctrl+K palette lists as a page", async () => {
    const admin = await makeUser("settings-tile-admin", "ADMIN");
    const view = await roleView(admin);
    expect(view.tiles.filter((t) => t.href === "/admin/settings").map((t) => t.title)).toEqual(["Settings"]);
    expect(paletteItems([], homeTiles(view.tiles), "settings")).toMatchObject([{ group: "Pages", label: "Settings", href: "/admin/settings" }]);
    for (const role of ["COMPLIANCE_MANAGER", "SYSTEM_OWNER", "VIEWER", "INTERNAL_AUDITOR"] as const) {
      const other = await makeUser(`settings-tile-${role}`, role);
      expect((await roleView(other)).tiles.filter((t) => t.href === "/admin/settings"), role).toEqual([]);
    }
  });

  it.each(Object.values(UserRole))("gives the %s one shortcut per destination, the Framework catalog included (#707)", async (role) => {
    const user = await makeUser(`one-per-href-${role}`, role);
    const tiles = homeTiles((await roleView(user)).tiles);
    const hrefs = tiles.map((t) => t.href);
    expect(hrefs).toEqual([...new Set(hrefs)]);
    expect(tiles.filter((t) => t.href === "/frameworks").map((t) => t.title)).toEqual([role === "COMPLIANCE_MANAGER" ? "Frameworks" : "Framework coverage"]);
    expect(tiles.filter((t) => t.primary)).toEqual([tiles[0]]);
  });

  describe("INTERNAL_AUDITOR (#147)", () => {
    it("has a live Internal Audits tile counting draft audits, the read tiles and an empty My tasks (#152)", async () => {
      const auditor = await makeUser("auditor", "INTERNAL_AUDITOR");
      const view = await roleView(auditor);
      expect(ownTasks(auditor, view)).toEqual([]);
      expect(labels(view)).toEqual(["Systems", "Frameworks", "Draft Internal Audits", "Check-ups awaiting evaluation"]);
      expect(view.tiles.map((t) => t.title)).toEqual([
        "Internal Audits",
        "Browse Systems",
        "Organization Controls",
        "Control Library",
        "Statement of Applicability",
        "Organization Risks",
      ]);
      expect(view.tiles.find((t) => t.title === "Internal Audits")).toMatchObject({ href: "/internal-audits" });
      expect(view.tiles.every((t) => !t.disabled)).toBe(true);
    });

    it("counts the draft Internal Audits in the stat and on the tile", async () => {
      const auditor = await makeUser("auditor-drafts", "INTERNAL_AUDITOR");
      const dueDate = new Date("2030-01-01T00:00:00Z");
      await prisma.internalAudit.createMany({
        data: [0, 1].map((n) => ({ title: `Test 152 home draft ${n} ${suffix}`, dueDate, createdById: auditor.id })),
      });
      await prisma.internalAudit.create({
        data: { title: `Test 152 home launched ${suffix}`, dueDate, createdById: auditor.id, status: "LAUNCHED" },
      });
      try {
        const view = await roleView(auditor);
        // The count spans every auditor's drafts and other test files add and remove their own
        // meanwhile, so assert only that ours (two drafts, one launched) are in it.
        const drafts = view.stats.find((s) => s.label === "Draft Internal Audits")?.value as number;
        expect(drafts).toBeGreaterThanOrEqual(2);
        expect(view.tiles.find((t) => t.title === "Internal Audits")?.foot).toMatch(/^[0-9]+ drafts?, [0-9]+ launched$/);
        // ...and the launched one is counted on the tile, apart from the drafts.
        const launched = Number(view.tiles.find((t) => t.title === "Internal Audits")?.foot?.match(/, ([0-9]+) launched$/)?.[1]);
        expect(launched).toBeGreaterThanOrEqual(1);
      } finally {
        await prisma.internalAudit.deleteMany({ where: { createdById: auditor.id } });
      }
    });

    it.each(["ADMIN", "COMPLIANCE_MANAGER", "RISK_OWNER"] as const)("gives the %s a read-only Internal Audits tile", async (role) => {
      const reader = await makeUser(`audits-tile-${role}`, role);
      const tiles = (await roleView(reader)).tiles.filter((t) => t.href === "/internal-audits");
      expect(tiles).toHaveLength(1);
      expect(tiles[0].description).toMatch(/Read-only/);
    });

    it.each(["SYSTEM_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER"] as const)("gives the %s no Internal Audits tile", async (role) => {
      const other = await makeUser(`no-audits-tile-${role}`, role);
      expect((await roleView(other)).tiles.filter((t) => t.href === "/internal-audits")).toEqual([]);
    });

    it("gives no owner tasks even when recorded as a System owner, and no Control Owner tasks for a Control it owns", async () => {
      const auditor = await makeUser("auditor-owner", "INTERNAL_AUDITOR");
      await ownedSystemWithQuery(auditor.id, "auditor-owned");
      const owned = await prisma.control.create({
        data: {
          code: `TEST-HOME-IA-${suffix}`,
          title: `Test home IA Control ${suffix}`,
          description: "desc",
          category: "Security",
          applicability: "ORGANIZATIONAL",
          ownerId: auditor.id,
        },
      });
      try {
        const view = await roleView(auditor);
        expect(ownTasks(auditor, view)).toEqual([]);
        expect(labels(view)).toEqual(["Systems", "Frameworks", "Draft Internal Audits", "Check-ups awaiting evaluation"]);
      } finally {
        await prisma.control.delete({ where: { id: owned.id } });
      }
    });
  });

  describe("SYSTEM_OWNER is unchanged", () => {
    it("shows the owner rows and the two owner stats, each row once", async () => {
      const owner = await makeUser("system-owner", "SYSTEM_OWNER");
      const { system, query } = await ownedSystemWithQuery(owner.id, "system-owner-owned");

      const view = await roleView(owner);
      expect(ids({ tasks: ownTasks(owner, view) }).sort()).toEqual([`${system.id}:rejected`, query.id].sort());
      expect(view.tasks?.find((t) => t.id === query.id)).toMatchObject({
        kind: "Query",
        status: "Awaiting your reply",
        subtitle: system.name,
      });
      expect(figures(view)).toEqual([
        { label: "Needing attention", value: 1 },
        { label: "Open questions", value: 1 },
      ]);
      expect(view.tiles.map((t) => t.title)).toEqual(["Create a System", "Browse your Systems", "Control Library", "Statement of Applicability"]);
    });

    it("still shows an empty My tasks and zeroed stats while owning nothing", async () => {
      const owner = await makeUser("system-owner-empty", "SYSTEM_OWNER");
      const view = await roleView(owner);
      expect(ownTasks(owner, view)).toEqual([]);
      expect(figures(view)).toEqual([
        { label: "Needing attention", value: 0 },
        { label: "Open questions", value: 0 },
      ]);
    });
  });

  describe("the Control Library tile (#169)", () => {
    it.each(["SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "VIEWER", "BUSINESS_RISK_OWNER", "INTERNAL_AUDITOR"] as UserRole[])(
      "links the %s to the read-only page",
      async (role) => {
        const user = await makeUser(`cl-tile-${role}`, role);
        const tiles = (await roleView(user)).tiles.filter((t) => t.title === "Control Library");
        expect(tiles).toHaveLength(1);
        expect(tiles[0].href).toBe("/controls");
      },
    );

    it.each(["ADMIN", "COMPLIANCE_MANAGER"] as UserRole[])("points the %s's Control tile to /controls and adds no second one (#412)", async (role) => {
      const user = await makeUser(`cl-tile-${role}`, role);
      const view = await roleView(user);
      expect(view.tiles.filter((t) => t.href === "/controls")).toHaveLength(1);
      expect(view.tiles.some((t) => t.href === "/admin/controls")).toBe(false);
    });
  });

  describe("the Statement of Applicability tile (#145)", () => {
    const ALL_ROLES: UserRole[] = [
      "ADMIN",
      "COMPLIANCE_MANAGER",
      "SYSTEM_OWNER",
      "RISK_OWNER",
      "REVIEWER",
      "BUSINESS_RISK_OWNER",
      "VIEWER",
      "INTERNAL_AUDITOR",
    ];

    it.each(ALL_ROLES)("is on the %s's home", async (role) => {
      const user = await makeUser(`soa-tile-${role}`, role);
      const tiles = (await roleView(user)).tiles.filter((t) => t.href === "/statement-of-applicability");
      expect(tiles).toHaveLength(1);
      expect(tiles[0].title).toBe("Statement of Applicability");
    });
  });
});
