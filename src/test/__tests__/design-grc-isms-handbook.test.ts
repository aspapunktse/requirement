import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "fs";
import path from "path";

/**
 * GRC and ISMS proposal A, the Handbook (public/design/grc-isms/a.js): the kind of work picks the
 * situations and tasks, a rule reads four ways, and the handling guide answers per Sensitivity Level.
 * The scripts are plain browser JavaScript, so they are loaded into jsdom and driven through the DOM.
 */

type Rule = { id: string; controls: string[] };
type Isms = { RULES_DEFENCE: Rule[]; ANNEX: string[][]; DEFENCE: string[][]; GROUPS: [string, string, ...unknown[]][]; SITUATIONS: Record<string, string[]>; GROUP_TASKS: Record<string, string[][]>; LEVELS: string[][]; HANDLING: unknown[][] };

const dir = path.resolve(__dirname, "../../../public/design/grc-isms");
const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const texts = (s: string) => [...document.querySelectorAll(s)].map((e) => e.textContent!.trim());
const click = (s: string) => $(s).dispatchEvent(new MouseEvent("click", { bubbles: true }));
/** Opens a hash address. jsdom fires hashchange later, so it is sent here to render at once. */
const settle = () => window.dispatchEvent(new HashChangeEvent("hashchange"));
const open = (hash: string) => { history.replaceState(null, "", hash); settle(); };
const search = (text: string) => {
  const q = $("#q") as HTMLInputElement;
  q.value = text;
  q.dispatchEvent(new Event("input", { bubbles: true }));
  return texts("#situations strong");
};
const settled = () => [...document.querySelectorAll("h2")].find((h) => h.textContent === "Settled")!.nextElementSibling!.textContent!;

let D: Isms;

beforeAll(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  Element.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = read("proposal-a.html").match(/<body>([\s\S]*)<\/body>/)![1].replace(/<script[\s\S]*?<\/script>/g, "");
  for (const f of ["data.js", "a-rules.js", "a.js"]) new Function(read(f))();
  D = (window as unknown as { ISMS: Isms }).ISMS;
});

describe("Handbook sample data", () => {
  it("gives every kind of work situations and tasks that open a rule, with known controls", () => {
    const codes = new Set([...D.ANNEX, ...D.DEFENCE].map((a) => a[0]));
    for (const r of D.RULES_DEFENCE) for (const c of r.controls) expect(codes, `${r.id} ${c}`).toContain(c);
    for (const [id] of D.GROUPS)
      for (const rule of [...D.SITUATIONS[id], ...D.GROUP_TASKS[id].map((t) => t[0])]) {
        open(`#/rule/${rule}?at=${id}`);
        expect($("#panel"), `${id} ${rule}`).not.toBeNull();
      }
  });

  it("answers every action for each of the five Sensitivity Levels", () => {
    expect(D.LEVELS).toHaveLength(5);
    for (const h of D.HANDLING) expect(h).toHaveLength(6);
  });
});

describe("Handbook home", () => {
  it("changes the situations with the kind of work, and uses large tiles on the floor", () => {
    open("#/?at=finance");
    expect(texts("#situations strong")[0]).toBe("Change a supplier’s bank details");
    expect($("#situations")).not.toHaveClass("floor");

    const at = $("#at") as HTMLSelectElement;
    at.value = "production";
    at.dispatchEvent(new Event("change", { bubbles: true }));
    settle();
    expect(location.hash).toContain("at=production");
    expect($("#situations")).toHaveClass("floor");
    expect(texts("#situations strong")).toContain("Plug something into a machine");
    expect($("[data-finish]")).not.toBeNull();
  });

  it("searches every rule, says when none fits, and returns to the work's own situations", () => {
    open("#/?at=office");
    const own = texts("#situations strong");
    expect(search("usb stick")).toEqual(["Plug something into a machine"]);
    search("zzzz");
    expect($("#situations").textContent).toContain("No rule covers “zzzz” yet.");
    expect(search("")).toEqual(own);
  });
});

describe("Handbook tasks", () => {
  it("moves every assigned task from Waiting to Settled, for every kind of work, and back on undo", () => {
    for (const [id] of D.GROUPS)
      for (const [rule] of D.GROUP_TASKS[id]) {
        open(`#/rule/${rule}?at=${id}`);
        const title = $("h1").textContent!;
        const before = Number($("#open").textContent);
        open(`#/mine?at=${id}`);
        expect(settled(), `${id} ${rule}`).not.toContain(title);

        open(`#/rule/${rule}?at=${id}`);
        click("[data-done]");
        expect(Number($("#open").textContent || 0)).toBe(before - 1);
        open(`#/mine?at=${id}`);
        expect(settled(), `${id} ${rule}`).toContain(title);

        open(`#/rule/${rule}?at=${id}`);
        click("[data-done]");
        expect(Number($("#open").textContent)).toBe(before);
      }
  });

  it("clears what was marked when a shared screen is finished", () => {
    open("#/rule/usb?at=production");
    click("[data-done]");
    open("#/?at=production");
    expect($("#open").textContent).toBe("1");
    click("[data-finish]");
    settle();
    expect($("#open").textContent).toBe("2");
  });
});

describe("Handbook rule and handling guide", () => {
  it("reads one rule four ways", () => {
    open("#/rule/usb?at=production");
    for (const k of ["do", "keep", "steer", "prove"]) {
      click(`[data-read="${k}"]`);
      settle();
      expect($(`#t-${k}`)).toHaveAttribute("aria-selected", "true");
      expect($("#panel")).toHaveAttribute("aria-labelledby", `t-${k}`);
    }
  });

  it("answers by level, adds export clearance, and stops at a national security marking", () => {
    open("#/guide");
    click('[data-level="5"]');
    settle();
    expect($("#answers h2").textContent).toBe("Critical Sensitivity");
    expect($("#answers").textContent).toContain("It stays on site.");

    click('[data-level="2"]');
    settle();
    expect($("#answers").textContent).not.toContain("export clearance");
    click('[data-mark="export"]');
    settle();
    expect($("#answers").textContent).toContain("Get export clearance");

    click('[data-mark="national"]');
    settle();
    expect($("#answers h2").textContent).toBe("Stop. This guide does not cover it.");
    expect(document.querySelector("#answers .may")).toBeNull();
  });
});
