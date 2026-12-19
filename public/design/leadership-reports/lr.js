// Fixtures and shared rendering for the Leadership Report proposals (#641, part of #556). Static: nothing is saved, state lives
// in this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "Leadership Report" is the working name of the record (the term is settled on #556's slice 1, #642).
// Decisions shown here (product owner, #556): one monthly report per Business Unit or Compliance Boundary, for its leaders; the
// Business Unit's Business Risk Owner or the Boundary Owner approves it, and values, labels and commentary freeze at approval;
// measures are the Compliance Percentage trend, overdue Risks, open Corrective Actions and current and expired Waiver Approvals,
// each with its definition, denominator and reporting date; readers see the frozen aggregates and commentary only, and a
// drill-down link opens only records the reader can already open; export is a PDF of the frozen report.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const monthLabel = (ym) => MON[+ym.slice(5) - 1] + ' ' + ym.slice(0, 4);
  const lastDay = (ym) => { const [y, m] = ym.split('-').map(Number); return new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10); };
  const monthIdx = (ym) => +ym.slice(0, 4) * 12 + +ym.slice(5) - 1;
  const STAFF = ['ADMIN', 'COMPLIANCE_MANAGER', 'INTERNAL_AUDITOR'];

  // Business Units and Compliance Boundaries. `owner` is the Business Unit's Business Risk Owner or the Boundary's Boundary Owner (a
  // per-Boundary assignment, so it can be any User). `leaders` are the Users its report is shared with. series = Compliance
  // Percentage per Framework, 13 months Nov 2025 to Nov 2026.
  const SUBJECTS = {
    CO: { id: 'CO', kind: 'Business Unit', name: 'Customer Operations', owner: 'Lena Holm', ownerTitle: 'Business Risk Owner', leaders: ['Sara Ek', 'Johan Berg'],
      fw: [['ISO/IEC 27001', 118, [60, 61, 63, 64, 66, 67, 70, 71, 73, 74, 76, 78, 79]], ['NIS2', 72, [47, 48, 50, 53, 55, 57, 58, 60, 61, 63, 64, 66, 67]]] },
    FP: { id: 'FP', kind: 'Business Unit', name: 'Finance & Procurement', owner: 'Elin Wallin', ownerTitle: 'Business Risk Owner', leaders: ['Marcus Lindqvist'],
      fw: [['ISO/IEC 27001', 96, [72, 72, 73, 74, 74, 75, 77, 78, 78, 80, 81, 82, 84]], ['Cyber Essentials', 54, [70, 72, 72, 74, 76, 78, 80, 81, 83, 85, 85, 87, 88]]] },
    IS: { id: 'IS', kind: 'Compliance Boundary', name: 'ISMS scope (ISO 27001)', owner: 'Anna Sjöberg', ownerTitle: 'Boundary Owner', leaders: ['Johan Berg', 'Sara Ek'],
      fw: [['ISO/IEC 27001', 93, [55, 58, 60, 63, 65, 68, 70, 72, 75, 77, 79, 81, 83]]] },
    FC: { id: 'FC', kind: 'Compliance Boundary', name: 'FCI boundary (CMMC Level 1)', owner: 'Marcus Lindqvist', ownerTitle: 'Boundary Owner', leaders: ['Lena Holm'],
      fw: [['CMMC Level 1', 17, [59, 65, 65, 71, 76, 76, 82, 82, 88, 88, 94, 94, 94]]] },
  };
  // ro/rn = overdue / open Risks; ao/ad/at = open / overdue-of-those / all Corrective Actions; wc/we = current / expired Waiver Approvals.
  const FIG = {
    CO: { '2026-10': { ro: 8, rn: 41, ao: 15, ad: 4, at: 52, wc: 4, we: 1 }, '2026-11': { ro: 6, rn: 40, ao: 13, ad: 3, at: 55, wc: 5, we: 1 } },
    FP: { '2026-10': { ro: 3, rn: 22, ao: 7, ad: 1, at: 31, wc: 2, we: 0 }, '2026-11': { ro: 2, rn: 21, ao: 6, ad: 1, at: 33, wc: 2, we: 1 } },
    IS: { '2026-10': { ro: 5, rn: 36, ao: 11, ad: 2, at: 47, wc: 3, we: 2 }, '2026-11': { ro: 4, rn: 35, ao: 9, ad: 1, at: 49, wc: 4, we: 1 } },
    FC: { '2026-10': { ro: 1, rn: 9, ao: 3, ad: 0, at: 14, wc: 1, we: 0 }, '2026-11': { ro: 1, rn: 9, ao: 2, ad: 0, at: 15, wc: 1, we: 0 } },
  };
  const mkReport = (sid, ym, o) => ({
    id: sid + '-' + ym, sid, ym, date: lastDay(ym), st: 'draft', commentary: '', notes: {}, shared: false, approvedOn: '', approvedBy: '', labels: null, history: [], ...o, figs: FIG[sid][ym],
  });
  const APPROVE_OCT = { CO: ['2026-11-04', 'Customer Service'], FP: ['2026-11-05'], IS: ['2026-11-03'], FC: ['2026-11-03'] };
  const R = [];
  Object.values(SUBJECTS).forEach((s) => {
    const [on, oldName] = APPROVE_OCT[s.id];
    R.push(mkReport(s.id, '2026-10', {
      st: 'approved', approvedOn: on, approvedBy: s.owner, shared: true,
      // Labels freeze with the values: this report keeps the name the Business Unit had on the approval date.
      labels: { name: oldName || s.name, kind: s.kind, owner: s.owner, ownerTitle: s.ownerTitle },
      commentary: { CO: 'Two Risks closed after the Q3 supplier review, and the overdue count fell from 11 to 8. Corrective Actions from the August incident are the main open item; three are past their date and have a new owner.',
        FP: 'Steady month. The one Cyber Essentials gap left is the patch window on the invoice servers; the Corrective Action is planned for November.',
        IS: 'Highest score of the year after the access-review Controls were assessed. Two Waiver Approvals expired in October and are being renewed or closed.',
        FC: 'The boundary reached 94 percent. The remaining practice needs a physical-access log that Facilities will start in the new year.' }[s.id],
      notes: { comp: 'Gain comes from the access-review Controls.', risks: 'Down from last month after the supplier review.', ca: 'August incident actions are the main open item.', wv: 'Expired waivers are being renewed or closed.' },
      history: [{ who: s.owner, on, what: 'Approved and froze the report' }, { who: s.owner, on: on.slice(0, 8) + '02', what: 'Wrote the commentary' }, { who: 'System', on: '2026-10-31', what: 'Report created for the reporting date 31 Oct 2026' }],
    }));
  });
  R.push(mkReport('CO', '2026-11', { commentary: 'The overdue Risks fell again. ', history: [{ who: 'System', on: '2026-11-30', what: 'Report created for the reporting date 30 Nov 2026' }] }));
  R.push(mkReport('FP', '2026-11', { history: [{ who: 'System', on: '2026-11-30', what: 'Report created for the reporting date 30 Nov 2026' }] }));
  R.push(mkReport('IS', '2026-11', {
    st: 'approved', approvedOn: '2026-12-02', approvedBy: 'Anna Sjöberg', shared: false,
    labels: { name: SUBJECTS.IS.name, kind: SUBJECTS.IS.kind, owner: 'Anna Sjöberg', ownerTitle: 'Boundary Owner' },
    commentary: 'The boundary passed 80 percent for the first time. One Waiver Approval expired on 14 November and was not renewed: the Control is now assessed as Not Started again and its Corrective Action is open.',
    notes: { comp: 'Passed 80 percent.', risks: 'Four overdue, all with a new date.', ca: 'One overdue, owner changed.', wv: 'One expired and not renewed.' },
    history: [{ who: 'Anna Sjöberg', on: '2026-12-02', what: 'Approved and froze the report' }, { who: 'System', on: '2026-11-30', what: 'Report created for the reporting date 30 Nov 2026' }],
  }));
  R.push(mkReport('FC', '2026-11', { commentary: 'No change from October.', history: [{ who: 'System', on: '2026-11-30', what: 'Report created for the reporting date 30 Nov 2026' }] }));

  const ME = () => Appbar.role();
  const me = () => ME().person;
  const isStaff = () => STAFF.includes(ME().key);
  const subj = (r) => SUBJECTS[r.sid];
  const labelsOf = (r) => r.labels || { name: subj(r).name, kind: subj(r).kind, owner: subj(r).owner, ownerTitle: subj(r).ownerTitle };
  const byId = (id) => R.find((r) => r.id === id);
  const isOwner = (r) => labelsOf(r).owner === me() || subj(r).owner === me();
  const canApprove = (r) => r.st === 'draft' && subj(r).owner === me();
  const canShare = (r) => r.st === 'approved' && !r.shared && subj(r).owner === me();
  // Staff and the approver read every report of the scope. A leader reads only the approved reports shared with them; nobody else sees any.
  const canRead = (r) => isStaff() || subj(r).owner === me() || (r.st === 'approved' && r.shared && subj(r).leaders.includes(me()));
  const visible = () => R.filter(canRead).sort((a, b) => b.ym.localeCompare(a.ym) || subj(a).name.localeCompare(subj(b).name));
  const subjectsVisible = () => Object.values(SUBJECTS).filter((s) => R.some((r) => r.sid === s.id && canRead(r)));
  const sortSubjects = (a, b) => a.name.localeCompare(b.name);
  const roleOf = (r) => (isStaff() || subj(r).owner === me()) ? 'all' : 'some';
  const openable = (r, n) => roleOf(r) === 'all' ? n : Math.floor(n / 2);

  // Computed figures for one report
  const trend = (r) => {
    const off = monthIdx(r.ym) - monthIdx('2026-11'); // 0 for Nov, -1 for Oct
    return subj(r).fw.map(([fw, app, ser]) => {
      const pts = ser.slice(12 + off - 11, 12 + off + 1);
      const cur = pts[11];
      return { fw, app, pts, cur, met: Math.round(cur / 100 * app), prev: pts[10] };
    });
  };
  const months12 = (r) => { const a = []; for (let i = 11; i >= 0; i--) { const t = monthIdx(r.ym) - i; a.push(MON[t % 12] + ' ' + String(Math.floor(t / 12)).slice(2)); } return a; };
  const trendSvg = (pts, labels, w = 300, h = 96) => {
    const L = 26, T = 8, B = 16, pw = w - L - 6, ph = h - T - B, lo = Math.floor((Math.min(...pts) - 5) / 10) * 10, hi = Math.min(100, Math.ceil((Math.max(...pts) + 2) / 10) * 10);
    const x = (i) => L + pw * i / (pts.length - 1), y = (v) => T + ph * (1 - (v - lo) / (hi - lo));
    const grid = [lo, (lo + hi) / 2, hi].map((g) => `<line class="gl" x1="${L}" x2="${w - 6}" y1="${y(g)}" y2="${y(g)}"/><text x="${L - 4}" y="${y(g) + 3}" text-anchor="end">${g}</text>`).join('');
    return `<svg class="trend" viewBox="0 0 ${w} ${h}" role="img" aria-label="Compliance Percentage, ${esc(labels[0])} to ${esc(labels[11])}: ${pts.join(', ')}">${grid}
      <polyline class="ln" points="${pts.map((v, i) => x(i).toFixed(1) + ',' + y(v).toFixed(1)).join(' ')}"/>
      <circle class="dt" cx="${x(11).toFixed(1)}" cy="${y(pts[11]).toFixed(1)}" r="3.2"/>
      <text x="${L}" y="${h - 3}">${esc(labels[0])}</text><text x="${w - 6}" y="${h - 3}" text-anchor="end">${esc(labels[11])}</text></svg>`;
  };
  const deltaHtml = (d, unit, goodUp) => {
    if (d === 0) return '<span class="delta flat">no change since last month</span>';
    const good = (d > 0) === goodUp;
    return `<span class="delta ${good ? 'up' : 'down'}">${d > 0 ? '+' : '\u2212'}${Math.abs(d)}${unit} since last month</span>`;
  };
  const prevFigs = (r) => (FIG[r.sid][monthKey(r.ym, -1)] || null);
  function monthKey(ym, n) { const t = monthIdx(ym) + n; return Math.floor(t / 12) + '-' + String(t % 12 + 1).padStart(2, '0'); }

  const DEF = {
    comp: (s) => ['Compliance Percentage: the share of a Framework\u2019s applicable Requirements that are Met, for the Systems in this ' + s.kind + '. Applicable means every status except Not Applicable; Partially Met counts as not Met.', 'the applicable Requirements of each Framework (shown per Framework)'],
    risks: (s) => ['Risks in this ' + s.kind + ' that are not closed and whose review or treatment date is before the reporting date.', 'open Risks in this ' + s.kind],
    ca: (s) => ['Corrective Actions in this ' + s.kind + ' that were not Done on the reporting date. \u201COverdue\u201D means past their due date.', 'all Corrective Actions raised in this ' + s.kind + ', open and Done'],
    wv: (s) => ['Current: a Waiver Approval that was approved and inside its term on the reporting date. Expired: its term ended on or before the reporting date and it was not renewed.', 'Controls waived in this ' + s.kind + ' (current plus expired)'],
  };
  const TITLES = { comp: 'Compliance Percentage trend', risks: 'Overdue Risks', ca: 'Open Corrective Actions', wv: 'Waiver Approvals' };
  const KEYS = ['comp', 'risks', 'ca', 'wv'];
  const pct = (a, b) => b ? Math.round(a / b * 100) : 0;
  const drillOf = (r, key) => {
    const f = r.figs, t = trend(r);
    const n = { comp: t.reduce((a, x) => a + x.app - x.met, 0), risks: f.ro, ca: f.ao, wv: f.wc + f.we }[key];
    const where = { comp: 'the Requirements that are not Met', risks: 'the overdue Risks', ca: 'the open Corrective Actions', wv: 'the Waiver Approvals' }[key];
    const o = openable(r, n);
    if (!n) return '<p class="drill">Nothing to open.</p>';
    if (!o) return `<p class="drill">You can\u2019t open any of these records, so the figures are all this report shows you.</p>`;
    return `<p class="drill"><a class="lk" href="#" data-lr="drill" data-what="${esc(where)}" data-id="${r.id}">Open ${o === n ? 'all ' + n : 'the ' + o + ' you can access'}</a>${o < n ? ` (${n - o} you can\u2019t open are not shown)` : ''}</p>`;
  };
  // One measure card. opts.defs 'details' (default) puts the definition and denominator in a disclosure, 'open' shows them.
  function measure(r, key, opts = {}) {
    const f = r.figs, s = subj(r), p = prevFigs(r), [def, den] = DEF[key](s), t = trend(r);
    let body = '';
    if (key === 'comp') {
      body = t.map((x) => `<div class="fwrow"><div><div class="nm">${esc(x.fw)}</div><div class="muted-s">${x.met} of ${x.app} applicable Requirements Met</div></div>
        <div style="text-align:right"><span class="big ${x.cur >= 80 ? 'ok' : x.cur >= 60 ? 'warn' : 'bad'}">${x.cur}%</span><br>${deltaHtml(x.cur - x.prev, ' pt', true)}</div>
        <div style="grid-column:1/-1">${trendSvg(x.pts, months12(r), 300, opts.compact ? 70 : 96)}</div></div>`).join('');
    } else if (key === 'risks') {
      body = `<div><span class="big ${f.ro > 5 ? 'bad' : 'warn'}">${f.ro}<small>overdue of ${f.rn} open Risks (${pct(f.ro, f.rn)}%)</small></span></div>${p ? deltaHtml(f.ro - p.ro, '', false) : ''}`;
    } else if (key === 'ca') {
      body = `<div><span class="big">${f.ao}<small>open of ${f.at} Corrective Actions</small></span></div><div class="sub">${f.ad} of the open ones are overdue.</div>${p ? deltaHtml(f.ao - p.ao, '', false) : ''}`;
    } else {
      body = `<div><span class="big">${f.wc}<small>current</small> <span class="big ${f.we ? 'bad' : ''}" style="margin-left:8px">${f.we}<small>expired</small></span></span></div><div class="sub">Of ${f.wc + f.we} waived Controls.</div>`;
    }
    const defBlock = `<p><b>Definition.</b> ${esc(def)}</p><p><b>Denominator.</b> ${esc(den)}.</p><p><b>Reporting date.</b> ${fmt(r.date)}${r.st === 'approved' ? ', frozen at approval' : ', figures can still change until approval'}.</p>`;
    const note = opts.notes && r.notes[key] ? `<div class="note-m">${esc(r.notes[key])}</div>` : '';
    return `<article class="ms" data-m="${key}"><header><h3>${TITLES[key]}</h3>${r.st === 'approved' ? '<span class="chip frozen">Frozen</span>' : ''}</header>${body}${note}
      ${opts.defs === 'open' ? `<div class="sub">${defBlock}</div>` : `<details class="def"><summary>Definition, denominator and reporting date</summary>${defBlock}</details>`}${opts.noDrill ? '' : drillOf(r, key)}</article>`;
  }
  const measuresHtml = (r, opts) => `<div class="mgrid">${KEYS.map((k) => measure(r, k, opts)).join('')}</div>`;
  const statusChip = (r) => r.st === 'approved' ? `<span class="chip frozen">Frozen \u00b7 approved ${fmt(r.approvedOn)}</span>` : '<span class="chip draft">Draft</span>';
  const sharedChip = (r) => r.st !== 'approved' ? '' : r.shared ? '<span class="chip plain">Shared with leaders</span>' : '<span class="chip warn">Not shared yet</span>';
  const title = (r) => 'Leadership report: ' + labelsOf(r).name + ', ' + monthLabel(r.ym);
  const fileName = (r) => 'leadership-report-' + labelsOf(r).name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') + '-' + r.ym + '.pdf';

  function metaHtml(r) {
    const l = labelsOf(r);
    return `<div class="meta"><span>${esc(l.kind)}</span><span>Reporting date <b>${fmt(r.date)}</b></span><span>${esc(l.ownerTitle)} <b>${esc(l.owner)}</b></span>${r.st === 'approved' ? `<span>Approved <b>${fmt(r.approvedOn)}</b></span>` : ''}</div>`;
  }
  const frozenNote = (r) => r.st === 'approved'
    ? `<div class="note ok"><b>Frozen.</b> ${esc(r.approvedBy)} approved this report on ${fmt(r.approvedOn)}. Its values, labels and commentary don\u2019t change after that, even when the records behind them do${r.labels && r.labels.name !== subj(r).name ? `. It keeps the name \u201C${esc(r.labels.name)}\u201D the ${esc(subj(r).kind)} had then; it is now called \u201C${esc(subj(r).name)}\u201D` : ''}.</div>`
    : `<div class="note warn"><b>Draft.</b> The figures are those for the reporting date ${fmt(r.date)} and can still be recomputed. At approval the values, labels and commentary freeze.</div>`;
  const commentaryHtml = (r, editable) => editable
    ? `<textarea class="cm" data-lr-comment="${r.id}" aria-label="Commentary" placeholder="What should the leaders take from this month?">${esc(r.commentary)}</textarea><div class="row"><button class="btn" type="button" data-lr="save" data-id="${r.id}">Save draft</button><span class="muted-s">Only you can edit this, and only until you approve.</span></div>`
    : r.commentary ? `<div class="quote">${esc(r.commentary)}</div>` : '<p class="muted-s">No commentary was written.</p>';

  function approveBox(r) {
    const s = subj(r);
    if (r.st === 'approved') return `<div class="apv"><h3>Approved and frozen</h3><dl class="kv"><dt>Approved by</dt><dd>${esc(r.approvedBy)}, ${esc(s.ownerTitle)}</dd><dt>Approved on</dt><dd>${fmt(r.approvedOn)}</dd><dt>Reporting date</dt><dd>${fmt(r.date)}</dd></dl></div>`;
    if (!canApprove(r)) return `<div class="apv"><h3>Waiting for approval</h3><p class="muted-s" style="margin:0">Only the ${esc(s.ownerTitle)} of this ${esc(s.kind)}, ${esc(s.owner)}, approves it. You can read the draft${isStaff() ? ', but approving is not part of your role' : ''}.</p></div>`;
    return `<div class="apv" data-apv="${r.id}"><h3>Approve and freeze</h3>
      <ul class="lst"><li>The ${KEYS.length} measures, with their values and denominators, as of ${fmt(r.date)}</li><li>The labels: \u201C${esc(s.name)}\u201D, ${esc(s.owner)}, the Framework names</li><li>Your commentary${r.commentary.trim() ? '' : ' (empty now)'}</li></ul>
      <label class="ck"><input type="checkbox" data-lr="ck"> <span>I am the ${esc(s.ownerTitle)} and I approve this report. I understand it can\u2019t be edited afterwards.</span></label>
      <div class="row"><button class="btn primary" type="button" data-lr="approve" data-id="${r.id}" disabled>Approve and freeze</button></div></div>`;
  }
  function shareBox(r) {
    const s = subj(r);
    if (r.st !== 'approved') return `<div class="apv"><h3>Sharing</h3><p class="muted-s" style="margin:0">A report can be shared once it is approved and frozen.</p></div>`;
    return `<div class="apv"><h3>Sharing</h3><div class="pills">${s.leaders.map((n) => `<span class="chip plain">${esc(n)}</span>`).join('')}</div>
      <p class="muted-s" style="margin:0">${r.shared ? 'These leaders read the frozen report: aggregates and commentary only.' : 'These are the leaders of the ' + esc(s.kind) + '. They see nothing until it is shared.'}</p>
      ${canShare(r) ? `<div class="row"><button class="btn primary" type="button" data-lr="share" data-id="${r.id}">Share with leaders</button></div>` : ''}</div>`;
  }
  const exportBtn = (r, cls = 'btn') => r.st === 'approved'
    ? `<button class="${cls}" type="button" data-lr="pdf" data-id="${r.id}">Export PDF</button>`
    : `<button class="${cls}" type="button" disabled title="Only the frozen report can be exported">Export PDF</button><span class="muted-s">Available after approval</span>`;
  const historyHtml = (r) => `<ol class="tl">${r.history.map((h) => `<li><b>${esc(h.what)}</b><div class="when">${esc(h.who)} \u00b7 ${fmt(h.on)}</div></li>`).join('')}</ol>`;

  // PDF preview: the paper is the frozen report, so it carries no controls and no drill-down.
  function pdfPaper(r) {
    const l = labelsOf(r), t = trend(r), f = r.figs;
    return `<div class="paper"><div><div style="font-size:.72rem;text-transform:uppercase;letter-spacing:.06em;color:#566">Leadership report \u00b7 ${esc(l.kind)}</div><h2>${esc(l.name)}, ${monthLabel(r.ym)}</h2>
      <div style="color:#566">Reporting date ${fmt(r.date)} \u00b7 ${esc(l.ownerTitle)} ${esc(l.owner)} \u00b7 Approved ${fmt(r.approvedOn)}</div></div>
      <h3>Compliance Percentage trend</h3>${t.map((x) => `<div><b>${esc(x.fw)}: ${x.cur}%</b> (${x.met} of ${x.app} applicable Requirements Met; ${x.cur - x.prev >= 0 ? '+' : '\u2212'}${Math.abs(x.cur - x.prev)} pt since last month)${trendSvg(x.pts, months12(r), 600, 80)}</div>`).join('')}
      <h3>Measures</h3><table><thead><tr><th>Measure</th><th>Value</th><th>Denominator</th></tr></thead><tbody>
        <tr><td>Overdue Risks</td><td>${f.ro}</td><td>${f.rn} open Risks</td></tr>
        <tr><td>Open Corrective Actions</td><td>${f.ao} (${f.ad} overdue)</td><td>${f.at} Corrective Actions</td></tr>
        <tr><td>Waiver Approvals</td><td>${f.wc} current, ${f.we} expired</td><td>${f.wc + f.we} waived Controls</td></tr></tbody></table>
      <h3>Commentary</h3><div style="white-space:pre-wrap">${esc(r.commentary) || 'No commentary.'}</div>
      <div class="foot"><span>Frozen at approval by ${esc(r.approvedBy)} on ${fmt(r.approvedOn)}. Aggregates only; no individual records.</span><span>${esc(fileName(r))}</span></div></div>`;
  }
  function openPdf(r) {
    let d = document.getElementById('lrPdf');
    if (!d) { d = document.createElement('dialog'); d.id = 'lrPdf'; d.className = 'pdf'; d.setAttribute('aria-label', 'PDF preview'); document.body.appendChild(d); }
    d.innerHTML = `<div class="bar"><div><b>PDF preview</b><div class="muted-s">${esc(fileName(r))}</div></div><div class="row"><button class="btn primary" type="button" data-lr="download" data-id="${r.id}">Download PDF</button><button class="btn" type="button" data-lr="close">Close</button></div></div><div class="scroll">${pdfPaper(r)}</div>`;
    d.showModal();
  }

  const listeners = [];
  const changed = () => listeners.forEach((f) => f());
  const log = (r, what) => r.history.unshift({ who: me(), on: TODAY, what });
  function bind(root) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-lr]'); if (!b) return;
      const act = b.dataset.lr, r = byId(b.dataset.id);
      if (act === 'drill') { e.preventDefault(); Kit.toast('Opens ' + b.dataset.what + ' in the app, listing only records you can already open. They show today\u2019s state, not the frozen one.'); return; }
      if (act === 'close') { document.getElementById('lrPdf').close(); return; }
      if (act === 'download') { Kit.toast('Downloads ' + fileName(r) + ' (prototype)'); return; }
      if (!r) return;
      if (act === 'pdf' && r.st === 'approved') openPdf(r);
      if (act === 'save' && canApprove(r)) { const t = root.querySelector(`[data-lr-comment="${r.id}"]`); if (t) { r.commentary = t.value; log(r, 'Saved the commentary draft'); Kit.toast('Draft saved'); changed(); } }
      if (act === 'approve' && canApprove(r)) {
        const t = root.querySelector(`[data-lr-comment="${r.id}"]`); if (t) r.commentary = t.value;
        const s = subj(r);
        r.st = 'approved'; r.approvedOn = TODAY; r.approvedBy = me(); r.labels = { name: s.name, kind: s.kind, owner: s.owner, ownerTitle: s.ownerTitle };
        log(r, 'Approved and froze the report'); Kit.toast('Approved. The report is frozen.'); changed();
      }
      if (act === 'share' && canShare(r)) { r.shared = true; log(r, 'Shared with ' + subj(r).leaders.join(', ')); Kit.toast('Shared with the leaders'); changed(); }
    });
    root.addEventListener('change', (e) => {
      if (e.target.dataset.lr === 'ck') { const box = e.target.closest('.apv'); box.querySelector('[data-lr="approve"]').disabled = !e.target.checked; }
    });
  }

  window.LR = { esc, TODAY, fmt, monthLabel, SUBJECTS, R, KEYS, TITLES, STAFF, me, isStaff, subj, labelsOf, byId, canApprove, canShare, canRead, visible, subjectsVisible, sortSubjects, trend, trendSvg, months12, measure, measuresHtml,
    statusChip, sharedChip, title, fileName, metaHtml, frozenNote, commentaryHtml, approveBox, shareBox, exportBtn, historyHtml, openPdf, bind, onChange: (f) => listeners.push(f), changed, DEF, pct, drillOf, openable };
})();
