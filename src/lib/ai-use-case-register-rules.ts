import type { ReviewStatusValue, RiskTierValue } from "@/lib/ai-use-case-rules";
import { RISK_TIERS } from "@/lib/ai-use-case-rules";
import type { ChipTone } from "@/lib/status-tones";

/**
 * The pure rules of the AI use case register (#656, slice 3 of #559; design proposals A and C): the lanes, the counts, the edit
 * form's impact note and the address. Client-safe: nothing here reads the database, and nothing is stored.
 */

export type Lane = "back" | "pending" | "rejected" | "approved";
export const LANES: { key: Lane; title: string; note: string; tone: "warn" | "ok" | "danger" | "" }[] = [
  { key: "back", title: "Back in review", note: "A change since the last decision", tone: "warn" },
  { key: "pending", title: "Pending review", note: "Not decided yet", tone: "" },
  { key: "rejected", title: "Rejected", note: "Rejected by the AI Review Group", tone: "danger" },
  { key: "approved", title: "Approved", note: "Approved by the AI Review Group", tone: "ok" },
];

export const TIER_TONES: Record<RiskTierValue, ChipTone> = { MINIMAL: "success", LIMITED: "neutral", HIGH: "warn", PROHIBITED: "danger" };

type LaneFacts = { reviewStatus: ReviewStatusValue; reviewCycle: number; latestDecision: { cycle: number } | null };

/**
 * The one lane a use case is in. "Back in review" is pending with a decision on an earlier review cycle; "Pending" was never
 * decided. A change while pending moves the cycle on but, with no decision, leaves it Pending.
 */
export function laneOf(item: LaneFacts): Lane {
  if (item.reviewStatus === "APPROVED") return "approved";
  if (item.reviewStatus === "REJECTED") return "rejected";
  return item.latestDecision && item.latestDecision.cycle < item.reviewCycle ? "back" : "pending";
}

export function lanesFor<T extends LaneFacts>(items: T[], filter: Lane | null) {
  return LANES.filter((lane) => !filter || lane.key === filter).map((lane) => ({ ...lane, items: items.filter((item) => laneOf(item) === lane.key) }));
}

export function laneCounts(items: LaneFacts[]): Record<Lane, number> {
  const counts: Record<Lane, number> = { back: 0, pending: 0, rejected: 0, approved: 0 };
  for (const item of items) counts[laneOf(item)] += 1;
  return counts;
}

export function tierCounts(items: { riskTier: RiskTierValue }[]): Record<RiskTierValue, number> {
  const counts = Object.fromEntries(RISK_TIERS.map((tier) => [tier, 0])) as Record<RiskTierValue, number>;
  for (const item of items) counts[item.riskTier] += 1;
  return counts;
}

/** The Systems of the System view: the viewer's own first, each group by name. */
export function ownFirst<T extends { ownerId: string; name: string }>(systems: T[], userId: string): T[] {
  return [...systems].sort((a, b) => Number(b.ownerId === userId) - Number(a.ownerId === userId) || a.name.localeCompare(b.name));
}

export type RegisterView = "register" | "system" | "group";
export type RegisterQuery = { view: RegisterView; state: Lane | null; tier: RiskTierValue | null; system: string | null; selected: string | null };

const one = (value: string | string[] | undefined) => (typeof value === "string" && value !== "" ? value : null);

export function parseRegisterQuery(params: Record<string, string | string[] | undefined>): RegisterQuery {
  const view = one(params.view);
  const state = one(params.state);
  const tier = one(params.tier);
  return {
    view: view === "system" || view === "group" ? view : "register",
    state: LANES.find((lane) => lane.key === state)?.key ?? null,
    tier: RISK_TIERS.find((entry) => entry === tier) ?? null,
    system: one(params.system),
    selected: one(params.selected),
  };
}

export function registerHref({ view, state, tier, system, selected }: Partial<RegisterQuery>): string {
  const params = new URLSearchParams();
  if (view && view !== "register") params.set("view", view);
  if (state) params.set("state", state);
  if (tier) params.set("tier", tier);
  if (system) params.set("system", system);
  if (selected) params.set("selected", selected);
  const query = params.toString();
  return query ? `/systems/ai-use-cases?${query}` : "/systems/ai-use-cases";
}

export type EditValues = {
  name: string;
  ownerId: string;
  intendedUse: string;
  modelReference: string;
  dataCategories: string[];
  informationTypeIds: string[];
  humanOversight: string;
  riskTier: RiskTierValue;
};

const sameSet = (a: string[], b: string[]) => {
  const one = new Set(a);
  const other = new Set(b);
  return one.size === other.size && [...one].every((entry) => other.has(entry));
};

/**
 * What saving the form would change, as `updateAiUseCase` judges it: `material` changes start a new review cycle, `logged` ones
 * are only written to the history. Data categories count as a set, ignoring case and order.
 */
export function editImpact(before: EditValues, after: EditValues): { material: string[]; logged: string[] } {
  const material: string[] = [];
  const logged: string[] = [];
  const lower = (list: string[]) => list.map((entry) => entry.trim().toLowerCase());
  if (after.modelReference.trim() !== before.modelReference) material.push("model reference");
  if (!sameSet(lower(before.dataCategories), lower(after.dataCategories))) material.push("data categories");
  else if (before.dataCategories.join("\u0000") !== after.dataCategories.map((entry) => entry.trim()).join("\u0000")) logged.push("data category order or case");
  if (!sameSet(before.informationTypeIds, after.informationTypeIds)) material.push("Information Types");
  if (after.riskTier !== before.riskTier) material.push("risk tier");
  if (after.name.trim() !== before.name) logged.push("name");
  if (after.ownerId !== before.ownerId) logged.push("owner");
  if (after.intendedUse.trim() !== before.intendedUse) logged.push("intended use");
  if (after.humanOversight.trim() !== before.humanOversight) logged.push("human oversight");
  return { material, logged };
}
