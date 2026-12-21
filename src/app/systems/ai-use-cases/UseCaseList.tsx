import Link from "next/link";
import { StatusChip } from "@/components/ui/StatusChip";
import type { UseCaseListItem } from "@/lib/ai-use-cases";
import { REVIEW_STATUS_LABELS, RISK_TIER_LABELS, type RiskTierValue } from "@/lib/ai-use-case-rules";
import type { ChipTone } from "@/lib/status-tones";

export const TIER_TONES: Record<RiskTierValue, ChipTone> = { MINIMAL: "success", LIMITED: "neutral", HIGH: "warn", PROHIBITED: "danger" };

/** AI Use Cases as a table (#654): name, System, owner, EU AI Act risk tier and review status. The tier is a word first, colour second. */
export function UseCaseList({ items, showSystem = true }: { items: UseCaseListItem[]; showSystem?: boolean }) {
  if (items.length === 0) return <p className="text-rg-muted">No AI Use Case you can read.</p>;
  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="text-rg-muted">
          <th className="py-1 pr-3">Use case</th>
          {showSystem && <th className="py-1 pr-3">System</th>}
          <th className="py-1 pr-3">Owner</th>
          <th className="py-1 pr-3">Risk tier</th>
          <th className="py-1">Review</th>
        </tr>
      </thead>
      <tbody>
        {items.map((item) => (
          <tr key={item.id} className="border-t border-rg-line">
            <td className="py-2 pr-3">
              <Link href={`/systems/ai-use-cases/${item.id}`}>{item.name}</Link>
            </td>
            {showSystem && (
              <td className="py-2 pr-3">
                <Link href={`/systems/${item.systemId}`}>{item.systemName}</Link>
              </td>
            )}
            <td className="py-2 pr-3">{item.ownerName}</td>
            <td className="py-2 pr-3">
              <StatusChip tone={TIER_TONES[item.riskTier]}>{RISK_TIER_LABELS[item.riskTier]}</StatusChip>
            </td>
            <td className="py-2">{REVIEW_STATUS_LABELS[item.reviewStatus]}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
