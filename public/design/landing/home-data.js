// Example data that only proposal D reads, on top of data.js: the areas of the app in plain words, the tasks the current
// Home misses, and what sits below the work (standing, latest changes). Counts agree with data.js: 38 Systems, 12 open Risks.
(function () {
  const D = window.LANDING, d = (p) => `/design/${p}.html`;
  // Version one is for internal roles only (product owner, 2026-12-23)
  D.roles = D.roles.filter((r) => !r.external);
  const role = (k) => D.roles.find((r) => r.key === k);

  // Work the current Home calls "nothing": Risks without an owner, and an audit that was never launched
  role('RISK_FACILITATOR').items.push({ id: 'rf3', kind: 'Risk', title: '5 Risks have no owner', from: 'Risk register', role: 'the whole Organization', system: true, lane: 'you', due: null, asked: 12, status: 'Needs an owner', ask: 'Nobody can accept or mitigate these Risks until each one has an owner.', facts: [['Without an owner', '5 of 12 open Risks'], ['Highest severity', 'High'], ['Oldest', '6 weeks']], open: ['Name the owners', d('risk-appetite/proposal-a')], act: [], next: ['Each new owner gets the Risk as a task', 'They accept it or plan the mitigation'] });
  role('INTERNAL_AUDITOR').items.push({ id: 'ia5', kind: 'Internal Audit', title: 'Q1 Supplier security', from: 'Eva Nyström', role: 'Internal Auditor', lane: 'you', due: 14, asked: 11, status: 'Draft', ask: 'The scope is set. Check-up questions are missing for 3 of 8 Controls.', facts: [['Controls in scope', '8'], ['Questions written', '5 of 8 Controls'], ['Systems', '6']], open: ['Continue the draft', d('audit/proposal-a')], act: [], next: ['You launch the audit', 'System Owners answer their Check-ups', 'You evaluate the answers'] });
  // A Reviewer decides on the System's review page, with every Control in view
  role('REVIEWER').items.filter((i) => i.kind === 'System' && i.lane === 'you').forEach((i) => { i.open = ['Open the review', d('evaluation/proposal-a')]; i.act = []; i.need = null; i.you = 'You approve or reject'; });

  const AUDIT = ['INTERNAL_AUDITOR', 'COMPLIANCE_MANAGER', 'ADMIN', 'RISK_OWNER'];
  D.areas = (key) => {
    const can = (i) => !i.only || i.only.includes(key);
    return [
      { items: [{ key: 'home', label: 'Home', icon: 'home', href: d('landing/proposal-d') }], home: true },
      { label: 'Systems and data', items: [
        { label: 'Systems', sub: 'Every system and cloud solution, and whether it is approved', icon: 'system', href: d('systems/proposal-a') },
        { label: 'Information Types', sub: 'What you can store, and where it may go', icon: 'infotype', href: d('information-types/proposal-a') },
        { label: 'Document Requirements', sub: 'Which documents a System must have', icon: 'columns', href: null }] },
      { label: 'Rules we follow', items: [
        { label: 'Frameworks', sub: 'The standards we are held to, such as ISO 27001', icon: 'framework', href: d('frameworks/proposal-a') },
        { label: 'Controls', sub: 'What each rule asks of a System or the Organization', icon: 'control', href: d('controls/proposal-a') },
        { label: 'Statement of Applicability', sub: 'Which Controls apply to us, and why', icon: 'soa', href: d('soa/proposal-a') },
        { label: 'Compliance Boundaries', sub: 'Which Systems each certificate covers', icon: 'boundary', href: d('boundaries/proposal-c') }] },
      { label: 'Risks and checks', items: [
        { label: 'My Business Risks', sub: 'Open Risks in the part you answer for', icon: 'risk', href: d('business-risks/proposal-a'), only: ['BUSINESS_RISK_OWNER'] },
        { label: 'Risks', sub: 'What could go wrong, and who decides on it', icon: 'risk', href: d('risk-appetite/proposal-a') },
        { label: 'Check-ups', sub: 'Questions that test if a Control still works', icon: 'checkup', href: d('check-ups/proposal-a') },
        { label: 'Internal Audits', sub: 'Planned reviews of how well we follow the rules', icon: 'audit', href: d('audit/list-a'), only: AUDIT },
        { label: 'Corrective actions', sub: 'Fixes that an audit asked for', icon: 'arrow', href: d('corrective-actions/proposal-a'), only: ['INTERNAL_AUDITOR'] }] },
      { items: [
        { label: 'Help', sub: 'How the app works, and what the words mean', icon: 'help', href: d('help/proposal-a') },
        { label: 'Admin', sub: 'Users, groups, catalogs and settings', icon: 'admin', href: d('deployment-facets/proposal-a'), only: ['ADMIN'] }] },
    ].map((g) => ({ ...g, items: g.items.filter(can) }));
  };

  const systems = ['38 Systems by status', [['Onboarded', 21], ['Being assessed', 8], ['Approved', 5], ['Awaiting review', 3], ['Rejected', 1]]];
  const risks = ['12 open Risks by severity', [['Critical', 2], ['High', 4], ['Medium', 5], ['Low', 1]]];
  const below = {
    SYSTEM_OWNER: [['Your 4 Systems by status', [['Onboarded', 2], ['Awaiting review', 1], ['Rejected', 1]]], [['Sara Ek sent Payroll Portal back', 2], ['Eva Nyström asked about logging on ServiceNow', 6], ['You submitted Entra ID SSO', 8]]],
    REVIEWER: [systems, [['Lena Holm replied about key rotation', 1], ['Ahmed Rahimi submitted Customer Portal', 3], ['Marcus Lindqvist submitted Entra ID SSO', 8]]],
    RISK_OWNER: [risks, [['Ahmed Rahimi asked for a waiver on Fleet Telematics', 4], ['Lena Holm reported a mitigation done on Treasury Gateway', 5], ['Marcus Lindqvist asked you to accept a Risk', 5]]],
    RISK_FACILITATOR: [risks, [['A Risk was raised on Customer Portal', 4], ['Johan Berg took over a Risk on Payroll Portal', 9]]],
    BUSINESS_RISK_OWNER: [['5 open Risks in Finance by severity', [['Critical', 2], ['High', 2], ['Medium', 1]]], [['The report for Finance was drafted', 3], ['A Risk on Payroll Portal passed its deadline', 3]]],
    COMPLIANCE_MANAGER: [['124 Controls by description', [['Described', 109], ['In progress', 11], ['Not started', 4]]], [['Johan Berg described A.8.20 Network security', 2], ['Nordvik Hosting’s review became overdue', 4]]],
    INTERNAL_AUDITOR: [['5 Internal Audits by status', [['Launched', 3], ['Draft', 2]]], [['Marcus Lindqvist answered a Check-up', 1], ['The last answer arrived in Q3 Access control', 5]]],
    ADMIN: [['42 users by role', [['System Owner', 24], ['Viewer', 6], ['Reviewer', 4], ['Risk Owner', 3], ['Other roles', 5]]], [['Eva Nyström submitted the plan for next year', 4], ['Sara Ek was added to Core Review Group', 7]]],
    VIEWER: [['21 Onboarded Systems by sensitivity', [['Internal', 11], ['Sensitive', 7], ['Highly Sensitive', 3]]], [['HR Archive was onboarded', 6], ['Card Issuing was onboarded', 13]]],
  };
  D.roles.forEach((r) => { [r.standing, r.changes] = below[r.key]; });
})();
