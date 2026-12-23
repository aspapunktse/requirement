import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { createFixtureFramework } from "@/test/framework-fixtures";
import { POST as PUBLISH } from "@/app/api/frameworks/[id]/publish/route";
import { DELETE as DELETE_FRAMEWORK } from "@/app/api/frameworks/[id]/route";
import { GET as GET_ONE } from "../[id]/route";
import { DELETE as UNLINK, PUT as LINK } from "../[id]/version/route";
import { GET as IMPACT } from "../[id]/impact/route";

/**
 * The answering version of a Regulatory Change (#631): linking, the comparison and impact preview, and closure on publication.
 * Fixtures are `Test 631 ...`, never the base Framework, and removed in afterAll.
 */

const failure = vi.hoisted(() => ({ on: false }));
vi.mock("@/lib/regulatory-change-closure", async (load) => {
  const actual = await load<typeof import("@/lib/regulatory-change-closure")>();
  return {
    closeRegulatoryChangesOnPublication: async (...args: Parameters<typeof actual.closeRegulatoryChangesOnPublication>) => {
      await actual.closeRegulatoryChangesOnPublication(...args);
      if (failure.on) throw new Error("Test 631 failure after closing");
    },
  };
});

const suffix = `${process.pid}${Date.now()}`;
const ROLES: Record<string, UserRole> = { cm: "COMPLIANCE_MANAGER", owner: "SYSTEM_OWNER", otherOwner: "SYSTEM_OWNER", stranger: "VIEWER" };
const users: Record<string, string> = {};
const controls: Record<string, string> = {};
const systems: Record<string, string> = {};
let current: string;
let groupId: string;
let linkedBoundary: string;
let currentBoundary: string;
let serial = 0;

const ctx = (id: string) => ({ params: Promise.resolve({ id }) });
const call = async (handler: (request: never, context: never) => Promise<Response>, userKey: string | null, id: string, method: string, body?: unknown) => {
  const response = await handler(requestAs(`/api/x/${id}`, userKey ? users[userKey] : null, method, body) as never, ctx(id) as never);
  return { status: response.status, json: response.status === 204 ? null : await response.json() };
};
const link = (userKey: string | null, id: string, frameworkId: string) => call(LINK, userKey, id, "PUT", { frameworkId });
const unlink = (userKey: string | null, id: string) => call(UNLINK, userKey, id, "DELETE");
const read = (userKey: string | null, id: string) => call(GET_ONE, userKey, id, "GET");
const preview = (userKey: string | null, id: string) => call(IMPACT, userKey, id, "GET");
const publish = (id: string) => call(PUBLISH, "cm", id, "POST");

/** Published first (the helper's way), then a Draft superseding `supersedes`. */
async function createDraft(supersedes: string | null, ownerKey: string | null = null) {
  serial += 1;
  const framework = await createFixtureFramework(`631 Draft ${serial}`);
  await prisma.framework.update({ where: { id: framework.id }, data: { status: "DRAFT", supersedesId: supersedes, ownerId: ownerKey ? users[ownerKey] : null } });
  return framework.id;
}

async function createChange(frameworkId = current, status: "APPLIES" | "AWAITING_DECISION" | "NOT_APPLICABLE" = "APPLIES") {
  const decided = status !== "AWAITING_DECISION";
  return (
    await prisma.regulatoryChange.create({
      data: {
        frameworkId,
        sourceUrl: "https://example.org/a",
        title: `Test 631 change ${suffix}`,
        summary: "Summary",
        publicationDate: new Date("2026-01-01"),
        effectiveDate: new Date("2026-02-01"),
        actionDeadline: new Date("2099-01-01"),
        ownerId: users.cm,
        createdById: users.cm,
        status,
        ...(decided && { decisionReason: "Reason", decidedById: users.cm, decidedAt: new Date() }),
        closedAt: status === "NOT_APPLICABLE" ? new Date() : null,
      },
    })
  ).id;
}

const addRequirement = (frameworkId: string, code: string, mapped: string[], extra: { title?: string; coverage?: "FULL" | "PARTIAL" } = {}) =>
  prisma.requirement.create({
    data: {
      frameworkId,
      code,
      section: "Test",
      title: extra.title ?? `Test 631 ${code}`,
      text: "Text",
      mappings: { create: mapped.map((key) => ({ controlId: controls[key], coverage: extra.coverage ?? "FULL" })) },
    },
  });

const state = async (id: string) => prisma.regulatoryChange.findUniqueOrThrow({ where: { id }, include: { history: { orderBy: [{ createdAt: "asc" }, { id: "asc" }] } } });
const snapshot = async (id: string) => JSON.stringify(await state(id));
const kinds = async (id: string) => (await state(id)).history.map((entry) => entry.kind);
const names = (items: { id: string }[]) => items.map((item) => item.id).sort();

beforeAll(async () => {
  for (const [key, role] of Object.entries(ROLES)) {
    users[key] = (await prisma.user.create({ data: { email: `test-631-${key}-${suffix}@example.com`, name: `Test 631 ${key} ${suffix}`, role } })).id;
  }
  for (const key of ["same", "added", "removed", "recovered", "hidden"]) {
    controls[key] = (
      await prisma.control.create({ data: { code: `T631-${key}-${suffix}`, title: `Test 631 ${key}`, description: "d", category: "Test", applicability: "ORGANIZATIONAL" } })
    ).id;
  }
  current = (await createFixtureFramework("631 Current")).id;
  groupId = (await prisma.reviewGroup.create({ data: { name: `Test 631 group ${suffix}` } })).id;
  await prisma.framework.update({ where: { id: current }, data: { ownerId: users.owner, reviewGroupId: groupId } });
  for (const [key, ownerKey] of [["mine", "owner"], ["theirs", "stranger"]]) {
    systems[key] = (
      await prisma.system.create({ data: { name: `Test 631 ${key} ${suffix}`, ownerId: users[ownerKey], frameworkScopes: { connect: { id: current } } } })
    ).id;
  }
  currentBoundary = (await prisma.complianceBoundary.create({ data: { name: `Test 631 current boundary ${suffix}`, frameworks: { create: { frameworkId: current } } } })).id;
});

afterAll(async () => {
  const ours = { name: { startsWith: "Test 631" } };
  await prisma.regulatoryChange.deleteMany({ where: { title: { contains: suffix } } });
  await prisma.changeEvent.deleteMany({ where: { systemId: null, detail: { contains: "Test 631" } } });
  await prisma.complianceBoundary.deleteMany({ where: { name: { contains: suffix } } });
  await prisma.system.deleteMany({ where: { id: { in: Object.values(systems) } } });
  await prisma.framework.updateMany({ where: { name: { startsWith: "Test 631" } }, data: { ownerId: null, reviewGroupId: null, supersedesId: null } });
  await prisma.requirement.deleteMany({ where: { framework: ours } });
  await prisma.control.deleteMany({ where: { id: { in: Object.values(controls) } } });
  await prisma.reviewGroup.deleteMany({ where: { id: groupId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

describe("Linking the answering version (#631)", () => {
  it("lets the Framework Owner link, replace and unlink their own Draft, one history row each, none for a no-op, never naming it", async () => {
    const id = await createChange();
    const own = await createDraft(current, "owner");
    const second = await createDraft(current, "owner");
    const linked = await link("owner", id, own);
    expect(linked.status).toBe(200);
    expect(linked.json.change.linkedVersion).toMatchObject({ visible: true, id: own, published: false });
    expect(linked.json.change.linkableVersions.map((v: { id: string }) => v.id).sort()).toEqual([own, second].sort());
    expect((await link("owner", id, own)).json.changed).toBe(false);
    expect((await link("owner", id, second)).status).toBe(200);
    expect((await unlink("owner", id)).status).toBe(200);
    expect((await unlink("owner", id)).json.changed).toBe(false);
    const after = await state(id);
    expect(after.answeringFrameworkId).toBeNull();
    expect(after.history.map((entry) => entry.detail)).toEqual(["Linked a revised version", "Replaced the linked version", "Unlinked the revised version"]);
  });

  it("refuses the wrong Drafts, changes and Users, writing nothing", async () => {
    const id = await createChange();
    const own = await createDraft(current, "owner");
    const others = await createDraft(current, "otherOwner");
    const unrelated = await createDraft(null, "owner");
    const published = (await createFixtureFramework("631 Published successor")).id;
    await prisma.framework.update({ where: { id: published }, data: { supersedesId: current } });
    const before = await snapshot(id);

    expect((await link(null, id, own)).status).toBe(401);
    expect((await link("stranger", id, own)).status).toBe(404);
    expect((await link("otherOwner", id, others)).status).toBe(404);
    // Another owner's Draft reads as missing.
    expect((await link("owner", id, others)).status).toBe(400);
    expect((await link("owner", id, unrelated)).status).toBe(400);
    expect((await link("cm", id, published)).status).toBe(409);
    expect((await link("cm", id, current)).status).toBe(409);
    expect((await link("cm", id, "no-such-framework")).status).toBe(400);
    expect((await call(LINK, "cm", id, "PUT", { frameworkId: own, extra: 1 })).status).toBe(400);
    expect(await snapshot(id)).toBe(before);

    for (const status of ["AWAITING_DECISION", "NOT_APPLICABLE"] as const) {
      const other = await createChange(current, status);
      const untouched = await snapshot(other);
      expect((await link("cm", other, own)).status).toBe(409);
      expect(await snapshot(other)).toBe(untouched);
    }
  });

  it("tells a reader who can't see the linked Draft only that one is linked, and doesn't let them change it", async () => {
    const id = await createChange();
    const hidden = await createDraft(current);
    expect((await link("cm", id, hidden)).status).toBe(200);
    const view = await read("owner", id);
    expect(view.json.change.linkedVersion).toEqual({ visible: false });
    expect(view.json.change).toMatchObject({ canLink: false, linkableVersions: [] });
    const name = (await prisma.framework.findUniqueOrThrow({ where: { id: hidden } })).name;
    expect(JSON.stringify(view.json)).not.toContain(name);
    expect(JSON.stringify(view.json)).not.toContain(hidden);
    expect((await preview("owner", id)).json).toEqual({ state: "hidden" });

    const before = await snapshot(id);
    expect((await unlink("owner", id)).status).toBe(409);
    expect((await link("owner", id, await createDraft(current, "owner"))).status).toBe(409);
    expect(await snapshot(id)).toBe(before);

    // Once published, everyone who reads the change sees it.
    expect((await publish(hidden)).status).toBe(200);
    expect((await read("owner", id)).json.change.linkedVersion).toMatchObject({ visible: true, id: hidden, published: true });
  });

  it("keeps the link when the Draft stops superseding the Framework, and refuses to retire a linked Framework", async () => {
    const id = await createChange();
    const draft = await createDraft(current);
    await link("cm", id, draft);
    await prisma.framework.update({ where: { id: draft }, data: { supersedesId: null } });
    expect((await state(id)).answeringFrameworkId).toBe(draft);
    const refused = await call(DELETE_FRAMEWORK, "cm", draft, "DELETE");
    expect(refused.status).toBe(409);
    expect(refused.json.error).toMatch(/revised version of a Regulatory Change/);
    expect(await prisma.framework.count({ where: { id: draft } })).toBe(1);
  });
});

describe("Comparison and impact preview (#631)", () => {
  let changeId: string;
  let draft: string;

  beforeAll(async () => {
    changeId = await createChange();
    draft = await createDraft(current, "owner");
    await addRequirement(current, "1", ["same"]);
    await addRequirement(current, "2", ["removed"]);
    await addRequirement(current, "3", ["recovered"]);
    await addRequirement(draft, "1", ["same"]);
    await addRequirement(draft, "3", ["recovered"], { title: "Test 631 revised", coverage: "PARTIAL" });
    await addRequirement(draft, "4", ["added", "hidden"]);
    // A Supplementary Control of another Draft: hidden from anyone but the curators.
    await prisma.control.update({ where: { id: controls.hidden }, data: { originFrameworkId: await createDraft(null) } });
    systems.next = (
      await prisma.system.create({ data: { name: `Test 631 next ${suffix}`, ownerId: users.owner, frameworkScopes: { connect: [{ id: current }, { id: draft }] } } })
    ).id;
    linkedBoundary = (await prisma.complianceBoundary.create({ data: { name: `Test 631 next boundary ${suffix}`, frameworks: { create: { frameworkId: draft } } } })).id;
    expect((await link("owner", changeId, draft)).status).toBe(200);
  });

  afterAll(async () => {
    await prisma.control.update({ where: { id: controls.hidden }, data: { originFrameworkId: null } });
  });

  it("compares the two versions and splits what they reach, writing nothing", async () => {
    const before = await snapshot(changeId);
    const { status, json } = await preview("cm", changeId);
    expect(status).toBe(200);
    expect(json.state).toBe("ready");
    const { requirements, mappings } = json.comparison;
    expect(requirements.added.map((r: { code: string }) => r.code)).toEqual(["4"]);
    expect(requirements.removed.map((r: { code: string }) => r.code)).toEqual(["2"]);
    expect(requirements.revised.map((r: { code: string; changed: string[] }) => [r.code, r.changed])).toEqual([["3", ["title"]]]);
    expect(mappings.added.map((m: { control: { id: string } }) => m.control.id).sort()).toEqual([controls.added, controls.hidden].sort());
    expect(mappings.removed.map((m: { control: { id: string } }) => m.control.id)).toEqual([controls.removed]);
    expect(mappings.revised.map((m: { changed: string[] }) => m.changed)).toEqual([["coverage", "relationship"]]);
    expect(names(json.impact.controls)).toEqual([controls.added, controls.hidden, controls.recovered, controls.removed].sort());
    expect(json.impact.controlsHidden).toBe(false);
    expect(names(json.impact.systems.linked)).toEqual([systems.next]);
    expect(names(json.impact.systems.currentOnly)).toEqual([systems.mine, systems.theirs].sort());
    expect(json.impact.systemsHidden).toBe(false);
    expect(names(json.impact.boundaries.linked)).toEqual([linkedBoundary]);
    expect(names(json.impact.boundaries.currentOnly)).toEqual([currentBoundary]);
    expect(json.impact.reviewGroups).toEqual([expect.objectContaining({ id: groupId, current: true, linked: false })]);
    expect(await snapshot(changeId)).toBe(before);
  });

  it("limits the preview to what the reader may see, saying that something is left out without counting it", async () => {
    const { json } = await preview("owner", changeId);
    expect(json.state).toBe("ready");
    expect(names(json.impact.systems.currentOnly)).toEqual([systems.mine]);
    expect(names(json.impact.systems.linked)).toEqual([systems.next]);
    expect(json.impact.systemsHidden).toBe(true);
    expect(json.impact.controlsHidden).toBe(true);
    expect(JSON.stringify(json)).not.toContain(controls.hidden);
    expect(JSON.stringify(json)).not.toContain(systems.theirs);
    // Every signed-in role reads every Boundary.
    expect(names(json.impact.boundaries.currentOnly)).toEqual([currentBoundary]);
  });

  it("is a 404 for a User who can't read the change and says when nothing is linked", async () => {
    expect((await preview("stranger", changeId)).status).toBe(404);
    expect((await preview(null, changeId)).status).toBe(401);
    expect((await preview("cm", await createChange())).json).toEqual({ state: "none" });
  });
});

describe("Closure on publication (#631)", () => {
  const closedRows = async (id: string) => (await kinds(id)).filter((kind) => kind === "CLOSED").length;

  it("closes every open change linked to the published version once, leaving others open", async () => {
    const draft = await createDraft(current);
    const unrelated = await createDraft(current);
    const first = await createChange();
    const second = await createChange();
    const elsewhere = await createChange();
    await link("cm", first, draft);
    await link("cm", second, draft);
    await link("cm", elsewhere, unrelated);

    const results = await Promise.all([publish(draft), publish(draft)]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await publish(draft)).status).toBe(409);
    for (const id of [first, second]) {
      const after = await state(id);
      expect(after.status).toBe("APPLIES");
      expect(after.closedAt).not.toBeNull();
      expect(await closedRows(id)).toBe(1);
      expect(after.history.at(-1)).toMatchObject({ kind: "CLOSED", actorId: users.cm });
    }
    expect((await state(elsewhere)).closedAt).toBeNull();
    const view = (await read("cm", first)).json.change;
    expect(view).toMatchObject({ canLink: false, linkedVersion: { visible: true, id: draft, published: true } });
    const before = await snapshot(first);
    expect((await unlink("cm", first)).status).toBe(409);
    expect((await link("cm", first, unrelated)).status).toBe(409);
    expect(await snapshot(first)).toBe(before);
  });

  it("leaves the version a Draft and the change open when the publish transaction fails", async () => {
    const draft = await createDraft(current);
    const id = await createChange();
    await link("cm", id, draft);
    const before = await snapshot(id);
    failure.on = true;
    try {
      await expect(publish(draft)).rejects.toThrow("Test 631 failure");
    } finally {
      failure.on = false;
    }
    expect((await prisma.framework.findUniqueOrThrow({ where: { id: draft } })).status).toBe("DRAFT");
    expect(await snapshot(id)).toBe(before);
  });

  it("makes a link wait for a publication under way, and then refuses it", async () => {
    const draft = await createDraft(current);
    const id = await createChange();
    let linking: ReturnType<typeof link> | undefined;
    await prisma.$transaction(
      async (tx) => {
        await tx.framework.update({ where: { id: draft }, data: { status: "PUBLISHED" } });
        linking = link("cm", id, draft);
        await new Promise((resolve) => setTimeout(resolve, 500));
      },
      { timeout: 10_000 },
    );
    expect((await linking!).status).toBe(409);
    expect((await state(id)).answeringFrameworkId).toBeNull();
  });

  it("never leaves a change open and linked to a Published version when a link races a publish", async () => {
    for (let round = 0; round < 6; round += 1) {
      const draft = await createDraft(current);
      const id = await createChange();
      const [linked, published] = await Promise.all([link("cm", id, draft), publish(draft)]);
      expect(published.status).toBe(200);
      const after = await state(id);
      if (linked.status === 200) {
        expect(after.answeringFrameworkId).toBe(draft);
        expect(after.closedAt).not.toBeNull();
      } else {
        expect(linked.status).toBe(409);
        expect(after.answeringFrameworkId).toBeNull();
        expect(after.closedAt).toBeNull();
      }
    }
  });
});
