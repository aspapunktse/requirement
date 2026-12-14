import type { Prisma, UserRole } from "@prisma/client";
import { SYSTEM_ACTOR } from "@/lib/change-events";
import { canReadOrganizationRisks } from "@/lib/risk-roles";
import { riskHref, SYSTEM_RISK_WHERE } from "@/lib/risks";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { canMarkFollowUpDone, formatDate, isOverdue, utcToday } from "@/lib/vendor-review-rules";

/**
 * Reading the follow-up actions of Vendor reviews (#570): shared by the review page, the Vendor page summary and the follow-up
 * page. Every query uses `tx`. A follow-up may link a Risk; the link (and the Risk's title) goes only to a reader who can read
 * that Risk, by the rule the Risk register uses (a Risk on a System the reader can see, or an Organization Risk for the roles that
 * read those). Nothing else says a link exists: no count, no placeholder.
 */

type Db = Prisma.TransactionClient;
type Actor = { id: string; role: UserRole };

/** The `where` for the Risks the user can read, by the Risk register's rule. */
export async function readableRisksWhere(tx: Db, user: Actor): Promise<Prisma.RiskWhereInput> {
  const systemWhere = await visibleSystemsWhere(user, tx);
  return { OR: [{ ...SYSTEM_RISK_WHERE, system: systemWhere }, ...(canReadOrganizationRisks(user) ? [{ systemId: null }] : [])] };
}

/** The ids among `ids` the user can read as Risks, by the Risk register's rule. */
export async function readableRiskIds(tx: Db, user: Actor, ids: string[]): Promise<Set<string>> {
  if (ids.length === 0) return new Set();
  const rows = await tx.risk.findMany({
    where: { id: { in: ids }, ...(await readableRisksWhere(tx, user)) },
    select: { id: true },
  });
  return new Set(rows.map((row) => row.id));
}

export type FollowUpView = {
  id: string;
  title: string;
  owner: { id: string; name: string };
  dueDate: string;
  overdue: boolean;
  done: null | { at: string; by: string };
  /** The linked Risk, only when the reader can read it. */
  risk: null | { id: string; title: string; href: string };
  canMarkDone: boolean;
  /** The due date of the review that made it, so a carried-over action says where it came from. */
  fromReviewDue: string;
};

const FOLLOW_UP_SELECT = {
  id: true,
  title: true,
  ownerId: true,
  dueDate: true,
  riskId: true,
  doneAt: true,
  doneById: true,
  owner: { select: { id: true, name: true } },
  risk: { select: { id: true, title: true, systemId: true } },
  review: { select: { reviewerId: true, dueDate: true } },
} satisfies Prisma.VendorReviewFollowUpSelect;

type Row = Prisma.VendorReviewFollowUpGetPayload<{ select: typeof FOLLOW_UP_SELECT }>;

/** Shapes follow-up rows for one reader: the Risk link only if readable, "done by" as a name, who may mark each done. */
export async function toFollowUpViews(tx: Db, user: Actor, rows: Row[], now = new Date()): Promise<FollowUpView[]> {
  const today = utcToday(now);
  const readable = await readableRiskIds(tx, user, rows.map((row) => row.riskId).filter((id): id is string => id !== null));
  const doers = await tx.user.findMany({ where: { id: { in: [...new Set(rows.map((row) => row.doneById).filter((id): id is string => id !== null && id !== SYSTEM_ACTOR))] } }, select: { id: true, name: true } });
  const names = new Map(doers.map((person) => [person.id, person.name]));
  return rows.map((row) => ({
    id: row.id,
    title: row.title,
    owner: row.owner,
    dueDate: formatDate(row.dueDate),
    overdue: row.doneAt === null && isOverdue(row.dueDate, today),
    done: row.doneAt && { at: row.doneAt.toISOString(), by: (row.doneById && names.get(row.doneById)) || "Unknown user" },
    risk: row.risk && readable.has(row.risk.id) ? { id: row.risk.id, title: row.risk.title, href: riskHref({ id: row.risk.id, system: row.risk.systemId ? { id: row.risk.systemId } : null }) } : null,
    canMarkDone: row.doneAt === null && canMarkFollowUpDone(user, row, row.review),
    fromReviewDue: formatDate(row.review.dueDate),
  }));
}

const ORDER = [{ dueDate: "asc" }, { createdAt: "asc" }, { id: "asc" }] satisfies Prisma.VendorReviewFollowUpOrderByWithRelationInput[];

/** The follow-ups a review made (done or not), oldest due date first. */
export async function followUpsOfReview(tx: Db, user: Actor, reviewId: string, now?: Date) {
  return toFollowUpViews(tx, user, await tx.vendorReviewFollowUp.findMany({ where: { reviewId }, select: FOLLOW_UP_SELECT, orderBy: ORDER }), now);
}

/** The open follow-ups of a Vendor made by reviews other than `exceptReviewId`, with their original owner and date. */
export async function openFollowUpsOfVendor(tx: Db, user: Actor, vendorId: string, exceptReviewId?: string, now?: Date) {
  const rows = await tx.vendorReviewFollowUp.findMany({
    where: { vendorId, doneAt: null, ...(exceptReviewId && { reviewId: { not: exceptReviewId } }) },
    select: FOLLOW_UP_SELECT,
    orderBy: ORDER,
  });
  return toFollowUpViews(tx, user, rows, now);
}

export { FOLLOW_UP_SELECT };
