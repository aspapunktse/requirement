import { cleanup, render } from "@testing-library/react";
import { afterAll, describe, expect, it } from "vitest";
import { contrast, MODES, parseCss, resetTheme, resolve, themes, tokenRules, tokensFor } from "@/test/css-contrast";
import { HomePictureView } from "../HomePictures";

/**
 * The numbers in the Home heat map stay readable (#698): at least 4.5:1 (WCAG 1.4.3) for every tone, in every
 * theme, light and dark. The colours are read from the stylesheets and the tones from the rendered map, so a theme
 * edit or a new tone is checked without touching this file.
 */

const homeRules = parseCss("src/app/home/home.css");

/** A heat map with a Risk in every cell, so every tone the map can use has a number in it. */
const { container } = render(
  <HomePictureView
    picture={{
      type: "heat",
      title: "Test heat map",
      note: "",
      empty: "",
      rows: ["Critical", "High", "Medium", "Low"],
      cols: ["Low", "Medium", "High", "Critical"],
      cells: [0, 1, 2, 3].map(() => [1, 1, 1, 1]),
    }}
  />,
);
const cells = [...container.querySelectorAll<HTMLElement>(".hc-ph-c")];
const tones = [...new Set(cells.map((cell) => cell.style.getPropertyValue("--c")))];
const number = cells[0].querySelector("b")!;

/** The values the stylesheet paints `element` with, from every rule that matches it outside a state such as hover. */
function painted(element: Element, properties: string[]): string[] {
  return homeRules.flatMap((rule) =>
    rule.selectors.some((selector) => !selector.includes(":") && element.matches(selector))
      ? properties.flatMap((property) => rule.declarations.get(property) ?? [])
      : [],
  );
}

/** Exactly one value: a second rule painting the same element would make this test's sum wrong. */
function only(values: string[], what: string): string {
  expect(values, what).toHaveLength(1);
  return values[0];
}

const BACKGROUND = ["background", "background-color"];
const ink = only(painted(number, ["color"]), "colour of the number");
// The number is read against its own background if it has one (a circle, say), otherwise against the cell's.
const own = painted(number, BACKGROUND);
const behind = only(own.length > 0 ? own : painted(cells[0], BACKGROUND), "background behind the number");

afterAll(() => {
  cleanup();
  resetTheme();
});

describe("Home heat map contrast", () => {
  it("covers every theme in the stylesheet and all four tones", () => {
    const inCss = tokenRules.flatMap((rule) => rule.selectors.flatMap((s) => /data-palette="([\w-]+)"/.exec(s)?.[1] ?? []));
    expect(new Set(["register", ...inCss])).toEqual(new Set(themes));
    expect(tones.sort()).toEqual(["var(--rg-danger)", "var(--rg-gold)", "var(--rg-heat)", "var(--rg-success)"]);
  });

  describe.each(themes)("%s", (palette) => {
    it.each(MODES)("reads at 4.5:1 or better: $mode (OS dark $osDark, data-theme $dataTheme)", ({ mode, osDark, dataTheme }) => {
      const tokens = tokensFor({ palette, osDark, dataTheme });
      // The mode took effect: ink is darker than the surface in light and lighter in dark.
      const sum = (name: string) => resolve(`var(${name})`, tokens).reduce((total, channel) => total + channel, 0);
      expect(sum("--rg-ink") < sum("--rg-surface")).toBe(mode === "light");

      for (const tone of tones) {
        const withTone = new Map(tokens).set("--c", tone);
        const ratio = contrast(resolve(ink, withTone), resolve(behind, withTone));
        expect(ratio, `${palette} ${mode} ${tone}`).toBeGreaterThanOrEqual(4.5);
      }
    });
  });
});

describe("the colour maths", () => {
  it("mixes in sRGB and computes WCAG contrast", () => {
    const tokens = new Map([["--a", "#000000"]]);
    expect(resolve("color-mix(in srgb, var(--a) 26%, #fff)", tokens)).toEqual([188.7, 188.7, 188.7]);
    expect(resolve("color-mix(in srgb, #fff, var(--a) 25%)", tokens)).toEqual([191.25, 191.25, 191.25]);
    expect(contrast([0, 0, 0], [255, 255, 255])).toBeCloseTo(21, 5);
    expect(contrast([119, 119, 119], [255, 255, 255])).toBeCloseTo(4.48, 2);
  });
});
