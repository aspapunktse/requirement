import { Spark } from "@/components/HomeGraphics";
import { formatCompliancePercentage } from "@/lib/requirement-status-rules";
import type { ComplianceTrendPoint } from "@/lib/compliance-snapshots";

/**
 * A small Compliance Percentage trend from the daily snapshots (#466), for a Framework on the System page and on the Boundary
 * page. Days with nothing applicable (no percentage) are left out of the line. Under two points there is no trend to draw, so a
 * short note says when it will appear.
 */
export function ComplianceTrend({ points, label }: { points: ComplianceTrendPoint[]; label: string }) {
  const measured = points.filter((point) => point.percentage !== null);
  if (measured.length < 2) {
    return (
      <p className="muted" data-testid="compliance-trend-pending" style={{ fontSize: 12, margin: 0 }}>
        Trend available once two daily snapshots are recorded.
      </p>
    );
  }
  const first = measured[0];
  const last = measured[measured.length - 1];
  const summary = `${label}: ${formatCompliancePercentage(first.percentage)} on ${first.day}, ${formatCompliancePercentage(last.percentage)} on ${last.day}`;
  return (
    <div data-testid="compliance-trend" role="img" aria-label={summary} title={summary} style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <Spark values={measured.map((point) => point.percentage as number)} width={120} height={30} />
      <span className="muted" style={{ fontSize: 12 }}>
        {formatCompliancePercentage(first.percentage)} → {formatCompliancePercentage(last.percentage)} since {first.day}
      </span>
    </div>
  );
}
