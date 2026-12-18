import { Prisma } from "@prisma/client";
import type { PolicyAudience, PolicyVersionState, UserRole, OrganizationPolicyHistoryKind } from "@prisma/client";
import { ACTIVE_USER, DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import {
  POLICY_ROLES,
  audienceLabel,
  canEditPolicyDraft,
  canManagePolicies,
  canReadPolicy,
  type DraftCreateInput,
  type DraftEditInput,
  type PolicyCreateInput,
  type PolicyEditInput,
} from "@/lib/organization-policy-rules";

/**
 * Organization Policies (#610, slice 1 of #552): reading the list and one policy, creating and editing a policy, and creating and
 * editing its one draft. Every write and its history row (OrganizationPolicyHistory, ADR 0019) commit in one transaction with every
 * query on `tx`. A write first locks the policy row `FOR UPDATE`, so two edits, or two draft creations, run one after the other
 * (the partial unique index on the draft is the database's own backstop). Never a Change Event: a policy touches no System,
 * Control status, Organization Control Implementation or score.
 */

type Actor = { id: string; name?: string; role: UserRole };
type Db = Prisma.TransactionClient;

export type PolicyResult<T> = ({ ok: true } & T) | { ok: false; status: number; error: string };

class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type PolicyOwnerView = { id: string; name: string; deactivated: boolean };
export type PolicyControlView = { id: string; code: string; title: string };
export type PolicyDraftView = { id: string; documentUrl: string; summary: string | null; authorName: string; createdAt: string; updatedAt: string };
export type PolicyHistoryView = { id: string; kind: OrganizationPolicyHistoryKind; detail: string; actorName: string; createdAt: string };

/** A policy as the list shows it. */
export type PolicyListRow = {
  id: string;
  title: string;
  owner: PolicyOwnerView;
  audience: PolicyAudience;
  audienceRoles: UserRole[];
  readersLabel: string;
  cadenceMonths: number;
  controls: PolicyControlView[];
  hasApprovedVersion: boolean;
  hasDraft: boolean;
  updatedAt: string;
};

/** One policy's page: the list row plus, for those who can edit its draft, the draft and the history. */
export type PolicyView = PolicyListRow & {
  canEdit: boolean;
  canEditDraft: boolean;
  draft: PolicyDraftView | null;
  history: PolicyHistoryView[];
};

const POLICY_INCLUDE = {
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  controls: { select: { control: { select: { id: true, code: true, title: true } } } },
  versions: { select: { id: true, state: true } },
} satisfies Prisma.OrganizationPolicyInclude;

type PolicyRow = Prisma.OrganizationPolicyGetPayload<{ include: typeof POLICY_INCLUDE }>;

const collator = new Intl.Collator("en", { numeric: true });

function listRowOf(policy: PolicyRow): PolicyListRow {
  const states = (state: PolicyVersionState) => policy.versions.some((version) => version.state === state);
  return {
    id: policy.id,
    title: policy.title,
    owner: { id: policy.owner.id, name: policy.owner.name, deactivated: policy.owner.deactivatedAt !== null },
    audience: policy.audience,
    audienceRoles: policy.audienceRoles,
    readersLabel: audienceLabel(policy.audience, policy.audienceRoles),
    cadenceMonths: policy.cadenceMonths,
    controls: policy.controls.map((link) => link.control).sort((a, b) => collator.compare(a.code, b.code)),
    hasApprovedVersion: states("APPROVED"),
    hasDraft: states("DRAFT"),
    updatedAt: policy.updatedAt.toISOString(),
  };
}

const readable = (user: Actor, policy: PolicyRow) =>
  canReadPolicy(user, { ownerId: policy.ownerId, audience: policy.audience, audienceRoles: policy.audienceRoles, hasApprovedVersion: policy.versions.some((v) => v.state === "APPROVED") });

/** The policies the User may read, by title. The draft flag is shown only to those who can edit the draft. */
export async function listPolicies(user: Actor): Promise<PolicyListRow[]> {
  return prisma.$transaction(async (tx) => {
    const policies = await tx.organizationPolicy.findMany({ include: POLICY_INCLUDE });
    return policies
      .filter((policy) => readable(user, policy))
      .map((policy) => {
        const row = listRowOf(policy);
        return canEditPolicyDraft(user, policy) ? row : { ...row, hasDraft: false };
      })
      .sort((a, b) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1));
  }, READ_SNAPSHOT);
}

/** One policy, or null when none has this id or the User may not read it (a policy they can't read does not exist for them). */
export async function loadPolicyView(user: Actor, id: string): Promise<PolicyView | null> {
  return prisma.$transaction(async (tx) => {
    const policy = await tx.organizationPolicy.findUnique({ where: { id }, include: POLICY_INCLUDE });
    if (!policy || !readable(user, policy)) return null;
    const editsDraft = canEditPolicyDraft(user, policy);
    let draft: PolicyDraftView | null = null;
    let history: PolicyHistoryView[] = [];
    if (editsDraft) {
      const row = await tx.organizationPolicyVersion.findFirst({ where: { policyId: id, state: "DRAFT" }, include: { author: { select: { name: true } } } });
      draft = row
        ? { id: row.id, documentUrl: row.documentUrl, summary: row.summary, authorName: row.author.name, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() }
        : null;
      const rows = await tx.organizationPolicyHistory.findMany({ where: { policyId: id }, orderBy: [{ createdAt: "desc" }, { id: "desc" }] });
      const actors = await tx.user.findMany({ where: { id: { in: [...new Set(rows.map((r) => r.actorId))] } }, select: { id: true, name: true } });
      const nameOf = new Map(actors.map((actor) => [actor.id, actor.name]));
      history = rows.map((r) => ({ id: r.id, kind: r.kind, detail: r.detail, actorName: nameOf.get(r.actorId) ?? "Unknown", createdAt: r.createdAt.toISOString() }));
    }
    const row = listRowOf(policy);
    return { ...row, hasDraft: editsDraft && row.hasDraft, canEdit: canManagePolicies(user), canEditDraft: editsDraft, draft, history };
  }, READ_SNAPSHOT);
}

/** The Policies line of a Control's page: titles of the policies linked to it that the User may read, by title. */
export async function listPoliciesLinkedToControl(tx: Db, user: Actor, controlId: string): Promise<{ id: string; title: string }[]> {
  const policies = await tx.organizationPolicy.findMany({ where: { controls: { some: { controlId } } }, include: POLICY_INCLUDE });
  return policies
    .filter((policy) => readable(user, policy))
    .map((policy) => ({ id: policy.id, title: policy.title }))
    .sort((a, b) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1));
}

/** The active Users and the Organizational Controls a policy form offers. */
export async function loadPolicyFormChoices(): Promise<{ users: { id: string; name: string }[]; controls: PolicyControlView[] }> {
  const [users, controls] = await Promise.all([
    prisma.user.findMany({ where: ACTIVE_USER, select: { id: true, name: true }, orderBy: { name: "asc" } }),
    prisma.control.findMany({ where: { applicability: "ORGANIZATIONAL" }, select: { id: true, code: true, title: true } }),
  ]);
  return { users, controls: controls.sort((a, b) => collator.compare(a.code, b.code)) };
}

// ---- writes ----

async function lockPolicy(tx: Db, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "OrganizationPolicy" WHERE "id" = ${id} FOR UPDATE`;
}

async function appendHistory(tx: Db, policyId: string, kind: OrganizationPolicyHistoryKind, detail: string, actorId: string, versionId?: string) {
  await tx.organizationPolicyHistory.create({ data: { policyId, versionId: versionId ?? null, kind, detail, actorId } });
}

async function requireActiveOwner(tx: Db, ownerId: string) {
  const owner = await tx.user.findUnique({ where: { id: ownerId }, select: { id: true, name: true, deactivatedAt: true } });
  if (!owner) throw new Refusal(400, "The owner must be an existing User");
  if (owner.deactivatedAt) throw new Refusal(400, DEACTIVATED_ASSIGNEE_ERROR);
  return owner;
}

async function requireOrganizationalControls(tx: Db, ids: string[]) {
  const found = await tx.control.findMany({ where: { id: { in: ids } }, select: { id: true, code: true, title: true, applicability: true } });
  if (found.length !== ids.length) throw new Refusal(400, "A linked Control does not exist");
  const wrong = found.filter((control) => control.applicability !== "ORGANIZATIONAL");
  if (wrong.length > 0) throw new Refusal(400, `Only Organizational Controls can be linked to a policy: ${wrong.map((c) => c.code).join(", ")} is not`);
  return found;
}

const DRAFT_FORBIDDEN = "Only the policy's owner, a Compliance Manager or an Admin can edit its draft";
const readersText = (audience: PolicyAudience, roles: UserRole[]) => audienceLabel(audience, roles);
const monthsText = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

async function run<T>(work: () => Promise<T>): Promise<PolicyResult<{ value: T }>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, status: error.status, error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, status: 409, error: "This policy already has a draft" };
    throw error;
  }
}

/** Creates a policy and its POLICY_CREATED history row. Only an Admin or a Compliance Manager (checked by the route as well). */
export async function createPolicy(actor: Actor, input: PolicyCreateInput): Promise<PolicyResult<{ policyId: string }>> {
  if (!canManagePolicies(actor)) return { ok: false, status: 403, error: "Only an Admin or a Compliance Manager can create a policy" };
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      const owner = await requireActiveOwner(tx, input.ownerId);
      const controls = await requireOrganizationalControls(tx, input.controlIds);
      const roles = input.readers.audience === "ROLES" ? input.readers.roles : [];
      const policy = await tx.organizationPolicy.create({
        data: {
          title: input.title,
          ownerId: owner.id,
          audience: input.readers.audience,
          audienceRoles: roles,
          cadenceMonths: input.cadenceMonths,
          createdById: actor.id,
          controls: { create: controls.map((control) => ({ controlId: control.id })) },
        },
      });
      const codes = controls.map((c) => c.code).sort(collator.compare);
      await appendHistory(
        tx,
        policy.id,
        "POLICY_CREATED",
        `Created the policy "${input.title}": owner ${owner.name}; Controls ${codes.join(", ")}; readers: ${readersText(input.readers.audience, roles)}; review every ${monthsText(input.cadenceMonths)}`,
        actor.id,
      );
      return policy.id;
    }),
  );
  return result.ok ? { ok: true, policyId: result.value } : result;
}

/** Edits a policy. Nothing changes (no write, no history) when the body repeats what is stored. Only an Admin or a Compliance Manager. */
export async function updatePolicy(actor: Actor, id: string, input: PolicyEditInput): Promise<PolicyResult<{ changed: boolean }>> {
  if (!canManagePolicies(actor)) return { ok: false, status: 403, error: "Only an Admin or a Compliance Manager can edit a policy" };
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      await lockPolicy(tx, id);
      const policy = await tx.organizationPolicy.findUnique({ where: { id }, include: { owner: { select: { name: true } }, controls: { select: { control: { select: { id: true, code: true } } } } } });
      if (!policy) throw new Refusal(404, "Policy not found");

      const changes: string[] = [];
      const data: Prisma.OrganizationPolicyUpdateInput = {};

      if (input.title !== undefined && input.title !== policy.title) {
        changes.push(`title "${policy.title}" to "${input.title}"`);
        data.title = input.title;
      }
      if (input.ownerId !== undefined && input.ownerId !== policy.ownerId) {
        // An owner who is already deactivated may stay; a new owner must be active.
        const owner = await requireActiveOwner(tx, input.ownerId);
        changes.push(`owner ${policy.owner.name} to ${owner.name}`);
        data.owner = { connect: { id: owner.id } };
      }
      if (input.cadenceMonths !== undefined && input.cadenceMonths !== policy.cadenceMonths) {
        changes.push(`review cadence ${monthsText(policy.cadenceMonths)} to ${monthsText(input.cadenceMonths)}`);
        data.cadenceMonths = input.cadenceMonths;
      }
      if (input.readers !== undefined) {
        const roles = input.readers.audience === "ROLES" ? input.readers.roles : [];
        const sameRoles = POLICY_ROLES.filter((r) => roles.includes(r)).join() === POLICY_ROLES.filter((r) => policy.audienceRoles.includes(r)).join();
        if (input.readers.audience !== policy.audience || !sameRoles) {
          changes.push(`readers "${readersText(policy.audience, policy.audienceRoles)}" to "${readersText(input.readers.audience, roles)}"`);
          data.audience = input.readers.audience;
          data.audienceRoles = roles;
        }
      }
      let linkChange: { add: string[]; remove: string[] } | null = null;
      if (input.controlIds !== undefined) {
        const current = new Map(policy.controls.map((link) => [link.control.id, link.control.code]));
        const add = input.controlIds.filter((cid) => !current.has(cid));
        const remove = [...current.keys()].filter((cid) => !input.controlIds!.includes(cid));
        if (add.length > 0 || remove.length > 0) {
          const added = await requireOrganizationalControls(tx, add);
          const parts = [];
          if (added.length > 0) parts.push(`added ${added.map((c) => c.code).sort(collator.compare).join(", ")}`);
          if (remove.length > 0) parts.push(`removed ${remove.map((cid) => current.get(cid)!).sort(collator.compare).join(", ")}`);
          changes.push(`linked Controls: ${parts.join("; ")}`);
          linkChange = { add, remove };
        }
      }

      if (changes.length === 0) return false;
      await tx.organizationPolicy.update({ where: { id }, data });
      if (linkChange) {
        await tx.organizationPolicyControl.deleteMany({ where: { policyId: id, controlId: { in: linkChange.remove } } });
        await tx.organizationPolicyControl.createMany({ data: linkChange.add.map((controlId) => ({ policyId: id, controlId })) });
      }
      await appendHistory(tx, id, "POLICY_UPDATED", `Changed ${changes.join("; ")}`, actor.id);
      return true;
    }),
  );
  return result.ok ? { ok: true, changed: result.value } : result;
}

/** Locks the policy and checks the actor may edit its draft: 404 for a manager on a missing policy, 403 otherwise. */
async function lockEditablePolicy(tx: Db, actor: Actor, id: string) {
  await lockPolicy(tx, id);
  const policy = await tx.organizationPolicy.findUnique({ where: { id }, select: { id: true, ownerId: true } });
  if (!policy) throw new Refusal(canManagePolicies(actor) ? 404 : 403, canManagePolicies(actor) ? "Policy not found" : DRAFT_FORBIDDEN);
  if (!canEditPolicyDraft(actor, policy)) throw new Refusal(403, DRAFT_FORBIDDEN);
  return policy;
}

/** Creates the policy's draft (the version-specific link and an optional summary). At most one draft: a second is refused with 409. */
export async function createDraft(actor: Actor, policyId: string, input: DraftCreateInput): Promise<PolicyResult<{ draftId: string }>> {
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      await lockEditablePolicy(tx, actor, policyId);
      if (await tx.organizationPolicyVersion.findFirst({ where: { policyId, state: "DRAFT" }, select: { id: true } })) throw new Refusal(409, "This policy already has a draft");
      const draft = await tx.organizationPolicyVersion.create({ data: { policyId, state: "DRAFT", documentUrl: input.documentUrl, summary: input.summary ?? null, authorId: actor.id } });
      await appendHistory(tx, policyId, "DRAFT_CREATED", `Started a draft version linked to ${input.documentUrl}${input.summary ? `; summary: ${input.summary}` : ""}`, actor.id, draft.id);
      return draft.id;
    }),
  );
  return result.ok ? { ok: true, draftId: result.value } : result;
}

/** Edits the draft. Nothing changes (no write, no history) when the body repeats what is stored. */
export async function updateDraft(actor: Actor, policyId: string, input: DraftEditInput): Promise<PolicyResult<{ changed: boolean }>> {
  const result = await run(() =>
    prisma.$transaction(async (tx) => {
      await lockEditablePolicy(tx, actor, policyId);
      const draft = await tx.organizationPolicyVersion.findFirst({ where: { policyId, state: "DRAFT" } });
      if (!draft) throw new Refusal(404, "This policy has no draft");
      const changes: string[] = [];
      const data: Prisma.OrganizationPolicyVersionUpdateInput = {};
      if (input.documentUrl !== undefined && input.documentUrl !== draft.documentUrl) {
        changes.push(`link to ${input.documentUrl}`);
        data.documentUrl = input.documentUrl;
      }
      if (input.summary !== undefined && input.summary !== draft.summary) {
        changes.push(input.summary === null ? "summary cleared" : `summary: ${input.summary}`);
        data.summary = input.summary;
      }
      if (changes.length === 0) return false;
      await tx.organizationPolicyVersion.update({ where: { id: draft.id }, data });
      await appendHistory(tx, policyId, "DRAFT_UPDATED", `Changed the draft: ${changes.join("; ")}`, actor.id, draft.id);
      return true;
    }),
  );
  return result.ok ? { ok: true, changed: result.value } : result;
}

/** A cheap check before a draft request body is read: the refusal (403, or 404 for a manager on a missing policy) or null. The writes check again on the locked row. */
export async function draftAccessRefusal(actor: Actor, policyId: string): Promise<{ status: number; error: string } | null> {
  const policy = await prisma.organizationPolicy.findUnique({ where: { id: policyId }, select: { ownerId: true } });
  if (!policy) return canManagePolicies(actor) ? { status: 404, error: "Policy not found" } : { status: 403, error: DRAFT_FORBIDDEN };
  return canEditPolicyDraft(actor, policy) ? null : { status: 403, error: DRAFT_FORBIDDEN };
}
