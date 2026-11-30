// Sample OSCAL Package of the Payroll System, shared by the three proposals (fictional).
window.OSCAL = {
  system: 'Payroll', state: 'Onboarded', generatedAt: '2026-11-29T09:12:00Z', version: 'unreleased', docId: '3f2b1c7e-5a1d-4c0e-9a31-7d6f0e2b84aa',
  audit: { title: 'Q4 audit', closed: '12 Nov 2026', auditor: 'Eva Nyström' },
  // status: Fulfilled | In progress | Not met | Waived. who: System | Organization | Provider (Nordic Cloud).
  rows: [
    { code: 'A.5.15', title: 'Access control', uuid: '9c1e0a42-77b0-4d1f-b6d5-0a1f3e5c2d11', status: 'In progress', source: 'System', overrides: false, finding: 'Observation',
      entries: [{ comp: 'Payroll application', os: 'implemented', app: 'In progress', note: 'Role-based access with quarterly review. The 2026 review is not yet signed off.' }] },
    { code: 'A.5.23', title: 'Cloud services security', uuid: '1b7d4e90-3c2a-49d8-8f10-5e6a7b9c0d22', status: 'Fulfilled', source: 'Provider', overrides: false, finding: 'Conforming',
      entries: [{ comp: 'Nordic Cloud hosting', os: 'implemented', app: 'Fulfilled', inherited: true, note: 'Inherits what the Component Definition provides.' },
                { comp: 'Payroll application', os: 'implemented', app: 'Fulfilled', satisfied: true, note: 'Satisfies the Provider’s responsibility: key management.' }] },
    { code: 'A.8.5', title: 'Secure authentication', uuid: '5d2a8f13-91bc-4e67-a0c4-2f8e1d3b7a33', status: 'Fulfilled', source: 'Organization', overrides: true, finding: 'Observation',
      entries: [{ comp: 'Organization identity service', os: 'implemented', app: 'Fulfilled', inherited: true, note: 'Single sign-on with MFA, provided by the Organization.' },
                { comp: 'Payroll application', os: 'implemented', app: 'Fulfilled', note: 'Own status overrides the inherited one: MFA enforced for payroll approvers.' }] },
    { code: 'A.8.13', title: 'Information backup', uuid: '7e4c6b25-d8f3-4a90-b1e7-9c0a2f4d6b44', status: 'Fulfilled', source: 'System', overrides: false, finding: null,
      entries: [{ comp: 'Payroll application', os: 'implemented', app: 'Fulfilled', note: 'Nightly encrypted backups, restore tested in October.' }] },
    { code: 'A.8.8', title: 'Technical vulnerabilities', uuid: 'a3f9d1c6-2e5b-4b78-8d09-1c7e3a5f9b55', status: 'Waived', source: 'System', overrides: false, finding: null, risk: 'Unpatched build server',
      entries: [{ comp: 'Payroll application', os: 'not-applicable', app: 'Waived', risk: 'c8a1e4b2-6d37-4f95-a2b0-3e9d5c7f1a66', note: 'Waived while the build server Risk is accepted.' }] },
    { code: 'A.8.15', title: 'Logging', uuid: 'e6b2c8a7-4f19-4d3e-9b52-8a0d6c1e7f77', status: 'Not met', source: 'System', overrides: false, finding: 'Non-conformity',
      entries: [] },
  ],
  plan: ['Interview the payroll team about access reviews', 'Examine backup restore logs', 'Test logging configuration on the production tenant'],
  findings: [
    { code: 'A.5.15', kind: 'Observation', text: 'Access review for 2026 started but not signed off.', obs: ['Access review 2025 (examine; collected 3 Mar 2026)', 'Interview with Jon Berg (interview; 10 Nov 2026)'], by: 'Eva Nyström' },
    { code: 'A.8.5', kind: 'Observation', text: 'MFA is enforced for approvers, not for read-only users.', obs: ['MFA policy (examine; collected 1 Aug 2026)'], by: 'Eva Nyström' },
    { code: 'A.8.15', kind: 'Non-conformity', text: 'Application logs are not forwarded to the central log store.', obs: ['Logging configuration (test; collected 12 Nov 2026)'], by: 'Eva Nyström' },
    { code: 'A.5.23', kind: 'Conforming', text: 'Provider responsibilities are covered by the Component Definition.', obs: ['Nordic Cloud attestation (examine; collected 20 Oct 2026)'], by: 'Eva Nyström' },
  ],
  poam: [
    { title: 'Unpatched build server', status: 'Accepted', uuid: 'c8a1e4b2-6d37-4f95-a2b0-3e9d5c7f1a66', findings: ['A.8.8'], note: 'Accepted by Lena Holm until the Q1 maintenance window.' },
    { title: 'Logs not forwarded', status: 'Open', uuid: 'd2f7a9b3-1c48-4e06-8b6d-5a3e9c1f7d88', findings: ['A.8.15'], note: 'Owner Jon Berg; milestone: forwarding enabled by 15 Dec 2026.' },
  ],
};
window.OSCAL.chip = (s) => ({ 'Fulfilled': 'success', 'In progress': 'warn', 'Not met': 'danger', 'Waived': 'plain', 'Conforming': 'success', 'Observation': 'warn', 'Non-conformity': 'danger', 'Open': 'danger', 'Accepted': 'warn' })[s] || 'plain';
