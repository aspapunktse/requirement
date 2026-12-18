// Fixtures and shared rendering for the Waiver Approval proposals (#602, part of #550). Static: nothing is saved, state
// lives in this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// A Waiver Approval is the time-limited, accountable decision record. It is separate from the Control Assessment's
// Waived status and never changes it, nor Framework scoring, a Risk, staged gates, the ATO or a Change Review.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-18';
  const MAX_DAYS = 90;
  const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w) => n + ' ' + w + (n === 1 ? '' : 's');
  const rel = (n) => n === 0 ? 'today' : n > 0 ? 'in ' + plural(n, 'day') : plural(-n, 'day') + ' ago';

  // People and the Systems they can open. `ro` marks the roles that may decide a waiver.
  const USERS = {
    'Marcus Lindqvist': { role: 'System Owner' }, 'Sara Ek': { role: 'Reviewer' }, 'Johan Berg': { role: 'Risk Owner', ro: true },
    'Lena Holm': { role: 'Business Risk Owner' }, 'Anna Sjöberg': { role: 'Compliance Manager' }, 'Eva Nyström': { role: 'Internal Auditor' },
    'Default Admin': { role: 'Admin', ro: true },
  };
  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', REVIEWER: 'Sara Ek', RISK_OWNER: 'Johan Berg', BUSINESS_RISK_OWNER: 'Lena Holm', COMPLIANCE_MANAGER: 'Anna Sjöberg', INTERNAL_AUDITOR: 'Eva Nyström', ADMIN: 'Default Admin' };
  const ALL = Object.keys(USERS);
  const SYS = {
    portal: { name: 'Customer Portal', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Lena Holm', 'Anna Sjöberg', 'Eva Nyström', 'Default Admin'] },
    payroll: { name: 'Payroll', owner: 'Johan Berg', access: ['Johan Berg', 'Marcus Lindqvist', 'Anna Sjöberg', 'Default Admin'] },
    billing: { name: 'Billing System', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Anna Sjöberg', 'Default Admin'] },
    hr: { name: 'HR Portal', owner: 'Sara Ek', access: ['Sara Ek', 'Johan Berg', 'Anna Sjöberg', 'Default Admin'] },
    legacy: { name: 'Legacy Archive', owner: 'Marcus Lindqvist', access: ['Marcus Lindqvist', 'Johan Berg', 'Default Admin'], closed: '2026-12-09' },
  };
  const FWS = ['ISO 27001:2022', 'NIS2', 'Cyber Essentials'];
  // Control Assessments. `app:false` = no longer applicable (kept as stale). req = the Requirement result shown beside it.
  const CONTROLS = [
    { sys: 'portal', code: 'A.8.24', name: 'Use of cryptography', status: 'Waived', req: 'Not Met', fw: [0, 1] },
    { sys: 'portal', code: 'A.8.13', name: 'Information backup', status: 'Waived', req: 'Not Met', fw: [0, 1, 2] },
    { sys: 'portal', code: 'A.5.30', name: 'ICT readiness for business continuity', status: 'Waived', req: 'Not Met', fw: [0, 1], app: false },
    { sys: 'portal', code: 'A.8.9', name: 'Configuration management', status: 'Fulfilled', req: 'Met', fw: [0] },
    { sys: 'payroll', code: 'A.8.15', name: 'Logging', status: 'Waived', req: 'Not Met', fw: [0, 1] },
    { sys: 'payroll', code: 'A.8.10', name: 'Information deletion', status: 'Waived', req: 'Not Met', fw: [0] },
    { sys: 'billing', code: 'A.8.20', name: 'Networks security', status: 'Waived', req: 'Not Met', fw: [0, 1, 2] },
    { sys: 'billing', code: 'A.8.9', name: 'Configuration management', status: 'In Progress', req: 'Partially Met', fw: [0] },
    { sys: 'billing', code: 'A.8.28', name: 'Secure coding', status: 'Waived', req: 'Not Met', fw: [0] },
    { sys: 'hr', code: 'A.6.3', name: 'Security awareness, education and training', status: 'Waived', req: 'Not Met', fw: [0, 1] },
    { sys: 'legacy', code: 'A.8.13', name: 'Information backup', status: 'Waived', req: 'Not Met', fw: [0] },
  ];
  const ev = (when, who, what, reason) => ({ when, who, what, reason });
  // state: pending | current | rejected | expired | withdrawn | revoked | ended | replaced. `end` = last valid UTC day.
  const base = { requester: '', rationale: '', exposure: '', comp: '', risk: '', linked: false, prev: null };
  const R = [
    { ...base, id: 'WA-2', sys: 'portal', code: 'A.8.13', state: 'expired', requester: 'Marcus Lindqvist', requested: '2026-07-30', reqExpiry: '2026-11-15', decidedBy: 'Johan Berg', decidedOn: '2026-08-03', end: '2026-10-31',
      rationale: 'The offsite backup copy for the portal database is not in place until the new storage contract starts.', exposure: 'A site failure could lose up to 24 hours of portal orders. Nightly snapshots stay on site.', comp: 'Nightly snapshots to a second room; weekly restore test.', risk: 'Backup copy only on site (Medium)', linked: true,
      events: [ev('2026-07-30', 'Marcus Lindqvist', 'Requested, until 15 Nov 2026'), ev('2026-08-03', 'Johan Berg', 'Approved, term to 31 Oct 2026 (90 days from the decision would be 1 Nov)', 'Storage contract starts in October; no longer than that.'), ev('2026-10-31', 'system', 'Expired (last valid day)')] },
    { ...base, id: 'WA-5', sys: 'portal', code: 'A.8.13', state: 'current', requester: 'Marcus Lindqvist', requested: '2026-11-01', reqExpiry: '2027-02-15', decidedBy: 'Default Admin', decidedOn: '2026-11-02', end: '2027-01-14', prev: 'WA-2',
      rationale: 'The storage contract is delayed to January, so the offsite copy still is not in place.', exposure: 'Same as the previous term: up to 24 hours of orders after a site failure.', comp: 'Nightly snapshots to a second room; weekly restore test, last run 9 Dec.', risk: 'Backup copy only on site (Medium)', linked: true,
      events: [ev('2026-11-01', 'Marcus Lindqvist', 'Renewal requested, until 15 Feb 2027'), ev('2026-11-02', 'Default Admin', 'Approved, term capped at 90 days (to 31 Jan 2027)'), ev('2026-11-02', 'Default Admin', 'Shortened to 14 Jan 2027', 'The contract is signed for 4 Jan; two weeks is enough to move the first copy.')] },
    { ...base, id: 'WA-12', sys: 'portal', code: 'A.8.24', state: 'pending', requester: 'Marcus Lindqvist', requested: '2026-12-17', reqExpiry: '2027-02-15',
      rationale: 'The partner integration still negotiates TLS 1.1. Turning it off stops order feeds from two customers until they upgrade.', exposure: 'A downgrade attack on the public listener could expose order data in transit. No exploit is known; the listener sits behind the WAF.', comp: 'WAF blocks the known downgrade patterns; the two partners are on an IP allowlist.', risk: 'TLS legacy protocols enabled (Medium)', linked: true,
      events: [ev('2026-12-17', 'Marcus Lindqvist', 'Requested, until 15 Feb 2027')] },
    { ...base, id: 'WA-8', sys: 'portal', code: 'A.5.30', state: 'ended', endReason: 'scope', endedOn: '2026-11-24', requester: 'Marcus Lindqvist', requested: '2026-09-25', reqExpiry: '2026-12-28', decidedBy: 'Default Admin', decidedOn: '2026-09-29', end: '2026-12-28',
      rationale: 'Continuity plan for the portal is rewritten after the platform move.', exposure: 'Recovery steps are untested for the new platform.', comp: 'Manual runbook reviewed by the Reviewer.', risk: '', linked: true,
      events: [ev('2026-09-25', 'Marcus Lindqvist', 'Requested, until 28 Dec 2026'), ev('2026-09-29', 'Default Admin', 'Approved, to 28 Dec 2026', 'Plan rewrite is scheduled.'), ev('2026-11-24', 'system', 'Ended: the Control left the System\'s scope (Framework Scope change)')] },
    { ...base, id: 'WA-9', sys: 'payroll', code: 'A.8.15', state: 'current', requester: 'Johan Berg', requested: '2026-10-21', reqExpiry: '2027-01-12', decidedBy: 'Default Admin', decidedOn: '2026-10-22', end: '2027-01-12',
      rationale: 'The payroll batch server cannot forward its logs until the agent is certified by the vendor.', exposure: 'Changes made on the batch server are only traceable from local logs for 30 days.', comp: 'Daily export of the local log to the log archive by hand.', risk: 'Untraceable batch changes (Medium)', linked: true,
      events: [ev('2026-10-21', 'Johan Berg', 'Requested, until 12 Jan 2027'), ev('2026-10-22', 'Default Admin', 'Approved, to 12 Jan 2027', 'Johan owns Payroll, so an Admin decides.'), ev('2026-12-13', 'system', 'My tasks reminder to Johan Berg: expires in 30 days')] },
    { ...base, id: 'WA-10', sys: 'payroll', code: 'A.8.15', state: 'rejected', requester: 'Johan Berg', requested: '2026-11-20', reqExpiry: '2027-04-30', prev: 'WA-9', decidedBy: 'Default Admin', decidedOn: '2026-11-23',
      rationale: 'The vendor certification is delayed; ask for the longest term.', exposure: 'Unchanged from the current term.', comp: 'Daily manual export.', risk: 'Untraceable batch changes (Medium)', linked: true,
      events: [ev('2026-11-20', 'Johan Berg', 'Renewal requested, until 30 Apr 2027. The current term still runs to 12 Jan 2027.'), ev('2026-11-23', 'Default Admin', 'Rejected', 'Too long for a manual workaround. Ask for a shorter term with a weekly check.')] },
    { ...base, id: 'WA-13', sys: 'payroll', code: 'A.8.15', state: 'pending', requester: 'Johan Berg', requested: '2026-12-15', reqExpiry: '2027-03-12', prev: 'WA-9',
      rationale: 'The vendor certification slipped to February. The manual export keeps working in the meantime.', exposure: 'Unchanged from the current term.', comp: 'Daily manual export, now checked weekly by the Reviewer.', risk: 'Untraceable batch changes (Medium)', linked: true,
      events: [ev('2026-12-15', 'Johan Berg', 'Renewal requested, until 12 Mar 2027. The current term still ends 12 Jan 2027.')] },
    { ...base, id: 'WA-3', sys: 'payroll', code: 'A.8.10', state: 'revoked', requester: 'Johan Berg', requested: '2026-11-08', reqExpiry: '2027-02-05', decidedBy: 'Default Admin', decidedOn: '2026-11-10', end: '2027-02-05', revokedBy: 'Default Admin', revokedOn: '2026-12-12',
      rationale: 'Old payslip exports cannot be deleted until the archive migration finishes.', exposure: 'Payslip data is kept longer than the retention rule.', comp: 'Access to the export folder limited to two people.', risk: '', linked: false,
      events: [ev('2026-11-08', 'Johan Berg', 'Requested, until 5 Feb 2027'), ev('2026-11-10', 'Default Admin', 'Approved, to 5 Feb 2027', 'Johan owns Payroll, so an Admin decides. Migration finishes in January.'), ev('2026-12-12', 'Default Admin', 'Revoked', 'The new data import added another 40,000 records to the export folder; the exposure is larger than described.')] },
    { ...base, id: 'WA-4', sys: 'billing', code: 'A.8.9', state: 'withdrawn', requester: 'Marcus Lindqvist', requested: '2026-12-08', reqExpiry: '2027-01-31', withdrawnBy: 'Marcus Lindqvist', withdrawnOn: '2026-12-11',
      rationale: 'No server baseline is written yet.', exposure: 'Drift between application servers goes unnoticed.', comp: 'None apply: the baseline itself is the control.', risk: '', linked: false,
      events: [ev('2026-12-08', 'Marcus Lindqvist', 'Requested, until 31 Jan 2027'), ev('2026-12-11', 'Marcus Lindqvist', 'Withdrawn while pending', 'The baseline was finished on Friday; no waiver needed.')] },
    { ...base, id: 'WA-6', sys: 'billing', code: 'A.8.20', state: 'rejected', requester: 'Marcus Lindqvist', requested: '2026-12-02', reqExpiry: '2027-02-28', decidedBy: 'Johan Berg', decidedOn: '2026-12-05',
      rationale: 'Segmenting the application and database tiers needs a network change window in February.', exposure: 'A compromise of the application tier gives direct reach to the billing database.', comp: 'None apply.', risk: 'Flat network (High)', linked: true,
      events: [ev('2026-12-02', 'Marcus Lindqvist', 'Requested, until 28 Feb 2027'), ev('2026-12-05', 'Johan Berg', 'Rejected', 'High exposure and no compensating Control. Add host firewall rules between the tiers, then request again.')] },
    { ...base, id: 'WA-7', sys: 'hr', code: 'A.6.3', state: 'expired', requester: 'Sara Ek', requested: '2026-09-09', reqExpiry: '2026-12-10', decidedBy: 'Default Admin', decidedOn: '2026-09-11', end: '2026-12-10',
      rationale: 'The awareness course for new staff is being replaced; the old one is out of date.', exposure: 'Two intakes have had no recorded training.', comp: 'Short briefing by the manager at onboarding, noted in the HR system.', risk: 'Training gap for new staff (Medium)', linked: true,
      events: [ev('2026-09-09', 'Sara Ek', 'Requested, until 10 Dec 2026'), ev('2026-09-11', 'Default Admin', 'Approved, to 10 Dec 2026', 'New course is due in November.'), ev('2026-12-10', 'system', 'Expired (last valid day)'), ev('2026-12-11', 'system', 'My tasks follow-up to Sara Ek: the waiver has expired')] },
    { ...base, id: 'WA-1', sys: 'legacy', code: 'A.8.13', state: 'ended', endReason: 'closed', endedOn: '2026-12-09', requester: 'Marcus Lindqvist', requested: '2026-10-02', reqExpiry: '2027-01-03', decidedBy: 'Johan Berg', decidedOn: '2026-10-05', end: '2027-01-03',
      rationale: 'The archive is being wound down; backups are not worth extending.', exposure: 'Archived records exist elsewhere.', comp: 'None apply: the data is read-only and duplicated.', risk: '', linked: true,
      events: [ev('2026-10-02', 'Marcus Lindqvist', 'Requested, until 3 Jan 2027'), ev('2026-10-05', 'Johan Berg', 'Approved, to 3 Jan 2027', 'Wind-down is planned.'), ev('2026-12-09', 'system', 'Ended: the System was closed. Reopening it does not bring this approval back.')] },
  ];

  // ---- lookups ----
  const byId = (id) => R.find((r) => r.id === id);
  const ctrl = (sys, code) => CONTROLS.find((c) => c.sys === sys && c.code === code);
  const S = (r) => SYS[r.sys];
  const key = () => Appbar.role().key;
  const me = () => WHO[key()];
  const kids = (id) => R.filter((x) => x.prev === id);
  const tookEffect = (x) => !['pending', 'rejected', 'withdrawn'].includes(x.state);
  // The terms that took effect, oldest first: r's ancestry (walk prev up), then forward through the child that took effect.
  // A pending, rejected or withdrawn request is never a term; it ends the line only when it is the selected record.
  const chainOf = (r) => {
    const up = [r]; while (up[0].prev && byId(up[0].prev)) up.unshift(byId(up[0].prev));
    const line = up.slice();
    if (tookEffect(r)) { let n; while ((n = kids(line[line.length - 1].id).find(tookEffect))) line.push(n); }
    return line;
  };
  // Other requests made against a term of the line (rejected, withdrawn, or still pending), not part of the line itself
  const attemptsOf = (r) => { const line = chainOf(r); return line.flatMap((n) => kids(n.id).filter((x) => !line.includes(x))); };
  const chainAll = (r) => chainOf(r).concat(attemptsOf(r));
  const forControl = (sys, code) => R.filter((r) => r.sys === sys && r.code === code);
  const pendingOf = (sys, code) => forControl(sys, code).find((r) => r.state === 'pending');
  const currentOf = (sys, code) => forControl(sys, code).find((r) => r.state === 'current');
  const latestOf = (sys, code) => { const l = forControl(sys, code); return currentOf(sys, code) || pendingOf(sys, code) || l.sort((a, b) => (b.decidedOn || b.requested).localeCompare(a.decidedOn || a.requested) || b.id.localeCompare(a.id))[0] || null; };
  const left = (r) => r.end ? days(r.end) : null;
  const canRead = (r) => key() === 'ADMIN' || S(r).access.includes(me());

  // ---- rules ----
  const isOwner = (sys) => SYS[sys].owner === me();
  const isOpen = (sys) => !SYS[sys].closed;
  function whyNoRequest(sys, code) { // null = the acting user may request or renew
    const c = ctrl(sys, code);
    if (!isOwner(sys)) return 'Only ' + SYS[sys].owner + ', the System\'s owner, requests or renews a waiver for ' + SYS[sys].name + '.';
    if (!isOpen(sys)) return SYS[sys].name + ' is closed. A closed System takes no new requests; reopen it first.';
    if (c && c.app === false) return code + ' no longer applies to ' + SYS[sys].name + ' (scope lost). A waiver can only be requested on an applicable Control.';
    if (pendingOf(sys, code)) return 'A request is already pending for this Control. Withdraw it first to send a new one.';
    return null;
  }
  function eligible(r, person) { // who may decide this request or revoke this approval
    const u = USERS[person]; if (!u || !u.ro) return u && u.role === 'Business Risk Owner' ? 'Business Risk Owners read waivers in their portfolio but cannot decide or revoke them.' : 'Only Risk Owners and Admins decide waivers.';
    if (!S(r).access.includes(person) && person !== 'Default Admin') return 'You cannot open ' + S(r).name + '.';
    if (r.requester === person) return 'You requested this waiver. Someone else decides.';
    if (S(r).owner === person) return 'You own ' + S(r).name + '. Another Risk Owner or an Admin decides.';
    if (!isOpen(r.sys)) return S(r).name + ' is closed.';
    return null;
  }
  const whyNoDecide = (r) => r.state === 'pending' ? eligible(r, me()) : 'Nothing is waiting for a decision.';
  const whyNoRevoke = (r) => r.state === 'current' ? eligible(r, me()) : 'Only a current approval is revoked or shortened.';
  const whyNoWithdraw = (r) => r.state !== 'pending' ? 'Only a pending request is withdrawn.' : !isOwner(r.sys) ? 'Only the System\'s current owner (' + S(r).owner + ') withdraws a request.' : !isOpen(r.sys) ? S(r).name + ' is closed.' : null;
  const deciders = (r) => ALL.filter((p) => !eligible(r, p));
  const maxEnd = (r, on) => { const cap = addDays(on || TODAY, MAX_DAYS); return r.reqExpiry < cap ? r.reqExpiry : cap; };

  // ---- small renderers ----
  const STATE = {
    pending: ['warn', 'Pending decision'], current: ['success', 'Approved, current'], rejected: ['danger', 'Rejected'], expired: ['expired', 'Expired'],
    withdrawn: ['withdrawn', 'Withdrawn'], revoked: ['revoked', 'Revoked'], ended: ['paused', 'Ended'], replaced: ['replaced', 'Replaced by renewal'],
  };
  function chip(r) {
    const [cls, label] = STATE[r.state];
    const extra = r.state === 'ended' ? (r.endReason === 'scope' ? ': scope lost' : ': System closed') : '';
    return `<span class="chip ${cls}">${label}${extra}</span>`;
  }
  function leftChip(r) {
    if (r.state !== 'current') return '';
    const n = left(r);
    return `<span class="left ${n <= 30 ? 'soon' : ''}">${n === 0 ? 'last valid day is today' : plural(n, 'day') + ' left'}</span>`;
  }
  const noneChip = '<span class="chip none">Waived, no approval</span>';
  const lk = (id) => `<a class="lk" href="#" data-open="${id}">${id}</a>`;
  const termText = (r) => r.end ? `${fmt(r.decidedOn)} to ${fmt(r.end)}` : '';
  function summary(r) {
    const prev = r.prev && byId(r.prev), next = R.find((x) => x.prev === r.id);
    const c = ctrl(r.sys, r.code);
    return `<dl class="kv">
      <dt>Waiver Approval</dt><dd>${r.id} ${chip(r)} ${leftChip(r)}</dd>
      <dt>System</dt><dd>${esc(S(r).name)}${S(r).closed ? ' (closed ' + fmt(S(r).closed) + ')' : ''} · owner ${esc(S(r).owner)}</dd>
      <dt>Control</dt><dd>${esc(r.code)} ${esc(c ? c.name : '')}</dd>
      <dt>Requested</dt><dd>${fmt(r.requested)} by ${esc(r.requester)}, until ${fmt(r.reqExpiry)}</dd>
      ${r.end ? `<dt>Term</dt><dd>${termText(r)} <span class="hint">(last valid UTC day ${fmt(r.end)})</span></dd>` : ''}
      <dt>Rationale</dt><dd>${esc(r.rationale)}</dd>
      <dt>Residual exposure</dt><dd>${esc(r.exposure)}</dd>
      <dt>Compensating Controls</dt><dd>${esc(r.comp)}</dd>
      <dt>Linked Risk</dt><dd>${r.risk ? esc(r.risk) : '<span class="nolink">None linked</span>'}</dd>
      <dt>Waived Assessment</dt><dd>${r.linked ? 'Linked to the existing Waived Control Assessment' : '<span class="nolink">Not linked</span>'}</dd>
      ${prev ? `<dt>Renews</dt><dd>${lk(prev.id)} ${chip(prev)}</dd>` : ''}${next ? `<dt>Renewed by</dt><dd>${lk(next.id)} ${chip(next)}</dd>` : ''}
    </dl>`;
  }
  function chainHtml(r) {
    const c = chainOf(r), att = attemptsOf(r);
    if (c.length === 1 && !att.length) return '<p class="muted-s">A first request: no earlier term.</p>';
    return `<ol class="chain">${c.map((x, i) => {
      const at = att.filter((y) => y.prev === x.id);
      return `<li${x.id === r.id ? ' aria-current="true"' : ''}><span class="dot">${i + 1}</span><div class="c">${lk(x.id)} ${chip(x)}<small>${x.end ? termText(x) : 'Requested ' + fmt(x.requested) + ' until ' + fmt(x.reqExpiry)}${x.prev ? ', renews ' + x.prev : ', first term'}</small>${at.map((y) => `<small>Also asked to renew this term: ${lk(y.id)} ${chip(y)}, ${fmt(y.requested)}${y.id === r.id ? ' (selected)' : ''}</small>`).join('')}</div></li>`;
    }).join('')}</ol>`;
  }
  function timelineHtml(r) {
    const tone = (e) => /Approved|Renewal approved/.test(e.what) ? 't-ok' : /Rejected|Revoked|Expired|Ended/.test(e.what) ? 't-bad' : /Requested|requested/.test(e.what) ? 't-wait' : 't-evt';
    return `<ul class="tl">${r.events.map((e) => `<li class="${tone(e)}"><div class="h"><b>${esc(e.who)}</b> ${esc(e.what)}</div><div class="when">${fmt(e.when)}</div>${e.reason ? `<p class="q">${esc(e.reason)}</p>` : ''}</li>`).join('')}</ul>`;
  }
  function stateNote(r) {
    const n = {
      pending: ['', '<b>Waiting for a decision.</b> ' + (r.prev ? 'The current term (' + r.prev + ') keeps running to ' + fmt(byId(r.prev).end) + ' whatever happens here; only an approval replaces it.' : 'Nothing is in force yet.') + ' The requester can withdraw it.'],
      current: [r.end && left(r) <= 30 ? 'warn' : 'ok', '<b>In force until ' + fmt(r.end) + '.</b> The last valid day is in UTC. The owner is reminded 30 days before; a renewal is a new request.'],
      rejected: ['bad', '<b>Rejected on ' + fmt(r.decidedOn) + ' by ' + esc(r.decidedBy) + '.</b> Nothing was in force. The owner can request again.'],
      expired: ['bad', '<b>Expired on ' + fmt(r.end) + '.</b> The Control Assessment still shows Waived: expiry does not change it. The owner is asked in My tasks to renew or to change the Assessment.'],
      withdrawn: ['', '<b>Withdrawn by ' + esc(r.withdrawnBy) + ' on ' + fmt(r.withdrawnOn) + '</b> before a decision.'],
      revoked: ['bad', '<b>Revoked by ' + esc(r.revokedBy) + ' on ' + fmt(r.revokedOn) + '</b>, ' + (r.end ? 'before its last valid day (' + fmt(r.end) + ')' : '') + '. The Control Assessment keeps its status; the owner decides what to do with it.'],
      ended: ['pause', r.endReason === 'scope' ? '<b>Ended on ' + fmt(r.endedOn) + ': the Control left the System\'s scope.</b> Restoring the scope does not bring it back; request a new waiver.' : '<b>Ended on ' + fmt(r.endedOn) + ': the System was closed.</b> Reopening the System does not bring it back; request a new waiver.'],
      replaced: ['', '<b>Replaced by an approved renewal.</b> The renewal took over on the day it was approved.'],
    }[r.state];
    return `<div class="note ${n[0]}">${n[1]}</div>`;
  }
  const noChange = '<div class="note"><b>A Waiver Approval is only a record.</b> It does not change the Control Assessment status (Waived stays Waived, or stays what it is), Framework scoring, a Risk, staged gates, the ATO or a Change Review.</div>';

  // ---- forms ----
  function requestForm(sys, code, renews) {
    const why = whyNoRequest(sys, code), c = ctrl(sys, code);
    if (why) return `<div class="note warn"><b>Cannot request.</b> ${esc(why)}</div>`;
    const maxD = addDays(TODAY, MAX_DAYS);
    const risks = ['TLS legacy protocols enabled (Medium)', 'Backup copy only on site (Medium)', 'Flat network (High)', 'Untraceable batch changes (Medium)'];
    return `<div class="fm" data-form="request" data-sys="${sys}" data-code="${esc(code)}" data-prev="${renews || ''}">
      <p class="muted-s">${renews ? 'Renewal of ' + renews + ' for ' : 'Request for '}<b>${esc(code)} ${esc(c ? c.name : '')}</b> on ${esc(SYS[sys].name)}. It starts only when a Risk Owner or an Admin approves it.</p>
      <label class="f">Rationale<textarea data-f="rationale" placeholder="Why can this Control not be met for now?"></textarea></label>
      <label class="f">Residual exposure<textarea data-f="exposure" placeholder="What is left exposed while it is waived?"></textarea></label>
      <label class="f">Compensating Controls, or why none apply<textarea data-f="comp" placeholder="What reduces the exposure, or: none apply because&hellip;"></textarea></label>
      <div class="two">
        <label class="f">Requested expiry <span class="hint">at most ${MAX_DAYS} days, to ${fmt(maxD)}</span><input type="date" data-f="expiry" min="${addDays(TODAY, 1)}" max="${maxD}" value="${renews ? '' : addDays(TODAY, 60)}"></label>
        <label class="f">Linked Risk <span class="hint">optional</span><select data-f="risk"><option value="">None</option>${risks.map((x) => `<option>${esc(x)}</option>`).join('')}</select></label>
      </div>
      <label class="f" style="grid-template-columns:auto 1fr;align-items:center;gap:8px;font-weight:500"><input type="checkbox" data-f="linked" ${c && c.status === 'Waived' ? 'checked' : ''}> Link the existing Waived Control Assessment <span class="hint">optional</span></label>
      <p class="err" data-err role="alert"></p>
      <div class="actions"><button class="btn primary" type="button" data-act="request">${renews ? 'Send renewal request' : 'Send request'}</button></div>
    </div>`;
  }
  function decidePanel(r) {
    const need = (label, extra) => `<label class="f">${label}<textarea data-f="reason" placeholder="Required. It is kept in the record."></textarea></label>${extra || ''}`;
    if (r.state === 'pending') {
      const why = whyNoDecide(r);
      if (why) return `<div class="note warn"><b>You cannot decide this one.</b> ${esc(why)}<br><span class="hint">Who can: ${deciders(r).map((p) => esc(p) + ' (' + USERS[p].role + ')').join(', ') || 'nobody with access'}.</span></div>`;
      const end = maxEnd(r);
      return `<div class="fm" data-form="decide" data-id="${r.id}"><h3 style="margin:0;font-size:.88rem">Decide</h3>
        <div class="note">If approved today the term runs <b>${fmt(TODAY)} to ${fmt(end)}</b> (${plural(days(end) + 1, 'day')}${end < r.reqExpiry ? ', capped at ' + MAX_DAYS + ' days' : ''}), counted from the decision, never past the requested expiry.${r.prev ? ' It replaces ' + r.prev + ' immediately.' : ''}</div>
        <label class="f">Term ends <span class="hint">optional shortening, last valid UTC day</span><input type="date" data-f="end" min="${addDays(TODAY, 1)}" max="${end}" value="${end}"></label>
        ${need('Reason')}
        <p class="err" data-err role="alert"></p>
        <div class="actions"><button class="btn primary" type="button" data-act="approve">Approve</button><button class="btn bad" type="button" data-act="reject">Reject</button></div></div>`;
    }
    if (r.state === 'current') {
      const why = whyNoRevoke(r);
      if (why) return `<div class="note warn"><b>You cannot shorten or revoke this.</b> ${esc(why)}</div>`;
      return `<div class="fm" data-form="revoke" data-id="${r.id}"><h3 style="margin:0;font-size:.88rem">Shorten or revoke</h3>
        <label class="f">New last valid day <span class="hint">earlier than ${fmt(r.end)}</span><input type="date" data-f="end" min="${addDays(TODAY, 0)}" max="${addDays(r.end, -1)}" value="${addDays(r.end, -1) > addDays(TODAY, 14) ? addDays(TODAY, 14) : TODAY}"></label>
        ${need('Reason')}
        <p class="err" data-err role="alert"></p>
        <div class="actions"><button class="btn" type="button" data-act="shorten">Shorten the term</button><button class="btn bad" type="button" data-act="revoke">Revoke now</button></div></div>`;
    }
    return '';
  }
  function ownerPanel(r) { // withdraw, renew
    const bits = [];
    if (r.state === 'pending' && !whyNoWithdraw(r)) bits.push(`<div class="fm" data-form="withdraw" data-id="${r.id}"><h3 style="margin:0;font-size:.88rem">Withdraw this request</h3><label class="f">Reason<textarea data-f="reason" placeholder="Required."></textarea></label><p class="err" data-err role="alert"></p><div class="actions"><button class="btn bad" type="button" data-act="withdraw">Withdraw request</button></div></div>`);
    if (r.state === 'pending' && whyNoWithdraw(r)) bits.push(`<div class="note"><b>Only the System's owner withdraws.</b> ${esc(whyNoWithdraw(r))}</div>`);
    return bits.join('');
  }

  // ---- the Control drawer card (Assessment, Requirement result and Waiver Approval together) ----
  function drawerCard(sys, code, opts) {
    opts = opts || {};
    const c = ctrl(sys, code), r = latestOf(sys, code), s = SYS[sys];
    let ap;
    if (!r) ap = c && c.status === 'Waived'
      ? `<div class="note warn"><b>Waived, with no Waiver Approval.</b> This Control was waived before waivers got a term, so it has no end date and no reminder. It is shown as it is; nothing expires.</div>`
      : '<p class="muted-s">No Waiver Approval. This Control is not waived.</p>';
    else ap = `<div class="row">${chip(r)} ${leftChip(r)} <span class="muted-s">${lk(r.id)} · ${r.end ? termText(r) : 'requested ' + fmt(r.requested)}</span></div>${stateNote(r)}`;
    const exp = r && r.state === 'expired' && c && c.status === 'Waived';
    const pend = r && r.state === 'current' && pendingOf(sys, code);
    return `<article class="drawer" aria-label="${esc(code)} on ${esc(s.name)}">
      <header><span class="code">${esc(code)} ${esc(c ? c.name : '')}</span><small>${esc(s.name)}${s.closed ? ' · closed ' + fmt(s.closed) : ''}${c && c.app === false ? ' · no longer applicable (stale)' : ''}</small></header>
      <div class="sec"><h3>Where this Control stands</h3>
        <div class="trio"><div><span class="k">Control Assessment</span><span>${c ? esc(c.status) : ''}</span><span class="nochange">Set by a person, as before</span></div>
        <div><span class="k">Requirement result</span><span>${c ? esc(c.req) : ''}</span><span class="nochange">Derived, as before</span></div>
        <div><span class="k">Waiver Approval</span><span>${r ? chip(r) : (c && c.status === 'Waived' ? noneChip : '<span class="muted-s">None</span>')}</span><span class="nochange">Separate record</span></div></div>
        ${exp ? `<div class="note bad"><b>Shows Waived, but the approval has expired.</b> The Assessment stays Waived until someone changes it. The expiry only shows here, in My tasks and in reports.</div>` : ''}
        ${pend ? `<div class="note warn"><b>A renewal is pending</b> (${lk(pend.id)}). It does not extend the current term until approved.</div>` : ''}
      </div>
      <div class="sec"><h3>Waiver Approval</h3>${ap}${r && !opts.compact ? `<div>${summary(r)}</div>` : ''}</div>
      ${opts.noChange === false ? '' : `<div class="sec">${noChange}</div>`}
    </article>`;
  }

  // ---- My tasks ----
  function tasks(roleKey) {
    const p = WHO[roleKey], out = [];
    R.forEach((r) => {
      if (r.state === 'pending' && !eligible(r, p) && !S(r).closed) out.push({ wa: r, kind: 'decide', text: `Decide the waiver request for ${r.code} on ${S(r).name}`, sub: `${r.id} · requested by ${r.requester} ${fmt(r.requested)} · until ${fmt(r.reqExpiry)}`, order: 0 });
      if (r.state === 'current' && S(r).owner === p && left(r) <= 30 && !pendingOf(r.sys, r.code)) out.push({ wa: r, kind: 'remind', text: `Waiver for ${r.code} on ${S(r).name} expires ${rel(left(r))}`, sub: `${r.id} · last valid day ${fmt(r.end)} · renew now or let it lapse`, order: 1 });
      if (r.state === 'expired' && S(r).owner === p && latestOf(r.sys, r.code) === r) out.push({ wa: r, kind: 'expired', text: `Waiver for ${r.code} on ${S(r).name} has expired`, sub: `${r.id} · ended ${fmt(r.end)} · the Control still shows Waived`, order: 2 });
    });
    return out.sort((a, b) => a.order - b.order);
  }
  function tasksHtml(roleKey, openAttr) {
    const t = tasks(roleKey);
    const act = (x) => x.kind === 'decide' ? 'Review' : x.kind === 'remind' ? 'Renew' : 'Renew';
    return t.length ? `<ul class="rl">${t.map((x) => `<li class="pick" tabindex="0" ${openAttr || 'data-open'}="${x.wa.id}"${x.kind !== 'decide' ? ' data-renew="1"' : ' data-decide="1"'}><div><div class="t">${esc(x.text)}</div><div class="s">${esc(x.sub)}</div></div><div class="side">${chip(x.wa)}<span class="btn">${act(x)}</span></div></li>`).join('')}</ul>`
      : '<p class="muted-s" style="padding:12px 18px">Nothing for you. Waiver tasks reach System owners (30 days before expiry, and after an expiry) and Risk Owners and Admins with a request to decide.</p>';
  }

  // ---- reporting ----
  function soaRows(sys) {
    return CONTROLS.filter((c) => c.sys === sys).map((c) => {
      const r = latestOf(sys, c.code);
      const stale = r && r.state === 'expired' && c.status === 'Waived';
      return `<tr><td><b>${esc(c.code)}</b> ${esc(c.name)}${c.app === false ? '<br><span class="muted-s">No longer applicable (stale)</span>' : ''}</td><td>${esc(c.status)}</td><td>${esc(c.req)}</td>
        <td>${r ? chip(r) + (r.state === 'current' ? ' ' + leftChip(r) : '') : (c.status === 'Waived' ? noneChip : '<span class="muted-s">None</span>')}${stale ? '<br><span class="muted-s">Shows Waived; approval expired ' + fmt(r.end) + '</span>' : ''}</td>
        <td>${r && r.end ? fmt(r.end) : ''}</td></tr>`;
    }).join('');
  }
  function soaTable(sys) {
    return `<div class="tbw"><table class="tb"><thead><tr><th>Control</th><th>Assessment</th><th>Requirement</th><th>Waiver Approval</th><th>Last valid day</th></tr></thead><tbody>${soaRows(sys)}</tbody></table></div>`;
  }
  function counts(fwi) {
    const rs = R.filter((r) => { const c = ctrl(r.sys, r.code); return c && c.fw.includes(fwi); });
    const exp = rs.filter((r) => r.state === 'expired' && latestOf(r.sys, r.code) === r);
    return { pending: rs.filter((r) => r.state === 'pending').length, current: rs.filter((r) => r.state === 'current').length, expired: exp.length };
  }
  const SCORE = [71, 64, 82];
  function frameworkTable() {
    return `<div class="tbw"><table class="tb"><thead><tr><th>Framework</th><th>Compliance</th><th>Pending</th><th>Current</th><th>Expired</th></tr></thead><tbody>${FWS.map((f, i) => { const n = counts(i); return `<tr><td><b>${esc(f)}</b></td><td>${SCORE[i]}% <span class="muted-s">unchanged by waivers</span></td><td>${n.pending}</td><td>${n.current}</td><td>${n.expired ? '<b style="color:var(--bad)">' + n.expired + '</b>' : 0}</td></tr>`; }).join('')}</tbody></table></div>`;
  }

  // ---- actions (prototype only: mutate memory, then call back) ----
  function bind(root, onChange) {
    root.addEventListener('click', (e) => {
      const b = e.target.closest('[data-act]'); if (!b) return;
      const f = b.closest('[data-form]'), g = (n) => { const x = f.querySelector('[data-f="' + n + '"]'); return x ? (x.type === 'checkbox' ? x.checked : x.value.trim()) : ''; };
      const fail = (m) => { f.querySelector('[data-err]').textContent = m; };
      const act = b.dataset.act, r = f.dataset.id && byId(f.dataset.id);
      if (act === 'request') {
        const sys = f.dataset.sys, code = f.dataset.code, why = whyNoRequest(sys, code);
        if (why) return fail(why);
        for (const [k, l] of [['rationale', 'rationale'], ['exposure', 'residual exposure'], ['comp', 'compensating Controls, or why none apply']]) if (!g(k)) return fail('Add the ' + l + '.');
        const ex = g('expiry'); if (!ex || ex <= TODAY) return fail('Pick a requested expiry after today.');
        if (ex > addDays(TODAY, MAX_DAYS)) return fail('A term is at most ' + MAX_DAYS + ' days.');
        const n = R.reduce((m, x) => Math.max(m, +x.id.slice(3)), 0) + 1, prev = f.dataset.prev || null;
        R.push({ ...base, id: 'WA-' + n, sys, code, state: 'pending', requester: me(), requested: TODAY, reqExpiry: ex, prev, rationale: g('rationale'), exposure: g('exposure'), comp: g('comp'), risk: g('risk'), linked: g('linked'), events: [ev(TODAY, me(), (prev ? 'Renewal requested' : 'Requested') + ', until ' + fmt(ex) + (prev ? '. The current term still runs to ' + fmt(byId(prev).end) + '.' : ''))] });
        Kit.toast('Request WA-' + n + ' sent for a decision'); return onChange(R[R.length - 1]);
      }
      if (!r) return;
      const reason = g('reason');
      if (!reason) return fail('A reason is required.');
      if (act === 'approve' || act === 'reject') {
        const why = whyNoDecide(r); if (why) return fail(why);
        if (act === 'reject') { r.state = 'rejected'; r.decidedBy = me(); r.decidedOn = TODAY; r.events.push(ev(TODAY, me(), 'Rejected', reason)); Kit.toast(r.id + ' rejected'); return onChange(r); }
        const end = g('end') || maxEnd(r); if (end > maxEnd(r) || end <= TODAY) return fail('The term ends after today and no later than ' + fmt(maxEnd(r)) + '.');
        const prev = r.prev && byId(r.prev);
        if (prev && prev.state === 'current') { prev.state = 'replaced'; prev.events.push(ev(TODAY, 'system', 'Replaced by the approved renewal ' + r.id)); }
        r.state = 'current'; r.decidedBy = me(); r.decidedOn = TODAY; r.end = end;
        r.events.push(ev(TODAY, me(), 'Approved, term to ' + fmt(end) + (end < r.reqExpiry ? ' (shorter than requested)' : ''), reason));
        Kit.toast(r.id + ' approved'); return onChange(r);
      }
      if (act === 'shorten' || act === 'revoke') {
        const why = whyNoRevoke(r); if (why) return fail(why);
        if (act === 'revoke') { r.state = 'revoked'; r.revokedBy = me(); r.revokedOn = TODAY; r.events.push(ev(TODAY, me(), 'Revoked', reason)); Kit.toast(r.id + ' revoked'); return onChange(r); }
        const end = g('end'); if (!end || end >= r.end || end < TODAY) return fail('Pick a last valid day from today to before ' + fmt(r.end) + '.');
        r.events.push(ev(TODAY, me(), 'Shortened from ' + fmt(r.end) + ' to ' + fmt(end), reason)); r.end = end; Kit.toast(r.id + ' shortened'); return onChange(r);
      }
      if (act === 'withdraw') {
        const why = whyNoWithdraw(r); if (why) return fail(why);
        r.state = 'withdrawn'; r.withdrawnBy = me(); r.withdrawnOn = TODAY; r.events.push(ev(TODAY, me(), 'Withdrawn while pending', reason)); Kit.toast(r.id + ' withdrawn'); return onChange(r);
      }
    });
  }

  window.WA = { esc, TODAY, MAX_DAYS, fmt, days, rel, plural, addDays, R, SYS, CONTROLS, FWS, STATE, byId, ctrl, S, me, key, USERS, chainOf, attemptsOf, chainAll, forControl, pendingOf, currentOf, latestOf, left, canRead,
    isOwner, isOpen, whyNoRequest, whyNoDecide, whyNoRevoke, whyNoWithdraw, deciders, maxEnd, chip, leftChip, noneChip, lk, termText, summary, chainHtml, timelineHtml, stateNote, noChange,
    requestForm, decidePanel, ownerPanel, drawerCard, tasks, tasksHtml, soaTable, frameworkTable, counts, bind };
})();
