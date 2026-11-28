/**
 * The posture brief's rules (#468): pure, no database, no clock of its own. A brief covers one System over a date range
 * (inclusive UTC days) and asks, per Control, whether its status was Fulfilled for the whole period and whether its Evidence
 * covered the whole period. Both answers are computed from records, never stored.
 */

const DAY_MS = 86_400_000;
/** The longest period a brief covers (five years): a sanity bound, so one request can't read the whole history of a large System. */
export const MAX_PERIOD_DAYS = 366 * 5;
/** The period the page opens with: the last 90 days up to and including today. */
export const DEFAULT_PERIOD_DAYS = 90;

export type Period = {
  /** `YYYY-MM-DD`, the first day of the period. */
  from: string;
  /** `YYYY-MM-DD`, the last day of the period (inclusive). */
  to: string;
  /** Midnight UTC at the start of `from`. */
  start: Date;
  /** Midnight UTC after `to` (exclusive). */
  end: Date;
  days: number;
};

const DAY_FORMAT = /^\d{4}-\d{2}-\d{2}$/;

function parseDay(raw: string): Date | null {
  if (!DAY_FORMAT.test(raw)) return null;
  const date = new Date(`${raw}T00:00:00.000Z`);
  return Number.isNaN(date.getTime()) || date.toISOString().slice(0, 10) !== raw ? null : date;
}

const isoDay = (date: Date) => date.toISOString().slice(0, 10);

export function defaultPeriod(now: Date): Period {
  const to = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
  const from = new Date(to.getTime() - (DEFAULT_PERIOD_DAYS - 1) * DAY_MS);
  return { from: isoDay(from), to: isoDay(to), start: from, end: new Date(to.getTime() + DAY_MS), days: DEFAULT_PERIOD_DAYS };
}

/**
 * The period a request asks for. Both dates missing gives the default; one missing, a malformed date, an end before the start,
 * an end in the future or a period longer than `MAX_PERIOD_DAYS` gives an error message to show next to the form.
 */
export function parsePeriod(rawFrom: string | undefined, rawTo: string | undefined, now: Date): { ok: true; period: Period } | { ok: false; error: string } {
  if (rawFrom === undefined && rawTo === undefined) return { ok: true, period: defaultPeriod(now) };
  if (rawFrom === undefined || rawTo === undefined) return { ok: false, error: "Give both a start and an end date." };
  const from = parseDay(rawFrom);
  const to = parseDay(rawTo);
  if (!from || !to) return { ok: false, error: "Dates are written as YYYY-MM-DD." };
  if (to.getTime() < from.getTime()) return { ok: false, error: "The end date is before the start date." };
  const today = defaultPeriod(now).to;
  if (isoDay(to) > today) return { ok: false, error: "The end date can't be in the future." };
  const days = Math.round((to.getTime() - from.getTime()) / DAY_MS) + 1;
  if (days > MAX_PERIOD_DAYS) return { ok: false, error: "A brief covers at most five years." };
  return { ok: true, period: { from: rawFrom, to: rawTo, start: from, end: new Date(to.getTime() + DAY_MS), days } };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Status over the period

/** One row of a Control Assessment's status history (ADR 0019). `by` is null when the app did not record a person. */
export type HistoryRow = { changedAt: Date; fromStatus: string | null; toStatus: string; by: string | null };

export type StatusChangeLine = { at: Date; from: string | null; to: string; by: string | null };

export type ControlTimeline =
  /** No history row exists for this Control: the status before today is unknown (history started with #456, and seeded rows record none). */
  | { kind: "unknown" }
  | {
      kind: "known";
      /** The stored status when the period began; null when the Assessment did not exist yet (it was created inside the period). */
      startStatus: string | null;
      /** The stored status when the period ended. */
      endStatus: string;
      /** The changes inside the period, oldest first, with their authors. */
      changes: StatusChangeLine[];
      /** Whole days of the period spent Fulfilled (rounded). */
      fulfilledDays: number;
      /** Fulfilled from the first moment to the last, with no change in between. */
      continuous: boolean;
    };

/**
 * What the Control's status was across `period`, from its history `rows` (every row up to the period's end, any order). The
 * status at the start is the last row before it, or, when the first row is inside the period, that row's `fromStatus`. Only the
 * stored Assessment status is in the history: a status a Control takes from the Organization or a Provider is not.
 */
export function controlTimeline(rows: HistoryRow[], period: Pick<Period, "start" | "end">): ControlTimeline {
  if (rows.length === 0) return { kind: "unknown" };
  const sorted = [...rows].sort((a, b) => a.changedAt.getTime() - b.changedAt.getTime());
  const before = sorted.filter((r) => r.changedAt.getTime() < period.start.getTime());
  const inside = sorted.filter((r) => r.changedAt.getTime() >= period.start.getTime() && r.changedAt.getTime() < period.end.getTime());
  if (before.length === 0 && inside.length === 0) return { kind: "unknown" };
  const startStatus = before.length > 0 ? before[before.length - 1].toStatus : inside[0].fromStatus;
  const endStatus = inside.length > 0 ? inside[inside.length - 1].toStatus : startStatus!;
  let fulfilledMs = 0;
  let cursor = period.start.getTime();
  let status = startStatus;
  for (const row of inside) {
    if (status === "FULFILLED") fulfilledMs += row.changedAt.getTime() - cursor;
    cursor = row.changedAt.getTime();
    status = row.toStatus;
  }
  if (status === "FULFILLED") fulfilledMs += period.end.getTime() - cursor;
  return {
    kind: "known",
    startStatus,
    endStatus,
    changes: inside.map((r) => ({ at: r.changedAt, from: r.fromStatus, to: r.toStatus, by: r.by })),
    fulfilledDays: Math.round(fulfilledMs / DAY_MS),
    continuous: startStatus === "FULFILLED" && inside.length === 0,
  };
}

// ---------------------------------------------------------------------------------------------------------------------------
// Evidence over the period

/** An Evidence record reduced to the dates the coverage rule reads: `expiresAt` is the effective expiry (null = never). */
export type CoverageItem = { collectedAt: Date; expiresAt: Date | null };

export type EvidenceCoverage = {
  /** `none`: no Evidence covered any moment of the period. `full`: some Evidence covered every moment. `partial`: there were gaps. */
  state: "none" | "partial" | "full";
  /** Whole days of the period with no valid Evidence (rounded). */
  uncoveredDays: number;
  /** The uncovered stretches, oldest first: `from` inclusive, `to` exclusive. */
  gaps: { from: Date; to: Date }[];
};

/** Evidence is valid from `collectedAt` until its effective expiry. Coverage is the union of those stretches inside the period. */
export function evidenceCoverage(items: CoverageItem[], period: Pick<Period, "start" | "end">): EvidenceCoverage {
  const start = period.start.getTime();
  const end = period.end.getTime();
  const spans = items
    .map((i) => ({ from: Math.max(i.collectedAt.getTime(), start), to: Math.min(i.expiresAt ? i.expiresAt.getTime() : Infinity, end) }))
    .filter((s) => s.to > s.from)
    .sort((a, b) => a.from - b.from);
  const gaps: { from: Date; to: Date }[] = [];
  let cursor = start;
  for (const span of spans) {
    if (span.from > cursor) gaps.push({ from: new Date(cursor), to: new Date(span.from) });
    cursor = Math.max(cursor, span.to);
  }
  if (cursor < end) gaps.push({ from: new Date(cursor), to: new Date(end) });
  const uncoveredMs = gaps.reduce((sum, g) => sum + (g.to.getTime() - g.from.getTime()), 0);
  return {
    state: spans.length === 0 ? "none" : gaps.length === 0 ? "full" : "partial",
    uncoveredDays: Math.round(uncoveredMs / DAY_MS),
    gaps,
  };
}
