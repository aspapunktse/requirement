// Sample Review Groups for the three proposals, with the rules the app keeps: a Framework is tied to at most one group,
// an Internal Auditor can't be a member, the base Framework can't be tied, a group can't be deleted while tied to a Framework,
// and a tied group with no members keeps its Review Step, which then only an Admin can decide.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const users = [
    { id: 'u1', name: 'Marcus Lindqvist', email: 'marcus.lindqvist@example.se', role: 'System Owner' },
    { id: 'u2', name: 'Sara Ek', email: 'sara.ek@example.se', role: 'Reviewer' },
    { id: 'u3', name: 'Johan Berg', email: 'johan.berg@example.se', role: 'Risk Owner' },
    { id: 'u4', name: 'Lena Holm', email: 'lena.holm@example.se', role: 'Business Risk Owner' },
    { id: 'u5', name: 'Anna Sjöberg', email: 'anna.sjoberg@example.se', role: 'Compliance Manager' },
    { id: 'u6', name: 'Karin Ode', email: 'karin.ode@example.se', role: 'Reviewer' },
    { id: 'u7', name: 'Tobias Wall', email: 'tobias.wall@example.se', role: 'System Owner' },
    { id: 'u8', name: 'Default Admin', email: 'admin@example.se', role: 'Admin' },
  ]; // Eva Nyström is an Internal Auditor, so she is never offered
  // Non-base Frameworks only; `systems` is how many Systems have it in scope; `group` is the Review Group it is tied to
  const frameworks = [
    { id: 'f1', name: 'GDPR', version: '2016', systems: 14, group: 'g1' },
    { id: 'f2', name: 'ISO 27701', version: '2019', systems: 9, group: 'g1' },
    { id: 'f3', name: 'NIS2', version: '2022', systems: 11, group: 'g2' },
    { id: 'f4', name: 'DORA', version: '2022', systems: 5, group: 'g2' },
    { id: 'f5', name: 'PCI DSS', version: '4.0', systems: 3, group: 'g3' },
    { id: 'f6', name: 'CCM', version: '4.0', systems: 7, group: null },
    { id: 'f7', name: 'SOC 2', version: '2017', systems: 4, group: null },
  ];
  const groups = [
    { id: 'g1', name: 'Privacy Review Group', description: 'Reviews personal-data Controls on behalf of GDPR and ISO 27701.', members: ['u5', 'u2'] },
    { id: 'g2', name: 'Resilience Review Group', description: 'Operational resilience and incident Controls for NIS2 and DORA.', members: ['u3', 'u6', 'u2'] },
    { id: 'g3', name: 'Payments Review Group', description: 'Cardholder-data Controls for PCI DSS.', members: [] },
    { id: 'g4', name: 'Cloud Review Group', description: '', members: ['u7'] },
  ];
  const label = (f) => f.version ? `${f.name}:${f.version}` : f.name;
  const user = (id) => users.find((u) => u.id === id);
  const group = (id) => groups.find((g) => g.id === id);
  const fwOf = (g) => frameworks.filter((f) => f.group === g.id);
  const systemsOf = (g) => fwOf(g).reduce((n, f) => n + f.systems, 0);
  const emptyTied = (g) => g.members.length === 0 && fwOf(g).length > 0;
  const initials = (n) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const av = (u) => `<span class="av" title="${esc(u.name)}">${esc(initials(u.name))}</span>`;
  // The Review Step warning text from ReviewGroupEmptyWarning
  const warnText = (g) => `${esc(g.name)} has no members: only an Admin can decide its Review Step.`;

  function nameError(name, except) {
    const n = name.trim();
    if (!n) return 'Name is required';
    if (groups.some((g) => g.id !== except && g.name.toLowerCase() === n.toLowerCase())) return 'A Review Group with that name already exists';
    return '';
  }
  const add = (name, description) => { const g = { id: 'g' + Date.now() + groups.length, name: name.trim(), description: (description || '').trim(), members: [] }; groups.push(g); return g; };
  const addMember = (g, uid) => { if (!g.members.includes(uid)) g.members.push(uid); };
  const removeMember = (g, uid) => { g.members = g.members.filter((m) => m !== uid); };
  const tie = (fid, gid) => { frameworks.find((f) => f.id === fid).group = gid; };
  const untie = (fid) => { frameworks.find((f) => f.id === fid).group = null; };
  // Production refuses with 409 while the group is tied to any Framework
  const remove = (g) => { if (fwOf(g).length) return { error: `${g.name} is tied to ${fwOf(g).length} Framework${fwOf(g).length === 1 ? '' : 's'} and can't be deleted. Untie ${fwOf(g).length === 1 ? 'it' : 'them'} first.` }; groups.splice(groups.indexOf(g), 1); return {}; };

  // Production shows non-Admins only the sentence; the proposals add a way back to Admin
  const gate = () => `<section class="card gate"><div class="done-state"><svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><rect x="14" y="25" width="28" height="20" rx="4" stroke="var(--accent)" stroke-width="3"/><path d="M20 25v-5a8 8 0 0 1 16 0v5" stroke="var(--accent)" stroke-width="3"/></svg>
    <h3>Only Admins can manage Review Groups.</h3><p>You are acting as ${esc(Appbar.role().person)}, ${esc(Appbar.role().label)}. A Compliance Manager can tie a Framework to a group from the Framework page; creating groups and managing members is an Admin page.</p>
    <button class="btn primary" type="button" onclick="Appbar.setRole('ADMIN')">Act as Admin</button></div></section>`;
  if (!/role=/.test(location.hash)) history.replaceState(null, '', '#role=ADMIN');
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;

  window.RG = { users, frameworks, groups, label, user, group, fwOf, systemsOf, emptyTied, av, warnText, nameError, add, addMember, removeMember, tie, untie, remove, gate, esc, plural, initials };
})();
