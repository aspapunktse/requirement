import type { UserRole } from "@prisma/client";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { prisma } from "@/lib/prisma";
import { requestAs } from "@/test/provider-fixtures";
import { cleanupFixtureRequirements, createFixtureFramework, mapControlsToFramework } from "@/test/framework-fixtures";
import { loadFrameworkCatalog } from "@/lib/oscal/framework-catalog";
import { controlId } from "@/lib/oscal/ids";
import { validateMappingCollection } from "@/lib/oscal/validate";
import { loadCoverageView } from "@/app/frameworks/[id]/coverage/coverage-data";
import { GET } from "../[id]/oscal-mapping-collection/route";
import { POST as signOff } from "../[id]/mapping-sign-off/route";
import { POST as createMapping } from "../[id]/requirements/[requirementId]/mappings/route";
import { PATCH as patchMapping, DELETE as deleteMapping } from "../[id]/requirements/[requirementId]/mappings/[mappingId]/route";

/**
 * The OSCAL Mapping Collection (#472): the relationship override, the Framework Owner's sign-off and the export of reviewed
 * mappings only. Fixtures are non-base Frameworks and Organizational Controls mapped only to them, removed in afterAll.
 */

const SUFFIX = `${process.pid}-${Date.now()}`;
const ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "SYSTEM_OWNER", "RISK_OWNER", "REVIEWER", "BUSINESS_RISK_OWNER", "VIEWER"];
const ctx = (p: Record<string, string>) => ({ params: Promise.resolve(p) }) as never;
const download = (id: string, userId: string | null) => GET(requestAs(`/api/frameworks/${id}/oscal-mapping-collection`, userId, "GET"), ctx({ id }));
const sign = (id: string, userId: string | null) => signOff(requestAs(`/api/frameworks/${id}/mapping-sign-off`, userId, "POST"), ctx({ id }));
const patch = (fw: string, req: string, mapping: string, userId: string | null, body: unknown) =>
  patchMapping(requestAs("/api/x", userId, "PATCH", body), ctx({ id: fw, requirementId: req, mappingId: mapping }));

describe("OSCAL Mapping Collection (#472)", () => {
  const users: Record<string, string> = {};
  const controlIds: string[] = [];
  let fw: { id: string; name: string; version: string };
  let draft: { id: string };
  let empty: { id: string };
  let unowned: { id: string };
  let reqA: string;
  let reqB: string;
  let mapA: string;
  let mapB: string;
  let cA: string;
  let cB: string;
  let cC: string;

  const fwRow = (id: string) => prisma.framework.findUniqueOrThrow({ where: { id } });
  const mapRow = (id: string) => prisma.controlMapping.findUniqueOrThrow({ where: { id } });
  const eventCount = () => prisma.changeEvent.count({ where: { action: "CONTROL_MAPPING_CHANGED", actorId: { in: Object.values(users) } } });
  const events = () => prisma.changeEvent.findMany({ where: { action: "CONTROL_MAPPING_CHANGED", actorId: { in: Object.values(users) } }, orderBy: { createdAt: "asc" } });
  const status = async (id = fw.id) => (await loadCoverageView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, id))!.mappingSignOff;

  async function exported(id = fw.id) {
    const response = await download(id, users.VIEWER);
    return { response, body: response.status === 200 ? await response.json() : null };
  }
  /** The source Catalog as the Control Library would have it: every Control, by its OSCAL id. */
  async function validateExport(body: unknown) {
    const controls = await prisma.control.findMany({ select: { code: true } });
    const source = { catalog: { controls: controls.map((c) => ({ id: controlId(c.code) })) } };
    const target = (await loadFrameworkCatalog(fw.id, new Date()))!.catalog;
    return validateMappingCollection(body, { source, target });
  }
  const relationships = (body: { "mapping-collection": { mappings: { maps: { relationship: string; sources: { "id-ref": string }[] }[] }[] } }) =>
    Object.fromEntries(body["mapping-collection"].mappings[0].maps.map((m) => [m.sources[0]["id-ref"], m.relationship]));

  beforeAll(async () => {
    for (const role of ROLES) users[role] = (await prisma.user.create({ data: { email: `test-472-${role}-${SUFFIX}@example.com`, name: `Test 472 ${role}`, role } })).id;
    users.cm = users.COMPLIANCE_MANAGER;
    users.owner = (await prisma.user.create({ data: { email: `test-472-owner-${SUFFIX}@example.com`, name: "Test 472 Owner", role: "VIEWER" } })).id;
    const control = async (tag: string) => {
      const c = await prisma.control.create({ data: { code: `TEST-472-${tag}-${SUFFIX}`, title: `Test 472 ${tag}`, description: "d", category: "Test", applicability: "ORGANIZATIONAL", mandatory: false } });
      controlIds.push(c.id);
      return c.id;
    };
    [cA, cB, cC] = [await control("A"), await control("B"), await control("C")];
    fw = await createFixtureFramework("472 Mapping");
    draft = await createFixtureFramework("472 Draft");
    empty = await createFixtureFramework("472 Empty");
    unowned = await createFixtureFramework("472 Unowned");
    await prisma.framework.update({ where: { id: fw.id }, data: { ownerId: users.owner } });
    await prisma.framework.update({ where: { id: draft.id }, data: { ownerId: users.owner, status: "DRAFT" } });
    await prisma.framework.update({ where: { id: empty.id }, data: { ownerId: users.owner } });
    reqA = await mapControlsToFramework(fw.id, [cA]);
    reqB = await mapControlsToFramework(fw.id, [cB]);
    await mapControlsToFramework(draft.id, [cA]);
    await mapControlsToFramework(unowned.id, [cA]);
    mapA = (await prisma.controlMapping.findFirstOrThrow({ where: { requirementId: reqA } })).id;
    mapB = (await prisma.controlMapping.findFirstOrThrow({ where: { requirementId: reqB } })).id;
    await prisma.controlMapping.update({ where: { id: mapB }, data: { coverage: "PARTIAL", rationale: "Half of it" } });
  });

  afterAll(async () => {
    await prisma.changeEvent.deleteMany({ where: { systemId: null, actorId: { in: Object.values(users) } } });
    await cleanupFixtureRequirements();
    await prisma.control.deleteMany({ where: { id: { in: controlIds } } });
    await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
  });

  describe("before any sign-off", () => {
    it("shows every mapping as unreviewed, and exports nothing (409)", async () => {
      expect(await status()).toMatchObject({ status: "none", reviewed: 0, total: 2, canSignOff: false, at: null });
      expect((await download(fw.id, users.VIEWER)).status).toBe(409);
    });

    it("refuses an anonymous download, and answers 404 for a Draft and an unknown Framework", async () => {
      expect((await download(fw.id, null)).status).toBe(401);
      expect((await download(draft.id, users.ADMIN)).status).toBe(404);
      expect((await download("no-such-framework", users.ADMIN)).status).toBe(404);
    });
  });

  describe("signing off", () => {
    it.each(["ADMIN", "COMPLIANCE_MANAGER", "SYSTEM_OWNER", "VIEWER"])("refuses a %s who is not the Framework Owner with 403 and changes nothing", async (role) => {
      const before = await eventCount();
      expect((await sign(fw.id, users[role])).status).toBe(403);
      expect(await fwRow(fw.id)).toMatchObject({ mappingsSignedOffAt: null, mappingsSignedOffById: null, mappingsSignedOffDigest: null });
      expect((await mapRow(mapA)).reviewedDigest).toBeNull();
      expect(await eventCount()).toBe(before);
    });

    it("refuses without a user (401), for an unowned Framework (403, even to an Admin), and for an unknown one (404)", async () => {
      expect((await sign(fw.id, null)).status).toBe(401);
      expect((await sign(unowned.id, users.ADMIN)).status).toBe(403);
      expect((await prisma.controlMapping.findFirstOrThrow({ where: { requirement: { frameworkId: unowned.id } } })).reviewedDigest).toBeNull();
      expect((await sign("no-such-framework", users.owner)).status).toBe(404);
    });

    it("refuses the owner of a Draft Framework (409) and of one with no mappings (409), and writes nothing", async () => {
      const before = await eventCount();
      expect((await sign(draft.id, users.owner)).status).toBe(409);
      expect((await sign(empty.id, users.owner)).status).toBe(409);
      expect((await fwRow(draft.id)).mappingsSignedOffAt).toBeNull();
      expect((await fwRow(empty.id)).mappingsSignedOffAt).toBeNull();
      expect(await eventCount()).toBe(before);
    });

    it("lets the owner sign off: every mapping is reviewed, the Framework records who and when, one Change Event is written", async () => {
      const before = await eventCount();
      const response = await sign(fw.id, users.owner);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ signedOff: 2 });
      const row = await fwRow(fw.id);
      expect(row.mappingsSignedOffById).toBe(users.owner);
      expect(row.mappingsSignedOffAt).not.toBeNull();
      expect(row.mappingsSignedOffDigest).toMatch(/^[0-9a-f]{64}$/);
      expect((await mapRow(mapA)).reviewedDigest).toMatch(/^[0-9a-f]{64}$/);
      expect(await eventCount()).toBe(before + 1);
      const event = (await events()).at(-1)!;
      expect(event).toMatchObject({ systemId: null, actorId: users.owner });
      expect(event.detail).toContain("Mapping Collection signed off");
      expect(event.detail).toContain("2 Control Mappings");
      expect(await status()).toMatchObject({ status: "current", reviewed: 2, total: 2, by: "Test 472 Owner" });
    });

    it("tells the owner they can sign off, and nobody else", async () => {
      expect((await loadCoverageView({ id: users.owner, role: "VIEWER" }, fw.id))!.mappingSignOff.canSignOff).toBe(true);
      expect((await loadCoverageView({ id: users.cm, role: "COMPLIANCE_MANAGER" }, fw.id))!.mappingSignOff.canSignOff).toBe(false);
    });
  });

  describe("the export", () => {
    it.each(ROLES)("lets a signed-in %s download it, valid, with the defaults of the Coverage", async (role) => {
      const response = await download(fw.id, users[role]);
      expect(response.status).toBe(200);
      expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="oscal-mapping-collection-Test-472-Mapping-Framework-[A-Za-z0-9._-]+-1-\d{4}-\d\d-\d\d\.json"$/);
      const body = await response.json();
      expect(await validateExport(body)).toEqual([]);
      expect(relationships(body)).toEqual({ [controlId(`TEST-472-A-${SUFFIX}`)]: "superset-of", [controlId(`TEST-472-B-${SUFFIX}`)]: "intersects-with" });
      expect(body["mapping-collection"].provenance.status).toBe("complete");
      expect(JSON.stringify(body)).not.toContain(fw.id);
    });

    it("exports a mapping added after the sign-off as nothing: only the reviewed one, and says the collection changed", async () => {
      const created = await createMapping(requestAs("/api/x", users.cm, "POST", { controlId: cC, coverage: "FULL" }), ctx({ id: fw.id, requirementId: reqA }));
      expect(created.status).toBe(201);
      const { body } = await exported();
      expect(await validateExport(body)).toEqual([]);
      expect(Object.keys(relationships(body))).toHaveLength(2);
      expect(JSON.stringify(body)).not.toContain(controlId(`TEST-472-C-${SUFFIX}`));
      expect(body["mapping-collection"].provenance.status).toBe("not-complete");
      expect(await status()).toMatchObject({ status: "changed", reviewed: 2, total: 3 });
    });

    it("signs the new mapping off again, and then exports it", async () => {
      expect((await sign(fw.id, users.owner)).status).toBe(200);
      const { body } = await exported();
      expect(await validateExport(body)).toEqual([]);
      expect(Object.keys(relationships(body))).toHaveLength(3);
      expect(await status()).toMatchObject({ status: "current", reviewed: 3, total: 3 });
    });
  });

  describe("overriding the relationship", () => {
    it("is refused for someone who may not curate the Framework, and for a value that is not a relationship, and changes nothing", async () => {
      const before = await eventCount();
      expect((await patch(fw.id, reqA, mapA, users.VIEWER, { relationshipOverride: "EQUAL_TO" })).status).toBe(403);
      expect((await patch(fw.id, reqA, mapA, users.SYSTEM_OWNER, { relationshipOverride: "EQUAL_TO" })).status).toBe(403);
      expect((await patch(fw.id, reqA, mapA, null, { relationshipOverride: "EQUAL_TO" })).status).toBe(401);
      expect((await patch(fw.id, reqA, mapA, users.cm, { relationshipOverride: "no-relationship" })).status).toBe(400);
      expect((await patch(fw.id, reqA, mapA, users.cm, { relationshipOverride: "NO_RELATIONSHIP" })).status).toBe(400);
      expect((await mapRow(mapA)).relationshipOverride).toBeNull();
      expect(await eventCount()).toBe(before);
      expect(await status()).toMatchObject({ status: "current", reviewed: 3 });
    });

    it("lets the Framework Owner override, logs it, and the mapping is unreviewed and left out until the next sign-off", async () => {
      const before = await eventCount();
      const response = await patch(fw.id, reqA, mapA, users.owner, { relationshipOverride: "EQUAL_TO" });
      expect(response.status).toBe(200);
      expect((await response.json()).mapping.relationshipOverride).toBe("EQUAL_TO");
      expect(await eventCount()).toBe(before + 1);
      expect((await events()).at(-1)!.detail).toContain("relationship changed");
      expect((await events()).at(-1)!.detail).toContain("superset-of → equal-to");
      expect(await status()).toMatchObject({ status: "changed", reviewed: 2, total: 3 });
      const { body } = await exported();
      expect(await validateExport(body)).toEqual([]);
      expect(relationships(body)[controlId(`TEST-472-A-${SUFFIX}`)]).toBeUndefined();
    });

    it("exports the override once signed off again, marked as an override", async () => {
      expect((await sign(fw.id, users.owner)).status).toBe(200);
      const { body } = await exported();
      expect(await validateExport(body)).toEqual([]);
      expect(relationships(body)[controlId(`TEST-472-A-${SUFFIX}`)]).toBe("equal-to");
      const entry = body["mapping-collection"].mappings[0].maps.find((m: { relationship: string }) => m.relationship === "equal-to");
      expect(entry.props).toContainEqual(expect.objectContaining({ name: "relationship-source", value: "override" }));
    });

    it("writes no event when the effective relationship does not move, and clearing goes back to the default", async () => {
      const before = await eventCount();
      expect((await patch(fw.id, reqA, mapA, users.cm, { relationshipOverride: "SUPERSET_OF" })).status).toBe(200);
      expect(await eventCount()).toBe(before + 1); // equal-to -> superset-of is a change
      expect((await patch(fw.id, reqA, mapA, users.cm, { relationshipOverride: null })).status).toBe(200);
      expect(await eventCount()).toBe(before + 1); // superset-of -> the default superset-of is not
      expect((await mapRow(mapA)).relationshipOverride).toBeNull();
    });

    it("a Coverage change moves the default and unreviews the mapping, with one event for the Coverage", async () => {
      expect((await sign(fw.id, users.owner)).status).toBe(200);
      const before = await eventCount();
      expect((await patch(fw.id, reqB, mapB, users.cm, { coverage: "FULL" })).status).toBe(200);
      expect(await eventCount()).toBe(before + 1);
      expect(await status()).toMatchObject({ status: "changed", reviewed: 2, total: 3 });
      expect(Object.keys(relationships((await exported()).body))).toHaveLength(2);
    });

    it("a rationale-only edit also makes the mapping unreviewed", async () => {
      expect((await sign(fw.id, users.owner)).status).toBe(200);
      expect(await status()).toMatchObject({ status: "current" });
      expect((await patch(fw.id, reqB, mapB, users.cm, { rationale: "Now with a different reason" })).status).toBe(200);
      expect(await status()).toMatchObject({ status: "changed", reviewed: 2, total: 3 });
    });
  });

  describe("removing a mapping", () => {
    it("shows the collection as changed since sign-off, and keeps exporting the rest", async () => {
      expect((await sign(fw.id, users.owner)).status).toBe(200);
      expect(await status()).toMatchObject({ status: "current", total: 3 });
      const removed = await prisma.controlMapping.findFirstOrThrow({ where: { requirementId: reqA, controlId: cC } });
      expect((await deleteMapping(requestAs("/api/x", users.cm, "DELETE"), ctx({ id: fw.id, requirementId: reqA, mappingId: removed.id }))).status).toBe(204);
      expect(await status()).toMatchObject({ status: "changed", reviewed: 2, total: 2 });
      const { body } = await exported();
      expect(await validateExport(body)).toEqual([]);
      expect(Object.keys(relationships(body))).toHaveLength(2);
      expect(body["mapping-collection"].provenance.status).toBe("not-complete");
    });
  });
  describe("a large Framework", () => {
    it("signs off about 50 mappings in one go, all reviewed and exported", async () => {
      const big = await createFixtureFramework("472 Large");
      await prisma.framework.update({ where: { id: big.id }, data: { ownerId: users.owner } });
      const ids: string[] = [];
      for (let i = 0; i < 50; i++) {
        const c = await prisma.control.create({ data: { code: `TEST-472-L${i}-${SUFFIX}`, title: `Test 472 L${i}`, description: "d", category: "Test", applicability: "ORGANIZATIONAL", mandatory: false } });
        controlIds.push(c.id);
        ids.push(c.id);
      }
      await mapControlsToFramework(big.id, ids);
      const response = await sign(big.id, users.owner);
      expect(response.status).toBe(200);
      expect(await response.json()).toEqual({ signedOff: 50 });
      expect(await prisma.controlMapping.count({ where: { requirement: { frameworkId: big.id }, reviewedDigest: { not: null } } })).toBe(50);
      expect(await status(big.id)).toMatchObject({ status: "current", reviewed: 50, total: 50 });
    });
  });
});
