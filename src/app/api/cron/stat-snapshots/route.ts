import { timingSafeEqual } from "node:crypto";
import { NextRequest, NextResponse } from "next/server";
import { recordStatSnapshots, type StatSnapshotRun } from "@/lib/stat-snapshots";
import { recordComplianceSnapshots } from "@/lib/compliance-snapshots";
import { createDueRecurringRuns, type RecurringRunSummary } from "@/lib/recurring-audits";

export const dynamic = "force-dynamic";
// One User at a time, a dozen queries each: allow a long run as the number of Users grows.
export const maxDuration = 60;

/** True only when `CRON_SECRET` is set and the request carries it as `Authorization: Bearer <secret>`. */
function hasCronSecret(request: NextRequest): boolean {
  const secret = process.env.CRON_SECRET;
  if (!secret) return false;
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  const expected = Buffer.from(`Bearer ${secret}`);
  return given.length === expected.length && timingSafeEqual(given, expected);
}

/**
 * The daily stat-snapshots job (#227), the daily compliance snapshots (#466) and the Recurring Internal Audit runs (#475), called by Vercel cron (the `crons` entry in `vercel.json`).
 * The job runs via Vercel cron, which sends `CRON_SECRET` (set it in Vercel Production; JSON cannot hold this
 * comment). Public by design (there is no acting user), so it denies by default: no `CRON_SECRET` configured, or
 * a header that does not match, is a 401 and writes nothing.
 */
export async function GET(request: NextRequest) {
  if (!hasCronSecret(request)) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const now = new Date();
  // The compliance snapshots (#466) share this job but not its failures: each half runs whatever the other does.
  let run: StatSnapshotRun | null = null;
  try {
    run = await recordStatSnapshots(now);
  } catch (error) {
    console.error("stat snapshots failed", error);
  }
  const compliance = await recordComplianceSnapshots(now);
  // Nor do the Recurring Internal Audit runs (#475, draft audits, never launched): a template that failed is counted, the rest still ran.
  let recurringAudits: RecurringRunSummary | { error: string };
  try {
    recurringAudits = await createDueRecurringRuns(now);
  } catch (error) {
    console.error("recurring internal audit runs failed", error);
    recurringAudits = { error: "Recurring Internal Audit runs failed" };
  }
  const recurringFailed = "error" in recurringAudits || recurringAudits.failed > 0;
  const failed = run === null || run.failedUsers > 0 || compliance.failed || recurringFailed;
  return NextResponse.json({ ...(run ?? { error: "User stat snapshots failed" }), compliance, recurringAudits }, { status: failed ? 500 : 200 });
}
