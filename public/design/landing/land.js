// Shared behaviour for the landing-page proposals: the acting role, the prototype's state switch, the work panel with
// its decision form, undo, and the link lists. Each page passes a render function and draws its own composition.
// Nothing is saved or sent: a decision takes the item off the page until Undo or a reload.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const D = window.LANDING, $ = (id) => document.getElementById(id);
  const done = new Map(), drafts = new Map(), saved = new Set(); // what was decided, what was typed, what was saved for later
  const q = new URLSearchParams(location.search);
  let skeleton, draw, state = ['empty', 'loading', 'error'].includes(q.get('state')) ? q.get('state') : 'full', last = null, sel = q.get('item');

  const role = () => D.roles.find((r) => r.key === Appbar.roleKey()) || D.roles[0];
  const day = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return d; };
  const date = (n, long) => day(n).toLocaleDateString('en-GB', long ? { weekday: 'long', day: 'numeric', month: 'long' } : { day: 'numeric', month: 'short' });
  const plural = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`;
  const due = (i) => i.due == null ? 'No date' : i.due < 0 ? `${plural(-i.due, 'day')} late` : i.due === 0 ? 'Today' : `Due ${date(i.due)}`;
  const dueTag = (i) => `<span class="${i.due < 0 && i.due != null ? 'late' : 'small'}">${due(i)}</span>`;
  const hot = (i) => /Critical|Rejected|Overdue|Needs an owner/.test(i.status);
  const tag = (i) => `<span class="tag${hot(i) ? ' hot' : ''}">${esc(i.status)}</span>`;
  const face = (n) => `<span class="face" aria-hidden="true">${esc(n.split(' ').map((p) => p[0]).join('').slice(0, 2).toUpperCase())}</span>`;
  const first = (n) => n.split(' ')[0];
  const ago = (n) => n === 1 ? 'yesterday' : `${n} days ago`;
  const rank = (i) => i.due == null ? 999 : i.due;
  const words = ['No', 'One', 'Two', 'Three', 'Four', 'Five', 'Six'];
  const names = (a) => a.length < 2 ? a.join('') : a.slice(0, -1).join(', ') + ' and ' + a[a.length - 1];

  const items = (lane) => state === 'empty' ? [] : role().items.filter((i) => i.lane === lane && !done.has(i.id)).sort((a, b) => rank(a) - rank(b));
  const selected = () => { const y = items('you'); return y.find((i) => i.id === sel) || y[0]; };

  // Equal answers (yes or no, approve or reject) get equal buttons, so the page never leans towards one of them
  const leads = (i) => i.act.length === 1 || /later|draft|again/i.test(i.act[1]);

  const by = (i) => i.from === role().person ? 'Your own work' : `${i.from}, ${i.role}`;

  const REC = { System: 'systems/proposal-a', Risk: 'risk-appetite/proposal-a', Waiver: 'waiver-approvals/proposal-a', 'Check-up': 'check-ups/proposal-a', 'Leadership report': 'leadership-reports/proposal-a', Statement: 'soa/proposal-a', Reply: 'soa/proposal-a', Control: 'controls/proposal-a', Audit: 'audit/list-a', 'Audit plan': 'audit-planning/proposal-a', 'Review Group': 'review-groups/proposal-a' };
  // The full record behind an item; someone from outside gets a link only to what was shared with them
  const record = (i) => REC[i.kind] && (!role().external || i.kind === 'Reply') ? `<a class="rec" href="${Appbar.withRole('/design/' + REC[i.kind] + '.html')}">Read the full ${esc(i.kind === 'Reply' ? 'statement' : i.kind)}</a>` : '';
  const handled = () => state === 'empty' ? [] : role().items.filter((i) => done.has(i.id)).map((i) => ({ i, act: done.get(i.id) }));

  function work(i, full) {
    const f = 'f-' + i.id;
    return `<div class="work">
      <div class="ask">${face(i.from)}<div><blockquote>${esc(i.ask)}</blockquote><p>${esc(by(i))}, ${ago(i.asked)}</p></div></div>
      <dl class="facts">${i.facts.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd>${esc(v)}</dd></div>`).join('')}</dl>
      ${full && i.check ? `<section class="check"><h3>Before you decide</h3><ul>${i.check.map((c) => `<li>${esc(c)}</li>`).join('')}</ul>${record(i)}</section>` : full ? record(i) : ''}
      <form class="decide" data-form="${i.id}" novalidate>
        ${i.need ? `<label for="${f}">${esc(i.need)}</label><textarea id="${f}" aria-describedby="${f}-e">${esc(drafts.get(i.id) || '')}</textarea><p class="err" id="${f}-e" role="alert"></p>` : ''}
        <div class="acts">${i.act.map((a, n) => `<button type="button" class="btn${!n && leads(i) ? ' primary' : ''}" data-act="${esc(a)}">${esc(a)}</button>`).join('')}</div>
      </form>
      <section class="after"><h3>What happens next</h3><ol>${i.next.map((n) => `<li>${esc(n)}</li>`).join('')}</ol></section>
    </div>`;
  }
  const links = (title, list) => list && list.length ? `<section class="sheet"><header><h2>${title}</h2></header><ul class="links">${list.map(([t, s, h]) =>
    `<li><a href="${Appbar.withRole(h)}"><b>${esc(t)}</b><span class="small">${esc(s)}</span></a></li>`).join('')}</ul></section>` : '';
  const access = () => { const r = role(); return `<section class="sheet"><header><h2>What you can do here</h2></header><div class="access"><p>${esc(r.access)}</p><p class="small">Questions about access: ${esc(r.help)}</p></div></section>`; };
  // Someone from outside is told on whose behalf they are here, what they can see and when it ends, before anything else
  const outside = () => { const r = role(); return r.external ? `<section class="outside" aria-label="Your access"><p><b>Signed in for ${esc(r.org)}. Your access ends ${date(r.until, true)}.</b></p><p>${esc(r.access)} Your contact is ${esc(r.help)}.</p></section>` : ''; };
  const intro = (h, p) => `${outside()}<div class="top"><h1 id="head" tabindex="-1">${esc(h)}</h1><p>${esc(p)}</p></div>`;
  const nothing = (extra) => `<div class="blank"><h2>Nothing needs you right now</h2><p>${role().items.length ? 'When someone asks for your decision or an answer, it opens here.' : 'Your role reads and is never asked to decide. Start from the pages listed here.'}</p>${extra || ''}</div>`;

  function render() {
    const m = $('page');
    m.setAttribute('aria-busy', String(state === 'loading'));
    if (state === 'loading') m.innerHTML = `<div class="top"><h1>Loading your work</h1><p>${esc(role().scope)}</p></div>${skeleton || `<div class="sheet skel" aria-hidden="true">${'<i></i>'.repeat(9)}</div>`}`;
    else if (state === 'error') m.innerHTML = `${intro('Your work could not be loaded', 'Nothing you have done is lost. Try again, or go straight to a page from the menu.')}<button class="btn primary" type="button" data-retry>Try again</button>`;
    else m.innerHTML = draw({ role: role(), you: items('you'), waiting: items('waiting'), sel: selected() });
    const u = $('undo');
    u.hidden = !last;
    if (last) u.innerHTML = last.kept ? `<span>Draft of ${esc(last.title)} kept until you reload. Prototype only, nothing was sent.</span>` : `<span>${esc(last.act)}: ${esc(last.title)}. Prototype only, nothing was sent.</span><button type="button" data-undo>Undo</button>`;
    $('pRole').value = role().key; $('pState').value = state;
    const p = new URLSearchParams();
    if (state !== 'full') p.set('state', state);
    if (sel) p.set('item', sel);
    history.replaceState(null, '', location.pathname + (p.size ? '?' + p : '') + location.hash);
  }

  function init(o) {
    draw = o.render; skeleton = o.skeleton;
    document.body.insertAdjacentHTML('afterbegin', `<header id="appbar"></header>
      <div class="proto"><span>Prototype controls</span><label>Role <select id="pRole">${[['In the Organization', false], ['External, a later version', true]].filter(([, x]) => D.roles.some((r) => !!r.external === x)).map(([g, x]) =>
        `<optgroup label="${g}">${D.roles.filter((r) => !!r.external === x).map((r) => `<option value="${r.key}">${esc(r.label)}, ${esc(r.person)}</option>`).join('')}</optgroup>`).join('')}</select></label>
      <label>State <select id="pState"><option value="full">With work</option><option value="empty">Nothing to do</option><option value="loading">Loading</option><option value="error">Error</option></select></label></div>
      <main class="wrap" id="page"></main><div class="undo" id="undo" role="status" hidden></div>`);
    Appbar.mount({ current: 'home', proposal: o.proposal, extraRoles: o.extraRoles || true, groups: o.groups,
      items: () => items('you').map((i) => ({ group: 'Your work', label: i.title, sub: i.status, icon: 'arrow', run: () => { sel = i.id; render(); } })) });
    addEventListener('appbar:role', () => { last = null; sel = null; render(); });
    $('pRole').addEventListener('change', (e) => Appbar.setRole(e.target.value));
    $('pState').addEventListener('change', (e) => { state = e.target.value; last = null; render(); });
    document.addEventListener('click', (e) => {
      const t = e.target.closest('[data-act],[data-undo],[data-retry],[data-sel]'); if (!t) return;
      if (t.dataset.sel) { sel = t.dataset.sel; render(); if (o.onSelect) o.onSelect(sel); return; }
      if (t.hasAttribute('data-retry')) { state = 'full'; $('pState').value = state; render(); $('head').focus(); return; }
      if (t.hasAttribute('data-undo')) { const id = t.dataset.undo || last.id; done.delete(id); sel = id; last = null; render(); $('head').focus(); return; }
      const id = t.closest('[data-form]').dataset.form, i = role().items.find((x) => x.id === id), box = $('f-' + id);
      if (box && (!i.optional || /again|back/i.test(t.dataset.act)) && !box.value.trim() && !/later|draft/i.test(t.dataset.act)) {
        $('f-' + id + '-e').textContent = i.optional ? 'Write what you need from them first.' : `Fill in “${i.need}” first.`; box.setAttribute('aria-invalid', 'true'); box.focus(); return;
      }
      if (/later|draft/i.test(t.dataset.act)) {
        saved.add(id); sel = id; last = { id, title: i.title, kept: true }; render();
        document.querySelector(`[data-form="${id}"] [data-act="${t.dataset.act}"]`).focus(); return;
      }
      done.set(id, t.dataset.act); saved.delete(id); last = { id, title: i.title, act: t.dataset.act }; sel = null; render();
      $('head').focus({ preventScroll: false });
    });
    // What is typed survives switching to another item
    document.addEventListener('input', (e) => { const f = e.target.closest('[data-form]'); if (f) drafts.set(f.dataset.form, e.target.value); });
    render();
  }
  window.Land = { init, esc, date, day, due, dueTag, tag, face, first, plural, words, names, work, links, access, intro, nothing, by, handled, saved, drafts };
})();
