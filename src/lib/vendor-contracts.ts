import type { Prisma, UserRole } from "@prisma/client";
import { visibleSystemsWhere } from "@/lib/system-visibility";

/**
 * Contract dates by System for a Vendor page (#567, #549). The dates are stored on each System (`contractRenewalDate`, a calendar
 * date, and `noticePeriodMonths`); this derives the notice deadline and lists only the Systems the viewer may read.
 */

type Actor = { id: string; role: UserRole };

/**
 * The notice deadline: the renewal date minus `noticeMonths` calendar months, as `YYYY-MM-DD`. Pure UTC calendar arithmetic, so
 * no time zone shifts the day. The day clamps to the last day of the target month (31 May minus 3 months is 28 February, or 29
 * in a leap year); 0 months gives the renewal date itself. Null when either input is missing or invalid.
 */
export function noticeDeadline(renewalDate: string | null, noticeMonths: number | null): string | null {
  if (!renewalDate || noticeMonths === null || !Number.isInteger(noticeMonths) || noticeMonths < 0) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(renewalDate);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const total = year * 12 + month - noticeMonths;
  const targetYear = Math.floor(total / 12);
  const targetMonth = total - targetYear * 12;
  const lastDay = new Date(Date.UTC(targetYear, targetMonth + 1, 0)).getUTCDate();
  const result = new Date(Date.UTC(targetYear, targetMonth, Math.min(day, lastDay)));
  result.setUTCFullYear(targetYear); // years below 100 would otherwise map to 19xx
  return result.toISOString().slice(0, 10);
}

export type VendorContractRow = {
  systemId: string;
  systemName: string;
  /** `YYYY-MM-DD`, or null when not set. */
  renewalDate: string | null;
  noticePeriodMonths: number | null;
  /** `YYYY-MM-DD`, or null (shown as Unknown) when the renewal date or the notice period is missing. */
  noticeDeadline: string | null;
};

/** Earliest notice deadline first, rows with an unknown deadline last; ties by System name, then id. */
export function sortContractRows(rows: VendorContractRow[]): VendorContractRow[] {
  return [...rows].sort((a, b) => {
    if (a.noticeDeadline !== b.noticeDeadline) {
      if (a.noticeDeadline === null) return 1;
      if (b.noticeDeadline === null) return -1;
      return a.noticeDeadline < b.noticeDeadline ? -1 : 1;
    }
    return a.systemName.localeCompare(b.systemName) || a.systemId.localeCompare(b.systemId);
  });
}

/** The contract rows of a Vendor's linked Systems the viewer can see. Call inside the caller's snapshot transaction. */
export async function loadVendorContracts(tx: Prisma.TransactionClient, user: Actor, vendorId: string): Promise<VendorContractRow[]> {
  const visible = await visibleSystemsWhere(user, tx);
  const systems = await tx.system.findMany({
    where: { AND: [visible, { vendorId }] },
    select: { id: true, name: true, contractRenewalDate: true, noticePeriodMonths: true },
  });
  return sortContractRows(
    systems.map((system) => {
      const renewalDate = system.contractRenewalDate?.toISOString().slice(0, 10) ?? null;
      return {
        systemId: system.id,
        systemName: system.name,
        renewalDate,
        noticePeriodMonths: system.noticePeriodMonths,
        noticeDeadline: noticeDeadline(renewalDate, system.noticePeriodMonths),
      };
    }),
  );
}
