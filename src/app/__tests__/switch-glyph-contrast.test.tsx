import { cleanup, render, screen } from "@testing-library/react";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";
import type { PlannerData, PlannerInitial } from "@/lib/audit-planner";
import { contrast, MODES, painted, parseCss, resetTheme, resolve, themes, tokensFor } from "@/test/css-contrast";
import { ComparisonPage } from "../comparisons/ComparisonPage";
import { candidate, control, detail } from "../comparisons/__tests__/fixtures";
import { AuditPlanner } from "../internal-audits/planner/AuditPlanner";

/**
 * The knob of the planner's Organization switch reads against its track, on and off (at least 3:1, WCAG 1.4.11), and
 * the "In progress" symbol in Comparisons reads on its gold (at least 4.5:1, WCAG 1.4.3), in every theme, light and
 * dark (#712). The elements are taken from the rendered components and their colours from the stylesheets.
 */

vi.mock("next/navigation", () => ({ useRouter: () => ({ push: vi.fn(), replace: vi.fn(), refresh: vi.fn(), back: vi.fn() }) }));
vi.mock("@/components/PaletteProvider", () => ({ usePagePalette: () => {} }));

const data: PlannerData = { controls: [], systems: [], repeatable: [], packs: [] };
const initial: PlannerInitial = { id: "a1", title: "Test audit", scopeDescription: "", dueDate: "2999-01-01", controlIds: [], systemIds: [], includeOrganization: false, firstQuestions: {} };
const inProgress = control("A.1", "IN_PROGRESS");
const comparison = detail([candidate("Alpha", { controls: [inProgress] })], {
  controlGroups: [{ framework: { id: "fw-1", name: "Test framework" }, controls: [inProgress] }],
});

const homeRules = parseCss("src/app/home/home.css");
const plannerRules = [...homeRules, ...parseCss("src/app/internal-audits/planner/planner.css")];
const comparisonRules = [...homeRules, ...parseCss("src/app/comparisons/comparisons.css")];

let glyphs: Element[] = [];

beforeAll(async () => {
  // Only the Comparison is answered: the planner's preview doesn't matter here.
  vi.stubGlobal(
    "fetch",
    vi.fn((url: string) =>
      url === "/api/comparisons/cmp-1"
        ? Promise.resolve({ ok: true, status: 200, json: async () => ({ comparison }) } as Response)
        : new Promise<Response>(() => {}),
    ),
  );
  const page = render(<ComparisonPage id="cmp-1" userId="u-owner" role="SYSTEM_OWNER" unavailable={null} />);
  await screen.findByRole("table");
  glyphs = [page.container.querySelector(".cmp-mx td .st-IN_PROGRESS .g")!, page.container.querySelector(".cmp-legend .g.st-IN_PROGRESS")!];
}, 30_000);

afterAll(() => {
  cleanup();
  resetTheme();
  vi.unstubAllGlobals();
});

describe.each(themes)("%s", (palette) => {
  describe.each(MODES)("$mode (OS dark $osDark, data-theme $dataTheme)", ({ mode, osDark, dataTheme }) => {
    const ratio = (ink: string, behind: string) => {
      const tokens = tokensFor({ palette, osDark, dataTheme });
      return contrast(resolve(ink, tokens), resolve(behind, tokens));
    };
    const colour = (value: string) => resolve(value, tokensFor({ palette, osDark, dataTheme }));

    it.each(["off", "on"])("shows the Organization switch's knob at 3:1 or better when %s", (position) => {
      render(<AuditPlanner data={data} filterOptions={{ frameworks: [], deploymentFacets: [], businessUnits: [] }} initial={{ ...initial, includeOrganization: position === "on" }} />);
      const input = screen.getByRole("switch", { name: "Include the Organization" }) as HTMLInputElement;
      expect(input.checked).toBe(position === "on");
      const track = input.nextElementSibling!;

      const knob = painted(plannerRules, track, ["background", "background-color"], "::after");
      const behind = painted(plannerRules, track, ["background", "background-color"]);
      expect(behind).toBe(position === "on" ? "var(--rg-accent)" : "var(--rg-line)");
      expect(ratio(knob, behind)).toBeGreaterThanOrEqual(3);
      // Light mode keeps the white knob on the accent.
      if (position === "on" && mode === "light") expect(colour(knob)).toEqual([255, 255, 255]);
    });

    it.each([
      { place: "table cell", index: 0 },
      { place: "legend", index: 1 },
    ])("shows the In progress symbol at 4.5:1 or better in the $place", ({ index }) => {
      const ink = painted(comparisonRules, glyphs[index], ["color"]);
      const behind = painted(comparisonRules, glyphs[index], ["background", "background-color"]);
      expect(behind).toBe("var(--rg-gold)");
      expect(ratio(ink, behind)).toBeGreaterThanOrEqual(4.5);
      // Light mode keeps the gold ink where it already reads on the gold.
      if (mode === "light" && palette !== "parchment" && palette !== "slate") expect(colour(ink)).toEqual(colour("var(--rg-gold-ink)"));
    });
  });
});
