import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { createFixtureFramework, getBaseFramework } from "@/test/framework-fixtures";
import { getRegulatoryChangeTasks } from "@/lib/regulatory-change-tasks";
import { getNeedsNewOwnerTasks } from "@/lib/needs-new-owner-tasks";
import { loadRegulatoryChangeChoices, loadRegulatoryChanges } from "@/lib/regulatory-changes";
import { loadUserHeld } from "@/lib/user-deactivation";
import { roleView } from "@/app/home/role-view";
import { DELETE as DELETE_FRAMEWORK } from "@/app/api/frameworks/[id]/route";
import { GET, POST } from "../route";
import { GET as GET_ONE, PATCH } from "../[id]/route";
import { POST as DECIDE } from "../[id]/decision/route";

/**
 * The Regulatory Change record and its applicability decision (#630): who reads and writes, what is refused (and writes nothing), the one
 * decision, the history, the My tasks rows and the Framework that can't be retired. Fixtures are `Test 630 ...` and removed in afterAll.
 */

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = {
  cm: "COMPLIANCE_MANAGER",
  admin: "ADMIN",
  owner: "SYSTEM_OWNER", // Framework Owner of fwA
  otherOwner: "SYSTEM_OWNER", // Framework Owner of fwB
  auditor: "INTERNAL_AUDITOR", // recorded Framework Owner of fwC, read-only
  stranger: "VIEWER",
  gone: "COMPLIANCE_MANAGER", // deactivated
};
const users: Record<string, string> = {};
let fwA: string;
let fwB: string;
let fwC: string;
let draft: string; // a Draft Framework owned by nobody
let baseId: string;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const body = (extra: Record<string, unknown> = {}) => ({
  frameworkId: fwA,
  sourceUrl: "https://example.org/amendment",
  title: `Test 630 Amendment ${suffix}`,
  summary: "A new clause",
  publicationDate: "2026-01-10",
  effectiveDate: "2026-03-01",
  ownerId: users.cm,
  actionDeadline: "2099-06-30",
  ...extra,
});
const as = (key: string | null) => (key ? users[key] : null);
const create = async (userKey: string | null, extra: Record<string, unknown> = {}) => {
  const response = await POST(requestAs("/api/regulatory-changes", as(userKey), "POST", body(extra)));
  return { status: response.status, json: await response.json() };
};
const createOk = async (userKey: string, extra: Record<string, unknown> = {}) => {
  const made = await create(userKey, extra);
  expect(made.status, JSON.stringify(made.json)).toBe(201);
  return made.json.change.id as string;
};
const patch = async (userKey: string | null, id: string, payload: unknown) => {
  const response = await PATCH(requestAs(`/api/regulatory-changes/${id}`, as(userKey), "PATCH", payload), ctx(id));
  return { status: response.status, json: await response.json() };
};
const decide = async (userKey: string | null, id: string, payload: unknown = { decision: "APPLIES", reason: "It is in scope" }) => {
  const response = await DECIDE(requestAs(`/api/regulatory-changes/${id}/decision`, as(userKey), "POST", payload), ctx(id));
  return { status: response.status, json: await response.json() };
};
const read = async (userKey: string | null, id: string) => {
  const response = await GET_ONE(requestAs(`/api/regulatory-changes/${id}`, as(userKey), "GET"), ctx(id));
  return { status: response.status, json: await response.json() };
};
const snapshot = async (id: string) => JSON.stringify(await prisma.regulatoryChange.findUnique({ where: { id }, include: { history: { orderBy: { id: "asc" } } } }));
const fixtureFrameworks = () => [fwA, fwB, fwC, draft];
const count = () => prisma.regulatoryChange.count({ where: { title: { contains: suffix } } });

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-630-${key}-${suffix}@example.com`, name: `Test 630 ${key} ${suffix}`, role, deactivatedAt: key === "gone" ? new Date() : null } })).id;
  }
  fwA = (await createFixtureFramework("630 A")).id;
  fwB = (await createFixtureFramework("630 B")).id;
  fwC = (await createFixtureFramework("630 C")).id;
  draft = (await createFixtureFramework("630 Draft")).id;
  await prisma.framework.update({ where: { id: fwA }, data: { ownerId: users.owner } });
  await prisma.framework.update({ where: { id: fwB }, data: { ownerId: users.otherOwner } });
  await prisma.framework.update({ where: { id: fwC }, data: { ownerId: users.auditor } });
  await prisma.framework.update({ where: { id: draft }, data: { status: "DRAFT" } });
  baseId = (await getBaseFramework()).id;
});

afterAll(async () => {
  await prisma.regulatoryChange.deleteMany({ where: { OR: [{ frameworkId: { in: fixtureFrameworks() } }, { title: { contains: suffix } }] } });
  await prisma.framework.updateMany({ where: { id: { in: fixtureFrameworks() } }, data: { ownerId: null } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("Regulatory Change: recording (#630)", () => {
  it("lets a Compliance Manager and the Framework's owner record one, with a history row, on Draft Frameworks too", async () => {
    const byCm = await create("cm", { frameworkId: draft });
    expect(byCm.status).toBe(201);
    expect(byCm.json.change).toMatchObject({ status: "AWAITING_DECISION", closedAt: null, decision: null, overdue: false, publicationDate: "2026-01-10", canEdit: true, canDecide: true });
    expect(byCm.json.change.history).toEqual([expect.objectContaining({ kind: "CREATED", actorName: `Test 630 cm ${suffix}` })]);
    expect((await create("owner", { ownerId: users.owner })).status).toBe(201);
    // No ordering rule between the dates.
    expect((await create("cm", { publicationDate: "2027-01-01", effectiveDate: "2025-01-01", actionDeadline: "2020-01-01" })).status).toBe(201);
  });

  it("lets only a Compliance Manager act on and own a change on the base Framework", async () => {
    // The base Framework is shared, so this file never gives it an owner; its own owner's refusal is covered by the rules test.
    const before = await count();
    expect((await create("owner", { frameworkId: baseId })).status).toBe(403);
    expect((await create("cm", { frameworkId: baseId, ownerId: users.owner })).status).toBe(400);
    expect(await count()).toBe(before);
    expect((await create("cm", { frameworkId: baseId })).status).toBe(201);
  });

  it("refuses everyone else, another Framework's owner and an Admin included, writing nothing", async () => {
    const before = await count();
    expect((await create(null)).status).toBe(401);
    expect((await create("otherOwner")).status).toBe(403);
    expect((await create("admin")).status).toBe(403);
    expect((await create("stranger")).status).toBe(403);
    expect((await create("auditor", { frameworkId: fwC })).status).toBe(403);
    // A Draft Framework the user can't see reads as missing.
    expect((await create("stranger", { frameworkId: draft })).status).toBe(400);
    expect((await create("cm", { frameworkId: "no-such-framework" })).status).toBe(400);
    expect(await count()).toBe(before);
  });

  it("refuses an ineligible owner", async () => {
    const before = await count();
    for (const ownerId of [users.otherOwner, users.admin, users.stranger, users.gone, "no-such-user"]) {
      expect((await create("cm", { ownerId })).status).toBe(400);
    }
    expect((await create("cm", { frameworkId: fwC, ownerId: users.auditor })).status).toBe(400);
    expect(await count()).toBe(before);
  });

  it("refuses bad input", async () => {
    const before = await count();
    for (const extra of [
      { sourceUrl: "javascript:alert(1)" },
      { sourceUrl: "ftp://example.org/x" },
      { title: "   " },
      { summary: "" },
      { publicationDate: "2026-02-30" },
      { effectiveDate: undefined },
      { actionDeadline: "soon" },
      { ownerId: undefined },
      { status: "APPLIES" },
    ]) {
      expect((await create("cm", extra)).status, JSON.stringify(extra)).toBe(400);
    }
    expect(await count()).toBe(before);
  });

  it("offers each writer only their Frameworks and eligible owners", async () => {
    const forOwner = await loadRegulatoryChangeChoices({ id: users.owner, role: "SYSTEM_OWNER" });
    expect(forOwner.frameworks.map((framework) => framework.id)).toEqual([fwA]);
    const ownerIds = forOwner.frameworks[0].owners.map((user) => user.id);
    expect(ownerIds).toEqual(expect.arrayContaining([users.cm, users.owner]));
    for (const excluded of [users.gone, users.admin, users.otherOwner]) expect(ownerIds).not.toContain(excluded);
    expect((await loadRegulatoryChangeChoices({ id: users.admin, role: "ADMIN" })).frameworks).toEqual([]);
  });
});

describe("Regulatory Change: reading and editing (#630)", () => {
  it("is readable by writers, the owner of the change and Admins; anyone else gets 404", async () => {
    const id = await createOk("cm");
    for (const key of ["cm", "owner", "admin"]) expect((await read(key, id)).status).toBe(200);
    for (const key of ["otherOwner", "stranger", "auditor"]) expect((await read(key, id)).status).toBe(404);
    expect((await read(null, id)).status).toBe(401);
    expect((await read("cm", "no-such-change")).status).toBe(404);
    expect((await read("admin", id)).json.change).toMatchObject({ canEdit: false, canDecide: false });

    const listFor = async (key: string) => (await (await GET(requestAs("/api/regulatory-changes", users[key], "GET"))).json()).changes.map((change: { id: string }) => change.id);
    expect(await listFor("owner")).toContain(id);
    expect(await listFor("admin")).toContain(id);
    expect(await listFor("otherOwner")).not.toContain(id);
    expect((await loadRegulatoryChanges({ id: users.stranger, role: "VIEWER" })).items).toEqual([]);
  });

  it("keeps a former Framework Owner reading a change they own, with no right to write it", async () => {
    const id = await createOk("cm", { ownerId: users.owner });
    await prisma.framework.update({ where: { id: fwA }, data: { ownerId: null } });
    try {
      const seen = await read("owner", id);
      expect(seen.status).toBe(200);
      expect(seen.json.change).toMatchObject({ canEdit: false, canDecide: false });
      const before = await snapshot(id);
      expect((await patch("owner", id, { title: `Test 630 Taken ${suffix}` })).status).toBe(403);
      expect((await decide("owner", id)).status).toBe(403);
      expect(await snapshot(id)).toBe(before);
      // Other edits don't require the stored owner to still qualify.
      expect((await patch("cm", id, { summary: "Reworded" })).status).toBe(200);
      expect(await getRegulatoryChangeTasks({ id: users.owner, role: "SYSTEM_OWNER" })).not.toContainEqual(expect.objectContaining({ id: `${id}:regulatory-change` }));
    } finally {
      await prisma.framework.update({ where: { id: fwA }, data: { ownerId: users.owner } });
    }
  });

  it("writes one history row per edit that changes something, and refuses the others without writing", async () => {
    const id = await createOk("cm");
    const edited = await patch("owner", id, { title: `Test 630 Renamed ${suffix}`, actionDeadline: "2099-07-01", ownerId: users.owner });
    expect(edited.status).toBe(200);
    expect(edited.json.changed).toBe(true);
    expect(edited.json.change.history).toHaveLength(2);
    expect(edited.json.change.history[0].detail).toContain("Action deadline changed from 2099-06-30 to 2099-07-01");

    const before = await snapshot(id);
    const same = await patch("cm", id, { title: `Test 630 Renamed ${suffix}`, actionDeadline: "2099-07-01" });
    expect(same.json.changed).toBe(false);
    expect((await patch("admin", id, { summary: "x" })).status).toBe(403);
    expect((await patch("otherOwner", id, { summary: "x" })).status).toBe(404);
    expect((await patch("cm", id, { ownerId: users.stranger })).status).toBe(400);
    expect((await patch("cm", id, { title: `Test 630 Half ${suffix}`, ownerId: users.stranger })).status).toBe(400);
    expect((await patch("cm", id, { frameworkId: fwB })).status).toBe(400);
    expect((await patch("cm", id, {})).status).toBe(400);
    expect(await snapshot(id)).toBe(before);
  });

  it("rolls the change back when its history row can't be written", async () => {
    const id = await createOk("cm");
    const before = await snapshot(id);
    const trigger = `test630_${suffix}`;
    await prisma.$executeRawUnsafe(`CREATE FUNCTION ${trigger}() RETURNS trigger AS $$ BEGIN IF NEW."changeId" = '${id}' THEN RAISE EXCEPTION 'no history'; END IF; RETURN NEW; END $$ LANGUAGE plpgsql`);
    await prisma.$executeRawUnsafe(`CREATE TRIGGER ${trigger} BEFORE INSERT ON "RegulatoryChangeHistory" FOR EACH ROW EXECUTE FUNCTION ${trigger}()`);
    try {
      await expect(patch("cm", id, { summary: "Lost" })).rejects.toThrow();
      await expect(decide("cm", id)).rejects.toThrow();
    } finally {
      await prisma.$executeRawUnsafe(`DROP TRIGGER ${trigger} ON "RegulatoryChangeHistory"`);
      await prisma.$executeRawUnsafe(`DROP FUNCTION ${trigger}()`);
    }
    expect(await snapshot(id)).toBe(before);
  });
});

describe("Regulatory Change: the applicability decision (#630)", () => {
  it("closes a Not applicable change, which then refuses edits and another decision", async () => {
    const id = await createOk("cm");
    const decided = await decide("owner", id, { decision: "NOT_APPLICABLE", reason: "  Not our market  " });
    expect(decided.status).toBe(201);
    expect(decided.json.change).toMatchObject({ status: "NOT_APPLICABLE", canEdit: false, canDecide: false, decision: { reason: "Not our market", decidedByName: `Test 630 owner ${suffix}` } });
    expect(decided.json.change.closedAt).not.toBeNull();
    expect(decided.json.change.history[0]).toMatchObject({ kind: "DECIDED" });

    const before = await snapshot(id);
    expect((await patch("cm", id, { summary: "x" })).status).toBe(409);
    expect((await decide("cm", id)).status).toBe(409);
    expect(await snapshot(id)).toBe(before);
  });

  it("keeps an Applies change open and editable, with the decision unchangeable", async () => {
    const id = await createOk("cm");
    const decided = await decide("cm", id);
    expect(decided.json.change).toMatchObject({ status: "APPLIES", closedAt: null, canEdit: true, canDecide: false });
    expect((await patch("owner", id, { actionDeadline: "2099-09-01" })).status).toBe(200);
    const before = await snapshot(id);
    expect((await decide("cm", id, { decision: "NOT_APPLICABLE", reason: "Changed my mind" })).status).toBe(409);
    expect(await snapshot(id)).toBe(before);
  });

  it("refuses a decision without a reason or from someone who may not decide", async () => {
    const id = await createOk("cm");
    const before = await snapshot(id);
    for (const payload of [{ decision: "APPLIES" }, { decision: "APPLIES", reason: "   " }, { decision: "APPLIES", reason: "x".repeat(2001) }, { decision: "MAYBE", reason: "x" }]) {
      expect((await decide("cm", id, payload)).status).toBe(400);
    }
    expect((await decide(null, id)).status).toBe(401);
    expect((await decide("admin", id)).status).toBe(403);
    expect((await decide("otherOwner", id)).status).toBe(404);
    expect((await decide("stranger", id)).status).toBe(404);
    expect(await snapshot(id)).toBe(before);
  });

  it("lets only one of two concurrent decisions through", async () => {
    const id = await createOk("cm");
    const results = await Promise.all([
      decide("cm", id, { decision: "APPLIES", reason: "Yes" }),
      decide("owner", id, { decision: "NOT_APPLICABLE", reason: "No" }),
    ]);
    expect(results.map((result) => result.status).sort()).toEqual([201, 409]);
    expect(await prisma.regulatoryChangeHistory.count({ where: { changeId: id, kind: "DECIDED" } })).toBe(1);
  });
});

describe("Regulatory Change: tasks, deactivation and Framework retirement (#630)", () => {
  const NOW = new Date("2030-05-10T12:00:00Z");
  const rowsFor = async (id: string) => (await getRegulatoryChangeTasks({ id: users.cm, role: "COMPLIANCE_MANAGER" }, NOW)).filter((row) => row.id === `${id}:regulatory-change`);

  it("shows the owner a row while a decision is awaited, and an Applies change only once overdue", async () => {
    const awaiting = await createOk("cm", { actionDeadline: "2030-05-10" }); // the deadline day itself is not overdue
    const late = await createOk("cm", { actionDeadline: "2030-05-09" });
    const appliesSoon = await createOk("cm", { actionDeadline: "2030-06-01" });
    const appliesLate = await createOk("cm", { actionDeadline: "2030-05-01" });
    const closed = await createOk("cm", { actionDeadline: "2030-05-01" });
    await decide("cm", appliesSoon);
    await decide("cm", appliesLate);
    await decide("cm", closed, { decision: "NOT_APPLICABLE", reason: "No" });

    expect(await rowsFor(awaiting)).toEqual([expect.objectContaining({ status: "Awaiting decision", href: `/frameworks/regulatory-changes/${awaiting}` })]);
    expect(await rowsFor(late)).toEqual([expect.objectContaining({ status: "Overdue", tone: "danger" })]);
    expect(await rowsFor(appliesSoon)).toEqual([]);
    expect(await rowsFor(appliesLate)).toEqual([expect.objectContaining({ status: "Overdue" })]);
    expect(await rowsFor(closed)).toEqual([]);

    const view = await roleView({ id: users.cm, name: "Test 630 cm", role: "COMPLIANCE_MANAGER" }, NOW);
    expect(view.tasks).toContainEqual(expect.objectContaining({ id: `${late}:regulatory-change` }));
  });

  it("lists a deactivated owner's open changes as held", async () => {
    const leaver = (await prisma.user.create({ data: { email: `test-630-leaver-${suffix}@example.com`, name: `Test 630 leaver ${suffix}`, role: "COMPLIANCE_MANAGER" } })).id;
    users.leaver = leaver;
    const open = await createOk("cm", { ownerId: leaver });
    const closed = await createOk("cm", { ownerId: leaver });
    await decide("cm", closed, { decision: "NOT_APPLICABLE", reason: "No" });
    await prisma.user.update({ where: { id: leaver }, data: { deactivatedAt: new Date() } });

    const held = await loadUserHeld(prisma, leaver);
    expect(held).toEqual([expect.objectContaining({ key: "regulatory-changes", items: [expect.objectContaining({ id: open, href: `/frameworks/regulatory-changes/${open}` })] })]);
    expect(await getNeedsNewOwnerTasks({ role: "ADMIN" })).toContainEqual(expect.objectContaining({ id: `${leaver}:needs-new-owner` }));
  });

  it("won't let a Framework with Regulatory Changes be retired", async () => {
    const framework = (await createFixtureFramework("630 Retire")).id;
    const id = await createOk("cm", { frameworkId: framework });
    const response = await DELETE_FRAMEWORK(requestAs(`/api/frameworks/${framework}`, users.cm, "DELETE"), ctx(framework));
    expect(response.status).toBe(409);
    expect((await response.json()).error).toContain("Regulatory Changes");
    expect(await prisma.framework.count({ where: { id: framework } })).toBe(1);
    expect(await prisma.regulatoryChange.count({ where: { id } })).toBe(1);
    // Removed here so the fixture cleanup can delete the Framework.
    await prisma.regulatoryChange.delete({ where: { id } });
  });
});
