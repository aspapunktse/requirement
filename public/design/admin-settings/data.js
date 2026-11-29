// Sample App Settings and Sensitivity Levels for the three proposals. The settings and their rules are the registry in
// src/lib/app-settings.ts (an integer within a range, text within a length, an on/off), the levels are
// src/lib/sensitivity-level-defaults.ts, and the colour maths is ported from src/lib/sensitivity-colours.ts.
// "Effects" are computed from a few sample Systems so a page can show what a value would do before it is saved.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const SECTIONS = ['Systems list', 'Organization', 'Evaluation'];
  const settings = [
    { key: 'systems.staleDraftDays', section: 'Systems list', label: 'Stale Draft after', type: 'integer', unit: 'days', min: 1, max: 365, def: 60, trends: true, value: 45, by: 'Default Admin', at: '2026-11-12 10:42',
      help: 'A System that is still a Draft and has not changed for more than this many days needs attention.', used: 'Systems list: "Needs attention" view and the stale badge' },
    { key: 'systems.underFulfilledPercent', section: 'Systems list', label: '"Under N% met" threshold', type: 'integer', unit: '%', min: 1, max: 100, def: 70, trends: true, value: 70, by: null, at: null,
      help: 'The saved view for roles without a view of their own lists Systems whose base-Framework fulfilment is below this percentage.', used: 'Systems list: the default saved view for Internal Auditors and Viewers' },
    { key: 'organization.name', section: 'Organization', label: 'Organization name', type: 'text', maxLength: 200, def: '', value: 'Nordlys Energi AB', by: 'Default Admin', at: '2026-10-30 14:05',
      help: 'Named on the cover of the Statement of Applicability export for audit. Leave it empty to leave the Organization line out.', used: 'Statement of Applicability export for audit' },
    { key: 'evaluation.stagedForNewSystems', section: 'Evaluation', label: 'Staged evaluation for new Systems', type: 'boolean', def: false, value: false, by: null, at: null,
      help: 'When on, a System created from then on is evaluated in stages (first round, then OG1) instead of being submitted for one review. Systems already created keep the flow they have.', used: 'Creating a System' },
  ];
  const log = [
    { when: '2026-11-12 10:42', by: 'Default Admin', text: 'Stale Draft after (systems.staleDraftDays) changed from 60 to 45' },
    { when: '2026-10-30 14:05', by: 'Default Admin', text: 'Organization name (organization.name) changed from "" to "Nordlys Energi AB"' },
  ];
  const DEF_LEVELS = [
    { level: 1, label: 'Public', description: 'Information anyone may see. Publishing it harms nobody.', textColor: '#475569', backgroundColor: '#F1F5F9' },
    { level: 2, label: 'Internal', description: 'Everyday business information meant for staff, not for the public.', textColor: '#1D4ED8', backgroundColor: '#EFF6FF' },
    { level: 3, label: 'Sensitive', description: 'Information that would cause harm or embarrassment if it leaked.', textColor: '#854D0E', backgroundColor: '#FEF9C3' },
    { level: 4, label: 'Highly Sensitive', description: 'Information whose leak would seriously harm people or the business, or break the law.', textColor: '#9A3412', backgroundColor: '#FFEDD5' },
    { level: 5, label: 'Critical Sensitivity', description: 'Information whose leak or loss would threaten the organisation itself.', textColor: '#991B1B', backgroundColor: '#FEE2E2' },
  ];
  const levels = DEF_LEVELS.map((l) => ({ ...l }));
  levels[1].label = 'Internal use'; // one customised level, so "changed from default" has something to show
  const used = { 1: { systems: 3, controls: 0 }, 2: { systems: 12, controls: 0 }, 3: { systems: 9, controls: 6 }, 4: { systems: 4, controls: 5 }, 5: { systems: 1, controls: 2 } };
  const drafts = [['Payroll Portal', 12], ['Vendor Portal', 33], ['Intranet CMS', 41], ['Expense Tool', 64], ['HR Archive', 75], ['Legacy CRM', 118]];
  const fulfil = [['ServiceNow', 92], ['Intranet CMS', 88], ['HR Archive', 78], ['Data Warehouse', 71], ['Expense Tool', 66], ['Payroll Portal', 61], ['Vendor Portal', 54], ['Legacy CRM', 47]];

  const def = (k) => settings.find((s) => s.key === k);
  // The draft's problem as the form states it, '' when acceptable; parse turns the text into the value that would be saved
  function parse(s, raw) { return s.type === 'boolean' ? raw === true || raw === 'true' : s.type === 'text' ? String(raw).trim() : /^\d+$/.test(String(raw).trim()) ? Number(String(raw).trim()) : NaN; }
  function problem(s, raw) {
    const v = parse(s, raw);
    if (s.type === 'text') return v.length > s.maxLength ? `At most ${s.maxLength} characters` : '';
    if (s.type === 'integer') return Number.isInteger(v) && v >= s.min && v <= s.max ? '' : `A whole number from ${s.min} to ${s.max}`;
    return '';
  }
  const shown = (v) => (typeof v === 'string' ? JSON.stringify(v) : String(v));
  const fmtDef = (s) => s.type === 'boolean' ? (s.def ? 'on' : 'off') : s.type === 'text' ? 'not set' : s.def + ' ' + s.unit;
  const isDefault = (s) => s.value === s.def;
  function save(s, raw, actor) { const v = parse(s, raw); if (v === s.value) return false;
    log.unshift({ when: '2026-11-29 09:15', by: actor || 'Default Admin', text: `${s.label} (${s.key}) changed from ${shown(s.value)} to ${shown(v)}` });
    s.value = v; s.by = actor || 'Default Admin'; s.at = '2026-11-29 09:15'; return true; }
  const lastChange = (s) => s.at ? `Last changed by ${esc(s.by)} on ${s.at}.` : 'Not changed yet; the default is in use.';

  // What a value would do, from the sample Systems: { text, items, note }
  function effect(s, raw) {
    const v = parse(s, raw);
    if (problem(s, raw)) return { text: 'Enter a valid value to see its effect.', items: [] };
    if (s.key === 'systems.staleDraftDays') { const hit = drafts.filter((d) => d[1] > v); return { text: `${hit.length} of ${drafts.length} Draft Systems would need attention.`, items: hit.map((d) => `${d[0]} (${d[1]} days)`), note: 'The trend lines count earlier days under the value in force then, so a line can jump on the day a threshold changes.' }; }
    if (s.key === 'systems.underFulfilledPercent') { const hit = fulfil.filter((d) => d[1] < v); return { text: `${hit.length} of ${fulfil.length} Systems would be listed as under ${v}% met.`, items: hit.map((d) => `${d[0]} (${d[1]}%)`), note: 'The trend lines count earlier days under the value in force then, so a line can jump on the day a threshold changes.' }; }
    if (s.key === 'organization.name') return { text: v ? `The export cover reads "Organization: ${v}".` : 'The Organization line is left out of the export cover.', items: [] };
    return { text: v ? 'A new System starts in its first round, then OG1 (Self or Full track).' : 'A new System is submitted for one review, as before.', items: [], note: 'Systems already created keep the flow they have.' };
  }

  // Colour maths, ported from src/lib/sensitivity-colours.ts
  const MIN = 4.5, isHex = (v) => /^#[0-9a-f]{6}$/i.test(v), norm = (v) => v.trim().toUpperCase();
  const ch = (h) => { const n = parseInt(h.slice(1), 16); return [(n >> 16) & 255, (n >> 8) & 255, n & 255]; };
  const lum = (h) => { const [r, g, b] = ch(h).map((v) => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : Math.pow((s + 0.055) / 1.055, 2.4); }); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
  const ratio = (a, b) => (Math.max(lum(a), lum(b)) + 0.05) / (Math.min(lum(a), lum(b)) + 0.05);
  function toHsl(h) { const [r, g, b] = ch(h).map((v) => v / 255), mx = Math.max(r, g, b), mn = Math.min(r, g, b), l = (mx + mn) / 2, d = mx - mn; let hue = 0, s = 0;
    if (d) { s = d / (1 - Math.abs(2 * l - 1)); hue = mx === r ? ((g - b) / d) % 6 : mx === g ? (b - r) / d + 2 : (r - g) / d + 4; hue = (hue * 60 + 360) % 360; } return [hue, s * 100, l * 100]; }
  function fromHsl(h, s, l) { const sat = s / 100, li = l / 100, k = (n) => (n + h / 30) % 12, a = sat * Math.min(li, 1 - li), f = (n) => li - a * Math.max(-1, Math.min(k(n) - 3, Math.min(9 - k(n), 1)));
    return '#' + [f(0), f(8), f(4)].map((v) => Math.round(v * 255).toString(16).padStart(2, '0')).join('').toUpperCase(); }
  function deriveDark(tc, bc) { const [hf, sf] = toHsl(tc), [hb, sb] = toHsl(bc), bg = fromHsl(hb, Math.min(sb, 50), 17), sat = Math.max(20, Math.min(sf, 85)); let l = 86, t = fromHsl(hf, sat, l);
    while (ratio(t, bg) < MIN && l < 98) { l++; t = fromHsl(hf, sat, l); } return { textColor: t, backgroundColor: bg, ratio: ratio(t, bg) }; }
  // The problems that stop a level edit from being saved (shape, unique label, contrast in both modes)
  function levelProblems(d, n) {
    const out = [], label = d.label.trim();
    if (!label) out.push('Give the level a label.'); else if (label.length > 40) out.push('Keep the label to 40 characters.');
    if (!d.description.trim()) out.push('Give the level a description.'); else if (d.description.trim().length > 300) out.push('Keep the description to 300 characters.');
    if (!isHex(norm(d.textColor))) out.push('Text colour must be a hex colour in the form #RRGGBB.');
    if (!isHex(norm(d.backgroundColor))) out.push('Background colour must be a hex colour in the form #RRGGBB.');
    const clash = levels.find((o) => o.level !== n && o.label.toLowerCase() === label.toLowerCase()); if (clash) out.push(`${label}: level ${clash.level} already has this label. Labels must be different.`);
    if (!out.length) { const r = ratio(norm(d.textColor), norm(d.backgroundColor)); if (r < MIN) out.push(`Level ${n}: contrast ${r.toFixed(2)}:1 is under ${MIN}:1 (WCAG AA).`); else if (deriveDark(norm(d.textColor), norm(d.backgroundColor)).ratio < MIN) out.push(`Level ${n}: the derived dark colours miss ${MIN}:1.`); }
    return out;
  }
  const chipStyle = (t, b) => `color:${t};background:${b};border:1px solid color-mix(in srgb, ${t} 25%, transparent)`;
  const chip = (l, t, b) => `<span class="slev" style="${chipStyle(t || l.textColor, b || l.backgroundColor)}">${esc(l.label)}</span>`;
  const saveLevel = (n, d) => { const l = levels.find((x) => x.level === n); Object.assign(l, { label: d.label.trim(), description: d.description.trim(), textColor: norm(d.textColor), backgroundColor: norm(d.backgroundColor) }); };
  const levelChanged = (l) => { const d = DEF_LEVELS.find((x) => x.level === l.level); return ['label', 'description', 'textColor', 'backgroundColor'].some((k) => l[k] !== d[k]); };
  const gate = () => `<section class="card gate"><div class="done-state"><svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><rect x="14" y="25" width="28" height="20" rx="4" stroke="var(--accent)" stroke-width="3"/><path d="M20 25v-5a8 8 0 0 1 16 0v5" stroke="var(--accent)" stroke-width="3"/></svg>
    <h3>Only Admins can change settings.</h3><p>You are acting as ${esc(Appbar.role().person)}, ${esc(Appbar.role().label)}. App Settings and Sensitivity Levels are an Admin page.</p>
    <button class="btn primary" type="button" onclick="Appbar.setRole('ADMIN')">Act as Admin</button></div></section>`;
  if (!/role=/.test(location.hash)) window.history.replaceState(null, '', '#role=ADMIN');
  window.AS = { SECTIONS, settings, levels, DEF_LEVELS, log, used, drafts, fulfil, def, parse, problem, shown, fmtDef, isDefault, save, lastChange, effect, MIN, isHex, norm, ratio, deriveDark, levelProblems, chip, saveLevel, levelChanged, gate, esc, chipStyle };
})();
