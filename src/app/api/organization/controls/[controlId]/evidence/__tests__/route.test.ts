// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { POST } from "../route";
import { DELETE } from "../[evidenceId]/route";

/**
 * Organization Evidence (#576): links on an Organization Control Implementation, mirroring a System's Evidence records (#455).
 * Own fixtures (CI's DB is not seeded). A refused request asserts that nothing changed.
 */
const suffix = `${process.pid}-${Date.now()}`;
const KEYS = ["cm", "admin", "ctlOwner", "other", "auditor"] as const;
type Key = (typeof KEYS)[number];
const ROLE: Record<Key, UserRole> = { cm: "COMPLIANCE_MANAGER", admin: "ADMIN", ctlOwner: "SYSTEM_OWNER", other: "SYSTEM_OWNER", auditor: "INTERNAL_AUDITOR" };
const users = {} as Record<Key, string>;
let controlId: string; // validity 12 months, owned by ctlOwner
let noPeriodId: string;
let perSystemId: string;

beforeAll(async () => {
  for (const key of KEYS) users[key] = (await prisma.user.create({ data: { email: `test-oev-${key}-${suffix}@example.com`, name: `Test Oev ${key}`, role: ROLE[key] } })).id;
  const mk = async (code: string, over: object) => (await prisma.control.create({ data: { code: `${code}-${suffix}`, title: code, description: "d", category: "Governance", ...over } as never })).id;
  controlId = await mk("OEV", { applicability: "ORGANIZATIONAL", ownerId: users.ctlOwner, evidenceValidityMonths: 12 });
  noPeriodId = await mk("OEVN", { applicability: "ORGANIZATIONAL" });
  perSystemId = await mk("OEVP", { applicability: "PER_SYSTEM", question: "Does it?" });
});

afterAll(async () => {
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: { in: [controlId, noPeriodId] } } }); // cascades the Evidence
  await prisma.control.deleteMany({ where: { id: { in: [controlId, noPeriodId, perSystemId] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

const add = (userId: string | null, body: unknown, cid = controlId) =>
  POST(requestAs(`/api/organization/controls/${cid}/evidence`, userId, "POST", body), { params: Promise.resolve({ controlId: cid }) } as never);
const remove = (userId: string | null, evidenceId: string, cid = controlId) =>
  DELETE(requestAs(`/api/organization/controls/${cid}/evidence/${evidenceId}`, userId, "DELETE"), { params: Promise.resolve({ controlId: cid, evidenceId }) } as never);
const items = () => prisma.organizationEvidenceItem.findMany({ where: { implementation: { controlId: { in: [controlId, noPeriodId] } } }, orderBy: { id: "asc" } });
const reset = () => prisma.organizationControlImplementation.deleteMany({ where: { controlId: { in: [controlId, noPeriodId] } } });

describe("Organization Evidence", { timeout: 30_000 }, () => {
  it("adds a link, creating the Not Started implementation, with the Control's validity period as expiry", async () => {
    await reset();
    const response = await add(users.ctlOwner, { kind: "LINK", url: "https://wiki.example.com/policy", title: "Policy", collectedAt: "2026-01-10T00:00:00.000Z" });
    expect(response.status).toBe(201);
    const { evidence } = await response.json();
    expect(evidence[0]).toMatchObject({ kind: "LINK", url: "https://wiki.example.com/policy", title: "Policy", expiresAt: null, effectiveExpiresAt: "2027-01-10T00:00:00.000Z", stale: false });
    expect(await prisma.organizationControlImplementation.findUnique({ where: { controlId } })).toMatchObject({ status: "NOT_STARTED" });
    expect((await items())[0].createdById).toBe(users.ctlOwner);
  });

  it("lets an explicit expiry override the validity period, and a Control with no period never expires", async () => {
    await reset();
    const old = await (await add(users.cm, { kind: "LINK", url: "https://a.example/old", collectedAt: "2020-01-01T00:00:00.000Z" })).json();
    expect(old.evidence[0]).toMatchObject({ stale: true, effectiveExpiresAt: "2021-01-01T00:00:00.000Z" });
    const overridden = await (await add(users.admin, { kind: "LINK", url: "https://a.example/ovr", collectedAt: "2020-01-01T00:00:00.000Z", expiresAt: "2099-01-01T00:00:00.000Z" })).json();
    expect(overridden.evidence.find((e: { url: string }) => e.url === "https://a.example/ovr")).toMatchObject({ stale: false, effectiveExpiresAt: "2099-01-01T00:00:00.000Z" });
    const never = await (await add(users.cm, { kind: "LINK", url: "https://a.example/never", collectedAt: "2020-01-01T00:00:00.000Z" }, noPeriodId)).json();
    expect(never.evidence[0]).toMatchObject({ stale: false, effectiveExpiresAt: null });
  });

  it("refuses bad input with 400 and changes nothing", async () => {
    await reset();
    for (const body of [
      { kind: "LINK", url: "javascript:alert(1)" },
      { kind: "LINK", url: "not a url" },
      { kind: "DOCUMENT", documentRequirementId: "x" },
      { kind: "LINK", url: "https://a.example", collectedAt: "2099-01-01T00:00:00.000Z" },
      { kind: "LINK", url: "https://a.example", collectedAt: "2026-01-10T00:00:00.000Z", expiresAt: "2026-01-09T00:00:00.000Z" },
    ]) {
      expect((await add(users.cm, body)).status).toBe(400);
    }
    expect(await items()).toEqual([]);
    expect(await prisma.organizationControlImplementation.count({ where: { controlId } })).toBe(0);
  });

  it("refuses everyone but the Control Owner, a Compliance Manager and an Admin, and changes nothing", async () => {
    await reset();
    const body = { kind: "LINK", url: "https://a.example/x" };
    expect((await add(null, body)).status).toBe(401);
    expect((await add(users.other, body)).status).toBe(403);
    expect((await add(users.auditor, body)).status).toBe(403);
    expect(await items()).toEqual([]);
    expect(await prisma.organizationControlImplementation.count({ where: { controlId } })).toBe(0);
  });

  it("answers 404 for a Per-System Control", async () => {
    expect((await add(users.cm, { kind: "LINK", url: "https://a.example/x" }, perSystemId)).status).toBe(404);
  });

  it("removes a record; refusals change nothing", async () => {
    await reset();
    await add(users.cm, { kind: "LINK", url: "https://a.example/1" });
    const { evidence } = await (await add(users.cm, { kind: "LINK", url: "https://a.example/2" })).json();
    const [one, two] = evidence as { id: string }[];
    expect((await remove(null, one.id)).status).toBe(401);
    expect((await remove(users.other, one.id)).status).toBe(403);
    expect((await remove(users.cm, "nope")).status).toBe(404);
    expect((await remove(users.cm, one.id, noPeriodId)).status).toBe(404);
    expect(await items()).toHaveLength(2);
    const response = await remove(users.ctlOwner, one.id);
    expect(response.status).toBe(200);
    expect((await response.json()).evidence.map((e: { id: string }) => e.id)).toEqual([two.id]);
    expect((await items()).map((r) => r.id)).toEqual([two.id]);
  });
});
