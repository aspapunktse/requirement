import { readFileSync } from "node:fs";
import { join } from "node:path";
import { PALETTES } from "@/lib/palette";

/**
 * Computes colours and WCAG contrast from the real stylesheets, for the contrast tests (#698, #706, #712). jsdom does no
 * cascade of custom properties and no colour maths, so both are done here.
 */

export type Rule = { selectors: string[]; media: string | null; declarations: Map<string, string> };

/** Enough CSS to read our own stylesheets: style rules, optionally inside one level of at-rule. */
export function parseCss(file: string): Rule[] {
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

export const tokenRules = parseCss("src/app/design-tokens.css").filter((rule) => [...rule.declarations.keys()].some((name) => name.startsWith("--rg-")));

const DARK_MEDIA = "@media (prefers-color-scheme: dark)";

export type State = { palette: string; osDark: boolean; dataTheme: "light" | "dark" | null };

/** The custom properties in effect on <html>: the cascade of `design-tokens.css` by specificity, then order. */
export function tokensFor({ palette, osDark, dataTheme }: State): Map<string, string> {
  const root = document.documentElement;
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
export function resolve(value: string, tokens: Map<string, string>): Rgb {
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

export function contrast(a: Rgb, b: Rgb): number {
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

/** (ids, then classes, attributes and `:checked`, then elements) as one comparable number; enough for the selectors used here. */
function specificity(selector: string): number {
  const count = (pattern: RegExp) => selector.match(pattern)?.length ?? 0;
  return count(/#[\w-]+/g) * 10000 + count(/\.[\w-]+|\[[^\]]*\]|:checked/g) * 100 + count(/(^|[\s>+~])[a-z]+/gi);
}

/**
 * The value the cascade paints `element` with (or its `pseudoElement`, such as `::after`), outside a state such as
 * hover or focus. `:checked` counts, as the element is now.
 */
export function painted(rules: Rule[], element: Element, properties: string[], pseudoElement = ""): string {
  let best: { specificity: number; value: string } | undefined;
  for (const rule of rules) {
    const matching = rule.selectors.filter((selector) => {
      if (!selector.endsWith(pseudoElement)) return false;
      const base = selector.slice(0, selector.length - pseudoElement.length);
      return !base.replaceAll(":checked", "").includes(":") && element.matches(base);
    });
    const value = properties.flatMap((property) => rule.declarations.get(property) ?? []).at(-1);
    if (matching.length === 0 || value === undefined) continue;
    if (rule.media !== null) throw new Error(`Unhandled at-rule around ${matching.join(", ")}: ${rule.media}`);
    const weight = Math.max(...matching.map(specificity));
    if (!best || weight >= best.specificity) best = { specificity: weight, value };
  }
  if (!best) throw new Error(`Nothing paints ${properties[0]} of .${element.className}${pseudoElement}`);
  return best.value;
}

/** Every theme the app offers, and the four ways a mode can come about: the OS or `data-theme` on <html>. */
export const themes = PALETTES.map((palette) => palette.id);

export const MODES = [
  { mode: "light", osDark: false, dataTheme: null },
  { mode: "light", osDark: true, dataTheme: "light" },
  { mode: "dark", osDark: true, dataTheme: null },
  { mode: "dark", osDark: false, dataTheme: "dark" },
] as const;

/** Takes the theme attributes off <html> again. */
export function resetTheme() {
  document.documentElement.removeAttribute("data-palette");
  document.documentElement.removeAttribute("data-theme");
}
