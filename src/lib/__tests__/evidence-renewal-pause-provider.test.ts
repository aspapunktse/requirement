// @vitest-environment node
import { describe, expect, it, vi } from "vitest";
import * as visibility from "@/lib/system-visibility";
import { prisma } from "@/lib/prisma";
import { requestAs, setupProviderFixtures } from "@/test/provider-fixtures";
import { reconcileEvidenceRenewalForSystem } from "@/lib/evidence-renewal-eligibility";
import { freshnessOf, loadInheritedFreshness } from "@/lib/inherited-freshness";
import { removeProviderDependency } from "@/lib/provider-dependencies";
import { parseDate } from "@/lib/vendor-review-rules";
import { GET } from "@/app/api/systems/[id]/inherited-freshness/route";

/**
 * Evidence renewal and Provider coverage (#579): a System fully inherited from a Provider's Full Offering pauses its own renewal
 * request (renewal is requested at the Provider) and resumes it with the original due date when the coverage stops; Shared coverage
 * never pauses it. The dependent's freshness summary applies the Provider's permissions, so Evidence of a Provider the viewer can't
 * open never shows. Own fixtures (`setupProviderFixtures`; CI's DB is migrated, not seeded).
 */
vi.mock("@/lib/system-visibility", async (importOriginal) => {
  const original = await importOriginal<typeof import("@/lib/system-visibility")>();
  return { ...original, visibleSystemsWhere: vi.fn(original.visibleSystemsWhere) };
});

const fx = setupProviderFixtures("579p");
const d = (text: string) => parseDate(text)!;
const DUE = "2027-03-31";
const at = (text: string) => new Date(`${text}T02:00:00Z`);

const requestOf = (id: string) => prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id } });

/** A Provider with a Full (or Shared) Offering of the PER_SYSTEM Control, Fulfilled by a person, and a dependent System with one open renewal request. */
async function world(type: "FULL" | "SHARED", providerOver: { status?: "ONBOARDED" | "DRAFT"; ownerId?: string } = {}) {
  const providerId = await fx.makeSystem({ isProvider: true, ...providerOver });
  const dependentId = await fx.makeSystem({ ownerId: fx.users.owner });
  const controlId = fx.controls.perSystem.id;
  await fx.offer(providerId, controlId, type, type === "SHARED" ? "Customers configure it" : null);
  await fx.assess(providerId, controlId, "FULFILLED", fx.users.otherOwner);
  const assessment = await prisma.controlAssessment.create({ data: { systemId: dependentId, controlId } });
  const setup = await prisma.evidenceRenewalSetup.create({
    data: { enabled: true, reviewerId: fx.users.complianceManager, mode: "EXPIRY", firstDueDate: d(DUE), allowAttestationOnly: true, controlAssessmentId: assessment.id },
  });
  const request = await prisma.evidenceRenewalRequest.create({ data: { setupId: setup.id, dueDate: d(DUE), state: "OPEN" } });
  return { providerId, dependentId, controlId, setupId: setup.id, requestId: request.id };
}

describe("Provider coverage and the renewal request (#579)", { timeout: 60_000 }, () => {
  it("pauses when the Provider's Full Offering gives credit and resumes with the original due date when the dependency is removed", async () => {
    const w = await world("FULL");
    await fx.depend(w.dependentId, w.providerId);
    await reconcileEvidenceRenewalForSystem(w.dependentId);
    const paused = await requestOf(w.requestId);
    expect(paused.state).toBe("PAUSED");
    expect(paused.pauseReason).toMatch(/^Fully inherited from Provider Test 579p System .*: renewal is requested there$/);
    expect(paused.dueDate).toEqual(d(DUE));
    // The removal route's lib hook reconciles after it commits.
    expect((await removeProviderDependency({ id: w.dependentId }, w.providerId, fx.users.owner)).ok).toBe(true);
    expect(await requestOf(w.requestId)).toMatchObject({ state: "OPEN", pausedAt: null, pauseReason: null });
    expect((await requestOf(w.requestId)).dueDate).toEqual(d(DUE));
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: w.setupId } })).toBe(1);
  });

  it("pauses through the declare hook too, and stays open when the Provider does not give credit (not Onboarded, or not Fulfilled)", async () => {
    const w = await world("FULL");
    const { declareProviderDependency } = await import("@/lib/provider-dependencies");
    expect((await declareProviderDependency({ id: w.dependentId }, w.providerId, { id: fx.users.owner, role: "SYSTEM_OWNER" })).ok).toBe(true);
    expect((await requestOf(w.requestId)).state).toBe("PAUSED");
    await prisma.controlAssessment.update({ where: { systemId_controlId: { systemId: w.providerId, controlId: w.controlId } }, data: { status: "IN_PROGRESS" } });
    await reconcileEvidenceRenewalForSystem(w.dependentId);
    expect((await requestOf(w.requestId)).state).toBe("OPEN"); // the Provider's own status gives no credit
    await prisma.controlAssessment.update({ where: { systemId_controlId: { systemId: w.providerId, controlId: w.controlId } }, data: { status: "FULFILLED" } });
    await prisma.system.update({ where: { id: w.providerId }, data: { status: "DRAFT" } });
    await reconcileEvidenceRenewalForSystem(w.dependentId);
    expect((await requestOf(w.requestId)).state).toBe("OPEN"); // an Offering counts only while the Provider is Onboarded
  });

  it("keeps the dependent's own request visible and open under Shared coverage", async () => {
    const w = await world("SHARED");
    await fx.depend(w.dependentId, w.providerId);
    await reconcileEvidenceRenewalForSystem(w.dependentId);
    expect(await requestOf(w.requestId)).toMatchObject({ state: "OPEN", pauseReason: null });
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId: w.setupId } })).toBe(0);
    expect(await loadInheritedFreshness({ id: fx.users.owner, role: "SYSTEM_OWNER" }, w.dependentId)).toEqual([]); // no freshness summary for a half
  });

  it("keeps the dependent's own request when a person set its own status (it overrides the Provider)", async () => {
    const w = await world("FULL");
    await fx.depend(w.dependentId, w.providerId);
    await fx.assess(w.dependentId, w.controlId, "IN_PROGRESS", fx.users.owner);
    await reconcileEvidenceRenewalForSystem(w.dependentId);
    expect((await requestOf(w.requestId)).state).toBe("OPEN");
  });
});

describe("the inherited Evidence freshness summary and permissions (#579)", { timeout: 60_000 }, () => {
  async function withEvidence(providerOver: { status?: "ONBOARDED" | "DRAFT"; ownerId?: string } = {}) {
    const w = await world("FULL", providerOver);
    await fx.depend(w.dependentId, w.providerId);
    const providerAssessment = await prisma.controlAssessment.findUniqueOrThrow({ where: { systemId_controlId: { systemId: w.providerId, controlId: w.controlId } } });
    await prisma.evidenceItem.create({ data: { controlAssessmentId: providerAssessment.id, kind: "LINK", url: "https://secret.example.com/provider-only", title: "Provider secret scan", collectedAt: d("2026-12-01"), expiresAt: d("2027-02-01") } });
    return w;
  }

  it("shows the freshness of a Provider's Evidence to someone who can open the Provider, and never its title or link", async () => {
    const w = await withEvidence();
    const owner = { id: fx.users.owner, role: "SYSTEM_OWNER" as const };
    const rows = await loadInheritedFreshness(owner, w.dependentId, at("2026-12-20"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({ controlId: w.controlId, readable: true, freshness: "CURRENT", evidenceCount: 1, earliestExpiry: "2027-02-01", renewal: null });
    expect(rows[0].source.kind).toBe("PROVIDER");
    expect(JSON.stringify(rows)).not.toMatch(/secret|Provider secret scan|https?:/);
    expect((await loadInheritedFreshness(owner, w.dependentId, at("2027-01-15")))[0].freshness).toBe("EXPIRING");
    expect((await loadInheritedFreshness(owner, w.dependentId, at("2027-03-01")))[0]).toMatchObject({ freshness: "EXPIRED", earliestExpiry: "2027-02-01" });
  });

  it("includes the source's own renewal request state when it has one", async () => {
    const w = await withEvidence();
    const providerAssessment = await prisma.controlAssessment.findUniqueOrThrow({ where: { systemId_controlId: { systemId: w.providerId, controlId: w.controlId } } });
    const setup = await prisma.evidenceRenewalSetup.create({
      data: { enabled: true, reviewerId: fx.users.complianceManager, mode: "EXPIRY", firstDueDate: d("2027-02-01"), controlAssessmentId: providerAssessment.id },
    });
    await prisma.evidenceRenewalRequest.create({ data: { setupId: setup.id, dueDate: d("2027-02-01"), state: "OPEN" } });
    const [row] = await loadInheritedFreshness({ id: fx.users.owner, role: "SYSTEM_OWNER" }, w.dependentId, at("2027-02-10"));
    expect(row.renewal).toEqual({ state: "OPEN", dueDate: "2027-02-01", overdue: true });
  });

  it("shows nothing about a Provider the viewer can't open: no freshness, no dates, no count, no renewal state, no link or title", async () => {
    // An Onboarded Provider (the only kind that gives credit) is open to every role today, so the visibility rule is made to refuse
    // it here: the summary must follow the rule, whatever it says, and reveal only who the Control is inherited from.
    const w = await withEvidence();
    const providerAssessment = await prisma.controlAssessment.findUniqueOrThrow({ where: { systemId_controlId: { systemId: w.providerId, controlId: w.controlId } } });
    const setup = await prisma.evidenceRenewalSetup.create({
      data: { enabled: true, reviewerId: fx.users.complianceManager, mode: "EXPIRY", firstDueDate: d("2027-02-01"), controlAssessmentId: providerAssessment.id },
    });
    await prisma.evidenceRenewalRequest.create({ data: { setupId: setup.id, dueDate: d("2027-02-01"), state: "OPEN" } });
    vi.mocked(visibility.visibleSystemsWhere).mockResolvedValueOnce({ id: "no-such-system" });
    const rows = await loadInheritedFreshness({ id: fx.users.viewer, role: "VIEWER" }, w.dependentId, at("2027-02-10"));
    expect(rows).toHaveLength(1);
    expect(rows[0]).toEqual({
      controlId: w.controlId,
      source: { kind: "PROVIDER", name: expect.stringContaining("Test 579p System") },
      readable: false,
      freshness: null,
      evidenceCount: null,
      earliestExpiry: null,
      renewal: null,
    });
    expect(JSON.stringify(rows)).not.toMatch(/secret|2027-02|https?:/);
  });

  it("shows the Organization's freshness to every signed-in User, from the Organization Control's own Evidence", async () => {
    const control = fx.controls.both;
    const dependentId = await fx.makeSystem({ ownerId: fx.users.owner });
    await prisma.controlAssessment.create({ data: { systemId: dependentId, controlId: control.id } });
    const implementation = await prisma.organizationControlImplementation.create({ data: { controlId: control.id, status: "FULFILLED", description: "Done" } });
    try {
      await prisma.organizationEvidenceItem.create({ data: { organizationControlImplementationId: implementation.id, url: "https://org.example.com/policy", title: "Org policy", collectedAt: d("2026-12-01"), expiresAt: d("2027-06-01") } });
      for (const [id, role] of [[fx.users.viewer, "VIEWER"], [fx.users.otherOwner, "SYSTEM_OWNER"]] as const) {
        const rows = await loadInheritedFreshness({ id, role }, dependentId, at("2026-12-20"));
        expect(rows).toEqual([{ controlId: control.id, source: { kind: "ORGANIZATION", name: "the Organization" }, readable: true, freshness: "CURRENT", evidenceCount: 1, earliestExpiry: "2027-06-01", renewal: null }]);
      }
    } finally {
      await prisma.organizationControlImplementation.deleteMany({ where: { controlId: control.id } });
    }
  });

  it("serves the summary over the route: 401 signed out, 404 for a System the viewer can't see, 200 with the rows otherwise", async () => {
    const w = await withEvidence();
    const call = (userId: string | null, id: string) => GET(requestAs(`/api/systems/${id}/inherited-freshness`, userId, "GET"), { params: Promise.resolve({ id }) } as never);
    expect((await call(null, w.dependentId)).status).toBe(401);
    expect((await call(fx.users.otherOwner, w.dependentId)).status).toBe(200); // the dependent is Onboarded: visible to every role
    const draft = await fx.makeSystem({ ownerId: fx.users.owner, status: "DRAFT" });
    expect((await call(fx.users.otherOwner, draft)).status).toBe(404);
    const response = await call(fx.users.owner, w.dependentId);
    expect(response.status).toBe(200);
    const body = await response.json();
    expect(body.controls).toHaveLength(1);
    expect(JSON.stringify(body)).not.toMatch(/secret|https?:/);
  });
});

describe("freshnessOf (pure)", () => {
  const now = at("2027-01-01");
  const item = (collected: string, expires: string | null = null) => ({ collectedAt: d(collected), expiresAt: expires ? d(expires) : null });
  it("is None with no Evidence", () => expect(freshnessOf([], 12, now)).toEqual({ freshness: "NONE", earliestExpiry: null }));
  it("is Current when the Evidence has a long way to go or never expires", () => {
    expect(freshnessOf([item("2026-12-01", "2027-09-01")], null, now).freshness).toBe("CURRENT");
    expect(freshnessOf([item("2026-12-01")], null, now).freshness).toBe("CURRENT");
    expect(freshnessOf([item("2026-12-01")], 12, now)).toMatchObject({ freshness: "CURRENT" });
  });
  it("is Expiring soon within 30 days of the last item to expire, and Expired once every item has", () => {
    expect(freshnessOf([item("2026-01-01", "2027-01-20")], null, now).freshness).toBe("EXPIRING");
    expect(freshnessOf([item("2026-01-01", "2026-12-31"), item("2026-01-01", "2027-01-20")], null, now).freshness).toBe("EXPIRING");
    expect(freshnessOf([item("2025-01-01", "2026-06-01"), item("2025-01-01", "2026-12-31")], null, now)).toMatchObject({ freshness: "EXPIRED", earliestExpiry: d("2026-06-01") });
  });
  it("is as fresh as the freshest item: an older expired item beside a current one is Current", () => {
    expect(freshnessOf([item("2025-01-01", "2026-06-01"), item("2026-12-01", "2027-12-01")], null, now).freshness).toBe("CURRENT");
  });
});
