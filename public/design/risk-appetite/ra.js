// Fixtures and shared rendering for the Risk appetite proposals (#633, part of #554). Static: nothing is saved, state lives in
// this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// Rules shown here (product owner, #554):
//  - a 5x5 rubric, likelihood 1-5 x impact 1-5 = score 1-25, versioned (v1 here);
//  - a Risk gets an inherent and a residual rating, the mitigating Controls linked to it and a dated treatment decision;
//  - a Risk that was never rated keeps its old severity as a LEGACY assessment, shown as such until it is rated;
//  - one Organization-wide appetite threshold, set by an Admin; a residual score ABOVE it is a breach;
//  - a breach is a My tasks item for Risk Owners and for the Business Risk Owners whose portfolio covers the System
//    (a Business Risk Owner never sees an Organization Risk, which belongs to no System);
//  - Risks stay per System plus Organization Risks; a Business Unit's figures are sums over its Systems; no key risk indicators.
// Judgement calls (flagged in the PR): a Risk Owner or an Admin rates; accepting a Risk does not clear a breach by itself.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');

  const RUBRIC = {
    version: 'v1', since: '2026-12-01',
    L: [['Rare', 'Not expected in the next 3 years'], ['Unlikely', 'Once in 1 to 3 years'], ['Possible', 'Once a year'], ['Likely', 'Several times a year'], ['Almost certain', 'Monthly or more']],
    I: [['Negligible', 'No effect on the service or on people'], ['Minor', 'Short slowdown, handled by the team'], ['Moderate', 'A day of lost service or a few people affected'], ['Major', 'A week of lost service, a reportable incident'], ['Severe', 'Harm to many people, a regulator or a court involved']],
  };
  const S = { threshold: 12, setBy: 'Default Admin', setOn: '2026-12-01', log: [{ on: '2026-12-01', by: 'Default Admin', text: 'Set the appetite threshold to 12 (rubric v1).' }] };

  const BUS = [['finance', 'Finance'], ['retail', 'Retail'], ['people', 'People & Culture'], ['procurement', 'Procurement']];
  const SYSTEMS = [
    { id: 'S1', name: 'Payroll', bu: 'people', owner: 'Marcus Lindqvist' },
    { id: 'S2', name: 'Recruitment portal', bu: 'people', owner: 'Karin Dahl' },
    { id: 'S3', name: 'Customer portal', bu: 'retail', owner: 'Marcus Lindqvist' },
    { id: 'S4', name: 'Webshop payments', bu: 'retail', owner: 'Oskar Lund' },
    { id: 'S5', name: 'General ledger', bu: 'finance', owner: 'Karin Dahl' },
    { id: 'S6', name: 'Data warehouse', bu: 'finance', owner: 'Oskar Lund' },
    { id: 'S7', name: 'Supplier portal', bu: 'procurement', owner: 'Sara Ek' },
  ];
  // The Business Risk Owner's portfolio (Lena Holm): Business Units, never Organization Risks.
  const PORTFOLIO = { BUSINESS_RISK_OWNER: ['finance', 'retail'] };
  const CTL = {
    'C-AC-02': ['Role-based access control', 'Fulfilled'], 'C-LOG-04': ['Access logging and review', 'In Progress'], 'C-CRY-01': ['Encryption of data at rest', 'Fulfilled'],
    'C-PAY-03': ['Tokenised card data', 'In Progress'], 'C-BCP-01': ['Tested continuity plan', 'Not Started'], 'C-BKP-02': ['Restore test of backups', 'In Progress'],
    'C-MFA-01': ['Multi-factor authentication', 'Fulfilled'], 'C-CHG-05': ['Four-eyes on journal entries', 'Fulfilled'], 'C-RET-01': ['Retention and deletion', 'Not Started'], 'C-SUP-02': ['Supplier access review', 'Not Started'],
  };
  const r = (l, i, on, by) => ({ l, i, on, by, v: 'v1' });
  const RISKS = [
    { id: 'R-101', title: 'Unauthorised access to payroll data', sys: 'S1', owner: 'Johan Berg', source: 'Requirement non-conformance', legacy: 'High', inh: r(4, 5, '2026-11-20', 'Johan Berg'), res: r(3, 4, '2026-11-20', 'Johan Berg'), ctl: ['C-AC-02', 'C-LOG-04'], treat: { kind: 'Mitigate', on: '2026-11-20', by: 'Johan Berg', note: 'Finish the access-log review before year end.' } },
    { id: 'R-102', title: 'Payroll run is late after an outage', sys: 'S1', owner: 'Johan Berg', source: 'Ad hoc', legacy: 'Medium', inh: r(3, 4, '2026-11-20', 'Johan Berg'), res: r(2, 4, '2026-11-20', 'Johan Berg'), ctl: ['C-BKP-02'], treat: { kind: 'Mitigate', on: '2026-11-20', by: 'Johan Berg', note: 'Restore test every quarter.' } },
    { id: 'R-103', title: 'Card data exposed in the checkout', sys: 'S4', owner: 'Johan Berg', source: 'Audit finding', legacy: 'High', inh: r(4, 5, '2026-12-05', 'Johan Berg'), res: r(3, 5, '2026-12-05', 'Johan Berg'), ctl: ['C-PAY-03', 'C-CRY-01'], treat: { kind: 'Mitigate', on: '2026-12-05', by: 'Johan Berg', note: 'Tokenisation goes live in Q1; re-rate then.' } },
    { id: 'R-104', title: 'Customer accounts taken over', sys: 'S3', owner: 'Sara Ek', source: 'Requirement non-conformance', legacy: 'High', inh: r(5, 4, '2026-12-10', 'Johan Berg'), res: r(4, 4, '2026-12-10', 'Johan Berg'), ctl: ['C-MFA-01'], treat: null },
    { id: 'R-105', title: 'Journal entries posted without review', sys: 'S5', owner: 'Karin Dahl', source: 'Audit finding', legacy: 'Medium', inh: r(3, 4, '2026-11-02', 'Johan Berg'), res: r(2, 3, '2026-11-02', 'Johan Berg'), ctl: ['C-CHG-05'], treat: { kind: 'Accept', on: '2026-11-02', by: 'Johan Berg', note: 'The remaining exposure is small and reviewed monthly.' } },
    { id: 'R-106', title: 'Personal data kept beyond its retention period', sys: 'S6', owner: 'Oskar Lund', source: 'Requirement non-conformance', legacy: 'High', inh: null, res: null, ctl: [], treat: null },
    { id: 'R-107', title: 'Supplier data leaks through shared accounts', sys: 'S7', owner: 'Sara Ek', source: 'Ad hoc', legacy: 'Medium', inh: null, res: null, ctl: [], treat: null },
    { id: 'R-108', title: 'Applicant data sent by e-mail', sys: 'S2', owner: 'Johan Berg', source: 'Ad hoc', legacy: 'Medium', inh: r(3, 3, '2026-12-12', 'Johan Berg'), res: null, ctl: [], treat: null },
    { id: 'R-109', title: 'No tested continuity plan for the Organization', sys: null, owner: 'Johan Berg', source: 'Audit finding', legacy: 'High', inh: r(4, 4, '2026-12-03', 'Johan Berg'), res: r(4, 4, '2026-12-03', 'Johan Berg'), ctl: ['C-BCP-01'], treat: { kind: 'Mitigate', on: '2026-12-03', by: 'Johan Berg', note: 'The plan is drafted but never exercised.' } },
    { id: 'R-110', title: 'A third-party script is compromised', sys: 'S3', owner: 'Marcus Lindqvist', source: 'Ad hoc', legacy: 'Low', inh: null, res: null, ctl: [], treat: null },
    { id: 'R-111', title: 'Backups cannot be restored', sys: 'S6', owner: 'Oskar Lund', source: 'Requirement non-conformance', legacy: 'High', inh: r(4, 4, '2026-11-25', 'Johan Berg'), res: r(3, 3, '2026-11-25', 'Johan Berg'), ctl: ['C-BKP-02'], treat: { kind: 'Transfer', on: '2026-11-25', by: 'Johan Berg', note: 'The cloud supplier restores under the contract.' } },
  ];
  RISKS.forEach((k) => {
    k.hist = [{ on: '2026-10-01', by: 'System', text: 'Risk opened with the severity ' + k.legacy + ' (legacy assessment).' }];
    if (k.inh) k.hist.push({ on: k.inh.on, by: k.inh.by, text: 'Rated inherent ' + k.inh.l + '\u00d7' + k.inh.i + ' = ' + k.inh.l * k.inh.i + (k.res ? ', residual ' + k.res.l + '\u00d7' + k.res.i + ' = ' + k.res.l * k.res.i : '') + ' (rubric v1).' });
  });

  const sysOf = (k) => SYSTEMS.find((s) => s.id === k.sys) || null;
  const buName = (id) => (BUS.find((b) => b[0] === id) || [0, ''])[1];
  const buOf = (k) => { const s = sysOf(k); return s ? s.bu : null; };
  const score = (x) => x ? x.l * x.i : 0;
  const above = (k) => !!k.res && score(k.res) > S.threshold;
  const state = (k) => !k.inh && !k.res ? 'legacy' : !k.res ? 'partial' : above(k) ? 'breach' : 'within';

  // ---- who sees and does what
  const roleKey = () => Appbar.role().key;
  const me = () => Appbar.role().person;
  const canRate = () => ['RISK_OWNER', 'ADMIN'].includes(roleKey());
  const canSetThreshold = () => roleKey() === 'ADMIN';
  const visible = () => {
    const k = roleKey();
    if (k === 'BUSINESS_RISK_OWNER') return RISKS.filter((x) => x.sys && PORTFOLIO[k].includes(buOf(x)));
    if (k === 'SYSTEM_OWNER') return RISKS.filter((x) => x.sys && sysOf(x).owner === me());
    return RISKS;
  };
  const portfolioBus = () => roleKey() === 'BUSINESS_RISK_OWNER' ? PORTFOLIO.BUSINESS_RISK_OWNER : BUS.map((b) => b[0]);
  const byId = (id) => RISKS.find((x) => x.id === id);

  // ---- My tasks: a breach is an item for Risk Owners and for Business Risk Owners in scope (never an Organization Risk)
  function tasks() {
    const k = roleKey();
    if (k !== 'RISK_OWNER' && k !== 'BUSINESS_RISK_OWNER') return [];
    const rs = RISKS.filter((x) => above(x) && (k === 'RISK_OWNER' || (x.sys && PORTFOLIO[k].includes(buOf(x)))));
    return rs.sort((a, b) => score(b.res) - score(a.res)).map((x) => ({ risk: x, kind: 'breach' }));
  }

  // ---- mutators (prototype only)
  function saveRating(id, d, by) {
    const k = byId(id);
    k.inh = { ...d.inh, on: TODAY, by, v: RUBRIC.version }; k.res = { ...d.res, on: TODAY, by, v: RUBRIC.version };
    k.ctl = d.ctl.slice(); k.treat = { kind: d.kind, note: d.note, on: TODAY, by };
    k.hist.push({ on: TODAY, by, text: 'Rated inherent ' + score(k.inh) + ', residual ' + score(k.res) + ' (rubric ' + RUBRIC.version + '); treatment ' + d.kind + '.' + (above(k) ? ' Residual is above the appetite.' : '') });
  }
  function setThreshold(n, by) {
    const was = S.threshold; S.threshold = n; S.setBy = by; S.setOn = TODAY;
    S.log.push({ on: TODAY, by, text: 'Changed the appetite threshold from ' + was + ' to ' + n + '.' });
    RISKS.forEach((k) => { if (k.res) k.hist.push({ on: TODAY, by, text: 'Appetite threshold is now ' + n + ': residual ' + score(k.res) + (above(k) ? ' is above it.' : ' is within it.') }); });
  }

  // ---- small renderers
  const tone = (n) => n > S.threshold ? 'bad' : n > S.threshold - 4 ? 'near' : 'ok';
  function sc(n, label) { return `<span class="sc ${tone(n)}"><b>${n}</b>${label ? ' ' + esc(label) : ''}</span>`; }
  const legacyChip = (k) => `<span class="chip plain legacy" title="Old severity, never rated on the rubric">Legacy \u00b7 ${esc(k.legacy)}</span>`;
  function stateChip(k) {
    const s = state(k);
    if (s === 'breach') return '<span class="chip danger">Above appetite</span>';
    if (s === 'within') return '<span class="chip success">Within appetite</span>';
    if (s === 'partial') return '<span class="chip warn">Residual not rated</span>';
    return legacyChip(k);
  }
  const ratingLine = (k) => k.inh ? `Inherent ${sc(score(k.inh))} ${k.res ? '\u2192 residual ' + sc(score(k.res)) : '\u2192 residual not rated'}` : `${legacyChip(k)} <span class="muted-s">not rated on the rubric yet</span>`;
  const where = (k) => k.sys ? esc(sysOf(k).name) : '<span class="scope org">Organization Risk</span>';
  const ctlState = (c) => c === 'Fulfilled' ? 'success' : c === 'In Progress' ? 'warn' : 'plain';

  // 5x5 heat map. rows = likelihood 5..1, columns = impact 1..5. `kind` is 'inh' or 'res'. Cells above the threshold are
  // hatched and outlined as well as tinted, so colour is not the only signal.
  function heat(risks, kind, sel, opts = {}) {
    const cells = {};
    risks.forEach((k) => { const x = k[kind]; if (x) (cells[x.l + ',' + x.i] = cells[x.l + ',' + x.i] || []).push(k); });
    let h = '<div class="heat" role="grid" aria-label="Likelihood by impact"><div class="ax y">Likelihood</div>';
    for (let l = 5; l >= 1; l--) {
      h += `<div class="ax">${l}<small>${esc(RUBRIC.L[l - 1][0])}</small></div>`;
      for (let i = 1; i <= 5; i++) {
        const n = l * i, ks = cells[l + ',' + i] || [], on = sel === l + ',' + i;
        h += `<button type="button" class="hc ${n > S.threshold ? 'over' : n > S.threshold - 4 ? 'near' : 'ok'}" data-cell="${l},${i}" aria-pressed="${on}" aria-label="Likelihood ${l}, impact ${i}, score ${n}, ${plural(ks.length, 'Risk')}${n > S.threshold ? ', above appetite' : ''}"><span class="n">${n}</span>${ks.length ? `<span class="dots">${ks.map((k) => `<i data-risk="${k.id}" title="${esc(k.id + ' ' + k.title)}"></i>`).join('')}</span>` : ''}</button>`;
      }
    }
    h += '<div class="ax"></div>' + [1, 2, 3, 4, 5].map((i) => `<div class="ax x">${i}<small>${esc(RUBRIC.I[i - 1][0])}</small></div>`).join('') + '</div>';
    h += `<p class="muted-s heat-key"><span class="k over"></span> above the appetite (score over ${S.threshold}) <span class="k near"></span> within 4 of it <span class="k ok"></span> well within \u00b7 Impact \u2192</p>`;
    return h;
  }

  function rubricHtml() {
    return `<div class="stack"><p class="muted-s">Rubric <b>${RUBRIC.version}</b> in force since ${fmt(RUBRIC.since)}. Score = likelihood \u00d7 impact, 1 to 25. A change to the rubric is a new version; ratings keep the version they were made under.</p>
      <div class="tbw"><table class="tb"><thead><tr><th>Likelihood</th><th>Meaning</th></tr></thead><tbody>${RUBRIC.L.map((x, n) => `<tr><td><b>${n + 1}</b> ${esc(x[0])}</td><td class="muted-s">${esc(x[1])}</td></tr>`).join('')}</tbody></table></div>
      <div class="tbw"><table class="tb"><thead><tr><th>Impact</th><th>Meaning</th></tr></thead><tbody>${RUBRIC.I.map((x, n) => `<tr><td><b>${n + 1}</b> ${esc(x[0])}</td><td class="muted-s">${esc(x[1])}</td></tr>`).join('')}</tbody></table></div></div>`;
  }

  // Appetite panel. An Admin sets the one Organization-wide threshold; everyone else reads it.
  function thresholdHtml() {
    const over = RISKS.filter(above).length;
    const can = canSetThreshold();
    return `<div class="stack"><div class="row"><div class="bigT"><span>${S.threshold}</span><small>of 25</small></div><div class="grow"><b>Organization appetite threshold</b><div class="muted-s">A residual score above ${S.threshold} is a breach. Rubric ${RUBRIC.version}. Set by ${esc(S.setBy)} on ${fmt(S.setOn)}.</div></div></div>
      ${can ? `<div class="fm"><label class="f">New threshold (1 to 24)<input type="range" min="1" max="24" value="${S.threshold}" id="thrRange" aria-describedby="thrOut"></label><div class="row"><output id="thrOut" class="muted-s">${S.threshold}</output><button type="button" class="btn primary" data-set-thr>Set the threshold</button></div>
        <p class="muted-s" id="thrPreview"></p></div>` : '<div class="note">Only an Admin sets the threshold. There is one for the whole Organization, not one per Business Unit.</div>'}
      <div class="note ${over ? 'warn' : 'ok'}"><b>${plural(over, 'Risk')}</b> ${over === 1 ? 'is' : 'are'} above the appetite right now.</div>
      <details class="sec"><summary>Threshold history<small>append-only</small></summary><ul class="tl">${S.log.slice().reverse().map((e) => `<li><div class="h">${esc(e.text)}</div><div class="when">${esc(e.by)} \u00b7 ${fmt(e.on)}</div></li>`).join('')}</ul></details></div>`;
  }
  function bindThreshold(root, done) {
    root.addEventListener('input', (e) => {
      if (e.target.id !== 'thrRange') return;
      const n = +e.target.value, would = RISKS.filter((k) => k.res && score(k.res) > n).length;
      root.querySelector('#thrOut').textContent = n;
      root.querySelector('#thrPreview').textContent = 'At ' + n + ', ' + plural(would, 'Risk') + ' would be above the appetite (now ' + RISKS.filter(above).length + ').';
    });
    root.addEventListener('click', (e) => {
      if (!e.target.closest('[data-set-thr]')) return;
      if (!canSetThreshold()) return;
      setThreshold(+root.querySelector('#thrRange').value, me()); Kit.toast('Threshold set; every Risk is re-checked against it'); done();
    });
  }

  function summaryHtml(k) {
    const t = k.treat;
    return `<div class="stack">
      <div class="row"><b style="font-size:1.05rem">${esc(k.title)}</b></div>
      <div class="row muted-s">${esc(k.id)} \u00b7 ${where(k)} \u00b7 Risk owner ${esc(k.owner)} \u00b7 ${esc(k.source)}</div>
      ${k.inh ? '' : `<div class="note warn"><b>Legacy assessment.</b> This Risk only has its old severity, <b>${esc(k.legacy)}</b>. It is not scored on the rubric and is never counted in a breach until a Risk Owner rates it.</div>`}
      <div class="rt"><div><span class="lbl">Inherent</span>${k.inh ? sc(score(k.inh)) + `<small>${k.inh.l} \u00d7 ${k.inh.i} \u00b7 ${fmt(k.inh.on)}</small>` : '<small>not rated</small>'}</div><div class="arrow" aria-hidden="true">\u2192</div><div><span class="lbl">Residual</span>${k.res ? sc(score(k.res)) + `<small>${k.res.l} \u00d7 ${k.res.i} \u00b7 ${fmt(k.res.on)}</small>` : '<small>not rated</small>'}</div><div class="arrow" aria-hidden="true">vs</div><div><span class="lbl">Appetite</span><span class="sc ok"><b>${S.threshold}</b></span><small>rubric ${RUBRIC.version}</small></div></div>
      ${above(k) ? `<div class="note bad"><b>Breach.</b> Residual ${score(k.res)} is above the appetite ${S.threshold}. ${clearsText()}</div>` : ''}
      <div><h3 class="h3">Mitigating Controls</h3>${ctlList(k.ctl)}</div>
      <div><h3 class="h3">Treatment decision</h3>${t ? `<div class="cu"><div class="row"><span class="chip wait plain">${esc(t.kind)}</span><span class="muted-s">${fmt(t.on)} \u00b7 ${esc(t.by)}</span></div><div class="muted-s">${esc(t.note)}</div></div>` : '<p class="muted-s">No treatment decision recorded yet.</p>'}</div>
      <details class="sec"><summary>History<small>append-only</small></summary><ul class="tl">${k.hist.slice().reverse().map((e) => `<li><div class="h">${esc(e.text)}</div><div class="when">${esc(e.by)} \u00b7 ${fmt(e.on)}</div></li>`).join('')}</ul></details></div>`;
  }
  const clearsText = () => 'It clears when a Risk Owner re-rates the residual at or below the threshold after the mitigating Controls are in place, or when an Admin changes the threshold. Accepting the Risk does not clear it.';
  function ctlList(codes) {
    return codes.length ? `<ul class="refs">${codes.map((c) => `<li><div class="row"><b>${esc(c)}</b> ${esc(CTL[c][0])} <span class="chip ${ctlState(CTL[c][1])}">${esc(CTL[c][1])}</span></div></li>`).join('')}</ul>` : '<p class="muted-s">None linked yet.</p>';
  }

  // ---- the rating editor: one component, two layouts. mode 'form' stacks the four parts, 'steps' walks through them.
  const KINDS = [['Mitigate', 'Reduce it with Controls and re-rate'], ['Accept', 'Keep it, with a reason'], ['Transfer', 'Move it to a supplier or insurer'], ['Avoid', 'Stop the activity that causes it']];
  function editor(el, id, opts = {}) {
    const k = byId(id), mode = opts.mode || 'form';
    const d = { inh: k.inh ? { l: k.inh.l, i: k.inh.i } : { l: 0, i: 0 }, res: k.res ? { l: k.res.l, i: k.res.i } : { l: 0, i: 0 }, ctl: k.ctl.slice(), kind: k.treat ? k.treat.kind : '', note: k.treat ? k.treat.note : '' };
    const seen = { step: 0, err: '' };
    const STEPS = [['Inherent rating', 'Before any Control'], ['Mitigating Controls', 'What reduces it'], ['Residual rating', 'After the Controls'], ['Treatment decision', 'Dated today'], ['Review and save', 'Score and appetite']];
    const picker = (key, name) => `<fieldset class="pk"><legend>${name}</legend><div class="pk-row"><span class="muted-s">Likelihood</span><span class="seg" role="group" aria-label="${name} likelihood">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-set="${key}.l.${n}" aria-pressed="${d[key].l === n}" title="${esc(RUBRIC.L[n - 1][0] + ': ' + RUBRIC.L[n - 1][1])}">${n}</button>`).join('')}</span><span class="muted-s">${d[key].l ? esc(RUBRIC.L[d[key].l - 1][0]) : 'pick one'}</span></div>
      <div class="pk-row"><span class="muted-s">Impact</span><span class="seg" role="group" aria-label="${name} impact">${[1, 2, 3, 4, 5].map((n) => `<button type="button" data-set="${key}.i.${n}" aria-pressed="${d[key].i === n}" title="${esc(RUBRIC.I[n - 1][0] + ': ' + RUBRIC.I[n - 1][1])}">${n}</button>`).join('')}</span><span class="muted-s">${d[key].i ? esc(RUBRIC.I[d[key].i - 1][0]) : 'pick one'}</span></div>
      <div class="row">${d[key].l && d[key].i ? 'Score ' + sc(d[key].l * d[key].i) + (key === 'res' ? (d.res.l * d.res.i > S.threshold ? ' <span class="chip danger">Above appetite</span>' : ' <span class="chip success">Within appetite</span>') : '') : '<span class="muted-s">Score appears when both are picked</span>'}</div></fieldset>`;
    const ctls = () => {
      const sys = k.sys, pool = Object.keys(CTL);
      return `<fieldset class="pk"><legend>Mitigating Controls</legend><p class="muted-s">Tick the Controls that reduce this Risk. They keep their own status; the link is what the residual rating rests on.</p><div class="stack" style="gap:6px">${pool.map((c) => `<label class="ck"><input type="checkbox" data-ctl="${c}" ${d.ctl.includes(c) ? 'checked' : ''}> <b>${esc(c)}</b> ${esc(CTL[c][0])} <span class="chip ${ctlState(CTL[c][1])}">${esc(CTL[c][1])}</span></label>`).join('')}</div>${sys ? '' : '<p class="muted-s">An Organization Risk links Organizational Controls.</p>'}</fieldset>`;
    };
    const treat = () => `<fieldset class="pk"><legend>Treatment decision</legend><div class="kinds">${KINDS.map(([n, t]) => `<label class="kind"><input type="radio" name="kind" value="${n}" ${d.kind === n ? 'checked' : ''}> <span><b>${n}</b><small>${esc(t)}</small></span></label>`).join('')}</div><label class="f">Reason<textarea data-note rows="2" placeholder="Why this decision">${esc(d.note)}</textarea></label><p class="muted-s">Dated ${fmt(TODAY)} and signed by ${esc(me())}. A new decision never overwrites the old one: it is added to the history.</p></fieldset>`;
    const problems = () => {
      const p = [];
      if (!d.inh.l || !d.inh.i) p.push('Rate the inherent likelihood and impact.');
      if (!d.res.l || !d.res.i) p.push('Rate the residual likelihood and impact.');
      if (d.inh.l && d.res.l && d.res.l * d.res.i > d.inh.l * d.inh.i) p.push('The residual score cannot be higher than the inherent score.');
      if (d.inh.l && d.res.l && d.res.l * d.res.i < d.inh.l * d.inh.i && !d.ctl.length) p.push('A residual score below the inherent one needs at least one mitigating Control.');
      if (!d.kind) p.push('Pick a treatment decision.');
      if (!d.note.trim()) p.push('Give the reason for the decision.');
      return p;
    };
    const review = () => `<div data-rv>${reviewInner()}</div>`;
    const reviewInner = () => {
      const p = problems(), si = d.inh.l * d.inh.i, sr = d.res.l * d.res.i;
      return `<div class="stack"><div class="rt"><div><span class="lbl">Inherent</span>${si ? sc(si) : '<small>missing</small>'}</div><div class="arrow">\u2192</div><div><span class="lbl">Residual</span>${sr ? sc(sr) : '<small>missing</small>'}</div><div class="arrow">vs</div><div><span class="lbl">Appetite</span><span class="sc ok"><b>${S.threshold}</b></span></div></div>
        ${sr ? `<div class="note ${sr > S.threshold ? 'bad' : 'ok'}">${sr > S.threshold ? '<b>This will be a breach.</b> The residual is above the appetite, so it appears in My tasks for Risk Owners' + (k.sys ? ' and for the Business Risk Owners whose portfolio covers ' + esc(sysOf(k).name) : ' (an Organization Risk is not shown to a Business Risk Owner)') + '.' : '<b>Within appetite.</b> ' + (above(k) ? 'Saving clears the breach in My tasks.' : 'Nothing is raised in My tasks.')}</div>` : ''}
        <p class="muted-s">${d.ctl.length} mitigating ${d.ctl.length === 1 ? 'Control' : 'Controls'} \u00b7 ${d.kind ? esc(d.kind) : 'no treatment decision'} \u00b7 rubric ${RUBRIC.version}</p>
        ${p.length ? `<div class="note warn"><b>Before you can save</b><ul style="margin:4px 0 0 18px;padding:0">${p.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : ''}
        <div class="row"><button type="button" class="btn primary" data-save ${p.length ? 'aria-disabled="true"' : ''}>Save the rating</button>${opts.onCancel ? '<button type="button" class="btn ghost" data-cancel>Cancel</button>' : ''}</div></div>`;
    };
    function render() {
      if (!canRate()) { el.innerHTML = summaryHtml(k) + '<div class="note" style="margin-top:12px">Only a Risk Owner or an Admin rates a Risk. You can read the rating.</div>'; return; }
      const legacy = k.inh ? '' : `<div class="note warn"><b>Legacy assessment.</b> Old severity <b>${esc(k.legacy)}</b>. Rating replaces it on the rubric; the old value stays in the history.</div>`;
      if (mode === 'form') {
        el.innerHTML = `<div class="stack">${legacy}${picker('inh', 'Inherent rating')}${ctls()}${picker('res', 'Residual rating')}${treat()}${review()}</div>`;
      } else {
        const body = [() => picker('inh', 'Inherent rating'), ctls, () => picker('res', 'Residual rating'), treat, review][seen.step]();
        el.innerHTML = `<div class="guide"><div class="card"><ol class="steps">${STEPS.map((s, n) => `<li><button type="button" data-step="${n}" ${seen.step === n ? 'aria-current="step"' : ''} class="${n < seen.step ? 'done' : ''}"><span class="n">${n < seen.step ? '\u2713' : n + 1}</span><span><b>${s[0]}</b><small>${s[1]}</small></span></button></li>`).join('')}</ol></div>
          <div class="stack">${legacy}${body}${seen.step < 4 ? `<div class="row"><button type="button" class="btn" data-step="${Math.max(0, seen.step - 1)}" ${seen.step ? '' : 'disabled'}>Back</button><button type="button" class="btn primary" data-step="${seen.step + 1}">Next: ${STEPS[seen.step + 1][0]}</button></div>` : ''}</div></div>`;
      }
    }
    if (el._ra) el.removeEventListener('click', el._ra.c), el.removeEventListener('change', el._ra.h), el.removeEventListener('input', el._ra.i);
    const c = (e) => {
      const s = e.target.closest('[data-set]'); if (s) { const [key, f, n] = s.dataset.set.split('.'); d[key][f] = +n; render(); return; }
      const st = e.target.closest('[data-step]'); if (st && !st.disabled) { seen.step = Math.min(4, +st.dataset.step); render(); return; }
      if (e.target.closest('[data-cancel]')) { opts.onCancel(); return; }
      if (e.target.closest('[data-save]')) {
        if (problems().length) { Kit.toast(problems()[0]); return; }
        saveRating(id, d, me()); Kit.toast('Rating saved and dated ' + fmt(TODAY)); if (opts.onSave) opts.onSave(id);
      }
    };
    const h = (e) => {
      if (e.target.dataset.ctl) { const c2 = e.target.dataset.ctl; d.ctl = e.target.checked ? d.ctl.concat(c2) : d.ctl.filter((x) => x !== c2); render(); }
      if (e.target.name === 'kind') { d.kind = e.target.value; render(); }
    };
    const i = (e) => { if (e.target.dataset.note !== undefined) { d.note = e.target.value; const rv = el.querySelector('[data-rv]'); if (rv) rv.innerHTML = reviewInner(); } };
    el._ra = { c, h, i };
    el.addEventListener('click', c); el.addEventListener('change', h); el.addEventListener('input', i);
    render();
  }

  // ---- Business Unit roll-up: sums over its Systems. Organization Risks belong to no System, so they are in no Business Unit.
  function rollup(buId, risks) {
    const sys = SYSTEMS.filter((s) => s.bu === buId);
    const rows = sys.map((s) => {
      const rs = risks.filter((k) => k.sys === s.id);
      return { s, n: rs.length, rated: rs.filter((k) => k.res).length, unrated: rs.filter((k) => !k.res).length, br: rs.filter(above).length, inh: rs.reduce((a, k) => a + score(k.inh), 0), res: rs.reduce((a, k) => a + score(k.res), 0), rs };
    });
    const sum = (f) => rows.reduce((a, x) => a + x[f], 0);
    return { rows, n: sum('n'), rated: sum('rated'), unrated: sum('unrated'), br: sum('br'), inh: sum('inh'), res: sum('res') };
  }
  function rollupTable(buId, risks) {
    const u = rollup(buId, risks);
    return `<div class="tbw"><table class="tb"><thead><tr><th>System</th><th>Risks</th><th>Rated</th><th>Unrated</th><th>Above appetite</th><th>Inherent \u03a3</th><th>Residual \u03a3</th></tr></thead><tbody>${u.rows.map((x) => `<tr><td>${esc(x.s.name)}</td><td>${x.n}</td><td>${x.rated}</td><td>${x.unrated ? `<span class="chip plain legacy">${x.unrated}</span>` : 0}</td><td>${x.br ? `<span class="chip danger">${x.br}</span>` : 0}</td><td>${x.inh || '\u2013'}</td><td>${x.res || '\u2013'}</td></tr>`).join('')}
      <tr class="tot"><td><b>${esc(buName(buId))}</b> (sum of its Systems)</td><td><b>${u.n}</b></td><td><b>${u.rated}</b></td><td><b>${u.unrated}</b></td><td><b>${u.br}</b></td><td><b>${u.inh || '\u2013'}</b></td><td><b>${u.res || '\u2013'}</b></td></tr></tbody></table></div>`;
  }

  function tasksHtml(open) {
    const ts = tasks(), k = roleKey();
    if (!ts.length) {
      return `<div class="done-state">${Kit.CHECK}<h3>${k === 'RISK_OWNER' || k === 'BUSINESS_RISK_OWNER' ? 'No breaches' : 'Nothing here'}</h3><p>${k === 'RISK_OWNER' || k === 'BUSINESS_RISK_OWNER' ? 'No residual score is above the appetite of ' + S.threshold + '.' : 'Breaches are tasks for Risk Owners and for the Business Risk Owners whose portfolio covers the System. Switch the acting user to see them.'}</p></div>`;
    }
    return `<ul class="rl">${ts.map(({ risk: x }) => `<li class="pick" tabindex="0" data-task="${x.id}"><div><div class="t">Residual risk above the appetite: ${esc(x.title)}</div><div class="s">${esc(x.id)} \u00b7 ${x.sys ? esc(sysOf(x).name) + ' \u00b7 ' + esc(buName(buOf(x))) : 'Organization Risk'} \u00b7 residual ${score(x.res)} vs ${S.threshold} \u00b7 rated ${fmt(x.res.on)}</div><div class="s">${k === 'RISK_OWNER' ? 'Re-rate the residual once the Controls are in place; the item disappears when it is at or below ' + S.threshold + '.' : 'Read-only: the Risk Owner re-rates it. You can follow it to its System.'}</div></div><div class="side">${sc(score(x.res), 'residual')}<span class="left gone">${k === 'RISK_OWNER' ? 'Open the Risk' : 'View'}</span></div></li>`).join('')}</ul>`;
  }

  window.RA = {
    esc, TODAY, fmt, plural, RUBRIC, S, BUS, SYSTEMS, RISKS, CTL, PORTFOLIO, sysOf, buName, buOf, score, above, state, byId,
    roleKey, me, canRate, canSetThreshold, visible, portfolioBus, tasks, saveRating, setThreshold,
    sc, legacyChip, stateChip, ratingLine, where, heat, rubricHtml, thresholdHtml, bindThreshold, summaryHtml, ctlList, editor, rollup, rollupTable, tasksHtml, clearsText,
  };
})();
