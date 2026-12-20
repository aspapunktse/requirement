import { NextRequest } from "next/server";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { ACTING_USER_COOKIE } from "@/lib/acting-user";
import { createCheckUpScenario, ALL_ROLES } from "@/test/check-up-fixtures";
import { getWorkpaperTasks } from "@/lib/workpaper-tasks";
import { GET as getForAudit, PUT as putForAudit } from "../../internal-audits/[id]/workpaper/route";
import { GET as getOne } from "../[id]/route";
import { POST as submit } from "../[id]/submit/route";
import { POST as signOff } from "../[id]/sign-off/route";
import { POST as sendBack } from "../[id]/return/route";

/**
 * Workpapers (#639, slice 2 of #555): private to Internal Auditors, prepared by one and signed off or returned by another, with every
 * revision and decision kept. Real Postgres, `Test 639 …` fixtures only (CI's database is migrated, not seeded). Each test works on an
 * Internal Audit of its own (a bare launched audit made here), so tests never meet each other's Workpaper; `afterAll` removes only what
 * this suite's fixture users made.
 */

type Scenario = Awaited<ReturnType<typeof createCheckUpScenario>>;

function requestAs(userId: string | null, url: string, init?: { method?: string; body?: unknown }) {
  const headers = new Headers();
  if (userId) headers.set("cookie", `${ACTING_USER_COOKIE}=${userId}`);
  return new NextRequest(`http://localhost${url}`, { method: init?.method, headers, body: init?.body === undefined ? undefined : JSON.stringify(init.body) });
}
const ctxFor = <T extends Record<string, string>>(params: T) => ({ params: Promise.resolve(params) }) as never;

const content = (over: Record<string, unknown> = {}) => ({
  scope: "Access control for the portal",
  population: "214 changes",
  sampleSize: 25,
  sampleRationale: "All emergency changes plus a random sample of the rest.",
  conclusion: "",
  notes: "",
  evidenceReferences: [{ url: "https://evidence.example.org/change-log", note: "v3" }],
  ...over,
});

describe("Workpapers (#639)", () => {
  let s: Scenario;
  let ia: string; // the preparer
  let second: string; // a second Internal Auditor
  let third: string; // a third
  let auditCounter = 0;

  async function call(handler: (...args: never[]) => Promise<Response>, userId: string | null, url: string, params: Record<string, string>, method: string, body?: unknown) {
    const response = await (handler as (r: NextRequest, c: never) => Promise<Response>)(requestAs(userId, url, { method, body }), ctxFor(params));
    return { status: response.status, json: await response.json().catch(() => ({})) };
  }
  const put = (auditId: string, userId: string | null, body: unknown = content()) => call(putForAudit, userId, `/api/internal-audits/${auditId}/workpaper`, { id: auditId }, "PUT", body);
  const read = (auditId: string, userId: string | null) => call(getForAudit, userId, `/api/internal-audits/${auditId}/workpaper`, { id: auditId }, "GET");
  const readOne = (id: string, userId: string | null) => call(getOne, userId, `/api/workpapers/${id}`, { id }, "GET");
  const act = (handler: (...args: never[]) => Promise<Response>, name: string, userId: string | null, id: string, body?: unknown) =>
    call(handler, userId, `/api/workpapers/${id}/${name}`, { id }, "POST", body);
  const submitAs = (id: string, userId: string | null = ia) => act(submit, "submit", userId, id);
  const signOffAs = (id: string, userId: string | null = second, revision = 1) => act(signOff, "sign-off", userId, id, { revision });
  const returnAs = (id: string, userId: string | null = second, body: unknown = { revision: 1, reason: "Explain the sample" }) => act(sendBack, "return", userId, id, body);

  async function newAudit(status: "DRAFT" | "LAUNCHED" | "CLOSED" = "LAUNCHED") {
    auditCounter++;
    return (
      await prisma.internalAudit.create({
        data: {
          title: `Test 639 audit ${auditCounter} ${s.suffix}`,
          dueDate: new Date("2062-01-01"),
          status,
          createdById: ia,
          ...(status !== "DRAFT" && { launchedAt: new Date(), launchedById: ia }),
          ...(status === "CLOSED" && { closedAt: new Date(), closedById: ia }),
        },
      })
    ).id;
  }
  async function prepared(over: Record<string, unknown> = {}) {
    const auditId = await newAudit();
    const saved = await put(auditId, ia, content(over));
    expect(saved.status).toBe(200);
    return { auditId, id: saved.json.workpaper.id as string };
  }
  async function submitted() {
    const made = await prepared();
    expect((await submitAs(made.id)).status).toBe(200);
    return made;
  }
  const row = (id: string) => prisma.workpaper.findUniqueOrThrow({ where: { id }, select: { status: true, scope: true, sampleRationale: true, updatedAt: true } });
  const revisionCount = (id: string) => prisma.workpaperRevision.count({ where: { workpaperId: id } });

  beforeAll(async () => {
    s = await createCheckUpScenario("639", { systemControls: 1, organizationControls: 0 });
    ia = s.roleUser.INTERNAL_AUDITOR;
    second = s.secondAuditor;
    third = (await prisma.user.create({ data: { email: `test-639-third-${s.suffix}@example.com`, name: "Test 639 third auditor", role: "INTERNAL_AUDITOR" } })).id;
  });

  afterAll(async () => {
    // Only what this suite's fixture users made; revisions first (their keys are Restrict), then the Workpapers, then the scenario.
    const users = [...Object.values(s.roleUser), s.secondAuditor, third];
    await prisma.workpaperRevision.deleteMany({ where: { workpaper: { preparedById: { in: users } } } });
    await prisma.workpaper.deleteMany({ where: { preparedById: { in: users } } });
    await prisma.changeEvent.deleteMany({ where: { action: "WORKPAPER_CHANGED", actorId: { in: users } } });
    await s.cleanup();
  });

  describe("private to Internal Auditors", () => {
    it("every other role, Admin included, is refused everywhere and nothing is exposed or changed", async () => {
      const { auditId, id } = await submitted();
      const before = await row(id);
      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) {
        const user = s.roleUser[role];
        for (const result of [await read(auditId, user), await readOne(id, user), await put(auditId, user, content({ scope: "Changed" })), await submitAs(id, user), await signOffAs(id, user), await returnAs(id, user)]) {
          expect(result.status, role).toBe(403);
          expect(JSON.stringify(result.json)).not.toContain("emergency");
        }
      }
      for (const result of [await read(auditId, null), await readOne(id, null), await put(auditId, null), await signOffAs(id, null)]) expect(result.status).toBe(401);
      expect(await row(id)).toEqual(before);
      expect(await revisionCount(id)).toBe(1);
    });

    it("another role can't start a Workpaper either", async () => {
      const auditId = await newAudit();
      expect((await put(auditId, s.roleUser.ADMIN)).status).toBe(403);
      expect((await put(auditId, s.roleUser.COMPLIANCE_MANAGER)).status).toBe(403);
      expect(await prisma.workpaper.count({ where: { internalAuditId: auditId } })).toBe(0);
    });

    it("any Internal Auditor reads it, with its history", async () => {
      const { auditId, id } = await submitted();
      const byAudit = await read(auditId, third);
      expect(byAudit.status).toBe(200);
      expect(byAudit.json.workpaper).toMatchObject({ id, status: "SUBMITTED", preparedById: ia, scope: "Access control for the portal" });
      expect(byAudit.json.workpaper.revisions).toHaveLength(1);
      expect((await readOne(id, third)).status).toBe(200);
      expect((await read(await newAudit(), ia)).json.workpaper).toBeNull();
      expect((await read("no-such-audit", ia)).status).toBe(404);
      expect((await readOne("no-such-workpaper", ia)).status).toBe(404);
    });
  });

  describe("preparing and submitting", () => {
    it("the first save makes the actor the preparer; only they change it; it keeps no history until submitted", async () => {
      const auditId = await newAudit();
      const created = await put(auditId, ia);
      expect(created.status).toBe(200);
      expect(created.json.workpaper).toMatchObject({ status: "DRAFT", preparedById: ia, evidenceReferences: [{ url: "https://evidence.example.org/change-log", note: "v3" }] });
      const id = created.json.workpaper.id as string;

      expect((await put(auditId, ia, content({ scope: "Edited by the preparer" }))).status).toBe(200);
      expect((await row(id)).scope).toBe("Edited by the preparer");
      expect(await revisionCount(id)).toBe(0);

      const refused = await put(auditId, second, content({ scope: "Edited by someone else" }));
      expect(refused.status).toBe(403);
      expect((await row(id)).scope).toBe("Edited by the preparer");
      expect(await prisma.workpaper.count({ where: { internalAuditId: auditId } })).toBe(1);
      expect((await submitAs(id, second)).status).toBe(403);
      expect((await row(id)).status).toBe("DRAFT");
    });

    it("validates the body at the boundary and changes nothing", async () => {
      const auditId = await newAudit();
      for (const bad of [
        content({ evidenceReferences: [{ url: "javascript:alert(1)", note: null }] }),
        content({ evidenceReferences: [{ url: "not a url" }] }),
        content({ evidenceReferences: Array.from({ length: 11 }, (_, i) => ({ url: `https://e.example.org/${i}` })) }),
        content({ sampleSize: -1 }),
        content({ sampleSize: 1.5 }),
        content({ scope: 5 }),
        { scope: "x" },
      ]) {
        expect((await put(auditId, ia, bad)).status).toBe(400);
      }
      expect(await prisma.workpaper.count({ where: { internalAuditId: auditId } })).toBe(0);
    });

    it("a submission needs a scope, a sample rationale and an evidence reference; a refusal changes nothing", async () => {
      for (const over of [{ scope: "" }, { sampleRationale: "  " }, { evidenceReferences: [] }]) {
        const { id } = await prepared(over);
        const refused = await submitAs(id);
        expect(refused.status).toBe(409);
        expect((await row(id)).status).toBe("DRAFT");
        expect(await revisionCount(id)).toBe(0);
      }
    });

    it("submitting stores a revision; a submitted Workpaper can't be edited or submitted again", async () => {
      const { auditId, id } = await prepared();
      const ok = await submitAs(id);
      expect(ok.status).toBe(200);
      expect(ok.json.workpaper.status).toBe("SUBMITTED");
      expect(ok.json.workpaper.revisions).toMatchObject([{ number: 1, decision: null, submittedByName: "Test 639 internal_auditor" }]);

      const before = await row(id);
      expect((await put(auditId, ia, content({ scope: "Sneaky edit" }))).status).toBe(409);
      expect((await submitAs(id)).status).toBe(409);
      expect(await row(id)).toEqual(before);
      expect(await revisionCount(id)).toBe(1);
    });
  });

  describe("sign-off", () => {
    it("the preparer can't sign off or return their own Workpaper", async () => {
      const { id } = await submitted();
      expect((await signOffAs(id, ia)).status).toBe(403);
      expect((await returnAs(id, ia)).status).toBe(403);
      expect((await row(id)).status).toBe("SUBMITTED");
      expect(await prisma.workpaperRevision.count({ where: { workpaperId: id, decision: { not: null } } })).toBe(0);
    });

    it("a second Internal Auditor signs it off; then it is immutable", async () => {
      const { auditId, id } = await submitted();
      const done = await signOffAs(id);
      expect(done.status).toBe(200);
      expect(done.json.workpaper.status).toBe("SIGNED_OFF");
      expect(done.json.workpaper.revisions[0]).toMatchObject({ decision: "SIGNED_OFF", decidedByName: "Test 639 second-auditor", decisionReason: null });

      const before = await row(id);
      expect((await put(auditId, ia, content({ scope: "After sign-off" }))).status).toBe(409);
      expect((await submitAs(id)).status).toBe(409);
      expect((await signOffAs(id, third)).status).toBe(409);
      expect((await returnAs(id, third)).status).toBe(409);
      expect(await row(id)).toEqual(before);
      const revisions = await prisma.workpaperRevision.findMany({ where: { workpaperId: id } });
      expect(revisions).toHaveLength(1);
      expect(revisions[0]).toMatchObject({ decision: "SIGNED_OFF", decidedById: second });
    });

    it("a draft can't be decided", async () => {
      const { id } = await prepared();
      expect((await signOffAs(id)).status).toBe(409);
      expect((await returnAs(id)).status).toBe(409);
      expect((await row(id)).status).toBe("DRAFT");
    });

    it("a return needs a reason; with one it goes back, the preparer fixes it and sends a second revision", async () => {
      const { auditId, id } = await submitted();
      for (const body of [{ revision: 1 }, { revision: 1, reason: "" }, { revision: 1, reason: "   " }, { reason: "No revision" }]) {
        expect((await returnAs(id, second, body)).status).toBe(400);
      }
      expect((await row(id)).status).toBe("SUBMITTED");

      const returned = await returnAs(id, second, { revision: 1, reason: "  The sample is too small  " });
      expect(returned.status).toBe(200);
      expect(returned.json.workpaper.status).toBe("RETURNED");
      expect(returned.json.workpaper.revisions[0]).toMatchObject({ decision: "RETURNED", decisionReason: "The sample is too small" });

      expect((await put(auditId, second, content({ scope: "Not mine" }))).status).toBe(403);
      expect((await put(auditId, ia, content({ sampleSize: 60 }))).status).toBe(200);
      expect((await signOffAs(id)).status).toBe(409); // returned, not submitted again yet
      const again = await submitAs(id);
      expect(again.status).toBe(200);
      expect(again.json.workpaper.revisions.map((r: { number: number; decision: string | null; sampleSize: number }) => [r.number, r.decision, r.sampleSize])).toEqual([
        [1, "RETURNED", 25],
        [2, null, 60],
      ]);
      expect((await signOffAs(id, third, 2)).status).toBe(200);
      const final = (await readOne(id, ia)).json.workpaper;
      expect(final.status).toBe("SIGNED_OFF");
      expect(final.revisions.map((r: { decision: string }) => r.decision)).toEqual(["RETURNED", "SIGNED_OFF"]);
    });

    it("a decision binds to the revision the reviewer read: a stale one is refused and nothing changes", async () => {
    const { auditId, id } = await submitted();
    expect((await returnAs(id, second)).status).toBe(200);
    expect((await put(auditId, ia, content({ sampleSize: 60 }))).status).toBe(200);
    expect((await submitAs(id)).status).toBe(200);
    const before = await row(id);
    const revisions = await prisma.workpaperRevision.findMany({ where: { workpaperId: id }, orderBy: { number: "asc" } });

    // A reviewer still looking at revision 1 can neither sign off nor return revision 2; a body without the number is a 400.
    expect((await signOffAs(id, third, 1)).status).toBe(409);
    expect((await returnAs(id, third, { revision: 1, reason: "Stale" })).status).toBe(409);
    expect((await act(signOff, "sign-off", third, id, {})).status).toBe(400);
    expect((await signOffAs(id, third, 3)).status).toBe(409);
    expect(await row(id)).toEqual(before);
    expect(await prisma.workpaperRevision.findMany({ where: { workpaperId: id }, orderBy: { number: "asc" } })).toEqual(revisions);

    // The right number works.
    expect((await signOffAs(id, third, 2)).json.workpaper.status).toBe("SIGNED_OFF");
    expect((await readOne(id, ia)).json.workpaper.revisions.map((r: { decision: string }) => r.decision)).toEqual(["RETURNED", "SIGNED_OFF"]);
  });

  it("concurrent decisions yield exactly one", async () => {
      const { id } = await submitted();
      const results = await Promise.all([signOffAs(id, second), returnAs(id, third, { revision: 1, reason: "No" }), signOffAs(id, third), returnAs(id, second, { revision: 1, reason: "Also no" })]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(results.filter((r) => r.status === 409)).toHaveLength(3);
      const revisions = await prisma.workpaperRevision.findMany({ where: { workpaperId: id } });
      expect(revisions).toHaveLength(1);
      expect(revisions[0].decision).not.toBeNull();
      expect((await row(id)).status).toBe(revisions[0].decision);
    });

    it("concurrent submissions add one revision", async () => {
      const { id } = await prepared();
      const results = await Promise.all([submitAs(id), submitAs(id), submitAs(id)]);
      expect(results.filter((r) => r.status === 200)).toHaveLength(1);
      expect(await revisionCount(id)).toBe(1);
    });

    it("the database refuses a decider who is the submitter", async () => {
      const { id } = await submitted();
      const revision = await prisma.workpaperRevision.findFirstOrThrow({ where: { workpaperId: id } });
      await expect(
        prisma.workpaperRevision.update({ where: { id: revision.id }, data: { decision: "SIGNED_OFF", decidedById: ia, decidedAt: new Date() } }),
      ).rejects.toThrow();
      await expect(
        prisma.workpaperRevision.update({ where: { id: revision.id }, data: { decision: "RETURNED", decidedById: second, decidedAt: new Date() } }),
      ).rejects.toThrow();
      expect((await prisma.workpaperRevision.findUniqueOrThrow({ where: { id: revision.id } })).decision).toBeNull();
    });
  });

  describe("the Internal Audit's status", () => {
    it("no Workpaper on a draft or a closed audit", async () => {
      for (const status of ["DRAFT", "CLOSED"] as const) {
        const auditId = await newAudit(status);
        expect((await put(auditId, ia)).status).toBe(409);
        expect(await prisma.workpaper.count({ where: { internalAuditId: auditId } })).toBe(0);
      }
    });

    it("after close: readable, no edit or submission, but a submitted Workpaper can still be signed off or returned", async () => {
      const toSign = await submitted();
      const toReturn = await submitted();
      const draft = await prepared();
      const returned = await submitted();
      expect((await returnAs(returned.id)).status).toBe(200);
      for (const { auditId } of [toSign, toReturn, draft, returned]) await prisma.internalAudit.update({ where: { id: auditId }, data: { status: "CLOSED", closedAt: new Date(), closedById: ia } });

      // Still readable.
      expect((await read(toSign.auditId, third)).json.workpaper.status).toBe("SUBMITTED");
      expect((await readOne(draft.id, ia)).status).toBe(200);

      // A draft and a returned Workpaper can no longer be edited or submitted.
      for (const { auditId, id } of [draft, returned]) {
        const before = await row(id);
        expect((await put(auditId, ia, content({ scope: "Too late" }))).status).toBe(409);
        expect((await submitAs(id)).status).toBe(409);
        expect(await row(id)).toEqual(before);
      }
      expect(await revisionCount(draft.id)).toBe(0);
      expect(await revisionCount(returned.id)).toBe(1);

      // The ones already submitted can still be decided.
      expect((await signOffAs(toSign.id)).json.workpaper.status).toBe("SIGNED_OFF");
      expect((await returnAs(toReturn.id)).json.workpaper.status).toBe("RETURNED");
      // And a decision made after the close is still final.
      expect((await signOffAs(toSign.id, third)).status).toBe(409);
      expect((await put(toSign.auditId, ia, content({ scope: "x" }))).status).toBe(409);
      expect((await read(toSign.auditId, ia)).json.workpaper.revisions).toHaveLength(1);
    });
  });

  describe("My tasks and the Change Events", () => {
    it("shows Internal Auditors other than the preparer the Workpaper awaiting sign-off, and the preparer the returned one with its reason", async () => {
      const { id, auditId } = await submitted();
      const mine = (rows: Awaited<ReturnType<typeof getWorkpaperTasks>>) => rows.filter((r) => r.id === `${id}:workpaper`);
      const asRow = (userId: string, role: "INTERNAL_AUDITOR") => getWorkpaperTasks({ id: userId, role });

      expect(mine(await asRow(ia, "INTERNAL_AUDITOR"))).toHaveLength(0);
      const waiting = mine(await asRow(second, "INTERNAL_AUDITOR"));
      expect(waiting).toHaveLength(1);
      expect(waiting[0]).toMatchObject({ kind: "Workpaper", status: "Awaiting sign-off", href: `/internal-audits/${auditId}#workpaper` });
      expect(mine(await asRow(third, "INTERNAL_AUDITOR"))).toHaveLength(1);

      for (const role of ALL_ROLES.filter((r) => r !== "INTERNAL_AUDITOR")) expect(await getWorkpaperTasks({ id: s.roleUser[role], role })).toEqual([]);

      expect((await returnAs(id, second, { revision: 1, reason: "Show the sample list" })).status).toBe(200);
      expect(mine(await asRow(second, "INTERNAL_AUDITOR"))).toHaveLength(0);
      const back = mine(await asRow(ia, "INTERNAL_AUDITOR"));
      expect(back).toHaveLength(1);
      expect(back[0]).toMatchObject({ status: "Returned", subtitle: "Returned: Show the sample list" });

      expect((await submitAs(id)).status).toBe(200);
      expect((await signOffAs(id, third, 2)).status).toBe(200);
      for (const userId of [ia, second, third]) expect(mine(await asRow(userId, "INTERNAL_AUDITOR"))).toHaveLength(0);
    });

    it("records a Change Event for creating, submitting and deciding, never holding the Workpaper's content or the reason", async () => {
      const { id } = await prepared({ scope: "Secret scope words" });
      await submitAs(id);
      await returnAs(id, second, { revision: 1, reason: "Secret reason words" });
      const events = await prisma.changeEvent.findMany({ where: { action: "WORKPAPER_CHANGED", actorId: { in: [ia, second] }, detail: { contains: s.suffix } }, orderBy: { createdAt: "asc" } });
      expect(events.length).toBeGreaterThanOrEqual(3);
      for (const event of events) {
        expect(event.systemId).toBeNull();
        expect(event.detail).not.toContain("Secret");
      }
      expect(events.some((e) => e.detail.includes("sent for sign-off"))).toBe(true);
      expect(events.some((e) => e.detail.includes("returned"))).toBe(true);
    });
  });
});
