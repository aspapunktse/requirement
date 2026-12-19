// Fixtures and shared rendering for the Regulatory Change proposals (#629, part of #553). Static: nothing is saved, state lives
// in this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "Regulatory Change" is the working name of the record (the term is settled on #553's slice 1). It is entered by hand against one
// Framework already loaded; it has an official source link, publication and effective dates, an owner and an action deadline.
// Rules shown here (product owner, #553): the affected Framework's Framework Owner or a Compliance Manager decides Applies or
// Not applicable with a reason and owns the response; Not applicable closes it; Applies closes when the revised Framework version
// is published through the existing publication workflow. The impact preview compares the published version with the draft.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');
  const rel = (n) => n === 0 ? 'today' : n > 0 ? 'in ' + plural(n, 'day') : plural(-n, 'day') + ' ago';
  const PEOPLE = ['Anna Sjöberg', 'Johan Berg', 'Sara Ek', 'Lena Holm', 'Marcus Lindqvist', 'Eva Nyström'];
  const CM = 'Anna Sjöberg';

  // Frameworks already loaded. A Framework has at most one Framework Owner (may be none) and a published version; a draft version
  // is invisible to Systems until it is published.
  const FW = [
    { id: 'iso', name: 'ISO 27001:2022', owner: 'Johan Berg', pub: 'v3.2', pubOn: '2026-11-20', draft: 'v3.3', group: 'Base review step', base: true },
    { id: 'ccm', name: 'CSA CCM 4', owner: 'Sara Ek', pub: 'v1.4', pubOn: '2026-03-12', draft: 'v1.5', group: 'Cloud Review Group' },
    { id: 'nis', name: 'Cybersäkerhetslagen', owner: null, pub: 'v2.0', pubOn: '2026-06-30', draft: null, group: 'Regulatory Review Group' },
  ];
  const fw = (id) => FW.find((f) => f.id === id);

  // Impact fixtures. `diff` rows compare the published version with the draft; `ctl`, `sys`, `bnd`, `grp` are what the change reaches
  // through existing mapping and scope rules.
  const IMP = {
    'RC-1': {
      diff: [
        ['Requirement', 'added', '4.1', 'Determine whether climate change is a relevant issue (new note to 4.1)'],
        ['Requirement', 'revised', '4.2', 'Interested parties: add climate-related requirements to the list'],
        ['Control Mapping', 'added', '4.1 → A.5.4', 'Management responsibilities'],
        ['Control Mapping', 'revised', '4.2 → A.5.31', 'Legal, statutory, regulatory and contractual requirements (note text only)'],
      ],
      ctl: [['A.5.4', 'Management responsibilities'], ['A.5.31', 'Legal, statutory, regulatory and contractual requirements']],
      sys: [['Kundportalen', 'Betalningstjänster'], ['Ärendesystem', '—'], ['HR-portalen', '—'], ['Dataplattform', 'Betalningstjänster'], ['Betalplattform', 'Betalningstjänster']],
      bnd: ['Betalningstjänster'], grp: ['Base review step'],
    },
    'RC-2': {
      diff: [
        ['Requirement', 'added', 'AIS-05', 'Automated application security testing in the pipeline'],
        ['Requirement', 'added', 'LOG-14', 'Retention of audit logs for tenant-level actions'],
        ['Requirement', 'revised', 'IAM-09', 'Segregation of duties: add privileged-access review cadence'],
        ['Requirement', 'removed', 'DSP-03', 'Data inventory (merged into DSP-01)'],
        ['Control Mapping', 'added', 'AIS-05 → A.8.29', 'Security testing in development and acceptance'],
        ['Control Mapping', 'added', 'LOG-14 → A.8.15', 'Logging'],
        ['Control Mapping', 'revised', 'IAM-09 → A.5.3', 'Segregation of duties (now also A.8.2)'],
        ['Control Mapping', 'removed', 'DSP-03 → A.5.9', 'Inventory of information and other associated assets'],
      ],
      ctl: [['A.8.29', 'Security testing in development and acceptance'], ['A.8.15', 'Logging'], ['A.5.3', 'Segregation of duties'], ['A.8.2', 'Privileged access rights'], ['A.5.9', 'Inventory of information and other associated assets']],
      sys: [['Betalplattform', 'Betalningstjänster'], ['Dataplattform', 'Betalningstjänster'], ['Kundportalen', 'Betalningstjänster'], ['Integrationsnav', '—']],
      bnd: ['Betalningstjänster'], grp: ['Cloud Review Group', 'Base review step'],
    },
    'RC-3': { diff: [], ctl: [], sys: [], bnd: [], grp: [] },
    'RC-4': {
      diff: [['Requirement', 'revised', 'GRC-01', 'Wording only: "shall" replaces "should"']],
      ctl: [], sys: [], bnd: [], grp: [],
    },
    'RC-5': {
      diff: [['Requirement', 'revised', 'A.8.9', 'Corrected title: Configuration management'], ['Control Mapping', 'revised', 'A.8.9 → CM-2', 'Mapping note corrected']],
      ctl: [['A.8.9', 'Configuration management']], sys: [['Betalplattform', 'Betalningstjänster'], ['Dataplattform', 'Betalningstjänster']], bnd: ['Betalningstjänster'], grp: ['Base review step'],
    },
    'RC-6': {
      diff: [
        ['Requirement', 'added', 'A.5.7a', 'Threat intelligence: attribute "detective" added to the guidance'],
        ['Control Mapping', 'revised', 'A.5.7 → A.5.7', 'Attributes refreshed'],
      ],
      ctl: [['A.5.7', 'Threat intelligence']],
      sys: [['Kundportalen', 'Betalningstjänster'], ['Betalplattform', 'Betalningstjänster'], ['Dataplattform', 'Betalningstjänster'], ['Ärendesystem', '—'], ['HR-portalen', '—'], ['Integrationsnav', '—']],
      bnd: ['Betalningstjänster'], grp: ['Base review step'],
    },
  };
  IMP['RC-3'].note = 'No draft version of Cybersäkerhetslagen exists yet, so there is nothing to compare.';

  // st: new (needs a decision) | applies (decided, closes on publication) | na (closed, Not applicable) | done (closed, published)
  const C = [
    { id: 'RC-1', fw: 'iso', title: 'Amendment 1:2024 on climate change considerations', url: 'https://example.org/iso/amd1', published: '2024-02-23', effective: '2024-02-23', owner: 'Johan Berg', deadline: '2027-01-29', st: 'new', by: CM, logged: '2026-12-15',
      hist: [['2026-12-15', CM, 'Logged the change', 'Source link, dates and Framework Owner set; action deadline 29 Jan 2027.']] },
    { id: 'RC-2', fw: 'ccm', title: 'CCM v4.1 release', url: 'https://example.org/csa/ccm-v4-1', published: '2026-10-30', effective: '2026-12-01', owner: 'Sara Ek', deadline: '2027-01-15', st: 'applies', by: 'Sara Ek', decidedOn: '2026-12-02', reason: 'Four of our Systems on the payment platform are in the CSA CCM scope, and the new logging and pipeline testing controls apply to them.', logged: '2026-11-28',
      hist: [['2026-11-28', CM, 'Logged the change', 'Source link and dates entered.'], ['2026-12-02', 'Sara Ek', 'Decided: Applies', 'Response owned by Sara Ek, deadline 15 Jan 2027. Draft v1.5 is being prepared.']] },
    { id: 'RC-3', fw: 'nis', title: 'Guidance on incident reporting thresholds', url: 'https://example.org/msb/vagledning', published: '2026-09-15', effective: '2026-10-01', owner: CM, deadline: '2026-12-10', st: 'new', by: CM, logged: '2026-10-05',
      hist: [['2026-10-05', CM, 'Logged the change', 'The Framework has no Framework Owner, so a Compliance Manager owns the response.']] },
    { id: 'RC-4', fw: 'ccm', title: 'CCM v4.0.12 errata (wording)', url: 'https://example.org/csa/ccm-errata', published: '2026-10-10', effective: '2026-10-10', owner: 'Sara Ek', deadline: '2026-11-20', st: 'na', by: 'Sara Ek', decidedOn: '2026-11-05', reason: 'Wording only; no Requirement or Control Mapping changes meaning, so nothing to publish.', logged: '2026-10-28',
      hist: [['2026-10-28', CM, 'Logged the change', ''], ['2026-11-05', 'Sara Ek', 'Decided: Not applicable', 'Closed with a reason.']] },
    { id: 'RC-5', fw: 'iso', title: 'Corrigendum on Annex A wording', url: 'https://example.org/iso/cor', published: '2026-09-01', effective: '2026-09-01', owner: 'Johan Berg', deadline: '2026-11-30', st: 'done', by: 'Johan Berg', decidedOn: '2026-10-02', reason: 'Corrects a control title that our Statement of Applicability quotes.', closedOn: '2026-11-20', closedVersion: 'v3.2', logged: '2026-09-18',
      hist: [['2026-09-18', CM, 'Logged the change', ''], ['2026-10-02', 'Johan Berg', 'Decided: Applies', 'Deadline 30 Nov 2026.'], ['2026-11-20', 'Default Admin', 'Closed on publication', 'ISO 27001:2022 v3.2 was published through the publication workflow.']] },
    { id: 'RC-6', fw: 'iso', title: 'ISO/IEC 27002:2022 Amd 1 attribute updates', url: 'https://example.org/iso/27002-amd1', published: '2026-11-12', effective: '2026-12-01', owner: CM, deadline: '2026-12-23', st: 'applies', by: CM, decidedOn: '2026-12-10', reason: 'The attributes feed our Control Library filters, and every System sees them.', logged: '2026-11-30',
      hist: [['2026-11-30', CM, 'Logged the change', ''], ['2026-12-10', CM, 'Decided: Applies', 'Response owned by Anna Sjöberg, deadline 23 Dec 2026. Shares draft v3.3 with RC-1.']] },
  ];
  const byId = (id) => C.find((c) => c.id === id);
  const me = () => Appbar.role().person;
  const role = () => Appbar.role().key;
  const isCM = () => role() === 'COMPLIANCE_MANAGER';
  const canDecide = (c) => isCM() || (!!fw(c.fw).owner && fw(c.fw).owner === me());
  const isOpen = (c) => c.st === 'new' || c.st === 'applies';
  const dueIn = (c) => days(c.deadline);
  const overdue = (c) => isOpen(c) && dueIn(c) < 0;
  const soon = (c) => isOpen(c) && dueIn(c) >= 0 && dueIn(c) <= 14;
  const imp = (c) => IMP[c.id] || { diff: [], ctl: [], sys: [], bnd: [], grp: [] };
  const counts = (c) => {
    const d = imp(c).diff, n = (t, k) => d.filter((r) => r[0] === t && r[1] === k).length;
    return { reqA: n('Requirement', 'added'), reqR: n('Requirement', 'removed'), reqV: n('Requirement', 'revised'), mapA: n('Control Mapping', 'added'), mapR: n('Control Mapping', 'removed'), mapV: n('Control Mapping', 'revised'), total: d.length };
  };

  const stateChip = (c) => {
    if (c.st === 'na') return '<span class="chip na">Not applicable &middot; closed</span>';
    if (c.st === 'done') return '<span class="chip frozen">Closed on publication</span>';
    if (overdue(c)) return '<span class="chip over">Overdue</span>';
    if (c.st === 'new') return '<span class="chip wait">Needs a decision</span>';
    return '<span class="chip dec-applies">Applies &middot; waiting for publication</span>';
  };
  const dueText = (c) => {
    if (!isOpen(c)) return c.closedOn ? 'closed ' + fmt(c.closedOn) : 'closed ' + fmt(c.decidedOn);
    const n = dueIn(c); return 'deadline ' + fmt(c.deadline) + ' (' + rel(n) + ')';
  };
  const dueCls = (c) => overdue(c) ? 'gone' : soon(c) ? 'soon' : '';
  const dueSpan = (c) => `<span class="left ${dueCls(c)}">${esc(dueText(c))}</span>`;
  const fwOf = (c) => fw(c.fw);

  // The facts of one change.
  const facts = (c) => {
    const f = fwOf(c);
    return `<dl class="kv"><dt>Framework</dt><dd>${esc(f.name)} <span class="muted-s">published ${esc(f.pub)}${f.draft ? ', draft ' + esc(f.draft) : ', no draft'}</span></dd>
      <dt>Official source</dt><dd><a class="lk" href="${esc(c.url)}" onclick="return false">${esc(c.url.replace('https://', ''))}</a></dd>
      <dt>Published</dt><dd>${esc(fmt(c.published))}</dd><dt>Effective</dt><dd>${esc(fmt(c.effective))}</dd>
      <dt>Response owner</dt><dd>${esc(c.owner)}${f.owner === c.owner ? ' <span class="muted-s">Framework Owner</span>' : c.owner === CM ? ' <span class="muted-s">Compliance Manager</span>' : ''}</dd>
      <dt>Action deadline</dt><dd>${esc(fmt(c.deadline))} ${dueSpan(c)}</dd>
      <dt>Logged</dt><dd>${esc(fmt(c.logged))} by ${esc(CM)}</dd></dl>`;
  };

  // Applicability: the form when it is the acting user's call, a plain note when it is not, the decision once made.
  const decisionHtml = (c) => {
    const f = fwOf(c);
    if (c.st === 'applies' || c.st === 'done') {
      return `<div class="dec ok"><b>Applies</b> &middot; decided by ${esc(c.by)} on ${esc(fmt(c.decidedOn))}<div style="margin-top:4px">${esc(c.reason)}</div></div>`;
    }
    if (c.st === 'na') return `<div class="dec bad"><b>Not applicable</b> &middot; decided by ${esc(c.by)} on ${esc(fmt(c.decidedOn))}, closed<div style="margin-top:4px">${esc(c.reason)}</div></div>`;
    const who = f.owner ? `${esc(f.owner)} (Framework Owner of ${esc(f.name)}) or a Compliance Manager` : 'a Compliance Manager (the Framework has no Framework Owner)';
    if (!canDecide(c)) return `<div class="note">Waiting for ${who} to decide. You can read the preview but not decide: ${esc(me())} is neither.</div>`;
    return `<form class="fm" data-form="decide" data-id="${c.id}" novalidate>
      <div class="note">${esc(me())} may decide: ${who}. <b>Not applicable</b> closes the change with the reason. <b>Applies</b> keeps it open until the revised Framework version is published.</div>
      <label class="f">Reason (required)<textarea name="reason" placeholder="Why does it apply, or why not?"></textarea></label>
      <div class="two"><label class="f">Response owner<select name="owner">${PEOPLE.map((p) => `<option ${p === c.owner ? 'selected' : ''}>${esc(p)}</option>`).join('')}</select></label>
      <label class="f">Action deadline<input type="date" name="deadline" value="${esc(c.deadline)}"></label></div>
      <div class="err" data-err></div>
      <div class="actions"><button class="btn primary" type="submit" data-v="applies">Applies</button><button class="btn" type="submit" data-v="na">Not applicable &middot; close</button></div></form>`;
  };

  // Closure: what has to happen for this change to close.
  const closureHtml = (c) => {
    const f = fwOf(c);
    if (c.st === 'na') return `<div class="note ok"><b>Closed</b> on ${esc(fmt(c.decidedOn))} as Not applicable. Nothing is published.</div>`;
    if (c.st === 'done') return `<div class="note ok"><b>Closed on publication</b> of ${esc(f.name)} ${esc(c.closedVersion)} on ${esc(fmt(c.closedOn))}.</div>`;
    if (c.st === 'new') return `<div class="note">Not decided yet. A <b>Not applicable</b> decision closes it at once; <b>Applies</b> keeps it open until the revised version of ${esc(f.name)} is published.</div>`;
    const late = overdue(c) ? `<div class="note bad" style="margin-bottom:8px"><b>Overdue</b> by ${esc(plural(-dueIn(c), 'day'))}. The deadline was ${esc(fmt(c.deadline))}; it stays open until the version is published.</div>` : '';
    if (!f.draft) return late + `<div class="note warn">${esc(f.name)} has no draft version yet. Start one from this change, then publish it.</div><div class="actions" style="margin-top:8px"><button class="btn" type="button" data-act="startdraft" data-id="${c.id}">Start a draft version</button></div>`;
    const others = C.filter((x) => x.fw === c.fw && x.st === 'applies' && x.id !== c.id);
    return late + `<div class="note warn"><b>Waiting for publication.</b> Draft ${esc(f.draft)} of ${esc(f.name)} goes live through the existing publication workflow; this change closes when it does${others.length ? ', together with ' + esc(others.map((x) => x.id).join(', ')) : ''}.</div>
      <div class="actions" style="margin-top:8px"><button class="btn" type="button" data-act="publish" data-id="${c.id}" ${canPublish(c) ? '' : 'disabled'}>Simulate: publish ${esc(f.draft)}</button><span class="hint">${canPublish(c) ? 'Prototype only: publishing happens in the Frameworks workflow, not here.' : 'Publishing is done in the Frameworks workflow by a Compliance Manager or the Framework Owner.'}</span></div>`;
  };
  const canPublish = (c) => canDecide(c);

  const chipList = (xs) => xs.length ? xs.map((x) => `<span class="chip plain">${esc(x)}</span>`).join(' ') : '<span class="muted-s">none</span>';
  const kind = { added: ['Added', 'add'], removed: ['Removed', 'rem'], revised: ['Revised', 'rev'] };
  const diffTable = (c, only) => {
    const rows = imp(c).diff.filter((r) => !only || r[0] === only);
    if (!rows.length) return `<p class="muted-s">${esc(imp(c).note || 'No differences between the published version and the draft yet.')}</p>`;
    return `<div class="tbw"><table class="tb"><thead><tr><th>What</th><th>Change</th><th>Reference</th><th>Detail</th></tr></thead><tbody>${rows.map((r) =>
      `<tr><td>${esc(r[0])}</td><td><span class="dchip ${kind[r[1]][1]}">${kind[r[1]][0]}</span></td><td><b>${esc(r[2])}</b></td><td>${esc(r[3])}</td></tr>`).join('')}</tbody></table></div>`;
  };
  const countStrip = (c) => {
    const n = counts(c), f = fwOf(c);
    const cell = (l, a, r, v) => `<div class="cell"><b>${l}</b><span><i class="dchip add">+${a}</i><i class="dchip rem">&minus;${r}</i><i class="dchip rev">~${v}</i></span></div>`;
    return `<div class="cstrip">${cell('Requirements', n.reqA, n.reqR, n.reqV)}${cell('Control Mappings', n.mapA, n.mapR, n.mapV)}<div class="cell"><b>Compared</b><span>${c.st === 'done' && c.fromVersion ? esc(c.fromVersion) + ' &rarr; ' + esc(c.closedVersion) + ', both published (a record)' : esc(f.pub) + ' published &rarr; ' + (f.draft ? esc(f.draft) + ' draft' : 'no draft')}</span></div></div>`;
  };
  const affected = (c) => {
    const i = imp(c);
    return [['Controls', i.ctl.map((x) => x[0] + ' ' + x[1])], ['Systems', i.sys.map((x) => x[0] + (x[1] !== '—' ? ' · ' + x[1] : ''))], ['Compliance Boundaries', i.bnd], ['Review Groups', i.grp]];
  };
  const affectedHtml = (c, tall) => `<div class="aff ${tall ? 'tall' : ''}">${affected(c).map(([l, xs]) => `<div class="a"><h4>${l} <small>${xs.length}</small></h4>${tall ? `<ul>${xs.length ? xs.map((x) => `<li>${esc(x)}</li>`).join('') : '<li class="muted-s">none</li>'}</ul>` : chipList(xs)}</div>`).join('')}</div>`;
  const impactHtml = (c) => `${countStrip(c)}<div style="margin-top:12px">${diffTable(c)}</div><h3 class="sh">Reaches</h3>${affectedHtml(c)}
    <p class="hint" style="margin-top:8px">${c.st === 'done' && c.fromVersion ? 'What publishing ' + esc(c.closedVersion) + ' changed, kept as a record of this change. It is no longer a preview.' : `Computed from the draft with the existing Framework Scope, Control Mapping and Review Group rules. A draft is invisible to Systems, so nothing changes for them until it is published.`}</p>`;

  const historyHtml = (c) => `<ul class="tl">${c.hist.map((h) => `<li class="${/Closed|Not applicable/.test(h[2]) ? 't-ok' : /Applies/.test(h[2]) ? 't-wait' : ''}"><div class="h"><b>${esc(h[2])}</b> &middot; ${esc(h[1])}</div><div class="when">${esc(fmt(h[0]))}</div>${h[3] ? `<p class="muted-s" style="margin:2px 0 0">${esc(h[3])}</p>` : ''}</li>`).join('')}</ul>`;

  // Log a change by hand against a loaded Framework.
  const logForm = () => `<form class="fm" data-form="log" novalidate>
    <div class="note">Entered by hand: there is no external feed. Pick a Framework that is already loaded; the Framework Owner (or you, when it has none) owns the response.</div>
    <div class="two"><label class="f">Framework<select name="fw">${FW.map((f) => `<option value="${f.id}">${esc(f.name)}</option>`).join('')}</select></label>
    <label class="f">Title<input type="text" name="title" placeholder="e.g. Amendment 2 to the standard"></label></div>
    <label class="f">Official source link<input type="url" name="url" placeholder="https://"></label>
    <div class="two"><label class="f">Published<input type="date" name="published"></label><label class="f">Effective<input type="date" name="effective"></label></div>
    <div class="two"><label class="f">Response owner<select name="owner"><option value="">Framework Owner, else me</option>${PEOPLE.map((p) => `<option>${esc(p)}</option>`).join('')}</select></label>
    <label class="f">Action deadline<input type="date" name="deadline" value="2027-01-31"></label></div>
    <div class="err" data-err></div><div class="actions"><button class="btn primary" type="submit">Log the change</button><button class="btn ghost" type="button" data-act="cancel-log">Cancel</button></div></form>`;

  // Queue helpers.
  const open = () => C.filter(isOpen);
  const byOwner = () => { const m = {}; open().forEach((c) => { (m[c.owner] = m[c.owner] || []).push(c); }); return m; };
  const queueTable = (rows, sel, dataAttr) => `<div class="tbw"><table class="tb"><thead><tr><th>Change</th><th>Framework</th><th>Owner</th><th>State</th><th>Deadline</th></tr></thead><tbody>${rows.map((c) =>
    `<tr class="pick" tabindex="0" ${dataAttr}="${c.id}" aria-current="${sel === c.id}"><td><b>${esc(c.id)}</b> ${esc(c.title)}</td><td>${esc(fwOf(c).name)}</td><td>${esc(c.owner)}</td><td>${stateChip(c)}</td><td>${dueSpan(c)}</td></tr>`).join('')}</tbody></table></div>`;

  // Actions. `rerender(id)` is the page's render; id is the change to select.
  function bind(rerender) {
    const toast = (m) => window.Kit && Kit.toast(m);
    document.addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-form]'); if (!f) return; e.preventDefault();
      const d = Object.fromEntries(new FormData(f)), err = f.querySelector('[data-err]');
      if (f.dataset.form === 'decide') {
        const c = byId(f.dataset.id), v = e.submitter && e.submitter.dataset.v;
        if (!canDecide(c)) { err.textContent = 'Only the Framework Owner or a Compliance Manager can decide.'; return; }
        if (!String(d.reason || '').trim()) { err.textContent = 'A reason is required, for Applies as well as Not applicable.'; return; }
        if (!d.deadline) { err.textContent = 'Set an action deadline.'; return; }
        c.owner = d.owner; c.deadline = d.deadline; c.reason = d.reason.trim(); c.by = me(); c.decidedOn = TODAY;
        if (v === 'na') { c.st = 'na'; c.hist.push([TODAY, me(), 'Decided: Not applicable', 'Closed with a reason.']); toast(c.id + ' closed as Not applicable'); }
        else { c.st = 'applies'; c.hist.push([TODAY, me(), 'Decided: Applies', 'Response owned by ' + c.owner + ', deadline ' + fmt(c.deadline) + '.']); toast(c.id + ' applies; it closes when the version is published'); }
        rerender(c.id);
      } else if (f.dataset.form === 'log') {
        if (!String(d.title || '').trim() || !/^https?:\/\//.test(d.url || '') || !d.published || !d.effective || !d.deadline) { err.textContent = 'Title, a source link starting with https://, both dates and a deadline are required.'; return; }
        const n = 'RC-' + (C.length + 1), f2 = fw(d.fw);
        C.push({ id: n, fw: d.fw, title: d.title.trim(), url: d.url, published: d.published, effective: d.effective, owner: d.owner || f2.owner || me(), deadline: d.deadline, st: 'new', by: me(), logged: TODAY, hist: [[TODAY, me(), 'Logged the change', 'Entered by hand against ' + f2.name + '.']] });
        IMP[n] = { diff: [], ctl: [], sys: [], bnd: [], grp: [], note: 'Nothing to compare yet: edit the draft version, then this fills in.' };
        toast(n + ' logged'); rerender(n, 'logged');
      }
    });
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const a = b.dataset.act, c = byId(b.dataset.id);
      if (a === 'publish' && c) {
        const f = fwOf(c), v = f.draft, from = f.pub;
        // Undecided changes were not part of what was published: their preview against the old draft no longer holds.
        C.filter((x) => x.fw === c.fw && x.st === 'new').forEach((x) => { IMP[x.id] = { diff: [], ctl: [], sys: [], bnd: [], grp: [], note: f.name + ' ' + v + ' was published without this change. Start a new draft version to preview it.' }; });
        C.filter((x) => x.fw === c.fw && x.st === 'applies').forEach((x) => { x.st = 'done'; x.fromVersion = from; x.closedOn = TODAY; x.closedVersion = v; x.hist.push([TODAY, me(), 'Closed on publication', f.name + ' ' + v + ' was published through the publication workflow.']); });
        f.pub = v; f.pubOn = TODAY; f.draft = null; toast(f.name + ' ' + v + ' published; its Applies changes are closed'); rerender(c.id);
      } else if (a === 'startdraft' && c) {
        const f = fwOf(c); f.draft = 'v' + (parseFloat(f.pub.slice(1)) + 0.1).toFixed(1); c.hist.push([TODAY, me(), 'Draft started', f.name + ' ' + f.draft + ' created to carry the change.']); IMP[c.id] = { diff: [], ctl: [], sys: [], bnd: [], grp: [], note: 'The draft has no edits yet, so there is nothing to compare.' }; rerender(c.id);
      }
    });
  }

  window.RC = { esc, TODAY, fmt, rel, plural, days, FW, fw, C, byId, me, role, isCM, canDecide, isOpen, overdue, soon, dueIn, imp, counts, stateChip, dueSpan, facts, decisionHtml, closureHtml, chipList, diffTable, countStrip, affected, affectedHtml, impactHtml, historyHtml, logForm, open, byOwner, queueTable, bind, fwOf, PEOPLE };
})();
