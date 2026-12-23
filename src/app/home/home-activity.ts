import type { ChangeEventAction, Prisma, UserRole } from "@prisma/client";
import { prisma } from "@/lib/prisma";
import { loadAttribution } from "@/lib/change-event-attribution";
import { CHANGE_EVENT_ACTION_LABEL, CHANGE_EVENT_ACTION_TONE } from "@/lib/change-event-labels";
import { READ_SNAPSHOT } from "@/lib/read-transaction";
import { visibleSystemsWhere } from "@/lib/system-visibility";
import { ACTIVITY_DAYS, ACTIVITY_MAX, SHOW_ACTIVITY } from "./home-config";
import type { HomeActivity } from "@/components/home-types";

/**
 * The roles that also see the System-less Change Events (requirement-database changes, the
 * Organization's own Control implementations, Check-up evaluations): the ones that curate or read
 * the whole catalog. Conservative by design (product-owner decision on #226, 2026-10-24): every other role
 * sees the events of the Systems it can see and nothing else.
 */
export const CATALOG_ACTIVITY_ROLES: UserRole[] = ["ADMIN", "COMPLIANCE_MANAGER", "INTERNAL_AUDITOR"];

const DAY_MS = 86_400_000;

/** Workpapers are private to Internal Auditors (#639), and so are the export packs built from them (#684). */
const INTERNAL_AUDITOR_ONLY_ACTIONS: ChangeEventAction[] = ["WORKPAPER_CHANGED", "AUDIT_PACK_EXPORTED"];

/**
 * The last `ACTIVITY_DAYS` days of Change Events the user may see, newest first, at most
 * `ACTIVITY_MAX`: those of the Systems `visibleSystemsWhere` lets them read, plus the System-less ones
 * for `CATALOG_ACTIVITY_ROLES`. The reads share one RepeatableRead snapshot, every query on `tx`.
 */
export async function loadRecentActivity(user: { id: string; role: UserRole }, now = new Date()): Promise<HomeActivity[]> {
  if (!SHOW_ACTIVITY) return [];
  const visible = await visibleSystemsWhere(user);
  const scope: Prisma.ChangeEventWhereInput[] = [{ system: { is: visible } }];
  // The other catalog roles are not shown the Internal Auditors' own events.
  if (CATALOG_ACTIVITY_ROLES.includes(user.role)) scope.push({ systemId: null, ...(user.role !== "INTERNAL_AUDITOR" && { action: { notIn: INTERNAL_AUDITOR_ONLY_ACTIONS } }) });
  const since = new Date(now.getTime() - ACTIVITY_DAYS * DAY_MS);

  return prisma.$transaction(
    async (tx) => {
      const events = await tx.changeEvent.findMany({
        where: { createdAt: { gte: since }, OR: scope },
        orderBy: [{ createdAt: "desc" }, { id: "desc" }],
        take: ACTIVITY_MAX,
        include: { system: { select: { id: true, name: true, ownerId: true } } },
      });
      // The person behind a Review Step decision or a Query is hidden from those who may not see them, as on
      // the System page (one shared rule, judged against each event's own System owner).
      const { who } = await loadAttribution(
        user,
        events.map((event) => ({ ...event, systemOwnerId: event.system?.ownerId ?? null })),
        tx,
      );

      return events.map(
        (event): HomeActivity => ({
          id: event.id,
          who: who({ ...event, systemOwnerId: event.system?.ownerId ?? null }),
          what: CHANGE_EVENT_ACTION_LABEL[event.action],
          ...(event.system && { target: event.system.name, href: `/systems/${event.system.id}` }),
          days: Math.max(0, Math.floor((now.getTime() - event.createdAt.getTime()) / DAY_MS)),
          tone: CHANGE_EVENT_ACTION_TONE[event.action],
        }),
      );
    },
    READ_SNAPSHOT,
  );
}
