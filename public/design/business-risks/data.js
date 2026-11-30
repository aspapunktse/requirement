// Example data for the Business Risk Owner proposals, shaped like /api/business-risk-owner/{compliance,portfolio,risks}.
// Lena Holm is assigned two Business Units and two Frameworks; everything below is already limited to that scope.
// Compliance = Requirements Met / applicable, pooled across Systems; the base Framework is the headline when no Framework is chosen.
window.BRO = (function () {
  const frameworks = [{ id: 'iso', name: 'ISO/IEC 27001', version: '2022', base: true }, { id: 'nis2', name: 'NIS2', version: 'Directive 2022/2555' }];
  const businessUnits = [{ id: 'fin', name: 'Finance' }, { id: 'hr', name: 'HR' }];
  const STATUS = { DRAFT: ['Draft', ''], IN_REVIEW: ['In review', 'warn'], APPROVED: ['ATO', 'success'], REJECTED: ['Rejected', 'danger'], ONBOARDED: ['Onboarded', 'done'] };
  const systems = [
    { id: 's1', name: 'Payroll Portal', vendor: 'Visma', bu: 'hr', status: 'REJECTED', iso: [41, 58], nis2: [12, 20] },
    { id: 's2', name: 'HR Archive', vendor: null, bu: 'hr', status: 'ONBOARDED', iso: [52, 60], nis2: [15, 20] },
    { id: 's3', name: 'Workday', vendor: 'Workday', bu: 'hr', status: 'ONBOARDED', iso: [55, 58], nis2: [17, 20] },
    { id: 's4', name: 'Recruit Hub', vendor: 'Teamtailor', bu: 'hr', status: 'DRAFT', iso: [20, 58], nis2: [5, 20] },
    { id: 's5', name: 'SAP S/4HANA', vendor: 'SAP', bu: 'fin', status: 'ONBOARDED', iso: [53, 60], nis2: [16, 20] },
    { id: 's6', name: 'Expense Tool', vendor: 'Pleo', bu: 'fin', status: 'APPROVED', iso: [48, 58], nis2: [14, 20] },
    { id: 's7', name: 'Bank Gateway', vendor: null, bu: 'fin', status: 'IN_REVIEW', iso: [36, 60], nis2: [10, 20] },
  ];
  const SOURCES = { REQUIREMENT_NONCONFORMANCE: 'Requirement non-conformance', AUDIT_FINDING: 'Audit finding', AD_HOC: 'Ad hoc' };
  const risks = [
    { id: 'r1', sys: 's1', title: 'Backup evidence missing for A.8.13', desc: 'No evidence that a restore of the payroll database has been tested.', sev: 'HIGH', lik: 'MEDIUM', status: 'OPEN', source: 'REQUIREMENT_NONCONFORMANCE', from: 'A.8.13 Information backup' },
    { id: 'r2', sys: 's1', title: 'MFA not required for ordinary users', desc: 'Users on the office network sign in with a password only.', sev: 'MEDIUM', lik: 'MEDIUM', status: 'OPEN', source: 'AUDIT_FINDING', from: 'A.8.5 Secure authentication' },
    { id: 'r3', sys: 's2', title: 'Encryption key stored beside HR Archive data', desc: 'A copy of the volume would be readable with the key beside it.', sev: 'CRITICAL', lik: 'MEDIUM', status: 'OPEN', source: 'AUDIT_FINDING', from: 'A.8.24 Use of cryptography' },
    { id: 'r4', sys: 's5', title: 'Single administrator for batch jobs', desc: 'One person can change and run financial batch jobs.', sev: 'MEDIUM', lik: 'LOW', status: 'ACCEPTED', source: 'AD_HOC', from: null },
    { id: 'r5', sys: 's6', title: 'No supplier exit plan for Expense Tool', desc: 'The vendor holds the only copy of receipt images.', sev: 'MEDIUM', lik: 'HIGH', status: 'MITIGATED', source: 'REQUIREMENT_NONCONFORMANCE', from: 'A.5.23 Cloud services' },
    { id: 'r6', sys: 's7', title: 'No tested restore of payment files', desc: 'Payment files are backed up but never restored in a test.', sev: 'HIGH', lik: 'HIGH', status: 'OPEN', source: 'REQUIREMENT_NONCONFORMANCE', from: 'A.8.13 Information backup' },
    { id: 'r7', sys: 's7', title: 'Vendor sunset announced for 2027', desc: 'The bank has announced the end of the current gateway protocol.', sev: 'MEDIUM', lik: 'MEDIUM', status: 'OPEN', source: 'AD_HOC', from: null },
  ];
  const pct = (m, a) => a ? Math.round(m / a * 100) : null;
  const sysById = (id) => systems.find((s) => s.id === id);
  // bu / fw '' = all assigned
  function view(bu, fw) {
    const fwObj = frameworks.find((f) => f.id === fw) || frameworks.find((f) => f.base);
    const ss = systems.filter((s) => !bu || s.bu === bu);
    const rs = risks.filter((r) => ss.some((s) => s.id === r.sys));
    const pool = (f) => { const m = ss.reduce((n, s) => n + s[f][0], 0), a = ss.reduce((n, s) => n + s[f][1], 0); return { met: m, applicable: a, pct: pct(m, a) }; };
    return { fw: fwObj, systems: ss.map((s) => ({ ...s, pct: pct(s[fwObj.id][0], s[fwObj.id][1]), met: s[fwObj.id][0], applicable: s[fwObj.id][1], open: risks.filter((r) => r.sys === s.id && r.status === 'OPEN').length })), risks: rs, total: pool(fwObj.id), byFramework: frameworks.filter((f) => !fw || f.id === fw).map((f) => ({ f, ...pool(f.id) })) };
  }
  const word = (v) => v.charAt(0) + v.slice(1).toLowerCase();
  const sevTone = (s) => s === 'CRITICAL' || s === 'HIGH' ? 'danger' : s === 'MEDIUM' ? 'warn' : '';
  const statusTone = (s) => s === 'OPEN' ? 'warn' : s === 'CLOSED' || s === 'MITIGATED' ? 'success' : '';
  const fwLabel = (f) => `${f.name} (${f.version})`;
  const tone = (p) => p == null ? '' : p < 60 ? 'low' : p < 80 ? 'mid' : '';
  const fmt = (p) => p == null ? 'n/a' : p + '%';
  const allowed = (k) => k === 'BUSINESS_RISK_OWNER' || k === 'ADMIN';
  return { tone, fmt, allowed, frameworks, businessUnits, STATUS, SOURCES, systems, risks, view, sysById, word, sevTone, statusTone, fwLabel };
})();
