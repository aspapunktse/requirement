// Sample Business Units. Rules as in the app: a name is required and unique (409 "A Business Unit with that name already exists"),
// the description is optional, and a unit that any System declares can't be retired (409 "assigned to one or more Systems").
// Retiring removes the unit from the catalog. Business Units never change which Controls apply; they only group Systems for reporting.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const units = [
    { id: 'b1', name: 'Finance', description: 'Accounting, treasury and payroll.', systems: [['Payroll Portal', 'Marcus Lindqvist'], ['Expense Tool', 'Tobias Wall'], ['Data Warehouse', 'Johan Berg'], ['Invoice Hub', 'Marcus Lindqvist'], ['ERP Core', 'Johan Berg'], ['Treasury Desk', 'Tobias Wall']], owners: ['Lena Holm'] },
    { id: 'b2', name: 'HR', description: 'People, recruitment and payroll administration.', systems: [['Payroll Portal', 'Marcus Lindqvist'], ['HR Archive', 'Marcus Lindqvist'], ['Intranet CMS', 'Karin Ode']], owners: ['Lena Holm', 'Nils Åberg'] },
    { id: 'b3', name: 'IT Operations', description: 'Runs the platforms the rest of the business depends on.', systems: [['ServiceNow', 'Marcus Lindqvist'], ['Legacy CRM', 'Johan Berg'], ['Data Warehouse', 'Johan Berg'], ['Vendor Portal', 'Karin Ode']], owners: ['Nils Åberg'] },
    { id: 'b4', name: 'Sales', description: 'Customer-facing sales and account management.', systems: [['Legacy CRM', 'Johan Berg'], ['Quote Builder', 'Tobias Wall']], owners: [] },
    { id: 'b5', name: 'Marketing', description: '', systems: [['Intranet CMS', 'Karin Ode']], owners: [] },
    { id: 'b6', name: 'Legal', description: 'Contracts, privacy and regulatory affairs.', systems: [['Contract Vault', 'Anna Sjöberg']], owners: [] },
    { id: 'b7', name: 'Logistics', description: 'Warehouse and transport. The unit was merged into Operations in 2025.', systems: [], owners: [] },
    { id: 'b8', name: 'IT', description: '', systems: [], owners: [] },
  ];
  const by = (id) => units.find((u) => u.id === id);
  const nameError = (name, except) => { const n = name.trim(); if (!n) return 'Name is required'; if (units.some((u) => u.id !== except && u.name.toLowerCase() === n.toLowerCase())) return 'A Business Unit with that name already exists'; return ''; };
  const add = (name, description) => { const u = { id: 'b' + Date.now() + units.length, name: name.trim(), description: (description || '').trim(), systems: [], owners: [] }; units.push(u); return u; };
  const update = (u, name, description) => { u.name = name.trim(); u.description = (description || '').trim(); };
  const retireCheck = (u) => u.systems.length ? { blocked: true, error: `${u.name} is assigned to ${u.systems.length} System${u.systems.length === 1 ? '' : 's'} and can't be retired. A System's owner (or an Admin) removes it from the System's Business Units first.` } : { blocked: false };
  const retire = (u) => { const c = retireCheck(u); if (c.blocked) return { error: c.error }; units.splice(units.indexOf(u), 1); return {}; };
  const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
  const initials = (n) => n.split(' ').map((p) => p[0]).join('').slice(0, 2);
  const gate = () => `<section class="card gate"><div class="done-state"><svg width="56" height="56" viewBox="0 0 56 56" fill="none" aria-hidden="true"><rect x="14" y="25" width="28" height="20" rx="4" stroke="var(--accent)" stroke-width="3"/><path d="M20 25v-5a8 8 0 0 1 16 0v5" stroke="var(--accent)" stroke-width="3"/></svg>
    <h3>Only Admins can manage the Business Unit catalog.</h3><p>You are acting as ${esc(Appbar.role().person)}, ${esc(Appbar.role().label)}. Systems declare their Business Units during onboarding; the catalog itself is an Admin page.</p>
    <button class="btn primary" type="button" onclick="Appbar.setRole('ADMIN')">Act as Admin</button></div></section>`;
  if (!/role=/.test(location.hash)) window.history.replaceState(null, '', '#role=ADMIN');
  window.BU = { units, by, nameError, add, update, retireCheck, retire, plural, initials, gate, esc };
})();
