// Fixtures and shared rendering for the privacy processing proposals (#645, part of #557). Static: nothing is saved, state lives
// in this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "Processing Activity" and "DPIA" are working names; the terms are settled on slice 1 (#646). Rules shown here (product owner, #557):
//  - a named Privacy Review Group keeps the processing register and records screening and DPIA decisions; no new role, any User can own an activity;
//  - a group member who owns a System linked to the activity cannot decide that activity (screening or DPIA);
//  - staged gates: no effect in the first release. The decision is shown and referenced from System Documentation only;
//    the review gates and the ATO stay as they are;
//  - fields: purpose, owner, linked Systems and Information Types, categories of people, retention, recipients, Vendors or transfers;
//  - the processing register exports with scope checks (you only get the rows you may see).
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');

  // Active Users and the acting people from the header.
  const USERS = ['Marcus Lindqvist', 'Sara Ek', 'Johan Berg', 'Lena Holm', 'Anna Sjöberg', 'Eva Nyström', 'Default Admin', 'Karin Dahl', 'Oskar Lund'];
  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', REVIEWER: 'Sara Ek', RISK_OWNER: 'Johan Berg', BUSINESS_RISK_OWNER: 'Lena Holm', COMPLIANCE_MANAGER: 'Anna Sjöberg', INTERNAL_AUDITOR: 'Eva Nyström', ADMIN: 'Default Admin' };
  // The named Privacy Review Group. Membership is set on the Review Group like any other group; the group is not a role.
  const GROUP = { name: 'Privacy', members: ['Anna Sjöberg', 'Sara Ek', 'Marcus Lindqvist', 'Johan Berg'] };
  // Systems with their owner (a System's owner, not the Business Service Owner).
  const SYSTEMS = {
    'Lönesystem': { owner: 'Marcus Lindqvist', vendor: 'Lönebolaget AB' },
    'HR-portalen': { owner: 'Marcus Lindqvist', vendor: 'Nordhr Software AB' },
    'Rekryteringsverktyget': { owner: 'Sara Ek', vendor: 'TalentFlow Ltd' },
    'Kundportalen': { owner: 'Lena Holm', vendor: 'Eget bygge (in-house)' },
    'Ärendehantering': { owner: 'Johan Berg', vendor: 'Servicedesk Norden AB' },
    'Kameraövervakning': { owner: 'Oskar Lund', vendor: 'Vaktbolaget Sverige AB' },
    'Visselblåsarkanalen': { owner: 'Johan Berg', vendor: 'Rapportera AB' },
  };
  const INFO = [
    ['Employee personal data', 'Sensitive'], ['Payroll', 'Highly Sensitive'], ['Candidate data', 'Sensitive'], ['Health data', 'Critical Sensitivity'],
    ['Customer personal data', 'Sensitive'], ['Support tickets', 'Internal'], ['Video recordings', 'Sensitive'], ['Whistleblower reports', 'Highly Sensitive'],
  ];
  const OUTCOMES = {
    approved: ['Go ahead', 'success', 'The processing may go ahead as described.'],
    conditions: ['Go ahead with conditions', 'warn', 'The processing may go ahead once the conditions are met.'],
    rejected: ['Not acceptable as designed', 'danger', 'The processing must change before it starts or continues.'],
  };

  const A = [
    {
      id: 'PA-1', name: 'Payroll and salary payments', owner: 'Karin Dahl', created: '2026-09-04', createdBy: 'Karin Dahl',
      purpose: 'Pay salaries, benefits and tax on time and keep the bookkeeping records the law requires.',
      systems: ['Lönesystem', 'HR-portalen'], info: ['Employee personal data', 'Payroll'], people: 'Employees, former employees, pension beneficiaries',
      retention: '7 years after the end of the financial year (bookkeeping law), then deleted', recipients: ['Skatteverket', 'Försäkringskassan', 'Pension provider'],
      vendors: ['Lönebolaget AB (payroll processor, data processing agreement signed)'], transfers: 'None outside the EU/EEA',
      screening: { outcome: 'not_needed', reason: 'Routine, well-understood processing of employee data with no new technology, no special categories and no large-scale monitoring. A register entry is enough.', by: 'Anna Sjöberg', on: '2026-11-12' },
      dpia: null,
      history: [['2026-09-04', 'Karin Dahl', 'Logged the activity'], ['2026-11-12', 'Anna Sjöberg', 'Screened: DPIA not needed']],
    },
    {
      id: 'PA-2', name: 'Recruitment and candidate pool', owner: 'Lena Holm', created: '2026-10-02', createdBy: 'Lena Holm',
      purpose: 'Receive applications, assess candidates and keep a pool of candidates who agree to be contacted about later roles.',
      systems: ['Rekryteringsverktyget'], info: ['Candidate data', 'Health data'], people: 'Job applicants, referees, candidates in the pool',
      retention: '6 months after the role is filled; 24 months for candidates in the pool who consented', recipients: ['Hiring managers', 'HR'],
      vendors: ['TalentFlow Ltd (applicant tracking; sub-processor in the US)'], transfers: 'Candidate data is stored in the US; standard contractual clauses, transfer assessment pending',
      screening: { outcome: 'needed', reason: 'A pool of candidate profiles is kept for long periods, a vendor stores special-category data (accessibility needs) and the data goes to a third country.', by: 'Anna Sjöberg', on: '2026-11-20' },
      dpia: { opened: '2026-11-20', assessment: 'Risks listed: pool kept too long, accessibility needs visible to every hiring manager, third-country access. Mitigations drafted: 12-month pool limit, hide accessibility notes by default, EU region from TalentFlow.', decision: null },
      history: [['2026-10-02', 'Lena Holm', 'Logged the activity'], ['2026-11-20', 'Anna Sjöberg', 'Screened: DPIA needed'], ['2026-11-20', 'Anna Sjöberg', 'DPIA opened']],
    },
    {
      id: 'PA-3', name: 'Customer portal accounts', owner: 'Lena Holm', created: '2026-12-15', createdBy: 'Lena Holm',
      purpose: 'Let customers sign in, see their agreements and invoices and send support requests.',
      systems: ['Kundportalen', 'Ärendehantering'], info: ['Customer personal data', 'Support tickets'], people: 'Customers (private persons and contact persons at companies)',
      retention: 'While the account is active, plus 24 months after the last sign-in', recipients: ['Customer service', 'Billing'],
      vendors: ['Servicedesk Norden AB (support tool)'], transfers: 'None outside the EU/EEA',
      screening: null, dpia: null,
      history: [['2026-12-15', 'Lena Holm', 'Logged the activity']],
    },
    {
      id: 'PA-4', name: 'Entrance camera surveillance', owner: 'Oskar Lund', created: '2026-08-12', createdBy: 'Oskar Lund',
      purpose: 'Protect the premises and staff at the main entrance and the loading dock.',
      systems: ['Kameraövervakning'], info: ['Video recordings'], people: 'Employees, visitors, delivery drivers',
      retention: '30 days, then overwritten automatically', recipients: ['Security staff', 'Police on a formal request'],
      vendors: ['Vaktbolaget Sverige AB (monitoring and storage)'], transfers: 'None outside the EU/EEA',
      screening: { outcome: 'needed', reason: 'Systematic monitoring of a publicly accessible area and of employees at their workplace.', by: 'Johan Berg', on: '2026-09-02' },
      dpia: { opened: '2026-09-02', assessment: 'Cameras cover the entrance only; two angles that reach the staff canteen window were removed. Signage added. Footage is encrypted at rest.',
        decision: { outcome: 'conditions', reason: 'The purpose is legitimate and the less intrusive options were tried. Proportionate once the two conditions are met.', conditions: 'Mask the canteen window in the recording. Document who may view footage and log every view.', by: 'Anna Sjöberg', on: '2026-10-14' } },
      history: [['2026-08-12', 'Oskar Lund', 'Logged the activity'], ['2026-09-02', 'Johan Berg', 'Screened: DPIA needed'], ['2026-09-02', 'Johan Berg', 'DPIA opened'], ['2026-10-14', 'Anna Sjöberg', 'DPIA decided: go ahead with conditions']],
    },
    {
      id: 'PA-5', name: 'Whistleblower reports', owner: 'Anna Sjöberg', created: '2026-12-17', createdBy: 'Anna Sjöberg',
      purpose: 'Receive, investigate and follow up reports of wrongdoing, with the reporter protected.',
      systems: ['Visselblåsarkanalen'], info: ['Whistleblower reports', 'Employee personal data'], people: 'Reporters, the people reported, witnesses',
      retention: '2 years after the case is closed, then deleted', recipients: ['The investigation team', 'Police or authorities if the law requires'],
      vendors: ['Rapportera AB (reporting channel)'], transfers: 'None outside the EU/EEA',
      screening: null, dpia: null,
      history: [['2026-12-17', 'Anna Sjöberg', 'Logged the activity']],
    },
  ];

  const byId = (id) => A.find((a) => a.id === id);
  const me = () => (window.Appbar && Appbar.role().person) || '';
  const isMember = (who) => GROUP.members.includes(who || me());
  const owns = (sys, who) => (SYSTEMS[sys] || {}).owner === (who || me());
  const conflictsOf = (a, who) => a.systems.filter((s) => owns(s, who));
  // A member can decide an activity unless they own one of its linked Systems.
  const canDecide = (a, who) => {
    who = who || me();
    if (!isMember(who)) return { ok: false, why: who + ' is not in the ' + GROUP.name + ' Review Group, so cannot decide.' };
    const c = conflictsOf(a, who);
    if (c.length) return { ok: false, why: who + ' owns ' + c.join(' and ') + ', which this activity uses. The decision goes to another member.' };
    return { ok: true, why: '' };
  };
  const eligible = (a) => GROUP.members.filter((m) => canDecide(a, m).ok);
  // Scope: the group, Compliance Manager, Internal Auditor and Admin read the whole register; anyone else sees the activities they own or whose Systems they own.
  const STAFF = ['Compliance Manager', 'Internal Auditor', 'Admin'];
  const isStaff = () => isMember() || STAFF.includes(Appbar.role().label);
  const canSee = (a) => isStaff() || a.owner === me() || a.systems.some((s) => owns(s));
  const visible = () => A.filter(canSee);

  const status = (a) => !a.screening ? 'screen' : a.screening.outcome === 'not_needed' ? 'none' : a.dpia && a.dpia.decision ? 'decided' : 'dpia';
  const ST = {
    screen: ['Needs screening', 'warn'], dpia: ['DPIA in progress', 'done'], decided: ['DPIA decided', 'success'], none: ['No DPIA needed', 'plain'],
  };
  const chip = (a) => {
    const s = status(a);
    if (s === 'decided') { const o = OUTCOMES[a.dpia.decision.outcome]; return `<span class="chip ${o[1]}">${esc(o[0])}</span>`; }
    return `<span class="chip ${ST[s][1] === 'plain' ? 'plain nodpia' : ST[s][1]}">${esc(ST[s][0])}</span>`;
  };
  const oneLine = (a) => {
    const s = status(a);
    if (s === 'screen') return 'Not screened yet';
    if (s === 'none') return 'Screened ' + fmt(a.screening.on) + ': DPIA not needed';
    if (s === 'dpia') return 'Screened ' + fmt(a.screening.on) + ': DPIA needed, no decision yet';
    return 'DPIA decided ' + fmt(a.dpia.decision.on) + ': ' + OUTCOMES[a.dpia.decision.outcome][0].toLowerCase();
  };
  const sysName = (s) => `<b>${esc(s)}</b> <span class="muted-s">owned by ${esc(SYSTEMS[s].owner)}${owns(s) ? ' (you)' : ''}</span>`;
  const list = (xs) => xs.length ? xs.map(esc).join(', ') : '<span class="nolink">none</span>';

  // The register fields of one activity.
  function fields(a) {
    return `<dl class="kv">
      <dt>Purpose</dt><dd>${esc(a.purpose)}</dd>
      <dt>Owner</dt><dd>${esc(a.owner)} <span class="muted-s">any User can own an activity</span></dd>
      <dt>Systems</dt><dd><ul class="plain">${a.systems.map((s) => `<li>${sysName(s)}</li>`).join('')}</ul></dd>
      <dt>Information Types</dt><dd>${list(a.info)}</dd>
      <dt>Categories of people</dt><dd>${esc(a.people)}</dd>
      <dt>Retention</dt><dd>${esc(a.retention)}</dd>
      <dt>Recipients</dt><dd>${list(a.recipients)}</dd>
      <dt>Vendors and transfers</dt><dd>${list(a.vendors)}<div class="muted-s" style="font-weight:500">Transfers: ${esc(a.transfers)}</div></dd>
    </dl>`;
  }
  // Screening and DPIA records as they stand.
  function screeningRec(a) {
    const s = a.screening;
    if (!s) return '<div class="note warn"><b>Not screened.</b> A member of the Privacy Review Group decides whether a DPIA is needed, and gives a reason.</div>';
    return `<div class="dec ${s.outcome === 'needed' ? 'warn' : 'ok'}"><b>${s.outcome === 'needed' ? 'DPIA needed' : 'DPIA not needed'}</b> &middot; ${esc(s.by)}, ${esc(fmt(s.on))}<div class="q">${esc(s.reason)}</div></div>`;
  }
  function dpiaRec(a) {
    if (!a.dpia) return a.screening ? '<p class="muted-s">No DPIA: screening found it was not needed.</p>' : '<p class="muted-s">A DPIA record opens if screening says one is needed.</p>';
    const d = a.dpia.decision;
    const head = `<div class="muted-s">Opened ${esc(fmt(a.dpia.opened))}</div><div class="q">${esc(a.dpia.assessment)}</div>`;
    if (!d) return head + '<div class="note warn"><b>No decision yet.</b> The outcome is one of go ahead, go ahead with conditions, or not acceptable as designed.</div>';
    const o = OUTCOMES[d.outcome];
    return head + `<div class="dec ${o[1] === 'success' ? 'ok' : o[1] === 'warn' ? 'warn' : 'bad'}"><b>${esc(o[0])}</b> &middot; ${esc(d.by)}, ${esc(fmt(d.on))}<div class="q">${esc(d.reason)}</div>${d.conditions ? `<div class="q"><b>Conditions:</b> ${esc(d.conditions)}</div>` : ''}</div>`;
  }
  // Who in the group can decide this activity, and who cannot.
  function independence(a) {
    const rows = GROUP.members.map((m) => {
      const d = canDecide(a, m), mine = m === me();
      return `<li class="${d.ok ? '' : 'off'}"><span><b>${esc(m)}</b>${mine ? ' <span class="muted-s">(you)</span>' : ''}<small>${d.ok ? 'Owns none of its Systems' : 'Owns ' + esc(conflictsOf(a, m).join(', '))}</small></span><span class="chip ${d.ok ? 'success' : 'danger'}">${d.ok ? 'Can decide' : 'Cannot decide'}</span></li>`;
    }).join('');
    const n = eligible(a).length;
    return `<ul class="ppl">${rows}</ul>${n ? '' : '<div class="note bad" style="margin-top:8px"><b>No member can decide this activity.</b> An Admin adds a member who owns none of its Systems.</div>'}`;
  }
  function noteFor(a) {
    const d = canDecide(a);
    if (d.ok) return '';
    return `<div class="note ${isMember() ? 'bad' : ''}"><b>${isMember() ? 'You cannot decide this one.' : 'Decided by the Privacy Review Group.'}</b> ${esc(d.why)}</div>`;
  }
  // The decision forms; shown only to a member who may decide this activity.
  function actions(a) {
    const s = status(a), d = canDecide(a);
    if (s === 'none' || s === 'decided') return '';
    if (!d.ok) return noteFor(a);
    if (s === 'screen') return `<div class="fm actbox" data-id="${a.id}"><label class="f">Does it need a DPIA?
        <select name="outcome"><option value="needed">DPIA needed</option><option value="not_needed">DPIA not needed</option></select></label>
      <label class="f">Reason <span class="hint">required, kept with the decision</span><textarea name="reason" placeholder="What makes this routine, or what makes it high risk?"></textarea></label>
      <div class="err" role="alert"></div><div class="actions"><button class="btn primary" type="button" data-act="screen" data-id="${a.id}">Record screening</button></div></div>`;
    return `<div class="fm actbox" data-id="${a.id}"><label class="f">DPIA outcome
        <select name="outcome"><option value="approved">Go ahead</option><option value="conditions">Go ahead with conditions</option><option value="rejected">Not acceptable as designed</option></select></label>
      <label class="f">Reason <span class="hint">required</span><textarea name="reason" placeholder="Why is this outcome right?"></textarea></label>
      <label class="f">Conditions <span class="hint">for go ahead with conditions</span><textarea name="conditions" placeholder="What must be done, and by when?"></textarea></label>
      <div class="err" role="alert"></div><div class="actions"><button class="btn primary" type="button" data-act="dpia" data-id="${a.id}">Record DPIA decision</button></div></div>`;
  }
  const gateNote = '<div class="note"><b>No effect on the gates.</b> In this release the decision is shown and referenced only. The review gates (OG1 to OG3) and the ATO stay as they are.</div>';
  function history(a) {
    return `<ol class="tl">${a.history.map((h) => `<li class="t-evt"><div class="h"><b>${esc(h[2])}</b></div><div class="when">${esc(h[1])} &middot; ${esc(fmt(h[0]))}</div></li>`).join('')}</ol>`;
  }
  // What System Documentation shows for one System: a reference, not a gate.
  function sysRef(sys) {
    const as = A.filter((a) => a.systems.includes(sys) && canSee(a));
    const hidden = A.filter((a) => a.systems.includes(sys)).length - as.length;
    const rows = as.map((a) => `<li><div><a class="lk" data-open-act="${a.id}">${esc(a.name)}</a><div class="muted-s">${esc(oneLine(a))} &middot; owner ${esc(a.owner)}</div></div>${chip(a)}</li>`).join('');
    return `<div class="docref"><h3>Privacy: processing activities that use ${esc(sys)}</h3>
      ${as.length ? `<ul class="rl2">${rows}</ul>` : '<p class="muted-s">No processing activity is registered for this System yet.</p>'}
      ${hidden ? `<p class="muted-s">${plural(hidden, 'more activity', 'more activities')} you have no part in ${hidden === 1 ? 'is' : 'are'} not listed.</p>` : ''}
      <p class="muted-s">Reference only: it does not change this System's review gates or ATO.</p></div>`;
  }
  // The register export, with scope checks.
  const csvCell = (s) => '"' + String(s).replace(/"/g, '""') + '"';
  const COLS = ['Id', 'Activity', 'Purpose', 'Owner', 'Systems', 'Information Types', 'Categories of people', 'Retention', 'Recipients', 'Vendors', 'Transfers', 'Screening', 'DPIA decision', 'Decided by', 'Decided on'];
  function row(a) {
    const s = a.screening, d = a.dpia && a.dpia.decision, who = d || s;
    return [a.id, a.name, a.purpose, a.owner, a.systems.join('; '), a.info.join('; '), a.people, a.retention, a.recipients.join('; '), a.vendors.join('; '), a.transfers,
      !s ? 'Not screened' : s.outcome === 'needed' ? 'DPIA needed' : 'DPIA not needed', d ? OUTCOMES[d.outcome][0] : '', who ? who.by : '', who ? who.on : ''];
  }
  const csvText = () => [COLS].concat(visible().map(row)).map((r) => r.map(csvCell).join(',')).join('\n');
  function exportHtml() {
    const vs = visible(), out = A.length - vs.length;
    return `<div class="stack"><div class="note ${out ? 'warn' : 'ok'}"><b>Scope check.</b> ${isStaff() ? 'The Privacy Review Group, Compliance Managers, Internal Auditors and Admins export the whole register.' : 'You export the activities you own or whose Systems you own.'} ${out ? plural(out, 'activity', 'activities') + ' you have no part in ' + (out === 1 ? 'is' : 'are') + ' left out of this file, and the file says so.' : 'Nothing is left out.'}</div>
      <div class="tbw"><table class="tb"><thead><tr>${['Id', 'Activity', 'Owner', 'Systems', 'Screening', 'DPIA decision'].map((c) => `<th>${c}</th>`).join('')}</tr></thead><tbody>${vs.map((a) => { const r = row(a); return `<tr><td>${esc(r[0])}</td><td>${esc(r[1])}</td><td>${esc(r[3])}</td><td>${esc(r[4])}</td><td>${esc(r[11])}</td><td>${esc(r[12] || (a.dpia ? 'Open' : ''))}</td></tr>`; }).join('')}</tbody></table></div>
      <div class="row"><button class="btn primary" type="button" data-act="export">Download CSV</button><span class="muted-s">${plural(vs.length, 'row')}, ${COLS.length} columns, generated ${esc(fmt(TODAY))} by ${esc(me())}</span></div>
      <details class="ren"><summary>Preview the file</summary><pre class="csv">${esc(csvText())}${out ? '\n# ' + out + ' activities left out: no access' : ''}</pre></details></div>`;
  }
  // The form that logs a new activity. Any User can do it and becomes its owner unless they name someone else.
  function newForm(defSys) {
    return `<div class="fm actbox" id="newAct"><div class="note"><b>Any User can log an activity.</b> It starts as Needs screening; the Privacy Review Group screens it.</div>
      <label class="f">Name<input type="text" name="name" placeholder="e.g. Staff training records"></label>
      <label class="f">Purpose<textarea name="purpose" placeholder="Why is the personal data processed?"></textarea></label>
      <div class="two"><label class="f">Owner<select name="owner">${USERS.map((u) => `<option ${u === me() ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      <label class="f">Retention<input type="text" name="retention" placeholder="e.g. 2 years after the course"></label></div>
      <fieldset><legend>Systems</legend>${Object.keys(SYSTEMS).map((s) => `<label class="chk"><input type="checkbox" name="sys" value="${esc(s)}" ${s === defSys ? 'checked' : ''}> <span>${esc(s)} <span class="muted-s">owned by ${esc(SYSTEMS[s].owner)}</span></span></label>`).join('')}</fieldset>
      <fieldset><legend>Information Types</legend><div class="chk-grid">${INFO.map((i) => `<label class="chk"><input type="checkbox" name="info" value="${esc(i[0])}"> <span>${esc(i[0])}</span></label>`).join('')}</div></fieldset>
      <label class="f">Categories of people<input type="text" name="people" placeholder="e.g. Employees, customers"></label>
      <div class="two"><label class="f">Recipients<input type="text" name="recipients" placeholder="Comma-separated"></label>
      <label class="f">Vendors or transfers<input type="text" name="vendors" placeholder="Vendor, and any transfer outside the EU/EEA"></label></div>
      <div class="err" role="alert"></div><div class="actions"><button class="btn primary" type="button" data-act="create">Log the activity</button></div></div>`;
  }
  // My tasks: the screenings and DPIA decisions this person can take.
  function todo() {
    return A.filter((a) => ['screen', 'dpia'].includes(status(a)) && isMember()).map((a) => ({ a, can: canDecide(a) }));
  }

  function fail(box, msg) { const e = box && box.querySelector('.err'); if (e) e.textContent = msg; }
  // Click handling shared by every proposal: [data-open-act] opens an activity; [data-act] runs a form button.
  function bind(root, onChange, onOpen) {
    root.addEventListener('click', (e) => {
      const op = e.target.closest('[data-open-act]');
      if (op) { e.preventDefault(); if (onOpen) onOpen(op.dataset.openAct); return; }
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      const act = b.dataset.act, a = byId(b.dataset.id), box = b.closest('.actbox');
      const val = (n) => { const el = box && box.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; };
      if (act === 'export') { Kit.toast('Prepared privacy-register-' + TODAY + '.csv with ' + plural(visible().length, 'row') + ' (prototype: nothing is downloaded)'); return; }
      let id = a && a.id;
      if (act === 'screen' || act === 'dpia') {
        const d = canDecide(a); if (!d.ok) return fail(box, d.why);
        if (!val('reason')) return fail(box, 'Give a reason; it is kept with the decision.');
        if (act === 'screen') {
          a.screening = { outcome: val('outcome'), reason: val('reason'), by: me(), on: TODAY };
          a.history.push([TODAY, me(), 'Screened: DPIA ' + (val('outcome') === 'needed' ? 'needed' : 'not needed')]);
          if (val('outcome') === 'needed') { a.dpia = { opened: TODAY, assessment: 'Assessment not written yet: the owner describes the risks and the measures before the decision.', decision: null }; a.history.push([TODAY, me(), 'DPIA opened']); }
        } else {
          const oc = val('outcome');
          if (oc === 'conditions' && !val('conditions')) return fail(box, 'Say what the conditions are.');
          a.dpia.decision = { outcome: oc, reason: val('reason'), conditions: oc === 'conditions' ? val('conditions') : '', by: me(), on: TODAY };
          a.history.push([TODAY, me(), 'DPIA decided: ' + OUTCOMES[oc][0].toLowerCase()]);
        }
      } else if (act === 'create') {
        const sys = [...box.querySelectorAll('[name="sys"]:checked')].map((x) => x.value);
        if (!val('name') || !val('purpose')) return fail(box, 'Give the activity a name and a purpose.');
        if (!sys.length) return fail(box, 'Pick at least one System it runs on.');
        if (!val('retention')) return fail(box, 'Say how long the data is kept.');
        id = 'PA-' + (A.length + 1);
        A.push({ id, name: val('name'), owner: val('owner'), created: TODAY, createdBy: me(), purpose: val('purpose'), systems: sys,
          info: [...box.querySelectorAll('[name="info"]:checked')].map((x) => x.value), people: val('people') || 'Not stated', retention: val('retention'),
          recipients: val('recipients') ? val('recipients').split(',').map((x) => x.trim()).filter(Boolean) : [], vendors: val('vendors') ? [val('vendors')] : [], transfers: 'Not stated',
          screening: null, dpia: null, history: [[TODAY, me(), 'Logged the activity']] });
      } else return;
      if (onChange) onChange(id, act);
    });
  }

  window.PV = { esc, TODAY, fmt, plural, A, SYSTEMS, GROUP, INFO, OUTCOMES, byId, me, isMember, isStaff, owns, conflictsOf, canDecide, eligible, canSee, visible, status, ST, chip, oneLine, fields, screeningRec, dpiaRec, independence, noteFor, actions, gateNote, history, sysRef, exportHtml, newForm, todo, bind, sysName };
})();
