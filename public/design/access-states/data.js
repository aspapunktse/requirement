// Shared by the three proposals: the refusals the app shows today (one bare line each), grouped into four states.
// `line` is the sentence the page renders now. `allow` lists the roles that can open the page (src/components/app-nav.ts, src/lib/internal-audit-rules.ts).
(function () {
  const AUDIT_READERS = ['INTERNAL_AUDITOR', 'ADMIN', 'COMPLIANCE_MANAGER', 'RISK_OWNER'];
  const STATES = [
    { key: 'role', label: 'Refused by role', hint: 'The page needs a role you do not have.' },
    { key: 'nouser', label: 'Not signed in', hint: 'No acting user is picked.' },
    { key: 'missing', label: 'Not found', hint: 'The record is not there, or not yours.' },
    { key: 'closed', label: 'Closed or locked', hint: 'It exists, but can no longer be changed.' },
  ];
  const EX = [
    { state: 'role', id: 'users', title: 'Users', path: '/admin/users', allow: ['ADMIN'], line: 'Only Admins can manage Users.', does: 'add Users, change their roles and deactivate them', help: ['Manage Users', 'manage-users'] },
    { state: 'role', id: 'audits', title: 'Internal Audits', path: '/internal-audits', allow: AUDIT_READERS, line: 'Internal Audits are not available to your role.', does: 'read Internal Audits and their Check-ups', help: ['Answer a Check-up', 'answer-check-up'] },
    { state: 'role', id: 'audit-new', title: 'New Internal Audit', path: '/internal-audits/new', allow: ['INTERNAL_AUDITOR'], line: 'Only an Internal Auditor can create an Internal Audit.', does: 'plan and create an Internal Audit', help: ['Evaluate a Check-up', 'evaluate-check-up'] },
    { state: 'role', id: 'brm', title: 'My Business Risks', path: '/business-risk-owner', allow: ['BUSINESS_RISK_OWNER', 'ADMIN'], line: 'Only Business Risk Owners and Admins can view this dashboard.', does: 'see the Risks of the Business Units they own', help: ['Run a Risk Analysis', 'run-risk-analysis'] },
    { state: 'nouser', id: 'home', title: 'Home', path: '/home', allow: [], line: 'Pick a user to act as first.', does: 'open any page', help: ['The life of a System', 'system-lifecycle'] },
    { state: 'nouser', id: 'checkup', title: 'Check-up', path: '/check-ups/ck-1042', allow: [], line: 'Pick a user to act as first.', does: 'answer a Check-up', help: ['Answer a Check-up', 'answer-check-up'] },
    { state: 'missing', id: 'audit', title: 'Edit Internal Audit', path: '/internal-audits/ia-77/edit', allow: ['INTERNAL_AUDITOR'], line: 'Internal Audit not found.', thing: 'Internal Audit', list: ['Internal Audits', '/internal-audits'], does: 'edit an Internal Audit', help: ['Evaluate a Check-up', 'evaluate-check-up'] },
    { state: 'missing', id: 'group', title: 'Review Group', path: '/admin/review-groups/rg-9', allow: ['ADMIN'], line: 'Review Group not found.', thing: 'Review Group', list: ['Review Groups', '/admin/review-groups'], does: 'manage Review Groups', help: ['Manage Review Groups', 'manage-review-groups'] },
    { state: 'missing', id: 'checkup-gone', title: 'Check-up', path: '/check-ups/ck-1042', allow: ['*'], line: 'This Check-up is not available to you.', thing: 'Check-up', list: ['Check-ups', '/check-ups'], ambiguous: true, does: 'answer a Check-up', help: ['Answer a Check-up', 'answer-check-up'] },
    { state: 'closed', id: 'oscal-ns', title: 'OSCAL Package, Payroll', path: '/systems/payroll/oscal-package', allow: ['*'], line: 'This System was not selected and is closed: it can no longer be changed unless an Admin reopens it.', closedBy: 'Not selected after a Comparison', reopen: 'ADMIN', does: 'review the OSCAL Package of a System', help: ['Compare candidates', 'compare-candidates'] },
    { state: 'closed', id: 'oscal-rej', title: 'OSCAL Package, Payroll', path: '/systems/payroll/oscal-package', allow: ['*'], line: 'This System was rejected and is closed: it can no longer be changed.', closedBy: 'Rejected at a gate', reopen: null, does: 'review the OSCAL Package of a System', help: ['Staged evaluation', 'staged-evaluation'] },
    { state: 'closed', id: 'audit-locked', title: 'Edit Internal Audit', path: '/internal-audits/ia-61/edit', allow: ['INTERNAL_AUDITOR'], line: 'An Internal Audit can only be edited or deleted while it is a draft (this one is closed).', closedBy: 'Internal Audit is closed', reopen: null, does: 'edit an Internal Audit', help: ['Evaluate a Check-up', 'evaluate-check-up'] },
  ];
  const roles = () => window.Appbar.ROLES;
  const label = (k) => roles().find((r) => r.key === k);
  // Who may open it: the role keys ('*' = every signed-in role).
  const allowed = (ex) => (ex.allow.includes('*') ? roles().map((r) => r.key) : ex.allow);
  // The nav items a role sees, as in app-nav.ts: Internal Audits for four roles, My Business Risks for one, Admin for Admin.
  const navFor = (key) => {
    const out = ['Home', 'Systems', 'Controls', 'Check-ups', 'Help'];
    if (AUDIT_READERS.includes(key)) out.splice(4, 0, 'Internal Audits');
    if (key === 'BUSINESS_RISK_OWNER') out.splice(4, 0, 'My Business Risks');
    if (key === 'ADMIN') out.push('Admin');
    return out;
  };
  window.Access = { STATES, EX, allowed, label, navFor, askRole: (ex) => label(allowed(ex)[0]), can: (ex, key) => allowed(ex).includes(key), byState: (s) => EX.filter((e) => e.state === s) };
})();
// The state switch: tabs with counts, then chips for the example pages in that state. Calls render(example) on every change
// and again when the acting role changes. Returns { ex() } for the current example.
Access.switcher = function (host, render) {
  let st = 'role', id = Access.byState('role')[0].id;
  const cur = () => Access.EX.find((e) => e.state === st && e.id === id);
  function draw() {
    host.innerHTML = `<div class="card"><div class="tabs" role="tablist" aria-label="State">${Access.STATES.map((s) => `<button role="tab" type="button" data-s="${s.key}" aria-selected="${s.key === st}">${s.label}<span class="n">${Access.byState(s.key).length}</span></button>`).join('')}</div>
      <div class="exs"><small>${Access.STATES.find((s) => s.key === st).hint} Example page:</small>${Access.byState(st).map((e) => `<button class="ex" type="button" data-id="${e.id}" aria-pressed="${e.id === id}">${Kit.esc(e.title)}</button>`).join('')}</div></div>`;
    render(cur());
  }
  host.addEventListener('click', (ev) => {
    const t = ev.target.closest('[data-s]'), x = ev.target.closest('[data-id]');
    if (t) { st = t.dataset.s; id = Access.byState(st)[0].id; draw(); }
    else if (x) { id = x.dataset.id; draw(); }
  });
  addEventListener('appbar:role', () => render(cur()));
  draw();
  return { ex: cur };
};
// Who is being refused: the acting role when it cannot open the page, else the first role that cannot (marked preview), so the state always shows.
Access.viewer = function (ex) {
  const cur = Appbar.role();
  if (ex.state !== 'role' && ex.state !== 'missing' && ex.state !== 'closed') return { role: cur, preview: false };
  if (ex.state === 'closed' && !ex.allow.length) return { role: cur, preview: false };
  if (ex.state === 'role' && Access.can(ex, cur.key)) return { role: Appbar.ROLES.find((r) => !Access.can(ex, r.key)), preview: true };
  return { role: cur, preview: false };
};
Access.avatar = (r) => `<span class="av" aria-hidden="true">${r.person.split(' ').map((p) => p[0]).join('').slice(0, 2)}</span>`;
Access.lock = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true"><circle cx="22" cy="22" r="20" stroke="var(--accent)" stroke-width="2.4"/><rect x="14" y="21" width="16" height="11" rx="2.5" stroke="var(--accent)" stroke-width="2.4"/><path d="M17.5 21v-3.5a4.5 4.5 0 0 1 9 0V21" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/></svg>';
Access.search = '<svg width="44" height="44" viewBox="0 0 44 44" fill="none" aria-hidden="true"><circle cx="22" cy="22" r="20" stroke="var(--accent)" stroke-width="2.4"/><circle cx="20" cy="20" r="7" stroke="var(--accent)" stroke-width="2.4"/><path d="M25.5 25.5L31 31" stroke="var(--accent)" stroke-width="2.4" stroke-linecap="round"/></svg>';
