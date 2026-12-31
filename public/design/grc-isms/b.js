// Proposal B, The map. The 93 Annex A controls and 8 defence requirements on one screen; the lens (what you work with, or what you answer for) opens the tiles that matter to that person.
(function () {
  const D = window.ISMS, $ = (s) => document.querySelector(s);
  const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const fmt = (iso, y) => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', ...(y === false ? {} : { year: 'numeric' }), timeZone: 'UTC' });
  const ALL = [...D.DEFENCE, ...D.ANNEX], N = ALL.length;
  const GROUPS = [['D', 'Defence requirements'], ['5', 'Organizational'], ['8', 'Technological'], ['7', 'Physical'], ['6', 'People']];
  const STATE = { ok: 'Working', due: 'Due soon', gap: 'Gap', na: 'Not applicable' };
  const GAP = ['5.18', '5.30', '8.8', '8.13'], DUE = ['D.2', 'D.8', '5.1', '5.9', '5.19', '5.21', '5.23', '5.35', '6.3', '7.10', '8.5', '8.7', '8.15', '8.32'], NA = ['8.30'];
  const base = (c) => GAP.includes(c) ? 'gap' : DUE.includes(c) ? 'due' : NA.includes(c) ? 'na' : 'ok';
  const WHY = { '8.30': 'All product software is developed in-house.' };
  // Plain wording for everyone, shown before the control's own text.
  const PLAIN = {
    '5.10': 'Use company accounts, devices and approved AI tools for work, and nothing else for work information.', '5.14': 'Send a link to a named person, never an attachment that anyone can forward.', '5.17': 'Your password is yours alone. Use the password manager and approve only sign-ins you started.',
    '5.34': 'Collect only the personal data a task needs, and know when it is deleted.', '6.3': 'Take the yearly training. It is ten minutes, and it changes with what we saw last year.', '6.7': 'At home or on a trip, lock the screen and keep the laptop with you. Some countries need a clean travel laptop.',
    '6.8': 'If something looks wrong, report it within the hour, even if you are unsure.', '7.7': 'Leave nothing Sensitive or higher on the desk, the printer or an open screen.', '8.1': 'Keep the laptop updated, and tell IT the same day if you lose it.',
    'D.1': 'If it carries a national security marking, stop. Do not copy, photograph or forward it, and contact the security protection office in person.', 'D.2': 'A drawing or an email can need a licence. Get export clearance before anything goes abroad.', 'D.3': 'Vetting comes before access, never after.',
    'D.4': 'Register visitors five days ahead, meet them at the gate and stay with them.', 'D.5': 'Leave your phone in the locker before you enter a closed area.', 'D.6': 'Check what security the contract asks for before the work starts.', 'D.7': 'Never connect a product, test or machine network to anything outside it.', 'D.8': 'No signed security agreement, no drawings.',
    '5.3': 'Nobody approves their own change or payment. Call the supplier back on a number you already have.', '5.16': 'Badge in as yourself, and badge out when you step away.', '5.20': 'Put the security terms in the contract before you sign.', '5.21': 'Know where every part and every software package comes from.', '6.1': 'Start the vetting before the offer is signed.', '6.5': 'Hold a leaving talk, and take back badge, keys and devices.',
    '7.2': 'Everyone who passes the gate is registered, drivers too.', '7.6': 'Closed areas have their own rules. Read the sign before you go in.', '7.9': 'Keep equipment with you off site, also at dinner and through customs.', '7.10': 'Use only a marked company stick, scanned today.', '7.14': 'Scrap that shows how the product works goes in the locked bin.', '8.7': 'Scan before you connect. Never charge a phone from a machine.', '8.12': 'Show only what is released for that customer and country.', '8.25': 'Security checks run in the pipeline, and nobody switches them off to make a date.', '8.28': 'Have another developer review the code, and keep secrets out of it.',
  };
  // What each kind of work meets, and what waits for it now.
  const WORK = {
    office: [['5.10', '5.14', '5.17', '5.34', '6.3', '6.8', '7.7', 'D.4'], [['5.10', 'Read the Acceptable use policy, version 2.0', '2027-01-15', 'I have read it']]],
    sales: [['5.14', '6.3', '6.7', '6.8', '7.9', '8.12', 'D.2', 'D.4', 'D.6'], [['7.9', 'Renew your demo laptop before the February fair', '2027-01-22', 'It is renewed']]],
    finance: [['5.3', '5.14', '5.17', '5.33', '5.34', '6.3', '6.8'], [['5.3', 'Take the invoice fraud exercise', '2027-01-15', 'I have done it']]],
    people: [['5.34', '6.1', '6.2', '6.3', '6.4', '6.5', '6.6', 'D.3'], [['D.3', 'Confirm the list of sensitive posts', '2027-01-20', 'Confirm the list']]],
    engineering: [['5.12', '5.13', '5.14', '5.32', '6.3', '8.12', 'D.1', 'D.2', 'D.5', 'D.7'], [['D.2', 'Set export status on 18 of your drawings', '2027-01-14', 'The status is set']]],
    development: [['5.21', '6.3', '8.4', '8.8', '8.25', '8.28', '8.29', '8.31', 'D.7'], [['5.21', 'Name an owner for two software packages', '2027-01-13', 'Owners are named']]],
    production: [['5.16', '6.3', '6.8', '7.6', '7.10', '7.14', '8.7', 'D.5', 'D.7'], [['7.10', 'Shift briefing: marked USB sticks', '2027-01-07', 'We have had the briefing'], ['D.5', 'Move phones to the new lockers in Hall 2', '2027-01-11', 'Phones are moved']]],
    logistics: [['5.11', '6.3', '7.2', '7.10', '7.14', 'D.2', 'D.4'], [['D.2', 'Hold parcels without a clearance number', '2027-01-05', 'We hold them'], ['D.4', 'Shift briefing: drivers at Gate 3', '2027-01-07', 'We have had the briefing']]],
    purchasing: [['5.19', '5.20', '5.21', '5.22', '6.3', 'D.6', 'D.8'], [['D.8', 'Collect two security agreements', '2027-01-18', 'Both are signed']]],
    service: [['6.3', '6.7', '6.8', '7.9', '8.1', '8.7', 'D.2', 'D.5'], [['8.1', 'Swap your travel laptop at the depot', '2027-01-19', 'It is swapped']]],
  };
  const LENS = {
    everyone: { say: (n) => `${n} of ${N} controls ask something of everyone`, lit: ['5.10', '5.14', '5.17', '6.3', '6.8', '7.7', '8.1', 'D.1', 'D.4', 'D.5'], todo: [['6.3', 'Take the yearly training', '2027-01-15', 'I have done the training'], ['5.10', 'Read the Acceptable use policy, version 2.0', '2027-01-22', 'I have read it']] },
    owner: { say: (n) => `${n} controls depend on your two Systems`, lit: ['5.9', '5.15', '5.18', '5.19', '5.23', '8.5', '8.8', '8.13', '8.15'], todo: [['5.18', 'Finish the access review for Customer portal', '2026-12-07', 'Mark the review as finished'], ['8.13', 'Test a restore of Contract archive', '2026-12-18', 'Record the restore test'], ['5.9', 'Confirm who owns Meeting transcriber', '2027-01-12', 'Confirm the owner']] },
    leader: { say: (n) => `${n} controls need leadership behind them`, lit: ['5.1', '5.4', '5.24', '5.30', '5.35', '5.36', '6.3', 'D.2', 'D.6'], todo: [['D.2', 'Decide on 212 items without export status', '2027-01-06', 'Record my decision'], ['5.30', 'Fund a second recovery site, or accept the risk', '2027-01-09', 'Record my decision'], ['5.1', 'Approve the security policy for 2027', '2027-01-20', 'Approve the policy']] },
    auditor: { say: (n) => `${n} controls are in the January audit`, lit: ['5.18', '5.35', '6.3', '7.10', '8.8', '8.13', '8.15', '8.32', 'D.5', 'D.7'], todo: [['8.8', 'Check why patches passed the 14-day limit', '2027-01-11', 'Mark as checked'], ['7.10', 'Sample the storage media log', '2027-01-14', 'Mark as checked'], ['8.32', 'Follow three changes from request to release', '2027-01-18', 'Mark as checked']] },
    programme: { say: (n) => `${n} of ${N} controls are off course`, lit: [...GAP, ...DUE], todo: [['5.18', 'Chase the late access review', '2026-12-07', 'Mark as settled'], ['8.8', 'Agree a patch plan with IT', '2027-01-06', 'Mark as settled'], ['5.35', 'Book the independent review', '2027-01-16', 'Mark as settled'], ['5.19', 'Review two hosting suppliers', '2027-01-28', 'Mark as settled']] },
  };
  D.GROUPS.forEach((g) => { LENS[g[0]] = { work: g[1], say: (n) => `${g[1]}: ${n} of ${N} controls ask something of you`, lit: WORK[g[0]][0], todo: WORK[g[0]][1] }; });
  const who = (l) => LENS[l].work || D.PEOPLE[l].person.split(' ')[0];
  const concerns = (c) => D.GROUPS.filter((g) => WORK[g[0]][0].includes(c)).map((g) => g[1]);
  const INFO = {
    'D.1': { risk: 'Marked information ends up in an ordinary System', sys: 'None. It is kept outside the ordinary Systems', ev: ['Storage inspection', '2026-11-04'], own: 'Security protection office' }, 'D.2': { risk: 'Technical data leaves without a licence', sys: 'Product data system, Order system', ev: ['Export status review', '2026-01-30'], own: 'Export control office' },
    'D.3': { risk: 'A person gets access before the vetting is done', sys: 'Post register', ev: ['Vetting sample', '2026-12-03'], own: 'Security protection office' }, 'D.4': { risk: 'A visitor sees a product they are not cleared for', sys: 'Visitor register', ev: ['Escort check', '2026-11-05'], own: 'Site security' },
    'D.5': { risk: 'A product detail is seen in a posted photo', sys: 'Badge and gate system', ev: ['Phone locker check', '2026-12-09'], own: 'Site security' }, 'D.6': { risk: 'A contract’s security terms are missed', sys: 'Contract archive', ev: ['Contract sample', '2026-10-27'], own: 'Lena Holm' },
    'D.7': { risk: 'Malware reaches a machine or a test rig', sys: 'Machine network, Hall 2', ev: ['Network separation test', '2026-10-08'], own: 'Johan Berg' }, 'D.8': { risk: 'A subcontractor sees drawings without an agreement', sys: 'Supplier register', ev: ['Agreement check', '2026-01-19'], own: 'Purchasing' },
    '5.18': { risk: 'Leavers keep access to the Customer portal', sys: 'Customer portal, Contract archive', ev: ['Quarterly access review', '2026-09-07'], own: 'Marcus Lindqvist' }, '8.8': { risk: 'A known flaw in the web server is used', sys: 'Customer portal', ev: ['Vulnerability scan', '2026-12-22'], own: 'Marcus Lindqvist' },
    '5.30': { risk: 'One hall is lost and deliveries stop', sys: 'Production planning', ev: ['Recovery exercise, failed', '2026-10-21'], own: 'Lena Holm' }, '8.13': { risk: 'Backups cannot be restored', sys: 'Contract archive', ev: ['Restore test', '2025-11-26'], own: 'Marcus Lindqvist' },
  };
  const info = (c) => INFO[c] || { risk: '', sys: 'All Systems in the ISMS scope', ev: [DUE.includes(c) ? 'Yearly review' : 'Assessment', DUE.includes(c) ? '2026-01-26' : '2026-10-14'], own: 'Anna Sjöberg' };
  // The year: [month 0-11, lane, title, control]
  const LANES = ['Policies and training', 'Risk and Systems', 'Audit', 'Leadership'];
  const YEAR = [[1, 0, 'Shift briefing, phones', 'D.5'], [5, 0, 'Shift briefing, USB sticks', '7.10'], [7, 1, 'Export status review', 'D.2'], [6, 2, 'Closed network test', 'D.7'], [10, 3, 'Threat briefing', '5.7'], [10, 0, 'Sensitive post review', 'D.3'], [0, 0, 'Yearly training', '6.3'], [0, 1, 'Access review', '5.18'], [0, 2, 'Technical audit', '8.8'], [0, 3, 'Approve the policy', '5.1'], [1, 1, 'Restore test', '8.13'], [2, 0, 'Remote working review', '6.7'], [2, 3, 'Management review', '5.4'], [3, 1, 'Access review', '5.18'], [4, 0, 'Sensitivity Level review', '5.12'], [4, 2, 'Supplier audit', '5.19'], [5, 1, 'Recovery exercise', '5.30'], [6, 1, 'Access review', '5.18'], [7, 0, 'Incident plan review', '5.24'], [8, 2, 'Independent review', '5.35'], [8, 3, 'Management review', '5.4'], [9, 0, 'Acceptable use review', '5.10'], [9, 1, 'Access review', '5.18'], [10, 2, 'Certification visit', '5.36'], [11, 3, 'Set next year’s goals', '5.1']];
  const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  const settled = new Set(), sk = (l, c) => l + ':' + c;
  const VIEWS = ['map', 'year', 'list', 'work'];
  const parse = () => { const p = new URLSearchParams(location.hash.slice(1)); return { lens: LENS[p.get('lens')] ? p.get('lens') : 'everyone', view: VIEWS.includes(p.get('view')) ? p.get('view') : 'map', c: ALL.some((a) => a[0] === p.get('c')) ? p.get('c') : '', only: STATE[p.get('only')] ? p.get('only') : '', q: p.get('q') || '' }; };
  const go = (o) => { const p = new URLSearchParams(); Object.entries({ ...parse(), ...o }).forEach(([k, v]) => v && p.set(k, v)); location.hash = p; };
  const match = (a, s) => (!s.only || base(a[0]) === s.only) && (!s.q || (a.join(' ') + ' ' + (PLAIN[a[0]] || '')).toLowerCase().includes(s.q.toLowerCase()));
  const mark = (st) => `<svg class="mk" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true">${{ ok: '<path d="M2 6.5L5 9.5L10 3" fill="none" stroke="currentColor" stroke-width="2"/>', due: '<circle cx="6" cy="6" r="4.5" fill="none" stroke="currentColor" stroke-width="2"/>', gap: '<path d="M6 1l5.4 10H.6z" fill="currentColor"/>', na: '<path d="M2 6h8" stroke="currentColor" stroke-width="2"/>' }[st]}</svg>`;

  function map(s) {
    const lit = LENS[s.lens].lit;
    return '<div class="map">' + GROUPS.map(([g, name]) => { const all = ALL.filter((a) => a[0].split('.')[0] === g);
      return `<section class="g${g}"><h2>${name} <span class="num">${all.length}</span></h2><div class="tiles">${all.map((a) => { const st = base(a[0]), on = lit.includes(a[0]), off = !match(a, s); return `<button type="button" class="tile ${st}${on ? ' lit' : ''}${off ? ' off' : ''}" data-c="${a[0]}" ${s.c === a[0] ? 'aria-current="true"' : ''} aria-label="${a[0]} ${esc(a[1])}, ${STATE[st]}" title="${esc(a[1])}"><span class="num">${a[0]}</span>${st === 'ok' && !on ? '' : mark(st)}${on || g === 'D' ? `<span class="nm">${esc(a[1])}</span>` : ''}</button>`; }).join('')}</div></section>`; }).join('') + '</div>';
  }
  function year(s) {
    const lit = LENS[s.lens].lit;
    return `<div class="scroll" tabindex="0" role="region" aria-label="The ISMS year 2027"><table class="year"><caption>2027, month by month</caption><thead><tr><th scope="col">Month</th>${LANES.map((l) => `<th scope="col">${l}</th>`).join('')}</tr></thead><tbody>${MONTHS.map((m, i) => `<tr><th scope="row">${m}</th>${LANES.map((l, j) => `<td>${YEAR.filter((y) => y[0] === i && y[1] === j).map((y) => `<button type="button" class="ev${lit.includes(y[3]) ? ' lit' : ''}" data-c="${y[3]}" ${s.c === y[3] ? 'aria-current="true"' : ''}><strong>${esc(y[2])}</strong><span class="num">${y[3]}</span></button>`).join('')}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
  }
  function list(s) {
    const rows = ALL.filter((a) => match(a, s));
    if (!rows.length) return none(s);
    return `<div class="scroll" tabindex="0" role="region" aria-label="Controls"><table class="list"><thead><tr><th scope="col">Control</th><th scope="col">Name</th><th scope="col">Owner</th><th scope="col">Evidence dated</th><th scope="col">State</th></tr></thead><tbody>${rows.map((a) => { const st = base(a[0]), i = info(a[0]); return `<tr class="${LENS[s.lens].lit.includes(a[0]) ? 'lit' : ''}"><td class="num">${a[0]}</td><th scope="row"><button type="button" data-c="${a[0]}" ${s.c === a[0] ? 'aria-current="true"' : ''}>${esc(a[1])}</button></th><td>${st === 'na' ? 'None' : i.own}</td><td class="num">${st === 'na' ? 'None' : fmt(i.ev[1])}</td><td><span class="st ${st}">${mark(st)}${STATE[st]}</span></td></tr>`; }).join('')}</tbody></table></div>`;
  }
  // How the ISMS lands in each kind of work. A row opens the map as that work sees it.
  function work() {
    return `<div class="scroll" tabindex="0" role="region" aria-label="Kinds of work"><table class="work"><thead><tr><th scope="col">Work</th><th scope="col">People</th><th scope="col">Trained this year</th><th scope="col">Reports per 100 people</th><th scope="col">Controls off course</th><th scope="col">Reached through</th></tr></thead><tbody>${D.GROUPS.map((g) => { const off = WORK[g[0]][0].filter((c) => /gap|due/.test(base(c))).length; return `<tr><th scope="row"><button type="button" data-lens="${g[0]}">${esc(g[1])}</button></th><td class="num">${g[2].toLocaleString('en-GB')}</td><td class="tr"><span class="bar${g[5] < 80 ? ' low' : ''}"><i style="transform:scaleX(${g[5] / 100})"></i></span><span class="num">${g[5]}%</span></td><td class="num">${(g[6] / g[2] * 100).toFixed(1)}</td><td class="num">${off} of ${WORK[g[0]][0].length}</td><td>${esc(g[3])}</td></tr>`; }).join('')}</tbody></table></div><p class="read">Few reports can mean that reporting is hard, not that nothing happens. The floor has no inbox, so reach it through the shift.</p>`;
  }
  const none = (s) => `<div class="none"><p>No control matches${s.q ? ` “${esc(s.q)}”` : ''}${s.only ? ` with the state ${STATE[s.only]}` : ''}.</p><button type="button" class="btn line" data-clear>Clear search and state</button></div>`;

  function queue(s) {
    const L = LENS[s.lens], open = L.todo.filter((t) => !settled.has(sk(s.lens, t[0])));
    return `<h2 tabindex="-1">${open.length ? `${who(s.lens)}, start here` : `${who(s.lens)}, you are up to date`}</h2><ol class="todo">${open.map((t) => { const late = t[2] < D.TODAY; return `<li><button type="button" data-c="${t[0]}"><span class="num">${t[0]}</span><strong>${esc(t[1])}</strong><time class="${late ? 'late' : ''}" datetime="${t[2]}">${late ? 'Late since' : 'By'} ${fmt(t[2])}</time></button></li>`; }).join('')}</ol>
      ${open.length ? '' : '<p>Nothing here has a date on it now.</p>'}<p class="hint">${{ map: 'Large tiles are yours. Pick any tile', year: 'Bright events are yours. Pick any event', list: 'Names in bold are yours. Pick any name', work: 'Pick a kind of work' }[s.view]} to see ${s.view === 'work' ? 'the map as those people see it' : 'what it asks, who owns it and what proves it'}.</p>`;
  }
  function detail(s) {
    const a = ALL.find((x) => x[0] === s.c), st = base(s.c), i = info(s.c), t = LENS[s.lens].todo.find((x) => x[0] === s.c), isDone = settled.has(sk(s.lens, s.c));
    const con = concerns(s.c), facts = st === 'na' ? [['Why it is left out', WHY[s.c]]] : [...(con.length ? [['Concerns most', con.length === D.GROUPS.length ? 'Everyone' : con.join(', ')]] : []), ['Owner', i.own], ['Systems', i.sys], ['Evidence', `${i.ev[0]}, ${fmt(i.ev[1])}`], ...(i.risk ? [['Risk', i.risk]] : [])];
    return `<button type="button" class="back" data-back>Back to ${LENS[s.lens].work ? `the list for ${esc(LENS[s.lens].work)}` : `${esc(who(s.lens))}’s list`}</button><p class="code num">${s.c}</p><h2 tabindex="-1">${esc(a[1])}</h2><p class="st ${st}">${mark(st)}${STATE[st]}</p>
      <p class="plain">${esc(PLAIN[s.c] || a[2] + '.')}</p>
      ${t ? `<div class="turn"><h3>${isDone ? 'Off your list' : 'Your turn'}</h3><p>${esc(t[1])}, ${t[2] < D.TODAY ? 'late since' : 'by'} ${fmt(t[2])}.</p><button type="button" class="btn" data-settle="${s.c}">${isDone ? 'Undo' : esc(t[3])}</button></div>` : ''}
      <dl>${facts.map((f) => `<div><dt>${f[0]}</dt><dd>${esc(f[1])}</dd></div>`).join('')}</dl>`;
  }
  $('#myWork').innerHTML = D.GROUPS.map((g) => `<option value="${g[0]}">${esc(g[1])}</option>`).join('');
  let prev = null;
  function render() {
    const s = parse(), L = LENS[s.lens], same = prev && prev.view === s.view && prev.lens === s.lens;
    $('#lensSel').value = s.lens;
    document.querySelectorAll('[data-view]').forEach((b) => (b.dataset.view === s.view ? b.setAttribute('aria-current', 'page') : b.removeAttribute('aria-current')));
    $('h1').textContent = s.view === 'work' ? ((g) => `${g[1]} is furthest behind on training, at ${g[5]}%`)([...D.GROUPS].sort((a, b) => a[5] - b[5])[0]) : L.say(L.lit.length); document.title = $('h1').textContent + ', The map';
    const count = (k) => ALL.filter((a) => base(a[0]) === k).length;
    $('#legend').hidden = s.view === 'year' || s.view === 'work';
    $('#states').innerHTML = Object.entries(STATE).map(([k, v]) => `<button type="button" class="chip ${k}" data-only="${k}" aria-pressed="${s.only === k}">${mark(k)}${v} <span class="num">${count(k)}</span></button>`).join('');
    if ($('#q').value !== s.q) $('#q').value = s.q;
    const hits = ALL.filter((a) => match(a, s)).length; $('#hits').textContent = s.q || s.only ? `${hits} of ${N} shown` : '';
    $('#view').innerHTML = s.view === 'map' ? (hits ? map(s) : none(s)) : s.view === 'year' ? year(s) : s.view === 'work' ? work() : list(s);
    $('#sheet').innerHTML = s.c ? detail(s) : queue(s); $('#sheet').classList.toggle('open', !!s.c);
    if (prev && prev.c !== s.c && same) { const back = !s.c && prev.c && document.querySelector(`#view [data-c="${prev.c}"]`); (back || $('#sheet h2')).focus({ preventScroll: true }); if (matchMedia('(max-width: 64rem)').matches && s.c) $('#sheet').scrollIntoView({ block: 'start' }); else if (back) back.scrollIntoView({ block: 'nearest' }); }
    prev = s;
  }
  document.addEventListener('click', (e) => { const b = e.target.closest('button'); if (!b) return; const d = b.dataset;
    if (d.c) go({ c: d.c }); else if (d.lens) { refocus = '#lensSel'; go({ lens: d.lens, view: 'map', c: '' }); scrollTo(0, 0); } else if (d.view) go({ view: d.view }); else if ('back' in d) go({ c: '' }); else if ('clear' in d) { go({ q: '', only: '' }); $('#q').focus(); }
    else if (d.only) { go({ only: parse().only === d.only ? '' : d.only }); refocus = `[data-only="${d.only}"]`; }
    else if (d.settle) { const k = sk(parse().lens, d.settle); settled.has(k) ? settled.delete(k) : settled.add(k); render(); $('[data-settle]').focus(); } });
  let refocus = '';
  $('#lensSel').addEventListener('change', (e) => go({ lens: e.target.value, c: '' }));
  $('#q').addEventListener('input', (e) => { const p = { ...parse(), q: e.target.value }; const u = new URLSearchParams(); Object.entries(p).forEach(([k, v]) => v && u.set(k, v)); history.replaceState(null, '', '#' + u); render(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && parse().c) return go({ c: '' });
    if (e.key === '/' && !/INPUT|SELECT|TEXTAREA/.test(e.target.tagName) && !$('#legend').hidden) { e.preventDefault(); return $('#q').focus(); }
    const t = e.target.closest && e.target.closest('.tile'); if (!t || !e.key.startsWith('Arrow')) return; e.preventDefault();
    const r = t.getBoundingClientRect(), cx = r.x + r.width / 2, cy = r.y + r.height / 2, v = { ArrowRight: [1, 0], ArrowLeft: [-1, 0], ArrowDown: [0, 1], ArrowUp: [0, -1] }[e.key]; let best, bd = 1e9;
    document.querySelectorAll('.tile').forEach((o) => { if (o === t) return; const q = o.getBoundingClientRect(), dx = q.x + q.width / 2 - cx, dy = q.y + q.height / 2 - cy, along = dx * v[0] + dy * v[1]; if (along < 4) return; const w = along + 3 * Math.abs(dx * v[1] + dy * v[0]); if (w < bd) { bd = w; best = o; } }); if (best) best.focus();
  });
  addEventListener('hashchange', () => { render(); if (refocus) { $(refocus).focus(); refocus = ''; } });
  render();
})();
