import { StatusChip } from "@/components/ui/StatusChip";
import { RISK_TIER_LABELS, type RiskTierValue } from "@/lib/ai-use-case-rules";
import { LANES, TIER_TONES, type Lane } from "@/lib/ai-use-case-register-rules";
import type { ChipTone } from "@/lib/status-tones";

/** The risk tier and review state of a use case (#656): a word first, colour second. */
export function TierChip({ tier }: { tier: RiskTierValue }) {
  return <StatusChip tone={TIER_TONES[tier]}>{RISK_TIER_LABELS[tier]}</StatusChip>;
}

const LANE_TONES: Record<Lane, ChipTone> = { back: "warn", pending: "accent", rejected: "danger", approved: "success" };

export function StateChip({ lane }: { lane: Lane }) {
  return <StatusChip tone={LANE_TONES[lane]}>{LANES.find((entry) => entry.key === lane)!.title}</StatusChip>;
}
