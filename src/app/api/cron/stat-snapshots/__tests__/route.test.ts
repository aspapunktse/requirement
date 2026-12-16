import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

// The route is only the secret check around `recordStatSnapshots`, which `src/lib/__tests__/stat-snapshots.test.ts`
// drives against the database with its own Users. A real run here would cover every User in the shared test
// database and write snapshots for other files' fixtures, so the job is replaced by a spy: a refused request
// never reaching it is what "writes nothing" means.
const record = vi.hoisted(() => vi.fn());
vi.mock("@/lib/stat-snapshots", () => ({ recordStatSnapshots: record }));
const recordCompliance = vi.hoisted(() => vi.fn());
vi.mock("@/lib/compliance-snapshots", () => ({ recordComplianceSnapshots: recordCompliance }));
// Likewise the Recurring Internal Audit runs (#475), which `src/app/api/recurring-internal-audits/__tests__` drives against the database.
const recordRuns = vi.hoisted(() => vi.fn());
vi.mock("@/lib/recurring-audits", () => ({ createDueRecurringRuns: recordRuns }));

// And the Vendor review opening (#568), which `src/lib/__tests__/vendor-reviews.test.ts` drives against the database.
const openReviews = vi.hoisted(() => vi.fn());
vi.mock("@/lib/vendor-reviews", () => ({ openDueVendorReviews: openReviews }));

// And the Evidence renewal opening (#577), which `src/lib/__tests__/evidence-renewal-schedule.test.ts` drives against the database.
const openRenewals = vi.hoisted(() => vi.fn());
vi.mock("@/lib/evidence-renewal-schedule", () => ({ openDueEvidenceRenewals: openRenewals }));

import { GET } from "../route";

const call = (authorization?: string) =>
  GET(new NextRequest("http://localhost/api/cron/stat-snapshots", { headers: authorization ? { authorization } : {} }));
const original = process.env.CRON_SECRET;
const runsSummary = { templates: 2, created: 1, existing: 1, skipped: 0, failed: 0 };
const reviewsSummary = { programmes: 1, opened: 1, existing: 0, advanced: 0, failed: 0 };
const renewalsSummary = { setups: 2, opened: 1, existing: 1, failed: 0 };
const complianceRun = { day: "2026-10-24", systemRows: 3, boundaryRows: 1, thinned: 0, failed: false };

beforeEach(() => {
  process.env.CRON_SECRET = "test-cron-secret";
  record.mockReset();
  record.mockResolvedValue({ day: "2026-10-24", users: 2, recorded: 5, failedUsers: 0 });
  recordCompliance.mockReset();
  recordCompliance.mockResolvedValue(complianceRun);
  recordRuns.mockReset();
  recordRuns.mockResolvedValue(runsSummary);
  openReviews.mockReset();
  openReviews.mockResolvedValue(reviewsSummary);
  openRenewals.mockReset();
  openRenewals.mockResolvedValue(renewalsSummary);
});

afterEach(() => {
  if (original === undefined) delete process.env.CRON_SECRET;
  else process.env.CRON_SECRET = original;
});

describe("GET /api/cron/stat-snapshots (#227)", () => {
  it("refuses a request without the secret and does not run the job", async () => {
    expect((await call()).status).toBe(401);
    expect(record).not.toHaveBeenCalled();
    expect(recordCompliance).not.toHaveBeenCalled();
    expect(recordRuns).not.toHaveBeenCalled();
    expect(openReviews).not.toHaveBeenCalled();
    expect(openRenewals).not.toHaveBeenCalled();
  });

  it("refuses a wrong secret and does not run the job", async () => {
    expect((await call("Bearer nope")).status).toBe(401);
    expect((await call("test-cron-secret")).status).toBe(401);
    expect((await call("Bearer test-cron-secretx")).status).toBe(401);
    expect(record).not.toHaveBeenCalled();
  });

  it("refuses everything when CRON_SECRET is not configured", async () => {
    delete process.env.CRON_SECRET;
    expect((await call("Bearer undefined")).status).toBe(401);
    expect((await call("Bearer ")).status).toBe(401);
    expect(record).not.toHaveBeenCalled();
  });

  it("runs the job once with the right secret and returns its summary", async () => {
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ day: "2026-10-24", users: 2, recorded: 5, failedUsers: 0, compliance: complianceRun, recurringAudits: runsSummary, vendorReviews: reviewsSummary, evidenceRenewals: renewalsSummary });
    expect(record).toHaveBeenCalledTimes(1);
  });

  it("answers 500 when any User failed, so the failure shows in Vercel", async () => {
    record.mockResolvedValue({ day: "2026-10-24", users: 2, recorded: 3, failedUsers: 1 });
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect((await response.json()).failedUsers).toBe(1);
  });

  it("answers 500 when the compliance snapshots failed, and still recorded the User snapshots (#466)", async () => {
    recordCompliance.mockResolvedValue({ ...complianceRun, failed: true });
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect(record).toHaveBeenCalledTimes(1);
  });

  it("still records the compliance snapshots when the User snapshots throw, and answers 500 (#466)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    record.mockRejectedValue(new Error("boom"));
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect(recordCompliance).toHaveBeenCalledTimes(1);
    expect((await response.json()).compliance).toEqual(complianceRun);
  });

  it("makes the Recurring Internal Audit runs after a valid request, and answers 500 when a template failed or the job threw (#475)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await call("Bearer test-cron-secret")).status).toBe(200);
    expect(recordRuns).toHaveBeenCalledTimes(1);

    recordRuns.mockResolvedValue({ ...runsSummary, failed: 1 });
    expect((await call("Bearer test-cron-secret")).status).toBe(500);

    // The runs failing never stops the snapshots: both ran.
    recordRuns.mockRejectedValue(new Error("boom"));
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ recurringAudits: { error: expect.any(String) }, compliance: complianceRun });
  });

  it("still makes the runs when the User snapshots throw (#475)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    record.mockRejectedValue(new Error("boom"));
    expect((await call("Bearer test-cron-secret")).status).toBe(500);
    expect(recordRuns).toHaveBeenCalledTimes(1);
  });

  it("opens the Vendor reviews after a valid request, and a failure there answers 500 without stopping the other jobs (#568)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await call("Bearer test-cron-secret")).status).toBe(200);
    expect(openReviews).toHaveBeenCalledTimes(1);

    openReviews.mockResolvedValue({ ...reviewsSummary, failed: 1 });
    expect((await call("Bearer test-cron-secret")).status).toBe(500);

    openReviews.mockRejectedValue(new Error("boom"));
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ vendorReviews: { error: expect.any(String) }, recurringAudits: runsSummary });
  });

  it("still opens the Vendor reviews when the Recurring Internal Audit runs throw (#568)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    recordRuns.mockRejectedValue(new Error("boom"));
    expect((await call("Bearer test-cron-secret")).status).toBe(500);
    expect(openReviews).toHaveBeenCalledTimes(1);
  });

  it("opens the Evidence renewal requests after a valid request, and a failure there answers 500 without stopping the other jobs (#577)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    expect((await call("Bearer test-cron-secret")).status).toBe(200);
    expect(openRenewals).toHaveBeenCalledTimes(1);

    openRenewals.mockResolvedValue({ ...renewalsSummary, failed: 1 });
    expect((await call("Bearer test-cron-secret")).status).toBe(500);

    openRenewals.mockRejectedValue(new Error("boom"));
    const response = await call("Bearer test-cron-secret");
    expect(response.status).toBe(500);
    expect(await response.json()).toMatchObject({ evidenceRenewals: { error: expect.any(String) }, vendorReviews: reviewsSummary });
  });

  it("still opens the Evidence renewal requests when the Vendor reviews throw (#577)", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    openReviews.mockRejectedValue(new Error("boom"));
    expect((await call("Bearer test-cron-secret")).status).toBe(500);
    expect(openRenewals).toHaveBeenCalledTimes(1);
  });
});
