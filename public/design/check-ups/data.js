// Example Check-ups for the three Check-ups proposals, shaped like getCheckUpDetail (src/lib/check-up-responses.ts).
// "Today" is 2026-11-29. Recipients are whoever owns the target: Marcus Lindqvist owns the Systems, Johan Berg is Control Owner of the Organization Controls.
window.CU_DATA = {
  today: '2026-11-29',
  checkUps: [
    { id: 'c1', code: 'A.8.15', title: 'Logging', target: 'ServiceNow', audit: 'Internal Audit Q4 Logging', auditStatus: 'LAUNCHED', due: '2026-12-04', recipient: 'Marcus Lindqvist',
      questions: [
        { id: 'q1', text: 'Are administrator actions logged and kept for at least 12 months?', guidance: 'Look at the log retention setting, not the policy.', answer: null, description: '' },
        { id: 'q2', text: 'Is the log time source synchronised with the central NTP service?', guidance: '', answer: null, description: '' },
        { id: 'q3', text: 'Can a System administrator change or delete their own log entries?', guidance: 'Answer No if the logs are written to a store the administrator cannot edit.', answer: null, description: '' }],
      evidence: [], response: null, evaluation: null, withdrawal: null, risk: null },
    { id: 'c2', code: 'A.8.13', title: 'Information backup', target: 'Payroll Portal', audit: 'Quarterly access review 2026 Q4', auditStatus: 'LAUNCHED', due: '2026-11-25', recipient: 'Marcus Lindqvist',
      questions: [
        { id: 'q1', text: 'Was a restore from backup tested in the last 6 months?', guidance: 'A restore of a single file counts.', answer: null, description: '' },
        { id: 'q2', text: 'Are backups kept in a separate account or region?', guidance: '', answer: null, description: '' }],
      evidence: [], response: null, evaluation: null, withdrawal: null, risk: null },
    { id: 'c3', code: 'A.5.15', title: 'Access control', target: 'ServiceNow', audit: 'Quarterly access review 2026 Q4', auditStatus: 'LAUNCHED', due: '2026-12-12', recipient: 'Marcus Lindqvist',
      questions: [
        { id: 'q1', text: 'Is access reviewed by the System Owner at least quarterly?', guidance: '', answer: 'YES', description: 'Last review 2026-10-14, ticket ITSM-4471.' },
        { id: 'q2', text: 'Are leavers removed within 2 working days?', guidance: 'Use the last three leavers as a sample.', answer: 'NO', description: 'One of three leavers kept access for 6 days; the HR feed was late. Fix planned for December.' }],
      evidence: ['https://wiki.example.com/servicenow/access-review-2026-q4', 'https://tickets.example.com/ITSM-4471'],
      response: { by: 'Marcus Lindqvist', at: '2026-11-20' }, evaluation: null, withdrawal: null, risk: null },
    { id: 'c4', code: 'A.8.5', title: 'Secure authentication', target: 'Payroll Portal', audit: 'Quarterly access review 2026 Q3', auditStatus: 'LAUNCHED', due: '2026-09-30', recipient: 'Marcus Lindqvist',
      questions: [
        { id: 'q1', text: 'Is MFA required for every administrator account?', guidance: '', answer: 'YES', description: 'Enforced through Entra ID conditional access.' },
        { id: 'q2', text: 'Is MFA required for ordinary users?', guidance: '', answer: 'NO', description: 'Only for access from outside the office network.' }],
      evidence: ['https://wiki.example.com/payroll/mfa-policy'],
      response: { by: 'Marcus Lindqvist', at: '2026-09-22' }, evaluation: { outcome: 'OBSERVATION', comment: 'MFA from the office network is a known gap; track it in the next review.', by: 'Eva Nyström', at: '2026-10-03' }, withdrawal: null, risk: null },
    { id: 'c5', code: 'A.8.24', title: 'Use of cryptography', target: 'HR Archive', audit: 'Quarterly access review 2026 Q3', auditStatus: 'LAUNCHED', due: '2026-09-30', recipient: 'Marcus Lindqvist',
      questions: [
        { id: 'q1', text: 'Is data at rest encrypted with keys held in the central KMS?', guidance: '', answer: 'NO', description: 'The archive volume uses a local key stored beside the data.' }],
      evidence: [], response: { by: 'Marcus Lindqvist', at: '2026-09-25' },
      evaluation: { outcome: 'NONCONFORMITY', comment: 'The key is stored with the data it protects. Control Assessment set back to In Progress.', by: 'Eva Nyström', at: '2026-10-02' }, withdrawal: null,
      risk: { title: 'Encryption key stored beside HR Archive data', status: 'OPEN', systemName: 'HR Archive', description: 'A copy of the volume would be readable with the key beside it.' } },
    { id: 'c6', code: 'A.5.1', title: 'Policies for information security', target: 'Organization', audit: 'Annual policy review 2026', auditStatus: 'LAUNCHED', due: '2026-11-18', recipient: 'Johan Berg',
      questions: [
        { id: 'q1', text: 'Was the information security policy approved by management this year?', guidance: '', answer: 'NO', description: 'The 2026 revision is still in draft.' }],
      evidence: [], response: { by: 'Johan Berg', at: '2026-11-10' },
      evaluation: { outcome: 'NONCONFORMITY', comment: 'No approved policy for 2026.', by: 'Eva Nyström', at: '2026-11-14' }, withdrawal: null,
      risk: { title: 'Information security policy not approved for 2026', status: 'OPEN', systemName: null, description: 'Organization-level Risk opened by the Nonconformity on A.5.1.' } },
    { id: 'c7', code: 'A.7.4', title: 'Physical security monitoring', target: 'HR Archive', audit: 'Quarterly access review 2026 Q3', auditStatus: 'CLOSED', due: '2026-09-30', recipient: 'Marcus Lindqvist',
      questions: [{ id: 'q1', text: 'Is the server room covered by video monitoring?', guidance: '', answer: null, description: '' }],
      evidence: [], response: null, evaluation: null, risk: null,
      withdrawal: { reason: 'HR Archive moved to the cloud before the audit; the server room no longer applies.', by: 'Eva Nyström', at: '2026-09-12' } },
  ],
};
