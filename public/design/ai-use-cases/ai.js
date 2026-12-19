// Fixtures and shared rendering for the AI Use Case proposals (#653, part of #559). Static: nothing is saved, state lives in
// this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "AI Use Case" is the working name of the record (the term is settled on #559's slice 1, #654).
// Rules shown here (product owner, #559): a use case is linked to a System and its Information Types and records intended use,
// owner, model reference, data categories and human oversight; several use cases may share a System. Each gets an EU AI Act
// risk tier (minimal, limited, high, prohibited). One named Review Group, the AI Review Group, approves or rejects each use
// case with a reason; an Admin chooses which Review Group that is, as an App Setting. The decision shows on the System but
// never blocks its ATO. Changing the model reference, data categories, Information Types or risk tier puts an approved use
// case back to pending review; any other edit is only logged.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');

  const PEOPLE = ['Marcus Lindqvist', 'Sara Ek', 'Johan Berg', 'Lena Holm', 'Anna Sjöberg', 'Eva Nyström', 'Default Admin'];
  // Review Groups that exist in the Organization. The App Setting names the one that decides AI Use Cases.
  const GROUPS = {
    'AI Review Group': ['Sara Ek', 'Anna Sjöberg', 'Johan Berg'],
    'Security Review Group': ['Eva Nyström', 'Sara Ek'],
    'Privacy Review Group': ['Lena Holm', 'Anna Sjöberg'],
  };
  const TIERS = [
    { k: 'minimal', label: 'Minimal risk', d: 'No specific duties under the EU AI Act; good practice only. Example: ranking search results.' },
    { k: 'limited', label: 'Limited risk', d: 'Transparency duties: people must be told they deal with AI or AI-made content. Example: a chat assistant.' },
    { k: 'high', label: 'High risk', d: 'Listed uses such as hiring or credit decisions. Needs risk management, logging, human oversight and documentation.' },
    { k: 'prohibited', label: 'Prohibited', d: 'Banned practices, for example inferring emotions at work. Can be recorded, but can only be rejected.' },
  ];
  const TIER = (k) => TIERS.find((t) => t.k === k);
  const SYSTEMS = [
    { id: 'SYS-12', name: 'Customer Support Desk', owner: 'Marcus Lindqvist', ato: { st: 'ATO', on: '2026-03-12' } },
    { id: 'SYS-18', name: 'Recruitment Platform', owner: 'Johan Berg', ato: { st: 'ATO', on: '2026-06-30' } },
    { id: 'SYS-21', name: 'Document Archive', owner: 'Marcus Lindqvist', ato: null },
    { id: 'SYS-07', name: 'Intranet', owner: 'Marcus Lindqvist', ato: { st: 'ATO', on: '2025-11-04' } },
    { id: 'SYS-09', name: 'Collaboration Suite', owner: 'Johan Berg', ato: { st: 'ATO', on: '2026-01-21' } },
  ];
  const sysOf = (id) => SYSTEMS.find((s) => s.id === id);
  const ITS = ['Customer correspondence', 'Employee personal data', 'Candidate CVs', 'Internal documents', 'Contracts', 'Public website content', 'Financial records'];
  const DATA = [['Contact details'], ['Free-text messages'], ['Employment history'], ['Health data', 'special category'], ['Contracts and terms'], ['Usage logs'], ['Pseudonymised identifiers']];
  const DATA_NAMES = DATA.map((d) => d[0]);
  const MATERIAL = [['model', 'model reference'], ['data', 'data categories'], ['its', 'Information Types'], ['tier', 'risk tier']];

  const h = (on, who, kind, text) => ({ on, who, kind, text });
  const S = {
    group: 'AI Review Group',
    seq: 10,
    ucs: [
      { id: 'AIU-1', title: 'Support reply drafting', sys: 'SYS-12', its: ['Customer correspondence'], intended: 'Drafts a reply to each incoming ticket from the knowledge base. An agent edits and sends it.', owner: 'Marcus Lindqvist', model: 'Contoso LLM 3.2 (EU region, 2026-09)', data: ['Contact details', 'Free-text messages'], oversight: 'An agent reads and edits every draft before it is sent; nothing goes out automatically.', tier: 'limited', status: 'approved', why: [],
        decision: { group: 'AI Review Group', by: 'Sara Ek', on: '2026-10-08', outcome: 'approved', reason: 'A person edits every draft and customers are told replies are assisted. Approved as limited risk.' },
        hist: [h('2026-09-30', 'Marcus Lindqvist', 'wait', 'Registered as limited risk and sent for review.'), h('2026-10-08', 'Sara Ek', 'ok', 'Approved for the AI Review Group: a person edits every draft.')] },
      { id: 'AIU-2', title: 'Ticket categorisation', sys: 'SYS-12', its: ['Customer correspondence'], intended: 'Suggests a queue and priority for each ticket. The agent can change it.', owner: 'Marcus Lindqvist', model: 'Contoso Classifier 1.4 (EU region)', data: ['Free-text messages'], oversight: 'The label only routes the ticket; an agent sees it and can overrule it.', tier: 'minimal', status: 'approved', why: [],
        decision: { group: 'AI Review Group', by: 'Anna Sjöberg', on: '2026-10-08', outcome: 'approved', reason: 'Routing label only, no effect on any person.' },
        hist: [h('2026-09-30', 'Marcus Lindqvist', 'wait', 'Registered as minimal risk and sent for review.'), h('2026-10-08', 'Anna Sjöberg', 'ok', 'Approved: routing label only.')] },
      { id: 'AIU-3', title: 'Website chat assistant', sys: 'SYS-12', its: ['Public website content'], intended: 'Answers visitors\' questions about opening hours, prices and how to book, from public pages.', owner: 'Marcus Lindqvist', model: 'Contoso LLM 3.2 (EU region, 2026-09)', data: ['Free-text messages', 'Usage logs'], oversight: 'Hands over to a person on request or after two failed answers; transcripts are sampled weekly.', tier: 'limited', status: 'pending', why: [], decision: null,
        hist: [h('2026-12-15', 'Marcus Lindqvist', 'wait', 'Registered as limited risk and sent for review.')] },
      { id: 'AIU-4', title: 'CV screening', sys: 'SYS-18', its: ['Candidate CVs', 'Employee personal data'], intended: 'Ranks applications against the job description to help a recruiter decide whom to read first.', owner: 'Lena Holm', model: 'Northwind Ranker 2.0', data: ['Contact details', 'Employment history'], oversight: 'A recruiter reads every ranked list and every rejection. The score never rejects anyone on its own.', tier: 'high', status: 'pending', why: [], decision: null,
        hist: [h('2026-12-12', 'Lena Holm', 'wait', 'Registered as high risk (employment) and sent for review.')] },
      { id: 'AIU-5', title: 'Interview summaries', sys: 'SYS-18', its: ['Candidate CVs'], intended: 'Summarises the recruiter\'s interview notes into a one-page profile for the hiring manager.', owner: 'Lena Holm', model: 'Contoso LLM 3.3 (EU region, 2026-12)', data: ['Free-text messages', 'Employment history'], oversight: 'The recruiter edits and signs off each summary before the hiring manager sees it.', tier: 'high', status: 'pending', why: ['model reference'],
        decision: { group: 'AI Review Group', by: 'Anna Sjöberg', on: '2026-09-22', outcome: 'approved', reason: 'Recruiter signs off every summary; no scoring. Approved as high risk with the oversight described.' },
        hist: [h('2026-09-15', 'Lena Holm', 'wait', 'Registered as high risk and sent for review.'), h('2026-09-22', 'Anna Sjöberg', 'ok', 'Approved: the recruiter signs off every summary.'),
          h('2026-12-17', 'Lena Holm', 'wait', 'Model reference changed from "Contoso LLM 3.2 (EU region, 2026-09)" to "Contoso LLM 3.3 (EU region, 2026-12)". Back in review.')] },
      { id: 'AIU-6', title: 'Intranet semantic search', sys: 'SYS-07', its: ['Internal documents'], intended: 'Finds intranet pages by meaning, not only by words.', owner: 'Marcus Lindqvist', model: 'Contoso Embeddings 2 (EU region)', data: ['Usage logs'], oversight: 'Results are links the reader chooses from; nothing is decided from them.', tier: 'minimal', status: 'approved', why: [],
        decision: { group: 'AI Review Group', by: 'Sara Ek', on: '2026-08-19', outcome: 'approved', reason: 'Search results only.' },
        hist: [h('2026-08-14', 'Marcus Lindqvist', 'wait', 'Registered as minimal risk and sent for review.'), h('2026-08-19', 'Sara Ek', 'ok', 'Approved: search results only.')] },
      { id: 'AIU-7', title: 'Sentiment scoring of team chat', sys: 'SYS-09', its: ['Employee personal data'], intended: 'Scores the mood of each team from its chat messages and reports a weekly trend to team leads.', owner: 'Johan Berg', model: 'Northwind Mood 1.1', data: ['Free-text messages', 'Pseudonymised identifiers'], oversight: 'Team leads see weekly scores per team.', tier: 'prohibited', status: 'rejected', why: [],
        decision: { group: 'AI Review Group', by: 'Anna Sjöberg', on: '2026-11-04', outcome: 'rejected', reason: 'Infers employees\' emotions at work, which is a prohibited practice. Do not deploy; remove the connection to the chat export.' },
        hist: [h('2026-10-29', 'Johan Berg', 'wait', 'Registered as prohibited (emotion inference at work) and sent for review.'), h('2026-11-04', 'Anna Sjöberg', 'bad', 'Rejected: a prohibited practice.')] },
      { id: 'AIU-8', title: 'Contract clause extraction', sys: 'SYS-21', its: ['Contracts'], intended: 'Marks renewal dates, notice periods and liability clauses in uploaded contracts.', owner: 'Marcus Lindqvist', model: 'Contoso LLM 3.2 (EU region, 2026-09)', data: ['Contracts and terms'], oversight: 'The contract manager confirms each extracted clause before it is saved to the register.', tier: 'limited', status: 'pending', why: [], decision: null,
        hist: [h('2026-12-18', 'Marcus Lindqvist', 'wait', 'Registered as limited risk and sent for review.')] },
      { id: 'AIU-9', title: 'Meeting transcription', sys: 'SYS-09', its: ['Internal documents'], intended: 'Transcribes recorded team meetings and lists decisions and actions.', owner: 'Johan Berg', model: 'Contoso Speech 1.8 (EU region)', data: ['Free-text messages', 'Pseudonymised identifiers'], oversight: 'The meeting owner reviews the notes before they are shared. Participants are told when recording starts.', tier: 'limited', status: 'approved', why: [],
        decision: { group: 'AI Review Group', by: 'Sara Ek', on: '2026-11-20', outcome: 'approved', reason: 'Participants are told; the meeting owner checks the notes.' },
        hist: [h('2026-11-16', 'Johan Berg', 'wait', 'Registered as limited risk and sent for review.'), h('2026-11-20', 'Sara Ek', 'ok', 'Approved: participants are told and the owner checks the notes.')] },
    ],
  };

  const me = () => Appbar.role().person;
  const isAdmin = () => Appbar.role().key === 'ADMIN';
  const members = () => GROUPS[S.group] || [];
  const isMember = () => members().includes(me());
  const byId = (id) => S.ucs.find((u) => u.id === id);
  const sysUcs = (id) => S.ucs.filter((u) => u.sys === id);
  const canCreate = () => ['SYSTEM_OWNER', 'RISK_OWNER', 'ADMIN'].includes(Appbar.role().key);
  const canEdit = (u) => me() === u.owner || me() === (sysOf(u.sys) || {}).owner || isAdmin();
  const canDecide = (u) => u.status === 'pending' && isMember() && me() !== u.owner;
  const count = (f) => S.ucs.filter(f).length;
  const stateKey = (u) => u.status === 'pending' && u.why.length ? 'back' : u.status;
  const STATE = { pending: 'Pending review', back: 'Back in review', approved: 'Approved', rejected: 'Rejected' };

  // ---------- chips and small parts
  const tierChip = (k) => `<span class="chip t-${k}">${esc(TIER(k).label)}</span>`;
  const stateChip = (u) => { const k = stateKey(u); return `<span class="chip s-${k === 'back' ? 'back' : k}">${STATE[k]}</span>`; };
  const tags = (l) => `<span class="tagl">${l.map((x) => `<span class="tg">${esc(x)}</span>`).join('')}</span>`;
  const atoChip = (s) => s.ato ? '<span class="chip success">ATO</span>' : '<span class="chip plain">No ATO yet</span>';
  const tierMix = (list) => {
    const n = list.length || 1, w = (k) => (list.filter((u) => u.tier === k).length / n * 100).toFixed(1);
    return `<div class="tiermix" role="img" aria-label="${['minimal', 'limited', 'high', 'prohibited'].map((k) => list.filter((u) => u.tier === k).length + ' ' + k).join(', ')}"><i class="m" style="width:${w('minimal')}%"></i><i class="l" style="width:${w('limited')}%"></i><i class="h" style="width:${w('high')}%"></i><i class="p" style="width:${w('prohibited')}%"></i></div>`;
  };
  const sysName = (id) => (sysOf(id) || { name: id }).name;

  // ---------- the record
  function summary(u) {
    const s = sysOf(u.sys);
    return `<dl class="kv">
      <dt>System</dt><dd>${esc(s.name)} <span class="muted-s">${s.id}</span></dd>
      <dt>Intended use</dt><dd>${esc(u.intended)}</dd>
      <dt>Owner</dt><dd>${esc(u.owner)}</dd>
      <dt>Model reference</dt><dd>${esc(u.model)}</dd>
      <dt>Information Types</dt><dd>${tags(u.its)}</dd>
      <dt>Data categories</dt><dd>${tags(u.data)}</dd>
      <dt>Human oversight</dt><dd>${esc(u.oversight)}</dd>
      <dt>Risk tier</dt><dd>${tierChip(u.tier)} <span class="muted-s">${esc(TIER(u.tier).d)}</span></dd>
    </dl>`;
  }

  // ---------- the review
  function decisionBox(u) {
    const d = u.decision;
    if (!d) return '';
    const last = u.status === 'pending' ? 'Last decision, before the change' : 'Decision';
    return `<div class="dec ${d.outcome === 'approved' ? 'ok' : 'bad'}"><b>${last}: ${d.outcome === 'approved' ? 'Approved' : 'Rejected'}</b> by ${esc(d.by)} for the ${esc(d.group || S.group)}, ${esc(fmt(d.on))}<div class="q">${esc(d.reason)}</div></div>`;
  }
  function reviewPanel(u) {
    const parts = [];
    if (u.status === 'pending' && u.why.length) {
      parts.push(`<div class="note warn"><b>Back in review.</b> A change to the ${esc(u.why.join(' and '))} put an approved use case back to pending. The earlier decision no longer stands until the ${esc(S.group)} decides again.</div>`);
    }
    if (u.status === 'pending') {
      parts.push(`<div class="note"><b>Waiting for the ${esc(S.group)}.</b> Any member except the owner can decide: ${esc(members().join(', '))}.</div>`);
      if (canDecide(u)) {
        parts.push(`<div class="fm decform" data-uc="${u.id}">
          <label class="f">Reason <span class="hint">Required for an approval and for a rejection. It is kept with the decision.</span>
            <textarea class="reason" placeholder="Why is this approved or rejected?"></textarea></label>
          <div class="err" role="alert"></div>
          <div class="actions"><button type="button" class="btn primary" data-act="approve" ${u.tier === 'prohibited' ? 'disabled title="A prohibited use case can only be rejected"' : ''}>Approve</button><button type="button" class="btn bad" data-act="reject">Reject</button>
          ${u.tier === 'prohibited' ? '<span class="hint">Prohibited tier: approval is off.</span>' : ''}</div></div>`);
      } else {
        const why = !isMember() ? `You are not in the ${esc(S.group)}, so you can read this but not decide it.` : 'You own this use case, so another member of the group decides it.';
        parts.push(`<p class="muted-s">${why}</p>`);
      }
    }
    parts.push(decisionBox(u));
    return parts.filter(Boolean).join('');
  }
  function history(u) {
    return `<ol class="tl">${u.hist.slice().reverse().map((e) => `<li class="t-${e.kind}"><div class="h">${esc(e.text)}</div><div class="when">${esc(e.who)} \u00b7 ${esc(fmt(e.on))}</div></li>`).join('')}</ol>`;
  }
  // The System's ATO is shown beside its use cases and never changed by them.
  function atoBox(sysId, withCounts = true) {
    const s = sysOf(sysId), list = sysUcs(sysId);
    const open = list.filter((u) => u.status === 'pending').length, rej = list.filter((u) => u.status === 'rejected').length;
    return `<div class="ato ${s.ato ? '' : 'none'}"><span class="lock">${s.ato ? 'ATO: approved ' + esc(fmt(s.ato.on)) : 'No ATO yet'}</span>
      <p>AI use cases are shown on the System, but their decisions do not block or change its ATO.${withCounts ? ' Right now ' + plural(list.length, 'use case') + ': ' + open + ' waiting, ' + rej + ' rejected.' : ''}</p></div>`;
  }
  // The App Setting. Only an Admin changes it; everyone can see which group decides.
  function groupSetting() {
    const adm = isAdmin();
    return `<div class="stack">
      <div class="fm"><label class="f">AI Review Group <span class="hint">App Setting. The Review Group that approves or rejects every AI use case.</span>
        <select data-act="set-group" ${adm ? '' : 'disabled'}>${Object.keys(GROUPS).map((g) => `<option ${g === S.group ? 'selected' : ''}>${esc(g)}</option>`).join('')}</select></label>
        ${adm ? '' : '<p class="hint">Only an Admin changes this setting. You are acting as ' + esc(Appbar.role().label) + '.</p>'}</div>
      <div><h3 style="margin:0 0 8px;font-size:.88rem">Members of ${esc(S.group)}</h3><div class="people">${members().map((p) => `<span class="person ${p === me() ? 'me' : ''}">${esc(p)}${p === me() ? ' <small>you</small>' : ''}</span>`).join('')}</div></div>
      <p class="muted-s">Switching the group applies to use cases still waiting for a decision. Decisions already taken keep the name of the group that took them.</p></div>`;
  }

  // ---------- forms
  const opt = (v, cur) => `<option ${v === cur ? 'selected' : ''}>${esc(v)}</option>`;
  function tierField(cur, cards) {
    if (cards) {
      return `<fieldset><legend>Risk tier (EU AI Act)</legend><div class="opts">${TIERS.map((t) => `<label class="opt"><span class="row"><input type="radio" name="tier" value="${t.k}" ${t.k === cur ? 'checked' : ''}> <b>${esc(t.label)}</b></span><span class="d">${esc(t.d)}</span></label>`).join('')}</div></fieldset>`;
    }
    return `<label class="f">Risk tier (EU AI Act)<select name="tier">${TIERS.map((t) => `<option value="${t.k}" ${t.k === cur ? 'selected' : ''}>${esc(t.label)}</option>`).join('')}</select><span class="hint">${TIERS.map((t) => esc(t.label.replace(' risk', '')) + ': ' + esc(t.d.split('.')[0])).join('. ')}.</span></label>`;
  }
  function fields(u, o) {
    const d = u || { title: '', sys: o.sys || SYSTEMS[0].id, its: [], intended: '', owner: me(), model: '', data: [], oversight: '', tier: 'limited' };
    const ownerOpts = PEOPLE.includes(d.owner) ? PEOPLE : PEOPLE.concat(d.owner);
    return `<label class="f">Name<input type="text" name="title" value="${esc(d.title)}" required></label>
      <div class="two"><label class="f">System<select name="sys" ${u || o.sysLocked ? 'disabled' : ''}>${SYSTEMS.map((s) => `<option value="${s.id}" ${s.id === d.sys ? 'selected' : ''}>${esc(s.name)}</option>`).join('')}</select></label>
      <label class="f">Owner<select name="owner">${ownerOpts.map((p) => opt(p, d.owner)).join('')}</select></label></div>
      <label class="f">Intended use<textarea name="intended" required>${esc(d.intended)}</textarea></label>
      <label class="f">Model reference <span class="hint">Model, version and where it runs. A change here puts an approved use case back in review.</span><input type="text" name="model" value="${esc(d.model)}" required></label>
      <fieldset><legend>Information Types <span class="hint">a change here is a reassessment trigger</span></legend>${ITS.map((i) => `<label class="chk"><input type="checkbox" name="its" value="${esc(i)}" ${d.its.includes(i) ? 'checked' : ''}> ${esc(i)}</label>`).join('')}</fieldset>
      <fieldset><legend>Data categories <span class="hint">a change here is a reassessment trigger</span></legend>${DATA.map((c) => `<label class="chk"><input type="checkbox" name="data" value="${esc(c[0])}" ${d.data.includes(c[0]) ? 'checked' : ''}> ${esc(c[0])}${c[1] ? `<span class="tag">${esc(c[1])}</span>` : ''}</label>`).join('')}</fieldset>
      <label class="f">Human oversight <span class="hint">Who checks the output, when and with what power to overrule it.</span><textarea name="oversight" required>${esc(d.oversight)}</textarea></label>
      ${tierField(d.tier, o.cards)}`;
  }
  function editForm(u, o = {}) {
    if (!canEdit(u)) return `<p class="muted-s">Only the owner, the System's owner or an Admin edits this use case. You are acting as ${esc(Appbar.role().label)}.</p>`;
    return `<form class="fm js-edit" data-uc="${u.id}" novalidate>${fields(u, o)}
      <div class="impact" role="status"></div><div class="err" role="alert"></div>
      <div class="actions"><button type="submit" class="btn primary">Save changes</button></div></form>`;
  }
  function newForm(o = {}) {
    if (!canCreate()) return `<p class="muted-s">A System Owner, Risk Owner or Admin registers a use case. You are acting as ${esc(Appbar.role().label)}; switch role in the header to try it.</p>`;
    return `<form class="fm js-new" novalidate>${fields(null, o)}
      <div class="impact" role="status">Registering sends the use case to the <b>${esc(S.group)}</b> for a decision. The System's ATO is not affected.</div><div class="err" role="alert"></div>
      <div class="actions"><button type="submit" class="btn primary">Register and send for review</button></div></form>`;
  }

  // ---------- reading and applying a form
  function read(form) {
    const f = new FormData(form), g = (k) => (f.get(k) ?? '').toString().trim();
    return { title: g('title'), sys: g('sys'), owner: g('owner'), intended: g('intended'), model: g('model'), oversight: g('oversight'), tier: g('tier'), its: f.getAll('its'), data: f.getAll('data') };
  }
  const same = (a, b) => a.length === b.length && a.every((x) => b.includes(x));
  function material(u, p) {
    const w = [];
    if (p.model !== u.model) w.push('model reference');
    if (!same(p.data, u.data)) w.push('data categories');
    if (!same(p.its, u.its)) w.push('Information Types');
    if (p.tier !== u.tier) w.push('risk tier');
    return w;
  }
  function others(u, p) {
    const w = [];
    if (p.title !== u.title) w.push('name');
    if (p.intended !== u.intended) w.push('intended use');
    if (p.oversight !== u.oversight) w.push('human oversight');
    if (p.owner !== u.owner) w.push('owner');
    return w;
  }
  function impactHtml(u, p) {
    const m = material(u, p), o = others(u, p), g = esc(S.group);
    const list = (a) => '<ul>' + a.map((x) => `<li>${esc(x)}</li>`).join('') + '</ul>';
    if (m.length && u.status === 'approved') return ['back', `<b>Saving puts this use case back to pending review.</b> The ${g} decides again. Changed: ${list(m)}${o.length ? 'Also logged: ' + esc(o.join(', ')) + '.' : ''}`];
    if (m.length && u.status === 'rejected') return ['back', `<b>Saving sends this rejected use case back for review.</b> Changed: ${list(m)}`];
    if (m.length) return ['', `<b>Still pending.</b> The ${g} will see the changed ${esc(m.join(' and '))}.`];
    if (o.length) return ['', `<b>Only logged.</b> ${esc(o.join(', '))} change${o.length === 1 ? 's' : ''} without a new review${u.status === 'approved' ? '; the approval stands' : ''}.`];
    return ['', 'No change yet. Changing the model reference, data categories, Information Types or risk tier puts an approved use case back to pending review; other edits are only logged.'];
  }
  function showImpact(form) {
    const box = form.querySelector('.impact'); if (!box || !form.classList.contains('js-edit')) return;
    const u = byId(form.dataset.uc), p = read(form); p.sys = u.sys;
    const [cls, html] = impactHtml(u, p);
    box.className = 'impact' + (cls ? ' ' + cls : ''); box.innerHTML = html;
  }
  function validate(p) {
    if (!p.title) return 'Give the use case a name.';
    if (!p.intended) return 'Describe the intended use.';
    if (!p.model) return 'Add a model reference.';
    if (!p.its.length) return 'Pick at least one Information Type.';
    if (!p.data.length) return 'Pick at least one data category.';
    if (!p.oversight) return 'Describe the human oversight.';
    return '';
  }
  function update(u, p) {
    const m = material(u, p), o = others(u, p), changed = m.concat(o);
    if (!changed.length) return { ok: true, msg: 'Nothing changed.' };
    const from = { model: u.model, tier: u.tier };
    Object.assign(u, { title: p.title, owner: p.owner, intended: p.intended, oversight: p.oversight, model: p.model, its: p.its, data: p.data, tier: p.tier });
    let text = 'Changed ' + changed.join(', ') + '.';
    if (m.includes('model reference')) text += ` Model reference was "${from.model}".`;
    if (m.includes('risk tier')) text += ` Tier was ${TIER(from.tier).label.toLowerCase()}.`;
    let back = false;
    if (m.length && (u.status === 'approved' || u.status === 'rejected')) { back = true; u.status = 'pending'; u.why = m.slice(); text += u.decision && u.decision.outcome === 'rejected' ? ' Sent back for review.' : ' Back in review.'; }
    else if (m.length && u.status === 'pending') u.why = Array.from(new Set(u.why.concat(u.why.length ? m : [])));
    u.hist.push(h(TODAY, me(), back ? 'wait' : 'evt', text));
    return { ok: true, back, msg: back ? 'Saved. Back in review.' : m.length ? 'Saved. Still pending.' : 'Saved. Logged, no new review.' };
  }
  function create(p) {
    const id = 'AIU-' + S.seq++;
    const u = { id, title: p.title, sys: p.sys, its: p.its, intended: p.intended, owner: p.owner, model: p.model, data: p.data, oversight: p.oversight, tier: p.tier, status: 'pending', why: [], decision: null,
      hist: [h(TODAY, me(), 'wait', 'Registered as ' + TIER(p.tier).label.toLowerCase() + ' and sent for review.')] };
    S.ucs.unshift(u);
    return u;
  }
  function decide(u, outcome, reason) {
    if (!canDecide(u)) return 'You cannot decide this use case.';
    if (!reason.trim()) return 'A reason is required, for an approval and for a rejection.';
    if (outcome === 'approved' && u.tier === 'prohibited') return 'A prohibited use case can only be rejected.';
    u.decision = { group: S.group, by: me(), on: TODAY, outcome, reason: reason.trim() };
    u.status = outcome; u.why = [];
    u.hist.push(h(TODAY, me(), outcome === 'approved' ? 'ok' : 'bad', (outcome === 'approved' ? 'Approved' : 'Rejected') + ' for the ' + S.group + ': ' + reason.trim()));
    return '';
  }

  // ---------- events. A page passes one callback that re-renders; `pick(id)` opens a use case it just created.
  function bind(rerender, pick) {
    document.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act="approve"],[data-act="reject"]'); if (!b) return;
      const box = b.closest('.decform'), u = byId(box.dataset.uc), outcome = b.dataset.act === 'approve' ? 'approved' : 'rejected';
      const err = decide(u, outcome, box.querySelector('.reason').value);
      if (err) { box.querySelector('.err').textContent = err; return; }
      Kit.toast(outcome === 'approved' ? 'Approved. The System\u2019s ATO is unchanged.' : 'Rejected. The System\u2019s ATO is unchanged.'); rerender(u.id);
    });
    document.addEventListener('change', (e) => {
      if (e.target.matches('[data-act="set-group"]')) { S.group = e.target.value; Kit.toast('AI Review Group is now ' + S.group); rerender(); return; }
      const f = e.target.closest('form.js-edit'); if (f) showImpact(f);
    });
    document.addEventListener('input', (e) => { const f = e.target.closest('form.js-edit'); if (f) showImpact(f); });
    document.addEventListener('submit', (e) => {
      const f = e.target.closest('form.js-edit, form.js-new'); if (!f) return;
      e.preventDefault();
      const p = read(f), err = f.querySelector('.err');
      if (f.classList.contains('js-edit')) {
        const u = byId(f.dataset.uc); p.sys = u.sys;
        const bad = validate(p); if (bad) { err.textContent = bad; return; }
        const r = update(u, p); Kit.toast(r.msg); rerender(u.id);
      } else {
        if (f.elements.sys.disabled) p.sys = f.elements.sys.value;
        const bad = validate(p); if (bad) { err.textContent = bad; return; }
        const u = create(p); Kit.toast('Registered ' + u.id + ' and sent it to the ' + S.group); (pick || rerender)(u.id);
      }
    });
    // Re-render once the acting user changes: who may decide or edit depends on it.
    addEventListener('appbar:role', () => rerender());
  }
  function showFormImpacts(root) { (root || document).querySelectorAll('form.js-edit').forEach(showImpact); }

  window.AI = { esc, TODAY, fmt, plural, S, GROUPS, TIERS, TIER, SYSTEMS, sysOf, sysName, ITS, DATA_NAMES, MATERIAL, PEOPLE,
    me, isAdmin, members, isMember, byId, sysUcs, canCreate, canEdit, canDecide, count, stateKey, STATE,
    tierChip, stateChip, tags, atoChip, tierMix, summary, decisionBox, reviewPanel, history, atoBox, groupSetting, editForm, newForm, fields,
    bind, showFormImpacts };
})();
