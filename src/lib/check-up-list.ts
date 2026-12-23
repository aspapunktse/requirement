import type { CheckUpOutcome, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { listMyCheckUps } from "@/lib/check-up-tasks";
import { isCheckUpOpen, isCheckUpOverdue, checkUpRecipientId } from "@/lib/check-up-response-rules";
import { calendarDaysUntil, formatCalendarDate } from "@/lib/internal-audit-rules";
import { READ_SNAPSHOT } from "@/lib/read-transaction";

/**
 * The list beside the Check-up pages (#506). The Internal Auditor works the evaluation queue, so sees every Check-up of
 * the launched Internal Audits; every other role sees only the Check-ups addressed to them (`listMyCheckUps`), whatever
 * else they may read by deep link. Who sees "all" is decided here, on the role itself.
 */

export type CheckUpListRow = {
  id: string;
  code: string;
  title: string;
  /** The System's name, or "Organization". */
  target: string;
  auditTitle: string;
  dueDate: string;
  /** Calendar days from today to the due date (negative once past). */
  daysLeft: number | null;
  /** Who owns the target now; only in the Internal Auditor's list, null when the Control has no Control Owner. */
  recipient: { name: string } | null;
  answered: boolean;
  withdrawn: boolean;
  outcome: CheckUpOutcome | null;
  open: boolean;
  overdue: boolean;
};

export type CheckUpList = { seesAll: boolean; rows: CheckUpListRow[] };

const codeCollator = new Intl.Collator("en", { numeric: true });
const nameCollator = new Intl.Collator("en");

export async function loadCheckUpList(user: { id: string; role: UserRole }, now = new Date()): Promise<CheckUpList> {
  if (user.role !== "INTERNAL_AUDITOR") {
    const mine = await listMyCheckUps(user, now);
    return {
      seesAll: false,
      rows: mine.map((c) => ({
        id: c.id,
        code: c.control.code,
        title: c.control.title,
        target: c.systemName ?? "Organization",
        auditTitle: c.audit.title,
        dueDate: c.audit.dueDate,
        daysLeft: calendarDaysUntil(c.audit.dueDate, now),
        recipient: null,
        answered: c.answered,
        withdrawn: c.withdrawn,
        outcome: c.outcome,
        open: c.open,
        overdue: c.overdue,
      })),
    };
  }

  const found = await prisma.$transaction(async (tx) => {
    const rows = await tx.checkUp.findMany({
      where: { internalAudit: { status: "LAUNCHED" } },
      select: {
        id: true,
        control: { select: { code: true, title: true, ownerId: true } },
        system: { select: { name: true, ownerId: true } },
        internalAudit: { select: { title: true, status: true, dueDate: true } },
        response: { select: { id: true } },
        evaluation: { select: { outcome: true } },
        withdrawal: { select: { id: true } },
      },
    });
    const ids = rows.map((row) => checkUpRecipientId(row)).filter((id): id is string => id !== null);
    const users = await tx.user.findMany({ where: { id: { in: [...new Set(ids)] } }, select: { id: true, name: true } });
    return { rows, names: new Map(users.map((u) => [u.id, u.name])) };
  }, READ_SNAPSHOT);

  const rows = found.rows.map((row): CheckUpListRow => {
    const recipientId = checkUpRecipientId(row);
    const name = recipientId ? found.names.get(recipientId) : undefined;
    const state = {
      auditStatus: row.internalAudit.status,
      answered: row.response !== null,
      withdrawn: row.withdrawal !== null,
      dueDate: row.internalAudit.dueDate,
    };
    return {
      id: row.id,
      code: row.control.code,
      title: row.control.title,
      target: row.system?.name ?? "Organization",
      auditTitle: row.internalAudit.title,
      dueDate: formatCalendarDate(row.internalAudit.dueDate),
      daysLeft: calendarDaysUntil(formatCalendarDate(row.internalAudit.dueDate), now),
      recipient: name === undefined ? null : { name },
      answered: state.answered,
      withdrawn: state.withdrawn,
      outcome: row.evaluation?.outcome ?? null,
      open: isCheckUpOpen(state),
      overdue: isCheckUpOverdue(state, now),
    };
  });
  // Unfinished first, then soonest due, Control code and target.
  const unfinished = (r: CheckUpListRow) => Number(!r.withdrawn && r.outcome === null);
  rows.sort(
    (a, b) =>
      unfinished(b) - unfinished(a) ||
      a.dueDate.localeCompare(b.dueDate) ||
      codeCollator.compare(a.code, b.code) ||
      nameCollator.compare(a.target, b.target),
  );
  return { seesAll: true, rows };
}
