// Shared by the three newer Systems list proposals: example data, who sees what, the next step of each System, filters kept in
// the URL, the record of one System, and what can be done with several. Builds on ../systems/data.js (the shipped list's example
// Systems), which stays as it is. Illustrative only; nothing is saved.
(function () {
  const S = window.SYS, { esc } = S;
  let seed = 41;
  const rnd = () => { seed = (seed * 16807) % 2147483647; return (seed - 1) / 2147483646; };
  const LEVEL = ['', 'Public', 'Internal', 'Sensitive', 'Highly Sensitive', 'Critical Sensitivity'];
  const TYPES = [['Customer personal data', 4], ['Payroll', 4], ['Health data', 5], ['Payment card data', 5], ['Source code', 3], ['Contracts', 3], ['Internal documents', 2], ['Marketing content', 1]];
  const STATUS = { DRAFT: 'Draft', IN_REVIEW: 'In review', APPROVED: 'ATO', ONBOARDED: 'Onboarded', REJECTED: 'Rejected' };
  const IMPACT = { LOW: 'Low', MODERATE: 'Moderate', HIGH: 'High', CRITICAL: 'Critical' };
  // The same Systems and people as the landing page proposals
  const FIXED = {
    'Payroll integration': { name: 'Payroll Portal', status: 'REJECTED', owner: 'Marcus Lindqvist', units: ['HR', 'Finance'], fulfilled: 28, controls: 34, questions: 0, types: [1], since: 2 },
    ServiceNow: { status: 'ONBOARDED', owner: 'Marcus Lindqvist', questions: 2, types: [6], since: 240 },
    'Entra ID': { status: 'IN_REVIEW', owner: 'Marcus Lindqvist', questions: 0, types: [6], since: 8 },
    'Document archive': { name: 'HR Archive', status: 'ONBOARDED', owner: 'Marcus Lindqvist', units: ['HR'], questions: 0, types: [1, 5], since: 410 },
  };
  const LEFT = 'David Okafor'; // has left, so an Admin hands over the Systems
  const others = S.OWNERS.filter((o) => o !== 'Marcus Lindqvist' && o !== LEFT);
  let left = 0;
  const systems = S.systems.map((b, n) => {
    const x = { ...b }, ago = Math.round((S.now - b.updated) / 864e5);
    if (x.owner === 'Marcus Lindqvist' || (x.owner === LEFT && (x.status !== 'ONBOARDED' || ++left > 3))) x.owner = others[n % others.length];
    x.types = [Math.floor(rnd() * TYPES.length)]; if (rnd() < .35) x.types.push(Math.floor(rnd() * TYPES.length));
    x.since = x.status === 'ONBOARDED' ? 60 + Math.floor(rnd() * 500) : 3 + Math.floor(rnd() * rnd() * 110);
    x.risks = x.status === 'ONBOARDED' && rnd() < .8 ? 0 : x.risks;
    if (x.status === 'ONBOARDED' && rnd() < .7) x.questions = 0;
    Object.assign(x, FIXED[b.name]);
    x.changed = Math.min(ago, x.since);
    x.types = [...new Set(x.types)].map((t) => ({ name: TYPES[t][0], level: TYPES[t][1] })).sort((p, q) => q.level - p.level);
    const floor = x.types[0].level; x.level = x.status === 'ONBOARDED' && floor > 2 && !FIXED[b.name] && rnd() < .07 ? floor - 1 : floor; x.floor = floor;
    x.left = x.controls - x.fulfilled;
    // Days spent in each stage it has been through; the last one is still running
    const past = (m) => 4 + Math.floor(rnd() * m);
    x.stages = x.status === 'DRAFT' ? [x.since] : x.status === 'IN_REVIEW' ? [past(50), x.since] : x.status === 'REJECTED' ? [past(40), past(30)] : [past(50), past(40), x.status === 'APPROVED' ? x.since : past(30)];
    return x;
  }).sort((p, q) => p.name.localeCompare(q.name, 'en'));

  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const ago = (n) => n === 0 ? 'today' : n === 1 ? 'yesterday' : `${n} days ago`;
  // What has to happen next with a System, and who does it. null when nothing waits.
  function step(x) {
    const o = (verb, text) => ({ who: x.owner, verb, text });
    if (x.owner === LEFT) return { who: 'Default Admin', verb: 'Hand over', text: `Choose a new owner. ${LEFT} has left.` };
    if (x.status === 'REJECTED') return o('Fix and resubmit', 'Fix what was rejected and send it for review again.');
    if (x.questions) return o('Reply', `Reply to ${plural(x.questions, 'question')} about its Controls.`);
    if (x.status === 'DRAFT') return x.left ? o('Assess', `Assess the last ${plural(x.left, 'Control')}, then send it for review.`) : o('Send for review', 'Every Control is assessed. Send it for review.');
    if (x.status === 'IN_REVIEW') return { who: 'Sara Ek', verb: 'Review', text: `Review it. ${x.fulfilled} of ${x.controls} Controls are fulfilled.` };
    if (x.status === 'APPROVED') return x.left ? o('Continue', `Finish ${plural(x.left, 'Control')} before it is onboarded.`) : o('Onboard', 'It has its ATO and no Controls left. Mark it as Onboarded.');
    if (x.level < x.floor) return o('Raise the level', `Raise its Sensitivity Level to ${LEVEL[x.floor]}. It holds ${x.types[0].name.toLowerCase()}.`);
    if (x.risks) return { who: 'Johan Berg', verb: 'Decide', text: `Decide ${plural(x.risks, 'open Risk')}.` };
    return null;
  }

  const ALL = ['REVIEWER', 'RISK_OWNER', 'RISK_FACILITATOR', 'COMPLIANCE_MANAGER', 'INTERNAL_AUDITOR', 'ADMIN'];
  const role = () => Appbar.role();
  const outside = () => /^(EXTERNAL_AUDITOR|VENDOR_CONTACT)$/.test(role().key);
  const sees = (x) => ALL.includes(role().key) || x.status === 'ONBOARDED' || x.owner === role().person || (role().key === 'BUSINESS_RISK_OWNER' && x.units.includes('Finance'));
  const scope = () => ALL.includes(role().key) ? 'You see every System, whatever its status.'
    : role().key === 'BUSINESS_RISK_OWNER' ? 'You see every System in Finance, and the Onboarded ones elsewhere.'
    : role().key === 'SYSTEM_OWNER' ? 'You see the Systems you own, and every Onboarded one.' : 'You see every Onboarded System.';

  // Filters, the open System and the shown state live in the URL
  const q = new URLSearchParams(location.search);
  const F = ['q', 'status', 'owner', 'unit', 'type'];
  const f = Object.fromEntries(F.map((k) => [k, q.get(k) || '']));
  let state = ['empty', 'loading', 'error'].includes(q.get('state')) ? q.get('state') : 'full', open = q.get('open'), told = null, opts;
  const picked = new Set();
  const url = () => { const p = new URLSearchParams(); F.forEach((k) => f[k] && p.set(k, f[k])); if (open) p.set('open', open); if (state !== 'full') p.set('state', state); history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash); };
  const visible = () => systems.filter(sees);
  const hit = (x) => (!f.q || `${x.name} ${x.vendor || ''} ${x.owner}`.toLowerCase().includes(f.q.toLowerCase())) && (!f.status || x.status === f.status) && (!f.owner || x.owner === f.owner) && (!f.unit || x.units.includes(f.unit)) && (!f.type || x.types.some((t) => t.name === f.type));
  const filtered = () => F.some((k) => f[k]);
  const byId = (id) => systems.find((x) => x.id === id);
  const uniq = (a) => [...new Set(a)].sort();

  const choices = {
    status: () => Object.entries(STATUS).filter(([k]) => visible().some((x) => x.status === k)),
    owner: () => uniq(visible().map((x) => x.owner)).map((o) => [o, o === role().person ? `${o} (you)` : o]),
    unit: () => uniq(visible().flatMap((x) => x.units)).map((u) => [u, u]),
    type: () => TYPES.map(([t]) => t).filter((t) => visible().some((x) => x.types.some((y) => y.name === t))).map((t) => [t, t]),
  };
  const select = (k, any, label) => `<select id="flt-${k}" data-f="${k}" aria-label="${label}"${f[k] ? ' class="set"' : ''}><option value="">${any}</option>${choices[k]().map(([v, l]) => `<option value="${esc(v)}"${f[k] === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>`;
  const search = (label) => `<label class="find"><span>${label}</span><input id="flt-q" type="search" data-f="q" value="${esc(f.q)}" autocomplete="off"></label>`;
  const clear = () => filtered() ? '<button type="button" class="textbtn" data-clear>Clear filters</button>' : '';

  const tag = (x) => `<span class="tag st-${x.status}">${STATUS[x.status]}</span>`;
  const mine = (x) => { const s = step(x); return !!s && s.who === role().person; };
  const RECORD = '/design/system/proposal-a.html';

  // One System: what it is, its next step, and the way to its own page. The list never decides anything about a System.
  function record(x, heading = true) {
    const s = step(x), me = mine(x), admin = role().key === 'ADMIN' || (x.owner === role().person && x.status !== 'REJECTED');
    const fact = (k, v) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`;
    return `<div class="rec-in">${heading ? `<header><h2 id="recH" tabindex="-1">${esc(x.name)}</h2>${tag(x)}</header>` : ''}
      ${s ? `<p class="todo">${esc(s.text)}</p>${me ? '' : `<p class="small">${esc(s.who)} does this.</p>`}` : '<p class="todo">Nothing waits on this System.</p>'}
      <div class="acts"><a class="btn${me ? ' primary' : ''}" href="${Appbar.withRole(RECORD)}">${me && s.verb !== 'Hand over' ? s.verb : `Open ${esc(x.name)}`}</a></div>
      ${admin ? `<div class="hand"><label for="own-${x.id}">Hand over to</label><select id="own-${x.id}" data-own="${x.id}"><option value="">Choose a new owner</option>${others.concat('Marcus Lindqvist').filter((o) => o !== x.owner).sort().map((o) => `<option>${esc(o)}</option>`).join('')}</select></div>` : ''}
      <dl class="facts">${fact('Owner', x.owner)}${fact('Vendor', x.vendor || 'Built in-house')}${fact('Used by', x.units.join(', '))}${fact('Runs as', x.facets.map((k) => S.facetOf(k).label).join(', '))}
        ${fact('Sensitivity Level', LEVEL[x.level])}${fact('Holds', x.types.map((t) => t.name).join(', '))}${fact('Integrity', IMPACT[x.i] || 'Not classified')}${fact('Availability', IMPACT[x.a] || 'Not classified')}
        ${fact('Controls fulfilled', `${x.fulfilled} of ${x.controls}`)}${fact('Open Risks', x.risks || 'None')}${fact('Last changed', ago(x.changed))}</dl></div>`;
  }

  // What a role can do with several Systems at once
  function several(rows, noun) {
    const k = role().key, n = rows.length, list = [['Export as CSV', 'csv']];
    if (['SYSTEM_OWNER', 'RISK_OWNER', 'ADMIN'].includes(k) && n > 1 && n < 6) list.push(['Compare', 'compare']);
    if (k === 'INTERNAL_AUDITOR') list.push(['Add to an Internal Audit', 'audit']);
    return n ? `<div class="several"><b>${noun || plural(n, 'System')}</b>${list.map(([l, a]) => `<button type="button" class="btn" data-many="${a}">${l}</button>`).join('')}</div>` : '';
  }
  function many(a) {
    const rows = opts.rows();
    if (a === 'csv') {
      const cell = (v) => { const t = String(v); return `"${(/^[=+\-@]/.test(t) ? "'" + t : t).replace(/"/g, '""')}"`; };
      const csv = [['Name', 'Vendor', 'Status', 'Owner', 'Business Units', 'Sensitivity Level', 'Next step', 'Who']].concat(rows.map((x) => { const s = step(x); return [x.name, x.vendor || '', STATUS[x.status], x.owner, x.units.join(', '), LEVEL[x.level], s ? s.text : '', s ? s.who : '']; })).map((r) => r.map(cell).join(',')).join('\r\n');
      const l = document.createElement('a'); l.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' })); l.download = 'systems.csv'; l.click(); setTimeout(() => URL.revokeObjectURL(l.href), 1000);
      tell(`${plural(rows.length, 'System')} exported to systems.csv.`);
    } else tell(a === 'compare' ? `In the app this starts a Comparison with ${plural(rows.length, 'System')}.` : `In the app you now choose the draft audit for ${plural(rows.length, 'System')}.`);
  }
  const tell = (text, undo) => { told = { text, undo }; const u = document.getElementById('undo'); u.hidden = false; u.innerHTML = `<span>${esc(text)}</span>${undo ? '<button type="button" data-undo>Undo</button>' : '<button type="button" data-hide>Close</button>'}`; };

  const intro = (head) => `<div class="top"><h1 id="head" tabindex="-1">${esc(head)}</h1><p>${scope()}</p>${['SYSTEM_OWNER', 'RISK_OWNER', 'ADMIN'].includes(role().key) ? `<p><a class="btn" href="${Appbar.withRole('/design/onboarding/proposal-a.html')}">Create a System</a></p>` : ''}</div>`;
  const none = () => '<div class="sheet blank"><h2>No System matches.</h2><p>Remove a filter, or search on part of a name, a vendor or an owner.</p><button type="button" class="btn" data-clear>Clear filters</button></div>';

  function render(keep) {
    const at = document.activeElement, id = keep && at && at.id, pos = id && at.selectionStart != null ? at.selectionStart : null;
    const page = document.getElementById('page'); document.getElementById('pRole').value = role().key; document.getElementById('pState').value = state;
    page.setAttribute('aria-busy', String(state === 'loading')); url();
    page.innerHTML = outside() ? `<div class="sheet blank"><h1 id="head" tabindex="-1">The Systems list is for people in the Organization.</h1><p>What was shared with you is on your own start page.</p><a class="btn" href="${Appbar.withRole('/design/landing/proposal-a.html')}">Go to your start page</a></div>`
      : state === 'loading' ? `<p class="small" role="status">Loading Systems</p><div class="skel" aria-hidden="true">${'<i></i>'.repeat(9)}</div>`
      : state === 'error' ? '<div class="sheet blank"><h1 id="head" tabindex="-1">The Systems could not be loaded.</h1><p>Your filters are kept. Try again, or ask an Admin if it keeps happening.</p><button type="button" class="btn primary" data-retry>Try again</button></div>'
      : state === 'empty' ? `<div class="sheet blank"><h1 id="head" tabindex="-1">There are no Systems here yet.</h1><p>${scope()} The first one shows up here as soon as it exists.</p>${['SYSTEM_OWNER', 'RISK_OWNER', 'ADMIN'].includes(role().key) ? `<a class="btn primary" href="${Appbar.withRole('/design/onboarding/proposal-a.html')}">Create a System</a>` : ''}</div>`
      : opts.render({ all: visible(), rows: visible().filter(hit), open });
    if (id) { const el = document.getElementById(id); if (el) { el.focus({ preventScroll: true }); if (pos != null && el.setSelectionRange) try { el.setSelectionRange(pos, pos); } catch (e) { /* a type without a caret */ } } }
  }
  // Below this width a System opens under its own row instead of beside the list
  const mq = matchMedia('(max-width: 1000px)');

  function init(o) {
    opts = o;
    const inside = [...Appbar.ROLES, ...Appbar.EXTRA_ROLES.filter((r) => /VIEWER|FACILITATOR/.test(r.key))].filter((r, i, a) => a.indexOf(r) === i && !/EXTERNAL|VENDOR/.test(r.key));
    document.body.insertAdjacentHTML('afterbegin', `<header id="appbar"></header>
      <div class="proto"><span>Prototype controls</span><label>Role <select id="pRole">${inside.map((r) => `<option value="${r.key}">${esc(r.label)}, ${esc(r.person)}</option>`).join('')}</select></label>
      <label>State <select id="pState"><option value="full">With Systems</option><option value="empty">No Systems</option><option value="loading">Loading</option><option value="error">Error</option></select></label></div>
      <main class="wrap" id="page"></main><div class="undo" id="undo" role="status" hidden></div>`);
    Appbar.mount({ current: 'systems', proposal: o.proposal, extraRoles: ['RISK_FACILITATOR', 'VIEWER'],
      items: () => visible().map((x) => ({ group: 'Systems', label: x.name, sub: STATUS[x.status], icon: 'system', run: () => show(x.id) })) });
    const show = (id) => { state = 'full'; F.forEach((k) => { f[k] = ''; }); open = id; render(); const el = document.getElementById('row-' + id); if (el) { el.scrollIntoView({ block: 'center' }); el.focus({ preventScroll: true }); } };
    addEventListener('appbar:role', () => { picked.clear(); open = null; F.forEach((k) => { f[k] = ''; }); document.getElementById('undo').hidden = true; if (o.reset) o.reset(); render(); });
    mq.addEventListener('change', () => render(true));
    document.getElementById('pRole').addEventListener('change', (e) => Appbar.setRole(e.target.value));
    document.getElementById('pState').addEventListener('change', (e) => { state = e.target.value; render(); });
    document.addEventListener('input', (e) => { const k = e.target.dataset && e.target.dataset.f; if (k) { f[k] = e.target.value; if (o.reset) o.reset(); render(true); } });
    document.addEventListener('change', (e) => {
      const d = e.target.dataset; if (!d) return;
      if (d.pick) { e.target.checked ? picked.add(d.pick) : picked.delete(d.pick); render(true); }
      if (d.own && e.target.value) { const x = byId(d.own), was = x.owner; x.owner = e.target.value; render(); tell(`${x.name} now belongs to ${x.owner}.`, () => { x.owner = was; render(); }); }
    });
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-open],[data-clear],[data-many],[data-undo],[data-hide],[data-retry],[data-act]'); if (!t) return;
      const d = t.dataset;
      if (d.open) { open = open === d.open && o.toggles ? 'none' : d.open; render(true); }
      else if ('clear' in d) { F.forEach((k) => { f[k] = ''; }); picked.clear(); if (o.reset) o.reset(); render(); const s = document.getElementById('flt-q'); if (s) s.focus(); }
      else if (d.many) many(d.many);
      else if ('undo' in d) { const u = told && told.undo; document.getElementById('undo').hidden = true; if (u) u(); document.getElementById('head').focus(); }
      else if ('hide' in d) document.getElementById('undo').hidden = true;
      else if ('retry' in d) { state = 'full'; render(); document.getElementById('head').focus(); }
      else if (d.act) { o.act(d.act, t); render(true); }
    });
    render();
  }

  window.Sys = { init, esc, plural, ago, step, mine, role, record, several, select, search, clear, filtered, tag, intro, none, picked, byId, f, STATUS, LEVEL, mq, visible, hit };
})();
