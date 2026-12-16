// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { requestAs } from "@/test/provider-fixtures";
import { openDueEvidenceRenewals } from "@/lib/evidence-renewal-schedule";
import { getEvidenceRenewalTasks } from "@/lib/evidence-renewal-tasks";
import { loadRenewalQueue } from "@/lib/evidence-renewal-queue";
import { getSystemAssessments } from "@/lib/control-assessments";
import { parseDate } from "@/lib/vendor-review-rules";
import { GET } from "@/app/api/systems/[id]/assessments/[controlId]/renewal/route";
import { POST as SUBMIT } from "@/app/api/systems/[id]/assessments/[controlId]/renewal/submit/route";
import { POST as REVIEW } from "@/app/api/systems/[id]/assessments/[controlId]/renewal/review/route";
import { GET as ORG_GET } from "@/app/api/organization/controls/[controlId]/renewal/route";
import { POST as ORG_SUBMIT } from "@/app/api/organization/controls/[controlId]/renewal/submit/route";
import { POST as ORG_REVIEW } from "@/app/api/organization/controls/[controlId]/renewal/review/route";

/**
 * Evidence renewal submission and review (#578), both target kinds: who may submit and review, what each refusal leaves behind
 * (nothing), attestation on and off, return and resubmit, both accept outcomes, the frozen decided revision, required and optional
 * feeding the next due date, the queue and My tasks, and no effect on status, scoring, gates, Review Steps or findings. Own
 * fixtures (CI's DB is migrated, not seeded), removed in `afterAll`.
 */
const SUFFIX = `${process.pid}-${Date.now()}`;
const KEYS = ["cm", "cm2", "owner", "ctlOwner", "other", "admin"] as const;
type Key = (typeof KEYS)[number];
const ROLE: Record<Key, UserRole> = { cm: "COMPLIANCE_MANAGER", cm2: "COMPLIANCE_MANAGER", owner: "SYSTEM_OWNER", ctlOwner: "SYSTEM_OWNER", other: "SYSTEM_OWNER", admin: "ADMIN" };
const users = {} as Record<Key, string>;
let facetId: string;
let systemId: string; // owned by `owner`
let closedSystemId: string;
let controlId: string; // PER_SYSTEM, 12 months validity
let orgControlId: string; // ORGANIZATIONAL, owned by `ctlOwner`
const d = (text: string) => parseDate(text)!;
const at = (text: string) => new Date(`${text}T02:00:00Z`);

beforeAll(async () => {
  for (const key of KEYS) users[key] = (await prisma.user.create({ data: { email: `test-578-${key}-${SUFFIX}@example.com`, name: `Test 578 ${key}`, role: ROLE[key] } })).id;
  facetId = (await prisma.deploymentFacet.create({ data: { name: `Test 578 Facet ${SUFFIX}` } })).id;
  const mk = async (name: string, extra: object = {}) =>
    (await prisma.system.create({ data: { name: `Test 578 ${name} ${SUFFIX}`, ownerId: users.owner, status: "DRAFT", deploymentFacets: { connect: [{ id: facetId }] }, ...extra } })).id;
  systemId = await mk("System");
  closedSystemId = await mk("Closed", { status: "REJECTED", evaluationClosedAt: new Date() });
  controlId = (
    await prisma.control.create({ data: { code: `RV-${SUFFIX}`, title: "Review Control", description: "d", category: "Security", applicability: "PER_SYSTEM", evidenceValidityMonths: 12, deploymentFacets: { connect: [{ id: facetId }] } } })
  ).id;
  await mapControlsToBase([controlId]);
  orgControlId = (
    await prisma.control.create({ data: { code: `RVO-${SUFFIX}`, title: "Review Org Control", description: "d", category: "Governance", applicability: "ORGANIZATIONAL", ownerId: users.ctlOwner, evidenceValidityMonths: 12 } })
  ).id;
});

afterAll(async () => {
  await cleanupFixtureRequirements(); // before the Controls
  const ids = [systemId, closedSystemId];
  await prisma.evidenceRenewalSetup.deleteMany({ where: { OR: [{ controlAssessment: { systemId: { in: ids } } }, { implementation: { controlId: orgControlId } }] } });
  await prisma.controlAssessment.deleteMany({ where: { systemId: { in: ids } } });
  await prisma.system.deleteMany({ where: { id: { in: ids } } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: orgControlId } });
  await prisma.control.deleteMany({ where: { id: { in: [controlId, orgControlId] } } });
  await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

type Kind = "system" | "organization";
const TARGETS: { kind: Kind; label: string }[] = [
  { kind: "system", label: "a System's Control Assessment" },
  { kind: "organization", label: "an Organization Control Implementation" },
];
const ownerKey = (kind: Kind): Key => (kind === "system" ? "owner" : "ctlOwner");
const baseUrl = (kind: Kind, sid = systemId) => (kind === "system" ? `/api/systems/${sid}/assessments/${controlId}/renewal` : `/api/organization/controls/${orgControlId}/renewal`);
const ctxOf = (kind: Kind, sid = systemId) => ({ params: Promise.resolve(kind === "system" ? { id: sid, controlId } : { controlId: orgControlId }) }) as never;
const call = (kind: Kind, verb: "GET" | "SUBMIT" | "REVIEW", userId: string | null, body?: unknown, sid = systemId) => {
  const handler = { system: { GET, SUBMIT, REVIEW }, organization: { GET: ORG_GET, SUBMIT: ORG_SUBMIT, REVIEW: ORG_REVIEW } }[kind][verb];
  const url = baseUrl(kind, sid) + (verb === "GET" ? "" : verb === "SUBMIT" ? "/submit" : "/review");
  return handler(requestAs(url, userId, verb === "GET" ? "GET" : "POST", body), ctxOf(kind, sid));
};
const view = async (kind: Kind, userId: string) => (await call(kind, "GET", userId)).json();

/** A fresh target with an enabled setup (reviewer `cm`) and one OPEN request due `due`. */
async function makeTarget(kind: Kind, over: { allowAttestationOnly?: boolean; due?: string; mode?: "EXPIRY" | "CADENCE"; sid?: string; state?: "OPEN" | "RETURNED" } = {}) {
  const sid = over.sid ?? systemId;
  const base = {
    enabled: true,
    reviewerId: users.cm,
    mode: over.mode ?? "EXPIRY",
    cadenceMonths: over.mode === "CADENCE" ? 3 : null,
    firstDueDate: d(over.due ?? "2027-03-31"),
    allowAttestationOnly: over.allowAttestationOnly ?? false,
  } as const;
  let setupId: string;
  let targetId: string;
  if (kind === "system") {
    await prisma.controlAssessment.deleteMany({ where: { systemId: sid, controlId } });
    const assessment = await prisma.controlAssessment.create({ data: { systemId: sid, controlId } });
    setupId = (await prisma.evidenceRenewalSetup.create({ data: { ...base, controlAssessmentId: assessment.id } })).id;
    targetId = assessment.id;
  } else {
    await prisma.organizationControlImplementation.deleteMany({ where: { controlId: orgControlId } });
    const implementation = await prisma.organizationControlImplementation.create({ data: { controlId: orgControlId } });
    setupId = (await prisma.evidenceRenewalSetup.create({ data: { ...base, organizationControlImplementationId: implementation.id } })).id;
    targetId = implementation.id;
  }
  const request = await prisma.evidenceRenewalRequest.create({ data: { setupId, dueDate: d(over.due ?? "2027-03-31"), state: over.state ?? "OPEN" } });
  return { setupId, targetId, requestId: request.id };
}

async function resetPeople() {
  await prisma.user.updateMany({ where: { id: { in: Object.values(users) } }, data: { deactivatedAt: null } });
  for (const key of KEYS) await prisma.user.update({ where: { id: users[key] }, data: { role: ROLE[key] } });
  await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.owner } });
  await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.ctlOwner } });
}

const evidence = (over: object = {}) => ({ url: "https://example.com/policy", title: "Policy scan", collectedAt: "2026-12-01", expiresAt: null, ...over });
const evidenceBody = (...items: object[]) => ({ items: items.length ? items : [evidence()] });
const targetEvidence = (kind: Kind, targetId: string) =>
  kind === "system" ? prisma.evidenceItem.findMany({ where: { controlAssessmentId: targetId }, orderBy: { createdAt: "asc" } }) : prisma.organizationEvidenceItem.findMany({ where: { organizationControlImplementationId: targetId }, orderBy: { createdAt: "asc" } });

/** Everything a refused call must leave alone, for one target. */
async function snapshot(requestId: string, setupId: string, targetId: string, kind: Kind) {
  return {
    request: await prisma.evidenceRenewalRequest.findUnique({ where: { id: requestId } }),
    revisions: await prisma.evidenceRenewalRevision.findMany({ where: { requestId }, orderBy: { number: "asc" }, include: { items: { orderBy: { position: "asc" } } } }),
    history: await prisma.evidenceRenewalHistory.count({ where: { setupId } }),
    evidence: (await targetEvidence(kind, targetId)).length,
  };
}

async function submitAs(kind: Kind, requestIds: { requestId: string }, body = evidenceBody()) {
  const response = await call(kind, "SUBMIT", users[ownerKey(kind)], body);
  expect(response.status).toBe(200);
  return prisma.evidenceRenewalRevision.findFirstOrThrow({ where: { requestId: requestIds.requestId }, orderBy: { number: "desc" }, include: { items: { orderBy: { position: "asc" } } } });
}
/** The RETURN decision on the target's latest revision, as `userId` (the reviewer `cm` by default). */
async function ret(kind: Kind, reason: string, userId: string | null = users.cm, revisionId?: string) {
  const latest = await prisma.evidenceRenewalRevision.findFirst({
    where: { request: { setup: kind === "system" ? { controlAssessment: { systemId, controlId } } : { implementation: { controlId: orgControlId } } } },
    orderBy: { submittedAt: "desc" },
  });
  return call(kind, "REVIEW", userId, { decision: "RETURN", revisionId: revisionId ?? latest?.id ?? "none", reason });
}
const accept = (kind: Kind, revision: { id: string; items: { id: string }[] }, required: boolean[] = revision.items.map(() => true), userId = users.cm) =>
  call(kind, "REVIEW", userId, { decision: "ACCEPT", revisionId: revision.id, marks: revision.items.map((item, index) => ({ itemId: item.id, required: required[index] })) });

describe.each(TARGETS)("submitting a renewal on $label", { timeout: 60_000 }, ({ kind }) => {
  it("stores an immutable revision, moves the request to Awaiting review with its due date unchanged and adds no Evidence yet", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const response = await call(kind, "SUBMIT", users[ownerKey(kind)], evidenceBody(evidence({ expiresAt: "2027-09-01" }), evidence({ url: "https://example.com/two", title: "" })));
    expect(response.status).toBe(200);
    const request = await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } });
    expect(request).toMatchObject({ state: "AWAITING_REVIEW", acceptedAt: null });
    expect(request.dueDate).toEqual(d("2027-03-31"));
    const [revision] = await prisma.evidenceRenewalRevision.findMany({ where: { requestId: target.requestId }, include: { items: { orderBy: { position: "asc" } } } });
    expect(revision).toMatchObject({ number: 1, submittedById: users[ownerKey(kind)], decision: null, decidedById: null, attestationChecked: null });
    expect(revision.items.map((item) => [item.url, item.title, item.required, item.acceptedEvidenceId])).toEqual([
      ["https://example.com/policy", "Policy scan", null, null],
      ["https://example.com/two", null, null, null],
    ]);
    expect(revision.items[0].expiresAt).toEqual(d("2027-09-01"));
    expect(await targetEvidence(kind, target.targetId)).toHaveLength(0);
    const history = await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId } });
    expect(history.map((h) => [h.kind, h.actorId])).toEqual([["REQUEST_SUBMITTED", users[ownerKey(kind)]]]);
  });

  it("refuses everyone but the current owner (403), the signed-out (401) and an unknown System (404), changing nothing", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    for (const key of ["cm", "cm2", "admin", "other"] as const) {
      expect((await call(kind, "SUBMIT", users[key], evidenceBody())).status, key).toBe(key === "other" && kind === "system" ? 404 : 403);
    }
    expect((await call(kind, "SUBMIT", null, evidenceBody())).status).toBe(401);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    // A former owner is refused too: the owner is read live.
    const ownerId = users[ownerKey(kind)];
    if (kind === "system") await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.other } });
    else await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.other } });
    try {
      expect((await call(kind, "SUBMIT", ownerId, evidenceBody())).status).toBe(kind === "system" ? 404 : 403); // a System is hidden from a person who no longer owns it
      expect((await call(kind, "SUBMIT", users.other, evidenceBody())).status).toBe(200);
    } finally {
      await resetPeople();
    }
  });

  it("refuses a bad submission with 400 and no request waiting with 409, changing nothing", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    const owner = users[ownerKey(kind)];
    const bad: [string, unknown][] = [
      ["no Evidence and no attestation", { items: [] }],
      ["an attestation alone where it isn't allowed", { items: [], attestation: { checked: "Read the register", checkedOn: "2026-12-10" } }],
      ["a body that isn't JSON", undefined],
      ["an unknown key", { items: [evidence()], extra: 1 }],
      ["an unknown key on an item", { items: [{ ...evidence(), note: "x" }] }],
      ["a link that isn't http(s)", { items: [evidence({ url: "javascript:alert(1)" })] }],
      ["a collected date that isn't a date", { items: [evidence({ collectedAt: "yesterday" })] }],
      ["a collected date in the future", { items: [evidence({ collectedAt: "2099-01-01" })] }],
      ["an expiry that isn't after the collected date", { items: [evidence({ collectedAt: "2026-12-01", expiresAt: "2026-12-01" })] }],
      ["an empty attestation", { items: [evidence()], attestation: { checked: "  ", checkedOn: "2026-12-10" } }],
      ["too many references", { items: Array.from({ length: 21 }, () => evidence()) }],
    ];
    for (const [label, body] of bad) {
      expect((await call(kind, "SUBMIT", owner, body)).status, label).toBe(400);
    }
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);

    // Already awaiting review: 409, and still one revision.
    await submitAs(kind, target);
    const awaiting = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await call(kind, "SUBMIT", owner, evidenceBody())).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(awaiting);

    // No open request at all (accepted): 409.
    await prisma.evidenceRenewalRequest.update({ where: { id: target.requestId }, data: { state: "ACCEPTED", acceptedAt: new Date() } });
    const final = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await call(kind, "SUBMIT", owner, evidenceBody())).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(final);
  });

  it("refuses a submission on a disabled setup", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    await prisma.evidenceRenewalSetup.update({ where: { id: target.setupId }, data: { enabled: false } });
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await call(kind, "SUBMIT", users[ownerKey(kind)], evidenceBody())).status).toBe(404);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
  });

  it("accepts an attestation alone only where the setup allows it, and then needs what was checked and when", async () => {
    await resetPeople();
    const off = await makeTarget(kind);
    const owner = users[ownerKey(kind)];
    expect((await call(kind, "SUBMIT", owner, { items: [], attestation: { checked: "Read the register", checkedOn: "2026-12-10" } })).status).toBe(400);
    expect(await prisma.evidenceRenewalRevision.count({ where: { requestId: off.requestId } })).toBe(0);

    const on = await makeTarget(kind, { allowAttestationOnly: true });
    expect((await call(kind, "SUBMIT", owner, { items: [] })).status).toBe(400);
    expect((await call(kind, "SUBMIT", owner, { items: [], attestation: { checked: "Read the register" } })).status).toBe(400);
    expect((await call(kind, "SUBMIT", owner, { items: [], attestation: { checked: "Read the register", checkedOn: "2099-01-01" } })).status).toBe(400);
    expect(await prisma.evidenceRenewalRevision.count({ where: { requestId: on.requestId } })).toBe(0);
    expect((await call(kind, "SUBMIT", owner, { items: [], attestation: { checked: "Read the register", checkedOn: "2026-12-10" } })).status).toBe(200);
    const revision = await prisma.evidenceRenewalRevision.findFirstOrThrow({ where: { requestId: on.requestId }, include: { items: true } });
    expect(revision.items).toHaveLength(0);
    expect(revision.attestationChecked).toBe("Read the register");
    expect(revision.attestationCheckedOn).toEqual(d("2026-12-10"));
  });

  it("is refused on a closed System with 409 and nothing written", async () => {
    if (kind !== "system") return;
    await resetPeople();
    const target = await makeTarget("system", { sid: closedSystemId });
    const before = await snapshot(target.requestId, target.setupId, target.targetId, "system");
    expect((await call("system", "SUBMIT", users.owner, evidenceBody(), closedSystemId)).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, "system")).toEqual(before);
  });

  it("lets two submissions at once make exactly one revision", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const results = await Promise.all([1, 2, 3].map(() => call(kind, "SUBMIT", users[ownerKey(kind)], evidenceBody())));
    expect(results.map((r) => r.status).sort()).toEqual([200, 409, 409]);
    expect(await prisma.evidenceRenewalRevision.count({ where: { requestId: target.requestId } })).toBe(1);
  });
});

describe.each(TARGETS)("reviewing a renewal on $label", { timeout: 60_000 }, ({ kind }) => {
  it("accepts Evidence: adds it to the target in the same step, marks it, stamps the decision and completes the request", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target, evidenceBody(evidence({ expiresAt: "2027-09-01" }), evidence({ url: "https://example.com/two", title: "Two", collectedAt: "2026-11-15" })));
    const response = await accept(kind, revision, [true, false]);
    expect(response.status).toBe(200);
    expect((await response.json()).outcome).toBe("EVIDENCE");

    const request = await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } });
    expect(request.state).toBe("ACCEPTED");
    expect(request.acceptedAt).not.toBeNull();
    expect(request.dueDate).toEqual(d("2027-03-31"));
    const decided = await prisma.evidenceRenewalRevision.findUniqueOrThrow({ where: { id: revision.id }, include: { items: { orderBy: { position: "asc" } } } });
    expect(decided).toMatchObject({ decision: "ACCEPTED", decidedById: users.cm, returnReason: null });
    expect(decided.decidedAt).not.toBeNull();
    expect(decided.items.map((item) => item.required)).toEqual([true, false]);

    const added = await targetEvidence(kind, target.targetId);
    expect(added.map((item) => [item.url, item.title])).toEqual([
      ["https://example.com/policy", "Policy scan"],
      ["https://example.com/two", "Two"],
    ]);
    expect(added[0].expiresAt).toEqual(d("2027-09-01"));
    expect(added[1].collectedAt).toEqual(d("2026-11-15"));
    expect(decided.items.map((item) => item.acceptedEvidenceId)).toEqual(added.map((item) => item.id));
    if (kind === "system") expect(added.every((item) => "kind" in item && item.kind === "LINK" && item.createdById === users.cm)).toBe(true);

    const history = await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId }, orderBy: { createdAt: "asc" } });
    expect(history.map((h) => h.kind)).toEqual(["REQUEST_SUBMITTED", "REQUEST_ACCEPTED"]);
    expect(history[1].detail).toContain("accepted Evidence, revision 1");
    const after = await view(kind, users.cm);
    expect(after.request).toBeNull();
    expect(after.lastAccepted).toMatchObject({ outcome: "EVIDENCE" });
  });

  it("accepts an owner attestation alone without adding any Evidence, and says so", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { allowAttestationOnly: true });
    const revision = await submitAs(kind, target, { items: [], attestation: { checked: "Reviewed the access list", checkedOn: "2026-12-10" } } as never);
    const refused = await call(kind, "REVIEW", users.cm, { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: "x", required: true }] });
    expect(refused.status).toBe(400);
    const response = await accept(kind, revision);
    expect(response.status).toBe(200);
    expect((await response.json()).outcome).toBe("ATTESTATION");
    expect(await targetEvidence(kind, target.targetId)).toHaveLength(0);
    expect(await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } })).toMatchObject({ state: "ACCEPTED" });
    expect((await view(kind, users.cm)).lastAccepted).toMatchObject({ outcome: "ATTESTATION" });
    const history = await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId, kind: "REQUEST_ACCEPTED" } });
    expect(history[0].detail).toContain("accepted owner attestation");
  });

  it("refuses bad marks with 400 and changes nothing: not covering every item, a duplicate, an unknown item, nothing required", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target, evidenceBody(evidence(), evidence({ url: "https://example.com/two" })));
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    const [a, b] = revision.items;
    const bodies: [string, unknown][] = [
      ["one item missing", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: true }] }],
      ["no marks", { decision: "ACCEPT", revisionId: revision.id, marks: [] }],
      ["a duplicate", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: true }, { itemId: a.id, required: false }] }],
      ["an unknown item", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: true }, { itemId: "nope", required: true }] }],
      ["an item of another revision", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: true }, { itemId: b.id + "x", required: true }] }],
      ["nothing required", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: false }, { itemId: b.id, required: false }] }],
      ["a mark that isn't a boolean", { decision: "ACCEPT", revisionId: revision.id, marks: [{ itemId: a.id, required: "yes" }, { itemId: b.id, required: true }] }],
      ["an unknown decision", { decision: "APPROVE" }],
      ["an extra key", { decision: "ACCEPT", revisionId: revision.id, marks: [], extra: true }],
    ];
    for (const [label, body] of bodies) expect((await call(kind, "REVIEW", users.cm, body)).status, label).toBe(400);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
  });

  it("is independent: only the named reviewer, never the owner or the submitter, and not while the reviewer is unavailable", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const owner = users[ownerKey(kind)];
    const revision = await submitAs(kind, target);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    // Not the named reviewer: another Compliance Manager, an Admin, the owner, a bystander.
    for (const key of ["cm2", "admin", "other"] as const) {
      expect((await accept(kind, revision, undefined, users[key])).status, key).toBe(kind === "system" && key === "other" ? 404 : 403);
    }
    expect((await accept(kind, revision, undefined, owner)).status).toBe(403);
    expect((await ret(kind, "x", null)).status).toBe(401);
    expect((await ret(kind, "x", users.cm2)).status).toBe(403);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);

    // The reviewer became the owner: refused, and the view offers no review.
    if (kind === "system") await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.cm } });
    else await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.cm } });
    expect((await accept(kind, revision)).status).toBe(403);
    expect((await view(kind, users.cm)).canReview).toBe(false);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    await resetPeople();

    // The reviewer is no longer a Compliance Manager: review can't proceed (409) until another is named.
    await prisma.user.update({ where: { id: users.cm }, data: { role: "RISK_OWNER" } });
    expect((await view(kind, users.cm)).canReview).toBe(false);
    expect((await accept(kind, revision)).status).toBe(409);
    expect((await ret(kind, "x", users.cm)).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    await resetPeople();

    // The submitter can't review: the reviewer submitted (as the owner of the time), then the ownership moved on.
    const second = await makeTarget(kind);
    if (kind === "system") await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.cm } });
    else await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.cm } });
    expect((await call(kind, "SUBMIT", users.cm, evidenceBody())).status).toBe(200);
    await resetPeople();
    const submitted = await prisma.evidenceRenewalRevision.findFirstOrThrow({ where: { requestId: second.requestId }, include: { items: true } });
    const frozen = await snapshot(second.requestId, second.setupId, second.targetId, kind);
    expect((await accept(kind, submitted)).status).toBe(403);
    expect(await snapshot(second.requestId, second.setupId, second.targetId, kind)).toEqual(frozen);
    const seen = await view(kind, users.cm);
    expect(seen.canReview).toBe(false);
  });

  it("returns with a required reason, keeps the request and its original due date, and the owner resubmits as revision 2", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const first = await submitAs(kind, target);
    expect((await ret(kind, "   ", users.cm)).status).toBe(400);
    expect((await call(kind, "REVIEW", users.cm, { decision: "RETURN" })).status).toBe(400);
    expect((await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } })).state).toBe("AWAITING_REVIEW");

    expect((await ret(kind, "The scan is from the wrong period", users.cm)).status).toBe(200);
    const returned = await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } });
    expect(returned.state).toBe("RETURNED");
    expect(returned.dueDate).toEqual(d("2027-03-31"));
    expect(await targetEvidence(kind, target.targetId)).toHaveLength(0);
    const firstDecided = await prisma.evidenceRenewalRevision.findUniqueOrThrow({ where: { id: first.id }, include: { items: true } });
    expect(firstDecided).toMatchObject({ decision: "RETURNED", decidedById: users.cm, returnReason: "The scan is from the wrong period" });
    expect(firstDecided.items.map((item) => item.required)).toEqual([null]);

    // The owner sees the reason; a returned request can't be reviewed or returned again.
    const ownerView = await view(kind, users[ownerKey(kind)]);
    expect(ownerView.request).toMatchObject({ id: target.requestId, state: "RETURNED", dueDate: "2027-03-31" });
    expect(ownerView).toMatchObject({ canSubmit: true, canReview: false });
    expect(ownerView.request.revisions[0]).toMatchObject({ decision: "RETURNED", returnReason: "The scan is from the wrong period" });
    expect((await accept(kind, firstDecided)).status).toBe(409);
    expect((await ret(kind, "again", users.cm)).status).toBe(409);

    // Resubmitting makes revision 2 on the same request, due date untouched; revision 1 stays as it was.
    const second = await submitAs(kind, target, evidenceBody(evidence({ url: "https://example.com/right-period" })));
    expect(second.number).toBe(2);
    const resubmitted = await prisma.evidenceRenewalRequest.findUniqueOrThrow({ where: { id: target.requestId } });
    expect(resubmitted).toMatchObject({ id: target.requestId, state: "AWAITING_REVIEW" });
    expect(resubmitted.dueDate).toEqual(d("2027-03-31"));
    expect(await prisma.evidenceRenewalRevision.findUniqueOrThrow({ where: { id: first.id }, include: { items: true } })).toEqual(firstDecided);
    expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(1);
    expect((await accept(kind, second)).status).toBe(200);
    expect((await prisma.evidenceRenewalHistory.findMany({ where: { setupId: target.setupId }, orderBy: { createdAt: "asc" } })).map((h) => h.kind)).toEqual([
      "REQUEST_SUBMITTED",
      "REQUEST_RETURNED",
      "REQUEST_SUBMITTED",
      "REQUEST_ACCEPTED",
    ]);
  });

  it("never changes a decided revision: a second decision is refused and the revision, its marks and the target are as they were", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target, evidenceBody(evidence(), evidence({ url: "https://example.com/two" })));
    expect((await accept(kind, revision, [true, false])).status).toBe(200);
    const frozen = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await accept(kind, revision, [false, true])).status).toBe(409);
    expect((await ret(kind, "changed my mind", users.cm)).status).toBe(409);
    expect((await call(kind, "SUBMIT", users[ownerKey(kind)], evidenceBody())).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(frozen);
    expect(frozen.revisions[0].items.map((item) => item.required)).toEqual([true, false]);

    // Even forced back to Awaiting review by hand, the one decision write refuses a revision that is already decided.
    await prisma.evidenceRenewalRequest.update({ where: { id: target.requestId }, data: { state: "AWAITING_REVIEW" } });
    expect((await accept(kind, revision, [false, true])).status).toBe(409);
    expect((await prisma.evidenceRenewalRevision.findMany({ where: { requestId: target.requestId }, include: { items: { orderBy: { position: "asc" } } } }))).toEqual(frozen.revisions);
    expect((await targetEvidence(kind, target.targetId)).length).toBe(frozen.evidence);
  });

  it("lets two decisions at once win once", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target);
    const results = await Promise.all([accept(kind, revision), accept(kind, revision), ret(kind, "no", users.cm)]);
    expect(results.filter((r) => r.status === 200)).toHaveLength(1);
    expect(results.filter((r) => r.status === 409)).toHaveLength(2);
    expect(await prisma.evidenceRenewalHistory.count({ where: { setupId: target.setupId, kind: { in: ["REQUEST_ACCEPTED", "REQUEST_RETURNED"] } } })).toBe(1);
    expect((await targetEvidence(kind, target.targetId)).length).toBeLessThanOrEqual(1);
  });

  it("shows the revisions only to the owner, the reviewer, Compliance Managers and Admins, and the submit and review rights to the right person", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const owner = users[ownerKey(kind)];
    expect(await view(kind, owner)).toMatchObject({ canSubmit: true, canReview: false });
    await submitAs(kind, target);
    const seen = async (key: Key) => (await view(kind, users[key])) as { request: { state: string; dueDate: string; revisions: unknown[] }; canSubmit: boolean; canReview: boolean };
    const ownerView = await seen(ownerKey(kind));
    expect(ownerView.request).toMatchObject({ state: "AWAITING_REVIEW", dueDate: "2027-03-31" });
    expect(ownerView.request.revisions).toHaveLength(1);
    expect(ownerView).toMatchObject({ canSubmit: false, canReview: false });
    expect(await seen("cm")).toMatchObject({ canSubmit: false, canReview: true });
    expect((await seen("cm")).request.revisions).toHaveLength(1);
    expect(await seen("cm2")).toMatchObject({ canReview: false });
    expect((await seen("cm2")).request.revisions).toHaveLength(1);
    expect((await seen("admin")).request.revisions).toHaveLength(1);
    if (kind === "system") {
      expect((await call(kind, "GET", users.other)).status).toBe(404); // a System is hidden from someone who doesn't own it
    } else {
      const bystander = await seen("other");
      expect(bystander.request).toMatchObject({ state: "AWAITING_REVIEW", dueDate: "2027-03-31" });
      expect(bystander.request.revisions).toEqual([]);
      expect(bystander).toMatchObject({ canSubmit: false, canReview: false });
    }
  });
});

describe.each(TARGETS)("a decision is bound to the revision the reviewer saw, on $label", { timeout: 60_000 }, ({ kind }) => {
  it("refuses a return or an accept of a stale or unknown revision with 409, after a resubmit, changing nothing", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { allowAttestationOnly: true });
    const first = await submitAs(kind, target, { items: [], attestation: { checked: "Checked", checkedOn: "2026-12-10" } } as never);
    expect((await ret(kind, "Redo")).status).toBe(200);
    const second = await submitAs(kind, target, { items: [], attestation: { checked: "Checked again", checkedOn: "2026-12-11" } } as never);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await ret(kind, "stale", users.cm, first.id)).status).toBe(409);
    expect((await ret(kind, "unknown", users.cm, "nope")).status).toBe(409);
    expect((await accept(kind, first)).status).toBe(409); // an attestation-only accept of the old revision
    expect((await accept(kind, { id: "nope", items: [] })).status).toBe(409);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    expect((await call(kind, "REVIEW", users.cm, { decision: "RETURN", reason: "no id" })).status).toBe(400);
    expect((await accept(kind, second)).status).toBe(200);
  });
});

describe.each(TARGETS)("ownership changes are read under the owner's lock, on $label", { timeout: 60_000 }, ({ kind }) => {
  const setOwner = (id: string) =>
    kind === "system" ? prisma.system.update({ where: { id: systemId }, data: { ownerId: id } }) : prisma.control.update({ where: { id: orgControlId }, data: { ownerId: id } });

  it("refuses the former owner's submission after a handover, writing nothing", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const former = users[ownerKey(kind)];
    await setOwner(users.other);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await call(kind, "SUBMIT", former, evidenceBody())).status).toBeGreaterThanOrEqual(403);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    await resetPeople();
  });

  it("refuses a reviewer who has just become the owner, writing nothing", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target);
    await setOwner(users.cm);
    const before = await snapshot(target.requestId, target.setupId, target.targetId, kind);
    expect((await accept(kind, revision)).status).toBe(403);
    expect((await ret(kind, "mine now")).status).toBe(403);
    expect(await snapshot(target.requestId, target.setupId, target.targetId, kind)).toEqual(before);
    await resetPeople();
  });

  it("serialises a handover and a decision: the decision sees the owner as it is once the handover commits", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target);
    // The handover holds the owner's row lock while the review starts; the review waits for it, then sees the new owner.
    let release!: () => void;
    const held = new Promise<void>((resolve) => (release = resolve));
    const handover = prisma.$transaction(async (tx) => {
      if (kind === "system") await tx.system.update({ where: { id: systemId }, data: { ownerId: users.cm } });
      else await tx.control.update({ where: { id: orgControlId }, data: { ownerId: users.cm } });
      await held;
    });
    await new Promise((resolve) => setTimeout(resolve, 100));
    const review = accept(kind, revision);
    await new Promise((resolve) => setTimeout(resolve, 300));
    release();
    await handover;
    expect((await review).status).toBe(403);
    expect(await prisma.evidenceRenewalRevision.findUniqueOrThrow({ where: { id: revision.id } })).toMatchObject({ decision: null });
    expect(await targetEvidence(kind, target.targetId)).toHaveLength(0);
    await resetPeople();
  });
});

describe.each(TARGETS)("required and optional Evidence drive the next due date of %s", { timeout: 60_000 }, ({ kind }) => {
  it("uses the earliest expiry among the required items of the latest accepted revision, not optional ones or Evidence added by hand", async () => {
    await resetPeople();
    const target = await makeTarget(kind);
    const revision = await submitAs(kind, target, evidenceBody(evidence({ title: "A", expiresAt: "2027-09-01" }), evidence({ url: "https://example.com/b", title: "B", expiresAt: "2027-04-20" }), evidence({ url: "https://example.com/c", title: "C", expiresAt: "2027-10-10" })));
    expect((await accept(kind, revision, [true, false, true])).status).toBe(200);
    // Evidence a person adds by hand later, expiring sooner, doesn't drive the timing either.
    const data = { url: "https://example.com/hand", title: "By hand", collectedAt: d("2026-12-02"), expiresAt: d("2027-02-01") };
    if (kind === "system") await prisma.evidenceItem.create({ data: { ...data, kind: "LINK", controlAssessmentId: target.targetId } });
    else await prisma.organizationEvidenceItem.create({ data: { ...data, organizationControlImplementationId: target.targetId } });

    expect(await openDueEvidenceRenewals(at("2027-07-30"), { setupIds: [target.setupId] })).toMatchObject({ opened: 0 }); // 32 days before 1 Sep
    expect(await openDueEvidenceRenewals(at("2027-08-02"), { setupIds: [target.setupId] })).toMatchObject({ opened: 1 }); // 30 days before 1 Sep
    const next = await prisma.evidenceRenewalRequest.findFirstOrThrow({ where: { setupId: target.setupId, state: "OPEN" } });
    expect(next.dueDate).toEqual(d("2027-09-01"));
  });

  const ctlOf = (k: Kind) => (k === "system" ? controlId : orgControlId);
  const setValidity = (months: number | null) => prisma.control.update({ where: { id: ctlOf(kind) }, data: { evidenceValidityMonths: months } });

  it("counts an attestation alone from the day it was checked plus the Control's validity period, and opens the next request 30 days before", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { allowAttestationOnly: true });
    const revision = await submitAs(kind, target, { items: [], attestation: { checked: "Checked", checkedOn: "2026-12-10" } } as never);
    expect((await accept(kind, revision)).status).toBe(200);
    expect(await openDueEvidenceRenewals(at("2027-11-09"), { setupIds: [target.setupId] })).toMatchObject({ opened: 0 }); // 31 days before 10 Dec 2027
    expect(await openDueEvidenceRenewals(at("2027-11-10"), { setupIds: [target.setupId] })).toMatchObject({ opened: 1, failed: 0 });
    const next = await prisma.evidenceRenewalRequest.findFirstOrThrow({ where: { setupId: target.setupId, state: "OPEN" } });
    expect(next.dueDate).toEqual(d("2027-12-10"));
    expect((await view(kind, users.cm)).problems).not.toContain("NO_NEXT_DUE_DATE");
  });

  it("falls back to the same rule for required items without an expiry of their own; an item with an expiry still wins", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { allowAttestationOnly: true });
    const body = { items: [evidence({ collectedAt: "2026-11-01" })], attestation: { checked: "Checked", checkedOn: "2026-12-10" } };
    const revision = await submitAs(kind, target, body as never);
    expect((await accept(kind, revision)).status).toBe(200);
    await openDueEvidenceRenewals(at("2027-11-20"), { setupIds: [target.setupId] });
    expect((await prisma.evidenceRenewalRequest.findFirstOrThrow({ where: { setupId: target.setupId, state: "OPEN" } })).dueDate).toEqual(d("2027-12-10"));

    const other = await makeTarget(kind, { allowAttestationOnly: true });
    const withExpiry = await submitAs(kind, other, { items: [evidence({ expiresAt: "2027-06-01" })], attestation: { checked: "Checked", checkedOn: "2026-12-10" } } as never);
    expect((await accept(kind, withExpiry)).status).toBe(200);
    await openDueEvidenceRenewals(at("2027-05-10"), { setupIds: [other.setupId] });
    expect((await prisma.evidenceRenewalRequest.findFirstOrThrow({ where: { setupId: other.setupId, state: "OPEN" } })).dueDate).toEqual(d("2027-06-01"));
  });

  it("sets no due date when the Control has no validity period: the job skips it without error, and Compliance Managers are told on the card and in the queue", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { allowAttestationOnly: true });
    await setValidity(null);
    try {
      const revision = await submitAs(kind, target, { items: [], attestation: { checked: "Checked", checkedOn: "2026-12-10" } } as never);
      expect((await accept(kind, revision)).status).toBe(200);
      expect(await openDueEvidenceRenewals(at("2035-01-01"), { setupIds: [target.setupId] })).toMatchObject({ opened: 0, failed: 0 });
      expect(await prisma.evidenceRenewalRequest.count({ where: { setupId: target.setupId } })).toBe(1);

      expect((await view(kind, users.cm)).problems).toContain("NO_NEXT_DUE_DATE");
      expect((await view(kind, users.admin)).problems).not.toContain("NO_NEXT_DUE_DATE"); // Compliance Managers only
      expect((await view(kind, users[ownerKey(kind)])).problems).not.toContain("NO_NEXT_DUE_DATE"); // for those who manage renewal only
      const mine = (rows: Awaited<ReturnType<typeof loadRenewalQueue>>) => rows.filter((row) => row.controlCode === (kind === "system" ? `RV-${SUFFIX}` : `RVO-${SUFFIX}`) && !row.where.includes("Closed")); // a request paused on the closed System is #579's
      expect(mine(await loadRenewalQueue({ id: users.cm, role: "COMPLIANCE_MANAGER" }, at("2027-01-01")))).toMatchObject([
        { lane: "CANT_SCHEDULE", state: null, note: "Can't schedule the next renewal: the Control has no Evidence validity period" },
      ]);
      expect(mine(await loadRenewalQueue({ id: users[ownerKey(kind)], role: "SYSTEM_OWNER" }, at("2027-01-01")))).toEqual([]);

      // Giving the Control a validity period makes it schedulable again, and the flag goes.
      await setValidity(12);
      expect((await view(kind, users.cm)).problems).not.toContain("NO_NEXT_DUE_DATE");
      expect(await openDueEvidenceRenewals(at("2027-11-20"), { setupIds: [target.setupId] })).toMatchObject({ opened: 1 });
    } finally {
      await setValidity(12);
    }
  });

  it("moves a cadence on from the original due date after acceptance, with no catch-up request", async () => {
    await resetPeople();
    const target = await makeTarget(kind, { mode: "CADENCE", due: "2027-01-31", allowAttestationOnly: true });
    const revision = await submitAs(kind, target, { items: [], attestation: { checked: "Checked", checkedOn: "2026-12-10" } } as never);
    expect((await accept(kind, revision)).status).toBe(200);
    const history = await prisma.evidenceRenewalHistory.findFirstOrThrow({ where: { setupId: target.setupId, kind: "REQUEST_ACCEPTED" } });
    expect(history.detail).toContain("the next is due 30 Apr 2027");
  });
});

describe("the tasks and the queue of renewals (#578)", { timeout: 60_000 }, () => {
  const rowsFor = async (userId: string, role: UserRole, now: Date) =>
    (await getEvidenceRenewalTasks({ id: userId, role }, now)).filter((row) => row.title.includes(`RV-${SUFFIX}`) || row.title.includes(`RVO-${SUFFIX}`));

  it("gives the owner due and returned work and the reviewer Awaiting review work, all with the original due date", async () => {
    await resetPeople();
    for (const kind of ["system", "organization"] as const) {
      const target = await makeTarget(kind, { due: "2027-03-31" });
      const owner = users[ownerKey(kind)];
      const now = at("2027-04-10"); // after the due date
      expect(await rowsFor(owner, "SYSTEM_OWNER", now)).toMatchObject([{ status: "Evidence renewal due", subtitle: expect.stringContaining("31 Mar 2027") }]);
      expect(await rowsFor(users.cm, "COMPLIANCE_MANAGER", now)).toEqual([]);

      await submitAs(kind, target);
      expect(await rowsFor(owner, "SYSTEM_OWNER", now)).toEqual([]);
      const reviewerRows = await rowsFor(users.cm, "COMPLIANCE_MANAGER", now);
      expect(reviewerRows).toMatchObject([{ kind: "Evidence renewal", status: "Evidence renewal awaiting review", tone: "danger", subtitle: expect.stringMatching(/due 31 Mar 2027 · Overdue/) }]);
      expect(await rowsFor(users.cm2, "COMPLIANCE_MANAGER", now)).toEqual([]);

      expect((await ret(kind, "Redo", users.cm)).status).toBe(200);
      expect(await rowsFor(users.cm, "COMPLIANCE_MANAGER", now)).toEqual([]);
      expect(await rowsFor(owner, "SYSTEM_OWNER", now)).toMatchObject([{ status: "Evidence renewal returned", subtitle: expect.stringContaining("due 31 Mar 2027 · Overdue") }]);
    }
  });

  it("gives the reviewer no Awaiting review row while they are unavailable: the reassignment row says why", async () => {
    await resetPeople();
    const target = await makeTarget("system");
    await submitAs("system", target);
    await prisma.user.update({ where: { id: users.cm }, data: { role: "RISK_OWNER" } });
    expect(await rowsFor(users.cm, "RISK_OWNER", at("2027-03-01"))).toEqual([]);
    await resetPeople();
  });

  it("lists the queue in lanes, all of it for a Compliance Manager, only their own targets for an owner, and nothing for a bystander", async () => {
    await resetPeople();
    const mine = (rows: Awaited<ReturnType<typeof loadRenewalQueue>>) => rows.filter((row) => (row.controlCode === `RV-${SUFFIX}` || row.controlCode === `RVO-${SUFFIX}`) && !row.where.includes("Closed")); // a request paused on the closed System is #579's
    const system = await makeTarget("system", { due: "2027-03-31" });
    const organization = await makeTarget("organization", { due: "2027-06-30" });
    const now = at("2027-04-10");
    const lanes = async (userId: string, role: UserRole) => mine(await loadRenewalQueue({ id: userId, role }, now)).map((row) => [row.targetKind, row.lane]);

    expect(await lanes(users.cm, "COMPLIANCE_MANAGER")).toEqual([["SYSTEM", "OVERDUE"], ["ORGANIZATION", "DUE_SOON"]]);
    expect(await lanes(users.owner, "SYSTEM_OWNER")).toEqual([["SYSTEM", "OVERDUE"]]);
    expect(await lanes(users.ctlOwner, "SYSTEM_OWNER")).toEqual([["ORGANIZATION", "DUE_SOON"]]);
    expect(await lanes(users.other, "SYSTEM_OWNER")).toEqual([]);

    await submitAs("system", system);
    expect(await lanes(users.cm, "COMPLIANCE_MANAGER")).toEqual([["SYSTEM", "AWAITING_REVIEW"], ["ORGANIZATION", "DUE_SOON"]]);
    expect((await ret("system", "Redo", users.cm)).status).toBe(200);
    expect(await lanes(users.owner, "SYSTEM_OWNER")).toEqual([["SYSTEM", "RETURNED"]]);
    const row = mine(await loadRenewalQueue({ id: users.cm, role: "COMPLIANCE_MANAGER" }, now))[0];
    expect(row).toMatchObject({ dueDate: "2027-03-31", overdue: true, reviewer: "Test 578 cm", endpoint: `/api/systems/${systemId}/assessments/${controlId}/renewal` });

    // A disabled setup and a closed System are not in the queue; an accepted request leaves it.
    await prisma.evidenceRenewalSetup.update({ where: { id: organization.setupId }, data: { enabled: false } });
    await prisma.evidenceRenewalRequest.update({ where: { id: system.requestId }, data: { state: "ACCEPTED", acceptedAt: new Date() } });
    expect(await lanes(users.cm, "COMPLIANCE_MANAGER")).toEqual([]);
  });
});

describe("submission and review change nothing else (#578)", { timeout: 60_000 }, () => {
  it("leaves statuses, Requirement scoring, gates, Review Steps, audits and Change Events as they were, for both accept outcomes and a return", async () => {
    await resetPeople();
    const snap = async () => {
      const system = await prisma.system.findUniqueOrThrow({ where: { id: systemId }, include: { deploymentFacets: { select: { id: true } }, frameworkScopes: { select: { id: true } } } });
      const rows = await getSystemAssessments(system as never);
      const assessment = await prisma.controlAssessment.findFirst({ where: { systemId, controlId } });
      return {
        rows: rows.filter((r) => r.control.id === controlId).map((r) => ({ id: r.control.id, status: r.assessment?.status ?? null, effective: (r as { effectiveStatus?: unknown }).effectiveStatus ?? null })),
        assessment: assessment && { status: assessment.status, assessedById: assessment.assessedById, notes: assessment.notes, updatedAt: assessment.updatedAt },
        system: { status: system.status, stage: system.evaluationStage, closedAt: system.evaluationClosedAt, updatedAt: system.updatedAt },
        rounds: await prisma.reviewRound.count({ where: { systemId } }),
        approvals: await prisma.approval.count({ where: { systemId } }),
        gates: await prisma.gateDecision.count({ where: { systemId } }),
        checkUps: await prisma.checkUp.count({ where: { systemId } }),
        changeEvents: await prisma.changeEvent.count({ where: { systemId } }),
        statusChanges: await prisma.statusChange.count({ where: { systemId } }),
        audits: await prisma.internalAudit.count({ where: { createdById: { in: Object.values(users) } } }),
        orgStatuses: await prisma.organizationControlImplementation.findMany({ where: { controlId: orgControlId }, select: { status: true, description: true, updatedAt: true } }),
        orgEvents: await prisma.changeEvent.count({ where: { systemId: null, actorId: { in: Object.values(users) } } }),
      };
    };
    const system = await makeTarget("system", { allowAttestationOnly: true });
    const organization = await makeTarget("organization", { allowAttestationOnly: true });
    await prisma.controlAssessment.update({ where: { id: system.targetId }, data: { status: "FULFILLED", assessedById: users.owner } });
    await prisma.organizationControlImplementation.update({ where: { id: organization.targetId }, data: { status: "FULFILLED", description: "Done" } });
    const before = await snap();
    for (const kind of ["system", "organization"] as const) {
      const target = kind === "system" ? system : organization;
      const first = await submitAs(kind, target);
      expect((await ret(kind, "Redo", users.cm)).status).toBe(200);
      const second = await submitAs(kind, target);
      expect(second.number).toBe(2);
      expect((await accept(kind, second)).status).toBe(200);
      expect(first.number).toBe(1);
      // The next request: an attestation alone this time.
      await prisma.evidenceRenewalRequest.create({ data: { setupId: target.setupId, dueDate: d("2028-03-31") } });
      expect((await call(kind, "SUBMIT", users[ownerKey(kind)], { items: [], attestation: { checked: "Checked", checkedOn: "2026-12-10" } })).status).toBe(200);
      const attested = await prisma.evidenceRenewalRevision.findFirstOrThrow({ where: { request: { setupId: target.setupId, state: "AWAITING_REVIEW" } }, include: { items: true } });
      expect((await accept(kind, attested)).status).toBe(200);
    }
    expect(await snap()).toEqual(before);
    expect(before.rows.find((r) => r.id === controlId)?.status).toBe("FULFILLED");
  });
});
