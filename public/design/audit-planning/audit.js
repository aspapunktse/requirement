// Fixtures and shared rendering for the Audit planning proposals (#637, part of #555). Static: nothing is saved, state lives in
// this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES, plus a
// second Internal Auditor (Jonas Alm) who has no entry in the header, so sign-off by "someone other than the preparer" can be shown.
// "Audit Plan" and "Workpaper" are working names; the terms are settled on #555's slice 1.
// Rules shown here (product owner, #555):
//  - the plan ranks Systems, Compliance Boundaries and Organization Controls by a transparent score: criticality, open
//    Nonconformities and months since the last Internal Audit; an Internal Auditor can override an entry's rank with a recorded reason;
//  - an Admin approves the annual plan (or sends it back with a reason); an approved plan is frozen; entries link to the existing
//    Internal Audit workflow;
//  - a Workpaper is private to Internal Auditors, carries sample rationale and evidence references, and a second Internal Auditor,
//    not the preparer, signs it off;
//  - external auditors get no workspace: an Internal Auditor exports a plan and workpaper pack.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const monthsSince = (iso, asOf) => Math.max(0, Math.floor((Date.parse(asOf) - Date.parse(iso)) / 864e5 / 30.4375));
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');

  // The score. Fixed weights, shown on every page, so nobody has to guess why an area ranks where it does.
  const W = { crit: 8, nc: 6, ncCap: 5, months: 1.25, monthsCap: 24 };
  const parts = (e, asOf) => {
    const m = e.last ? Math.min(monthsSince(e.last, asOf), W.monthsCap) : W.monthsCap;
    return { crit: e.crit * W.crit, nc: Math.min(e.nc, W.ncCap) * W.nc, months: Math.round(m * W.months * 10) / 10, m, never: !e.last };
  };
  const total = (e, asOf) => { const p = parts(e, asOf); return Math.round(p.crit + p.nc + p.months); };

  const AUDITORS = ['Eva Nyström', 'Jonas Alm'];
  const ADMIN = 'Default Admin';
  const QEND = { Q1: '03-31', Q2: '06-30', Q3: '09-30', Q4: '12-31' };

  const E = (id, kind, name, crit, nc, last, q, extra) => ({ id, kind, name, crit, nc, last, q, ovr: null, audit: null, wp: null, ...extra });
  const AU = (ref, title, state, due, done, tot, closedOn) => ({ ref, title, state, due, done, total: tot, closedOn: closedOn || '' });
  const WP = (ref, preparer, status, o) => ({ ref, preparer, status, preparedOn: '', scope: '', pop: '', n: '', rat: '', concl: '', refs: [], signedBy: '', signedOn: '', returns: [], ...o });
  const R = (title, url, note) => ({ title, url, note: note || '' });

  const PLANS = [
    {
      year: 2027, status: 'draft', capacity: 8, asOf: null, submittedBy: '', submittedOn: '', approvedBy: '', approvedOn: '', returned: null,
      history: [
        { on: '2026-12-08', by: 'Eva Nyström', text: 'Created the 2027 plan from the scores of 8 Dec.', k: 'evt' },
        { on: '2026-12-10', by: 'Eva Nyström', text: 'Overrode Municipal partners boundary to rank 6. Reason recorded.', k: 'evt' },
      ],
      entries: [
        E('p27-case', 'System', 'Case management', 4, 3, '2024-11-05', 'Q1'),
        E('p27-supp', 'Organization Control', 'A.5.19 Information security in supplier relationships', 4, 2, null, 'Q1'),
        E('p27-pay', 'System', 'Payroll', 5, 2, '2026-05-20', 'Q2'),
        E('p27-bak', 'Organization Control', 'A.8.13 Information backup', 4, 0, '2025-04-22', 'Q2'),
        E('p27-portal', 'System', 'Customer portal', 5, 1, '2026-03-27', 'Q3'),
        E('p27-core', 'Compliance Boundary', 'Core services boundary', 5, 2, '2026-10-12', 'Q3'),
        E('p27-dw', 'System', 'Data warehouse', 3, 0, null, 'Q4'),
        E('p27-muni', 'Compliance Boundary', 'Municipal partners boundary', 3, 0, '2024-05-30', 'Q2', { ovr: { rank: 6, reason: 'The partner agreement is renewed in Q2 and the council asked for assurance before it is signed.', by: 'Eva Nyström', on: '2026-12-10' } }),
        E('p27-proc', 'System', 'Procurement system', 3, 1, '2025-06-20', 'Q4'),
        E('p27-remote', 'Organization Control', 'A.6.7 Remote working', 2, 0, '2024-09-18', 'Q4'),
        E('p27-ac', 'Organization Control', 'A.5.15 Access control', 4, 1, '2026-12-03', 'Q4'),
        E('p27-intra', 'System', 'Intranet', 2, 0, '2025-09-01', 'Q4'),
      ],
    },
    {
      year: 2026, status: 'approved', capacity: 8, asOf: '2025-12-17', submittedBy: 'Eva Nyström', submittedOn: '2025-12-15', approvedBy: ADMIN, approvedOn: '2025-12-17', returned: null,
      history: [
        { on: '2025-12-02', by: 'Eva Nyström', text: 'Created the 2026 plan.', k: 'evt' },
        { on: '2025-12-10', by: 'Eva Nyström', text: 'Sent the plan for approval.', k: 'wait' },
        { on: '2025-12-12', by: ADMIN, text: 'Sent the plan back: "Cap the plan at eight audits; the Q4 load was too heavy."', k: 'bad' },
        { on: '2025-12-15', by: 'Eva Nyström', text: 'Sent the plan for approval again, with eight audits.', k: 'wait' },
        { on: '2025-12-17', by: ADMIN, text: 'Approved the plan. Scores and ranks are frozen as at 17 Dec 2025.', k: 'ok' },
      ],
      entries: [
        E('p26-supp', 'Organization Control', 'A.5.19 Information security in supplier relationships', 4, 2, null, 'Q4', { audit: AU('IA-2026-12', 'Supplier relationships (Organization Control)', 'Draft', '2027-02-26', 0, 0) }),
        E('p26-portal', 'System', 'Customer portal', 5, 2, '2024-12-02', 'Q1', {
          audit: AU('IA-2026-02', 'Customer portal: access and change', 'Closed', '2026-03-31', 6, 6, '2026-03-27'),
          wp: WP('WP-2026-02', 'Eva Nyström', 'signed', { preparedOn: '2026-03-20', signedBy: 'Jonas Alm', signedOn: '2026-04-02', scope: 'Access control and change management for the Customer portal, January to March 2026.', pop: '214 changes', n: '25', rat: 'Risk-based sample: all 6 emergency changes plus 19 of 208 standard changes picked at random (seed 4411). Emergency changes bypassed review in the last audit, so every one is read.', concl: 'Two Observations, no Nonconformity.', refs: [R('Change log export, Jan to Mar 2026', 'https://evidence.example.org/portal/change-log-q1', 'v3, exported 12 Mar'), R('Access review sign-off', 'https://evidence.example.org/portal/access-review', '')] }),
        }),
        E('p26-case', 'System', 'Case management', 4, 3, '2024-11-05', 'Q2', {
          audit: AU('IA-2026-05', 'Case management: access and logging', 'Launched', '2027-01-29', 5, 8),
          wp: WP('WP-2026-05', 'Jonas Alm', 'draft', { preparedOn: '2026-11-24', scope: 'Logging and access review for Case management.', pop: '1,140 accounts', n: '40', rat: 'Sample of 40 accounts, weighted to administrators and accounts unused for 90 days.', refs: [R('Account list, 24 Nov', 'https://evidence.example.org/case/accounts', '')] }),
        }),
        E('p26-pay', 'System', 'Payroll', 5, 1, '2025-03-14', 'Q2', {
          audit: AU('IA-2026-04', 'Payroll: segregation of duties', 'Closed', '2026-05-29', 8, 8, '2026-05-20'),
          wp: WP('WP-2026-04', 'Jonas Alm', 'signed', { preparedOn: '2026-05-12', signedBy: 'Eva Nyström', signedOn: '2026-05-22', scope: 'Who can change a salary and who can approve the run.', pop: '31 payroll runs', n: '6', rat: 'Six runs, one per two months, because the roles change rarely and the control is the same each run.', concl: 'Conforming.', refs: [R('Payroll role matrix', 'https://evidence.example.org/payroll/roles', 'May 2026')] }),
        }),
        E('p26-core', 'Compliance Boundary', 'Core services boundary', 5, 2, '2025-10-12', 'Q3', {
          audit: AU('IA-2026-08', 'Core services boundary: Statement of Applicability', 'Closed', '2026-10-16', 12, 12, '2026-10-12'),
          wp: WP('WP-2026-08', 'Jonas Alm', 'review', { preparedOn: '2026-10-19', scope: 'Justifications in the Statement of Applicability for the boundary.', pop: '93 Controls', n: '18', rat: 'All 11 Controls marked not applicable, plus 7 of 82 applicable ones chosen where the status changed during the year.', concl: 'One Nonconformity opened (A.5.30).', refs: [R('Statement of Applicability export', 'https://evidence.example.org/core/soa', 'Oct 2026'), R('Approval record', 'https://evidence.example.org/core/approval', '')] }),
        }),
        E('p26-ac', 'Organization Control', 'A.5.15 Access control', 5, 1, '2025-06-03', 'Q3', {
          audit: AU('IA-2026-09', 'Access control (Organization Control)', 'Closed', '2026-12-04', 9, 9, '2026-12-03'),
          wp: WP('WP-2026-09', 'Eva Nyström', 'review', { preparedOn: '2026-12-07', scope: 'Quarterly access reviews for the Organization.', pop: '4 reviews, 38 Systems', n: '10', rat: 'The four quarterly reviews, and 10 Systems across them, picked from those with the most privileged accounts.', concl: 'Conforming, one Observation.', refs: [R('Access review minutes, Q1 to Q4', 'https://evidence.example.org/ac/minutes', '')] }),
        }),
        E('p26-dw', 'System', 'Data warehouse', 3, 0, null, 'Q4'),
        E('p26-proc', 'System', 'Procurement system', 3, 1, '2025-06-20', 'Q4', {
          audit: AU('IA-2026-11', 'Procurement system: supplier data', 'Launched', '2027-01-15', 3, 7),
          wp: WP('WP-2026-11', 'Eva Nyström', 'returned', { preparedOn: '2026-12-01', scope: 'Supplier master data and who may change bank details.', pop: '412 suppliers', n: '15', rat: 'Fifteen suppliers.', refs: [R('Supplier list', 'https://evidence.example.org/proc/suppliers', '')], returns: [{ by: 'Jonas Alm', on: '2026-12-10', reason: 'Say why fifteen: how were they picked, and why not the ones with changed bank details?' }] }),
        }),
        E('p26-muni', 'Compliance Boundary', 'Municipal partners boundary', 3, 0, '2024-05-30', '', {}),
        E('p26-bak', 'Organization Control', 'A.8.13 Information backup', 4, 0, '2025-04-22', '', {}),
        E('p26-remote', 'Organization Control', 'A.6.7 Remote working', 2, 0, '2024-09-18', '', {}),
        E('p26-intra', 'System', 'Intranet', 2, 0, '2025-09-01', '', {}),
      ],
    },
  ];
  const FREE_AUDITS = [
    { ref: 'IA-2026-14', title: 'Backup restore test (ad hoc)', state: 'Draft', due: '2027-02-26', done: 0, total: 0, closedOn: '' },
    { ref: 'IA-2026-15', title: 'Remote working spot check (ad hoc)', state: 'Draft', due: '2027-03-31', done: 0, total: 0, closedOn: '' },
  ];
  const PACKS = [{ id: 'PK-2026-1', year: 2026, on: '2026-06-04', by: 'Eva Nyström', to: 'Nordrevision AB (external auditor)', purpose: 'Surveillance audit', wps: 2, refs: 3 }];

  const S = { year: 2027, nAudit: 0, nPack: 0, rerender: () => {}, go: () => {} };
  const me = () => Appbar.role().person;
  const rk = () => Appbar.role().key;
  const isAud = () => rk() === 'INTERNAL_AUDITOR';
  const isAdm = () => rk() === 'ADMIN';
  const canSee = () => isAud() || isAdm();
  const plan = (y) => PLANS.find((p) => p.year === (y || S.year));
  const editable = (p) => isAud() && (p.status === 'draft' || p.status === 'returned');
  const allEntries = () => PLANS.flatMap((p) => p.entries.map((e) => [p, e]));
  const entry = (id) => (allEntries().find(([, e]) => e.id === id) || [])[1];
  const planOf = (id) => (allEntries().find(([, e]) => e.id === id) || [])[0];
  const asOf = (p) => p.asOf || TODAY;
  const score = (e, p) => total(e, asOf(p));

  // Rank: by score (ties by name), then each override moves its entry to the rank asked for, lowest rank first.
  function ranked(p) {
    const base = p.entries.slice().sort((a, b) => score(b, p) - score(a, p) || a.name.localeCompare(b.name));
    base.forEach((e, i) => { e.scoreRank = i + 1; });
    const order = base.filter((e) => !e.ovr);
    base.filter((e) => e.ovr).sort((a, b) => a.ovr.rank - b.ovr.rank).forEach((e) => order.splice(Math.min(e.ovr.rank - 1, order.length), 0, e));
    order.forEach((e, i) => { e.rank = i + 1; e.inPlan = e.rank <= p.capacity; });
    return order;
  }
  const inPlan = (p) => ranked(p).filter((e) => e.inPlan);
  const qOf = (p, e) => e.q || 'Q4';
  const behind = (p, e) => p.status === 'approved' && e.inPlan && (!e.audit || e.audit.state !== 'Closed') && (p.year + '-' + QEND[qOf(p, e)]) < TODAY;
  const stats = (p) => {
    const L = inPlan(p), c = (f) => L.filter(f).length;
    const wps = L.filter((e) => e.wp);
    return { n: L.length, none: c((e) => !e.audit), draft: c((e) => e.audit && e.audit.state === 'Draft'), launched: c((e) => e.audit && e.audit.state === 'Launched'), closed: c((e) => e.audit && e.audit.state === 'Closed'),
      behind: c((e) => behind(p, e)), ovr: p.entries.filter((e) => e.ovr).length, wpReview: wps.filter((e) => e.wp.status === 'review').length, wpSigned: wps.filter((e) => e.wp.status === 'signed').length, wpAll: wps.length };
  };
  const log = (p, text, k) => p.history.push({ on: TODAY, by: me(), text, k: k || 'evt' });

  const PCHIP = { draft: ['draft', 'Draft'], submitted: ['wait', 'Waiting for Admin approval'], returned: ['ret', 'Sent back'], approved: ['frozen', 'Approved and frozen'] };
  const planChip = (p) => `<span class="chip ${PCHIP[p.status][0]}">${PCHIP[p.status][1]}</span>`;
  const AUCHIP = { none: ['cut', 'No audit yet'], Draft: ['draft', 'Audit in draft'], Launched: ['rev', 'Audit launched'], Closed: ['sign', 'Audit closed'] };
  const auChip = (e) => { const c = AUCHIP[e.audit ? e.audit.state : 'none']; return `<span class="chip ${c[0]}">${c[1]}</span>`; };
  const WCHIP = { draft: ['draft', 'Draft'], review: ['rev', 'Waiting for a second Internal Auditor'], signed: ['sign', 'Signed off'], returned: ['ret', 'Returned'] };
  const wpChip = (w) => `<span class="chip ${WCHIP[w.status][0]}">${WCHIP[w.status][1]}</span>`;
  const kindTag = (e) => `<span class="kind">${esc(e.kind)}</span>`;
  const sbar = (e, p) => { const x = parts(e, asOf(p)); return `<span class="sbar" title="Criticality ${x.crit}, Nonconformities ${x.nc}, months ${x.months}"><i class="c1" style="width:${x.crit}%"></i><i class="c2" style="width:${x.nc}%"></i><i class="c3" style="width:${x.months}%"></i></span>`; };
  const ovrTag = (e) => e.ovr ? `<span class="ovr" title="Override: ${esc(e.ovr.reason)}">&#9998; overridden from ${e.scoreRank}</span>` : '';

  const explain = () => `<div class="note"><b>Score, 0 to 100.</b> Criticality (1 to 5) &times; ${W.crit}, plus open Nonconformities &times; ${W.nc} (counted up to ${W.ncCap}), plus months since the last Internal Audit closed &times; ${W.months} (counted up to ${W.monthsCap}; never audited counts as ${W.monthsCap}). The same three facts and the same weights for every Control, System and Compliance Boundary. An override is the only way to change a rank, and it needs a reason.</div>`;

  function scoreBreak(e, p) {
    const x = parts(e, asOf(p));
    const row = (c, l, v, d) => `<div class="fac"><i style="background:${c}"></i><span>${l}</span><b>${v}</b><small>${d}</small></div>`;
    return `<div class="stack" style="gap:8px">
      ${row('var(--accent)', 'Criticality ' + e.crit + ' of 5', x.crit, e.crit + ' &times; ' + W.crit + ', from the ' + (e.kind === 'System' ? 'System\u2019s criticality' : e.kind === 'Compliance Boundary' ? 'highest criticality inside the boundary' : 'Control\u2019s criticality'))}
      ${row('var(--bad)', plural(e.nc, 'open Nonconformity', 'open Nonconformities'), x.nc, Math.min(e.nc, W.ncCap) + ' &times; ' + W.nc + (e.nc > W.ncCap ? ' (capped at ' + W.ncCap + ')' : ''))}
      ${row('var(--gold)', x.never ? 'Never audited' : plural(x.m, 'month') + ' since the last audit', x.months, x.never ? 'counted as ' + W.monthsCap + ' &times; ' + W.months : 'closed ' + fmt(e.last) + ', ' + x.m + ' &times; ' + W.months + (monthsSince(e.last, asOf(p)) > W.monthsCap ? ' (capped at ' + W.monthsCap + ')' : ''))}
      <div class="fac" style="border-top:1px solid var(--line-soft);padding-top:6px"><i style="background:transparent"></i><b>Score${p.asOf ? ' as at ' + fmt(p.asOf) : ''}</b><b class="score" style="font-size:1.05rem">${score(e, p)}</b></div></div>`;
  }

  function overrideHtml(e, p) {
    const ed = editable(p);
    const cur = e.ovr ? `<div class="dec bad" style="background:var(--raised);color:var(--ink)"><b>Overridden: score rank ${e.scoreRank} &rarr; rank ${e.ovr.rank}</b> by ${esc(e.ovr.by)}, ${fmt(e.ovr.on)}<div class="q">${esc(e.ovr.reason)}</div></div>` : `<p class="muted-s" style="margin:0">Ranked by score alone: rank ${e.rank}.</p>`;
    if (!ed) return `<div class="stack" style="gap:8px">${cur}${p.status === 'approved' || p.status === 'submitted' ? '<p class="muted-s" style="margin:0">The ranking is frozen with the plan.</p>' : '<p class="muted-s" style="margin:0">Only an Internal Auditor overrides a rank, while the plan is a draft or sent back.</p>'}</div>`;
    return `<div class="stack" style="gap:8px">${cur}<div class="fm" data-form="ovr-${e.id}">
      <div class="two"><label class="f">Move to rank<select data-f="rank">${ranked(p).map((x, i) => `<option value="${i + 1}" ${(e.ovr ? e.ovr.rank : e.rank) === i + 1 ? 'selected' : ''}>${i + 1}${i + 1 === p.capacity ? ' (last in the plan)' : ''}</option>`).join('')}</select></label></div>
      <label class="f">Reason <span class="hint">required, kept with the plan and shown to the approver</span><textarea data-f="reason" placeholder="Why should this rank differ from the score?">${esc(e.ovr ? e.ovr.reason : '')}</textarea></label>
      <div class="err" data-err></div>
      <div class="actions"><button type="button" class="btn" data-act="override" data-e="${e.id}">${e.ovr ? 'Change the override' : 'Override the rank'}</button>${e.ovr ? `<button type="button" class="btn ghost" data-act="clearovr" data-e="${e.id}">Remove it</button>` : ''}</div></div></div>`;
  }

  function auditHtml(e, p) {
    if (!e.inPlan) return '<p class="muted-s" style="margin:0">Below the line: not in this year\u2019s plan, so no audit is started from it.</p>';
    if (e.audit) {
      const a = e.audit;
      return `<div class="stack" style="gap:8px"><div class="row"><b>${esc(a.ref)}</b>${auChip(e)}${behind(p, e) ? '<span class="chip over">Behind plan</span>' : ''}</div><div>${esc(a.title)}</div>
        <dl class="kv"><dt>Planned</dt><dd>${esc(qOf(p, e))} ${p.year}</dd><dt>Due</dt><dd>${fmt(a.due) || 'not set'}</dd>${a.closedOn ? `<dt>Closed</dt><dd>${fmt(a.closedOn)}</dd>` : ''}${a.total ? `<dt>Check-ups</dt><dd>${a.done} of ${a.total} evaluated</dd>` : ''}</dl>
        ${a.total ? `<div class="bar"><i style="width:${Math.round(a.done / a.total * 100)}%"></i></div>` : ''}
        <a class="lk" href="/design/audit/list-a.html">Open the Internal Audit &rarr;</a></div>`;
    }
    if (p.status !== 'approved') return `<div class="note">An audit starts from an approved plan. ${p.status === 'submitted' ? 'This one is waiting for an Admin.' : 'This plan is still ' + (p.status === 'returned' ? 'sent back' : 'a draft') + '.'}</div>`;
    if (!isAud()) return '<p class="muted-s" style="margin:0">No Internal Audit yet. An Internal Auditor starts or links one.</p>';
    return `<div class="stack" style="gap:10px"><div class="fm" data-form="st-${e.id}"><label class="f">Due date<input type="date" data-f="due" value="${p.year + 1}-01-29"></label><div class="err" data-err></div><div class="actions"><button type="button" class="btn primary" data-act="startaudit" data-e="${e.id}">Start an Internal Audit</button></div></div>
      ${FREE_AUDITS.length ? `<div class="fm" data-form="ln-${e.id}"><label class="f">Or link an existing draft<select data-f="ref">${FREE_AUDITS.map((a) => `<option value="${a.ref}">${esc(a.ref)} ${esc(a.title)}</option>`).join('')}</select></label><div class="actions"><button type="button" class="btn" data-act="linkaudit" data-e="${e.id}">Link it</button></div></div>` : ''}</div>`;
  }

  // The workpaper is private to Internal Auditors: every other role sees only that it is private.
  function workpaperHtml(e, p) {
    if (!isAud()) return `<div class="lockbox"><b>Workpapers are private to Internal Auditors.</b>Sample rationale, evidence references and sign-offs are not shown to Admins, Compliance Managers or anyone else. A signed-off Workpaper can leave only in an export pack.</div>`;
    const w = e.wp;
    if (!e.audit) return '<p class="muted-s" style="margin:0">A Workpaper belongs to an Internal Audit. Start or link one first.</p>';
    if (!w) return `<div class="stack" style="gap:8px"><p class="muted-s" style="margin:0">No Workpaper for ${esc(e.audit.ref)} yet.</p><div class="actions"><button type="button" class="btn primary" data-act="prepwp" data-e="${e.id}">Prepare the Workpaper</button></div></div>`;
    const mine = w.preparer === me(), edit = mine && (w.status === 'draft' || w.status === 'returned');
    const field = (l, n, v, ta, hint) => edit ? `<label class="f">${l}${hint ? ` <span class="hint">${hint}</span>` : ''}${ta ? `<textarea data-f="${n}">${esc(v)}</textarea>` : `<input type="text" data-f="${n}" value="${esc(v)}">`}</label>` : `<div><div class="muted-s">${l}</div><div style="white-space:pre-wrap">${esc(v) || '<span class="nolink">none yet</span>'}</div></div>`;
    const refs = w.refs.length ? `<ul class="refs">${w.refs.map((r, i) => `<li><span class="u"><b>${esc(r.title)}</b> &middot; <a class="lk" href="${esc(r.url)}" target="_blank" rel="noopener">${esc(r.url)}</a>${edit ? ` <button type="button" class="btn ghost" data-act="rmref" data-e="${e.id}" data-i="${i}">Remove</button>` : ''}</span>${r.note ? `<small>${esc(r.note)}</small>` : ''}</li>`).join('')}</ul>` : '<p class="muted-s" style="margin:0">No evidence references yet.</p>';
    let sign = '';
    if (w.status === 'signed') sign = `<div class="dec ok"><b>Signed off by ${esc(w.signedBy)}</b> on ${fmt(w.signedOn)}. Prepared by ${esc(w.preparer)}. Read-only from here.</div>`;
    else if (w.status === 'review' && !mine) sign = `<div class="fm" data-form="so-${e.id}"><div class="note">You did not prepare this, so you can sign it off or return it.</div><label class="f">Reason, if you return it<textarea data-f="reason" placeholder="What must the preparer fix?"></textarea></label><div class="err" data-err></div><div class="actions"><button type="button" class="btn primary" data-act="sign" data-e="${e.id}">Sign off</button><button type="button" class="btn bad" data-act="wpreturn" data-e="${e.id}">Return with a reason</button></div></div>`;
    else if (w.status === 'review') sign = `<div class="note warn"><b>Waiting for a second Internal Auditor.</b> You prepared this Workpaper, so you cannot sign it off. Another Internal Auditor does.</div>`;
    else if (edit) sign = `<div class="fm" data-form="sb-${e.id}"><div class="err" data-err></div><div class="actions"><button type="button" class="btn" data-act="wpsave" data-e="${e.id}">Save the draft</button><button type="button" class="btn primary" data-act="wpsubmit" data-e="${e.id}">Send for sign-off</button></div></div>`;
    else sign = `<div class="note">Prepared by ${esc(w.preparer)}. Only the preparer edits it while it is a draft.</div>`;
    return `<div class="stack wpbox" style="gap:12px"><div class="row"><b>${esc(w.ref)}</b>${wpChip(w)}<span class="muted-s">Prepared by ${esc(w.preparer)}${w.preparedOn ? ', ' + fmt(w.preparedOn) : ''}</span></div>
      ${w.returns.length ? `<div class="dec bad"><b>Returned by ${esc(w.returns[w.returns.length - 1].by)}</b>, ${fmt(w.returns[w.returns.length - 1].on)}<div class="q">${esc(w.returns[w.returns.length - 1].reason)}</div></div>` : ''}
      <div class="fm" data-form="wp-${e.id}">${field('Scope', 'scope', w.scope, true)}<div class="two">${field('Population', 'pop', w.pop, false)}${field('Sample size', 'n', w.n, false)}</div>${field('Sample rationale', 'rat', w.rat, true, 'how the sample was chosen and why it is enough')}${field('Conclusion', 'concl', w.concl, true)}</div>
      <div><h4 style="margin:0 0 6px;font-size:.84rem">Evidence references</h4>${refs}</div>
      ${edit ? `<div class="fm" data-form="rf-${e.id}"><div class="refrow"><label class="f">Title<input type="text" data-f="rt" placeholder="Access review minutes"></label><label class="f">Link<input type="url" data-f="ru" placeholder="https://evidence.example.org/..."></label></div><label class="f">Version or note<input type="text" data-f="rn"></label><div class="err" data-err></div><div class="actions"><button type="button" class="btn" data-act="addref" data-e="${e.id}">Add the reference</button></div></div>` : ''}
      ${sign}</div>`;
  }

  function progressHtml(p) {
    if (p.status !== 'approved') return `<div class="note">Progress is tracked once the plan is approved. ${p.status === 'draft' ? 'Today it is a draft.' : p.status === 'submitted' ? 'An Admin has it now.' : 'It was sent back.'}</div>`;
    const s = stats(p), L = inPlan(p);
    const q = ['Q1', 'Q2', 'Q3', 'Q4'].map((k) => { const es = L.filter((e) => qOf(p, e) === k), c = es.filter((e) => e.audit && e.audit.state === 'Closed').length, past = (p.year + '-' + QEND[k]) < TODAY;
      return `<tr><td>${k} ${p.year}${past ? ' <span class="muted-s">ended</span>' : ''}</td><td class="num">${es.length}</td><td class="num">${c}</td><td class="num">${es.filter((e) => e.audit && e.audit.state === 'Launched').length}</td><td style="min-width:90px"><div class="bar"><i style="width:${es.length ? Math.round(c / es.length * 100) : 0}%"></i></div></td><td>${es.filter((e) => behind(p, e)).length ? `<span class="chip over">${es.filter((e) => behind(p, e)).length} behind</span>` : ''}</td></tr>`; }).join('');
    return `<div class="stack" style="gap:10px"><div class="row"><b>${s.closed} of ${s.n} audits closed</b><span class="muted-s">${s.launched} launched, ${s.draft} in draft, ${s.none} not started${s.behind ? ', ' + s.behind + ' behind plan' : ''}</span></div>
      <div class="tbw"><table class="tb"><thead><tr><th>Quarter</th><th class="num">Planned</th><th class="num">Closed</th><th class="num">Launched</th><th>Progress</th><th></th></tr></thead><tbody>${q}</tbody></table></div></div>`;
  }

  function historyHtml(p) {
    return `<ul class="tl">${p.history.slice().reverse().map((h) => `<li class="t-${h.k}"><div class="h"><b>${esc(h.by)}</b> ${esc(h.text)}</div><div class="when">${fmt(h.on)}</div></li>`).join('')}</ul>`;
  }

  function approvalHtml(p) {
    const s = stats(p), L = inPlan(p), ov = p.entries.filter((e) => e.ovr);
    const sum = `<dl class="kv"><dt>Plan</dt><dd>Audit Plan ${p.year}, ${planChip(p)}</dd><dt>Audits</dt><dd>${s.n} of ${p.entries.length} areas, the first ${p.capacity} by rank</dd><dt>Overrides</dt><dd>${s.ovr ? s.ovr + ' with a reason' : 'none'}</dd>${p.submittedBy ? `<dt>Submitted</dt><dd>${esc(p.submittedBy)}, ${fmt(p.submittedOn)}</dd>` : ''}${p.approvedBy ? `<dt>Approved</dt><dd>${esc(p.approvedBy)}, ${fmt(p.approvedOn)}</dd>` : ''}</dl>`;
    const ovl = ov.length ? `<div><h4 style="margin:0 0 6px;font-size:.84rem">What the approver sees: every override and its reason</h4><ul class="refs">${ov.map((e) => `<li><span><b>${esc(e.name)}</b>: score rank ${e.scoreRank} &rarr; ${e.ovr.rank}</span><small>${esc(e.ovr.reason)} (${esc(e.ovr.by)}, ${fmt(e.ovr.on)})</small></li>`).join('')}</ul></div>` : '';
    let act = '';
    if (p.status === 'approved') act = `<div class="frozen-box"><span class="lock">Frozen</span><div>Approved by ${esc(p.approvedBy)} on ${fmt(p.approvedOn)}. Scores, ranks, overrides and the ${s.n} audits can no longer change; audits start and close against it.</div></div>`;
    else if (p.status === 'submitted') act = isAdm() ? `<div class="fm" data-form="ap-${p.year}"><div class="note"><b>Your decision.</b> The plan is frozen while you decide. ${isAud() ? '' : 'You approve it as an Admin; the Compliance Manager, whose work is audited, does not.'}</div><label class="f">Reason, if you send it back<textarea data-f="reason" placeholder="What should the Internal Auditor change?"></textarea></label><div class="err" data-err></div><div class="actions"><button type="button" class="btn primary" data-act="approve" data-y="${p.year}">Approve the plan</button><button type="button" class="btn bad" data-act="sendback" data-y="${p.year}">Send it back with a reason</button></div></div>` : `<div class="note wait" style="border-color:var(--accent)"><b>Waiting for an Admin.</b> The plan is frozen while it waits. Only an Admin approves or sends it back.</div>`;
    else act = `${p.status === 'returned' && p.returned ? `<div class="dec bad"><b>Sent back by ${esc(p.returned.by)}</b>, ${fmt(p.returned.on)}<div class="q">${esc(p.returned.reason)}</div></div>` : ''}${isAud() ? `<div class="fm" data-form="sm-${p.year}"><div class="err" data-err></div><div class="actions"><button type="button" class="btn primary" data-act="submit" data-y="${p.year}">Send the plan for approval</button></div></div>` : '<div class="note">Only an Internal Auditor sends the plan for approval. An Admin approves it.</div>'}`;
    return `<div class="stack" style="gap:12px">${sum}${ovl}${act}</div>`;
  }

  function exportHtml(p) {
    const L = inPlan(p), signed = L.filter((e) => e.wp && e.wp.status === 'signed'), notYet = L.filter((e) => e.wp && e.wp.status !== 'signed');
    const refs = signed.reduce((n, e) => n + e.wp.refs.length, 0);
    const ok = p.status === 'approved';
    const items = [[ok, 'The approved Audit Plan ' + p.year, ok ? 'ranks, scores, overrides with reasons' : 'not until an Admin approves'], [signed.length > 0, 'Signed-off Workpapers', plural(signed.length, 'Workpaper')], [refs > 0, 'Their evidence references', plural(refs, 'link') + ', no files'], [false, 'Workpapers not signed off yet', notYet.length + ' stay out of the pack'], [false, 'Anything private to others', 'drafts, Check-up responses, other plans']];
    const pack = `<div class="pack">${items.map(([y, l, n]) => `<div class="${y ? '' : 'no'}"><span aria-hidden="true">${y ? '&#10003;' : '&ndash;'}</span><span>${l}</span><span class="muted-s">${n}</span></div>`).join('')}</div>`;
    const form = !isAud() ? '<div class="note">Only an Internal Auditor exports a pack. External auditors get this download, not a login to the workspace.</div>' : `<div class="fm" data-form="ex-${p.year}"><div class="two"><label class="f">For<input type="text" data-f="to" placeholder="External auditor, organisation"></label><label class="f">Purpose<select data-f="purpose"><option>Certification audit</option><option>Surveillance audit</option><option>Customer audit</option></select></label></div><div class="err" data-err></div><div class="actions"><button type="button" class="btn primary" data-act="export" data-y="${p.year}" ${ok ? '' : 'disabled'}>Build the pack</button></div></div>`;
    const logs = PACKS.filter((x) => x.year === p.year);
    return `<div class="stack" style="gap:12px"><div class="note">No guest workspace: an external auditor never signs in. You choose what leaves, and each pack is logged.</div>${pack}${form}
      <div><h4 style="margin:0 0 6px;font-size:.84rem">Packs exported for ${p.year}</h4>${logs.length ? `<div class="tbw"><table class="tb"><thead><tr><th>Pack</th><th>For</th><th>By</th><th>Contents</th></tr></thead><tbody>${logs.map((x) => `<tr><td>${esc(x.id)}<div class="muted-s">${fmt(x.on)}</div></td><td>${esc(x.to)}<div class="muted-s">${esc(x.purpose)}</div></td><td>${esc(x.by)}</td><td>plan + ${plural(x.wps, 'Workpaper')}, ${plural(x.refs, 'link')}</td></tr>`).join('')}</tbody></table></div>` : '<p class="muted-s" style="margin:0">None yet.</p>'}</div></div>`;
  }

  function tasks(key) {
    const out = [], who = Appbar.ROLES.find((r) => r.key === key).person;
    PLANS.forEach((p) => {
      ranked(p);
      if (key === 'ADMIN' && p.status === 'submitted') out.push({ t: 'Approve or send back the ' + p.year + ' audit plan', s: 'Submitted by ' + p.submittedBy + ', ' + fmt(p.submittedOn) + ' \u00b7 ' + stats(p).n + ' audits \u00b7 ' + plural(stats(p).ovr, 'override'), y: p.year, e: '' });
      if (key !== 'INTERNAL_AUDITOR') return;
      if (p.status === 'draft' || p.status === 'returned') out.push({ t: (p.status === 'returned' ? 'Fix and resend the ' : 'Finish and send the ') + p.year + ' audit plan', s: p.status === 'returned' && p.returned ? 'Sent back: ' + p.returned.reason : plural(stats(p).ovr, 'override') + ' so far', y: p.year, e: '' });
      p.entries.forEach((e) => {
        if (e.wp && e.wp.status === 'review' && e.wp.preparer !== who) out.push({ t: 'Sign off ' + e.wp.ref + ': ' + e.name, s: 'Prepared by ' + e.wp.preparer + ', needs a second Internal Auditor', y: p.year, e: e.id });
        if (e.wp && (e.wp.status === 'draft' || e.wp.status === 'returned') && e.wp.preparer === who) out.push({ t: (e.wp.status === 'returned' ? 'Fix the returned ' : 'Finish ') + e.wp.ref + ': ' + e.name, s: e.wp.status === 'returned' ? 'Returned by ' + e.wp.returns[e.wp.returns.length - 1].by : 'Draft', y: p.year, e: e.id });
        if (p.status === 'approved' && e.inPlan && !e.audit) out.push({ t: 'Start an Internal Audit for ' + e.name, s: qOf(p, e) + ' ' + p.year + ' \u00b7 rank ' + e.rank, y: p.year, e: e.id });
      });
    });
    return out;
  }
  const tasksHtml = (key) => {
    const ts = tasks(key);
    if (!ts.length) return '<div class="done-state">' + Kit.CHECK + '<h3>Nothing waits for you</h3><p>Plan approvals, sign-offs and audits to start show up here.</p></div>';
    return `<div class="tasks">${ts.map((t) => `<div class="task"><div><div class="t">${esc(t.t)}</div><div class="s">${esc(t.s)}</div></div><button type="button" class="btn" data-go="${t.y}|${t.e}">Open</button></div>`).join('')}</div>`;
  };
  const denied = () => `<div class="card"><div class="card-b"><div class="done-state"><h3>Audit planning is for Internal Auditors and Admins</h3><p>The plan is drafted by an Internal Auditor and approved by an Admin; Workpapers stay private to Internal Auditors. Switch the acting user to see it.</p></div></div></div>`;

  // Actions. Each returns { err } to refuse, or { msg } to say what happened. A refused action changes nothing.
  const need = (v, n, what) => (v && v.length >= n ? null : { err: what });
  const ACT = {
    override(d, f) {
      const e = entry(d.e), p = planOf(d.e); if (!editable(p)) return { err: 'The plan can\u2019t change now.' };
      const bad = need(f('reason'), 10, 'Give a reason of at least a sentence.'); if (bad) return bad;
      const prev = e.ovr; e.ovr = { rank: +f('rank'), reason: f('reason'), by: me(), on: TODAY };
      ranked(p); if (e.ovr.rank === e.scoreRank) { e.ovr = prev; ranked(p); return { err: 'That is the rank the score already gives.' }; }
      log(p, 'Overrode ' + e.name + ' from rank ' + e.scoreRank + ' to ' + e.ovr.rank + '. Reason recorded.'); return { msg: 'Override recorded' };
    },
    clearovr(d) { const e = entry(d.e), p = planOf(d.e); if (!editable(p)) return { err: 'The plan can\u2019t change now.' }; e.ovr = null; log(p, 'Removed the override on ' + e.name + '.'); return { msg: 'Override removed' }; },
    quarter(d, f, el) { const e = entry(d.e), p = planOf(d.e); if (!editable(p)) return { err: 'The plan can\u2019t change now.' }; e.q = el.value; log(p, 'Planned ' + e.name + ' for ' + el.value + '.'); return { msg: 'Moved to ' + el.value }; },
    capacity(d, f, el) { const p = plan(); if (!editable(p)) return { err: 'The plan can\u2019t change now.' }; p.capacity = +el.value; log(p, 'Set the plan to ' + el.value + ' audits.'); return { msg: 'The plan holds ' + el.value + ' audits' }; },
    year(d, f, el) { S.year = +el.value; return {}; },
    submit(d) {
      const p = plan(+d.y); if (!isAud() || !(p.status === 'draft' || p.status === 'returned')) return { err: 'Only an Internal Auditor sends a draft.' };
      p.status = 'submitted'; p.submittedBy = me(); p.submittedOn = TODAY; p.returned = null; log(p, 'Sent the plan for approval.', 'wait'); return { msg: 'Sent to an Admin' };
    },
    approve(d) { const p = plan(+d.y); if (!isAdm() || p.status !== 'submitted') return { err: 'Only an Admin approves a submitted plan.' }; ranked(p); p.asOf = TODAY; p.status = 'approved'; p.approvedBy = me(); p.approvedOn = TODAY; log(p, 'Approved the plan. Scores and ranks are frozen as at ' + fmt(TODAY) + '.', 'ok'); return { msg: 'Plan approved and frozen' }; },
    sendback(d, f) {
      const p = plan(+d.y); if (!isAdm() || p.status !== 'submitted') return { err: 'Only an Admin sends a submitted plan back.' };
      const bad = need(f('reason'), 10, 'Say what should change.'); if (bad) return bad;
      p.status = 'returned'; p.returned = { by: me(), on: TODAY, reason: f('reason') }; log(p, 'Sent the plan back: "' + f('reason') + '"', 'bad'); return { msg: 'Sent back to the Internal Auditor' };
    },
    startaudit(d, f) {
      const e = entry(d.e), p = planOf(d.e); ranked(p); if (!isAud() || p.status !== 'approved' || !e.inPlan || e.audit) return { err: 'Not possible from this plan.' };
      if (!f('due')) return { err: 'Set a due date.' };
      S.nAudit += 1; e.audit = AU('IA-' + p.year + '-' + (16 + S.nAudit), e.name, 'Draft', f('due'), 0, 0); e.audit.title = 'Internal Audit: ' + e.name; log(p, 'Started ' + e.audit.ref + ' from ' + e.name + '.'); return { msg: e.audit.ref + ' started as a draft' };
    },
    linkaudit(d, f) {
      const e = entry(d.e), p = planOf(d.e); ranked(p); if (!isAud() || p.status !== 'approved' || !e.inPlan || e.audit) return { err: 'Not possible from this plan.' };
      const i = FREE_AUDITS.findIndex((a) => a.ref === f('ref')); if (i < 0) return { err: 'Pick an audit.' };
      e.audit = FREE_AUDITS.splice(i, 1)[0]; log(p, 'Linked ' + e.audit.ref + ' to ' + e.name + '.'); return { msg: e.audit.ref + ' linked' };
    },
    prepwp(d) { const e = entry(d.e), p = planOf(d.e); if (!isAud() || !e.audit || e.wp) return { err: 'Not possible.' }; e.wp = WP('WP-' + p.year + '-' + e.audit.ref.slice(-2), me(), 'draft', { preparedOn: TODAY }); return { msg: 'Workpaper started' }; },
    wpsave(d, f, el) { const w = entry(d.e).wp; if (w.preparer !== me() || !(w.status === 'draft' || w.status === 'returned')) return { err: 'Only the preparer edits a draft.' }; const g = wpField(el, d.e); w.scope = g('scope'); w.pop = g('pop'); w.n = g('n'); w.rat = g('rat'); w.concl = g('concl'); return { msg: 'Draft saved' }; },
    addref(d, f) {
      const w = entry(d.e).wp; if (w.preparer !== me() || !(w.status === 'draft' || w.status === 'returned')) return { err: 'Only the preparer edits a draft.' };
      if (!f('rt')) return { err: 'Give the reference a title.' }; if (!/^https:\/\/\S+$/.test(f('ru'))) return { err: 'The link must start with https://' };
      w.refs.push(R(f('rt'), f('ru'), f('rn'))); return { msg: 'Reference added' };
    },
    rmref(d) { const w = entry(d.e).wp; if (w.preparer !== me() || !(w.status === 'draft' || w.status === 'returned')) return { err: 'Only the preparer edits a draft.' }; w.refs.splice(+d.i, 1); return {}; },
    wpsubmit(d, f, el) {
      const e = entry(d.e), w = e.wp; if (w.preparer !== me() || !(w.status === 'draft' || w.status === 'returned')) return { err: 'Only the preparer sends it.' };
      const g = wpField(el, e.id);
      w.scope = g('scope'); w.pop = g('pop'); w.n = g('n'); w.rat = g('rat'); w.concl = g('concl');
      if (w.rat.length < 20) return { err: 'Write the sample rationale: how the sample was chosen and why it is enough.' }; if (!w.n) return { err: 'Give the sample size.' }; if (!w.refs.length) return { err: 'Add at least one evidence reference.' };
      w.status = 'review'; return { msg: 'Sent for sign-off by a second Internal Auditor' };
    },
    sign(d) { const e = entry(d.e), w = e.wp; if (!isAud() || w.status !== 'review' || w.preparer === me()) return { err: 'A second Internal Auditor signs off, not the preparer.' }; w.status = 'signed'; w.signedBy = me(); w.signedOn = TODAY; return { msg: w.ref + ' signed off' }; },
    wpreturn(d, f) {
      const w = entry(d.e).wp; if (!isAud() || w.status !== 'review' || w.preparer === me()) return { err: 'A second Internal Auditor decides, not the preparer.' };
      const bad = need(f('reason'), 10, 'Say what the preparer must fix.'); if (bad) return bad;
      w.status = 'returned'; w.returns.push({ by: me(), on: TODAY, reason: f('reason') }); return { msg: w.ref + ' returned' };
    },
    export(d, f) {
      const p = plan(+d.y); ranked(p); if (!isAud() || p.status !== 'approved') return { err: 'Only an Internal Auditor exports an approved plan.' };
      if (f('to').length < 3) return { err: 'Say who the pack is for.' };
      const sg = p.entries.filter((e) => e.inPlan && e.wp && e.wp.status === 'signed'); S.nPack += 1;
      PACKS.push({ id: 'PK-' + p.year + '-' + (1 + PACKS.filter((x) => x.year === p.year).length), year: p.year, on: TODAY, by: me(), to: f('to'), purpose: f('purpose'), wps: sg.length, refs: sg.reduce((n, e) => n + e.wp.refs.length, 0) });
      return { msg: 'Pack built: plan + ' + plural(sg.length, 'Workpaper') };
    },
  };

  // The Workpaper's fields sit in their own form beside the Save / Send form, and proposal A can show the same Workpaper
  // twice (plan detail and Workpapers tab), so read the fields from the editor the clicked button belongs to.
  function wpField(el, id) {
    const box = el && el.closest('.wpbox'), form = box && box.querySelector('[data-form="wp-' + id + '"]');
    return (n) => { const x = form && form.querySelector('[data-f="' + n + '"]'); return x ? x.value.trim() : ''; };
  }

  function init(rerender, go) {
    S.rerender = rerender; S.go = go || (() => {});
    const run = (b, el) => {
      const box = b.closest('[data-form]') || document;
      const f = (n) => { const x = box.querySelector('[data-f="' + n + '"]'); return x ? x.value.trim() : ''; };
      const r = ACT[b.dataset.act](b.dataset, f, el) || {};
      if (r.err) { const t = box.querySelector('[data-err]'); if (t) t.textContent = r.err; else Kit.toast(r.err); return; }
      if (r.msg) Kit.toast(r.msg);
      S.rerender();
    };
    document.addEventListener('click', (e) => {
      const g = e.target.closest('[data-go]'); if (g) { const [y, id] = g.dataset.go.split('|'); S.year = +y; S.go(+y, id); return; }
      const b = e.target.closest('[data-act]'); if (b && b.tagName !== 'SELECT' && !b.disabled) run(b, b);
    });
    document.addEventListener('change', (e) => { const b = e.target.closest('select[data-act]'); if (b) run(b, b); });
  }

  const yearSelect = () => `<label class="muted-s">Plan year <select class="sel" data-act="year">${PLANS.map((p) => `<option value="${p.year}" ${p.year === S.year ? 'selected' : ''}>${p.year} (${PCHIP[p.status][1].toLowerCase()})</option>`).join('')}</select></label>`;
  const qSelect = (e, p) => editable(p) ? `<select class="sel" data-act="quarter" data-e="${e.id}" aria-label="Quarter">${['Q1', 'Q2', 'Q3', 'Q4'].map((q) => `<option ${qOf(p, e) === q ? 'selected' : ''}>${q}</option>`).join('')}</select>` : esc(qOf(p, e));
  const capSelect = (p) => editable(p) ? `<label class="muted-s">Audits this year <select class="sel" data-act="capacity">${[4, 6, 8, 10].map((n) => `<option ${p.capacity === n ? 'selected' : ''}>${n}</option>`).join('')}</select></label>` : `<span class="muted-s">${p.capacity} audits this year</span>`;

  window.AP = { esc, fmt, plural, TODAY, W, PLANS, S, me, isAud, isAdm, canSee, plan, entry, planOf, ranked, inPlan, score, parts, stats, behind, qOf, editable, init, denied,
    planChip, auChip, wpChip, kindTag, sbar, ovrTag, explain, scoreBreak, overrideHtml, auditHtml, workpaperHtml, progressHtml, historyHtml, approvalHtml, exportHtml, tasks, tasksHtml, yearSelect, qSelect, capSelect, FREE_AUDITS, AUDITORS };
})();
