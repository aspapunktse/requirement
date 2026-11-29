// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import { createHash } from "node:crypto";
import { strFromU8, unzipSync } from "fflate";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements } from "@/test/framework-fixtures";
import { requestAs, setupProviderFixtures } from "@/test/provider-fixtures";
import { ORGANIZATION_COMPONENT_DEFINITION_FILE, oscalUuid, providerComponentDefinitionFile } from "@/lib/oscal/ids";
import { validateOscalPackage } from "@/lib/oscal/validate";
import { systemFolder, type BoundaryReleaseManifest } from "@/lib/oscal/boundary-package";
import * as changeEvents from "@/lib/change-events";
import * as listRoute from "../[id]/oscal-releases/route";
import * as downloadRoute from "../[id]/oscal-releases/[number]/route";

// Wraps the real logChangeEvent so one test can make the Boundary release's own Change Event fail, after every System release is cut.
vi.mock("@/lib/change-events", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/change-events")>();
  return { ...actual, logChangeEvent: vi.fn(actual.logChangeEvent) };
});

/**
 * Boundary releases (#470), against real Postgres. Fixtures only (`Test #470 ...`): a Boundary with two counted Systems that depend on
 * one Provider (so the Provider's Component Definition is shared), a not-yet-operating member, a Onboarded non-member, a retired
 * Boundary and one with no counted System.
 */
type Doc = Record<string, any>; // eslint-disable-line @typescript-eslint/no-explicit-any
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");
const idCtx = (id: string) => ({ params: Promise.resolve({ id }) });
const post = (userId: string | null, boundaryId: string) => listRoute.POST(requestAs(`/api/compliance-boundaries/${boundaryId}/oscal-releases`, userId, "POST"), idCtx(boundaryId));
const list = (userId: string | null, boundaryId: string) => listRoute.GET(requestAs(`/api/compliance-boundaries/${boundaryId}/oscal-releases`, userId, "GET"), idCtx(boundaryId));
const download = (userId: string | null, boundaryId: string, number: string | number) =>
  downloadRoute.GET(requestAs(`/api/compliance-boundaries/${boundaryId}/oscal-releases/${number}`, userId, "GET"), { params: Promise.resolve({ id: boundaryId, number: String(number) }) });

describe("Boundary releases (#470)", { timeout: 120_000 }, () => {
  const fx = setupProviderFixtures("#470 boundary");
  const boundaryIds: string[] = [];
  const s = { provider: "", a: "", b: "", pending: "", outside: "" };
  const b = { main: "", retired: "", empty: "" };
  let organizationId = "";

  const counts = async () => ({
    boundaryReleases: await prisma.boundaryRelease.count({ where: { boundaryId: { in: boundaryIds } } }),
    systemReleases: await prisma.oscalRelease.count({ where: { systemId: { in: Object.values(s) } } }),
    events: await prisma.changeEvent.count({ where: { OR: [{ systemId: { in: Object.values(s) } }, { detail: { contains: fx.suffix } }] } }),
  });

  beforeAll(async () => {
    s.provider = await fx.makeSystem({ isProvider: true, name: `Test #470 Provider ${fx.suffix}` });
    s.a = await fx.makeSystem({ name: `Test #470 System A ${fx.suffix}` });
    s.b = await fx.makeSystem({ name: `Test #470 System B ${fx.suffix}` });
    s.pending = await fx.makeSystem({ status: "DRAFT", name: `Test #470 System Pending ${fx.suffix}` });
    s.outside = await fx.makeSystem({ name: `Test #470 System Outside ${fx.suffix}` });
    for (const system of [s.a, s.b]) await fx.depend(system, s.provider);
    await fx.offer(s.provider, fx.controls.perSystem.id, "FULL");
    await fx.assess(s.provider, fx.controls.perSystem.id, "FULFILLED");
    organizationId = (await prisma.organizationControlImplementation.create({ data: { controlId: fx.controls.both.id, status: "FULFILLED", description: "Enforced centrally." } })).id;
    await fx.assess(s.a, fx.controls.perSystem.id, "FULFILLED");

    const make = async (name: string, data: object) => {
      const id = (await prisma.complianceBoundary.create({ data: { name: `Test #470 ${name} ${fx.suffix}`, boundaryOwnerId: fx.users.owner, ...data } })).id;
      boundaryIds.push(id);
      return id;
    };
    const frameworks = { frameworks: { create: [{ frameworkId: fx.frameworkId }] } };
    b.main = await make("Boundary", { ...frameworks, systems: { create: [s.a, s.b, s.pending].map((systemId) => ({ systemId })) } });
    b.retired = await make("Retired", { ...frameworks, retiredAt: new Date(), systems: { create: [{ systemId: s.a }] } });
    b.empty = await make("Empty", { ...frameworks, systems: { create: [{ systemId: s.pending }] } });
  }, 60_000);

  afterAll(async () => {
    await prisma.boundaryRelease.deleteMany({ where: { boundaryId: { in: boundaryIds } } });
    await prisma.oscalRelease.deleteMany({ where: { systemId: { in: Object.values(s) } } });
    await prisma.changeEvent.deleteMany({ where: { detail: { contains: fx.suffix } } });
    await prisma.complianceBoundary.deleteMany({ where: { id: { in: boundaryIds } } });
    await prisma.organizationControlImplementation.deleteMany({ where: { id: organizationId } });
    await cleanupFixtureRequirements();
  }, 60_000);

  it("refuses everyone but the Boundary Owner, a Compliance Manager and an Admin, and changes nothing", async () => {
    const before = await counts();
    expect((await post(null, b.main)).status).toBe(401);
    for (const key of ["otherOwner", "viewer", "reviewer", "riskOwner", "businessRiskOwner"] as const) {
      const response = await post(fx.users[key], b.main);
      expect(response.status, key).toBe(403);
    }
    expect(await counts()).toEqual(before);
  });

  it("is 404 for an unknown Boundary and refuses a retired one and one with no counted System, writing nothing", async () => {
    const before = await counts();
    expect((await post(fx.users.admin, "does-not-exist")).status).toBe(404);
    expect((await post(fx.users.owner, b.retired)).status).toBe(409);
    expect((await post(fx.users.owner, b.empty)).status).toBe(409);
    expect(await counts()).toEqual(before);
  });

  it("makes a release for the Boundary Owner: one new release per counted System, none for the others, one Change Event", async () => {
    const response = await post(fx.users.owner, b.main);
    expect(response.status).toBe(201);
    const { release } = await response.json();
    expect(release).toMatchObject({ boundaryId: b.main, number: 1, systemCount: 2, createdBy: { id: fx.users.owner } });

    const systemReleases = await prisma.oscalRelease.findMany({ where: { systemId: { in: Object.values(s) } } });
    expect(systemReleases.map((r) => r.systemId).sort()).toEqual([s.a, s.b].sort());
    expect(systemReleases.every((r) => r.trigger === "BOUNDARY_RELEASE" && r.number === 1)).toBe(true);
    const events = await prisma.changeEvent.findMany({ where: { action: "BOUNDARY_RELEASE_MADE", detail: { contains: fx.suffix } } });
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ systemId: null, actorId: fx.users.owner });
  });

  it("downloads exactly the stored bytes, and they match the manifest", async () => {
    const response = await download(fx.users.owner, b.main, 1);
    expect(response.status).toBe(200);
    expect(response.headers.get("content-type")).toBe("application/zip");
    expect(response.headers.get("content-disposition")).toMatch(/^attachment; filename="boundary-release-1-.*\.zip"$/);
    const bytes = new Uint8Array(await response.arrayBuffer());
    const stored = await prisma.boundaryRelease.findFirstOrThrow({ where: { boundaryId: b.main, number: 1 } });
    expect(Buffer.from(bytes).equals(Buffer.from(stored.data))).toBe(true);
    expect(sha(bytes)).toBe(stored.sha256);

    const files = unzipSync(bytes);
    const manifest = JSON.parse(strFromU8(files["manifest.json"])) as BoundaryReleaseManifest;
    expect(manifest).toEqual(stored.manifest);
    expect(manifest.release).toBe(1);
    // Every file but the manifest is hashed in it, and nothing else is in the zip.
    expect(manifest.files.map((f) => f.name).sort()).toEqual(Object.keys(files).filter((n) => n !== "manifest.json").sort());
    for (const file of manifest.files) expect(sha(files[file.name]), file.name).toBe(file.sha256);
    // A System's own release zip hash is recorded, and it is the stored one.
    for (const entry of manifest.systems) {
      const release = await prisma.oscalRelease.findFirstOrThrow({ where: { systemId: { in: [s.a, s.b] }, number: entry.release, system: { name: entry.name } } });
      expect(release.sha256).toBe(entry.releaseSha256);
    }
  });

  it("holds every counted System's documents and not the others', the shared Component Definitions once, and the Statement as CSV and print form", async () => {
    const files = unzipSync(new Uint8Array((await prisma.boundaryRelease.findFirstOrThrow({ where: { boundaryId: b.main, number: 1 } })).data));
    const names = Object.keys(files);
    for (const id of [s.a, s.b]) for (const doc of ["catalog.json", "profile.json", "ssp.json", "manifest.json"]) expect(names).toContain(`${systemFolder({ systemId: id, name: (await prisma.system.findUniqueOrThrow({ where: { id } })).name })}/${doc}`);
    const folders = new Set(names.filter((n) => n.startsWith("systems/")).map((n) => n.split("/")[1]));
    expect(folders.size).toBe(2);
    // No folder for the pending member, the outsider or the Provider (Systems named by uuid prefix).
    for (const id of [s.pending, s.outside, s.provider]) expect(names.some((n) => n.startsWith(`systems/`) && n.includes(oscalUuid("System", id).slice(0, 8)))).toBe(false);

    const shared = names.filter((n) => n.startsWith("component-definition"));
    expect(shared.sort()).toEqual([ORGANIZATION_COMPONENT_DEFINITION_FILE, providerComponentDefinitionFile(oscalUuid("System", s.provider))].sort());
    expect(names.filter((n) => n.startsWith("systems/") && n.includes("component-definition"))).toEqual([]);
    for (const name of shared) expect(JSON.parse(strFromU8(files[name]))["component-definition"].metadata.version).toBe("1");

    const csv = strFromU8(files["statement-of-applicability.csv"]);
    expect(csv).toContain(`Test #470 System A ${fx.suffix}`);
    expect(csv).toContain("Counted Systems");
    const html = strFromU8(files["statement-of-applicability.html"]);
    expect(html).toContain("<!DOCTYPE html>");
    expect(html).toContain(`Test #470 Boundary ${fx.suffix}`);
  });

  it("keeps every SSP's references to the shared Component Definitions resolvable (zero validation errors per System)", async () => {
    const files = unzipSync(new Uint8Array((await prisma.boundaryRelease.findFirstOrThrow({ where: { boundaryId: b.main, number: 1 } })).data));
    const doc = (name: string): Doc => JSON.parse(strFromU8(files[name]));
    const providerFile = providerComponentDefinitionFile(oscalUuid("System", s.provider));
    for (const id of [s.a, s.b]) {
      const folder = systemFolder({ systemId: id, name: (await prisma.system.findUniqueOrThrow({ where: { id } })).name });
      const ssp = doc(`${folder}/ssp.json`);
      const components = ssp["system-security-plan"]["system-implementation"].components.map((c: Doc) => c.uuid);
      expect(components).toContain(oscalUuid("Organization", "organization"));
      expect(components).toContain(oscalUuid("System", s.provider));
      const errors = validateOscalPackage({
        catalog: doc(`${folder}/catalog.json`),
        profile: doc(`${folder}/profile.json`),
        ssp,
        organizationComponentDefinition: doc(ORGANIZATION_COMPONENT_DEFINITION_FILE),
        providerComponentDefinitions: [{ file: providerFile, document: doc(providerFile) }],
      });
      expect(errors).toEqual([]);
    }
    // The shared definitions' `source` is the Catalog at the package root.
    expect(doc("catalog.json").catalog).toBeDefined();
    expect(doc(ORGANIZATION_COMPONENT_DEFINITION_FILE)["component-definition"].components[0]["control-implementations"][0].source).toBe("catalog.json");
  });

  it("lists the releases with canCreate for the allowed roles only", async () => {
    const asViewer = await (await list(fx.users.viewer, b.main)).json();
    expect(asViewer.canCreate).toBe(false);
    expect(asViewer.canDownload).toBe(false);
    expect(asViewer.releases).toHaveLength(1);
    expect(asViewer.releases[0]).not.toHaveProperty("data");
    for (const key of ["owner", "complianceManager", "admin"] as const) {
      const body = await (await list(fx.users[key], b.main)).json();
      expect(body.canCreate, key).toBe(true);
      expect(body.canDownload, key).toBe(true);
    }
    const retired = await (await list(fx.users.owner, b.retired)).json();
    expect(retired.canCreate).toBe(false);
    expect(retired.canDownload).toBe(true);
    expect((await list(fx.users.viewer, "does-not-exist")).status).toBe(404);
    expect((await list(null, b.main)).status).toBe(401);
  });

  it("refuses a download to everyone but the Boundary Owner, a Compliance Manager and an Admin: 403, no bytes", async () => {
    for (const key of ["otherOwner", "viewer", "reviewer", "riskOwner", "businessRiskOwner"] as const) {
      const response = await download(fx.users[key], b.main, 1);
      expect(response.status, key).toBe(403);
      expect(response.headers.get("content-type"), key).not.toBe("application/zip");
      expect((await response.arrayBuffer()).byteLength, key).toBeLessThan(500);
    }
    for (const key of ["owner", "complianceManager", "admin"] as const) {
      const response = await download(fx.users[key], b.main, 1);
      expect(response.status, key).toBe(200);
      expect((await response.arrayBuffer()).byteLength, key).toBeGreaterThan(1000);
    }
  });

  it("404s a missing number, a malformed one and an unknown Boundary on download", async () => {
    expect((await download(fx.users.owner, b.main, 2)).status).toBe(404);
    for (const raw of ["0", "-1", "1.5", "abc", "01"]) expect((await download(fx.users.owner, b.main, raw)).status, raw).toBe(404);
    expect((await download(fx.users.owner, "does-not-exist", 1)).status).toBe(404);
    expect((await download(null, b.main, 1)).status).toBe(401);
  });

  it("lets a Compliance Manager and an Admin make one; the next number follows, earlier releases stay byte for byte", async () => {
    const first = await prisma.boundaryRelease.findFirstOrThrow({ where: { boundaryId: b.main, number: 1 } });
    expect((await post(fx.users.complianceManager, b.main)).status).toBe(201);
    const response = await post(fx.users.admin, b.main);
    expect(response.status).toBe(201);
    expect((await response.json()).release.number).toBe(3);
    const again = await prisma.boundaryRelease.findFirstOrThrow({ where: { boundaryId: b.main, number: 1 } });
    expect(again.sha256).toBe(first.sha256);
    expect(Buffer.from(again.data).equals(Buffer.from(first.data))).toBe(true);
    // Each counted System now has its own releases 1 to 3, so System numbering continues.
    expect((await prisma.oscalRelease.findMany({ where: { systemId: s.a }, orderBy: { number: "asc" } })).map((r) => r.number)).toEqual([1, 2, 3]);
  });

  it("succeeds or fails as one: when the Boundary release fails after the System releases, no System release is kept", async () => {
    const before = await counts();
    const spy = vi.mocked(changeEvents.logChangeEvent);
    const actual = (await vi.importActual<typeof import("@/lib/change-events")>("@/lib/change-events")).logChangeEvent;
    spy.mockImplementation(((systemId, action, detail, actorId, client) => (action === "BOUNDARY_RELEASE_MADE" ? Promise.reject(new Error("boom")) : actual(systemId, action, detail, actorId, client))) as typeof actual);
    try {
      await expect(post(fx.users.owner, b.main)).rejects.toThrow("boom");
    } finally {
      spy.mockImplementation(actual);
    }
    expect(await counts()).toEqual(before);
  });
});
