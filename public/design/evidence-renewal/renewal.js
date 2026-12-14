// Fake data and shared render helpers for the Evidence renewal proposals (#575, part of #548).
// Static prototype: state lives in memory, so Accept, Return and Submit change what you see until reload.
// "Today" is fixed so the dates in the data stay true to the labels.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-14';
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const rel = (n) => n === 0 ? 'today' : n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : `${-n} day${n === -1 ? '' : 's'} ago`;

  const CMS = ['Anna Sjöberg', 'Tomas Wik', 'Mia Karlsson'];
  // Acting people per role (the same as the appbar): System owner, Compliance Manager; Ida Falk holds the Organization Control.
  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', COMPLIANCE_MANAGER: 'Anna Sjöberg' };

  // scope: 'System' | 'Organization'. state: none | open | overdue | awaiting | returned | accepted | paused | ended.
  // due is the original due date and never moves on a return or a resubmission.
  const targets = [
    { id: 't1', scope: 'System', system: 'Customer Portal', control: 'A.8.24 Use of cryptography', owner: 'Marcus Lindqvist', reviewer: 'Anna Sjöberg', mode: 'expiry', due: '2026-12-28', opened: '2026-11-28', state: 'open',
      basis: 'Earliest required expiry of the last accepted set: TLS certificate inventory, expires 28 Dec 2026.', attestOnly: false, history: [
      { when: '2026-11-28', who: 'Renewal job', what: 'Opened the request, 30 days before expiry.' }, { when: '2026-06-02', who: 'Anna Sjöberg', what: 'Accepted Evidence (2 items, 1 required).' }] },
    { id: 't2', scope: 'System', system: 'HR Portal', control: 'A.5.15 Access control', owner: 'Elin Dahl', reviewer: 'Tomas Wik', mode: 'cadence', cadence: 'Quarterly', due: '2026-12-10', opened: '2026-11-10', state: 'overdue',
      basis: 'No expiry on the Evidence: quarterly cadence, first due 10 Sep 2026.', attestOnly: false, history: [
      { when: '2026-12-10', who: 'Renewal job', what: 'Due date passed. The request stays open and visible.' }, { when: '2026-09-12', who: 'Tomas Wik', what: 'Accepted Evidence (1 item).' }] },
    { id: 't3', scope: 'Organization', control: 'A.5.1 Policies for information security', owner: 'Ida Falk', reviewer: 'Anna Sjöberg', mode: 'expiry', due: '2026-12-20', opened: '2026-11-20', state: 'awaiting',
      basis: 'Earliest required expiry of the last accepted set: signed policy, expires 20 Dec 2026.', attestOnly: false, submittedOn: '2026-12-12', submittedBy: 'Ida Falk', revision: 2,
      items: [
        { title: 'Information security policy v4.2 (signed)', url: 'https://docs.example.org/policy/isp-v4.2.pdf', collected: '2026-12-10', expiry: '2027-12-10', req: true },
        { title: 'Management review minutes, Q4', url: 'https://docs.example.org/minutes/mgmt-q4-2026', collected: '2026-12-05', expiry: '', req: false }],
      history: [{ when: '2026-12-12', who: 'Ida Falk', what: 'Resubmitted (revision 2) after a return. Original due date kept.' },
        { when: '2026-12-08', who: 'Anna Sjöberg', what: 'Returned: "The policy link points to a draft. Link the signed version."' },
        { when: '2026-12-05', who: 'Ida Falk', what: 'Submitted (revision 1).' }, { when: '2026-11-20', who: 'Renewal job', what: 'Opened the request, 30 days before expiry.' }] },
    { id: 't4', scope: 'System', system: 'Customer Portal', control: 'A.8.13 Information backup', owner: 'Marcus Lindqvist', reviewer: 'Tomas Wik', mode: 'expiry', due: '2026-12-18', opened: '2026-11-18', state: 'returned',
      basis: 'Earliest required expiry of the last accepted set: restore test report, expires 18 Dec 2026.', attestOnly: false, revision: 1,
      returnReason: 'The restore test report is from March. The Control needs a restore test from the last 12 months. Attach the latest report, or the ticket that shows one is scheduled.', returnedBy: 'Tomas Wik', returnedOn: '2026-12-11',
      items: [{ title: 'Restore test report (March 2026)', url: 'https://docs.example.org/backup/restore-test-2026-03', collected: '2026-03-14', expiry: '2026-12-18', req: true }],
      history: [{ when: '2026-12-11', who: 'Tomas Wik', what: 'Returned with a reason.' }, { when: '2026-12-09', who: 'Marcus Lindqvist', what: 'Submitted (revision 1).' }, { when: '2026-11-18', who: 'Renewal job', what: 'Opened the request.' }] },
    { id: 't5', scope: 'Organization', control: 'A.6.3 Information security awareness and training', owner: 'Ida Falk', reviewer: 'Mia Karlsson', mode: 'expiry', due: '2027-06-30', state: 'accepted', outcome: 'evidence', acceptedOn: '2026-12-01', acceptedBy: 'Mia Karlsson',
      basis: 'Next request opens 30 Jun 2027, 30 days before the earliest required expiry (30 Jul 2027).', attestOnly: false,
      items: [{ title: 'Training completion report, 96% of staff', url: 'https://docs.example.org/training/completion-2026', collected: '2026-11-28', expiry: '2027-07-30', req: true }],
      history: [{ when: '2026-12-01', who: 'Mia Karlsson', what: 'Accepted Evidence (1 item, required).' }] },
    { id: 't6', scope: 'System', system: 'Analytics Sandbox', control: 'A.5.23 Information security for use of cloud services', owner: 'Elin Dahl', reviewer: 'Anna Sjöberg', mode: 'cadence', cadence: 'Half-yearly', due: '2027-05-20', state: 'accepted', outcome: 'attestation', acceptedOn: '2026-11-20', acceptedBy: 'Anna Sjöberg',
      basis: 'No expiry on the Evidence: half-yearly cadence. Accepted 8 days late, so the next request is the next future date.', attestOnly: true,
      attest: { text: 'Checked the cloud provider settings and the shared responsibility matrix; no changes since the last review.', on: '2026-11-18' },
      history: [{ when: '2026-11-20', who: 'Anna Sjöberg', what: 'Accepted owner attestation.' }] },
    { id: 't7', scope: 'System', system: 'Legacy ERP', control: 'A.8.9 Configuration management', owner: 'Marcus Lindqvist', reviewer: 'Tomas Wik', mode: 'expiry', due: '2026-12-30', state: 'paused',
      reason: 'The System closed on 1 Dec 2026. If it reopens, this same request resumes with its original due date, 30 Dec 2026.', attestOnly: false,
      history: [{ when: '2026-12-01', who: 'System', what: 'Paused: the System closed.' }, { when: '2026-11-30', who: 'Renewal job', what: 'Opened the request.' }] },
    { id: 't8', scope: 'Organization', control: 'A.5.30 ICT readiness for business continuity', owner: 'Ida Falk', reviewer: 'Anna Sjöberg', mode: 'cadence', cadence: 'Yearly', state: 'ended',
      reason: 'Renewal disabled by Anna Sjöberg on 2 Dec 2026: covered by the continuity Check-up programme. The open request ended; its history is kept.', attestOnly: false,
      history: [{ when: '2026-12-02', who: 'Anna Sjöberg', what: 'Disabled renewal and ended the open request.' }, { when: '2026-10-01', who: 'Renewal job', what: 'Opened the request.' }] },
    { id: 't10', scope: 'System', system: 'Data Warehouse', control: 'A.5.23 Information security for use of cloud services', owner: 'Elin Dahl', reviewer: 'Anna Sjöberg', mode: 'cadence', cadence: 'Half-yearly', due: '2026-12-22', opened: '2026-11-22', state: 'awaiting',
      basis: 'No expiry on the Evidence: half-yearly cadence, first due 22 Jun 2026.', attestOnly: true, submittedOn: '2026-12-13', submittedBy: 'Elin Dahl', revision: 1,
      attest: { text: 'Reviewed the cloud provider contract and the data location settings; both unchanged and inside the approved regions.', on: '2026-12-13' }, items: [],
      history: [{ when: '2026-12-13', who: 'Elin Dahl', what: 'Submitted an attestation alone (revision 1).' }, { when: '2026-11-22', who: 'Renewal job', what: 'Opened the request.' }] },
    { id: 't11', scope: 'System', system: 'Billing Service', control: 'A.8.24 Use of cryptography', owner: 'Marcus Lindqvist', reviewer: '', mode: 'expiry', state: 'none', attestOnly: false, history: [] },
  ];
  const byId = (id) => targets.find((t) => t.id === id);
  const name = (t) => t.scope === 'System' ? `${t.system} · ${t.control}` : `${t.control} (Organization)`;
  const short = (t) => t.control.split(' ')[0];

  // Inherited coverage: the dependent sees freshness from the source, never the source's restricted Evidence.
  const inherited = [
    { system: 'Customer Portal', control: 'A.5.1 Policies for information security', kind: 'Full', source: 'Organization', fresh: 'awaiting', due: '2026-12-20', from: 't3' },
    { system: 'Customer Portal', control: 'A.6.3 Information security awareness and training', kind: 'Full', source: 'Organization', fresh: 'current', until: '2027-07-30', from: 't5' },
    { system: 'Customer Portal', control: 'A.8.16 Monitoring activities', kind: 'Full', source: 'Provider: Central Logging Platform', fresh: 'current', until: '2027-03-15' },
    { system: 'Customer Portal', control: 'A.5.23 Information security for use of cloud services', kind: 'Shared', source: 'Organization', fresh: 'own', own: 't6' },
  ];

  // Chips
  const stateChip = (t) => {
    const s = t.state;
    if (s === 'overdue') return `<span class="chip danger">Overdue ${-days(t.due)} days</span>`;
    if (s === 'open') return days(t.due) <= 30 ? '<span class="chip warn">Due soon</span>' : '<span class="chip">Open</span>';
    if (s === 'awaiting') return '<span class="chip done">Awaiting review</span>';
    if (s === 'returned') return '<span class="chip warn">Returned</span>';
    if (s === 'accepted') return outcomeChip(t);
    if (s === 'paused') return '<span class="chip paused" title="Will resume with the same request and due date">Paused</span>';
    if (s === 'ended') return '<span class="chip ended" title="Renewal was disabled; this request is over">Ended</span>';
    return '<span class="chip plain">Not enabled</span>';
  };
  const outcomeChip = (t) => t.outcome === 'attestation'
    ? '<span class="chip out-at" title="The owner stated what they checked and when. No Evidence record was added.">Accepted owner attestation</span>'
    : '<span class="chip out-ev" title="Evidence was added to the target.">Accepted Evidence</span>';
  const scopeTag = (t) => `<span class="scope ${t.scope === 'Organization' ? 'org' : ''}">${t.scope === 'Organization' ? 'Organization Control Implementation' : 'System Control Assessment'}</span>`;

  // The freshness signal, as shown on the System Controls tab and the Organization Control page.
  function freshness(t) {
    if (!t || t.state === 'none') return '<span class="fresh"><span class="chip plain">Not tracked</span></span>';
    const s = t.state, d = t.due ? days(t.due) : 0;
    if (s === 'accepted') return `<span class="fresh">${outcomeChip(t)}<small>Current. Next request opens ${fmt(t.due)}</small></span>`;
    if (s === 'overdue') return `<span class="fresh">${stateChip(t)}<small>Was due ${fmt(t.due)}</small></span>`;
    if (s === 'awaiting') return `<span class="fresh">${stateChip(t)}<small>Original due date ${fmt(t.due)}</small></span>`;
    if (s === 'returned') return `<span class="fresh">${stateChip(t)}<small>Due ${fmt(t.due)} (${rel(d)}), unchanged</small></span>`;
    if (s === 'paused') return `<span class="fresh">${stateChip(t)}<small>Resumes with due ${fmt(t.due)}</small></span>`;
    if (s === 'ended') return `<span class="fresh">${stateChip(t)}<small>Renewal disabled</small></span>`;
    return `<span class="fresh">${stateChip(t)}<small>Due ${fmt(t.due)} (${rel(d)})</small></span>`;
  }
  function inheritedFresh(r) {
    let body;
    if (r.fresh === 'current') body = `<span class="chip success">Current</span><small>Source renewal valid until ${fmt(r.until)}</small>`;
    else if (r.fresh === 'awaiting') body = `<span class="chip done">Renewal under review at the source</span><small>Original due date ${fmt(r.due)}</small>`;
    else { const o = byId(r.own); body = `${stateChip(o)}<small>This System's own renewal (Shared inheritance)</small>`; }
    return `<span class="fresh src">${body}</span>`;
  }

  // Forms
  function setupForm(t) {
    const on = t.state !== 'none';
    const cad = t.mode === 'cadence';
    return `<form class="fm" data-form="setup" data-id="${t.id}" onsubmit="return false">
      <label class="chk"><input type="checkbox" data-f="enable" ${on ? 'checked' : ''}><span>Enable renewal for this ${t.scope === 'System' ? 'System Control Assessment' : 'Organization Control Implementation'}<small>${t.scope === 'System' ? `The System owner, ${esc(t.owner)}, submits.` : `The Control Owner, ${esc(t.owner)}, submits.`} Any target can be opted in; there is no limit.</small></span></label>
      <div data-show="on" class="${on ? '' : 'hide'}" style="display:grid;gap:12px">
        <label class="f">Compliance Manager reviewer
          <select data-f="reviewer"><option value="">Choose a reviewer</option>${CMS.map((c) => `<option ${c === t.reviewer ? 'selected' : ''}>${esc(c)}</option>`).join('')}</select>
          <span class="muted-s" style="font-weight:400">Only Compliance Managers who are not ${esc(t.owner)} or a submitter are listed. If the reviewer stops being eligible, a reassignment task goes to the Compliance Managers.</span></label>
        <fieldset><legend>Schedule</legend>
          <label class="chk"><input type="radio" name="mode-${t.id}" data-f="mode" value="expiry" ${cad ? '' : 'checked'}><span>Expiry-driven<small>Opens 30 calendar days before the earliest required expiry, which is the due date. An explicit expiry overrides the Control's validity period.</small></span></label>
          <label class="chk"><input type="radio" name="mode-${t.id}" data-f="mode" value="cadence" ${cad ? 'checked' : ''}><span>Cadence<small>For Evidence with no expiry. Needs a cadence and a first due date.</small></span></label>
          <div class="two">
            <label class="f" data-show="cad" style="${cad ? '' : 'display:none'}">Cadence <select data-f="cadence">${['Monthly', 'Quarterly', 'Half-yearly', 'Yearly'].map((c) => `<option ${c === t.cadence ? 'selected' : ''}>${c}</option>`).join('')}</select></label>
            <label class="f">First due date <input type="date" data-f="first" value="${t.due || ''}"></label>
          </div>
          <p class="muted-s">The first due date applies until a set of Evidence has been accepted. After that the accepted set decides, or the cadence.</p>
        </fieldset>
        <label class="chk"><input type="checkbox" data-f="attest" ${t.attestOnly ? 'checked' : ''}><span>Allow an attestation alone<small>Off by default: a submission needs an Evidence reference. When on, the owner can submit what they checked and when, with no Evidence. It is reviewed the same way and shown as its own outcome.</small></span></label>
      </div>
      <div data-show="off" class="${on ? 'hide' : ''} note">Renewal is not enabled. No requests are created for this target.</div>
      <label class="f ${on ? '' : 'hide'}" data-show="disable">Reason for disabling (recorded, and ends any open request) <input type="text" data-f="why" placeholder="For example: covered by another process"></label>
      <div class="actions"><button class="btn primary" type="button" data-act="save-setup" data-id="${t.id}">Save setup</button></div>
    </form>`;
  }

  function itemRow(it, i) {
    return `<div class="item"><div><div class="t">${esc(it.title)}</div><div class="s">${esc(it.url)}<br>Collected ${fmt(it.collected)} · ${it.expiry ? `Expires ${fmt(it.expiry)}` : 'No expiry'}</div></div></div>`;
  }
  function submitForm(t) {
    const prior = t.items || [];
    return `<div class="fm" data-form="submit" data-id="${t.id}">
      ${t.state === 'returned' ? `<div class="note warn"><b>Returned by ${esc(t.returnedBy)} on ${fmt(t.returnedOn)}.</b> ${esc(t.returnReason)}</div>` : ''}
      <div class="note">${t.state === 'overdue' ? `<b>Overdue.</b> It was due ${fmt(t.due)}. The request stays open; submit when ready.` : `Due <b>${fmt(t.due)}</b> (${rel(days(t.due))}). ${t.state === 'returned' ? 'Resubmitting keeps this request and its original due date.' : ''}`}</div>
      <fieldset><legend>Evidence references</legend>
        ${prior.length ? `<div class="items">${prior.map(itemRow).join('')}</div><p class="muted-s">Revision ${t.revision} stays on record. Your next submission is revision ${t.revision + 1}.</p>` : ''}
        <label class="f">Link to the Evidence <input type="url" data-f="link" placeholder="https://"></label>
        <div class="two"><label class="f">Title <input type="text" data-f="title" placeholder="What it is"></label>
          <label class="f">Collected on <input type="date" data-f="collected" value="2026-12-14"></label>
          <label class="f">Expires on (optional) <input type="date" data-f="expiry"></label></div>
        <p class="muted-s">For an Organization target, a stable versioned link and the collection details are enough. The reviewer marks each item required or optional.</p>
      </fieldset>
      ${t.attestOnly ? `<fieldset><legend>Or an attestation alone</legend>
        <label class="f">What did you check? <textarea data-f="att-text" placeholder="For example: reviewed the access list against HR leavers, no leavers had access"></textarea></label>
        <label class="f">Checked on <input type="date" data-f="att-on" value="2026-12-14"></label>
        <p class="muted-s">Attestation alone is enabled on this target. It is reviewed like Evidence but accepted as an owner attestation, not as Evidence.</p></fieldset>`
      : `<p class="note">Attestation alone is not enabled on this target, so an Evidence reference is required.</p>`}
      <div class="actions"><button class="btn primary" type="button" data-act="submit" data-id="${t.id}">${t.state === 'returned' ? 'Resubmit for review' : 'Submit for review'}</button></div>
    </div>`;
  }

  // The reviewer's view of the exact submitted revision
  function reviewPanel(t, canReview) {
    const att = t.attest && !(t.items || []).length;
    const items = t.items || [];
    const conflict = !canReview;
    const required = items.filter((i) => i.req && i.expiry).map((i) => i.expiry).sort();
    const next = att ? null : (required[0] ? new Date(Date.parse(required[0]) - 30 * 864e5).toISOString().slice(0, 10) : null);
    return `<div class="fm" data-form="review" data-id="${t.id}">
      <div class="revhead"><h3>Submitted revision ${t.revision}</h3>
        <p class="muted-s">Submitted by ${esc(t.submittedBy)} on ${fmt(t.submittedOn)}. This is the exact revision you accept or return; a later one never changes it.</p></div>
      <div class="note ${t.due ? '' : ''}">Original due date <b>${fmt(t.due)}</b> (${rel(days(t.due))}). It stays the same whatever you decide to return.</div>
      ${att ? `<div class="att"><b>Attestation alone, no Evidence attached</b><span>${esc(t.attest.text)}</span><span class="muted-s">Checked on ${fmt(t.attest.on)} by ${esc(t.submittedBy)}</span></div>`
        : `<div class="items">${items.map((it, i) => `<div class="item"><div><div class="t">${esc(it.title)}</div><div class="s">${esc(it.url)}<br>Collected ${fmt(it.collected)} · ${it.expiry ? `Expires ${fmt(it.expiry)}` : 'No expiry'}</div></div>
          <div class="seg" role="group" aria-label="Item ${i + 1}: required or optional"><button type="button" data-act="req" data-id="${t.id}" data-i="${i}" data-v="1" aria-pressed="${!!it.req}" ${conflict ? 'disabled' : ''}>Required</button><button type="button" data-act="req" data-id="${t.id}" data-i="${i}" data-v="0" aria-pressed="${!it.req}" ${conflict ? 'disabled' : ''}>Optional</button></div></div>`).join('')}</div>
        <p class="muted-s">${next ? `Required items set the next due date: the earliest required expiry, so the next request would open ${fmt(next)}. Optional references do not drive renewal.` : 'No required item has an expiry, so the cadence decides the next request.'}</p>`}
      ${conflict ? `<div class="note warn"><b>You cannot review this.</b> Only the named Compliance Manager reviewer, ${esc(t.reviewer)}, can accept or return it, and never the owner or the submitter.</div>` : `
      <label class="f">Reason (required to return, optional to accept) <textarea data-f="reason" placeholder="Say what is missing or why it is fine"></textarea></label>
      <div class="actions">
        <button class="btn primary" type="button" data-act="accept" data-id="${t.id}">${att ? 'Accept owner attestation' : 'Accept Evidence'}</button>
        <button class="btn bad" type="button" data-act="return" data-id="${t.id}">Return with reason</button></div>
      <p class="muted-s">${att ? 'Accepting records an owner attestation. No Evidence is added to the target.' : 'Accepting adds the required items to the target as Evidence, so the Controls UI shows them.'} Neither changes the effective Control status or Requirement scoring.</p>`}
    </div>`;
  }

  function historyList(t) {
    return t.history && t.history.length ? `<ul class="hist">${t.history.map((h) => `<li><b>${fmt(h.when)}</b> · ${esc(h.who)}: ${esc(h.what)}</li>`).join('')}</ul>` : '<p class="muted-s">No history yet.</p>';
  }
  // Accepted, paused or ended: the record
  function recordPanel(t) {
    if (t.state === 'accepted') return `<div class="fm"><div class="note ok"><b>${t.outcome === 'attestation' ? 'Accepted owner attestation' : 'Accepted Evidence'}</b> by ${esc(t.acceptedBy)} on ${fmt(t.acceptedOn)}.</div>
      ${t.outcome === 'attestation' ? `<div class="att"><b>What the owner checked</b><span>${esc(t.attest.text)}</span><span class="muted-s">Checked on ${fmt(t.attest.on)}. Not Evidence: no record was added to the target.</span></div>` : `<div class="items">${(t.items || []).map(itemRow).join('')}</div><p class="muted-s">Added to the target as Evidence.</p>`}
      <p class="muted-s">${esc(t.basis)}</p></div>`;
    if (t.state === 'paused') return `<div class="fm"><div class="note"><b>Paused.</b> ${esc(t.reason)}</div><p class="muted-s">Paused is temporary: nothing is asked of the owner, and no new request is made. History is kept.</p></div>`;
    if (t.state === 'ended') return `<div class="fm"><div class="note"><b>Ended.</b> ${esc(t.reason)}</div><p class="muted-s">Ended is final for this request. Enabling renewal again starts a new one.</p></div>`;
    return '';
  }

  // My tasks rows for one person
  function myTasks(who) {
    const rows = [];
    const sub = (t, kind, text) => rows.push({ t, kind, text });
    targets.forEach((t) => {
      if (who === 'sysowner' && t.scope === 'System' && t.owner === 'Marcus Lindqvist') {
        if (t.state === 'open' || t.state === 'overdue') sub(t, 'Renew', `Submit Evidence for ${short(t)} on ${t.system}`);
        if (t.state === 'returned') sub(t, 'Returned', `Resubmit ${short(t)} on ${t.system}`);
        if (t.state === 'awaiting') sub(t, 'Waiting', `${short(t)} on ${t.system}`);
      }
      if (who === 'ctlowner' && t.scope === 'Organization' && t.owner === 'Ida Falk') {
        if (t.state === 'open' || t.state === 'overdue') sub(t, 'Renew', `Submit Evidence for ${short(t)}`);
        if (t.state === 'returned') sub(t, 'Returned', `Resubmit ${short(t)}`);
        if (t.state === 'awaiting') sub(t, 'Waiting', `${short(t)} is with the reviewer`);
      }
      if (who === 'cm' && t.reviewer === 'Anna Sjöberg' && t.state === 'awaiting') sub(t, 'Review', `Review ${short(t)} ${t.scope === 'System' ? 'on ' + t.system : '(Organization)'}`);
    });
    if (who === 'cm') rows.push({ t: { due: '', state: 'reassign', scope: 'System' }, kind: 'Reassign', text: 'Reassign the reviewer for A.8.9 on Legacy ERP: Tomas Wik is on leave', extra: '<span class="chip warn">No eligible reviewer</span>' });
    if (who === 'cm') rows.push({ t: { due: '', state: 'missing', scope: 'Organization' }, kind: 'Flag', text: 'A.8.24 on Billing Service has renewal enabled but no System owner', extra: '<span class="chip danger">Missing ownership</span>' });
    return rows;
  }
  function myTasksHtml(who) {
    const rows = myTasks(who);
    if (!rows.length) return `<div class="done-state">${Kit.CHECK}<h3>Nothing to renew</h3><p>No Evidence renewals are waiting on you.</p></div>`;
    return `<ul class="rl">${rows.map((r) => {
      const t = r.t;
      const right = r.extra || (r.kind === 'Waiting' || r.kind === 'Review'
        ? `<span class="chip done">Awaiting review</span><small class="muted-s">Original due ${fmt(t.due)}</small>`
        : `${stateChip(t)}<small class="muted-s">Due ${fmt(t.due)}</small>`);
      return `<li${r.t.id ? ` class="pick" data-open="${r.t.id}"` : ''}><div><div class="scope">${esc(r.kind)} · Evidence renewal</div><div class="t">${esc(r.text)}</div></div><div class="side">${right}</div></li>`;
    }).join('')}</ul>`;
  }

  // System page, Controls tab (Customer Portal)
  function controlsTab() {
    const own = [byId('t1'), byId('t4')];
    const rowOwn = (t) => `<tr class="pick" data-open="${t.id}" tabindex="0"><td><b>${esc(t.control)}</b><br><span class="muted-s">Own Assessment</span></td><td><span class="chip success">Fulfilled</span></td><td>${freshness(t)}</td></tr>`;
    const rowInh = (r) => `<tr><td><b>${esc(r.control)}</b><br><span class="muted-s">${r.kind} inheritance from ${esc(r.source)}</span></td><td><span class="chip success">${r.kind === 'Full' ? 'Fulfilled (inherited)' : 'Fulfilled'}</span></td><td>${inheritedFresh(r)}</td></tr>`;
    return `<div class="tbw"><table class="tb"><thead><tr><th>Control</th><th>Effective status</th><th>Evidence freshness</th></tr></thead><tbody>
      ${own.map(rowOwn).join('')}${inherited.map(rowInh).join('')}
      <tr><td><b>A.8.9 Configuration management</b><br><span class="muted-s">Own Assessment</span></td><td><span class="chip warn">In Progress</span></td><td><span class="fresh"><span class="chip plain">Not tracked</span></span></td></tr></tbody></table></div>
      <p class="muted-s" style="padding:10px 14px">Freshness is a signal beside the status. It never changes the effective status or Requirement scoring.</p>`;
  }
  // Inherited-coverage explanation
  function inheritedNote() {
    return `<div class="note"><b>Fully inherited coverage.</b> This System does not renew Evidence itself: the request is made to the real source (the Organization or the Provider). You see whether it is current, due or under review. The source's Evidence and its links stay hidden unless your own permissions on the source record allow them. For Shared inheritance, this System's own request stays visible too.</div>`;
  }
  // Organization Control page card
  function orgCard(t) {
    return `<div class="card-b" style="display:grid;gap:12px">
      <div class="row"><div class="grow"><b>${esc(t.control)}</b><br><span class="muted-s">Control Owner ${esc(t.owner)} · Reviewer ${esc(t.reviewer)}</span></div>${freshness(t)}</div>
      <div class="kv"><dt>Schedule</dt><dd>${t.mode === 'cadence' ? `${esc(t.cadence)} cadence` : 'Expiry-driven, opens 30 days before expiry'}</dd>
        <dt>Due</dt><dd>${fmt(t.due)}</dd><dt>Attestation alone</dt><dd>${t.attestOnly ? 'Allowed' : 'Not allowed: an Evidence reference is required'}</dd></div></div>`;
  }

  // Behaviour shared by the pages. Wires clicks inside root; onChange(t) is called after a state change so the page re-renders.
  function bind(root, onChange) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const t = byId(b.dataset.id), form = b.closest('[data-form]') || root;
      const val = (f) => { const el = form.querySelector(`[data-f="${f}"]`); return el ? el.value.trim() : ''; };
      const a = b.dataset.act;
      if (a === 'req') { t.items[+b.dataset.i].req = b.dataset.v === '1'; onChange(t, a); }
      else if (a === 'accept') {
        const att = t.attest && !(t.items || []).length;
        if (!att && !(t.items || []).some((i) => i.req)) { Kit.toast('Mark at least one item required, or return it.'); return; }
        const reason = val('reason');
        t.history.unshift({ when: TODAY, who: t.reviewer, what: att ? 'Accepted owner attestation.' : 'Accepted Evidence.' + (reason ? ` "${reason}"` : '') });
        Object.assign(t, { state: 'accepted', outcome: att ? 'attestation' : 'evidence', acceptedOn: TODAY, acceptedBy: t.reviewer });
        Kit.toast(att ? 'Accepted as an owner attestation. No Evidence was added.' : 'Accepted as Evidence. It is now on the target.'); onChange(t, a);
      } else if (a === 'return') {
        const reason = val('reason');
        if (!reason) { Kit.toast('A reason is required to return a submission.'); form.querySelector('[data-f="reason"]').focus(); return; }
        t.history.unshift({ when: TODAY, who: t.reviewer, what: `Returned: "${reason}"` });
        Object.assign(t, { state: 'returned', returnReason: reason, returnedBy: t.reviewer, returnedOn: TODAY });
        Kit.toast('Returned with your reason. The original due date is kept.'); onChange(t, a);
      } else if (a === 'submit') {
        const link = val('link'), text = val('att-text');
        if (!link && !(t.attestOnly && text)) { Kit.toast(t.attestOnly ? 'Add an Evidence reference, or say what you checked.' : 'Add an Evidence reference. Attestation alone is not enabled here.'); return; }
        t.revision = (t.revision || 0) + 1;
        if (link) t.items = (t.items || []).filter((i) => i.url !== link).concat([{ title: val('title') || 'New Evidence reference', url: link, collected: val('collected'), expiry: val('expiry'), req: true }]);
        else { t.attest = { text, on: val('att-on') || TODAY }; t.items = []; }
        t.state = 'awaiting'; t.submittedOn = TODAY; t.submittedBy = t.owner;
        t.history.unshift({ when: TODAY, who: t.owner, what: `Submitted (revision ${t.revision}).${t.due ? ' Original due date kept.' : ''}` });
        Kit.toast(`Submitted. Awaiting review, original due date ${fmt(t.due)}.`); onChange(t, a);
      } else if (a === 'save-setup') {
        const on = form.querySelector('[data-f="enable"]').checked;
        if (!on) {
          if (t.state !== 'none' && !val('why')) { Kit.toast('Give a reason for disabling renewal.'); return; }
          if (t.state !== 'none') { t.history.unshift({ when: TODAY, who: WHO.COMPLIANCE_MANAGER, what: `Disabled renewal: ${val('why')}` }); t.reason = `Renewal disabled by ${WHO.COMPLIANCE_MANAGER} on ${fmt(TODAY)}: ${val('why')}.`; t.state = 'ended'; }
        } else {
          if (!val('reviewer')) { Kit.toast('Name a Compliance Manager reviewer first.'); return; }
          const mode = form.querySelector('[data-f="mode"]:checked').value;
          if (!val('first') && !(t.state !== 'none' && t.state !== 'ended' && t.due)) { Kit.toast(mode === 'cadence' ? 'A cadence needs a first due date.' : 'Set a first due date: no Evidence has been accepted yet.'); return; }
          Object.assign(t, { reviewer: val('reviewer'), mode, cadence: val('cadence') || t.cadence, attestOnly: form.querySelector('[data-f="attest"]').checked });
          if (val('first')) t.due = val('first');
          if (t.state === 'none' || t.state === 'ended') { t.state = 'open'; t.opened = TODAY; t.history.unshift({ when: TODAY, who: WHO.COMPLIANCE_MANAGER, what: 'Enabled renewal and named the reviewer.' }); }
        }
        Kit.toast('Setup saved.'); onChange(t, a);
      }
    });
    root.addEventListener('change', (e) => {
      const form = e.target.closest('[data-form="setup"]'); if (!form) return;
      const on = form.querySelector('[data-f="enable"]').checked;
      form.querySelector('[data-show="on"]').classList.toggle('hide', !on);
      form.querySelector('[data-show="off"]').classList.toggle('hide', on);
      const t = byId(form.dataset.id);
      form.querySelector('[data-show="disable"]').classList.toggle('hide', on || t.state === 'none');
      const mode = form.querySelector('[data-f="mode"]:checked');
      form.querySelector('[data-show="cad"]').style.display = mode && mode.value === 'cadence' ? '' : 'none';
    });
  }

  window.Renewal = { esc, TODAY, days, fmt, rel, CMS, WHO, targets, byId, name, short, inherited, stateChip, outcomeChip, scopeTag, freshness, inheritedFresh,
    setupForm, submitForm, reviewPanel, recordPanel, historyList, myTasks, myTasksHtml, controlsTab, inheritedNote, orgCard, bind };
})();
