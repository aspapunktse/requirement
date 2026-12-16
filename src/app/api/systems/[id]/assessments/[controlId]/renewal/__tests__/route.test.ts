// @vitest-environment node
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import type { UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { cleanupFixtureRequirements, mapControlsToBase } from "@/test/framework-fixtures";
import { patchSystemClassification, requestAs } from "@/test/provider-fixtures";
import { getEvidenceRenewalTasks } from "@/lib/evidence-renewal-tasks";
import { getSystemAssessments } from "@/lib/control-assessments";
import { GET, PUT } from "../route";
import { POST as DISABLE } from "../disable/route";
import { POST as REASSIGN } from "../reassign/route";
import { GET as ORG_GET, PUT as ORG_PUT } from "@/app/api/organization/controls/[controlId]/renewal/route";
import { POST as ORG_DISABLE } from "@/app/api/organization/controls/[controlId]/renewal/disable/route";
import { POST as ORG_REASSIGN } from "@/app/api/organization/controls/[controlId]/renewal/reassign/route";

/**
 * Evidence renewal setup (#576), both target kinds: a System's Control Assessment and an Organization Control Implementation.
 * Who may, the reviewer rules, the history, the derived owner and the tasks. Own fixtures (CI's DB is not seeded), removed in
 * `afterAll`. A refused request asserts that nothing changed.
 */
const suffix = `${process.pid}-${Date.now()}`;
const KEYS = ["cm", "cm2", "cm3", "cmOwner", "admin", "owner", "riskOwner", "auditor", "ctlOwner"] as const;
type Key = (typeof KEYS)[number];
const ROLE: Record<Key, UserRole> = {
  cm: "COMPLIANCE_MANAGER",
  cm2: "COMPLIANCE_MANAGER",
  cm3: "COMPLIANCE_MANAGER",
  cmOwner: "COMPLIANCE_MANAGER",
  admin: "ADMIN",
  owner: "SYSTEM_OWNER",
  riskOwner: "RISK_OWNER",
  auditor: "INTERNAL_AUDITOR",
  ctlOwner: "SYSTEM_OWNER",
};
const users = {} as Record<Key, string>;
let facetId: string;
let systemId: string; // owned by `owner`
let ownedByCmSystemId: string; // owned by `cmOwner`
let closedSystemId: string;
let controlId: string; // PER_SYSTEM, applies to the Systems
let orgControlId: string; // ORGANIZATIONAL, owned by `ctlOwner`
let ownerlessOrgControlId: string;
let perSystemOnlyId: string;

beforeAll(async () => {
  for (const key of KEYS) users[key] = (await prisma.user.create({ data: { email: `test-rn-${key}-${suffix}@example.com`, name: `Test Rn ${key}`, role: ROLE[key] } })).id;
  facetId = (await prisma.deploymentFacet.create({ data: { name: `Test Rn Facet ${suffix}` } })).id;
  const mk = async (name: string, ownerId: string, extra: object = {}) =>
    (await prisma.system.create({ data: { name: `Test Rn ${name} ${suffix}`, ownerId, status: "DRAFT", deploymentFacets: { connect: [{ id: facetId }] }, ...extra } })).id;
  systemId = await mk("System", users.owner);
  ownedByCmSystemId = await mk("CmOwned", users.cmOwner);
  closedSystemId = await mk("Closed", users.owner, { status: "REJECTED", evaluationClosedAt: new Date() });
  controlId = (
    await prisma.control.create({ data: { code: `RN-${suffix}`, title: "Renewal Control", description: "d", category: "Security", applicability: "PER_SYSTEM", deploymentFacets: { connect: [{ id: facetId }] } } })
  ).id;
  perSystemOnlyId = controlId;
  await mapControlsToBase([controlId]);
  orgControlId = (await prisma.control.create({ data: { code: `RNO-${suffix}`, title: "Org Control", description: "d", category: "Governance", applicability: "ORGANIZATIONAL", ownerId: users.ctlOwner } })).id;
  ownerlessOrgControlId = (await prisma.control.create({ data: { code: `RNN-${suffix}`, title: "Ownerless Org Control", description: "d", category: "Governance", applicability: "ORGANIZATIONAL" } })).id;
});

afterAll(async () => {
  await cleanupFixtureRequirements(); // before the Controls
  const ids = [systemId, ownedByCmSystemId, closedSystemId];
  await prisma.evidenceRenewalSetup.deleteMany({ where: { OR: [{ controlAssessment: { systemId: { in: ids } } }, { implementation: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } }] } });
  await prisma.controlAssessment.deleteMany({ where: { systemId: { in: ids } } });
  await prisma.system.deleteMany({ where: { id: { in: ids } } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } });
  await prisma.control.deleteMany({ where: { id: { in: [controlId, orgControlId, ownerlessOrgControlId] } } });
  await prisma.deploymentFacet.deleteMany({ where: { id: facetId } });
  await prisma.user.deleteMany({ where: { id: { in: Object.values(users) } } });
});

type Kind = "system" | "organization";
const TARGETS: { kind: Kind; label: string }[] = [
  { kind: "system", label: "a System's Control Assessment" },
  { kind: "organization", label: "an Organization Control Implementation" },
];
const urlOf = (kind: Kind, sid = systemId, cid = controlId, orgId = orgControlId) =>
  kind === "system" ? `/api/systems/${sid}/assessments/${cid}/renewal` : `/api/organization/controls/${orgId}/renewal`;
const ctxOf = (kind: Kind, sid = systemId, cid = controlId, orgId = orgControlId) =>
  ({ params: Promise.resolve(kind === "system" ? { id: sid, controlId: cid } : { controlId: orgId }) }) as never;
const call = (kind: Kind, verb: "GET" | "PUT" | "DISABLE" | "REASSIGN", userId: string | null, body?: unknown, ids: { sid?: string; cid?: string; orgId?: string } = {}) => {
  const url = urlOf(kind, ids.sid, ids.cid, ids.orgId) + (verb === "DISABLE" ? "/disable" : verb === "REASSIGN" ? "/reassign" : "");
  const handler = { system: { GET, PUT, DISABLE, REASSIGN }, organization: { GET: ORG_GET, PUT: ORG_PUT, DISABLE: ORG_DISABLE, REASSIGN: ORG_REASSIGN } }[kind][verb];
  const method = verb === "GET" ? "GET" : verb === "PUT" ? "PUT" : "POST";
  return handler(requestAs(url, userId, method, body), ctxOf(kind, ids.sid, ids.cid, ids.orgId));
};
const setup = (reviewerId: string, over: object = {}) => ({ reviewerId, mode: "EXPIRY", firstDueDate: "2027-03-01", allowAttestationOnly: false, ...over });

const targetWhere = (kind: Kind, sid = systemId, orgId = orgControlId) =>
  kind === "system" ? { controlAssessment: { systemId: sid, controlId } } : { implementation: { controlId: orgId } };
const setupRow = (kind: Kind, sid = systemId, orgId = orgControlId) => prisma.evidenceRenewalSetup.findFirst({ where: targetWhere(kind, sid, orgId), include: { history: { orderBy: { createdAt: "asc" } } } });
const snapshot = async () => ({
  setups: await prisma.evidenceRenewalSetup.count({ where: { OR: [{ controlAssessment: { systemId: { in: [systemId, ownedByCmSystemId, closedSystemId] } } }, { implementation: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } }] } }),
  history: await prisma.evidenceRenewalHistory.count({ where: { setup: { OR: [{ controlAssessment: { systemId: { in: [systemId, ownedByCmSystemId, closedSystemId] } } }, { implementation: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } }] } } }),
  assessments: await prisma.controlAssessment.count({ where: { systemId: { in: [systemId, ownedByCmSystemId, closedSystemId] } } }),
  implementations: await prisma.organizationControlImplementation.count({ where: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } }),
});
async function reset() {
  await prisma.evidenceRenewalSetup.deleteMany({ where: { OR: [{ controlAssessment: { systemId: { in: [systemId, ownedByCmSystemId, closedSystemId] } } }, { implementation: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } }] } });
  await prisma.controlAssessment.deleteMany({ where: { systemId: { in: [systemId, ownedByCmSystemId, closedSystemId] } } });
  await prisma.organizationControlImplementation.deleteMany({ where: { controlId: { in: [orgControlId, ownerlessOrgControlId] } } });
  await prisma.user.updateMany({ where: { id: { in: Object.values(users) } }, data: { deactivatedAt: null } });
  await prisma.user.update({ where: { id: users.cm3 }, data: { role: "COMPLIANCE_MANAGER" } });
}

describe.each(TARGETS)("Evidence renewal setup on $label", ({ kind }) => {
  it("enables renewal, creating the untouched target, and records ENABLED in the history", async () => {
    await reset();
    const response = await call(kind, "PUT", users.cm, setup(users.cm2, { reason: "Quarterly attestation" }));
    expect(response.status).toBe(200);
    const row = await setupRow(kind);
    expect(row).toMatchObject({ enabled: true, reviewerId: users.cm2, mode: "EXPIRY", cadenceMonths: null, allowAttestationOnly: false });
    expect(row?.firstDueDate.toISOString().slice(0, 10)).toBe("2027-03-01");
    expect(row?.history.map((h) => [h.kind, h.actorId, h.reason])).toEqual([["ENABLED", users.cm, "Quarterly attestation"]]);
    if (kind === "system") expect(await prisma.controlAssessment.findFirst({ where: { systemId, controlId } })).toMatchObject({ status: "NOT_STARTED", assessedById: null });
    else expect(await prisma.organizationControlImplementation.findUnique({ where: { controlId: orgControlId } })).toMatchObject({ status: "NOT_STARTED" });
  });

  it("edits the setup (cadence, attestation), refuses an identical edit with 409 and a reviewer change with 400", async () => {
    await reset();
    await call(kind, "PUT", users.cm, setup(users.cm2));
    const edit = await call(kind, "PUT", users.cm, setup(users.cm2, { mode: "CADENCE", cadenceMonths: 6, allowAttestationOnly: true }));
    expect(edit.status).toBe(200);
    expect(await setupRow(kind)).toMatchObject({ mode: "CADENCE", cadenceMonths: 6, allowAttestationOnly: true });
    const before = await snapshot();
    expect((await call(kind, "PUT", users.cm, setup(users.cm2, { mode: "CADENCE", cadenceMonths: 6, allowAttestationOnly: true }))).status).toBe(409);
    expect((await call(kind, "PUT", users.cm, setup(users.cm3, { mode: "CADENCE", cadenceMonths: 6, allowAttestationOnly: true }))).status).toBe(400);
    expect(await snapshot()).toEqual(before);
    expect((await setupRow(kind))?.history.map((h) => h.kind)).toEqual(["ENABLED", "UPDATED"]);
  });

  it("disables with a reason, re-enables, and refuses a second disable or a disable without a reason", async () => {
    await reset();
    await call(kind, "PUT", users.cm, setup(users.cm2));
    const before = await snapshot();
    expect((await call(kind, "DISABLE", users.cm, {})).status).toBe(400);
    expect((await call(kind, "DISABLE", users.cm, { reason: "   " })).status).toBe(400);
    expect(await snapshot()).toEqual(before);
    expect((await call(kind, "DISABLE", users.cm, { reason: "Control retired" })).status).toBe(200);
    expect((await setupRow(kind))?.enabled).toBe(false);
    expect((await call(kind, "DISABLE", users.cm, { reason: "Again" })).status).toBe(409);
    expect((await call(kind, "PUT", users.cm, setup(users.cm2))).status).toBe(200);
    const row = await setupRow(kind);
    expect(row?.enabled).toBe(true);
    expect(row?.history.map((h) => h.kind)).toEqual(["ENABLED", "DISABLED", "RE_ENABLED"]);
    expect(row?.history[1].reason).toBe("Control retired");
  });

  it("reassigns the reviewer with a reason and records it; refuses no reason, the same person, a non-Compliance Manager and a missing setup", async () => {
    await reset();
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.cm3, reason: "x" })).status).toBe(404);
    await call(kind, "PUT", users.cm, setup(users.cm2));
    const before = await snapshot();
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.cm3 })).status).toBe(400);
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.cm2, reason: "same" })).status).toBe(409);
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.owner, reason: "not a CM" })).status).toBe(400);
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: "nobody", reason: "unknown" })).status).toBe(400);
    expect(await snapshot()).toEqual(before);
    expect((await setupRow(kind))?.reviewerId).toBe(users.cm2);
    expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.cm3, reason: "Cm2 is on leave" })).status).toBe(200);
    const row = await setupRow(kind);
    expect(row?.reviewerId).toBe(users.cm3);
    expect(row?.history.at(-1)).toMatchObject({ kind: "REASSIGNED", actorId: users.cm, reason: "Cm2 is on leave" });
  });

  it("refuses a deactivated reviewer and a demoted one", async () => {
    await reset();
    await prisma.user.update({ where: { id: users.cm3 }, data: { deactivatedAt: new Date() } });
    const before = await snapshot();
    expect((await call(kind, "PUT", users.cm, setup(users.cm3))).status).toBe(400);
    await prisma.user.update({ where: { id: users.cm3 }, data: { deactivatedAt: null, role: "VIEWER" } });
    expect((await call(kind, "PUT", users.cm, setup(users.cm3))).status).toBe(400);
    expect(await snapshot()).toEqual(before);
  });

  it("refuses everyone but a Compliance Manager (403, 401 signed out) and changes nothing", async () => {
    await reset();
    await call(kind, "PUT", users.cm, setup(users.cm2));
    const before = await snapshot();
    // Someone who can see the target gets 403; a System a role can't see (a Draft of someone else's) is 404 for them, as everywhere.
    const allowed = (who: string) => (kind === "system" && ![users.admin, users.owner].includes(who) ? [403, 404] : [403]);
    for (const who of [users.admin, users.owner, users.riskOwner, users.auditor, users.ctlOwner]) {
      expect(allowed(who)).toContain((await call(kind, "PUT", who, setup(users.cm3))).status);
      expect(allowed(who)).toContain((await call(kind, "DISABLE", who, { reason: "no" })).status);
      expect(allowed(who)).toContain((await call(kind, "REASSIGN", who, { reviewerId: users.cm3, reason: "no" })).status);
    }
    expect((await call(kind, "PUT", users.admin, setup(users.cm3))).status).toBe(403);
    expect((await call(kind, "PUT", null, setup(users.cm3))).status).toBe(401);
    expect((await call(kind, "GET", null)).status).toBe(401);
    expect(await snapshot()).toEqual(before);
    expect((await setupRow(kind))).toMatchObject({ enabled: true, reviewerId: users.cm2 });
  });

  it("refuses bad bodies with 400 and creates nothing (not even the target)", async () => {
    await reset();
    const before = await snapshot();
    for (const body of [
      {},
      setup(users.cm2, { mode: "CADENCE" }),
      setup(users.cm2, { mode: "CADENCE", cadenceMonths: 0 }),
      setup(users.cm2, { mode: "EXPIRY", cadenceMonths: 6 }),
      setup(users.cm2, { firstDueDate: "next week" }),
      setup(users.cm2, { extra: true }),
      setup(users.cm2, { allowAttestationOnly: "yes" }),
    ]) {
      expect((await call(kind, "PUT", users.cm, body)).status).toBe(400);
    }
    expect(await snapshot()).toEqual(before);
    expect(await setupRow(kind)).toBeNull();
  });

  it("refuses a reviewer who is the target's owner, creating nothing", async () => {
    await reset();
    const before = await snapshot();
    const ids = kind === "system" ? { sid: ownedByCmSystemId } : {};
    // The owner of the System (a Compliance Manager) / of the Control: for the org target make a Compliance Manager the Control Owner.
    if (kind === "organization") await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.cmOwner } });
    try {
      const response = await call(kind, "PUT", users.cm, setup(users.cmOwner), ids);
      expect(response.status).toBe(400);
      expect((await response.json()).error).toMatch(/owner/i);
      expect(await snapshot()).toEqual(before);
    } finally {
      if (kind === "organization") await prisma.control.update({ where: { id: orgControlId }, data: { ownerId: users.ctlOwner } });
    }
  });

  it("answers 404 for a target that doesn't exist or doesn't apply", async () => {
    await reset();
    const before = await snapshot();
    const bad = kind === "system" ? { sid: "no-such-system" } : { orgId: perSystemOnlyId };
    expect((await call(kind, "PUT", users.cm, setup(users.cm2), bad)).status).toBe(404);
    expect((await call(kind, "GET", users.cm, undefined, bad)).status).toBe(404);
    if (kind === "system") expect((await call(kind, "PUT", users.cm, setup(users.cm2), { cid: "no-such-control" })).status).toBe(404);
    expect(await snapshot()).toEqual(before);
  });

  it("GET shows the setup to anyone who can see it, the history only to a Compliance Manager or an Admin", async () => {
    await reset();
    await call(kind, "PUT", users.cm, setup(users.cm2));
    const asCm = await (await call(kind, "GET", users.cm)).json();
    expect(asCm).toMatchObject({ canManage: true, setup: { enabled: true, reviewer: { id: users.cm2 } }, problems: [] });
    expect(asCm.history).toHaveLength(1);
    expect(asCm.reviewers.map((r: { id: string }) => r.id)).toContain(users.cm3);
    const asAdmin = await (await call(kind, "GET", users.admin)).json();
    expect(asAdmin.canManage).toBe(false);
    expect(asAdmin.history).toHaveLength(1);
    expect(asAdmin.reviewers).toEqual([]);
    const asOwner = await call(kind, "GET", kind === "system" ? users.owner : users.ctlOwner);
    if (asOwner.status === 200) {
      const body = await asOwner.json();
      expect(body).toMatchObject({ canManage: false, history: [], reviewers: [] });
      expect(body.setup.reviewer.id).toBe(users.cm2);
    }
  });
});

describe("owner is derived, never stored", () => {
  it("follows a System's owner when it changes and reports a missing or deactivated Control Owner", async () => {
    await reset();
    await call("system", "PUT", users.cm, setup(users.cm2));
    expect((await (await call("system", "GET", users.cm)).json()).owner).toMatchObject({ id: users.owner });
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.cmOwner } });
    try {
      expect((await (await call("system", "GET", users.cm)).json()).owner).toMatchObject({ id: users.cmOwner });
      // Handed to the reviewer: now a reviewer conflict.
      await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.cm2 } });
      expect((await (await call("system", "GET", users.cm)).json()).problems).toEqual(["REVIEWER_IS_OWNER"]);
    } finally {
      await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.owner } });
    }
    await call("organization", "PUT", users.cm, setup(users.cm2), {});
    expect((await (await call("organization", "GET", users.cm)).json()).owner).toMatchObject({ id: users.ctlOwner });
    await call("organization", "PUT", users.cm, setup(users.cm2), { orgId: ownerlessOrgControlId });
    const ownerless = await (await call("organization", "GET", users.cm, undefined, { orgId: ownerlessOrgControlId })).json();
    expect(ownerless).toMatchObject({ owner: null, problems: ["OWNER_MISSING"] });
  });
});

describe("Evidence renewal tasks", () => {
  const mine = async (userId: string) => {
    const user = await prisma.user.findUniqueOrThrow({ where: { id: userId } });
    return (await getEvidenceRenewalTasks(user)).filter((row) => row.id.includes(systemId) || row.id.includes(ownedByCmSystemId) || row.id.includes(closedSystemId) || row.id.includes(orgControlId) || row.id.includes(ownerlessOrgControlId));
  };

  it("gives no task for a healthy setup", async () => {
    await reset();
    await call("system", "PUT", users.cm, setup(users.cm2));
    await call("organization", "PUT", users.cm, setup(users.cm2));
    expect(await mine(users.cm)).toEqual([]);
  });

  it("gives every Compliance Manager, and nobody else, a task for a missing Control Owner", async () => {
    await reset();
    await call("organization", "PUT", users.cm, setup(users.cm2), { orgId: ownerlessOrgControlId });
    for (const who of [users.cm, users.cm2, users.cm3]) {
      expect(await mine(who)).toMatchObject([{ status: "Evidence renewal needs an owner", href: `/organization/controls#control-${ownerlessOrgControlId}/renewal` }]);
    }
    for (const who of [users.admin, users.owner, users.riskOwner]) expect(await mine(who)).toEqual([]);
  });

  it("gives a reassignment task when the reviewer is deactivated, demoted or becomes the owner, and clears it on reassignment", async () => {
    await reset();
    await call("system", "PUT", users.cm, setup(users.cm3));
    await prisma.user.update({ where: { id: users.cm3 }, data: { deactivatedAt: new Date() } });
    expect(await mine(users.cm)).toMatchObject([{ status: "Reassign Evidence renewal reviewer" }]);
    expect(await mine(users.cm2)).toHaveLength(1);
    expect((await call("system", "REASSIGN", users.cm, { reviewerId: users.cm2, reason: "Cm3 left" })).status).toBe(200);
    expect(await mine(users.cm)).toEqual([]);

    await prisma.user.update({ where: { id: users.cm2 }, data: { role: "VIEWER" } });
    try {
      expect(await mine(users.cm)).toMatchObject([{ status: "Reassign Evidence renewal reviewer" }]);
    } finally {
      await prisma.user.update({ where: { id: users.cm2 }, data: { role: "COMPLIANCE_MANAGER" } });
    }
    expect(await mine(users.cm)).toEqual([]);
    await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.cm2 } });
    try {
      expect(await mine(users.cm)).toMatchObject([{ status: "Reassign Evidence renewal reviewer" }]);
    } finally {
      await prisma.system.update({ where: { id: systemId }, data: { ownerId: users.owner } });
    }
  });

  it("gives no task for a disabled setup or one on a closed System", async () => {
    await reset();
    await call("organization", "PUT", users.cm, setup(users.cm2), { orgId: ownerlessOrgControlId });
    expect(await mine(users.cm)).toHaveLength(1);
    await call("organization", "DISABLE", users.cm, { reason: "Retired" }, { orgId: ownerlessOrgControlId });
    expect(await mine(users.cm)).toEqual([]);

    // A setup on a System that is closed afterwards: a conflict that nobody can act on.
    await call("system", "PUT", users.cm, setup(users.cm3));
    await prisma.controlAssessment.updateMany({ where: { systemId }, data: {} });
    await prisma.system.update({ where: { id: systemId }, data: { evaluationClosedAt: new Date() } });
    await prisma.user.update({ where: { id: users.cm3 }, data: { deactivatedAt: new Date() } });
    try {
      expect(await mine(users.cm)).toEqual([]);
    } finally {
      await prisma.system.update({ where: { id: systemId }, data: { evaluationClosedAt: null } });
    }
  });
});

describe("a closed System is read-only (ADR 0015)", () => {
  it("refuses every write with 409, nothing changes, and the view is not manageable", async () => {
    await reset();
    const before = await snapshot();
    const ids = { sid: closedSystemId };
    expect((await call("system", "PUT", users.cm, setup(users.cm2), ids)).status).toBe(409);
    expect((await call("system", "DISABLE", users.cm, { reason: "r" }, ids)).status).toBe(409);
    expect((await call("system", "REASSIGN", users.cm, { reviewerId: users.cm2, reason: "r" }, ids)).status).toBe(409);
    expect(await snapshot()).toEqual(before);
    const view = await (await call("system", "GET", users.cm, undefined, ids)).json();
    expect(view.canManage).toBe(false);
    expect(view.readOnlyReason).toBeTruthy();
  });
});

describe("renewal setup changes nothing else", () => {
  it("enabling, reassigning and disabling leave statuses, Requirement scoring, reviews, audits and Change Events as they were", async () => {
    await reset();
    const snap = async () => {
      const system = await prisma.system.findUniqueOrThrow({ where: { id: systemId }, include: { deploymentFacets: { select: { id: true } }, frameworkScopes: { select: { id: true } } } });
      const rows = await getSystemAssessments(system as never);
      return {
        rows: rows.filter((r) => r.control.id === controlId).map((r) => ({ id: r.control.id, status: r.assessment?.status ?? null, effective: (r as { effectiveStatus?: unknown }).effectiveStatus ?? null })),
        system: { status: system.status, stage: system.evaluationStage, closedAt: system.evaluationClosedAt },
        rounds: await prisma.reviewRound.count({ where: { systemId } }),
        approvals: await prisma.approval.count({ where: { systemId } }),
        gates: await prisma.gateDecision.count({ where: { systemId } }),
        checkUps: await prisma.checkUp.count({ where: { systemId } }),
        changeEvents: await prisma.changeEvent.count({ where: { OR: [{ systemId }, { systemId: null, actorId: { in: Object.values(users) } }] } }),
        statusChanges: await prisma.statusChange.count({ where: { systemId } }),
        orgStatuses: await prisma.organizationControlImplementation.findMany({ where: { controlId: orgControlId }, select: { status: true } }),
      };
    };
    // A System Assessment that already has a status and a Control Owner implementation set by a person.
    await prisma.controlAssessment.create({ data: { systemId, controlId, status: "FULFILLED", assessedById: users.owner } });
    await prisma.organizationControlImplementation.create({ data: { controlId: orgControlId, status: "FULFILLED", description: "Done" } });
    const before = await snap();
    for (const kind of ["system", "organization"] as const) {
      expect((await call(kind, "PUT", users.cm, setup(users.cm2))).status).toBe(200);
      expect((await call(kind, "REASSIGN", users.cm, { reviewerId: users.cm3, reason: "Rota" })).status).toBe(200);
      expect((await call(kind, "DISABLE", users.cm, { reason: "Done" })).status).toBe(200);
    }
    expect(await snap()).toEqual(before);
    expect(before.rows.find((r) => r.id === controlId)?.status).toBe("FULFILLED");
  });
});

describe("an Assessment that holds a renewal setup", () => {
  it("is kept as stale, with its setup and history, when the Control stops applying to the System", async () => {
    await reset();
    await call("system", "PUT", users.cm, setup(users.cm2));
    // The System no longer declares the Facet the Control is scoped to: an untouched Assessment would be removed.
    const otherFacet = await prisma.deploymentFacet.create({ data: { name: `Test Rn Other Facet ${suffix}` } });
    await patchSystemClassification(systemId, users.owner, { deploymentFacetIds: [otherFacet.id] });
    try {
      const row = await setupRow("system");
      expect(row).toMatchObject({ enabled: true, reviewerId: users.cm2 });
      expect(row?.history).toHaveLength(1);
      expect(await prisma.controlAssessment.count({ where: { systemId, controlId } })).toBe(1);
    } finally {
      await patchSystemClassification(systemId, users.owner, { deploymentFacetIds: [facetId] });
      await prisma.deploymentFacet.delete({ where: { id: otherFacet.id } });
    }
  });
});
