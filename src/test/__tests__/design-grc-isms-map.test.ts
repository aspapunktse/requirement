import { beforeAll, describe, expect, it, vi } from "vitest";
import { readFileSync } from "fs";
import path from "path";

/**
 * GRC and ISMS proposal B, The map (public/design/grc-isms/b.js): one map of the Annex A controls and
 * the defence requirements, seen from a kind of work or a responsibility. The scripts are plain browser
 * JavaScript, so they are loaded into jsdom and driven through the DOM.
 */

const dir = path.resolve(__dirname, "../../../public/design/grc-isms");
const read = (f: string) => readFileSync(path.join(dir, f), "utf8");
const $ = (s: string) => document.querySelector<HTMLElement>(s)!;
const all = (s: string) => [...document.querySelectorAll<HTMLElement>(s)];
const click = (s: string) => $(s).dispatchEvent(new MouseEvent("click", { bubbles: true }));
/** jsdom fires hashchange later, so it is sent here to render at once. */
const settle = () => window.dispatchEvent(new HashChangeEvent("hashchange"));
const open = (hash: string) => { history.replaceState(null, "", hash); settle(); };
const type = (text: string) => {
  const q = $("#q") as HTMLInputElement;
  q.value = text;
  q.dispatchEvent(new Event("input", { bubbles: true }));
};

let groups: string[];

beforeAll(() => {
  window.scrollTo = vi.fn() as unknown as typeof window.scrollTo;
  window.matchMedia = vi.fn().mockReturnValue({ matches: false }) as unknown as typeof window.matchMedia;
  Element.prototype.scrollIntoView = vi.fn();
  document.body.innerHTML = read("proposal-b.html").match(/<body>([\s\S]*)<\/body>/)![1].replace(/<script[\s\S]*?<\/script>/g, "");
  for (const f of ["data.js", "b.js"]) new Function(read(f))();
  groups = (window as unknown as { ISMS: { GROUPS: [string][] } }).ISMS.GROUPS.map((g) => g[0]);
});

describe("The map", () => {
  it("shows 101 tiles for every lens and opens as many as the heading says", () => {
    for (const lens of [...groups, "everyone", "owner", "leader", "auditor", "programme"]) {
      open(`#lens=${lens}`);
      expect(all(".tile")).toHaveLength(101);
      const said = Number($("h1").textContent!.match(/\d+/)![0]);
      expect(all(".tile.lit"), lens).toHaveLength(said);
      for (const b of all(".todo button")) expect($(`.tile[data-c="${b.dataset.c}"]`), `${lens} ${b.dataset.c}`).toHaveClass("lit");
    }
  });

  it("switches the lens from the select and closes an open control", () => {
    open("#lens=owner&c=5.18");
    const sel = $("#lensSel") as HTMLSelectElement;
    sel.value = "production";
    sel.dispatchEvent(new Event("change", { bubbles: true }));
    settle();
    expect($("h1").textContent).toMatch(/^Production line: /);
    expect($("#sheet h2").textContent).toBe("Production line, start here");
  });

  it("filters by state and by text, and recovers from no match", () => {
    open("#lens=everyone");
    click('[data-only="gap"]');
    settle();
    expect(all(".tile:not(.off)").every((t) => t.classList.contains("gap"))).toBe(true);
    expect($("#hits").textContent).toBe("4 of 101 shown");
    click('[data-only="gap"]');
    settle();
    type("zzzz");
    expect($("#view").textContent).toContain("No control matches “zzzz”");
    click("[data-clear]");
    settle();
    expect(all(".tile.off")).toHaveLength(0);
  });

  it("opens a control, takes its task off the list, undoes it and goes back with Escape", () => {
    open("#lens=production");
    click('.tile[data-c="7.10"]');
    settle();
    expect($("#sheet .code").textContent).toBe("7.10");
    click("[data-settle]");
    expect($(".turn h3").textContent).toBe("Off your list");
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    settle();
    expect(all(".todo button").map((b) => b.dataset.c)).toEqual(["D.5"]);

    open("#lens=production&c=7.10");
    click("[data-settle]");
    open("#lens=production");
    expect(all(".todo button").map((b) => b.dataset.c)).toEqual(["7.10", "D.5"]);
  });

  it("shows the year, the list and the workforce, and opens the map from a kind of work", () => {
    open("#lens=sales");
    click('[data-view="year"]');
    settle();
    expect(all(".year tbody tr")).toHaveLength(12);
    click('[data-view="list"]');
    settle();
    expect(all(".list tbody tr")).toHaveLength(101);
    click('[data-view="work"]');
    settle();
    expect(all(".work tbody tr")).toHaveLength(groups.length);
    expect($("h1").textContent).toBe("Production line is furthest behind on training, at 71%");
    click('[data-lens="finance"]');
    settle();
    expect($("h1").textContent).toMatch(/^Finance: /);
    expect(all(".tile")).toHaveLength(101);
  });
});
