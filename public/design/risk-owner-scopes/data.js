// Sample Business Risk Owners and their scope. Rules as in the app: Business Units and Frameworks are independent axes, a
// Business Risk Owner sees the UNION of the Systems that declare an assigned Business Unit and the Systems that have an assigned
// Framework in scope; the base Framework (ISO 27001) is in every System's scope, so owning it means seeing every System;
// an owner with no scope sees nothing; a deactivated User keeps what they hold (it can be removed) but can't be given more.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  // [name, [business units], [non-base frameworks]]
  const SYS = [
    ['ServiceNow', ['IT Operations'], ['NIS2', 'CCM']], ['Payroll Portal', ['Finance', 'HR'], ['GDPR']], ['Expense Tool', ['Finance'], ['DORA']],
    ['Data Warehouse', ['Finance', 'IT Operations'], ['NIS2', 'SOC 2']], ['HR Archive', ['HR'], ['GDPR']], ['Intranet CMS', ['HR', 'Marketing'], ['GDPR']],
    ['Legacy CRM', ['IT Operations', 'Sales'], ['GDPR']], ['Vendor Portal', ['IT Operations'], ['NIS2', 'CCM']], ['Quote Builder', ['Sales'], ['PCI DSS']],
    ['Contract Vault', ['Legal'], ['GDPR']], ['Invoice Hub', ['Finance'], ['PCI DSS', 'DORA']], ['ERP Core', ['Finance'], ['NIS2', 'DORA']],
  ].map(([name, bus, fws]) => ({ name, bus, fws }));
  const units = ['Finance', 'HR', 'IT Operations', 'Sales', 'Legal', 'Marketing'];
  const frameworks = ['ISO 27001:2022', 'GDPR', 'NIS2', 'PCI DSS', 'DORA', 'CCM', 'SOC 2']; // the first is the base Framework
  const BASE = frameworks[0];
  const owners = [
    { id: 'o1', name: 'Lena Holm', email: 'lena.holm@example.se', bus: ['Finance', 'HR'], fws: ['GDPR'] },
    { id: 'o2', name: 'Nils Åberg', email: 'nils.aberg@example.se', bus: ['IT Operations'], fws: ['NIS2', 'CCM'] },
    { id: 'o3', name: 'Elin Dahl', email: 'elin.dahl@example.se', bus: [], fws: [] },
    { id: 'o4', name: 'Oskar Nyberg', email: 'oskar.nyberg@example.se', bus: [], fws: ['ISO 27001:2022'] },
    { id: 'o5', name: 'Gustav Rask', email: 'gustav.rask@example.se', bus: ['Sales'], fws: [], deactivated: true },
  ];
  const sees = (o) => o.fws.includes(BASE) ? SYS.slice() : SYS.filter((s) => s.bus.some((b) => o.bus.includes(b)) || s.fws.some((f) => o.fws.includes(f)));
  const unitSystems = (u) => SYS.filter((s) => s.bus.includes(u)), fwSystems = (f) => f === BASE ? SYS.slice() : SYS.filter((s) => s.fws.includes(f));
  const uncovered = () => SYS.filter((s) => !owners.some((o) => !o.deactivated && sees(o).includes(s)));
  const toggle = (o, axis, v) => { const a = o[axis], i = a.indexOf(v); if (i >= 0) { a.splice(i, 1); return 'removed'; } if (o.deactivated) return 'refused'; a.push(v); return 'added'; };
  const state = (o) => o.fws.includes(BASE) ? ['done', 'Sees every System'] : sees(o).length ? ['success', `Sees ${sees(o).length} of ${SYS.length} Systems`] : ['warn', 'Sees nothing yet'];
  const initials = (n) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const label = (o) => o.name + (o.deactivated ? ' (deactivated)' : '');
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const gate = () => `<section class="card gate"><div class="done-state"><svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><rect x="14" y="25" width="28" height="20" rx="4" stroke="var(--accent)" stroke-width="3"/><path d="M20 25v-5a8 8 0 0 1 16 0v5" stroke="var(--accent)" stroke-width="3"/></svg>
    <h3>Only Admins can manage Business Risk Owner assignments.</h3><p>You are acting as ${esc(Appbar.role().person)}, ${esc(Appbar.role().label)}. You see Risks and compliance for the scope an Admin assigned you; assigning it is an Admin page.</p>
    <button class="btn primary" type="button" onclick="Appbar.setRole('ADMIN')">Act as Admin</button></div></section>`;
  if (!/role=/.test(location.hash)) window.history.replaceState(null, '', '#role=ADMIN');
  window.RO = { SYS, units, frameworks, BASE, owners, sees, unitSystems, fwSystems, uncovered, toggle, state, initials, label, plural, gate, esc };
})();
