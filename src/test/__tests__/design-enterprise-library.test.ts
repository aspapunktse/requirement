import { beforeAll, describe, expect, it } from "vitest";
import { readFileSync } from "fs";
import path from "path";

/**
 * The Enterprise Control Library design proposal (public/design/enterprise-library/): its data and page script are
 * plain browser JavaScript, so they are loaded into jsdom and driven through the DOM. No database is involved.
 * The route is in the query (?r=...) so the app bar can keep the role in the hash.
 */

const designDir = path.resolve(__dirname, "../../../public/design");
const load = (file: string) => new Function(readFileSync(path.join(designDir, file), "utf8")).call(window);
const $ = (id: string) => document.getElementById(id)!;
const click = (el: Element) => el.dispatchEvent(new MouseEvent("click", { bubbles: true }));

beforeAll(() => {
  Element.prototype.scrollIntoView = () => {};
  document.body.innerHTML = `<div class="top"><div class="switch" id="switch"></div></div><div id="banner"></div><div id="tabs"></div>
    <div id="main"></div><aside id="panel"><div id="panelBody"></div><button id="closePanel"></button></aside>`;
  history.replaceState(null, "", "/design/enterprise-library/proposal-a.html?r=enterprise/matrix#role=ADMIN");
  load("controls/data.js");
  load("controls/library.js");
  load("enterprise-library/enterprise-data.js");
  // enterprise.js reads CONTROLS and Lib as globals, as the page's script tags make them
  const w = window as unknown as Record<string, unknown>;
  Object.assign(globalThis, { CONTROLS: w.CONTROLS, Lib: w.Lib });
  load("enterprise-library/enterprise.js");
});

const row = (id: string) => document.querySelector(`.mrow:has(.mname[data-ctl="${id}"])`)!;
const cells = (id: string) => row(id).querySelectorAll(".mc");

describe("Enterprise Control Library matrix", () => {
  it("renders six environment cells for a Document F control", () => {
    expect(cells("CTL-AC-001")).toHaveLength(6);
    expect(row("CTL-AC-001").querySelector(".mspan")).toBeNull();
  });

  it("renders one Organization cell for an organization-wide control", () => {
    const c = cells("CTL-PM-002");
    expect(c).toHaveLength(1);
    expect(c[0].textContent).toBe("Organization");
  });

  it("renders the mixed-scope cell for CTL-SI-003", () => {
    const c = cells("CTL-SI-003");
    expect(c).toHaveLength(1);
    expect(c[0].textContent).toContain("Organization, plus environment cells not defined yet");
  });

  it("renders a local control without cells as 'No environment cells yet'", () => {
    const c = cells("CTL-SA-001");
    expect(c).toHaveLength(1);
    expect(c[0].textContent).toBe("No environment cells yet");
  });

  it("renders the Organization cell for an organization-wide A.6 control", () => {
    for (const id of ["CTL-PS-001", "CTL-PS-002", "CTL-PS-003", "CTL-AT-001"]) {
      const c = cells(id);
      expect(c).toHaveLength(1);
      expect(c[0].textContent).toBe("Organization");
    }
    // CTL-AC-006 is per environment, so it has no Organization cell
    expect(cells("CTL-AC-006")[0].textContent).toBe("No environment cells yet");
  });

  it("shows the mixed scope of the A.7 controls with an Organization part, and none for the rest", () => {
    for (const id of ["CTL-PE-001", "CTL-PE-004", "CTL-PE-007"]) {
      const c = cells(id);
      expect(c, id).toHaveLength(1);
      expect(c[0].textContent).toContain("Organization, plus environment cells not defined yet");
    }
    for (const id of ["CTL-PE-002", "CTL-PE-003", "CTL-PE-005", "CTL-PE-006", "CTL-MA-001", "CTL-AC-007", "CTL-MP-001"]) {
      expect(cells(id)[0].textContent, id).toBe("No environment cells yet");
    }
  });

  it("lists the Physical and media group", () => {
    const groups = [...document.querySelectorAll(".mgrp")].map((g) => g.textContent);
    expect(groups.some((g) => g!.startsWith("Physical and media"))).toBe(true);
  });

  it("lists the People group", () => {
    const groups = [...document.querySelectorAll(".mgrp")].map((g) => g.textContent);
    expect(groups.some((g) => g!.startsWith("People"))).toBe(true);
  });

  it("lists the domain groups from the data, including Governance and assurance", () => {
    const groups = [...document.querySelectorAll(".mgrp")].map((g) => g.textContent);
    expect(groups.some((g) => g!.startsWith("Governance and assurance"))).toBe(true);
  });
});

describe("Enterprise Control Library detail panel", () => {
  it("shows source and scope chips and no environment cards for a local organization-wide control", () => {
    click(document.querySelector('.mname[data-ctl="CTL-PM-002"]')!);
    const panel = $("panelBody");
    expect(panel.textContent).toContain("Local proposal (#221)");
    expect(panel.textContent).toContain("Organization-wide");
    expect(panel.textContent).toContain("Chief information security officer");
    expect(panel.querySelectorAll("details.env")).toHaveLength(0);
    expect(location.search).toContain("CTL-PM-002");
    expect(location.hash).toBe("#role=ADMIN");
  });

  it("shows the local extension block for CTL-IR-001 and keeps its Document F source", () => {
    click(document.querySelector('.mname[data-ctl="CTL-IR-001"]')!);
    const panel = $("panelBody");
    expect(panel.textContent).toContain("Document F");
    expect(panel.textContent).toContain("Local extension (#222)");
    const ext = panel.querySelector("section.extension")!;
    expect(ext).not.toBeNull();
    expect(ext.textContent).toContain("A.6.8");
    expect(ext.textContent).toContain("IR-6");
    expect(ext.textContent).toContain("Event reporting by personnel is the entry point");
    expect(panel.textContent).toContain("{reporting_channel} is published to all personnel");
    expect(panel.querySelectorAll("details.env")).toHaveLength(6);
  });

  it("shows no extension block for a control without one", () => {
    click(document.querySelector('.mname[data-ctl="CTL-AC-001"]')!);
    expect($("panelBody").querySelector("section.extension")).toBeNull();
  });

  it("shows the source chip and six environment cards for a Document F control", () => {
    click(document.querySelector('.mname[data-ctl="CTL-AC-001"]')!);
    const panel = $("panelBody");
    expect(panel.textContent).toContain("Document F");
    expect(panel.textContent).not.toContain("Organization-wide");
    expect(panel.querySelectorAll("details.env")).toHaveLength(6);
  });
});

describe("Enterprise Control Library crosswalk", () => {
  it("states full replacement and never says an item stays an Annex A Control", () => {
    click(document.querySelector('[data-view="crosswalk"]')!);
    const main = $("main").textContent!;
    expect(main).toContain("Full replacement");
    expect(main).toContain("from A.5 Organizational, A.6 People, A.7 Physical");
    expect(main).not.toContain("not yet in the library");
    expect(main).not.toMatch(/stay as (base|Annex A) Controls/i);
    expect(main).not.toMatch(/hybrid library/i);
    expect(location.search).toContain("crosswalk");
    expect(location.hash).toBe("#role=ADMIN");
  });

  it("maps the A.6 items to their controls and tags the local extension", () => {
    const mapping: Record<string, string> = {
      "A.6.1": "CTL-PS-001", "A.6.2": "CTL-PS-001", "A.6.3": "CTL-AT-001", "A.6.4": "CTL-PS-003",
      "A.6.6": "CTL-PS-002", "A.6.7": "CTL-AC-006", "A.6.8": "CTL-IR-001",
    };
    for (const [code, id] of Object.entries(mapping)) {
      const xrow = document.querySelector(`.xrow:has(.xlink[data-ctl="${id}"])`)!;
      expect(xrow.querySelector(`[data-goto-annex="${code}"]`), `${code} in ${id}`).not.toBeNull();
    }
    const ir = document.querySelector('.xrow:has(.xlink[data-ctl="CTL-IR-001"])')!;
    expect(ir.querySelector('[data-goto-annex="A.6.8"]')!.textContent).toContain("Local extension");
    expect(ir.querySelector('[data-goto-annex="A.5.24"]')!.textContent).not.toContain("Local extension");
    // none of the A.6 items is listed as not yet in the library
    expect(document.querySelectorAll('.ulist [data-goto-annex^="A.6."]')).toHaveLength(0);
  });
});

describe("Enterprise Control Library crosswalk, A.7", () => {
  it("maps the A.7 items to their controls", () => {
    const mapping: Record<string, string> = {
      "A.7.1": "CTL-PE-001", "A.7.2": "CTL-PE-001", "A.7.3": "CTL-PE-001", "A.7.4": "CTL-PE-002",
      "A.7.5": "CTL-PE-003", "A.7.6": "CTL-PE-006", "A.7.7": "CTL-AC-007", "A.7.8": "CTL-PE-007",
      "A.7.9": "CTL-PE-004", "A.7.10": "CTL-MP-001", "A.7.11": "CTL-PE-003", "A.7.12": "CTL-PE-005",
      "A.7.13": "CTL-MA-001", "A.7.14": "CTL-MP-001",
    };
    for (const [code, id] of Object.entries(mapping)) {
      const xrow = document.querySelector(`.xrow:has(.xlink[data-ctl="${id}"])`)!;
      expect(xrow.querySelector(`[data-goto-annex="${code}"]`), `${code} in ${id}`).not.toBeNull();
    }
    expect(document.querySelectorAll('.ulist [data-goto-annex^="A.7."]')).toHaveLength(0);
  });
});

describe("Enterprise Control Library, A.8 and full coverage", () => {
  const showView = (view: string) => click(document.querySelector(`[data-view="${view}"]`)!);

  it("maps the A.8 items to their controls", () => {
    showView("crosswalk");
    const mapping: Record<string, string> = {
      "A.8.4": "CTL-SA-003", "A.8.6": "CTL-CP-004", "A.8.10": "CTL-SI-003", "A.8.11": "CTL-PT-002",
      "A.8.12": "CTL-SC-005", "A.8.14": "CTL-CP-005", "A.8.17": "CTL-AU-001", "A.8.18": "CTL-CM-004",
      "A.8.21": "CTL-SC-006", "A.8.23": "CTL-SC-007", "A.8.25": "CTL-SA-002", "A.8.26": "CTL-SA-001",
      "A.8.27": "CTL-SA-002", "A.8.28": "CTL-SA-002", "A.8.30": "CTL-SR-003", "A.8.31": "CTL-CM-005",
      "A.8.33": "CTL-SA-004", "A.8.34": "CTL-CA-002",
    };
    for (const [code, id] of Object.entries(mapping)) {
      const xrow = document.querySelector(`.xrow:has(.xlink[data-ctl="${id}"])`)!;
      expect(xrow.querySelector(`[data-goto-annex="${code}"]`), `${code} in ${id}`).not.toBeNull();
    }
    for (const id of ["CTL-AU-001", "CTL-CM-004"]) {
      const xrow = document.querySelector(`.xrow:has(.xlink[data-ctl="${id}"])`)!;
      const added = id === "CTL-AU-001" ? "A.8.17" : "A.8.18";
      expect(xrow.querySelector(`[data-goto-annex="${added}"]`)!.textContent).toContain("Local extension");
    }
  });

  it("lists no uncovered Annex A item and says the library is complete", () => {
    showView("crosswalk");
    expect(document.querySelectorAll(".ulist [data-goto-annex]")).toHaveLength(0);
    const main = $("main").textContent!;
    expect(main).toMatch(/All 93 Annex A items are covered by \d+ Enterprise Controls/);
    expect(main).toContain("Annex A items without an Enterprise Control (0)");
    expect(main).not.toMatch(/not yet in the library|so far|have not been added/i);
  });

  it("shows the local extension block for CTL-AU-001 and CTL-CM-004", () => {
    showView("matrix");
    const cases: [string, string, string, string][] = [
      ["CTL-AU-001", "A.8.17", "AU-8", "Clock synchronisation exists so that events"],
      ["CTL-CM-004", "A.8.18", "AC-6(9)", "Utilities that can override controls"],
    ];
    for (const [id, annex, nist, text] of cases) {
      click(document.querySelector(`.mname[data-ctl="${id}"]`)!);
      const panel = $("panelBody");
      expect(panel.textContent, id).toContain("Document F");
      const ext = panel.querySelector("section.extension")!;
      expect(ext, id).not.toBeNull();
      expect(ext.textContent).toContain("Local extension (#224)");
      expect(ext.textContent).toContain(annex);
      expect(ext.textContent).toContain(nist);
      expect(ext.textContent).toContain(text);
      expect(panel.querySelectorAll("details.env"), id).toHaveLength(6);
    }
  });

  it("shows an A.8 control as a local proposal without environment cells", () => {
    showView("matrix");
    const c = cells("CTL-SA-002");
    expect(c).toHaveLength(1);
    expect(c[0].textContent).toBe("No environment cells yet");
    click(document.querySelector('.mname[data-ctl="CTL-SA-002"]')!);
    expect($("panelBody").textContent).toContain("Local proposal (#224)");
  });

  it("lists 13 domain groups, including Secure development", () => {
    showView("matrix");
    const groups = [...document.querySelectorAll(".mgrp")].map((g) => g.textContent!);
    expect(groups).toHaveLength(13);
    expect(groups.some((g) => g.startsWith("Secure development"))).toBe(true);
  });
});

describe("Enterprise Control Library with the shared app bar", () => {
  it("keeps the route when the app bar changes the acting role in the hash", () => {
    document.body.insertAdjacentHTML("afterbegin", '<header id="appbar"></header>');
    load("shared/appbar.js");
    const Appbar = (window as unknown as { Appbar: { mount: (o: object) => void } }).Appbar;
    Appbar.mount({ current: "controls", proposal: { label: "A", siblings: [] } });
    expect(document.querySelector('.ab-nav [aria-current="page"]')!.textContent).toBe("Controls");
    click(document.querySelector('[data-view="crosswalk"]')!);
    const route = location.search;
    // what the app bar does on a role switch: it rewrites the hash only, then fires hashchange
    history.replaceState(null, "", location.pathname + location.search + "#role=COMPLIANCE_MANAGER");
    dispatchEvent(new HashChangeEvent("hashchange"));
    expect(location.search).toBe(route);
    expect($("main").textContent).toContain("Full replacement");
  });
});
