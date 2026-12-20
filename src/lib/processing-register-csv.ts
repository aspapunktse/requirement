import { toCsv } from "@/lib/csv";
import type { RegisterExportRow } from "@/lib/processing-activities";
import { OUTCOME_LABELS, SAFEGUARD_LABELS, STATE_LABELS } from "@/lib/processing-activity-rules";

/**
 * The processing register (record of processing) as CSV (#648, slice 3 of #557): one row per Processing Activity the reader may read.
 * Cells are escaped, and a cell that starts like a formula is neutralised, by `toCsv` (`src/lib/csv.ts`). Pure.
 */
export const REGISTER_CSV_HEADER = [
  "Name",
  "Purpose",
  "Owner",
  "Categories of people",
  "Retention",
  "Recipients",
  "Systems",
  "Information Types",
  "Vendors",
  "Transfers",
  "State",
  "Screening",
  "Screening date",
  "DPIA decision",
  "DPIA decision date",
] as const;

/** A list in one cell: "; " between entries, since a name may hold a comma. */
const list = (entries: string[]) => entries.join("; ");
const day = (iso: string | undefined) => (iso ? iso.slice(0, 10) : "");

export function processingRegisterCsv(rows: readonly RegisterExportRow[]): string {
  return toCsv(
    REGISTER_CSV_HEADER,
    rows.map((row) => [
      row.name,
      row.purpose,
      row.owner,
      row.categoriesOfPeople,
      row.retention,
      row.recipients,
      list(row.systems),
      list(row.informationTypes),
      list(row.vendors),
      list(row.transfers.map((transfer) => `${transfer.country} (${SAFEGUARD_LABELS[transfer.safeguard]}${transfer.vendorName ? `, ${transfer.vendorName}` : ""})`)),
      STATE_LABELS[row.state],
      row.screening ? OUTCOME_LABELS[row.screening.outcome] : "",
      day(row.screening?.decidedAt),
      row.dpia ? OUTCOME_LABELS[row.dpia.outcome] : "",
      day(row.dpia?.decidedAt),
    ]),
  );
}
