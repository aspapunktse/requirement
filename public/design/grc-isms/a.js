// Proposal A, Handbook. One rule, four readings: the same rule is read as something to do, to keep in order, to steer or to prove.
(function () {
  const D = window.ISMS, $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (iso) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  const title = (code) => ([...D.ANNEX, ...D.DEFENCE].find((a) => a[0] === code) || [])[1] || '';
  const READINGS = [['do', 'What to do'], ['keep', 'What to keep in order'], ['steer', 'How it is going'], ['prove', 'What proves it']];
  const SKIP = ['a', 'an', 'the', 'my', 'i', 'to', 'of', 'for', 'and', 'on', 'in', 'is', 'it', 'can', 'do', 'how', 'with', 'want', 'have', 'am'];
  const DEFAULT_READING = { everyone: 'do', owner: 'keep', leader: 'steer', auditor: 'prove', programme: 'steer' };
  const R = [
    { id: 'new-app', q: 'Use a new app or AI tool', words: 'software saas cloud chatgpt copilot ai install download service', a: 'Ask before you sign up. Approved tools are ready to use today.',
      yes: ['Look in the approved list first', 'Request the tool before you put work in it', 'Say what information it will hold'], no: ['Sign up with your work email to try it', 'Paste technical, customer or personal data into an AI tool'],
      act: 'Request a tool', ask: 'Marcus Lindqvist', policy: 'Acceptable use policy', v: '2.0', from: '2026-10-02', next: '2027-10-02', controls: ['5.10', '5.23', '8.19'], read: [5240, 6400], state: 'due', risk: ['Unapproved AI tools hold customer data', 'High', 'Johan Berg'],
      systems: [['Contract archive', 'Assessment is current', 'ok'], ['Meeting transcriber', 'Say which information it holds', 'due']], decision: 'Decide if teams may keep trial accounts for 30 days.', proof: [['5.10', 'Published policy, version 2.0', '2026-10-02', 'ok'], ['5.23', 'Cloud service register export', '2026-11-18', 'ok'], ['8.19', 'Software allow-list review', '2025-12-10', 'due']] },
    { id: 'share', q: 'Share a file outside the company', words: 'send customer supplier email link onedrive document external', a: 'Send a link to a named person, never an attachment.',
      yes: ['Check its Sensitivity Level in the handling guide', 'Share with a named address and an end date', 'Ask the information owner if it is Sensitive or higher'], no: ['Use a link that anyone can open', 'Forward work files to a private address'],
      act: 'Ask the owner', ask: 'Anna Sjöberg', policy: 'Information classification policy', v: '1.2', from: '2026-05-12', next: '2027-05-12', controls: ['5.12', '5.13', '5.14'], read: [6080, 6400], state: 'ok', risk: ['Open links stay active after a project ends', 'Medium', 'Johan Berg'],
      systems: [['Contract archive', 'Open links closed', 'ok'], ['Customer portal', 'Link review is due 20 Jan', 'due']], decision: 'Nothing needs a decision.', proof: [['5.12', 'Classification scheme', '2026-05-12', 'ok'], ['5.13', 'Label sample from 40 documents', '2026-09-03', 'ok'], ['5.14', 'External sharing report', '2026-12-01', 'ok']] },
    { id: 'wrong', q: 'Tell someone that something looks wrong', words: 'phishing incident lost stolen laptop phone virus suspicious mail breach report mistake', a: 'Report it now, even if you are unsure. You are never blamed for asking.',
      yes: ['Report within the hour', 'Leave the device on and take it off the network', 'Say if you clicked, opened or typed anything'], no: ['Investigate it yourself', 'Delete the message before you report it'],
      act: 'Report a concern', report: true, ask: 'Security on call', policy: 'Incident policy', v: '1.4', from: '2026-08-20', next: '2027-02-20', controls: ['6.8', '5.24', '5.26'], read: [6320, 6400], state: 'ok', risk: ['Phishing reaches a finance account', 'High', 'Johan Berg'],
      systems: [['Mail gateway', 'Report button tested', 'ok'], ['Customer portal', 'Contact list is current', 'ok']], decision: 'Nothing needs a decision.', proof: [['6.8', 'Report button test', '2026-11-04', 'ok'], ['5.24', 'Incident plan, version 1.4', '2026-08-20', 'ok'], ['5.26', 'Exercise record', '2026-06-17', 'ok']] },
    { id: 'travel', q: 'Travel with my laptop', words: 'abroad trip phone hotel wifi border country customs seized', a: 'Take only what the trip needs. Some countries need a clean travel laptop.',
      yes: ['Check the country list two weeks ahead', 'Keep the laptop with you, also at dinner', 'Tell security if a border officer took it out of sight'], no: ['Leave it in a car or a hotel room', 'Charge from a public USB port'],
      act: 'Borrow a travel laptop', ask: 'IT service desk', policy: 'Remote working policy', v: '1.1', from: '2026-03-09', next: '2027-03-09', controls: ['6.7', '7.9', '8.1'], read: [5880, 6400], state: 'ok', risk: ['A laptop is lost abroad', 'Low', 'Johan Berg'],
      systems: [['Device management', 'Disk encryption is on', 'ok']], decision: 'Nothing needs a decision.', proof: [['6.7', 'Remote working policy, version 1.1', '2026-03-09', 'ok'], ['7.9', 'Travel loan log', '2026-12-14', 'ok'], ['8.1', 'Encryption report', '2026-12-28', 'ok']] },
    { id: 'access', q: 'Give someone access', words: 'permission account rights new colleague consultant leaver joiner', a: 'Give the least that does the job, with an end date for guests.',
      yes: ['Ask the System’s owner', 'Set an end date for consultants', 'Tell IT the day someone changes role'], no: ['Lend your own account', 'Copy a colleague’s rights to a new person'],
      act: 'Request access', ask: 'Marcus Lindqvist', policy: 'Access control policy', v: '3.0', from: '2026-11-30', next: '2027-11-30', controls: ['5.15', '5.18', '8.2'], read: [3520, 6400], state: 'gap', risk: ['Leavers keep access to the Customer portal', 'High', 'Johan Berg'],
      systems: [['Customer portal', 'Access review is 24 days late', 'gap'], ['Contract archive', 'Access review is due 15 Jan', 'due']], decision: 'Accept the late review, or stop new accounts until it is done.', proof: [['5.15', 'Access control policy, version 3.0', '2026-11-30', 'ok'], ['5.18', 'Quarterly access review', '2026-09-07', 'gap'], ['8.2', 'Privileged account list', '2026-12-09', 'ok']] },
    { id: 'personal', q: 'Handle personal data', words: 'gdpr privacy customer employee register dpia', a: 'Collect only what the task needs, and know when it is deleted.',
      yes: ['Use a System listed for personal data', 'Tell people why you collect it', 'Pass any request from a person on the same day'], no: ['Keep a private spreadsheet of people', 'Reuse data for a new purpose without asking'],
      act: 'Ask about personal data', ask: 'Anna Sjöberg', policy: 'Privacy policy', v: '2.1', from: '2026-04-22', next: '2027-01-22', controls: ['5.34', '8.10', '8.11'], read: [5960, 6400], state: 'due', risk: ['Old applicant records are kept too long', 'Medium', 'Lena Holm'],
      systems: [['Customer portal', 'Deletion rule tested', 'ok']], decision: 'Nothing needs a decision.', proof: [['5.34', 'Processing register export', '2026-12-03', 'ok'], ['8.10', 'Deletion job log', '2026-01-19', 'due'], ['8.11', 'Masking test', '2026-10-27', 'ok']] },
    { id: 'supplier', q: 'Buy from a new supplier', words: 'vendor contract purchase procurement third party', a: 'Involve us before the contract, not after it.',
      yes: ['Name who will own the relationship', 'Attach the security annex to the contract', 'Say if the supplier will see our information'], no: ['Start work before the review is done', 'Accept their terms on a web form'],
      act: 'Start a supplier review', ask: 'Anna Sjöberg', policy: 'Supplier security policy', v: '1.3', from: '2026-06-01', next: '2027-06-01', controls: ['5.19', '5.20', '5.22'], read: [540, 600], state: 'ok', risk: ['A hosting supplier stops trading', 'Medium', 'Lena Holm'],
      systems: [['Contract archive', 'Security annex signed', 'ok']], decision: 'Nothing needs a decision.', proof: [['5.19', 'Supplier register', '2026-12-11', 'ok'], ['5.20', 'Signed annex sample', '2026-10-15', 'ok'], ['5.22', 'Yearly supplier review', '2026-07-08', 'ok']] },
    { id: 'home', q: 'Work from home', words: 'remote office family print paper wifi', a: 'Same rules as the office: a locked screen and no shared devices.',
      yes: ['Use only your work laptop', 'Take calls where others cannot listen', 'Keep Sensitive paper at work'], no: ['Let family use the laptop', 'Open closed-network work outside the site'],
      act: 'Ask a question', ask: 'IT service desk', policy: 'Remote working policy', v: '1.1', from: '2026-03-09', next: '2027-03-09', controls: ['6.7', '7.7', '8.1'], read: [5880, 6400], state: 'ok', risk: ['Sensitive calls are overheard', 'Low', 'Johan Berg'],
      systems: [['Device management', 'Screen lock is enforced', 'ok']], decision: 'Nothing needs a decision.', proof: [['6.7', 'Remote working policy, version 1.1', '2026-03-09', 'ok'], ['7.7', 'Office walk-through notes', '2026-11-20', 'ok'], ['8.1', 'Screen lock report', '2026-12-28', 'ok']] },
    ...D.RULES_DEFENCE,
  ];
  const TASKS = {
    owner: [['access', 'Finish the access review for Customer portal', 'You confirmed 1,184 of 1,320 accounts. 136 are left.', '2026-12-07'], ['new-app', 'Say what Meeting transcriber holds', 'The review cannot start without it.', '2027-01-12'], ['share', 'Check open links in Customer portal', 'Nine links have no end date.', '2027-01-20']],
    leader: [['access', 'Decide on the late access review', 'Accept the delay, or stop new accounts.', '2027-01-05'], ['export', 'Decide on 212 items without export status', 'Stop sharing them, or give Engineering a date.', '2027-01-09'], ['new-app', 'Decide on 30-day trial accounts', 'Two teams have asked.', '2027-01-19']],
    auditor: [['access', 'Check the quarterly access review', 'The latest evidence is older than the rule allows.', '2027-01-11'], ['terminal', 'Check sign-in at Line 4', 'One station still uses a shared account.', '2027-01-13'], ['personal', 'Sample the deletion log', 'Last sampled in January 2026.', '2027-01-25']],
    programme: [['access', 'Chase 2,880 people who have not read the Access control policy', 'Published on 30 November.', '2027-01-08'], ['personal', 'Review the Privacy policy', 'The yearly review is close.', '2027-01-22'], ['new-app', 'Renew the software allow-list review', 'The evidence is a year old.', '2027-01-10']],
  };
  const G = Object.fromEntries(D.GROUPS.map((g) => [g[0], { name: g[1], floor: g[4] }])), num = (n) => n.toLocaleString('en-GB');
  // An employee's tasks follow their work. The other roles' tasks follow the role.
  const tasksOf = (s) => s.as === 'everyone' ? D.GROUP_TASKS[s.at] : TASKS[s.as];
  const concerns = (id) => { const g = D.GROUPS.filter((x) => D.SITUATIONS[x[0]].includes(id)); return g.length > 7 ? 'Everyone' : g.map((x) => x[1]).join(', '); };
  const STATE = { ok: 'Working', due: 'Due soon', gap: 'Needs action' };
  const tag = (s, t) => `<span class="state ${s}"><svg width="14" height="14" viewBox="0 0 14 14" aria-hidden="true">${s === 'ok' ? '<path d="M2.5 7.5l3 3 6-7" fill="none" stroke="currentColor" stroke-width="2"/>' : s === 'due' ? '<circle cx="7" cy="7" r="5.5" fill="none" stroke="currentColor" stroke-width="2"/><path d="M7 4v3.4l2 1.4" fill="none" stroke="currentColor" stroke-width="1.6"/>' : '<path d="M7 1.5l6 11H1z" fill="currentColor"/>'}</svg>${esc(t || STATE[s])}</span>`;
  const RECORDS = {
    rules: { label: 'Rules', cols: ['Rule', 'Contact', 'Read by', 'Next review', 'State'], rows: () => R.map((r) => ({ open: r.id, state: r.state, cells: [r.q, r.ask, `${num(r.read[0])} of ${num(r.read[1])}`, fmt(r.next)] })) },
    systems: { label: 'Systems', cols: ['System', 'Owner', 'Next step', 'Rule', 'State'], rows: () => R.flatMap((r) => r.systems.map((s) => ({ open: r.id, reading: 'keep', state: s[2], cells: [s[0], 'Marcus Lindqvist', s[1], r.q] }))) },
    risks: { label: 'Risks', cols: ['Risk', 'Owner', 'Level', 'Rule', 'State'], rows: () => R.map((r) => ({ open: r.id, reading: 'steer', state: r.state, cells: [r.risk[0], r.risk[2], r.risk[1], r.q] })) },
    evidence: { label: 'Evidence', cols: ['Evidence', 'Control', 'Dated', 'Rule', 'State'], rows: () => R.flatMap((r) => r.proof.map((p) => ({ open: r.id, reading: 'prove', state: p[3], cells: [p[1], p[0] + ' ' + title(p[0]), fmt(p[2]), r.q] }))) },
  };

  // State lives in the address: #/rule/access?as=owner&read=keep
  const parse = () => { const [path, q] = location.hash.replace(/^#\/?/, '').split('?'); const p = new URLSearchParams(q || ''); return { path: path.split('/').filter(Boolean), as: D.PEOPLE[p.get('as')] ? p.get('as') : 'everyone', at: G[p.get('at')] ? p.get('at') : 'office', level: +p.get('level') || 0, mark: p.get('mark') || '', read: p.get('read'), tab: RECORDS[p.get('tab')] ? p.get('tab') : 'rules', state: STATE[p.get('state')] ? p.get('state') : '' }; };
  const link = (path, o) => { const s = parse(), p = new URLSearchParams({ as: s.as, at: s.at }); Object.entries(o || {}).forEach(([k, v]) => v && p.set(k, v)); return '#/' + path + '?' + p; };
  const done = new Set(), key = (s, id) => (s.as === 'everyone' ? s.at : s.as) + ':' + id;

  function taskList(s) {
    const open = tasksOf(s).filter((t) => !done.has(key(s, t[0])));
    if (!open.length) return '<p class="empty">Nothing waits for you. New rules and reviews show up here.</p>';
    return '<ol class="tasks">' + open.map((t) => { const late = t[3] < D.TODAY; return `<li><a href="${link('rule/' + t[0], { read: DEFAULT_READING[s.as] })}"><strong>${esc(t[1])}</strong><span>${esc(t[2])}</span></a><time class="${late ? 'late' : ''}" datetime="${t[3]}">${late ? 'Late since ' : 'By '}${fmt(t[3])}</time></li>`; }).join('') + '</ol>';
  }
  function results(q) {
    const n = q.trim().toLowerCase(), terms = n.split(/[^\p{L}\d]+/u).filter((w) => w && !SKIP.includes(w));
    const score = (r) => { const t = (r.q + ' ' + r.words + ' ' + r.a + ' ' + r.policy).toLowerCase(); return terms.filter((w) => t.includes(w)).length; };
    // People type sentences, so keep the rules that match the most of what they wrote.
    const best = Math.max(...R.map(score)), hit = terms.length ? R.filter((r) => best && score(r) === best) : D.SITUATIONS[parse().at].map((id) => R.find((r) => r.id === id));
    $('#count').textContent = n ? `${hit.length} ${hit.length === 1 ? 'rule matches' : 'rules match'}` : '';
    $('#situations').innerHTML = hit.length ? hit.map((r) => `<li><a href="${link('rule/' + r.id)}"><strong>${esc(r.q)}</strong><span>${esc(r.a)}</span></a></li>`).join('') : `<li class="none"><strong>No rule covers “${esc(q)}” yet.</strong><span>Ask before you go ahead. Anna Sjöberg answers for the handbook.</span><button type="button" class="btn quiet" data-report>Ask Anna</button></li>`;
  }
  function home(s) {
    const floor = G[s.at].floor;
    $('#main').innerHTML = `<section class="ask"><div class="wrap"><h1>What are you about to do?</h1>
      <form role="search" id="find"><label class="work"><span>I work in</span><select id="at">${D.GROUPS.map((g) => `<option value="${g[0]}" ${g[0] === s.at ? 'selected' : ''}>${esc(g[1])}</option>`).join('')}</select></label><label class="visually-hidden" for="q">Describe it in your own words</label><input id="q" type="search" autocomplete="off" placeholder="Lost my badge, new app"><p id="count" role="status"></p></form>
      <ul id="situations" class="${floor ? 'floor' : ''}"></ul>
      ${floor ? '<p class="call">No time to read? Ask your shift leader, or call site security on <strong class="num">5500</strong>.</p>' : ''}</div></section>
      <section class="wrap waiting"><h2>${s.as === 'everyone' && floor ? 'This week on your shift' : `Waiting for ${esc(D.PEOPLE[s.as].person.split(' ')[0])}`}</h2><div>${taskList(s)}${floor ? '<div class="shared"><p>This is a shared screen. Clear it before you walk away.</p><button type="button" class="btn quiet" data-finish>Finish and clear</button></div>' : ''}</div></section>`;
    results(''); $('#q').addEventListener('input', (e) => results(e.target.value)); $('#find').addEventListener('submit', (e) => { e.preventDefault(); const a = $('#situations a'); if (a) location.hash = a.getAttribute('href'); });
    $('#at').addEventListener('change', (e) => { location.hash = '#/?' + new URLSearchParams({ as: parse().as, at: e.target.value }); focusTab = '#at'; });
  }
  // One question people have all day: may I do this with that? Answers per Sensitivity Level, with two markings that override it.
  function guide(s) {
    const lv = Math.min(Math.max(s.level || 2, 1), 5), L = D.LEVELS[lv - 1], ex = s.mark === 'export', nat = s.mark === 'national';
    const rows = D.HANDLING.map((h) => { const a = h[lv]; return ex && lv > 1 && /outside|colleague/.test(h[0]) && a[0] !== 'gap' ? [h[0], 'due', `${a[1] === 'Go ahead.' ? '' : a[1] + ' '}Get export clearance if anyone abroad can open it.`] : [h[0], ...a]; });
    $('#main').innerHTML = `<section class="answer"><div class="wrap"><h1>Handling guide</h1><p>Find the level on the document. See what you may do with it.</p></div></section><div class="wrap guide">
      <div class="levels" role="group" aria-label="Sensitivity Level">${D.LEVELS.map((l, i) => `<button type="button" data-level="${i + 1}" aria-pressed="${!nat && i + 1 === lv}"><span class="steps" aria-hidden="true">${'<i></i>'.repeat(i + 1)}</span>${l[0]}</button>`).join('')}</div>
      <div class="marks" role="group" aria-label="It also carries a marking"><span>It also says</span><button type="button" class="btn quiet" data-mark="export" aria-pressed="${ex}">Export-controlled</button><button type="button" class="btn quiet" data-mark="national" aria-pressed="${nat}">A national security marking</button></div>
      <div id="answers" aria-live="polite">${nat ? '<div class="stop"><h2>Stop. This guide does not cover it.</h2><p>Do not copy, photograph, forward or describe it in a message. Keep it with you and contact the security protection office in person.</p><button type="button" class="btn alarm" data-report>I found one that is lost</button></div>' : `<h2>${L[0]}</h2><p>${L[1]}</p><ul class="lines may">${rows.map((x) => `<li><strong>${x[0]}</strong><span>${esc(x[2])}</span>${tag(x[1], { ok: 'Yes', due: 'With care', gap: 'No' }[x[1]])}</li>`).join('')}</ul><p class="after">No level on it? Treat it as Sensitive until its owner has set one.</p>`}</div></div>`;
  }
  const body = {
    do: (r) => `<div class="yesno"><section><h2>Do</h2><ul>${r.yes.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section><section class="dont"><h2>Don’t</h2><ul>${r.no.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></section></div>
      <p class="after">Not sure? ${esc(r.ask)} answers questions about this rule.</p>`,
    keep: (r, isDone) => { const first = r.systems.find((x) => x[2] !== 'ok'), sys = r.systems.map((x) => (isDone && x === first ? [x[0], 'Finished today', 'ok'] : x)); return `<h2>${((n) => n ? `${n === 1 ? 'One thing is' : n + ' things are'} left on your Systems` : 'Your Systems follow this rule')(sys.filter((x) => x[2] !== 'ok').length)}</h2><ul class="lines">${sys.map((x) => `<li><strong>${esc(x[0])}</strong><span>${esc(x[1])}</span>${tag(x[2])}</li>`).join('')}</ul><p class="after">You answer for these Systems. A finished step becomes evidence, so nobody asks you twice.</p>`; },
    steer: (r) => { const p = Math.round(r.read[0] / r.read[1] * 100); return `<div class="going"><div><p class="big num">${num(r.read[0])} of ${num(r.read[1])}</p><p>people have read version ${r.v}.</p><div class="bar" role="img" aria-label="${p} percent have read it"><span style="transform:scaleX(${p / 100})"></span></div></div><div><h2>The risk it holds back</h2><p>${esc(r.risk[0])}. Rated ${r.risk[1].toLowerCase()}, owned by ${esc(r.risk[2])}.</p></div></div>${p < 90 && D.SITUATIONS.production.includes(r.id) || r.id === 'access' ? '<h2>Where it has not landed</h2><p class="landed">Mostly on the production line and in the warehouse. They have no inbox, so plan a shift briefing instead of a reminder.</p>' : ''}<h2>Your call</h2><p>${esc(r.decision)}</p>`; },
    prove: (r) => `<h2>${r.proof.filter((p) => p[3] === 'ok').length} of ${r.proof.length} controls have current evidence</h2><div class="scroll" tabindex="0" role="region" aria-label="Evidence"><table><thead><tr><th scope="col">Control</th><th scope="col">Evidence</th><th scope="col">Dated</th><th scope="col">State</th></tr></thead><tbody>${r.proof.map((p) => `<tr><th scope="row"><span class="num">${p[0]}</span> ${esc(title(p[0]))}</th><td>${esc(p[1])}</td><td class="num">${fmt(p[2])}</td><td>${tag(p[3], { ok: 'Current', due: 'Expiring', gap: 'Too old' }[p[3]])}</td></tr>`).join('')}</tbody></table></div><p class="after">Control numbers follow ISO 27001:2022, Annex A. D numbers are what defence work adds.</p>`,
  };
  function rule(s) {
    const r = R.find((x) => x.id === s.path[1]);
    if (!r) { $('#main').innerHTML = `<div class="wrap lost"><h1>That rule is not in the handbook</h1><p>It may have been replaced.</p><a class="btn" href="${link('')}">Open the handbook</a></div>`; return; }
    const read = body[s.read] ? s.read : DEFAULT_READING[s.as], isDone = done.has(key(s, r.id)), task = tasksOf(s).find((t) => t[0] === r.id);
    $('#main').innerHTML = `<article><header class="answer"><div class="wrap"><a class="back" href="${link('')}">Handbook</a><h1>${esc(r.q)}</h1><p>${esc(r.a)}</p></div></header>
      <div class="wrap sheet"><div><div class="tabs" role="tablist" aria-label="Read this rule as">${READINGS.map(([k, l]) => `<button type="button" role="tab" id="t-${k}" aria-controls="panel" aria-selected="${k === read}" tabindex="${k === read ? 0 : -1}" data-read="${k}">${l}</button>`).join('')}</div>
        <div id="panel" role="tabpanel" tabindex="0" aria-labelledby="t-${read}">${body[read](r, isDone)}</div>
        <div class="acts">${read === 'do' ? `<button type="button" class="btn" ${r.report ? 'data-report' : `data-ask="${esc(r.act)}"`}>${esc(r.act)}</button>` : ''}${task ? `<button type="button" class="btn ${read === 'do' ? 'quiet' : ''}" data-done="${r.id}" aria-pressed="${isDone}">${isDone ? 'Undo' : { do: G[s.at].floor && s.as === 'everyone' ? 'We have done this' : 'I have read this', keep: `Mark ${esc((r.systems.find((x) => x[2] !== 'ok') || r.systems[0])[0])} as finished`, steer: 'Record my decision', prove: 'Mark as checked' }[read]}</button>` : ''}${read === 'do' ? '<button type="button" class="btn quiet" data-print>Print as a sign</button>' : ''}<p role="status" id="note">${isDone ? 'Taken off your list in this prototype.' : ''}</p></div></div>
      <aside><h2>Behind this rule</h2><dl><div><dt>Concerns</dt><dd>${esc(concerns(r.id) || 'Everyone')}</dd></div><div><dt>Policy</dt><dd>${esc(r.policy)}, version ${r.v}</dd></div><div><dt>In force since</dt><dd class="num">${fmt(r.from)}</dd></div><div><dt>Next review</dt><dd class="num">${fmt(r.next)}</dd></div><div><dt>Controls</dt><dd class="num">${r.controls.join(', ')}</dd></div><div><dt>State</dt><dd>${tag(r.state)}</dd></div></dl></aside></div></article>`;
  }
  function mine(s) {
    const p = D.PEOPLE[s.as], assigned = tasksOf(s).map((t) => t[0]);
    // Settled: what this person's work or role covers, plus their assigned tasks once those are done.
    const read = R.filter((r) => assigned.includes(r.id) ? done.has(key(s, r.id)) : s.as !== 'everyone' || D.SITUATIONS[s.at].includes(r.id));
    $('#main').innerHTML = `<div class="wrap page"><h1>${esc(p.person)}</h1><p class="lead">What the handbook asks of you${s.as === 'everyone' ? ` in ${esc(G[s.at].name)}` : ` as ${esc(p.role)}`}.</p><h2>Waiting for you</h2>${taskList(s)}
      <h2>Settled</h2><ul class="lines">${read.map((r) => `<li><a href="${link('rule/' + r.id)}"><strong>${esc(r.q)}</strong></a><span>${esc(r.policy)}, version ${r.v}</span>${tag('ok', 'Read')}</li>`).join('')}</ul></div>`;
  }
  function records(s) {
    const t = RECORDS[s.tab], all = t.rows();
    $('#main').innerHTML = `<div class="wrap page"><h1>Records</h1><p class="lead">Everything behind the handbook. A row opens the rule it belongs to.</p>
      <div class="tabs" role="tablist" aria-label="Records">${Object.entries(RECORDS).map(([k, v]) => `<button type="button" role="tab" aria-selected="${k === s.tab}" tabindex="${k === s.tab ? 0 : -1}" aria-controls="panel" data-tab="${k}">${v.label}</button>`).join('')}</div>
      <div class="tools"><label for="rq">Find in ${t.label.toLowerCase()}</label><input id="rq" type="search" autocomplete="off"><label for="rs">State</label><select id="rs"><option value="">Any</option>${Object.entries(STATE).map(([k, v]) => `<option value="${k}" ${k === s.state ? 'selected' : ''}>${v}</option>`).join('')}</select><p role="status" id="rc"></p></div>
      <div id="panel" role="tabpanel" class="scroll" tabindex="0" aria-label="${t.label}"><table class="rec"><thead><tr>${t.cols.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody></tbody></table></div></div>`;
    const draw = () => { const n = $('#rq').value.trim().toLowerCase(), st = $('#rs').value, hit = all.filter((r) => (!st || r.state === st) && (!n || r.cells.join(' ').toLowerCase().includes(n)));
      $('#rc').textContent = `${hit.length} of ${all.length}`;
      $('.rec tbody').innerHTML = hit.map((r) => `<tr><th scope="row"><a href="${link('rule/' + r.open, { read: r.reading })}">${esc(r.cells[0])}</a></th>${r.cells.slice(1).map((c, i) => `<td class="num" data-label="${t.cols[i + 1]}">${esc(c)}</td>`).join('')}<td data-label="State">${tag(r.state)}</td></tr>`).join('') || `<tr><td colspan="5" class="empty">Nothing matches. <button type="button" class="text" id="clear">Clear the filters</button></td></tr>`; };
    draw(); $('#rq').addEventListener('input', draw); $('#rs').addEventListener('change', draw);
    $('.rec').addEventListener('click', (e) => { if (e.target.id === 'clear') { $('#rq').value = ''; $('#rs').value = ''; draw(); $('#rq').focus(); } });
  }
  let last = '';
  function render() {
    const s = parse(), v = s.path[0] || 'handbook';
    ({ rule, mine, records, guide }[v] || home)(s);
    document.querySelectorAll('[data-nav]').forEach((a) => { const on = a.dataset.nav === v || (a.dataset.nav === 'handbook' && v === 'rule'); a.href = link(a.dataset.nav === 'handbook' ? '' : a.dataset.nav); on ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'); });
    $('#as').value = s.as;
    const open = tasksOf(s).filter((t) => !done.has(key(s, t[0]))).length; $('#open').textContent = open || ''; $('#open').setAttribute('aria-label', open + ' waiting');
    const h = $('#main h1'); document.title = h.textContent + ', Handbook'; const path = s.path.join('/'); if (last !== '' && last !== '/' + path) { scrollTo(0, 0); h.tabIndex = -1; h.focus({ preventScroll: true }); } last = '/' + path;
    const tab = $('.tabs [aria-selected=true]'); if (tab) tab.parentElement.scrollLeft = tab.offsetLeft - tab.parentElement.offsetLeft - 24;
  }
  const go = (o) => { const s = parse(); location.hash = link(s.path.join('/'), o); };
  document.addEventListener('click', (e) => {
    const b = e.target.closest('button'); if (!b) return;
    if (b.dataset.level) { go({ level: b.dataset.level, mark: parse().mark === 'export' ? 'export' : '' }); focusTab = `[data-level="${b.dataset.level}"]`; }
    else if (b.dataset.mark) { const s = parse(); go({ level: s.level, mark: s.mark === b.dataset.mark ? '' : b.dataset.mark }); focusTab = `[data-mark="${b.dataset.mark}"]`; }
    else if ('print' in b.dataset) print();
    else if ('finish' in b.dataset) { done.clear(); location.hash = '#/?' + new URLSearchParams({ at: parse().at, new: Date.now() }); scrollTo(0, 0); }
    else if (b.dataset.read) { go({ read: b.dataset.read }); focusTab = '#t-' + b.dataset.read; }
    else if (b.dataset.tab) { go({ tab: b.dataset.tab }); focusTab = `[data-tab="${b.dataset.tab}"]`; }
    else if ('report' in b.dataset) ask('Report a concern', true);
    else if (b.dataset.ask) ask(b.dataset.ask, false);
    else if (b.dataset.done) { const k = key(parse(), b.dataset.done); done.has(k) ? done.delete(k) : done.add(k); render(); $('[data-done]').focus(); }
  });
  let focusTab = '';
  addEventListener('hashchange', () => { render(); if (focusTab && $(focusTab)) $(focusTab).focus(); focusTab = ''; });
  document.addEventListener('keydown', (e) => { const t = e.target.closest && e.target.closest('[role="tab"]'); if (!t || !['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) return; e.preventDefault(); const all = [...t.parentNode.children], i = all.indexOf(t); all[e.key === 'Home' ? 0 : e.key === 'End' ? all.length - 1 : (i + (e.key === 'ArrowRight' ? 1 : -1) + all.length) % all.length].click(); });
  $('#as').addEventListener('change', (e) => { const s = parse(); const p = new URLSearchParams({ as: e.target.value, at: s.at }); if (s.path[0] === 'records') p.set('tab', s.tab); location.hash = '#/' + s.path.join('/') + '?' + p; });
  const dlg = $('#dlg');
  function ask(name, concern) { $('#dt').textContent = name; $('#kinds').hidden = $('#anon').hidden = !concern; $('#dl').textContent = concern ? 'What did you see?' : 'What do you need, and what for?'; $('#dtext').value = ''; $('#derr').textContent = ''; $('#dtext').removeAttribute('aria-invalid'); $('#dsend').textContent = concern ? 'Send the report' : 'Send the request'; dlg.showModal(); }
  $('#dform').addEventListener('submit', (e) => { e.preventDefault(); const t = $('#dtext'); if (!t.value.trim()) { $('#derr').textContent = 'Write a few words so someone can act on it.'; t.setAttribute('aria-invalid', 'true'); t.focus(); return; } t.removeAttribute('aria-invalid'); $('#derr').textContent = 'Nothing left this page: it is a prototype. In the app this reaches the person on call. If it is urgent, call 5500.'; });
  $('#dclose').addEventListener('click', () => dlg.close());
  render();
})();
