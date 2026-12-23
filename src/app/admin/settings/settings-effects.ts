import type { AppSettingDefinition, AppSettingKey } from "@/lib/app-settings";
import { isAboveAppetite } from "@/lib/risk-appetite-text";
import { isStaleDraft, isUnderMet } from "@/app/systems/systems-logic";
import type { SystemRow } from "@/app/systems/systems-types";

/**
 * The "If you save this" line of each App Setting (#506): what the value being edited would mean, computed from the data as it
 * is now, by the same rules the app applies. A setting with no figure to compute says plainly what it governs. No Prisma.
 */

export type SettingFacts = {
  now: string;
  /** Every System. */
  systems: Pick<SystemRow, "name" | "status" | "updatedAt" | "met" | "applicable">[];
  /** Open Risks, rated or not. */
  openRisks: number;
  /** The current residual score of each open Risk that has a complete rating. */
  residualScores: number[];
  reviewGroups: { id: string; name: string; members: number }[];
  processingActivities: number;
  aiUseCases: number;
};

export type SettingEffect = { text: string; items: string[] };

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;
const SHOWN = 5;
const names = (list: string[]) => (list.length > SHOWN ? [...list.slice(0, SHOWN), `and ${list.length - SHOWN} more`] : list);

type Value = number | string | boolean;
type Effect = (next: Value, current: Value, facts: SettingFacts) => SettingEffect;

/** " Now N at X." when the edited value differs from the one in force. */
const versus = (next: Value, current: Value, count: (value: number) => number, unit: string) =>
  next === current ? "" : ` Now ${count(current as number)} at ${current}${unit}.`;

function groupEffect(next: Value, facts: SettingFacts, none: string, can: (members: number, name: string) => string): SettingEffect {
  if (next === "") return { text: none, items: [] };
  const group = facts.reviewGroups.find((candidate) => candidate.id === next);
  if (!group) return { text: "Choose an existing Review Group.", items: [] };
  if (group.members === 0) return { text: `${group.name} has no members, so no one can decide.`, items: [] };
  return { text: can(group.members, group.name), items: ["The group's Frameworks and Review Steps don't change."] };
}

const EFFECTS: Record<AppSettingKey, Effect> = {
  "systems.staleDraftDays": (next, current, facts) => {
    const drafts = facts.systems.filter((system) => system.status === "DRAFT");
    const stale = (days: number) => drafts.filter((system) => isStaleDraft(system, new Date(facts.now), days));
    const hit = stale(next as number);
    return {
      text: `${hit.length} of ${plural(drafts.length, "Draft System")} would need attention for being unchanged over ${plural(next as number, "day")}.${versus(next, current, (days) => stale(days).length, " days")}`,
      items: names(hit.map((system) => system.name)),
    };
  },
  "systems.underFulfilledPercent": (next, current, facts) => {
    const measured = facts.systems.filter((system) => isUnderMet(system, Number.POSITIVE_INFINITY));
    const under = (percent: number) => measured.filter((system) => isUnderMet(system, percent));
    const hit = under(next as number);
    return {
      text: `${hit.length} of ${plural(measured.length, "non-Draft System")} with something to measure would be under ${next}% met.${versus(next, current, (percent) => under(percent).length, "%")}`,
      items: names(hit.map((system) => system.name)),
    };
  },
  "organization.name": (next) => ({
    text:
      next === ""
        ? "Audit Plans, Compliance Boundary statements and Leadership Reports leave the Organization line out."
        : `“${next}” is named as the Organization on Audit Plans, Compliance Boundary statements and Leadership Reports.`,
    items: [],
  }),
  "evaluation.stagedForNewSystems": (next, _current, facts) => ({
    text: next
      ? "A System created from then on is evaluated in stages."
      : "A System created from then on is submitted for one review, and a new System can't be added to a Comparison.",
    items: [`${plural(facts.systems.length, "System")} that ${facts.systems.length === 1 ? "exists keeps its" : "exist keep their"} flow.`],
  }),
  "risk.appetiteThreshold": (next, current, facts) => {
    const breaching = (threshold: number) => facts.residualScores.filter((score) => isAboveAppetite(score, threshold)).length;
    const unrated = facts.openRisks - facts.residualScores.length;
    return {
      text: `${breaching(next as number)} of ${plural(facts.residualScores.length, "rated open Risk")} would be above appetite.${versus(next, current, breaching, "")}`,
      items: unrated > 0 ? [`${plural(unrated, "open Risk")} without a current rating ${unrated === 1 ? "is" : "are"} never in breach.`] : [],
    };
  },
  "privacy.reviewGroup": (next, _current, facts) =>
    groupEffect(
      next,
      facts,
      `No one can record a screening or DPIA decision. The register holds ${plural(facts.processingActivities, "Processing Activity", "Processing Activities")}.`,
      (members, name) =>
        `${plural(members, "member")} of ${name} can edit ${plural(facts.processingActivities, "Processing Activity", "Processing Activities")} and record screening and DPIA decisions (not where they own a linked System).`,
    ),
  "ai.reviewGroup": (next, _current, facts) =>
    groupEffect(
      next,
      facts,
      `No one can approve or reject an AI Use Case. The register holds ${plural(facts.aiUseCases, "AI Use Case")}.`,
      (members, name) =>
        `${plural(members, "member")} of ${name} can edit ${plural(facts.aiUseCases, "AI Use Case")} and approve or reject them, except ones they own or on a System they own.`,
    ),
};

/** The effect of saving `next` over `current`. A setting added to the registry with no figure here says what it governs. */
export function settingEffect(definition: AppSettingDefinition, next: Value, current: Value, facts: SettingFacts): SettingEffect {
  const effect: Effect | undefined = EFFECTS[definition.key];
  return effect ? effect(next, current, facts) : { text: `Governs what is described here, in the ${definition.section} section.`, items: [] };
}
