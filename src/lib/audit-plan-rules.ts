import { z } from "zod";
import type { AuditPlanEntryKind, AuditPlanStatus, ImpactLevel, UserRole } from "@prisma/client";
import { calendarDate } from "@/lib/calendar-date";

/**
 * The Audit Plan (#638, slice 1 of #555): the score, the ranking, who may do what and the shapes the routes, pages and My tasks share.
 * Prisma-free, so a client component may import it.
 *
 * - Score (the one the product owner saw in the design of #637): criticality (1 to 5) x 8, plus the open Nonconformities (counted up to
 *   5) x 6, plus the months since the last closed Internal Audit (counted up to 24; never audited counts as 24) x 1.25, rounded to one
 *   decimal. The three parts are stored with the score, so it can be reproduced from them.
 * - Rank: by score, highest first, ties by name; an override moves an entry to the rank asked for and needs a reason.
 * - Only an Internal Auditor drafts, edits, submits and revises; only an Admin approves or sends back. Reading is for both.
 */

export const SCORE_WEIGHTS = {
  /** Points for each step of criticality (1 to 5). */
  criticality: 8,
  /** Points for each open Nonconformity... */
  nonconformity: 6,
  /** ...counted up to this many. */
  nonconformityCap: 5,
  /** Points for each month since the last closed Internal Audit... */
  month: 1.25,
  /** ...counted up to this many; an entry never audited counts as this many. */
  monthCap: 24,
} as const;

/**
 * Criticality (1 to 5) of one Impact Level. The scale has four levels, so High and Critical sit at 4 and 5 and Low and Moderate at 1 and 2,
 * leaving 3 for "not classified" (below): an unclassified System ranks between Moderate and High rather than being ignored.
 */
export const IMPACT_CRITICALITY: Record<ImpactLevel, number> = { LOW: 1, MODERATE: 2, HIGH: 4, CRITICAL: 5 };
export const UNCLASSIFIED_CRITICALITY = 3;

/** A System's criticality: its higher Impact Level on the Integrity and Availability axes, or 3 when neither is declared. */
export function systemCriticality(system: { integrityImpactLevel: ImpactLevel | null; availabilityImpactLevel: ImpactLevel | null }): number {
  const levels = [system.integrityImpactLevel, system.availabilityImpactLevel].filter((level): level is ImpactLevel => level !== null);
  return levels.length === 0 ? UNCLASSIFIED_CRITICALITY : Math.max(...levels.map((level) => IMPACT_CRITICALITY[level]));
}

/** A Boundary takes its highest member's criticality; an Organization Control the highest of any System. No Systems at all: 3. */
export function highestCriticality(criticalities: number[]): number {
  return criticalities.length === 0 ? UNCLASSIFIED_CRITICALITY : Math.max(...criticalities);
}

/** What an entry's score is made of. `lastAuditedOn` is the day (`YYYY-MM-DD`) the last Internal Audit covering it closed, or null. */
export type ScoreFacts = { criticality: number; openNonconformities: number; lastAuditedOn: string | null };

export type ScoreParts = {
  criticality: number;
  openNonconformities: number;
  lastAuditedOn: string | null;
  /** Whole months from the last audit to the moment the score was taken (uncapped); null when never audited. */
  monthsSinceAudit: number | null;
  /** The points each fact adds. */
  criticalityPoints: number;
  nonconformityPoints: number;
  monthPoints: number;
  /** The sum, to one decimal. */
  score: number;
};

/** Whole calendar months from `lastDay` (`YYYY-MM-DD`) to `asOf` (UTC), never negative: a year to the day is 12. */
export function monthsSince(lastDay: string, asOf: Date): number {
  const last = new Date(`${lastDay}T00:00:00.000Z`);
  const months = (asOf.getUTCFullYear() - last.getUTCFullYear()) * 12 + (asOf.getUTCMonth() - last.getUTCMonth()) - (asOf.getUTCDate() < last.getUTCDate() ? 1 : 0);
  return Math.max(0, months);
}

export const round1 = (value: number) => Math.round(value * 10) / 10;

/** The score parts and the score for `facts` at the moment `asOf`. */
export function scoreParts(facts: ScoreFacts, asOf: Date): ScoreParts {
  const monthsSinceAudit = facts.lastAuditedOn === null ? null : monthsSince(facts.lastAuditedOn, asOf);
  const monthsCounted = monthsSinceAudit === null ? SCORE_WEIGHTS.monthCap : Math.min(monthsSinceAudit, SCORE_WEIGHTS.monthCap);
  const criticalityPoints = facts.criticality * SCORE_WEIGHTS.criticality;
  const nonconformityPoints = Math.min(facts.openNonconformities, SCORE_WEIGHTS.nonconformityCap) * SCORE_WEIGHTS.nonconformity;
  const monthPoints = monthsCounted * SCORE_WEIGHTS.month;
  return {
    criticality: facts.criticality,
    openNonconformities: facts.openNonconformities,
    lastAuditedOn: facts.lastAuditedOn,
    monthsSinceAudit,
    criticalityPoints,
    nonconformityPoints,
    monthPoints,
    score: round1(criticalityPoints + nonconformityPoints + monthPoints),
  };
}

/** Recomputes a score from its stored parts alone (the "reproducible" check): the three point values summed to one decimal. */
export const scoreFromPoints = (parts: Pick<ScoreParts, "criticalityPoints" | "nonconformityPoints" | "monthPoints">) =>
  round1(parts.criticalityPoints + parts.nonconformityPoints + parts.monthPoints);

const collator = new Intl.Collator("en", { numeric: true });

export type RankInput = { id: string; name: string; score: number; override: number | null };
export type Ranked = { id: string; scoreRank: number; rank: number };

/**
 * The ranking: by score, highest first, ties by name (then id, so the order never depends on how the rows came back). Then each override,
 * lowest requested rank first, moves its entry to that rank among the others (a rank past the end puts it last). `scoreRank` is the rank
 * the score alone gives; `rank` is the final one. The service never lets two overrides ask for the same rank; should such data exist anyway,
 * the entry with the better score rank gets that rank and the other lands right behind it (never silently ahead of it).
 */
export function rankEntries(items: RankInput[]): Ranked[] {
  const byScore = [...items].sort((a, b) => b.score - a.score || collator.compare(a.name, b.name) || collator.compare(a.id, b.id));
  const scoreRank = new Map(byScore.map((item, index) => [item.id, index + 1]));
  const order = byScore.filter((item) => item.override === null);
  byScore
    .filter((item) => item.override !== null)
    .sort((a, b) => a.override! - b.override! || (scoreRank.get(b.id)! - scoreRank.get(a.id)!))
    .forEach((item) => order.splice(Math.min(item.override! - 1, order.length), 0, item));
  return order.map((item, index) => ({ id: item.id, scoreRank: scoreRank.get(item.id)!, rank: index + 1 }));
}

// --- Status -------------------------------------------------------------------------------------------------------------------------

export const PLAN_STATUS_LABEL: Record<AuditPlanStatus, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Awaiting approval",
  RETURNED: "Sent back",
  APPROVED: "Approved",
  SUPERSEDED: "Superseded",
};

/** The statuses in which entries, overrides and capacity can change. */
export const EDITABLE_STATUSES: AuditPlanStatus[] = ["DRAFT", "RETURNED"];
/** The statuses of a revision still on its way to approval: there is at most one per year. */
export const OPEN_STATUSES: AuditPlanStatus[] = ["DRAFT", "SUBMITTED", "RETURNED"];

export const ENTRY_KIND_LABEL: Record<AuditPlanEntryKind, string> = { SYSTEM: "System", BOUNDARY: "Compliance Boundary", CONTROL: "Organization Control" };

// --- Permission ---------------------------------------------------------------------------------------------------------------------

/** Who may read a plan: Internal Auditors and Admins. */
export const ROLES_ALLOWED_TO_READ_AUDIT_PLANS: UserRole[] = ["INTERNAL_AUDITOR", "ADMIN"];
/** Who drafts, edits, submits and revises a plan, and starts or links its audits: Internal Auditors only. An Admin is refused too. */
export const ROLES_ALLOWED_TO_WRITE_AUDIT_PLANS: UserRole[] = ["INTERNAL_AUDITOR"];
/** Who approves or sends back a submitted plan: Admins only. A Compliance Manager's work is audited, so they can't. */
export const ROLES_ALLOWED_TO_DECIDE_AUDIT_PLANS: UserRole[] = ["ADMIN"];

export const FROZEN_REFUSAL = "This Audit Plan is not a draft any more and can't be changed. Make a new revision to change an approved plan.";
export const NOT_SUBMITTED_REFUSAL = "This Audit Plan is not awaiting approval.";
export const NOT_EDITABLE_SUBMIT_REFUSAL = "Only a draft or a plan sent back can be submitted.";
export const EMPTY_PLAN_REFUSAL = "Add at least one entry before submitting the plan.";
export const NOT_APPROVED_REFUSAL = "Only the approved Audit Plan starts or links Internal Audits.";
export const NOT_IN_PLAN_REFUSAL = "Only an entry inside the plan's capacity starts or links an Internal Audit.";

// --- Input --------------------------------------------------------------------------------------------------------------------------

export const MAX_REASON_LENGTH = 2000;
export const MAX_ENTRIES_PER_REQUEST = 200;

const reason = z
  .string()
  .max(MAX_REASON_LENGTH)
  .transform((text) => text.trim())
  .refine((text) => text.length > 0, "A reason is required.");

export const createAuditPlanSchema = z.object({
  year: z.number().int().min(2000).max(2100),
  capacity: z.number().int().min(1).max(200).optional(),
});

export const updateAuditPlanSchema = z.object({ capacity: z.number().int().min(1).max(200) });

export const addEntriesSchema = z.object({
  entries: z
    .array(z.object({ kind: z.enum(["SYSTEM", "BOUNDARY", "CONTROL"]), id: z.string().min(1) }))
    .min(1, "Choose at least one entry.")
    .max(MAX_ENTRIES_PER_REQUEST),
});

/** `rank: null` removes the override. A reason is required either way. */
export const overrideSchema = z.object({ rank: z.number().int().min(1).nullable(), reason });

/** The quarter of the plan's year an entry is planned for; `null` clears it. The key is required. */
export const plannedQuarterSchema = z.object({ quarter: z.number().int().min(1).max(4).nullable() });

export const returnSchema = z.object({ reason });

/** Starts an Internal Audit from an entry, or links an existing one. */
export const entryAuditSchema = z.discriminatedUnion("action", [
  z.object({
    action: z.literal("start"),
    dueDate: calendarDate,
    title: z.string().trim().max(200).optional(),
    /** The Controls the audit verifies; a Control entry's own Control when left out. */
    controlIds: z.array(z.string().min(1)).max(500).optional(),
  }),
  z.object({ action: z.literal("link"), internalAuditId: z.string().min(1) }),
]);

// --- Shapes -------------------------------------------------------------------------------------------------------------------------

/** What approval stores for an entry (`AuditPlanEntry.frozen`). */
export type FrozenEntry = {
  name: string;
  parts: ScoreParts;
  scoreRank: number;
  rank: number;
  inPlan: boolean;
};

export type OverrideRecord = {
  id: string;
  /** Null: the override was removed. */
  rank: number | null;
  reason: string;
  scoreRank: number;
  byName: string | null;
  at: string;
};

export type EntryView = {
  id: string;
  kind: AuditPlanEntryKind;
  subjectId: string;
  name: string;
  rank: number;
  scoreRank: number;
  inPlan: boolean;
  /** The quarter (1 to 4) of the plan's year it is planned for, or null when none is set (#683). */
  plannedQuarter: number | null;
  parts: ScoreParts;
  /** The override in force (the newest history row, when its rank is set). */
  override: { rank: number; reason: string; byName: string | null; at: string } | null;
  /** Every override ever made on the entry, oldest first, including removals. */
  overrideHistory: OverrideRecord[];
  internalAudit: { id: string; title: string; status: string; dueDate: string } | null;
};

export type PlanSummary = {
  id: string;
  year: number;
  revision: number;
  status: AuditPlanStatus;
  capacity: number;
  entryCount: number;
  submittedAt: string | null;
  approvedAt: string | null;
  returnReason: string | null;
};

export type PlanDetail = PlanSummary & {
  createdByName: string | null;
  submittedByName: string | null;
  approvedByName: string | null;
  returnedByName: string | null;
  returnedAt: string | null;
  /** When the scores were taken: the approval moment for an approved plan, null for one still open (its scores are live). */
  scoredAt: string | null;
  /** Entries by rank. */
  entries: EntryView[];
  /** Every revision of the year, newest first. */
  revisions: { id: string; revision: number; status: AuditPlanStatus }[];
};
