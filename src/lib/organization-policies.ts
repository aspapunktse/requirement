import { Prisma } from "@prisma/client";
import type { PolicyAudience, PolicyRevision, PolicyVersionState, UserRole, OrganizationPolicyHistoryKind } from "@prisma/client";
import { ACTIVE_USER, DEACTIVATED_ASSIGNEE_ERROR } from "@/lib/active-user";
import { prisma } from "@/lib/prisma";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import {
  POLICY_ROLES,
  acknowledgementCounts,
  acknowledgementChain,
  audienceLabel,
  canEditPolicyDraft,
  canManagePolicies,
  canDecidePolicyVersion,
  canReadPolicy,
  canCompletePolicyReview,
  coveringAcknowledgement,
  dayOf,
  isPolicyReader,
  isPublished,
  reviewSchedule,
  versionLabel,
  type ReviewSchedule,
  type ReviewState,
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
 * Control status, Organization Control Implementation or score. The retained copy, submission and Admin decision (#611) are in
 * `organization-policy-approval.ts`; this file holds the reads they share and the helpers they use.
 */

export type Actor = { id: string; name?: string; role: UserRole };
export type Db = Prisma.TransactionClient;

export type PolicyResult<T> = ({ ok: true } & T) | { ok: false; status: number; error: string };

export class Refusal extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}

export type PolicyOwnerView = { id: string; name: string; deactivated: boolean };
export type PolicyControlView = { id: string; code: string; title: string };
/** The retained copy as the page shows it (never its bytes). */
export type PolicyCopyView = { fileName: string; size: number; contentType: string; uploadedAt: string };
export type PolicyDraftView = {
  id: string;
  documentUrl: string;
  summary: string | null;
  authorName: string;
  createdAt: string;
  updatedAt: string;
  copy: PolicyCopyView | null;
  /** Why an Admin sent this version back, until it is submitted again. */
  returnReason: string | null;
};
/** Where a submitted or approved version stands: waiting for a decision, in force, approved for a later publication day, or replaced. */
export type PolicyVersionStatus = "AWAITING" | "CURRENT" | "SCHEDULED" | "SUPERSEDED";
/** A submitted or approved version (#611). The days are YYYY-MM-DD (UTC), the instants ISO strings. */
export type PolicyVersionView = {
  id: string;
  status: PolicyVersionStatus;
  /** "1.0", "1.1", "2.0"; null while the version waits for a decision. */
  label: string | null;
  revision: PolicyRevision | null;
  documentUrl: string;
  summary: string | null;
  submittedByName: string | null;
  submittedAt: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  publishedOn: string | null;
  nextReviewOn: string | null;
  copy: PolicyCopyView | null;
  /** True for an Admin other than the one who submitted it, while it waits. */
  canDecide: boolean;
};
/**
 * One line of a policy's timeline (#613): a row of the policy's own history, a publication (an approved version's publication day
 * reached, derived, never stored) or the acknowledgements of one version (a count, with the people only for those who may see them).
 */
export type PolicyHistoryView = {
  id: string;
  kind: OrganizationPolicyHistoryKind | "VERSION_PUBLISHED" | "ACKNOWLEDGEMENTS";
  detail: string;
  /** Who did it; "Readers" for the acknowledgements of a version. */
  actorName: string;
  createdAt: string;
  versionLabel: string | null;
  /** Only on an ACKNOWLEDGEMENTS line, and only for the owner, Compliance Managers and Admins (the timeline itself is theirs only). */
  acknowledgements?: { count: number; people: { name: string; acknowledgedAt: string }[] };
};
export type PolicyReviewEntry = { id: string; outcome: "NO_CHANGE" | "REVISE"; versionLabel: string; completedByName: string; completedAt: string; note: string | null };
/** Where a policy's owner review stands, for the owner, Compliance Managers and Admins. The days are YYYY-MM-DD (UTC). */
export type PolicyReviewView = {
  state: ReviewState;
  nextOn: string | null;
  opensOn: string | null;
  daysLeft: number | null;
  /** The viewer may complete the review now: the owner (or, for a deactivated owner, a Compliance Manager or an Admin) once the item is open. */
  canComplete: boolean;
  /** A new draft can start from the current version: there is no draft or version waiting for approval. */
  canRevise: boolean;
  entries: PolicyReviewEntry[];
};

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
  /** The current version's number ("1.0"), or null when none is in force. Shown to everyone who can read the policy. */
  currentLabel: string | null;
  /** A version waits for an Admin's decision: shown only to those who can edit the draft. */
  awaitingApproval: boolean;
  /** Where the owner review stands; only for those who can edit the draft (null for everyone else). */
  review: { state: ReviewState; nextOn: string | null; daysLeft: number | null } | null;
  /** Readers covered and not covered, for the current version; only for those who can edit the draft. */
  acknowledgements: { readers: number; outstanding: number } | null;
  /** The acting User has the current version to acknowledge. */
  mineOpen: boolean;
  updatedAt: string;
};

/**
 * One policy's page: the list row plus the current version (for every reader) and, for those who can edit its draft, the draft, the
 * version awaiting a decision, every approved version and the history.
 */
export type PolicyView = Omit<PolicyListRow, "review"> & {
  canEdit: boolean;
  canEditDraft: boolean;
  draft: PolicyDraftView | null;
  current: PolicyVersionView | null;
  submitted: PolicyVersionView | null;
  /** Every approved version, newest first, the current one included. */
  approved: PolicyVersionView[];
  review: PolicyReviewView | null;
  /** The timeline, newest first; empty for those who can't edit the draft. */
  history: PolicyHistoryView[];
};

const POLICY_INCLUDE = {
  owner: { select: { id: true, name: true, deactivatedAt: true } },
  controls: { select: { control: { select: { id: true, code: true, title: true } } } },
  versions: { select: { id: true, state: true, revision: true, publishedOn: true, versionMajor: true, versionMinor: true } },
  reviews: { select: { versionId: true, outcome: true, completedAt: true } },
} satisfies Prisma.OrganizationPolicyInclude;

type PolicyRow = Prisma.OrganizationPolicyGetPayload<{ include: typeof POLICY_INCLUDE }>;

const collator = new Intl.Collator("en", { numeric: true });

type VersionStub = PolicyRow["versions"][number];

/** The version in force on `now`'s UTC day: the highest-numbered approved version whose publication day has come. */
export function currentOf(versions: VersionStub[], now: Date): VersionStub | null {
  const published = versions.filter((v) => v.state === "APPROVED" && v.publishedOn && v.versionMajor !== null && v.versionMinor !== null && isPublished(v.publishedOn, now));
  published.sort((a, b) => b.versionMajor! - a.versionMajor! || b.versionMinor! - a.versionMinor!);
  return published[0] ?? null;
}

/** The review schedule of a policy on `now`'s UTC day (the shared derivation: `reviewSchedule`). */
export function scheduleOf(policy: { cadenceMonths: number; versions: VersionStub[]; reviews: PolicyRow["reviews"] }, now: Date): ReviewSchedule {
  const current = currentOf(policy.versions, now);
  const publishedOn = current?.publishedOn;
  return reviewSchedule({ cadenceMonths: policy.cadenceMonths, current: current && publishedOn ? { id: current.id, publishedOn } : null, reviews: policy.reviews }, now);
}

function listRowOf(policy: PolicyRow, now: Date): PolicyListRow {
  const states = (state: PolicyVersionState) => policy.versions.some((version) => version.state === state);
  const current = currentOf(policy.versions, now);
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
    currentLabel: current ? versionLabel(current.versionMajor!, current.versionMinor!) : null,
    awaitingApproval: states("SUBMITTED"),
    review: null,
    acknowledgements: null,
    mineOpen: false,
    updatedAt: policy.updatedAt.toISOString(),
  };
}

const readable = (user: Actor, policy: PolicyRow, now: Date) =>
  canReadPolicy(user, { ownerId: policy.ownerId, audience: policy.audience, audienceRoles: policy.audienceRoles, hasCurrentVersion: currentOf(policy.versions, now) !== null });

/**
 * What the register and a Control's page show beyond the policy itself, per policy, for one User: whether they have the current
 * version to acknowledge and, for the owner, Compliance Managers and Admins only, the review state and the readers still to
 * acknowledge. Two set-based reads for all policies (the acknowledgements and the active Users), never one per policy.
 */
async function listExtras(tx: Db, user: Actor, policies: PolicyRow[], now: Date): Promise<Map<string, Pick<PolicyListRow, "review" | "acknowledgements" | "mineOpen">>> {
  const chains = new Map(policies.map((policy) => [policy.id, acknowledgementChain(policy.versions, now)]));
  const versionIds = [...chains.values()].flatMap((chain) => chain.map((version) => version.id));
  const staffOf = (policy: PolicyRow) => canEditPolicyDraft(user, policy);
  const anyStaff = policies.some((policy) => staffOf(policy) && (chains.get(policy.id)?.length ?? 0) > 0);
  const [self, ownRows, allRows, activeUsers] = await Promise.all([
    tx.user.findUnique({ where: { id: user.id }, select: { role: true, deactivatedAt: true } }),
    tx.organizationPolicyAcknowledgement.findMany({ where: { userId: user.id, versionId: { in: versionIds } }, select: { userId: true, versionId: true } }),
    anyStaff ? tx.organizationPolicyAcknowledgement.findMany({ where: { versionId: { in: versionIds } }, select: { userId: true, versionId: true } }) : Promise.resolve([]),
    anyStaff ? tx.user.findMany({ where: ACTIVE_USER, select: { id: true, role: true } }) : Promise.resolve([]),
  ]);
  const extras = new Map<string, Pick<PolicyListRow, "review" | "acknowledgements" | "mineOpen">>();
  for (const policy of policies) {
    const chain = chains.get(policy.id) ?? [];
    const ids = new Set(chain.map((version) => version.id));
    const mineOpen = !!self && !self.deactivatedAt && chain.length > 0 && isPolicyReader(self, policy) && coveringAcknowledgement(chain, ownRows.filter((ack) => ids.has(ack.versionId))) === null;
    let review: PolicyListRow["review"] = null;
    let acknowledgements: PolicyListRow["acknowledgements"] = null;
    if (staffOf(policy)) {
      const schedule = scheduleOf(policy, now);
      review = { state: schedule.state, nextOn: schedule.nextOn ? dayOf(schedule.nextOn) : null, daysLeft: schedule.daysLeft };
      if (chain.length > 0) {
        const readers = activeUsers.filter((reader) => policy.audience === "ALL_USERS" || policy.audienceRoles.includes(reader.role));
        acknowledgements = acknowledgementCounts(chain, readers, allRows.filter((ack) => ids.has(ack.versionId)));
      }
    }
    extras.set(policy.id, { review, acknowledgements, mineOpen });
  }
  return extras;
}

/** The body of `listPolicies`, for a caller that reads it together with the open policy in one snapshot (the register page). */
export async function readPolicyList(tx: Db, user: Actor, now: Date): Promise<PolicyListRow[]> {
  const policies = (await tx.organizationPolicy.findMany({ include: POLICY_INCLUDE })).filter((policy) => readable(user, policy, now));
  const extras = await listExtras(tx, user, policies, now);
  return policies
    .map((policy) => {
      const row = listRowOf(policy, now);
      const staff = canEditPolicyDraft(user, policy);
      return { ...row, ...extras.get(policy.id)!, ...(staff ? {} : { hasDraft: false, awaitingApproval: false }) };
    })
    .sort((a, b) => collator.compare(a.title, b.title) || (a.id < b.id ? -1 : 1));
}

/** The policies the User may read, by title. The draft, review and acknowledgement-count fields are filled only for those who can edit the draft. */
export async function listPolicies(user: Actor, now = new Date()): Promise<PolicyListRow[]> {
  return prisma.$transaction((tx) => readPolicyList(tx, user, now), READ_SNAPSHOT);
}

/** One policy, or null when none has this id or the User may not read it (a policy they can't read does not exist for them). */
export async function loadPolicyView(user: Actor, id: string, now = new Date()): Promise<PolicyView | null> {
  return prisma.$transaction((tx) => readPolicyView(tx, user, id, now), READ_SNAPSHOT);
}

/** The body of `loadPolicyView`, for a caller that reads it together with other views in one snapshot (the policy page). */
export async function readPolicyView(tx: Db, user: Actor, id: string, now: Date): Promise<PolicyView | null> {
  const policy = await tx.organizationPolicy.findUnique({ where: { id }, include: POLICY_INCLUDE });
  if (!policy || !readable(user, policy, now)) return null;
  const editsDraft = canEditPolicyDraft(user, policy);
  const rows = await tx.organizationPolicyVersion.findMany({
    where: { policyId: id },
    include: {
      author: { select: { name: true } },
      submittedBy: { select: { name: true } },
      approvedBy: { select: { name: true } },
      file: { select: { fileName: true, size: true, contentType: true, uploadedAt: true } },
    },
  });
  const copyOf = (row: (typeof rows)[number]): PolicyCopyView | null =>
    row.file ? { fileName: row.file.fileName, size: row.file.size, contentType: row.file.contentType, uploadedAt: row.file.uploadedAt.toISOString() } : null;
  const current = currentOf(policy.versions, now);
  const schedule = scheduleOf(policy, now);
  const viewOf = (row: (typeof rows)[number]): PolicyVersionView => {
    const approved = row.state === "APPROVED";
    const published = approved && row.publishedOn;
    return {
      id: row.id,
      status: !approved ? "AWAITING" : current?.id === row.id ? "CURRENT" : published && isPublished(row.publishedOn!, now) ? "SUPERSEDED" : "SCHEDULED",
      label: approved ? versionLabel(row.versionMajor!, row.versionMinor!) : null,
      revision: row.revision,
      documentUrl: row.documentUrl,
      summary: row.summary,
      submittedByName: row.submittedBy?.name ?? null,
      submittedAt: row.submittedAt?.toISOString() ?? null,
      approvedByName: row.approvedBy?.name ?? null,
      approvedAt: row.approvedAt?.toISOString() ?? null,
      publishedOn: published ? dayOf(row.publishedOn!) : null,
      // Only the current version has a next review date, and not while a revision of it is under way (the new version starts the clock).
      nextReviewOn: current?.id === row.id && schedule.nextOn && schedule.state !== "IN_REVISION" ? dayOf(schedule.nextOn) : null,
      copy: copyOf(row),
      canDecide: row.state === "SUBMITTED" && canDecidePolicyVersion(user, row),
    };
  };
  let draft: PolicyDraftView | null = null;
  let submitted: PolicyVersionView | null = null;
  let approved: PolicyVersionView[] = [];
  let history: PolicyHistoryView[] = [];
  let review: PolicyReviewView | null = null;
  if (editsDraft) {
    const draftRow = rows.find((row) => row.state === "DRAFT");
    draft = draftRow
      ? {
          id: draftRow.id,
          documentUrl: draftRow.documentUrl,
          summary: draftRow.summary,
          authorName: draftRow.author.name,
          createdAt: draftRow.createdAt.toISOString(),
          updatedAt: draftRow.updatedAt.toISOString(),
          copy: copyOf(draftRow),
          returnReason: draftRow.returnReason,
        }
      : null;
    const submittedRow = rows.find((row) => row.state === "SUBMITTED");
    submitted = submittedRow ? viewOf(submittedRow) : null;
    approved = rows
      .filter((row) => row.state === "APPROVED")
      .sort((a, b) => b.versionMajor! - a.versionMajor! || b.versionMinor! - a.versionMinor!)
      .map(viewOf);
    const labelOfVersion = new Map(rows.filter((row) => row.state === "APPROVED").map((row) => [row.id, versionLabel(row.versionMajor!, row.versionMinor!)]));
    const reviewRows = await tx.organizationPolicyReview.findMany({ where: { policyId: id }, include: { completedBy: { select: { name: true } } }, orderBy: [{ completedAt: "desc" }, { id: "desc" }] });
    review = {
      state: schedule.state,
      nextOn: schedule.nextOn ? dayOf(schedule.nextOn) : null,
      opensOn: schedule.opensOn ? dayOf(schedule.opensOn) : null,
      daysLeft: schedule.daysLeft,
      canComplete: (schedule.state === "DUE" || schedule.state === "OVERDUE") && canCompletePolicyReview(user, { ownerId: policy.ownerId, ownerDeactivated: policy.owner.deactivatedAt !== null }),
      canRevise: !rows.some((row) => row.state === "DRAFT" || row.state === "SUBMITTED"),
      entries: reviewRows.map((r) => ({ id: r.id, outcome: r.outcome, versionLabel: labelOfVersion.get(r.versionId) ?? "", completedByName: r.completedBy.name, completedAt: r.completedAt.toISOString(), note: r.note })),
    };
    history = await timelineOf(tx, policy, rows, labelOfVersion, now, canSeeAcknowledgementNames(user, policy));
  }
  const currentRow = current ? rows.find((row) => row.id === current.id) : undefined;
  const row = listRowOf(policy, now);
  const extras = (await listExtras(tx, user, [policy], now)).get(policy.id)!;
  return {
    ...row,
    ...extras,
    hasDraft: editsDraft && row.hasDraft,
    awaitingApproval: editsDraft && row.awaitingApproval,
    canEdit: canManagePolicies(user),
    canEditDraft: editsDraft,
    draft,
    current: currentRow ? viewOf(currentRow) : null,
    submitted,
    approved,
    review,
    history,
  };
}

/** Who sees which people acknowledged: the owner, Compliance Managers and Admins, the same people who see the owner's list. */
const canSeeAcknowledgementNames = (user: Actor, policy: { ownerId: string }) => canEditPolicyDraft(user, policy);

/**
 * The policy's timeline, newest first: its history rows (#610-#613: drafts, copies, submissions, decisions, reviews), a publication
 * line for each approved version whose publication day has come (derived from the version, not stored) and one line per version
 * with acknowledgements (the count, and the people when `withNames`). Every line has an actor and a time. A readers-only User gets
 * no timeline at all (the caller passes only for those who can edit the draft), so no acknowledgement detail reaches them.
 */
async function timelineOf(
  tx: Db,
  policy: PolicyRow,
  versions: { id: string; state: PolicyVersionState; versionMajor: number | null; versionMinor: number | null; publishedOn: Date | null; approvedBy: { name: string } | null }[],
  labelOfVersion: Map<string, string>,
  now: Date,
  withNames: boolean,
): Promise<PolicyHistoryView[]> {
  const entries = await tx.organizationPolicyHistory.findMany({ where: { policyId: policy.id } });
  const actors = await tx.user.findMany({ where: { id: { in: [...new Set(entries.map((r) => r.actorId))] } }, select: { id: true, name: true } });
  const nameOf = new Map(actors.map((actor) => [actor.id, actor.name]));
  const lines: PolicyHistoryView[] = entries.map((r) => ({
    id: r.id,
    kind: r.kind,
    detail: r.detail,
    actorName: nameOf.get(r.actorId) ?? "Unknown",
    createdAt: r.createdAt.toISOString(),
    versionLabel: r.versionId ? (labelOfVersion.get(r.versionId) ?? null) : null,
  }));
  for (const version of versions) {
    if (version.state !== "APPROVED" || !version.publishedOn || !isPublished(version.publishedOn, now)) continue;
    const label = labelOfVersion.get(version.id)!;
    lines.push({
      id: `published:${version.id}`,
      kind: "VERSION_PUBLISHED",
      detail: `Version ${label} came into force on its publication day`,
      actorName: version.approvedBy?.name ?? "Unknown",
      createdAt: `${dayOf(version.publishedOn)}T00:00:00.000Z`,
      versionLabel: label,
    });
  }
  const acks = await tx.organizationPolicyAcknowledgement.findMany({
    where: { versionId: { in: versions.map((v) => v.id) } },
    select: { versionId: true, acknowledgedAt: true, user: { select: { name: true } } },
    orderBy: [{ acknowledgedAt: "asc" }, { id: "asc" }],
  });
  for (const version of versions) {
    const own = acks.filter((ack) => ack.versionId === version.id);
    if (own.length === 0) continue;
    const label = labelOfVersion.get(version.id) ?? "";
    lines.push({
      id: `acknowledgements:${version.id}`,
      kind: "ACKNOWLEDGEMENTS",
      detail: `${own.length} ${own.length === 1 ? "reader has" : "readers have"} acknowledged version ${label}`,
      actorName: "Readers",
      createdAt: own[own.length - 1].acknowledgedAt.toISOString(),
      versionLabel: label,
      acknowledgements: { count: own.length, people: withNames ? own.map((ack) => ({ name: ack.user.name, acknowledgedAt: ack.acknowledgedAt.toISOString() })) : [] },
    });
  }
  return lines.sort((a, b) => (a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : a.id < b.id ? 1 : -1));
}

/** A policy as a Control's page shows it (#613): what the Organizational Control's reader needs without opening the register. */
export type ControlPolicyCard = {
  id: string;
  title: string;
  ownerName: string;
  ownerDeactivated: boolean;
  currentLabel: string | null;
  publishedOn: string | null;
  /** The current version's link to the document system; null when none is in force. */
  documentUrl: string | null;
  review: PolicyListRow["review"];
  acknowledgements: PolicyListRow["acknowledgements"];
  mineOpen: boolean;
};

/** The Policies of a Control's page: the policies linked to it that the User may read, by title, each with its current version and (for the owner, Compliance Managers and Admins) its review and acknowledgement state. */
export async function listPoliciesLinkedToControl(tx: Db, user: Actor, controlId: string, now = new Date()): Promise<ControlPolicyCard[]> {
  const policies = (await tx.organizationPolicy.findMany({ where: { controls: { some: { controlId } } }, include: POLICY_INCLUDE })).filter((policy) => readable(user, policy, now));
  const extras = await listExtras(tx, user, policies, now);
  const currentIds = policies.map((policy) => currentOf(policy.versions, now)?.id).filter((v): v is string => !!v);
  const urls = new Map((await tx.organizationPolicyVersion.findMany({ where: { id: { in: currentIds } }, select: { id: true, documentUrl: true } })).map((v) => [v.id, v.documentUrl]));
  return policies
    .map((policy) => {
      const current = currentOf(policy.versions, now);
      return {
        id: policy.id,
        title: policy.title,
        ownerName: policy.owner.name,
        ownerDeactivated: policy.owner.deactivatedAt !== null,
        currentLabel: current ? versionLabel(current.versionMajor!, current.versionMinor!) : null,
        publishedOn: current?.publishedOn ? dayOf(current.publishedOn) : null,
        documentUrl: current ? (urls.get(current.id) ?? null) : null,
        ...extras.get(policy.id)!,
      };
    })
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

export async function lockPolicy(tx: Db, id: string) {
  await tx.$queryRaw`SELECT "id" FROM "OrganizationPolicy" WHERE "id" = ${id} FOR UPDATE`;
}

export async function appendHistory(tx: Db, policyId: string, kind: OrganizationPolicyHistoryKind, detail: string, actorId: string, versionId?: string) {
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

export const DRAFT_FORBIDDEN = "Only the policy's owner, a Compliance Manager or an Admin can edit its draft";
const readersText = (audience: PolicyAudience, roles: UserRole[]) => audienceLabel(audience, roles);
const monthsText = (n: number) => `${n} ${n === 1 ? "month" : "months"}`;

export async function run<T>(work: () => Promise<T>): Promise<PolicyResult<{ value: T }>> {
  try {
    return { ok: true, value: await work() };
  } catch (error) {
    if (error instanceof Refusal) return { ok: false, status: error.status, error: error.message };
    if (error instanceof Prisma.PrismaClientKnownRequestError && error.code === "P2002") return { ok: false, status: 409, error: "This policy already has a draft or a version waiting for approval" };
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
export async function lockEditablePolicy(tx: Db, actor: Actor, id: string) {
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
      if (await tx.organizationPolicyVersion.findFirst({ where: { policyId, state: "SUBMITTED" }, select: { id: true } })) throw new Refusal(409, "A version of this policy is waiting for approval");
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
