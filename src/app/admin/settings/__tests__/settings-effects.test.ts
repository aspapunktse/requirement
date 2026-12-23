import { describe, expect, it } from "vitest";
import { APP_SETTINGS, definitionOf } from "@/lib/app-settings";
import { settingEffect, type SettingFacts } from "../settings-effects";

const system = (name: string, status: "DRAFT" | "APPROVED" | "NOT_SELECTED", met: number | null, applicable: number | null) => ({
  name,
  status,
  updatedAt: "2026-12-01T00:00:00.000Z",
  met,
  applicable,
});
const facts: SettingFacts = {
  now: "2026-12-11T00:00:00.000Z",
  systems: [system("Draft one", "DRAFT", 0, 10), system("Half", "APPROVED", 5, 10), system("Nothing", "APPROVED", 0, 0), system("Lost", "NOT_SELECTED", 0, 10)],
  openRisks: 3,
  residualScores: [20, 12],
  reviewGroups: [{ id: "g0", name: "Empty", members: 0 }],
  processingActivities: 2,
  aiUseCases: 1,
};
const effect = (key: Parameters<typeof definitionOf>[0], next: number | string | boolean, current: number | string | boolean) =>
  settingEffect(definitionOf(key), next, current, facts);

describe("settingEffect", () => {
  it("counts Systems under the threshold among those that can be measured", () => {
    expect(effect("systems.underFulfilledPercent", 70, 40)).toEqual({
      text: "1 of 1 non-Draft System with something to measure would be under 70% met. Now 0 at 40%.",
      items: ["Half"],
    });
  });

  it("counts breaches strictly above the Risk appetite", () => {
    expect(effect("risk.appetiteThreshold", 12, 12)).toEqual({
      text: "1 of 2 rated open Risks would be above appetite.",
      items: ["1 open Risk without a current rating is never in breach."],
    });
  });

  it("says who could decide for a Review Group setting", () => {
    expect(effect("privacy.reviewGroup", "", "").text).toContain("No one can record");
    expect(effect("ai.reviewGroup", "g0", "").text).toBe("Empty has no members, so no one can decide.");
  });

  it("has something to say for every setting in the registry", () => {
    for (const definition of APP_SETTINGS) {
      expect(settingEffect(definition, definition.default, definition.default, facts).text).not.toBe("");
    }
  });
});
