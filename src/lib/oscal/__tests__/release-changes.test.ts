// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { createHash } from "node:crypto";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { createOscalRelease } from "@/lib/oscal/releases";
import { loadReleaseChanges } from "@/lib/oscal/release-changes";
import { recordAssessmentStatusChange } from "@/lib/status-history";

/**
 * The Changes data of #467 end to end, against real Postgres. Fixtures only (`Test #467 ...`): release 1, then one Control Assessment
 * moved to Fulfilled (with its status-history row), one Control added to the System's scope and one evidence file replaced, then
 * release 2. The comparison must show exactly those three.
 */
const suffix = `${process.pid}-${Date.now()}`;
const N = (label: string) => `Test #467 changes ${label} ${suffix}`;
const sha = (bytes: Uint8Array) => createHash("sha256").update(bytes).digest("hex");

describe("loadReleaseChanges (#467)", { timeout: 90_000 }, () => {
  let adminId = "";
  let ownerId = "";
  let facetId = "";
  let systemId = "";
  let requirementId = "";
  const controlIds: string[] = [];
  const pause = () => new Promise((resolve) => setTimeout(resolve, 20));

  beforeAll(async () => {
    adminId = (await prisma.user.create({ data: { email: `test-467-admin-${suffix}@example.com`, name: N("admin"), role: "ADMIN" } })).id;
    ownerId = (await prisma.user.create({ data: { email: `test-467-owner-${suffix}@example.com`, name: N("owner"), role: "SYSTEM_OWNER" } })).id;
    facetId = (await prisma.deploymentFacet.create({ data: { name: N("Facet") } })).id;
    const first = await prisma.control.create({ data: { code: `T467A-${suffix}`, title: N("first"), description: "D", category: "Test", applicability: "PER_SYSTEM", deploymentFacets: { connect: [{ id: facetId }] } } });
    controlIds.push(first.id);
    await mapControlsToBase([first.id]);
    systemId = (await prisma.system.create({ data: { name: N("System"), ownerId, status: "DRAFT", deploymentFacets: { connect: [{ id: facetId }] } } })).id;
    const requirement = await prisma.documentRequirement.create({ data: { name: N("Document"), stage: "FIRST_DOCUMENTATION" } });
    requirementId = requirement.id;
    const document = await prisma.systemDocument.create({ data: { systemId, documentRequirementId: requirement.id, provided: true } });
    const one = new Uint8Array([1, 2, 3]);
    await prisma.systemDocumentFile.create({ data: { systemDocumentId: document.id, fileName: "policy.pdf", contentType: "application/pdf", size: one.length, data: one, sha256: sha(one) } });
    const assessment = await prisma.controlAssessment.create({ data: { systemId, controlId: first.id, status: "IN_PROGRESS", notes: "Working on it." } });
    await prisma.evidenceItem.create({ data: { controlAssessmentId: assessment.id, kind: "DOCUMENT", systemDocumentId: document.id, title: "The policy" } });
  }, 60_000);

  afterAll(async () => {
    await prisma.oscalRelease.deleteMany({ where: { systemId } });
    await cleanupFixtureRequirements();
    await prisma.statusChange.deleteMany({ where: { systemId } });
    await prisma.system.deleteMany({ where: { id: systemId } });
    await prisma.documentRequirement.deleteMany({ where: { id: requirementId } });
    await prisma.control.deleteMany({ where: { id: { in: controlIds } } });
    await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
    await prisma.user.deleteMany({ where: { id: { in: [adminId, ownerId] } } });
  }, 60_000);

  it("shows exactly one status change, one added Control and one replaced evidence file, and nothing against itself", async () => {
    const made = await createOscalRelease({ systemId, actorId: adminId, trigger: "MANUAL" });
    expect(made.kind).toBe("ok");
    await pause();

    const assessment = await prisma.controlAssessment.findFirstOrThrow({ where: { systemId } });
    await prisma.controlAssessment.update({ where: { id: assessment.id }, data: { status: "FULFILLED", assessedById: ownerId } });
    await prisma.$transaction((tx) => recordAssessmentStatusChange(tx, { assessmentId: assessment.id, systemId, controlId: assessment.controlId, from: "IN_PROGRESS", to: "FULFILLED", actorId: ownerId }));
    const second = await prisma.control.create({ data: { code: `T467B-${suffix}`, title: N("second"), description: "D", category: "Test", applicability: "PER_SYSTEM", deploymentFacets: { connect: [{ id: facetId }] } } });
    controlIds.push(second.id);
    await mapControlsToBase([second.id]);
    const two = new Uint8Array([9, 9, 9, 9]);
    await prisma.systemDocumentFile.updateMany({ where: { systemDocument: { systemId } }, data: { data: two, size: two.length, sha256: sha(two) } });
    await pause();
    expect((await createOscalRelease({ systemId, actorId: adminId, trigger: "MANUAL" })).kind).toBe("ok");

    const result = await loadReleaseChanges(systemId, 2, null);
    expect(result?.pair?.from.number).toBe(1);
    const sections = result!.comparison!.sections;
    expect(result!.comparison!.total).toBe(3);
    expect(sections.scope).toMatchObject([{ kind: "added" }]);
    expect(sections.scope[0].label).toContain(`T467B-${suffix}`);
    expect(sections.implementation).toHaveLength(1);
    expect(sections.implementation[0].history).toMatchObject([{ from: "IN_PROGRESS", to: "FULFILLED", by: N("owner") }]);
    expect(sections.evidence).toMatchObject([{ kind: "changed", details: [{ text: "File hash" }] }]);

    // The same pair from either side, and a release against itself.
    expect((await loadReleaseChanges(systemId, 1, 2))!.comparison).toEqual(result!.comparison);
    expect((await loadReleaseChanges(systemId, 2, 2))!.comparison!.total).toBe(0);
    // Release 1 has nothing before it; unknown numbers are null.
    expect((await loadReleaseChanges(systemId, 1, null))!.pair).toBeNull();
    expect(await loadReleaseChanges(systemId, 3, null)).toBeNull();
    expect(await loadReleaseChanges(systemId, 2, 7)).toBeNull();
  });
});
