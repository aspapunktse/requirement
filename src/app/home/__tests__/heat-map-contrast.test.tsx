import { readFileSync } from "node:fs";
import { join } from "node:path";
import { cleanup, render } from "@testing-library/react";
import { afterAll, describe, expect, it } from "vitest";
import { PALETTES } from "@/lib/palette";
import { HomePictureView } from "../HomePictures";

/**
 * The numbers in the Home heat map stay readable (#698): at least 4.5:1 (WCAG 1.4.3) for every tone, in every
 * theme, light and dark. The colours are read from the stylesheets and the tones from the rendered map, so a theme
 * edit or a new tone is checked without touching this file.
 */

type Rule = { selectors: string[]; media: string | null; declarations: Map<string, string> };

/** Enough CSS to read our own stylesheets: style rules, optionally inside one level of at-rule. */
function parseCss(file: string): Rule[] {
  const css = readFileSync(join(process.cwd(), file), "utf8").replace(/\/\*[\s\S]*?\*\//g, "");
  const rules: Rule[] = [];
  const walk = (source: string, media: string | null) => {
    let from = 0;
    for (let open = source.indexOf("{", from); open !== -1; open = source.indexOf("{", from)) {
      let depth = 1;
      let close = open + 1;
      for (; depth > 0 && close < source.length; close++) depth += source[close] === "{" ? 1 : source[close] === "}" ? -1 : 0;
      const prelude = source.slice(from, open).split(";").pop()!.trim();
      const body = source.slice(open + 1, close - 1);
      if (prelude.startsWith("@")) walk(body, prelude);
      else {
        const declarations = new Map<string, string>();
        for (const declaration of body.split(";")) {
          const colon = declaration.indexOf(":");
          if (colon > 0) declarations.set(declaration.slice(0, colon).trim(), declaration.slice(colon + 1).trim());
        }
        rules.push({ selectors: prelude.split(",").map((s) => s.trim()), media, declarations });
      }
      from = close;
    }
  };
  walk(css, null);
  return rules;
}

const tokenRules = parseCss("src/app/design-tokens.css").filter((rule) => [...rule.declarations.keys()].some((name) => name.startsWith("--rg-")));
const homeRules = parseCss("src/app/home/home.css");

const DARK_MEDIA = "@media (prefers-color-scheme: dark)";
const root = document.documentElement;

type State = { palette: string; osDark: boolean; dataTheme: "light" | "dark" | null };

/** The custom properties in effect on <html>: the cascade of `design-tokens.css` by specificity, then order. */
function tokensFor({ palette, osDark, dataTheme }: State): Map<string, string> {
  if (palette === "register") root.removeAttribute("data-palette");
  else root.setAttribute("data-palette", palette);
  if (dataTheme === null) root.removeAttribute("data-theme");
  else root.setAttribute("data-theme", dataTheme);

  const applying: { specificity: number; order: number; declarations: Rule["declarations"] }[] = [];
  tokenRules.forEach((rule, order) => {
    if (rule.media !== null && rule.media !== DARK_MEDIA) throw new Error(`Unhandled at-rule around tokens: ${rule.media}`);
    if (rule.media === DARK_MEDIA && !osDark) return;
    for (const selector of rule.selectors) {
      // Every token selector is `:root` plus attribute selectors, so counting those gives the specificity.
      if (!selector.startsWith(":root")) throw new Error(`Unhandled token selector: ${selector}`);
      if (root.matches(selector)) applying.push({ specificity: selector.split("[").length, order, declarations: rule.declarations });
    }
  });
  applying.sort((a, b) => a.specificity - b.specificity || a.order - b.order);
  return new Map(applying.flatMap((entry) => [...entry.declarations]));
}

type Rgb = [number, number, number];

/** Splits at the commas that are not inside parentheses. */
function splitArguments(value: string): string[] {
  const parts: string[] = [""];
  let depth = 0;
  for (const char of value) {
    depth += char === "(" ? 1 : char === ")" ? -1 : 0;
    if (char === "," && depth === 0) parts.push("");
    else parts[parts.length - 1] += char;
  }
  return parts.map((part) => part.trim());
}

/** An opaque colour in sRGB (0-255): hex, `var()` or a two-colour `color-mix(in srgb, …)`. Anything else throws. */
function resolve(value: string, tokens: Map<string, string>): Rgb {
  const hex = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(value)?.[1];
  if (hex) {
    const full = hex.length === 3 ? [...hex].map((c) => c + c).join("") : hex;
    return [0, 2, 4].map((i) => parseInt(full.slice(i, i + 2), 16)) as Rgb;
  }
  const variable = /^var\((--[\w-]+)\)$/.exec(value)?.[1];
  if (variable) {
    const next = tokens.get(variable);
    if (next === undefined) throw new Error(`No value for ${variable}`);
    return resolve(next, tokens);
  }
  const mix = /^color-mix\((.*)\)$/.exec(value)?.[1];
  if (mix) {
    const [space, ...colours] = splitArguments(mix);
    if (space !== "in srgb" || colours.length !== 2) throw new Error(`Unhandled color-mix: ${value}`);
    const [a, b] = colours.map((part) => {
      const share = /^(.*?)\s+([\d.]+)%$/.exec(part);
      return { colour: resolve(share ? share[1] : part, tokens), share: share ? Number(share[2]) / 100 : null };
    });
    const first = a.share ?? (b.share === null ? 0.5 : 1 - b.share);
    const second = b.share ?? 1 - first;
    if (Math.abs(first + second - 1) > 1e-9) throw new Error(`color-mix shares must add up to 100%: ${value}`);
    return a.colour.map((channel, i) => channel * first + b.colour[i] * second) as Rgb;
  }
  throw new Error(`Unhandled colour: ${value}`);
}

function contrast(a: Rgb, b: Rgb): number {
  const luminance = (rgb: Rgb) => {
    const [r, g, bl] = rgb.map((channel) => {
      const c = channel / 255;
      return c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * r + 0.7152 * g + 0.0722 * bl;
  };
  const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
  return (high + 0.05) / (low + 0.05);
}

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

const themes = PALETTES.map((palette) => palette.id);

afterAll(() => {
  cleanup();
  root.removeAttribute("data-palette");
  root.removeAttribute("data-theme");
});

describe("Home heat map contrast", () => {
  it("covers every theme in the stylesheet and all four tones", () => {
    const inCss = tokenRules.flatMap((rule) => rule.selectors.flatMap((s) => /data-palette="([\w-]+)"/.exec(s)?.[1] ?? []));
    expect(new Set(["register", ...inCss])).toEqual(new Set(themes));
    expect(tones.sort()).toEqual(["var(--rg-danger)", "var(--rg-gold)", "var(--rg-heat)", "var(--rg-success)"]);
  });

  describe.each(themes)("%s", (palette) => {
    it.each([
      { mode: "light", osDark: false, dataTheme: null },
      { mode: "light", osDark: true, dataTheme: "light" },
      { mode: "dark", osDark: true, dataTheme: null },
      { mode: "dark", osDark: false, dataTheme: "dark" },
    ] as const)("reads at 4.5:1 or better: $mode (OS dark $osDark, data-theme $dataTheme)", ({ mode, osDark, dataTheme }) => {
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
