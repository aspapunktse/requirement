// Fixtures and shared rendering for the Business continuity proposals (#649, part of #558). Static: nothing is saved, state lives in
// this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "Business Service" and "Recovery Exercise" are working names (the terms are settled on #558's slice 1, #650).
// Rules shown here (product owner, #558): a Business Service has an owner (any User), an impact assessment and the Systems and
// Vendors it depends on, each with a recovery time (RTO), a recovery point (RPO) and a recovery role. Recovery dependencies are
// not Control Inheritance (ADR 0008). The recovery plan is versioned. The owner records each exercise result; a Risk Owner who is
// not the owner signs it off. A failed exercise opens a Risk on the service's primary System. The System's Profile shows its role.
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-19';
  const CADENCE = 12; // months between exercises
  const addMonths = (iso, m) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); };
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');
  const hrs = (h) => h === 0 ? 'none' : h < 1 ? Math.round(h * 60) + ' min' : h % 24 === 0 && h >= 48 ? h / 24 + ' days' : h + ' h';
  const mins = (m) => m === 0 ? 'no loss' : m < 60 ? m + ' min' : m % 60 === 0 ? m / 60 + ' h' : Math.floor(m / 60) + ' h ' + (m % 60) + ' min';

  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', REVIEWER: 'Sara Ek', RISK_OWNER: 'Johan Berg', BUSINESS_RISK_OWNER: 'Lena Holm', COMPLIANCE_MANAGER: 'Anna Sjöberg', INTERNAL_AUDITOR: 'Eva Nyström', ADMIN: 'Default Admin' };
  const RISK_OWNERS = ['Johan Berg', 'Elin Strand']; // Elin has no entry in the header's switcher
  const ROLES = ['Primary', 'Standby', 'Data source', 'Upstream feed', 'Supporting', 'External provider'];

  const SYSTEMS = {
    'Payroll': { owner: 'Marcus Lindqvist', note: 'Salary runs, tax reports' },
    'HR Core': { owner: 'Sara Ek', note: 'Employees and contracts' },
    'Bank file gateway': { owner: 'Marcus Lindqvist', note: 'Payment files to the bank' },
    'Identity provider': { owner: 'Default Admin', note: 'Single sign-on' },
    'Web shop platform': { owner: 'Anna Sjöberg', note: 'Storefront and checkout' },
    'Order database': { owner: 'Anna Sjöberg', note: 'Orders and stock' },
    'Ticketing': { owner: 'Lena Holm', note: 'Customer cases' },
    'Reporting warehouse': { owner: 'Johan Berg', note: 'Regulatory extracts' },
    'Data integration hub': { owner: 'Johan Berg', note: 'Feeds into the warehouse' },
  };

  const D = (k, name, role, rto, rpo, o) => ({ k, name, role, rto, rpo, ...o });
  const SV = [
    {
      id: 'BS-1', name: 'Salary and payroll payments', owner: 'Marcus Lindqvist', primary: 'Payroll', rto: 8, rpo: 60, summary: 'Monthly salary runs and tax reporting for 1 240 employees.',
      impact: { on: '2026-06-10', by: 'Marcus Lindqvist', tier: 'Critical', mtpd: 24, levels: { Financial: 'High', Legal: 'Critical', Safety: 'Low', Reputation: 'High' }, note: 'A missed salary run breaches the collective agreement after 24 hours.' },
      deps: [
        D('System', 'Payroll', 'Primary', 8, 60), D('System', 'HR Core', 'Data source', 24, 240), D('System', 'Bank file gateway', 'Upstream feed', 4, 0),
        D('System', 'Identity provider', 'Supporting', 2, 0), D('Vendor', 'Nordic Payment Services AB', 'External provider', 12, 60, { contract: 'Support contract SLA: 12 h restore' }),
      ],
      plans: [
        { n: '1.0', on: '2025-09-02', by: 'Marcus Lindqvist', summary: 'First plan: restore Payroll from the nightly backup.', link: 'https://docs.example.org/bcp/payroll/v1.0' },
        { n: '2.0', on: '2026-04-14', by: 'Marcus Lindqvist', summary: 'Warm standby in the second data centre; manual bank-file fallback.', link: 'https://docs.example.org/bcp/payroll/v2.0' },
      ],
      ex: [
        { id: 'EX-1', date: '2025-10-08', kind: 'Tabletop', plan: '1.0', scenario: 'Payroll unavailable on payday.', result: 'pass', rto: 6, rpo: 60, by: 'Marcus Lindqvist', note: 'Walk-through only; no restore run.', signoff: { by: 'Johan Berg', on: '2025-10-15', note: 'Fine for a tabletop.' }, risk: null },
        { id: 'EX-2', date: '2026-11-26', kind: 'Failover', plan: '2.0', scenario: 'Fail over Payroll to the standby and run a salary file.', result: 'fail', rto: 14, rpo: 45, by: 'Marcus Lindqvist', miss: 'Payroll', note: 'Standby was missing the bank certificate; 6 hours lost on the manual import.', signoff: { by: 'Johan Berg', on: '2026-12-02', note: 'Result confirmed; the follow-up Risk stays open until the certificate step is automated.' }, risk: 'RSK-212' },
        { id: 'EX-3', date: '2026-12-10', kind: 'Restore', plan: '2.0', scenario: 'Restore Payroll and HR Core from backup after the certificate fix.', result: 'pass', rto: 7, rpo: 50, by: 'Marcus Lindqvist', note: 'Back in 7 hours with the certificate in the runbook.', signoff: null, risk: null },
      ],
    },
    {
      id: 'BS-2', name: 'Web shop and checkout', owner: 'Anna Sjöberg', primary: 'Web shop platform', rto: 4, rpo: 15, summary: 'Customer orders and card payments, around the clock.',
      impact: { on: '2026-02-20', by: 'Anna Sjöberg', tier: 'Critical', mtpd: 8, levels: { Financial: 'Critical', Legal: 'Medium', Safety: 'Low', Reputation: 'High' }, note: 'About 90 000 SEK of orders an hour at peak.' },
      deps: [
        D('System', 'Web shop platform', 'Primary', 4, 15), D('System', 'Order database', 'Data source', 2, 5), D('System', 'Identity provider', 'Supporting', 2, 0),
        D('Vendor', 'Kortbetalning Norden AB', 'External provider', 8, 0, { contract: 'No restore time in the contract' }), D('Vendor', 'EdgeCache Networks', 'Upstream feed', 1, 0),
      ],
      plans: [{ n: '1.0', on: '2025-02-11', by: 'Anna Sjöberg', summary: 'Failover to the secondary region, DNS switch by the platform team.', link: 'https://docs.example.org/bcp/webshop/v1.0' }],
      ex: [{ id: 'EX-4', date: '2025-10-22', kind: 'Failover', plan: '1.0', scenario: 'Region outage during a campaign.', result: 'pass', rto: 3.5, rpo: 10, by: 'Anna Sjöberg', note: 'Within targets.', signoff: { by: 'Johan Berg', on: '2025-10-29', note: '' }, risk: null }],
    },
    {
      id: 'BS-3', name: 'Customer support desk', owner: 'Lena Holm', primary: 'Ticketing', rto: 24, rpo: 240, summary: 'Phone and e-mail support for private customers.',
      impact: { on: '2026-08-05', by: 'Lena Holm', tier: 'Important', mtpd: 72, levels: { Financial: 'Medium', Legal: 'Low', Safety: 'Low', Reputation: 'Medium' }, note: 'Customers can use the web form while the desk is down.' },
      deps: [D('System', 'Ticketing', 'Primary', 24, 240), D('System', 'Identity provider', 'Supporting', 2, 0), D('Vendor', 'Telefoni Sverige AB', 'External provider', 48, 0, { contract: 'Best effort, no SLA' })],
      plans: [{ n: '0.1', on: '2026-10-30', by: 'Lena Holm', summary: 'Draft: switch to the shared mailbox.', link: 'https://docs.example.org/bcp/support/v0.1' }],
      ex: [],
    },
    {
      id: 'BS-4', name: 'Regulatory reporting', owner: 'Johan Berg', primary: 'Reporting warehouse', rto: 48, rpo: 1440, summary: 'Quarterly and incident reports to the supervisory authority.',
      impact: { on: '2026-05-12', by: 'Johan Berg', tier: 'Important', mtpd: 120, levels: { Financial: 'Low', Legal: 'Critical', Safety: 'Low', Reputation: 'Medium' }, note: 'Late filing triggers a penalty after 5 days.' },
      deps: [D('System', 'Reporting warehouse', 'Primary', 48, 1440), D('System', 'Data integration hub', 'Upstream feed', 24, 240)],
      plans: [{ n: '1.0', on: '2026-05-20', by: 'Johan Berg', summary: 'Rebuild the warehouse from the source extracts.', link: 'https://docs.example.org/bcp/reporting/v1.0' }],
      ex: [{ id: 'EX-5', date: '2026-12-04', kind: 'Restore', plan: '1.0', scenario: 'Rebuild the warehouse from extracts.', result: 'pass', rto: 40, rpo: 1200, by: 'Johan Berg', note: 'Rebuilt in 40 hours.', signoff: null, risk: null }],
    },
    {
      id: 'BS-5', name: 'Staff e-mail and sign-in', owner: 'Sara Ek', primary: 'Identity provider', rto: 4, rpo: 0, summary: 'Single sign-on and e-mail for all staff.',
      impact: { on: '2026-03-02', by: 'Sara Ek', tier: 'Important', mtpd: 24, levels: { Financial: 'Medium', Legal: 'Low', Safety: 'Low', Reputation: 'Medium' }, note: 'Most other services need sign-in to run their recovery.' },
      deps: [D('System', 'Identity provider', 'Primary', 2, 0), D('Vendor', 'CloudMail Europe', 'External provider', 4, 0, { contract: 'Support contract SLA: 4 h restore' })],
      plans: [{ n: '1.0', on: '2026-03-10', by: 'Sara Ek', summary: 'Second identity provider tenant kept warm; mail routed by the vendor.', link: 'https://docs.example.org/bcp/signin/v1.0' }],
      ex: [{ id: 'EX-6', date: '2026-09-15', kind: 'Failover', plan: '1.0', scenario: 'Primary tenant unavailable.', result: 'pass', rto: 1.5, rpo: 0, by: 'Sara Ek', note: 'Switched in 90 minutes.', signoff: { by: 'Johan Berg', on: '2026-09-22', note: '' }, risk: null }],
    },
  ];
  const RISKS = [{ id: 'RSK-212', title: 'Payroll cannot be failed over inside 8 hours', system: 'Payroll', from: 'EX-2', status: 'Open', owner: 'Johan Berg', opened: '2026-11-26' }];
  let riskSeq = 213;

  const byId = (id) => SV.find((s) => s.id === id);
  const key = () => Appbar.role().key;
  const me = () => WHO[key()];
  const isOwner = (s) => s.owner === me();
  const isRiskOwner = () => key() === 'RISK_OWNER';
  const canSign = (s, x) => isRiskOwner() && s.owner !== me() && x.by !== me() && !x.signoff;
  const planNow = (s) => s.plans[s.plans.length - 1];
  const exSorted = (s) => s.ex.slice().sort((a, b) => b.date.localeCompare(a.date));
  const lastEx = (s) => exSorted(s)[0] || null;
  const lastSigned = (s) => exSorted(s).find((x) => x.signoff) || null;
  const nextDue = (s) => { const l = lastSigned(s) || lastEx(s); return l ? addMonths(l.date, CADENCE) : null; };
  const pendingSign = (s) => s.ex.filter((x) => !x.signoff);
  // test state: never | awaiting | overdue | failed | tested
  function testState(s) {
    const l = lastEx(s);
    if (!l) return 'never';
    if (!l.signoff) return 'awaiting';
    if (l.result === 'fail') return 'failed';
    return days(nextDue(s)) < 0 ? 'overdue' : 'tested';
  }
  const TS = { never: ['Never tested', 'danger'], awaiting: ['Awaiting sign-off', 'wait'], overdue: ['Test overdue', 'danger'], failed: ['Last test failed', 'danger'], tested: ['Tested', 'success'] };
  const tChip = (s) => { const [l, c] = TS[testState(s)]; return `<span class="chip ${c}">${l}</span>`; };
  const tierChip = (s) => `<span class="chip ${s.impact.tier === 'Critical' ? 'danger' : 'warn'}">${esc(s.impact.tier)}</span>`;
  const openRisk = (s) => RISKS.filter((r) => r.system === s.primary && r.status === 'Open');
  const planExercised = (s) => s.ex.some((x) => x.plan === planNow(s).n && x.kind !== 'Tabletop');
  // Checks on the dependencies against the service's own targets.
  function depIssues(s) {
    const out = [];
    s.deps.forEach((d) => {
      if (d.rto > s.rto) out.push(`${d.name} has a recovery time of ${hrs(d.rto)}, longer than the service's ${hrs(s.rto)}.`);
      if (d.rpo > s.rpo) out.push(`${d.name} can lose ${mins(d.rpo)} of data, more than the service's ${mins(s.rpo)}.`);
      if (d.contract && /No restore|Best effort/.test(d.contract)) out.push(`${d.name}: ${d.contract.toLowerCase()}.`);
    });
    return out;
  }
  const rolesOf = (sysName) => SV.flatMap((s) => s.deps.filter((d) => d.k === 'System' && d.name === sysName).map((d) => ({ s, d })));

  // ---- renderers -------------------------------------------------------------------------------------------------
  const num = (v, unit) => `<span class="num">${v}${unit ? ' ' + unit : ''}</span>`;
  function targets(s) {
    return `<div class="tgt"><div><span class="muted-s">Recovery time (RTO)</span><b>${hrs(s.rto)}</b></div><div><span class="muted-s">Recovery point (RPO)</span><b>${mins(s.rpo)}</b></div><div><span class="muted-s">Longest tolerable outage</span><b>${hrs(s.impact.mtpd)}</b></div></div>`;
  }
  function impactBox(s) {
    const lv = { Critical: 'danger', High: 'warn', Medium: 'plain', Low: 'plain' };
    return `<div class="stack-s"><dl class="kv"><dt>Owner</dt><dd>${esc(s.owner)}${isOwner(s) ? ' <span class="muted-s">(you)</span>' : ''}</dd><dt>Assessed</dt><dd>${esc(fmt(s.impact.on))} by ${esc(s.impact.by)}</dd><dt>Tier</dt><dd>${tierChip(s)}</dd><dt>If it stops</dt><dd class="row" style="gap:6px">${Object.entries(s.impact.levels).map(([k, v]) => `<span class="chip ${lv[v]}">${k}: ${v}</span>`).join('')}</dd></dl>
      <p class="muted-s" style="margin:0">${esc(s.impact.note)}</p></div>`;
  }
  function depTable(s, edit) {
    const rows = s.deps.map((d, i) => {
      const bad = d.rto > s.rto || d.rpo > s.rpo;
      return `<tr><td><b>${esc(d.name)}</b>${d.k === 'System' && d.name === s.primary ? ' <span class="chip plain done">primary System</span>' : ''}<div class="muted-s">${d.k}${d.contract ? ' \u00b7 ' + esc(d.contract) : SYSTEMS[d.name] ? ' \u00b7 ' + esc(SYSTEMS[d.name].owner) : ''}</div></td>
        <td>${esc(d.role)}</td><td class="${d.rto > s.rto ? 'bad' : ''}">${hrs(d.rto)}</td><td class="${d.rpo > s.rpo ? 'bad' : ''}">${mins(d.rpo)}</td>${edit ? `<td><button class="btn ghost" type="button" data-act="depdel" data-sv="${s.id}" data-i="${i}" ${isOwner(s) && !(d.k === 'System' && d.name === s.primary) ? '' : 'disabled'} aria-label="Remove ${esc(d.name)}">Remove</button></td>` : ''}</tr>`;
    }).join('');
    return `<div class="tbw"><table class="tb"><thead><tr><th>Depends on</th><th>Recovery role</th><th>RTO</th><th>RPO</th>${edit ? '<th></th>' : ''}</tr></thead><tbody>${rows}</tbody></table></div>`;
  }
  function depNote(s) {
    const is = depIssues(s);
    return `${is.length ? `<div class="note warn"><b>${plural(is.length, 'gap')} against the service's targets.</b><ul>${is.map((x) => `<li>${esc(x)}</li>`).join('')}</ul></div>` : '<div class="note ok"><b>Every dependency fits the service targets.</b></div>'}
      <p class="muted-s" style="margin:8px 0 0">Recovery dependencies say what must come back, and how fast. They are separate from Control Inheritance (ADR 0008): nothing here passes a Control on to another System.</p>`;
  }
  function depForm(s) {
    if (!isOwner(s)) return `<p class="muted-s">Only the owner (${esc(s.owner)}) changes the dependencies.</p>`;
    return `<form class="fm" data-form="dep" data-sv="${s.id}"><fieldset><legend>Add a dependency</legend>
      <div class="two"><label class="f">Kind<select name="k"><option>System</option><option>Vendor</option></select></label>
      <label class="f">Name<input type="text" name="name" list="bc-deps" placeholder="System or Vendor"></label></div>
      <div class="two"><label class="f">Recovery role<select name="role">${ROLES.map((r) => `<option>${r}</option>`).join('')}</select></label>
      <label class="f">RTO (hours)<input type="number" name="rto" min="0" step="0.5" value="8"></label><label class="f">RPO (minutes)<input type="number" name="rpo" min="0" step="5" value="60"></label></div>
      <datalist id="bc-deps">${Object.keys(SYSTEMS).map((n) => `<option>${esc(n)}</option>`).join('')}</datalist>
      <div class="actions"><button class="btn primary" type="submit">Add dependency</button><span class="err" role="alert"></span></div></fieldset></form>`;
  }
  function planBox(s) {
    const cur = planNow(s);
    const list = s.plans.slice().reverse().map((p, i) => {
      const used = s.ex.filter((x) => x.plan === p.n);
      return `<li class="${i === 0 ? 't-wait' : ''}"><div class="h"><b>Version ${esc(p.n)}</b> ${i === 0 ? '<span class="chip plain done">current</span>' : ''} <a class="lk" href="${esc(p.link)}">Open the plan</a></div>
        <div class="when">${esc(fmt(p.on))} \u00b7 ${esc(p.by)} \u00b7 ${used.length ? 'exercised in ' + used.map((x) => esc(fmt(x.date))).join(', ') : 'not exercised'}</div><div class="muted-s">${esc(p.summary)}</div></li>`;
    }).join('');
    return `${planExercised(s) ? '' : `<div class="note warn"><b>Version ${esc(cur.n)} has not been exercised</b> beyond a walk-through. Record a failover or restore test against it.</div>`}<ol class="tl" style="margin-top:10px">${list}</ol>`;
  }
  function planForm(s) {
    if (!isOwner(s)) return `<p class="muted-s">Only the owner (${esc(s.owner)}) adds a plan version.</p>`;
    return `<form class="fm" data-form="plan" data-sv="${s.id}"><fieldset><legend>New plan version</legend>
      <label class="f">What changed<textarea name="summary" placeholder="One or two sentences"></textarea></label>
      <label class="f">Link to the plan<input type="url" name="link" value="https://docs.example.org/bcp/${s.id.toLowerCase()}/next"></label>
      <label class="chk"><input type="checkbox" name="major"> <span>Major change (the number goes to the next whole version)</span></label>
      <div class="actions"><button class="btn primary" type="submit">Save as the new version</button><span class="err" role="alert"></span></div></fieldset></form>`;
  }
  const resChip = (x) => x.result === 'pass' ? '<span class="chip success">Passed</span>' : '<span class="chip danger">Failed</span>';
  function exBox(s, x) {
    const so = x.signoff;
    const rk = RISKS.find((r) => r.id === x.risk);
    return `<div class="ex ${x.result}"><div class="row"><b>${esc(fmt(x.date))}</b> <span class="chip plain">${esc(x.kind)}</span> ${resChip(x)} <span class="muted-s">plan v${esc(x.plan)}</span></div>
      <p class="muted-s" style="margin:0">${esc(x.scenario)}</p>
      <dl class="kv"><dt>Recovery time</dt><dd class="${x.rto > s.rto ? 'bad' : 'good'}">${hrs(x.rto)} <span class="muted-s">against ${hrs(s.rto)}</span></dd><dt>Data lost</dt><dd class="${x.rpo > s.rpo ? 'bad' : 'good'}">${mins(x.rpo)} <span class="muted-s">against ${mins(s.rpo)}</span></dd><dt>Recorded by</dt><dd>${esc(x.by)} (owner)</dd>${x.miss ? `<dt>Missed on</dt><dd>${esc(x.miss)}</dd>` : ''}</dl>
      ${x.note ? `<div class="q">${esc(x.note)}</div>` : ''}
      ${so ? `<div class="dec ok"><b>Signed off</b> by ${esc(so.by)}, ${esc(fmt(so.on))}${so.note ? ': ' + esc(so.note) : ''}</div>` : signStep(s, x)}
      ${x.risk ? `<div class="fu"><span class="chip danger">Risk ${esc(x.risk)}</span> opened on the primary System <b>${esc(s.primary)}</b>${rk ? ', ' + esc(rk.status.toLowerCase()) + ', owned by ' + esc(rk.owner) : ''}</div>` : ''}</div>`;
  }
  function signStep(s, x) {
    if (canSign(s, x)) return `<form class="fm" data-form="sign" data-sv="${s.id}" data-ex="${x.id}"><div class="note"><b>Waiting for you.</b> You are a Risk Owner and did not run this exercise.</div>
      <label class="f">Note <span class="hint">(optional)</span><input type="text" name="note"></label><div class="actions"><button class="btn primary" type="submit">Sign off this result</button></div></form>`;
    let why;
    if (!isRiskOwner()) why = 'A Risk Owner who is not the owner signs it off. Switch to Risk Owner in the header to try it.';
    else if (s.owner === me()) why = `You own this service, so another Risk Owner signs it off (${RISK_OWNERS.filter((r) => r !== me()).join(', ')}).`;
    else why = 'You recorded it yourself, so another Risk Owner signs it off.';
    return `<div class="note pause"><b>Waiting for a Risk Owner's sign-off.</b> ${esc(why)}</div>`;
  }
  function recordForm(s, open) {
    if (!isOwner(s)) return `<div class="note">Only the owner (${esc(s.owner)}) records an exercise result.${key() === 'RISK_OWNER' ? '' : ' Act as ' + esc(s.owner) + ' to try it.'}</div>`;
    return `<form class="fm" data-form="record" data-sv="${s.id}"><fieldset><legend>Record an exercise</legend>
      <div class="two"><label class="f">Date<input type="date" name="date" value="${TODAY}"></label><label class="f">Kind<select name="kind"><option>Tabletop</option><option selected>Failover</option><option>Restore</option></select></label>
      <label class="f">Plan version<select name="plan">${s.plans.slice().reverse().map((p) => `<option>${esc(p.n)}</option>`).join('')}</select></label></div>
      <label class="f">Scenario<input type="text" name="scenario" placeholder="What was tested"></label>
      <div class="two"><label class="f">Recovery time reached (hours)<input type="number" name="rto" min="0" step="0.5" value="${s.rto}"></label><label class="f">Data lost (minutes)<input type="number" name="rpo" min="0" step="5" value="${s.rpo}"></label>
      <label class="f">Result<select name="result"><option value="pass">Passed</option><option value="fail">Failed</option></select></label></div>
      <label class="f">Where it fell short <span class="hint">(if it failed)</span><select name="miss"><option value="">Not applicable</option>${s.deps.map((d) => `<option>${esc(d.name)}</option>`).join('')}</select></label>
      <label class="f">Notes<textarea name="note"></textarea></label>
      <p class="muted-s" style="margin:0">A failed result opens a Risk on <b>${esc(s.primary)}</b>, the primary System, as soon as you save it. A Risk Owner who is not you then signs the result off.</p>
      <div class="actions"><button class="btn primary" type="submit">Save the result</button><span class="err" role="alert"></span></div></fieldset></form>`;
  }
  function exList(s) {
    const xs = exSorted(s);
    return xs.length ? `<div class="stack-s">${xs.map((x) => exBox(s, x)).join('')}</div>` : '<div class="note bad"><b>Never exercised.</b> No result has been recorded for this service.</div>';
  }
  function followUp(s) {
    const rs = RISKS.filter((r) => r.system === s.primary && s.ex.some((x) => x.risk === r.id));
    return rs.length ? `<ul class="refs">${rs.map((r) => `<li><span><span class="chip danger">${esc(r.id)}</span> <b>${esc(r.title)}</b></span><small>On ${esc(r.system)} \u00b7 ${esc(r.status)} \u00b7 owner ${esc(r.owner)} \u00b7 opened ${esc(fmt(r.opened))} from exercise ${esc(r.from)}</small></li>`).join('')}</ul>` : '<p class="muted-s" style="margin:0">No exercise has failed, so there is no follow-up Risk.</p>';
  }
  // The recovery role as the System's Profile shows it.
  function sysProfile(name) {
    const sys = SYSTEMS[name];
    const rs = rolesOf(name);
    const risks = RISKS.filter((r) => r.system === name && r.status === 'Open');
    const body = rs.length ? `<div class="tbw"><table class="tb"><thead><tr><th>Business Service</th><th>Recovery role</th><th>RTO</th><th>RPO</th><th>Last exercise</th></tr></thead><tbody>${rs.map(({ s, d }) => {
      const l = lastEx(s);
      return `<tr><td><b>${esc(s.name)}</b><div class="muted-s">${esc(s.id)} \u00b7 owner ${esc(s.owner)}${s.primary === name ? ' \u00b7 primary System' : ''}</div></td><td>${esc(d.role)}</td><td>${hrs(d.rto)}</td><td>${mins(d.rpo)}</td><td>${l ? esc(fmt(l.date)) + ' ' + resChip(l) : '<span class="chip danger">Never</span>'}</td></tr>`;
    }).join('')}</tbody></table></div>` : '<p class="muted-s" style="margin:0">No Business Service depends on this System.</p>';
    return `<div class="stack-s"><div class="row"><b style="font-size:1.02rem">${esc(name)}</b><span class="muted-s">${esc(sys.note)} \u00b7 System Owner ${esc(sys.owner)}</span></div>
      <h3 class="h3">Recovery role</h3>${body}
      ${risks.length ? `<div class="note bad"><b>${plural(risks.length, 'open Risk')} from failed exercises:</b> ${risks.map((r) => esc(r.id + ' ' + r.title)).join('; ')}.</div>` : ''}
      <p class="muted-s" style="margin:0">Shown on the System's Profile. A recovery role says what the System is to the service when things fail; it is not Control Inheritance.</p></div>`;
  }
  // My tasks for the acting user.
  function tasks() {
    const out = [];
    SV.forEach((s) => {
      s.ex.filter((x) => canSign(s, x)).forEach((x) => out.push({ t: `Sign off the ${x.kind.toLowerCase()} of ${s.name}`, s: `${resChip(x).replace(/<[^>]+>/g, '')} on ${fmt(x.date)}, recorded by ${x.by}`, go: 'Open', sv: s.id, tone: x.result === 'fail' ? 'bad' : '' }));
      if (isOwner(s)) {
        const st = testState(s);
        if (st === 'never') out.push({ t: `Exercise ${s.name}`, s: 'The recovery plan has never been tested.', go: 'Record', sv: s.id, tone: 'bad' });
        else if (st === 'overdue') out.push({ t: `Exercise ${s.name} again`, s: `Due ${fmt(nextDue(s))}, ${plural(-days(nextDue(s)), 'day')} ago.`, go: 'Record', sv: s.id, tone: 'bad' });
        else if (st === 'failed') out.push({ t: `Re-test ${s.name}`, s: 'The last exercise failed. The follow-up Risk stays open until a passing result.', go: 'Record', sv: s.id, tone: 'bad' });
      }
    });
    return out;
  }
  function tasksHtml() {
    const ts = tasks();
    if (!ts.length) return `<div class="done-state">${Kit.CHECK}<h3>Nothing waiting</h3><p>No exercise to record or sign off for ${esc(me())}.</p></div>`;
    return '<div class="tasks">' + ts.map((t) => `<div class="task"><div><div class="t">${esc(t.t)}</div><div class="s">${esc(t.s)}</div></div><button class="btn ${t.tone === 'bad' ? 'bad' : ''}" type="button" data-open-sv="${t.sv}">${esc(t.go)}</button></div>`).join('') + '</div>';
  }

  // ---- actions (delegated forms) ---------------------------------------------------------------------------------
  function bind(root, onChange, onOpen) {
    const fail = (f, m) => { const e = f.querySelector('.err'); if (e) e.textContent = m; return false; };
    root.addEventListener('submit', (e) => {
      const f = e.target.closest('form[data-form]'); if (!f) return;
      e.preventDefault();
      const s = byId(f.dataset.sv), v = Object.fromEntries(new FormData(f).entries());
      const kind = f.dataset.form;
      if (kind === 'sign') {
        const x = s.ex.find((q) => q.id === f.dataset.ex);
        if (!canSign(s, x)) return fail(f, 'Only a Risk Owner who is not the owner signs this off.');
        x.signoff = { by: me(), on: TODAY, note: (v.note || '').trim() };
        Kit.toast('Signed off by ' + me());
      } else {
        if (!isOwner(s)) return fail(f, 'Only the owner can do this.');
        if (kind === 'record') {
          if (!(v.scenario || '').trim()) return fail(f, 'Say what was tested.');
          if (!v.date || v.date > TODAY) return fail(f, 'The date can not be in the future.');
          const x = { id: 'EX-' + (100 + s.ex.length + SV.reduce((n, q) => n + q.ex.length, 0)), date: v.date, kind: v.kind, plan: v.plan, scenario: v.scenario.trim(), result: v.result, rto: +v.rto, rpo: +v.rpo, by: me(), miss: v.miss || '', note: (v.note || '').trim(), signoff: null, risk: null };
          if (x.result === 'fail') {
            const r = { id: 'RSK-' + riskSeq++, title: s.name + ' did not recover inside its targets', system: s.primary, from: x.id, status: 'Open', owner: RISK_OWNERS[0], opened: v.date };
            RISKS.push(r); x.risk = r.id;
          }
          s.ex.push(x);
          Kit.toast(x.risk ? 'Saved. Risk ' + x.risk + ' opened on ' + s.primary : 'Saved. Waiting for a Risk Owner\u2019s sign-off');
        } else if (kind === 'plan') {
          if (!(v.summary || '').trim()) return fail(f, 'Say what changed.');
          const [ma, mi] = planNow(s).n.split('.').map(Number);
          s.plans.push({ n: v.major ? (ma + 1) + '.0' : ma + '.' + (mi + 1), on: TODAY, by: me(), summary: v.summary.trim(), link: v.link || 'https://docs.example.org/bcp' });
          Kit.toast('Plan version ' + planNow(s).n + ' saved');
        } else if (kind === 'dep') {
          const name = (v.name || '').trim();
          if (!name) return fail(f, 'Name the System or Vendor.');
          if (s.deps.some((d) => d.name.toLowerCase() === name.toLowerCase())) return fail(f, name + ' is already a dependency.');
          if (v.k === 'System' && !SYSTEMS[name]) return fail(f, 'Pick an existing System from the list. A Vendor can have any name.');
          s.deps.push(D(v.k, name, v.role, +v.rto, +v.rpo));
          Kit.toast(name + ' added');
        }
      }
      onChange();
    });
    root.addEventListener('click', (e) => {
      const d = e.target.closest('[data-act="depdel"]');
      if (d && !d.disabled) { const s = byId(d.dataset.sv); if (isOwner(s)) { s.deps.splice(+d.dataset.i, 1); onChange(); } return; }
      const o = e.target.closest('[data-open-sv]');
      if (o && onOpen) onOpen(o.dataset.openSv);
    });
  }

  window.BC = { esc, fmt, hrs, mins, plural, days, TODAY, SV, SYSTEMS, RISKS, byId, me, key, isOwner, isRiskOwner, canSign, planNow, planExercised, lastEx, lastSigned, nextDue, pendingSign, testState, TS, tChip, tierChip, openRisk, depIssues, rolesOf, targets, impactBox, depTable, depNote, depForm, planBox, planForm, exBox, exList, recordForm, followUp, sysProfile, tasks, tasksHtml, resChip, exSorted, bind, num, CADENCE };
})();
