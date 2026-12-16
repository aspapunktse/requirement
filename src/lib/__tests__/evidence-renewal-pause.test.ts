// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { requestAs } from "@/test/provider-fixtures";
import { reconcileEvidenceRenewalEligibility, reconcileEvidenceRenewalForSystem, renewalIneligibleReason } from "@/lib/evidence-renewal-eligibility";
import { completeEvidenceRenewalRequest, openDueEvidenceRenewals } from "@/lib/evidence-renewal-schedule";
import { disableRenewal, loadRenewalView } from "@/lib/evidence-renewal";
import { reviewRenewal, submitRenewal } from "@/lib/evidence-renewal-review";
import { loadRenewalQueue } from "@/lib/evidence-renewal-queue";
import { getEvidenceRenewalTasks } from "@/lib/evidence-renewal-tasks";
import { getSystemAssessments } from "@/lib/control-assessments";
import { decideAtOg3 } from "@/lib/gate-decisions";
import { parseDate } from "@/lib/vendor-review-rules";
import { PATCH as PATCH_SYSTEM } from "@/app/api/systems/[id]/route";
import { PUT as SETUP } from "@/app/api/systems/[id]/assessments/[controlId]/renewal/route";
import { POST as SUBMIT } from "@/app/api/systems/[id]/assessments/[controlId]/renewal/submit/route";

/**
 * Pausing and resuming Evidence renewal (#579): each pause trigger (the System closes, the Control leaves scope, the target moves
 * to fully inherited coverage) pauses the open request with a reason, and the same request resumes with its ORIGINAL due date and
 * the state it was paused from; paused is not ended and never Overdue; a paused request can't be submitted, reviewed or completed;
 * the daily job never opens a second request for a paused setup; and nothing else (status, scoring, gates, Review Steps, audits,
 * Change Events) moves. Provider coverage and permissions are in `evidence-renewal-pause-provider.test.ts`. Own fixtures (CI's DB
 * is migrated, not seeded), removed in `afterAll`.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;
const KEYS = ["cm", "owner", "ctlOwner", "bso"] as const;
type Key = (typeof KEYS)[number];
const ROLE: Record<Key, UserRole> = { cm: "COMPLIANCE_MANAGER", owner: "SYSTEM_OWNER", ctlOwner: "SYSTEM_OWNER", bso: "VIEWER" };
const users = {} as Record<Key, string>;
let facetId: string;
let otherFacetId: string;
let systemId: string; // owned by `owner`, declares `facetId`
let controlId: string; // BOTH, scoped to `facetId`, validity 12 months: a System can inherit it from the Organization
let orgControlId: string; // ORGANIZATIONAL, owned by `ctlOwner`
const d = (text: string) => parseDate(text)!;
const at = (text: string) => new Date(`${text}T02:00:00Z`);
const DUE = "2027-03-31";

beforeAll(async () => {
  for (const key of KEYS) users[key] = (await prisma.user.create({ data: { email: `test-579-${key}-${SUFFIX}@example.com`, name: `Test 579 ${key}`, role: ROLE[key] } })).id;
  facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 579 Facet ${SUFFIX}` } })).id;
  otherFacetId = (await prisma.deploymentFacet.create({ data: { name: `Test 579 Other Facet ${SUFFIX}` } })).id;
  systemId = (await prisma.system.create({ data: { name: `Test 579 System ${SUFFIX}`, ownerId: users.owner, status: "DRAFT", deploymentFacets: { connect: [{ id: facetId }] } } })).id;
  controlId = (
    await prisma.control.create({ data: { code: `PZ-${SUFFIX}`, title: "Pause Control", description: "d", category: "Security", applicability: "BOTH", evidenceValidityMonths: 12, deploymentFacets: { connect: [{ id: facetId }] } } })
  ).id;
  await mapControlsToBase([controlId]);
  orgControlId = (
    await prisma.control.create({ data: { code: `PZO-${SUFFIX}`, title: "Pause Org Control", description: "d", category: "Governance", applicability: "ORGANIZATIONAL", ownerId: users.ctlOwner, evidenceValidityMonths: 12 } })
  ).id;
});

afterAll(async () => {
  await cleanupFixtureRequirements(); // before the Controls
  await prisma.evidenceRenewalSetup.deleteMany({ where: { OR: [{ controlAssessment: { systemId } }, { implementation: { controlId: { in: [controlId, orgControlId] } } }] } });
  await prisma.controlAssessment.deleteMany({ where: { systemId } });
  await prisma.system.deleteMany({ where: { id: systemId } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: { in: [controlId, orgControlId] } } });
  await prisma.control.deleteMany({ where: { id: { in: [controlId, orgControlId] } } });
  await prisma.deploymentFacet.deleteMany({ where: { id: { in: [facetId, otherFacetId] } } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

type Kind = "system" | "organization";
const TARGETS: { kind: Kind; label: string }[] = [
  { kind: "system", label: "a System's Control Assessment" },
  { kind: "organization", label: "an Organization Control Implementation" },
];
const ownerKey = (kind: Kind): Key => (kind === "system" ? "owner" : "ctlOwner");
const reconcile = (setupId: string, now = at("2027-03-01")) => reconcileEvidenceRenewalEligibility({ setupIds: [setupId] }, now);
const requestOf = (requestId: string) => prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: requestId } });
const historyKinds = async (setupId: string) => (await prisma.evidenceRenewalHistory.findMany({ where: { setupId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] })).map((h) => h.kind);

/** Puts the fixture System and Control back to eligible, with no Organization implementation of the BOTH Control. */
async function resetWorld() {
  await prisma.system.update({ where: { id: systemId }, data: { status: "DRAFT", evaluationClosedAt: null, deploymentFacets: { set: [{ id: facetId }] } } });
  await prisma.control.update({ where: { id: orgControlId }, data: { applicability: "ORGANIZATIONAL" } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId } });
}

/** A fresh target with an enabled setup (reviewer `cm`) and one request due DUE. */
async function makeTarget(kind: Kind, state: "OPEN" | "AWAITING_REVIEW" | "RETURNED" = "OPEN") {
  await resetWorld();
  const base = { enabled: true, reviewerId: users.cm, mode: "EXPIRY", cadenceMonths: null, firstDueDate: d(DUE), allowAttestationOnly: true } as const;
  let setupId: string;
  let targetId: string;
  if (kind === "system") {
    await prisma.controlAssessment.deleteMany({ where: { systemId, controlId } });
    const assessment = await prisma.controlAssessment.create({ data: { systemId, controlId } });
    setupId = (await prisma.evidenceRenewalSetup.create({ data: { ...base, controlAssessmentId: assessment.id } })).id;
    targetId = assessment.id;
  } else {
    await prisma.organizationControlImplementation.deleteMany({ where: { controlId: orgControlId } });
    const implementation = await prisma.organizationControlImplementation.create({ data: { controlId: orgControlId } });
    setupId = (await prisma.evidenceRenewalSetup.create({ data: { ...base, organizationControlImplementationId: implementation.id } })).id;
    targetId = implementation.id;
  }
  const request = await prisma.evidenceRenewalRequest.create({ data: { setupId, dueDate: d(DUE), state: "OPEN" } });
  const target = { setupId, targetId, requestId: request.id };
  if (state !== "OPEN") {
    const owner = users[ownerKey(kind)];
    await prisma.evidenceRenewalRevision.create({
      data: {
        requestId: request.id,
        number: 1,
        submittedById: owner,
        ...(state === "RETURNED" ? { decision: "RETURNED", decidedById: users.cm, decidedAt: new Date(), returnReason: "Redo" } : {}),
        items: { create: [{ position: 1, url: "https://example.com/p", title: "Policy", collectedAt: d("2026-12-01") }] },
      },
    });
    await prisma.evidenceRenewalRequest.update({ where: { id: request.id }, data: { state } });
  }
  return target;
}

/** Closes (kind system) or takes out of scope (kind organization) the target; the reverse puts it back. */
async function makeIneligible(kind: Kind) {
  if (kind === "system") await prisma.system.update({ where: { id: systemId }, data: { status: "REJECTED", evaluationClosedAt: new Date() } });
  else await prisma.control.update({ where: { id: orgControlId }, data: { applicability: "PER_SYSTEM" } });
}
const makeEligible = async () => resetWorld();

describe.each(TARGETS)("pausing and resuming the renewal of $label", { timeout: 60_000 }, ({ kind }) => {
  it("pauses with a reason and resumes the SAME request with its original due date, revisions and history intact", async () => {
    const target = await makeTarget(kind);
    expect(await reconcile(target.setupId)).toMatchObject({ checked: 1, paused: 0, resumed: 0 }); // eligible: nothing to do
    await makeIneligible(kind);
    expect(await reconcile(target.setupId)).toMatchObject({ paused: 1, resumed: 0 });
    const paused = await requestOf(target.requestId);
    expect(paused.state).toBe("PAUSED");
    expect(paused.dueDate).toEqual(d(DUE));
    expect(paused.pauseReason).toBe(kind === "system" ? "The System was rejected and is closed" : "The Control is no longer an Organization Control");
    expect(paused.pausedAt).not.toBeNull();
    expect(await reconcile(target.setupId)).toMatchObject({ paused: 0, resumed: 0 }); // idempotent
    await makeEligible();
    expect(await reconcile(target.setupId)).toMatchObject({ paused: 0, resumed: 1 });
    const resumed = await requestOf(target.requestId);
    expect(resumed).toMatchObject({ id: target.requestId, state: "OPEN", pausedAt: null, pauseReason: null });
    expect(resumed.dueDate).toEqual(d(DUE));
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(1);
    expect(await historyKinds(target.setupId)).toEqual(["REQUEST_PAUSED", "REQUEST_RESUMED"]);
    const history = await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId }, orderBy: [{ createdAt: "asc" }, { id: "asc" }] });
    expect(history[0].reason).toBe(paused.pauseReason);
    expect(history[1].reason).toBe(paused.pauseReason);
  });

  it.each([["AWAITING_REVIEW"], ["RETURNED"]] as const)("resumes a request paused while %s back to that state", async (state) => {
    const target = await makeTarget(kind, state);
    await makeIneligible(kind);
    await reconcile(target.setupId);
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    expect(await prisma.evidenceRenewalRevision.count({ where: { requestId: target.requestId } })).toBe(1); // kept
    await makeEligible();
    await reconcile(target.setupId);
    expect(await requestOf(target.requestId)).toMatchObject({ state, pausedAt: null, pauseReason: null });
  });

  it("is not Overdue while paused: the card, the queue and My tasks all say Paused with the reason, even past the due date", async () => {
    const target = await makeTarget(kind);
    await makeIneligible(kind);
    await reconcile(target.setupId);
    const owner = { id: users[ownerKey(kind)], role: "SYSTEM_OWNER" as UserRole };
    const cm = { id: users.cm, role: "COMPLIANCE_MANAGER" as UserRole };
    const result = await loadRenewalView(cm, kind === "system" ? { kind: "SYSTEM", systemId, controlId } : { kind: "ORGANIZATION", controlId: orgControlId });
    if (kind === "system") {
      expect(result.status).toBe(200);
      if (result.status !== 200) return;
      expect(result.view.request).toMatchObject({ state: "PAUSED", overdue: false });
      expect(result.view.request?.paused?.reason).toBe("The System was rejected and is closed");
      expect(result.view.canSubmit).toBe(false);
      expect(result.view.canReview).toBe(false);
    } else {
      // The Control is no longer an Organization Control, so its Organization page has no card to open: the queue shows it.
      expect(result.status).toBe(404);
    }
    const late = at("2027-09-01"); // months past the due date
    const queue = (await loadRenewalQueue(cm, late)).filter((row) => row.id === target.requestId);
    expect(queue).toHaveLength(1);
    expect(queue[0]).toMatchObject({ state: "PAUSED", lane: "PAUSED", overdue: false });
    expect(queue[0].note).toBe((await requestOf(target.requestId)).pauseReason);
    // The owner sees it too (a paused request on a closed System stays listed); it is no Overdue task.
    const ownerQueue = (await loadRenewalQueue(owner, late)).filter((row) => row.id === target.requestId);
    expect(ownerQueue.map((row) => row.lane)).toEqual(["PAUSED"]);
    expect((await getEvidenceRenewalTasks(owner, late)).filter((task) => JSON.stringify(task).includes(target.requestId) || JSON.stringify(task).includes(kind === "system" ? `PZ-${SUFFIX}` : `PZO-${SUFFIX}`))).toEqual([]);
    await makeEligible();
    await reconcile(target.setupId);
    // Resumed past its due date, the same request is Overdue again, with its original due date.
    const after = (await loadRenewalQueue(cm, late)).find((row) => row.id === target.requestId);
    expect(after).toMatchObject({ lane: "OVERDUE", overdue: true, dueDate: DUE });
  });

  it("never lets the daily job open a second request for a paused setup, and the job itself pauses and resumes", async () => {
    const target = await makeTarget(kind);
    await makeIneligible(kind);
    // No hook ran: the job reconciles first, as the backstop.
    const first = await openDueEvidenceRenewals(at("2027-03-05"), { setupIds: [target.setupId] });
    expect(first).toMatchObject({ paused: 1, opened: 0 });
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    const again = await openDueEvidenceRenewals(at("2027-03-06"), { setupIds: [target.setupId] });
    expect(again).toMatchObject({ paused: 0, opened: 0, failed: 0 });
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(1);
    await makeEligible();
    const resumed = await openDueEvidenceRenewals(at("2027-03-07"), { setupIds: [target.setupId] });
    expect(resumed).toMatchObject({ resumed: 1, opened: 0 });
    expect(await requestOf(target.requestId)).toMatchObject({ state: "OPEN", dueDate: d(DUE) });
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(1);
  });

  it("does not open a request for an ineligible target when it falls due", async () => {
    const target = await makeTarget(kind);
    await prisma.evidenceRenewalRequest.delete({ where: { id: target.requestId } });
    await makeIneligible(kind);
    expect(await openDueEvidenceRenewals(at("2027-03-05"), { setupIds: [target.setupId] })).toMatchObject({ opened: 0 });
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(0);
    await makeEligible();
    expect(await openDueEvidenceRenewals(at("2027-03-05"), { setupIds: [target.setupId] })).toMatchObject({ opened: 1 });
  });
});

describe("a paused request can't be worked, and is not an ended one (#579)", { timeout: 60_000 }, () => {
  /** The System's Control is fully inherited from the Organization: the target stays writable, so the paused refusal is what answers. */
  async function pausedByInheritance(state: "OPEN" | "AWAITING_REVIEW" | "RETURNED") {
    const target = await makeTarget("system", state);
    await prisma.organizationControlImplementation.create({ data: { controlId, status: "FULFILLED", description: "Done" } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    return target;
  }
  const owner = () => ({ id: users.owner, role: "SYSTEM_OWNER" as UserRole });
  const cm = () => ({ id: users.cm, role: "COMPLIANCE_MANAGER" as UserRole });
  const rt = () => ({ kind: "SYSTEM", systemId, controlId }) as const; // read when a test runs, after beforeAll

  it("refuses a submission, a review and a completion (409, naming the reason) and changes nothing", async () => {
    const target = await pausedByInheritance("AWAITING_REVIEW");
    const snap = async () => ({
      request: await requestOf(target.requestId),
      revisions: await prisma.evidenceRenewalRevision.findMany({ where: { requestId: target.requestId }, include: { items: true }, orderBy: { number: "asc" } }),
      history: await prisma.evidenceRenewalHistory.count({ where: { setupId: target.setupId } }),
      evidence: await prisma.evidenceItem.count({ where: { controlAssessmentId: target.targetId } }),
    });
    const before = await snap();
    const submitted = await submitRenewal(owner(), rt(), { items: [{ url: "https://example.com/x", title: "x", collectedAt: "2026-12-02", expiresAt: null }] } as never);
    const reviewed = await reviewRenewal(cm(), rt(), { decision: "RETURN", revisionId: before.revisions[0].id, reason: "No" } as never);
    const accepted = await reviewRenewal(cm(), rt(), { decision: "ACCEPT", revisionId: before.revisions[0].id, marks: [{ itemId: before.revisions[0].items[0].id, required: true }] } as never);
    for (const result of [submitted, reviewed, accepted]) {
      expect(result.status).toBe(409);
      expect("error" in result && result.error).toMatch(/paused.*Fully inherited from the Organization/i);
    }
    await expect(prisma.$transaction((tx) => completeEvidenceRenewalRequest(tx, target.requestId, at("2027-03-02")))).rejects.toThrow(/paused/i);
    expect(await snap()).toEqual(before);
  });

  it("refuses a submission over the route (409) and changes nothing", async () => {
    const target = await pausedByInheritance("OPEN");
    const before = await requestOf(target.requestId);
    const response = await SUBMIT(requestAs(`/api/systems/${systemId}/assessments/${controlId}/renewal/submit`, users.owner, "POST", { items: [{ url: "https://example.com/p", title: "p", collectedAt: "2026-12-01", expiresAt: null }] }), {
      params: Promise.resolve({ id: systemId, controlId }),
    } as never);
    expect(response.status).toBe(409);
    expect((await response.json()).error).toMatch(/paused/i);
    expect(await requestOf(target.requestId)).toEqual(before);
    expect(await prisma.evidenceRenewalRevision.count({ where: { requestId: target.requestId } })).toBe(0);
  });

  it("shows the card as Paused with the reason, no submit or review, and not Overdue past the due date", async () => {
    const target = await pausedByInheritance("OPEN");
    const result = await loadRenewalView(cm(), rt());
    expect(result.status).toBe(200);
    if (result.status !== 200) return;
    expect(result.view.request).toMatchObject({ id: target.requestId, state: "PAUSED", overdue: false, dueDate: DUE });
    expect(result.view.request?.paused?.reason).toBe("Fully inherited from the Organization: renewal is requested there");
    expect(result.view.ineligibleReason).toBe("Fully inherited from the Organization: renewal is requested there");
    expect(result.view.canSubmit).toBe(false);
    expect(result.view.canReview).toBe(false);
    const ownerView = await loadRenewalView(owner(), rt());
    if (ownerView.status === 200) expect(ownerView.view.canSubmit).toBe(false);
  });

  it("is ended only by a Compliance Manager disabling renewal, which ends a paused request too and never resumes it", async () => {
    const target = await pausedByInheritance("OPEN");
    expect((await disableRenewal(cm(), rt(), "No longer needed")).status).toBe(200);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "ENDED", dueDate: d(DUE) });
    expect(await historyKinds(target.setupId)).toEqual(["REQUEST_PAUSED", "DISABLED"]);
    expect((await requestOf(target.requestId)).endReason).toBe("No longer needed");
    await prisma.organizationControlImplementation.update({ where: { controlId }, data: { status: "IN_PROGRESS" } });
    expect(await reconcile(target.setupId)).toMatchObject({ checked: 0, resumed: 0 });
    expect((await requestOf(target.requestId)).state).toBe("ENDED");
  });

  it("leaves a paused request paused (not ended) when nobody disables it, and resumes it when the coverage stops", async () => {
    const target = await pausedByInheritance("RETURNED");
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    await prisma.organizationControlImplementation.update({ where: { controlId }, data: { status: "IN_PROGRESS" } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "RETURNED", dueDate: d(DUE) });
  });

  describe("setting up renewal on a fully inherited target", () => {
    const body = () => ({ reviewerId: users.cm, mode: "EXPIRY", cadenceMonths: null, firstDueDate: DUE, allowAttestationOnly: true });
    const put = () =>
      SETUP(requestAs(`/api/systems/${systemId}/assessments/${controlId}/renewal`, users.cm, "PUT", body()), { params: Promise.resolve({ id: systemId, controlId }) } as never);
    const rows = async () => ({
      setups: await prisma.evidenceRenewalSetup.count({ where: { controlAssessment: { systemId } } }),
      history: await prisma.evidenceRenewalHistory.count({ where: { setup: { controlAssessment: { systemId } } } }),
      assessments: await prisma.controlAssessment.count({ where: { systemId } }),
    });

    it("refuses the PUT with 409 naming the source, writes nothing, and the card says so; it saves once the coverage is not inherited", async () => {
      await resetWorld();
      await prisma.controlAssessment.deleteMany({ where: { systemId, controlId } });
      await prisma.organizationControlImplementation.create({ data: { controlId, status: "FULFILLED", description: "Done" } });
      const before = await rows();
      const response = await put();
      expect(response.status).toBe(409);
      expect((await response.json()).error).toBe("This Control's Evidence is inherited from the Organization; set up renewal there");
      expect(await rows()).toEqual(before);

      const view = await loadRenewalView(cm(), rt());
      expect(view).toMatchObject({ view: { setup: null, ineligibleReason: "Fully inherited from the Organization: renewal is requested there" } });
      expect(await rows()).toEqual(before); // reading the card writes nothing

      await prisma.organizationControlImplementation.update({ where: { controlId }, data: { status: "IN_PROGRESS" } });
      expect((await put()).status).toBe(200);
      expect((await rows()).setups).toBe(1);
      expect(await loadRenewalView(cm(), rt())).toMatchObject({ view: { ineligibleReason: null } });
    });

    it("leaves an existing setup working: it pauses and can still be ended, and a closed System keeps its own refusal", async () => {
      const target = await pausedByInheritance("OPEN");
      expect((await put()).status).toBe(409);
      expect((await requestOf(target.requestId)).state).toBe("PAUSED");
      expect((await disableRenewal(cm(), rt(), "Not needed")).status ?? 200).toBe(200);
      expect((await requestOf(target.requestId)).state).toBe("ENDED");
      await makeIneligible("system");
      const closed = await put();
      expect(closed.status).toBe(409);
      expect((await closed.json()).error).not.toMatch(/inherited/i);
    });
  });
});

describe("the other pause triggers of a System's Control (#579)", { timeout: 60_000 }, () => {
  const patchFacets = (facetIds: string[]) =>
    PATCH_SYSTEM(requestAs(`/api/systems/${systemId}`, users.owner, "PATCH", { deploymentFacetIds: facetIds }), { params: Promise.resolve({ id: systemId }) } as never);

  it("pauses through the classification route when it takes the Control out of scope, and resumes with the same due date when it is back", async () => {
    const target = await makeTarget("system");
    const before = await requestOf(target.requestId);
    expect((await patchFacets([otherFacetId])).status).toBe(200);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "The Control no longer applies to this System" });
    expect((await requestOf(target.requestId)).dueDate).toEqual(before.dueDate);
    expect((await patchFacets([facetId])).status).toBe(200);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "OPEN", pausedAt: null, pauseReason: null });
    expect((await requestOf(target.requestId)).dueDate).toEqual(before.dueDate);
    expect(await historyKinds(target.setupId)).toEqual(["REQUEST_PAUSED", "REQUEST_RESUMED"]);
  });

  it("refuses a submission and a review on a target that became ineligible without a hook, writes nothing, and settles the request to Paused", async () => {
    for (const state of ["OPEN", "AWAITING_REVIEW"] as const) {
      const target = await makeTarget("system", state);
      // Out of scope behind everyone's back: no route, no hook.
      await prisma.system.update({ where: { id: systemId }, data: { deploymentFacets: { set: [{ id: otherFacetId }] } } });
      const revisions = () => prisma.evidenceRenewalRevision.count({ where: { requestId: target.requestId } });
      const revisionsBefore = await revisions();
      const result =
        state === "OPEN"
          ? await submitRenewal({ id: users.owner, role: "SYSTEM_OWNER" }, { kind: "SYSTEM", systemId, controlId }, { items: [{ url: "https://example.com/z", title: "z", collectedAt: d("2026-12-02"), expiresAt: null }] } as never)
          : await reviewRenewal({ id: users.cm, role: "COMPLIANCE_MANAGER" }, { kind: "SYSTEM", systemId, controlId }, { decision: "RETURN", revisionId: (await prisma.evidenceRenewalRevision.findFirstOrThrow({ where: { requestId: target.requestId } })).id, reason: "No" } as never);
      expect(result.status).toBe(409);
      expect("error" in result && result.error).toMatch(/paused.*no longer applies/i);
      expect(await revisions()).toBe(revisionsBefore);
      expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "The Control no longer applies to this System" });
      expect((await requestOf(target.requestId)).dueDate).toEqual(d(DUE));
    }
  });

  it("pauses when the Control leaves scope (it no longer applies to the System) and resumes when it applies again", async () => {
    const target = await makeTarget("system");
    await prisma.system.update({ where: { id: systemId }, data: { deploymentFacets: { set: [{ id: otherFacetId }] } } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "The Control no longer applies to this System" });
    expect((await requestOf(target.requestId)).dueDate).toEqual(d(DUE));
    await prisma.system.update({ where: { id: systemId }, data: { deploymentFacets: { set: [{ id: facetId }] } } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "OPEN", pauseReason: null });
  });

  it("pauses when the target moves to fully inherited coverage from the Organization, and resumes when it stops", async () => {
    const target = await makeTarget("system");
    // The Organization's implementation of this Both Control is Fulfilled and the System's own Assessment was not set by a person.
    await prisma.organizationControlImplementation.create({ data: { controlId, status: "FULFILLED", description: "Done" } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "Fully inherited from the Organization: renewal is requested there" });
    expect((await requestOf(target.requestId)).dueDate).toEqual(d(DUE));
    // A person setting their own status ends the inheritance: the System's own request is visible again.
    await prisma.controlAssessment.update({ where: { id: target.targetId }, data: { status: "IN_PROGRESS", assessedById: users.owner } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "OPEN", pausedAt: null });
    // The reset to inherited puts it back.
    await prisma.controlAssessment.update({ where: { id: target.targetId }, data: { status: "NOT_STARTED", assessedById: null } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    await prisma.organizationControlImplementation.update({ where: { controlId }, data: { status: "IN_PROGRESS" } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect((await requestOf(target.requestId)).state).toBe("OPEN");
    expect(await historyKinds(target.setupId)).toEqual(["REQUEST_PAUSED", "REQUEST_RESUMED", "REQUEST_PAUSED", "REQUEST_RESUMED"]);
  });

  it("updates the reason when a paused request stays paused for another reason, without a second pause", async () => {
    const target = await makeTarget("system");
    await prisma.organizationControlImplementation.create({ data: { controlId, status: "FULFILLED", description: "Done" } });
    await reconcileEvidenceRenewalForSystem(systemId);
    await prisma.system.update({ where: { id: systemId }, data: { status: "NOT_SELECTED", evaluationClosedAt: new Date() } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "The System was not selected and is closed" });
    expect((await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId, kind: "REQUEST_PAUSED" } })).length).toBe(2);
    expect(await renewalIneligibleReason(prisma, { controlAssessmentId: target.targetId, organizationControlImplementationId: null })).toBe("The System was not selected and is closed");
  });

  it("leaves status, scoring, gates, Review Steps, audits and Change Events exactly as they were through a pause and a resume", async () => {
    const target = await makeTarget("system");
    await prisma.controlAssessment.update({ where: { id: target.targetId }, data: { status: "FULFILLED", assessedById: users.owner } });
    const snap = async () => {
      const system = await prisma.system.findUniqueOrThrow({ where: { id: systemId }, include: { deploymentFacets: { select: { id: true } }, frameworkScopes: { select: { id: true } } } });
      const rows = await getSystemAssessments(system as never);
      const assessment = await prisma.controlAssessment.findUniqueOrThrow({ where: { id: target.targetId } });
      return {
        rows: rows.filter((r) => r.control.id === controlId).map((r) => ({ id: r.control.id, status: r.assessment?.status ?? null, effective: (r as { effectiveStatus?: unknown }).effectiveStatus ?? null })),
        assessment: { status: assessment.status, assessedById: assessment.assessedById, notes: assessment.notes, updatedAt: assessment.updatedAt },
        rounds: await prisma.reviewRound.count({ where: { systemId } }),
        approvals: await prisma.approval.count({ where: { systemId } }),
        gates: await prisma.gateDecision.count({ where: { systemId } }),
        checkUps: await prisma.checkUp.count({ where: { systemId } }),
        changeEvents: await prisma.changeEvent.count({ where: { systemId } }),
        statusChanges: await prisma.statusChange.count({ where: { systemId } }),
        audits: await prisma.internalAudit.count({ where: { createdById: { in: Object.values(users) } } }),
        evidence: await prisma.evidenceItem.count({ where: { controlAssessmentId: target.targetId } }),
        systemStage: { stage: system.evaluationStage, track: system.evaluationTrack },
      };
    };
    const before = await snap();
    await prisma.system.update({ where: { id: systemId }, data: { deploymentFacets: { set: [{ id: otherFacetId }] } } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect((await requestOf(target.requestId)).state).toBe("PAUSED");
    await prisma.system.update({ where: { id: systemId }, data: { deploymentFacets: { set: [{ id: facetId }] } } });
    await reconcileEvidenceRenewalForSystem(systemId);
    expect((await requestOf(target.requestId)).state).toBe("OPEN");
    expect(await snap()).toEqual(before);
  });

  it("pauses through the write that closes the System: a rejection at a gate pauses the request once it has committed, and a refused decision pauses nothing", async () => {
    const target = await makeTarget("system");
    await prisma.system.update({ where: { id: systemId }, data: { businessSystemOwnerId: users.bso, sensitivityLevel: 3, evaluationStage: "OG3", evaluationTrack: "SELF", evaluationStageEnteredAt: new Date(Date.now() - 3_600_000) } });
    try {
      const refused = await decideAtOg3(systemId, { id: users.owner, role: "SYSTEM_OWNER" }, { decision: "REJECT", comment: "Not mine to decide" });
      expect(refused.ok).toBe(false);
      expect((await requestOf(target.requestId)).state).toBe("OPEN");
      const decided = await decideAtOg3(systemId, { id: users.bso, role: "VIEWER" }, { decision: "REJECT", comment: "Too risky" });
      expect(decided.ok).toBe(true);
      expect(await requestOf(target.requestId)).toMatchObject({ state: "PAUSED", pauseReason: "The System was rejected and is closed" });
      expect((await requestOf(target.requestId)).dueDate).toEqual(d(DUE));
    } finally {
      await prisma.gateDecision.deleteMany({ where: { systemId } });
      await prisma.system.update({ where: { id: systemId }, data: { businessSystemOwnerId: null, sensitivityLevel: null, evaluationStage: null, evaluationTrack: null, evaluationStageEnteredAt: null } });
      await prisma.changeEvent.deleteMany({ where: { systemId } });
    }
  });
});
