import { cleanup, render } from "@testing-library/react";
import { afterAll, describe, expect, it, vi } from "vitest";
import type { PlannerData, PlannerInitial } from "@/lib/audit-planner";
import { contrast, MODES, parseCss, resetTheme, resolve, type Rule, themes, tokensFor } from "@/test/css-contrast";
import { HomePictureView } from "../home/HomePictures";
import { AuditPlanner } from "../internal-audits/planner/AuditPlanner";

/**
 * Text and marks on a filled tone colour stay readable (#706): at least 4.5:1 (WCAG 1.4.3) in every theme, light and
 * dark. The elements are taken from the rendered components and their colours from the stylesheets.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));
// The preview never answers: the marks checked here don't depend on it.
vi.stubGlobal("fetch", vi.fn(() => new Promise<Response>(() => {})));

/** (ids, classes and attributes, elements) as one comparable number; enough for the selectors used here. */
function specificity(selector: string): number {
  const count = (pattern: RegExp) => selector.match(pattern)?.length ?? 0;
  return count(/#[\w-]+/g) * 10000 + count(/\.[\w-]+|\[[^\]]*\]/g) * 100 + count(/(^|[\s>+~])[a-z]+/gi);
}

/** The value the cascade paints `element` with, outside a state such as hover. */
function painted(rules: Rule[], element: Element, properties: string[]): string {
  let best: { specificity: number; value: string } | undefined;
  for (const rule of rules) {
    const matching = rule.selectors.filter((selector) => !selector.includes(":") && element.matches(selector));
    const value = properties.flatMap((property) => rule.declarations.get(property) ?? []).at(-1);
    if (matching.length === 0 || value === undefined) continue;
    if (rule.media !== null) throw new Error(`Unhandled at-rule around ${matching.join(", ")}: ${rule.media}`);
    const weight = Math.max(...matching.map(specificity));
    if (!best || weight >= best.specificity) best = { specificity: weight, value };
  }
  if (!best) throw new Error(`Nothing paints ${properties[0]} of .${element.className}`);
  return best.value;
}

const data: PlannerData = {
  controls: [{ id: "c1", code: "SEC-001", title: "Test Control", applicability: "PER_SYSTEM", category: "Security", question: "Test question?", lastAudited: null }],
  systems: [{ id: "s1", name: "Test System", vendor: null, status: "ONBOARDED", ownerName: "Test Owner", deploymentFacets: [] }],
  repeatable: [],
  packs: [],
};
const initial: PlannerInitial = { id: "a1", title: "Test audit", scopeDescription: "", dueDate: "2999-01-01", controlIds: ["c1"], systemIds: ["s1"], includeOrganization: false, firstQuestions: {} };

const home = render(
  <HomePictureView
    picture={{
      type: "portfolio",
      title: "Test portfolio",
      note: "",
      empty: "",
      stages: ["Onboarded"],
      items: [{ id: "s1", name: "Test System", href: "/systems/s1", stage: 0, pct: 50, risks: 3 }],
    }}
  />,
);
const planner = render(<AuditPlanner data={data} filterOptions={{ frameworks: [], deploymentFacets: [], businessUnits: [] }} initial={initial} />);

const homeRules = parseCss("src/app/home/home.css");
// The planner page also carries the Home stylesheet's classes, so both apply to it.
const plannerRules = [...homeRules, ...parseCss("src/app/internal-audits/planner/planner.css")];

const places = [
  { name: "Portfolio Risk count", rules: homeRules, elements: [...home.container.querySelectorAll(".hc-po-c em")] },
  { name: "Planner finished step", rules: plannerRules, elements: [...planner.container.querySelectorAll(".ap-step.done")] },
  { name: "Planner ready mark", rules: plannerRules, elements: [...planner.container.querySelectorAll(".ap-ready li.ok .mk")] },
];

afterAll(() => {
  cleanup();
  resetTheme();
  vi.unstubAllGlobals();
});

describe("text on filled tone colours", () => {
  it("renders all three places", () => {
    expect(places.map((place) => place.elements.length > 0)).toEqual([true, true, true]);
    expect(places[1].elements).toHaveLength(3);
  });

  describe.each(places)("$name", ({ rules, elements }) => {
    const ink = painted(rules, elements[0], ["color"]);
    const behind = painted(rules, elements[0], ["background", "background-color"]);

    describe.each(themes)("%s", (palette) => {
      it.each(MODES)("reads at 4.5:1 or better: $mode (OS dark $osDark, data-theme $dataTheme)", ({ mode, osDark, dataTheme }) => {
        const tokens = tokensFor({ palette, osDark, dataTheme });
        // The mode took effect: ink is darker than the surface in light and lighter in dark.
        const sum = (name: string) => resolve(`var(${name})`, tokens).reduce((total, channel) => total + channel, 0);
        expect(sum("--rg-ink") < sum("--rg-surface")).toBe(mode === "light");

        expect(contrast(resolve(ink, tokens), resolve(behind, tokens))).toBeGreaterThanOrEqual(4.5);
        // Light mode keeps white on the tone.
        if (mode === "light") expect(resolve(ink, tokens)).toEqual([255, 255, 255]);
      });
    });
  });
});
