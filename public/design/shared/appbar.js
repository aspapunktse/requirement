// The app header for every design proposal: logo and wordmark, the main navigation, "Jump to"
// (Ctrl+K palette) and the acting-user chip. Each page calls
//
//   Appbar.mount({
//     current: 'systems',                                   // key from NAV below
//     proposal: { label: 'A', siblings: [['B', 'proposal-b.html'], ['C', 'proposal-c.html']] },
//     items: () => [{ group: 'Systems', label, sub, icon, href | run }],   // optional palette entries
//   });
//
// into an empty <header id="appbar"></header>. The acting role lives in the URL hash
// (#role=SYSTEM_OWNER), the same way the Home proposals keep it, and nav links carry it along.
// Pages listen for the 'appbar:role' event (detail = role) and read Appbar.role().
//
// Mode: the header carries the System / Light / Dark switch (also in the narrow-screen menu), the same as the app
// (#282, renamed Mode in #286: "Theme" now means the palette-and-font picker). The choice is kept in localStorage
// under 'theme' ('light' | 'dark'; no entry = System, which follows the OS) and applied as data-theme on <html> as
// soon as this script runs, so load it in <head> or early in <body>. A page does not need its own Mode button.
// Read it with Appbar.mode(), change it with Appbar.setMode('light' | 'dark' | 'system').
//
// Theme (palette and fonts, #286): this script also applies the stored theme, so one chosen on any /design page
// carries across all of them. It loads shared/themes.js (and through it themes.css) when the page has not, and
// that script owns the 'palette' key. The header carries the Theme menu from the chosen Themes proposal A: a button
// beside Mode that opens a popover of theme cards (hover or focus previews on the whole page, click keeps it,
// Escape restores the saved one, arrow keys move, Mode at the bottom), and "Theme: <name>" commands in the palette.
// A page that shows its own picker opts out with mount({ themePicker: false }). A page can also add an item
// beside the Mode switch with mount({ barExtra: () => '<button ...>' })  (a function, or a string); the header
// re-renders on a role change and then fires 'appbar:render' on window so the page can re-bind it.
// Four more people (EXTRA_ROLES below) have work only in the landing proposals. mount({ extraRoles: true }) puts them all in
// the acting-user menu, a list of keys puts only those; any other page knows the one named in the hash, so following a link never changes who is acting.
// A page can group the main navigation by passing mount({ groups: () => [{ label, items: [{ label, sub, icon, href }] }] }).
// A group without a label puts its items in the bar as plain links; the others become menus, and the compact menu and
// the palette use the same groups. Items marked `quiet` are left out of the bar and its menus.
(function () {
  const SELF = document.currentScript && document.currentScript.src;
  // themes.js arrives after this script when the page did not load it, so the header draws the Theme menu once it has
  if (!window.Themes && SELF) { const t = document.createElement('script'); t.src = new URL('themes.js', SELF).href; t.onload = () => { if (mounted) { render(); renderProto(); } }; document.head.appendChild(t); }
  let mounted = false;

  const MODE_KEY = 'theme'; // the storage key keeps its name; data-theme on <html> is the mode
  const MODES = [['system', 'System'], ['light', 'Light'], ['dark', 'Dark']];
  const readMode = () => { try { const t = localStorage.getItem(MODE_KEY); return t === 'light' || t === 'dark' ? t : 'system'; } catch (e) { return 'system'; } };
  let current = readMode(); // what is applied on this page, even when storage is blocked
  const mode = () => current;
  const applyMode = (t) => { if (t === 'light' || t === 'dark') document.documentElement.setAttribute('data-theme', t); else document.documentElement.removeAttribute('data-theme'); };
  function setMode(t) {
    applyMode(t);
    current = t;
    try { if (t === 'system') localStorage.removeItem(MODE_KEY); else localStorage.setItem(MODE_KEY, t); } catch (e) { /* storage blocked: holds for this page only */ }
    syncMode();
    dispatchEvent(new CustomEvent('appbar:mode', { detail: t }));
  }
  function syncMode() {
    const cur = mode();
    document.querySelectorAll('.ab-mode [data-mode-set]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.modeSet === cur)));
  }
  const modeGroup = (cls) => `<div class="ab-mode ${cls}" role="group" aria-label="Mode">${MODES.map(([k, l]) =>
    `<button type="button" data-mode-set="${k}" aria-pressed="${k === mode()}">${l}</button>`).join('')}</div>`;
  applyMode(mode());
  addEventListener('storage', (e) => { if (e.key === null || e.key === MODE_KEY) { current = readMode(); applyMode(current); syncMode(); dispatchEvent(new CustomEvent('appbar:mode', { detail: current })); } });

  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const initials = (n) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);

  const P = {
    home: 'M3 9l7-6 7 6v8H3zM8 17v-5h4v5',
    system: 'M3 4h14v9H3zM7 17h6M10 13v4',
    control: 'M4 10l4 4 8-8M3 3h14v14H3z',
    risk: 'M10 3l6 3v4c0 4-3 6-6 7-3-1-6-3-6-7V6z',
    checkup: 'M6 3h8v14H6zM8 7h4M8 10l1.5 1.5L12 9',
    audit: 'M4 4h9l3 3v10H4zM8 11a2 2 0 1 0 4 0 2 2 0 0 0-4 0M11.5 12.5L14 15',
    boundary: 'M3 7V3h4M13 3h4v4M17 13v4h-4M7 17H3v-4M8 8h4v4H8z',
    soa: 'M6 3h6l3 3v11H6zM12 3v3h3M8 10h5M8 13h5',
    framework: 'M10 3l7 4-7 4-7-4zM3 11l7 4 7-4',
    search: 'M9 4a5 5 0 1 0 0 10A5 5 0 0 0 9 4zM13 13l4 4',
    menu: 'M3 6h14M3 10h14M3 14h14',
    plus: 'M10 4v12M4 10h12',
    arrow: 'M5 10h10M11 6l4 4-4 4',
    grid: 'M4 4h5v5H4zM11 4h5v5h-5zM4 11h5v5H4zM11 11h5v5h-5z',
    admin: 'M3 6l7-3 7 3-7 3zM3 10l7 3 7-3M3 14l7 3 7-3',
    infotype: 'M3 3h7l7 7-7 7-7-7zM6.5 6.5h.01',
    columns: 'M3 4h4v12H3zM8 4h4v12H8zM13 4h4v12h-4z',
    help: 'M4 4h5l1 2 1-2h5v11h-5l-1 2-1-2H4zM10 6v11',
  };
  const icon = (k, size = 16) => `<svg class="ab-ico" width="${size}" height="${size}" viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${P[k] || P.grid}"/></svg>`;

  // One entry per part of the app. href points at the proposal that shipped or is preferred;
  // null means no proposal exists yet, so the item shows but does not link.
  const NAV = [
    { key: 'home', label: 'Home', icon: 'home', href: '/design/home/proposal-a.html' },
    { key: 'systems', label: 'Systems', icon: 'system', href: '/design/systems/proposal-a.html' },
    // Comparisons sits under Systems, not as an item of its own (product owner, #370): its proposals mount with current: 'systems'.
    // Everyone reads the catalogue and uses "Where can I put this information?", so it sits in the main navigation beside Systems (#302).
    { key: 'information-types', label: 'Information Types', icon: 'infotype', href: '/design/information-types/proposal-a.html' },
    { key: 'controls', label: 'Controls', icon: 'control', href: '/design/controls/proposal-a.html' },
    { key: 'risks', label: 'Risks', icon: 'risk', href: null },
    { key: 'check-ups', label: 'Check-ups', icon: 'checkup', href: '/design/check-ups/proposal-a.html' },
    { key: 'audits', label: 'Internal Audits', icon: 'audit', href: '/design/audit/list-a.html' },
    { key: 'boundaries', label: 'Boundaries', long: 'Compliance Boundaries', icon: 'boundary', href: '/design/boundaries/proposal-c.html' },
    { key: 'soa', label: 'SoA', long: 'Statement of Applicability', icon: 'soa', href: '/design/soa/proposal-a.html' },
    { key: 'frameworks', label: 'Frameworks', icon: 'framework', href: '/design/frameworks/proposal-a.html' },
    { key: 'help', label: 'Help', icon: 'help', href: '/design/help/proposal-a.html' },
    // As in production, only an Admin sees the Admin item; it links to the first Admin page with a proposal.
    { key: 'admin', label: 'Admin', icon: 'admin', href: '/design/deployment-facets/proposal-a.html', only: 'ADMIN' },
  ];
  // The same people as the Home proposals (public/design/home/data.js).
  const ROLES = [
    { key: 'SYSTEM_OWNER', label: 'System Owner', person: 'Marcus Lindqvist' },
    { key: 'REVIEWER', label: 'Reviewer', person: 'Sara Ek' },
    { key: 'RISK_OWNER', label: 'Risk Owner', person: 'Johan Berg' },
    { key: 'BUSINESS_RISK_OWNER', label: 'Business Risk Owner', person: 'Lena Holm' },
    { key: 'COMPLIANCE_MANAGER', label: 'Compliance Manager', person: 'Anna Sjöberg' },
    { key: 'INTERNAL_AUDITOR', label: 'Internal Auditor', person: 'Eva Nyström' },
    { key: 'ADMIN', label: 'Admin', person: 'Default Admin' },
  ];
  // `nav` (keys) lists the only items such a role sees. The Home proposals have no page for them, so their Home is the landing page.
  const EXTRA_ROLES = [
    { key: 'RISK_FACILITATOR', label: 'Risk Facilitator', person: 'Nils Aronsson', nav: ['home', 'systems', 'information-types', 'controls', 'risks', 'help'] },
    { key: 'VIEWER', label: 'Viewer', person: 'Pia Strand', nav: ['home', 'systems', 'information-types', 'controls', 'boundaries', 'soa', 'frameworks', 'help'] },
    { key: 'EXTERNAL_AUDITOR', label: 'External auditor', person: 'Karin Dahl', nav: ['home', 'soa', 'help'] },
    { key: 'VENDOR_CONTACT', label: 'Vendor contact', person: 'Tom Reyes', nav: ['home', 'help'] },
  ];
  const EXTRA_HOME = '/design/landing/proposal-a.html';
  const hashRole = () => (location.hash.match(/role=([A-Z_]+)/) || [])[1];
  const addExtra = (add) => EXTRA_ROLES.forEach((r) => { if ((add === true || (add && add.includes(r.key)) || r.key === hashRole()) && !ROLES.includes(r)) ROLES.push(r); });
  addExtra();
  addEventListener('hashchange', () => addExtra()); // registered before any page's own listener, so they all see the role

  const roleKey = () => { const k = hashRole(); return ROLES.some((r) => r.key === k) ? k : ROLES[0].key; };
  const role = () => ROLES.find((r) => r.key === roleKey());
  const withRole = (href) => href.split('#')[0] + '#role=' + roleKey();
  function setRole(key) {
    history.replaceState(null, '', '#role=' + key);
    dispatchEvent(new HashChangeEvent('hashchange'));
  }

  const homeHref = () => (role().nav ? EXTRA_HOME : NAV[0].href);
  // Nav items the acting role sees: an item with `only` shows to that role alone, and a role with `nav` (keys) sees only those
  const visibleNav = () => NAV.filter((n) => (!n.only || n.only === roleKey()) && (!role().nav || role().nav.includes(n.key)))
    .map((n) => (n.key === 'home' ? { ...n, href: homeHref() } : n));

  let opts = {};
  const $ = (id) => document.getElementById(id);

  function navLink(n, inPop) {
    const cur = n.key === opts.current ? ' aria-current="page"' : '';
    const label = inPop ? (n.long || n.label) : n.label;
    const title = n.long && !inPop ? ` title="${esc(n.long)}"` : '';
    const inner = inPop
      ? `<span class="ab-ib">${icon(n.icon, 17)}</span><span>${esc(label)}</span>${n.href ? '' : '<small>no proposal yet</small>'}`
      : `${icon(n.icon)}${esc(label)}`;
    if (!n.href) return `<span class="ab-soon" aria-disabled="true" title="No design proposal yet">${inner}</span>`;
    return `<a href="${esc(n.href)}" data-keep-role${cur}${title}>${inner}</a>`;
  }


  // Grouped navigation (opts.groups): plain links and menus in the bar, the same groups under headings in the compact menu
  const groups = () => (opts.groups ? opts.groups().map((g) => ({ ...g, items: g.items.filter((n) => !n.quiet) })).filter((g) => g.items.length) : null);
  function groupLink(n, inPop) {
    const cur = n.key && n.key === opts.current ? ' aria-current="page"' : '';
    if (!n.href) return `<span class="ab-soon" aria-disabled="true" title="No design proposal yet">${inPop ? `<span class="ab-ib">${icon(n.icon, 17)}</span>` : ''}<span>${esc(n.label)}</span></span>`;
    return `<a href="${esc(n.href)}" data-keep-role${cur}>${inPop ? `<span class="ab-ib">${icon(n.icon, 17)}</span>` : ''}<span>${esc(n.label)}</span></a>`;
  }
  const groupNav = (gs) => gs.map((g, i) => !g.label ? g.items.map((n) => groupLink(n, false)).join('')
    : `<div class="ab-group"><button type="button" id="abG${i}" data-ab-group="abGp${i}" aria-expanded="false" aria-controls="abGp${i}">${esc(g.label)}<span class="ab-caret" aria-hidden="true">▾</span></button>
        <div class="ab-pop" id="abGp${i}" hidden>${g.items.map((n) => groupLink(n, true)).join('')}</div></div>`).join('');
  const groupMenu = (gs) => gs.map((g, i) => `${g.label ? `<span class="ab-label">${esc(g.label)}</span>` : i ? '<span class="ab-rule" aria-hidden="true"></span>' : ''}${g.items.map((n) => groupLink(n, true)).join('')}`).join('');

  // Theme menu (#286). Swatches show the mode in effect: System follows the OS.
  const effectiveMode = () => { const m = mode(); return m === 'light' || m === 'dark' ? m : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'); };
  const swatch = (id) => `<span class="sw" aria-hidden="true">${window.Themes.get(id).swatch[effectiveMode()].map((c) => `<i style="background:${c}"></i>`).join('')}</span>`;
  const themeOn = () => !!window.Themes && opts.themePicker !== false;
  let thOpen = false;
  function themeHtml() {
    const T = window.Themes, t = T.get(T.saved());
    return `<div class="th-wrap" id="thWrap">
      <button type="button" class="th-btn" id="thBtn" aria-haspopup="dialog" aria-expanded="${thOpen}" aria-controls="thPop" aria-label="Theme: ${esc(t.name)}">
        ${swatch(t.id)}<span class="th-l">Theme</span><span class="ab-caret th-caret">▾</span></button>
      <div class="th-pop" id="thPop" role="dialog" aria-label="Theme" ${thOpen ? '' : 'hidden'}>
        <h2>Theme</h2>
        <div class="th-list" role="radiogroup" aria-label="Theme">${T.list.map((x) => `
          <button type="button" class="th-card" role="radio" data-id="${x.id}" aria-checked="${x.id === T.saved()}" tabindex="${x.id === T.saved() ? 0 : -1}">
            ${swatch(x.id)}<b>${esc(x.name)}</b><span class="tick" aria-hidden="true">✓</span>
            <small>${esc(x.character)}</small>
            <span class="spec" style="font-family:${x.id === 'register' ? 'system-ui, sans-serif' : `'${esc(x.sans)}', system-ui, sans-serif`}"><span>Aa Bb 0123</span><span>${esc(x.sans)} · ${esc(x.mono)}</span></span>
          </button>`).join('')}</div>
        <div class="th-mode"><span id="thModeL">Mode</span>
          <div class="th-seg" role="group" aria-labelledby="thModeL">${MODES.map(([k, l]) => `<button type="button" data-th-mode="${k}" aria-pressed="${k === mode()}">${l}</button>`).join('')}</div></div>
        <p class="th-note">Colours and fonts only; layout never changes.</p>
      </div></div>
      <div class="th-live" role="status" aria-live="polite" id="thLive"></div>`;
  }
  const thPop = () => $('thPop'), thBtn = () => $('thBtn');
  function themeSay(m) { const l = $('thLive'); if (l) l.textContent = m; }
  function setThemeOpen(v, focusBtn) {
    if (!thBtn()) return;
    thOpen = v;
    thPop().hidden = !v; thBtn().setAttribute('aria-expanded', String(v));
    if (v) {
      closePops(); // one popover at a time
      window.Themes.list.forEach((x) => window.Themes.loadFonts(x.id)); // the font samples need the faces
      thPop().querySelector('[aria-checked="true"]').focus();
    } else { window.Themes.preview(null); if (focusBtn) thBtn().focus(); }
  }
  function themeRefresh() { // after the saved theme or the mode changed
    if (!thBtn()) return;
    const T = window.Themes, t = T.get(T.saved());
    thPop().querySelectorAll('.th-card').forEach((c) => {
      const on = c.dataset.id === t.id; c.setAttribute('aria-checked', String(on)); c.tabIndex = on ? 0 : -1;
      c.querySelector('.sw').outerHTML = swatch(c.dataset.id);
    });
    thBtn().querySelector('.sw').outerHTML = swatch(t.id);
    thBtn().setAttribute('aria-label', 'Theme: ' + t.name);
    thPop().querySelectorAll('[data-th-mode]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.thMode === mode())));
  }
  function bindTheme() {
    document.addEventListener('click', (e) => {
      if (!themeOn() || !thBtn()) return;
      if (e.target.closest('#thBtn')) return setThemeOpen(!thOpen, false);
      const card = e.target.closest('.th-card');
      if (card) { window.Themes.set(card.dataset.id); themeRefresh(); themeSay(window.Themes.get(card.dataset.id).name + ' theme applied'); return; }
      const m = e.target.closest('[data-th-mode]');
      if (m) { setMode(m.dataset.thMode); return; }
      if (thOpen && !e.target.closest('#thWrap')) setThemeOpen(false, false);
    });
    // Hover or focus previews; leaving the list (or closing the popover) puts the saved theme back
    const pv = (id) => { if (thPop()) thPop().querySelectorAll('.th-card').forEach((c) => c.classList.toggle('pv', c.dataset.id === id)); };
    const cardOf = (e) => e.target.closest && e.target.closest('.th-card');
    document.addEventListener('pointerover', (e) => { const c = cardOf(e); if (c && thOpen) { window.Themes.preview(c.dataset.id); pv(c.dataset.id); } });
    document.addEventListener('pointerout', (e) => {
      if (thOpen && cardOf(e) && !(e.relatedTarget && e.relatedTarget.closest && e.relatedTarget.closest('.th-card'))) {
        window.Themes.preview(document.activeElement.classList && document.activeElement.classList.contains('th-card') ? document.activeElement.dataset.id : null); pv(null);
      }
    });
    document.addEventListener('focusin', (e) => { const c = cardOf(e); if (c && thOpen) { window.Themes.preview(c.dataset.id); pv(c.dataset.id); } else if (thOpen && e.target.closest('#thPop')) window.Themes.preview(null); });
    document.addEventListener('keydown', (e) => {
      if (!thOpen) return;
      if (e.key === 'Escape') { e.stopPropagation(); setThemeOpen(false, true); return; }
      const c = cardOf(e);
      if (c && ['ArrowDown', 'ArrowUp', 'ArrowRight', 'ArrowLeft', 'Home', 'End'].includes(e.key)) {
        e.preventDefault();
        const cards = [...thPop().querySelectorAll('.th-card')]; let i = cards.indexOf(c);
        i = e.key === 'Home' ? 0 : e.key === 'End' ? cards.length - 1 : (i + (e.key === 'ArrowDown' || e.key === 'ArrowRight' ? 1 : -1) + cards.length) % cards.length;
        cards[i].focus();
      }
    }, true);
    document.addEventListener('focusout', (e) => { if (thOpen && e.relatedTarget && !(e.relatedTarget.closest && e.relatedTarget.closest('#thWrap'))) setThemeOpen(false, false); });
    addEventListener('themes:change', themeRefresh);
    addEventListener('appbar:mode', themeRefresh);
    if (typeof matchMedia === 'function') matchMedia('(prefers-color-scheme: dark)').addEventListener('change', themeRefresh);
    // The header re-renders when the acting role changes and builds the button afresh (closed)
    addEventListener('appbar:render', () => { thOpen = false; if (window.Themes) window.Themes.preview(null); });
  }

  function render() {
    const r = role();
    const cur = NAV.find((n) => n.key === opts.current) || NAV[0];
    const gs = groups();
    $('appbar').className = 'appbar' + (gs ? ' ab-grouped' : visibleNav().length > 8 ? ' ab-many' : '') + (opts.barExtra ? ' ab-extra' : '');
    $('appbar').innerHTML = `
      <a class="ab-brand" href="${withRole(homeHref())}" data-keep-role aria-label="ISMS - system onboarding, Home">
        <span class="ab-mark" aria-hidden="true"><span></span></span>
        <span class="ab-word"><b>ISMS</b><small>System onboarding</small></span>
      </a>
      <div class="ab-menu">
        <button type="button" id="abMenuBtn" aria-expanded="false" aria-controls="abMenu">${icon('menu')}<span class="ab-menu-l">${esc(cur.label)}</span><span class="ab-caret">▾</span></button>
        <div class="ab-pop" id="abMenu" hidden>${gs ? groupMenu(gs) : `<span class="ab-label">Go to</span>${visibleNav().map((n) => navLink(n, true)).join('')}`}<span class="ab-label ab-mode-label">Mode</span>${modeGroup('ab-mode-menu')}</div>
      </div>
      <nav class="ab-nav" aria-label="Main">${gs ? groupNav(gs) : visibleNav().map((n) => navLink(n, false)).join('')}</nav>
      <span class="ab-spacer"></span>
      <button type="button" class="ab-search" id="abJump" aria-label="Jump to (Ctrl+K)">${icon('search')}<span>Jump to…</span><kbd>Ctrl K</kbd></button>
      ${typeof opts.barExtra === 'function' ? opts.barExtra() : (opts.barExtra || '')}
      ${themeOn() ? themeHtml() : ''}
      ${modeGroup('ab-mode-bar')}
      <div class="ab-user">
        <button type="button" id="abUserBtn" aria-expanded="false" aria-controls="abUser" aria-label="Acting as ${esc(r.person)}, ${esc(r.label)}">
          <span class="ab-av">${esc(initials(r.person))}</span><span class="ab-who"><b>${esc(r.person)}</b><small>${esc(r.label)}</small></span><span class="ab-caret">▾</span>
        </button>
        <div class="ab-pop" id="abUser" role="menu" hidden><span class="ab-label">Act as</span>${ROLES.map((x) =>
          `<button type="button" role="menuitemradio" aria-label="${esc(x.person)}, ${esc(x.label)}" aria-checked="${x.key === r.key}" data-role="${x.key}"><span class="ab-av">${esc(initials(x.person))}</span><span>${esc(x.person)}<br><small>${esc(x.label)}</small></span></button>`).join('')}</div>
      </div>`;
    document.querySelectorAll('[data-keep-role]').forEach((a) => { a.href = withRole(a.getAttribute('href')); });
    fit();
    dispatchEvent(new CustomEvent('appbar:render'));
  }

  // Collapse the row of nav pills into the compact menu whenever it does not fit, decided by measuring: show the full
  // nav, and if its content is wider than the room it was given, add ab-collapsed (same effect as ab-many). Run after
  // each render, on window resize and once the fonts have loaded. The class is removed before measuring, in one pass.
  function fit() {
    const bar = $('appbar');
    if (!bar) return;
    bar.classList.remove('ab-collapsed');
    const nav = bar.querySelector('.ab-nav');
    if (!nav || getComputedStyle(nav).display === 'none') return;   // already hidden by a width rule
    if (nav.scrollWidth > nav.clientWidth + 1) bar.classList.add('ab-collapsed');
  }

  function renderProto() {
    const p = opts.proposal;
    if (!p) return;
    let el = $('abProto');
    if (!el) { el = document.createElement('nav'); el.id = 'abProto'; el.className = 'ab-proto'; el.setAttribute('aria-label', 'Design proposals'); document.body.appendChild(el); }
    el.innerHTML = `<a class="ab-all" href="/design">All proposals</a><span aria-current="page">Proposal ${esc(p.label)}</span>${(p.siblings || []).map(([l, h]) =>
      `<a href="${esc(withRole(h))}">${esc(l)}</a>`).join('')}`;
  }

  // Popovers: one open at a time, closed by outside click or Escape
  function toggle(btnId, popId, force) {
    const btn = $(btnId), pop = $(popId);
    const open = force ?? pop.hidden;
    document.querySelectorAll('.appbar .ab-pop').forEach((x) => { if (x !== pop) x.hidden = true; });
    document.querySelectorAll('.appbar [aria-expanded]:not(#thBtn)').forEach((b) => { if (b !== btn) b.setAttribute('aria-expanded', 'false'); });
    pop.hidden = !open; btn.setAttribute('aria-expanded', String(open));
  }

  // Palette
  let palItems = [], palSel = 0;
  function allItems() {
    const pages = opts.groups ? opts.groups().flatMap((g) => g.items.filter((n) => n.href && (!n.key || n.key !== opts.current)).map((n) => ({ group: g.label || 'Go to', label: n.label, icon: n.icon, href: withRole(n.href), sub: n.sub || 'page' })))
      : visibleNav().filter((n) => n.href && n.key !== opts.current).map((n) => ({ group: 'Go to', label: n.long || n.label, icon: n.icon, href: withRole(n.href), sub: 'page' }));
    const own = (opts.items ? opts.items() : []);
    const themes = themeOn() ? window.Themes.list.map((x) => ({ group: 'Theme', label: 'Theme: ' + x.name, sub: x.id === window.Themes.saved() ? 'Current' : x.sans, icon: 'grid', run: () => { window.Themes.set(x.id); themeRefresh(); } })) : [];
    return own.concat(pages, themes);
  }
  function renderPal() {
    const q = $('abPalQ').value.trim().toLowerCase();
    palItems = allItems().filter((x) => !q || (x.label + ' ' + (x.sub || '') + ' ' + x.group).toLowerCase().includes(q)).slice(0, 40);
    palSel = Math.min(palSel, Math.max(0, palItems.length - 1));
    let html = '', grp = null;
    palItems.forEach((x, i) => {
      if (x.group !== grp) { grp = x.group; html += `<li class="ab-grp" role="presentation">${esc(grp)}</li>`; }
      html += `<li role="option" id="abOpt${i}" data-i="${i}" aria-selected="${i === palSel}">${icon(x.icon || 'arrow')}<span>${esc(x.label)}</span><small>${esc(x.sub || '')}</small></li>`;
    });
    $('abPalList').innerHTML = html || '<li class="ab-none" role="presentation">Nothing matches.</li>';
    $('abPalQ').setAttribute('aria-activedescendant', palItems.length ? 'abOpt' + palSel : '');
    const on = $('abPalList').querySelector('[aria-selected="true"]'); if (on) on.scrollIntoView({ block: 'nearest' });
  }
  function closePops() {
    document.querySelectorAll('.appbar .ab-pop').forEach((p) => { p.hidden = true; });
    document.querySelectorAll('.appbar [aria-expanded]:not(#thBtn)').forEach((b) => b.setAttribute('aria-expanded', 'false'));
  }
  function openPal() {
    closePops();
    if (thOpen) setThemeOpen(false, false);
    $('abScrim').hidden = false; $('abPal').hidden = false;
    $('abPalQ').value = ''; palSel = 0; renderPal(); $('abPalQ').focus();
  }
  function closePal() { $('abScrim').hidden = true; $('abPal').hidden = true; }
  function choose(i) {
    const x = palItems[i]; if (!x) return;
    closePal();
    if (x.run) x.run(); else if (x.href) location.href = x.href;
  }

  function mountPal() {
    const scrim = document.createElement('div'); scrim.className = 'ab-scrim'; scrim.id = 'abScrim'; scrim.hidden = true;
    const pal = document.createElement('div'); pal.className = 'ab-pal'; pal.id = 'abPal'; pal.hidden = true;
    pal.setAttribute('role', 'dialog'); pal.setAttribute('aria-label', 'Jump to'); pal.setAttribute('aria-modal', 'true');
    pal.innerHTML = `<input id="abPalQ" placeholder="Jump to a page or a record…" autocomplete="off" role="combobox" aria-expanded="true" aria-controls="abPalList">
      <ul id="abPalList" role="listbox"></ul>
      <footer><span><kbd>↑</kbd> <kbd>↓</kbd> move</span><span><kbd>Enter</kbd> open</span><span><kbd>Esc</kbd> close</span></footer>`;
    document.body.append(scrim, pal);
    scrim.addEventListener('click', closePal);
    $('abPalQ').addEventListener('input', () => { palSel = 0; renderPal(); });
    $('abPalList').addEventListener('click', (e) => { const li = e.target.closest('[data-i]'); if (li) choose(+li.dataset.i); });
    $('abPalQ').addEventListener('keydown', (e) => {
      if (e.key === 'ArrowDown') { e.preventDefault(); palSel = Math.min(palSel + 1, palItems.length - 1); renderPal(); }
      if (e.key === 'ArrowUp') { e.preventDefault(); palSel = Math.max(palSel - 1, 0); renderPal(); }
      if (e.key === 'Enter') { e.preventDefault(); choose(palSel); }
    });
  }

  function mount(o) {
    opts = o || {};
    if (opts.extraRoles) addExtra(opts.extraRoles);
    render(); renderProto(); mountPal(); bindTheme(); mounted = true;
    addEventListener('resize', fit);
    if (document.fonts && document.fonts.ready) document.fonts.ready.then(fit);
    document.addEventListener('click', (e) => {
      if (e.target.closest('#abMenuBtn')) return toggle('abMenuBtn', 'abMenu');
      if (e.target.closest('#abUserBtn')) return toggle('abUserBtn', 'abUser');
      if (e.target.closest('#abJump')) return openPal();
      const gb = e.target.closest('[data-ab-group]');
      if (gb) return toggle(gb.id, gb.dataset.abGroup);
      const tb = e.target.closest('[data-mode-set]');
      if (tb) { setMode(tb.dataset.modeSet); return; }
      const rb = e.target.closest('[data-role]');
      if (rb) { setRole(rb.dataset.role); return; }
      if (!e.target.closest('.ab-pop')) closePops();
    });
    document.addEventListener('keydown', (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); $('abPal').hidden ? openPal() : closePal(); }
      if (e.key === 'Escape') {
        if (!$('abPal').hidden) closePal();
        const open = document.querySelector('.appbar [aria-expanded="true"]:not(#thBtn)');
        if (open) { closePops(); open.focus(); }
      }
    });
    addEventListener('hashchange', () => { render(); renderProto(); dispatchEvent(new CustomEvent('appbar:role', { detail: role() })); });
  }

  window.Appbar = { mount, mode, setMode, role, roleKey, setRole, withRole, icon, NAV, ROLES, EXTRA_ROLES, open: openPal };
})();
