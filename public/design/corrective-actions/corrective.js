// Fixtures and shared rendering for the Corrective Action proposals (#585). Static: nothing is saved, state lives in
// this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-16';
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const rel = (n) => n === 0 ? 'today' : n > 0 ? `in ${n} day${n === 1 ? '' : 's'}` : `${-n} day${n === -1 ? '' : 's'} ago`;

  // Everyone who could be named. `ia` = Internal Auditor (never an assignee); `off` = deactivated.
  const USERS = [
    { n: 'Marcus Lindqvist', r: 'System Owner' }, { n: 'Sara Ek', r: 'Reviewer' }, { n: 'Johan Berg', r: 'Risk Owner' },
    { n: 'Lena Holm', r: 'Business Risk Owner' }, { n: 'Anna Sjöberg', r: 'Compliance Manager' }, { n: 'Ida Falk', r: 'Control Owner' },
    { n: 'Eva Nyström', r: 'Internal Auditor', ia: true }, { n: 'Tobias Wall', r: 'Internal Auditor', ia: true },
    { n: 'Karl Berg', r: 'Former Reviewer', off: true }, { n: 'Default Admin', r: 'Admin' },
  ];
  // Who can open each target (the System, or the Organization Control). Decides who is eligible and who may read.
  const TARGETS = {
    portal: { kind: 'System', name: 'Customer Portal', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Sara Ek', 'Johan Berg', 'Lena Holm', 'Default Admin'], bro: true },
    hr: { kind: 'System', name: 'HR Portal', owner: 'Sara Ek', access: ['Johan Berg', 'Default Admin', 'Marcus Lindqvist'], bro: false },
    payroll: { kind: 'System', name: 'Payroll', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Sara Ek', 'Default Admin'], bro: false },
    billing: { kind: 'System', name: 'Billing System', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Default Admin'], bro: false },
    legacy: { kind: 'System', name: 'Legacy Archive', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Default Admin'], bro: false, closed: '2026-12-09' },
    org: { kind: 'Organization Control', name: 'A.5.1 Policies for information security', owner: 'Anna Sjöberg', access: ['Anna Sjöberg', 'Ida Falk', 'Johan Berg', 'Default Admin'], bro: false },
  };
  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', REVIEWER: 'Sara Ek', RISK_OWNER: 'Johan Berg', BUSINESS_RISK_OWNER: 'Lena Holm', COMPLIANCE_MANAGER: 'Anna Sjöberg', INTERNAL_AUDITOR: 'Eva Nyström', ADMIN: 'Default Admin' };

  const ev = (when, who, what) => ({ when, who, what });
  // status: unassigned | assigned | submitted | returned | verified
  const actions = [
    { id: 'CA-21', target: 'portal', control: 'A.8.24 Use of cryptography', finding: 'TLS 1.0 and 1.1 are still enabled on the public listener, so a downgrade is possible.', checkup: 'Q4 2026 Internal Audit · A.8.24 Use of cryptography', audit: 'Q4 2026', auditClosed: null, risk: 'TLS legacy protocols enabled (Medium)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2026-12-30', status: 'assigned', flag: false, revs: [],
      events: [ev('2026-12-10', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-12-10', 'Eva Nyström', 'Assigned to Marcus Lindqvist, due 30 Dec 2026')] },
    { id: 'CA-19', target: 'portal', control: 'A.8.15 Logging', finding: 'Administrator actions are not written to the central log, so changes cannot be traced to a person.', checkup: 'Q4 2026 Internal Audit · A.8.15 Logging', audit: 'Q4 2026', auditClosed: null, risk: 'Untraceable admin actions (High)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2026-12-10', status: 'returned', flag: false,
      revs: [{ n: 1, by: 'Marcus Lindqvist', on: '2026-12-04', fix: 'Enabled audit logging for the admin console and forwarded it to the central log service.', refs: [{ url: 'https://wiki.example.test/portal/admin-logging', note: 'Change description' }, { url: 'https://git.example.test/portal/pull/412', note: 'Merged pull request, version 2026.12.1' }],
        decision: 'returned', by2: 'Eva Nyström', on2: '2026-12-08', reason: 'The change shows the setting, not that it works. Attach a sample of retained log lines for a real admin action.' }],
      events: [ev('2026-11-26', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-11-26', 'Eva Nyström', 'Assigned to Marcus Lindqvist, due 10 Dec 2026')] },
    { id: 'CA-17', target: 'portal', control: 'A.8.9 Configuration management', finding: 'No baseline configuration is documented for the application servers.', checkup: 'Q4 2026 Internal Audit · A.8.9 Configuration management', audit: 'Q4 2026', auditClosed: null, risk: 'No server baseline (Medium)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2026-12-22', status: 'submitted', flag: false,
      revs: [{ n: 1, by: 'Marcus Lindqvist', on: '2026-12-15', fix: 'Wrote the baseline for the three application server images and put it under change control.', refs: [{ url: 'https://wiki.example.test/portal/server-baseline', note: 'Baseline document, v1.0' }, { url: 'https://git.example.test/portal/baseline-checks', note: 'Nightly drift check' }], decision: null }],
      events: [ev('2026-12-03', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-12-03', 'Eva Nyström', 'Assigned to Marcus Lindqvist, due 22 Dec 2026')] },
    { id: 'CA-15', target: 'org', control: 'A.5.1 Policies for information security', finding: 'The information security policy was last reviewed 14 months ago; the standard asks for a yearly review.', checkup: 'Q4 2026 Internal Audit · A.5.1 (Organization)', audit: 'Q4 2026', auditClosed: null, risk: 'Policy review lapsed (Medium)', riskOrg: true,
      assignee: 'Anna Sjöberg', due: '2027-01-15', status: 'submitted', flag: false,
      revs: [{ n: 1, by: 'Anna Sjöberg', on: '2026-12-14', fix: 'Reviewed and re-approved the policy with the management group and set a yearly review date.', refs: [{ url: 'https://docs.example.test/policies/isms-policy-v6.pdf', note: 'Version 6, approved 12 Dec' }], decision: null }],
      events: [ev('2026-12-01', 'Tobias Wall', 'Created from the Nonconformity'), ev('2026-12-01', 'Tobias Wall', 'Assigned to Anna Sjöberg, due 15 Jan 2027')] },
    { id: 'CA-13', target: 'hr', control: 'A.6.3 Security awareness and training', finding: 'No awareness training was recorded for the last two intakes of new staff.', checkup: 'Q4 2026 Internal Audit · A.6.3 Security awareness', audit: 'Q4 2026', auditClosed: null, risk: 'Training gap for new staff (Medium)', riskOrg: false,
      assignee: 'Karl Berg', due: '2027-01-08', status: 'assigned', flag: true, revs: [],
      events: [ev('2026-11-20', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-11-20', 'Eva Nyström', 'Assigned to Karl Berg, due 8 Jan 2027'), ev('2026-12-12', 'system', 'Flagged needs reassignment: Karl Berg was deactivated')] },
    { id: 'CA-22', target: 'billing', control: 'A.8.20 Networks security', finding: 'No segmentation between the application tier and the database tier.', checkup: 'Q4 2026 Internal Audit · A.8.20 Networks security', audit: 'Q4 2026', auditClosed: null, risk: 'Flat network (High)', riskOrg: false,
      assignee: null, due: null, status: 'unassigned', flag: false, revs: [],
      events: [ev('2026-12-15', 'Eva Nyström', 'Created from the Nonconformity')] },
    { id: 'CA-10', target: 'payroll', control: 'A.5.18 Access rights', finding: 'Leavers kept access to the payroll export for up to 30 days.', checkup: 'Q4 2026 Internal Audit · A.5.18 Access rights', audit: 'Q4 2026', auditClosed: null, risk: 'Late removal of access (Medium)', riskOrg: false,
      assignee: 'Eva Nyström', due: '2026-12-20', status: 'submitted', flag: false, ownSub: true,
      revs: [{ n: 1, by: 'Eva Nyström', on: '2026-12-14', fix: 'Added a leaver step to the offboarding checklist and removed the stale accounts.', refs: [{ url: 'https://wiki.example.test/hr/offboarding', note: 'Checklist, step 7' }], decision: null }],
      events: [ev('2026-11-30', 'Tobias Wall', 'Created from the Nonconformity'), ev('2026-11-30', 'Tobias Wall', 'Assigned to Eva Nyström (a Reviewer then), due 20 Dec 2026'), ev('2026-12-12', 'Default Admin', 'Eva Nyström became an Internal Auditor')] },
    { id: 'CA-11', target: 'legacy', control: 'A.8.13 Information backup', finding: 'Restore of the archive was never tested.', checkup: 'Q3 2026 Internal Audit · A.8.13 Information backup', audit: 'Q3 2026', auditClosed: '2026-12-12', risk: 'Untested restore (Medium)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2026-12-20', status: 'assigned', flag: false, paused: true, revs: [],
      events: [ev('2026-11-10', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-12-09', 'system', 'Paused: Legacy Archive was closed')] },
    { id: 'CA-14', target: 'portal', control: 'A.8.16 Monitoring activities', finding: 'Alerts from the portal firewall go to a mailbox nobody reads.', checkup: 'Q3 2026 Internal Audit · A.8.16 Monitoring', audit: 'Q3 2026', auditClosed: '2026-12-12', risk: 'Alerts unattended (High)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2027-01-10', status: 'assigned', flag: false, revs: [],
      events: [ev('2026-11-18', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-11-18', 'Eva Nyström', 'Assigned to Marcus Lindqvist, due 10 Jan 2027'), ev('2026-12-12', 'Eva Nyström', 'Q3 2026 Internal Audit closed; this action stays open')] },
    { id: 'CA-8', target: 'portal', control: 'A.5.15 Access control', finding: 'Shared accounts were used for the portal admin console.', checkup: 'Q3 2026 Internal Audit · A.5.15 Access control', audit: 'Q3 2026', auditClosed: '2026-12-12', risk: 'Shared admin accounts (High)', riskOrg: false,
      assignee: 'Marcus Lindqvist', due: '2026-11-30', status: 'verified', flag: false,
      revs: [{ n: 1, by: 'Marcus Lindqvist', on: '2026-11-24', fix: 'Replaced the shared accounts with named accounts and removed the old ones.', refs: [{ url: 'https://wiki.example.test/portal/named-admins', note: 'Account list, 24 Nov' }], decision: 'verified', by2: 'Eva Nyström', on2: '2026-11-27', reason: 'Account list matches the directory export.' }],
      events: [ev('2026-11-05', 'Eva Nyström', 'Created from the Nonconformity'), ev('2026-11-05', 'Eva Nyström', 'Assigned to Marcus Lindqvist, due 30 Nov 2026')] },
  ];
  // A Nonconformity that has no Corrective Action yet (the auditor creates one from its Check-up)
  const pendingNc = [{ id: 'NC-31', target: 'portal', control: 'A.8.28 Secure coding', finding: 'Static analysis is not part of the release pipeline.', checkup: 'Q4 2026 Internal Audit · A.8.28 Secure coding', audit: 'Q4 2026', risk: 'No code scanning (Medium)', riskOrg: false }];
  let seq = 22;
  const byId = (id) => actions.find((a) => a.id === id);
  const T = (a) => TARGETS[a.target];

  // Who is acting
  const key = () => Appbar.role().key;
  const me = () => WHO[key()];
  const isIA = () => key() === 'INTERNAL_AUDITOR';
  const isAdmin = () => key() === 'ADMIN';
  const isAssignee = (a) => !!a.assignee && a.assignee === me() && !isIA();
  // Reading: the audit team, an Admin, or anyone who can open the target
  const canRead = (a) => isIA() || isAdmin() || T(a).access.includes(me());
  const frozen = (a) => !!a.paused;   // closed System: read-only for everyone
  const canAuditAct = (a) => isIA() && !frozen(a);
  const canSubmit = (a) => isAssignee(a) && !frozen(a) && (a.status === 'assigned' || a.status === 'returned');
  const canDecide = (a) => canAuditAct(a) && a.status === 'submitted' && !ownRev(a);
  const lastRev = (a) => a.revs[a.revs.length - 1];
  const ownRev = (a) => { const r = lastRev(a); return !!r && r.by === me(); };

  // Due states: the clock matters only while the action is with the assignee
  function dueState(a) {
    if (!a.due) return a.status === 'verified' ? 'none' : 'missing';
    if (a.status === 'verified' || a.status === 'submitted') return 'ok';
    if (a.paused) return 'paused';
    const d = days(a.due);
    return d < 0 ? 'overdue' : d <= 7 ? 'soon' : 'ok';
  }
  const STATUS = { unassigned: ['Unassigned', 'plain'], assigned: ['To fix', 'warn'], submitted: ['Awaiting verification', 'done'], returned: ['Returned', 'warn'], verified: ['Verified', 'success'] };
  function statusChip(a) {
    if (a.paused) return '<span class="chip paused">Paused: System closed</span>';
    const [l, c] = STATUS[a.status];
    return `<span class="chip ${c}">${l}</span>`;
  }
  function dueChip(a) {
    const s = dueState(a);
    if (s === 'missing') return '<span class="chip warn">No due date</span>';
    if (s === 'none') return '';
    const base = `Due ${fmt(a.due)}`;
    if (s === 'overdue') return `<span class="chip danger">Overdue ${-days(a.due)} day${days(a.due) === -1 ? '' : 's'}</span>`;
    if (s === 'soon') return `<span class="chip due-soon">${base}, ${rel(days(a.due))}</span>`;
    if (s === 'paused') return `<span class="chip paused">${base}, clock stopped</span>`;
    if (a.status === 'submitted' && a.revs.length) {
      const late = Math.round((Date.parse(a.revs[a.revs.length - 1].on) - Date.parse(a.due)) / 864e5);
      return late > 0 ? `<span class="chip due-soon">${base}, submitted ${late} day${late === 1 ? '' : 's'} late</span>` : `<span class="chip plain">${base}, submitted in time</span>`;
    }
    return `<span class="chip plain">${base}</span>`;
  }
  const flagChip = (a) => a.flag ? '<span class="chip flag">Needs reassignment</span>' : '';
  const scopeTag = (a) => `<span class="scope ${T(a).kind === 'System' ? '' : 'org'}">${T(a).kind === 'System' ? 'System' : 'Organization Control'}</span>`;
  const chips = (a) => `${statusChip(a)} ${dueChip(a)} ${flagChip(a)}`;

  // Links shown as the viewer's access allows. A link the viewer cannot follow is plain text with the reason.
  function checkupAccess(a) { return isIA() || isAdmin() || T(a).owner === me(); }
  function riskAccess(a) {
    if (isIA() || isAdmin() || key() === 'RISK_OWNER') return true;
    if (a.riskOrg) return false;                  // an Organization Risk: Risk Owner, Admin, Internal Auditor only
    return T(a).owner === me() || (key() === 'BUSINESS_RISK_OWNER' && T(a).bro);
  }
  function links(a) {
    const cu = checkupAccess(a) ? `<a class="lk" href="#" data-link="checkup:${a.id}">Check-up: ${esc(a.checkup)}</a>` : `<span class="nolink">Check-up<small>Shown to the audit team and the Check-up's recipient</small></span>`;
    const rk = riskAccess(a) ? `<a class="lk" href="#" data-link="risk:${a.id}">${a.riskOrg ? 'Organization Risk' : 'Risk'}: ${esc(a.risk)}</a>` : `<span class="nolink">Risk<small>${a.riskOrg ? 'An Organization Risk is shown to Risk Owners, Admins and the audit team' : 'Not in your Risk scope'}</small></span>`;
    return { cu, rk };
  }

  // Eligible assignee: any active User with access to the target who is not an Internal Auditor
  function eligibility(a, u) {
    if (u.ia) return 'Internal Auditor';
    if (u.off) return 'Deactivated';
    if (!T(a).access.includes(u.n)) return 'No access to ' + (T(a).kind === 'System' ? 'this System' : 'this Organization Control');
    return '';
  }
  function pickerHtml(a) {
    return `<ul class="pick-list">${USERS.map((u) => { const why = eligibility(a, u); const on = a.assignee === u.n;
      return `<li class="${why ? 'off' : ''}"><span>${why ? '' : `<input type="radio" name="asg-${a.id}" data-f="assignee" value="${esc(u.n)}"${on ? ' checked' : ''} aria-label="${esc(u.n)}">`}</span><span>${esc(u.n)}<br><small>${esc(u.r)}${on ? ' · current assignee' : ''}</small></span><small>${why ? esc(why) : 'Eligible'}</small></li>`; }).join('')}</ul>`;
  }

  // The Internal Auditor's controls on one action
  function auditControls(a) {
    if (!isIA()) return '';
    if (frozen(a)) return `<div class="note pause"><b>Read-only.</b> ${esc(T(a).name)} is closed. Assignment, due date and verification are paused until it reopens.</div>`;
    if (a.status === 'verified') return '<div class="note">Verified. Assignment and due date are final.</div>';
    return `<div class="fm" data-form="${a.id}">
      ${a.flag ? `<div class="note bad"><b>Needs reassignment.</b> ${esc(a.assignee)} can no longer be assigned: ${a.assignee && USERS.find((u) => u.n === a.assignee).off ? 'deactivated' : 'lost access'}. Pick an eligible User to clear the flag.</div>` : ''}
      <fieldset><legend>${a.assignee ? 'Reassign' : 'Assign'} to an eligible User</legend>${pickerHtml(a)}</fieldset>
      <label class="f">Remediation due date<input type="date" data-f="due" value="${a.due || ''}" min="${TODAY}"></label>
      <div class="actions"><button type="button" class="btn primary" data-act="assign" data-id="${a.id}">${a.assignee && !a.flag ? 'Save assignment and due date' : 'Assign and set due date'}</button></div>
      <p class="muted-s" style="margin:0">${a.status === 'submitted' ? 'Reassigning while a revision awaits verification keeps that submitted revision in the verification queue for you to decide. If you return it, the return goes to the new assignee, who resubmits.' : 'Reassigning keeps earlier revisions; the new assignee resubmits from there.'} The due date can be changed at any time. The flag clears itself when you reassign.</p></div>`;
  }

  // The assignee's submission
  function refRow(i, r) { return `<div class="refrow" data-ref><input type="url" data-f="url" placeholder="https://… (link to the evidence)" value="${esc(r && r.url)}" aria-label="Reference ${i + 1} URL"><input type="text" data-f="note" placeholder="Version or note (optional)" value="${esc(r && r.note)}" aria-label="Reference ${i + 1} version or note"></div>`; }
  function submitForm(a, cfg) {
    cfg = cfg || {};
    const r = lastRev(a), ret = a.status === 'returned' && r;
    return `<div class="fm" data-form="${a.id}">
      ${ret ? `<div class="note warn"><b>Returned by ${esc(r.by2)} on ${fmt(r.on2)}.</b> ${esc(r.reason)}</div>` : ''}
      <label class="f">What did you fix?<textarea data-f="fix" placeholder="Describe the change you made and how it closes the finding">${esc(cfg.prefill && ret ? r.fix : '')}</textarea></label>
      <fieldset><legend>Evidence references <span class="muted-s">(at least one)</span></legend><div data-refs>${refRow(0, ret && cfg.prefill ? r.refs[0] : null)}</div>
        <div><button type="button" class="btn ghost" data-act="addref">+ Add another reference</button></div>
        <p class="muted-s" style="margin:0">References stay with this revision. They are not added to ${T(a).kind === 'System' ? "the System's" : "the Control's"} Evidence.</p></fieldset>
      <div class="actions"><button type="button" class="btn primary" data-act="submit" data-id="${a.id}">${ret ? 'Resubmit for verification' : 'Submit for verification'}</button></div></div>`;
  }

  // The auditor's verify / return decision on the submitted revision
  function decidePanel(a) {
    const r = lastRev(a);
    if (ownRev(a) && isIA() && !frozen(a)) return `<div class="note bad"><b>You submitted this revision.</b> A revision is verified by another Internal Auditor, never by its submitter. It stays in the queue for the rest of the audit team.</div>`;
    if (!canDecide(a)) return '';
    return `<div class="fm" data-form="${a.id}">
      <label class="f">Reason <span class="muted-s">(required to return, optional to verify)</span><textarea data-f="reason" placeholder="Why it is verified, or what is still missing"></textarea></label>
      <div class="actions"><button type="button" class="btn primary" data-act="verify" data-id="${a.id}">Verify revision ${r.n}</button><button type="button" class="btn bad" data-act="return" data-id="${a.id}">Return to ${esc(a.assignee)}</button></div>
      <p class="muted-s" style="margin:0">Verifying closes the action and changes nothing else: no Evidence is added, no status moves.</p></div>`;
  }

  // Revision history, newest first, with the action's own events beneath
  function refsHtml(r) { return `<ul class="refs">${r.refs.map((x) => `<li><span class="u"><a class="lk" href="#" data-link="ref">${esc(x.url)}</a></span>${x.note ? `<small>${esc(x.note)}</small>` : ''}</li>`).join('')}</ul>`; }
  function revHtml(r) {
    const dec = r.decision === 'verified' ? `<div class="dec ok"><b>Verified</b> by ${esc(r.by2)} · ${fmt(r.on2)}${r.reason ? `<br>${esc(r.reason)}` : ''}</div>`
      : r.decision === 'returned' ? `<div class="dec bad"><b>Returned</b> by ${esc(r.by2)} · ${fmt(r.on2)}<br>${esc(r.reason)}</div>` : '<div class="muted-s">Waiting for an Internal Auditor.</div>';
    return `<div class="rev"><p>${esc(r.fix)}</p>${refsHtml(r)}${dec}</div>`;
  }
  function historyHtml(a) {
    const items = [];
    a.revs.forEach((r) => {
      items.push({ d: r.on, cls: r.decision === 'verified' ? 't-ok' : r.decision === 'returned' ? 't-bad' : 't-wait', html: `<div class="h"><b>Revision ${r.n}</b> submitted by ${esc(r.by)}</div><div class="when">${fmt(r.on)}</div>${revHtml(r)}` });
    });
    a.events.forEach((e) => items.push({ d: e.when, cls: 't-evt', html: `<div class="h">${esc(e.what)}</div><div class="when">${esc(e.who)} · ${fmt(e.when)}</div>` }));
    items.sort((x, y) => y.d.localeCompare(x.d));
    return `<ol class="tl">${items.map((i) => `<li class="${i.cls}">${i.html}</li>`).join('')}</ol>`;
  }

  // Why the page is read-only, or frozen but live
  function stateNotes(a) {
    const n = [];
    if (a.paused) n.push(`<div class="note pause"><b>Paused.</b> ${esc(T(a).name)} was closed on ${fmt(TARGETS[a.target].closed)}. This action is read-only and its due-date clock has stopped. It resumes, with the same assignee and due date, if the System reopens.</div>`);
    if (a.auditClosed) n.push(`<div class="note"><b>Source audit closed.</b> The ${esc(a.audit)} Internal Audit, its Check-up and the evaluation are frozen since ${fmt(a.auditClosed)}. The Corrective Action is its own record and stays open until it is verified.</div>`);
    if (a.flag && !isIA()) n.push(`<div class="note warn"><b>Waiting for the audit team.</b> The assignee can no longer take this action. An Internal Auditor will pick a new one.</div>`);
    return n.join('');
  }

  // The summary block: finding, target, links, assignee, due, status
  function summary(a) {
    const l = links(a);
    return `<dl class="kv"><dt>Finding</dt><dd>${esc(a.finding)}</dd><dt>Target</dt><dd>${scopeTag(a)} ${esc(T(a).name)}<br><span class="muted-s">${esc(a.control)}</span></dd>
      <dt>Check-up</dt><dd>${l.cu}</dd><dt>Risk</dt><dd>${l.rk}</dd>
      <dt>Assignee</dt><dd>${a.assignee ? esc(a.assignee) : '<span class="nolink">Nobody yet</span>'}${a.flag ? ' ' + flagChip(a) : ''}</dd>
      <dt>Due</dt><dd>${a.due ? fmt(a.due) : '<span class="nolink">Not set</span>'} ${dueChip(a)}</dd><dt>Status</dt><dd>${statusChip(a)}</dd></dl>`;
  }

  // My tasks: assignee rows and audit team rows
  function tasks(roleKey) {
    const person = WHO[roleKey], rows = [];
    const ia = roleKey === 'INTERNAL_AUDITOR';
    actions.forEach((a) => {
      if (a.paused || a.status === 'verified') return;
      if (a.assignee === person && !ia && (a.status === 'assigned' || a.status === 'returned')) {
        const od = dueState(a) === 'overdue';
        rows.push({ a, kind: a.status === 'returned' ? 'Returned' : od ? 'Overdue' : 'To fix', sort: od ? 0 : a.status === 'returned' ? 1 : 2, text: `${a.control} on ${T(a).name}` });
      }
      if (ia) {
        if (a.status === 'unassigned') rows.push({ a, kind: 'Unassigned', sort: 3, text: `${a.control} on ${T(a).name}` });
        else if (a.flag) rows.push({ a, kind: 'Needs reassignment', sort: 2, text: `${a.control} on ${T(a).name}` });
        else if (!a.due && a.status !== 'submitted') rows.push({ a, kind: 'No due date', sort: 4, text: `${a.control} on ${T(a).name}` });
        if (a.status === 'submitted') rows.push({ a, kind: a.revs[a.revs.length - 1].by === person ? 'Your own revision' : 'To verify', sort: a.revs[a.revs.length - 1].by === person ? 6 : 1, text: `${a.control} on ${T(a).name}, submitted ${fmt(lastRev(a).on)}` });
      }
    });
    return rows.sort((x, y) => x.sort - y.sort);
  }
  function tasksHtml(roleKey) {
    const rows = tasks(roleKey);
    if (!rows.length) return `<div class="done-state">${Kit.CHECK}<h3>Nothing to do</h3><p>No Corrective Actions are waiting on you.</p></div>`;
    return `<ul class="rl">${rows.map((r) => `<li class="pick" tabindex="0" data-open="${r.a.id}"><div><div class="scope ${r.kind === 'Overdue' || r.kind === 'Needs reassignment' ? '' : ''}">${esc(r.kind)} · Corrective Action</div><div class="t">${esc(r.text)}</div></div><div class="side">${dueChip(r.a)}${flagChip(r.a)}</div></li>`).join('')}</ul>`;
  }

  // Check-up page, Nonconformity block: the link to the action, or the auditor's Create button
  function checkupBlock(a) {
    return `<div class="cu"><div class="row"><span class="chip danger">Nonconformity</span><b>${esc(a.checkup)}</b></div><div class="muted-s">${esc(T(a).name)} · ${esc(a.finding)}</div>
      <div class="row"><span class="muted-s">Corrective Action</span><a class="lk" href="#" data-open="${a.id}">${a.id} · ${STATUS[a.status][0]}${a.assignee ? ' · ' + esc(a.assignee) : ''}</a>${dueChip(a)}</div></div>`;
  }
  function createBlock(nc) {
    return `<div class="cu"><div class="row"><span class="chip danger">Nonconformity</span><b>${esc(nc.checkup)}</b></div><div class="muted-s">${esc(TARGETS[nc.target].name)} · ${esc(nc.finding)}</div>
      ${isIA() ? `<div class="actions" style="display:flex;gap:8px"><button type="button" class="btn primary" data-act="create" data-nc="${nc.id}">Create Corrective Action</button></div><p class="muted-s" style="margin:0">Starts unassigned with no due date. The action is its own record: it changes nothing on the Check-up or the Risk.</p>`
        : '<p class="muted-s" style="margin:0">No Corrective Action yet. The audit team creates one.</p>'}</div>`;
  }
  // Risk page: a single link back
  function riskBlock(a) {
    return `<div class="cu"><div class="row"><span class="chip warn">Open</span><b>${esc(a.risk)}</b></div><div class="row"><span class="muted-s">Corrective Action</span><a class="lk" href="#" data-open="${a.id}">${a.id} · ${STATUS[a.status][0]}${a.assignee ? ' · ' + esc(a.assignee) : ''}</a></div><div class="muted-s">The Risk keeps its own status and owner. Verifying the action does not close it.</div></div>`;
  }

  // One delegated handler for every button the fixtures render
  function bind(root, onChange) {
    root.addEventListener('click', (e) => {
      const lk = e.target.closest('[data-link]'); if (lk) { e.preventDefault(); Kit.toast(lk.dataset.link === 'ref' ? 'Opens the evidence link in a new tab' : lk.dataset.link.startsWith('risk') ? 'Opens the Risk page' : 'Opens the Check-up page'); return; }
      const b = e.target.closest('[data-act]'); if (!b) return;
      const form = b.closest('[data-form]') || root, a = b.dataset.id ? byId(b.dataset.id) : null;
      const val = (f) => { const el = form.querySelector(`[data-f="${f}"]`); return el ? el.value.trim() : ''; };
      const act = b.dataset.act;
      if (act === 'addref') { const w = form.querySelector('[data-refs]'); w.insertAdjacentHTML('beforeend', refRow(w.children.length)); return; }
      if (act === 'create') {
        const nc = pendingNc.find((n) => n.id === b.dataset.nc); seq += 1;
        const n = Object.assign({}, nc, { id: 'CA-' + seq, assignee: null, due: null, status: 'unassigned', flag: false, revs: [], events: [ev(TODAY, me(), 'Created from the Nonconformity')] });
        delete n.id2; actions.unshift(n); pendingNc.splice(pendingNc.indexOf(nc), 1); Kit.toast(n.id + ' created, unassigned'); onChange(n, act); return;
      }
      if (act === 'assign') {
        const pick = form.querySelector('[data-f="assignee"]:checked'), due = val('due');
        if (!pick) { Kit.toast('Pick an eligible User.'); return; }
        if (!due) { Kit.toast('Set a due date.'); return; }
        const same = a.assignee === pick.value;
        a.events.unshift(ev(TODAY, me(), (same ? 'Kept ' : a.assignee ? 'Reassigned to ' : 'Assigned to ') + pick.value + ', due ' + fmt(due)));
        if (a.status === 'submitted' && !same) a.events[0].what += '; revision ' + a.revs.length + ' stays in the verification queue';
        a.assignee = pick.value; a.due = due; a.flag = false; if (a.status === 'unassigned') a.status = 'assigned';
        Kit.toast('Saved'); onChange(a, act); return;
      }
      if (act === 'submit') {
        const fix = val('fix'), refs = [...form.querySelectorAll('[data-ref]')].map((r) => ({ url: r.querySelector('[data-f="url"]').value.trim(), note: r.querySelector('[data-f="note"]').value.trim() })).filter((r) => r.url);
        if (!fix) { Kit.toast('Describe what you fixed.'); return; }
        if (!refs.length) { Kit.toast('Add at least one evidence reference.'); return; }
        a.revs.push({ n: a.revs.length + 1, by: me(), on: TODAY, fix, refs, decision: null }); a.status = 'submitted';
        a.events.unshift(ev(TODAY, me(), 'Submitted revision ' + a.revs.length)); Kit.toast('Submitted for verification'); onChange(a, act); return;
      }
      if (act === 'verify' || act === 'return') {
        const reason = val('reason');
        if (act === 'return' && !reason) { Kit.toast('A reason is required to return a revision.'); return; }
        if (ownRev(a)) { Kit.toast('You cannot verify your own revision.'); return; }
        Object.assign(lastRev(a), { decision: act === 'verify' ? 'verified' : 'returned', by2: me(), on2: TODAY, reason });
        a.status = act === 'verify' ? 'verified' : 'returned'; a.events.unshift(ev(TODAY, me(), (act === 'verify' ? 'Verified' : 'Returned') + ' revision ' + lastRev(a).n));
        Kit.toast(act === 'verify' ? 'Verified' : 'Returned to ' + a.assignee); onChange(a, act);
      }
    });
  }

  window.CA = { esc, TODAY, days, fmt, rel, USERS, TARGETS, WHO, actions, pendingNc, byId, T, me, isIA, isAdmin, isAssignee, canRead, frozen, canAuditAct, canSubmit, canDecide, ownRev, lastRev,
    dueState, statusChip, dueChip, flagChip, scopeTag, chips, links, eligibility, pickerHtml, auditControls, submitForm, decidePanel, historyHtml, stateNotes, summary, tasks, tasksHtml,
    checkupBlock, createBlock, riskBlock, bind, STATUS };
})();
