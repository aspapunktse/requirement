// Example Organization Risks (Risks that belong to no System) and what the three proposals share: who may read or manage them, the
// chips, and the management panel (owner, status, Mitigation Plan, deadline, remediation milestones). Nothing leaves the page.
// Every one was opened by an Internal Auditor's Nonconformity, so the Risk Source is always "Audit finding" and each links to its Check-up.
window.ORG = (function () {
  const esc = Kit.esc, TODAY = '2026-11-29', STATUSES = ['OPEN', 'MITIGATED', 'ACCEPTED', 'TRANSFERRED', 'CLOSED'];
  const owners = ['Johan Berg', 'Anna Sjöberg', 'Marcus Lindqvist', 'Sara Ek', 'Default Admin'];
  const risks = [
    { id: 'o1', title: 'Information security policy not approved for 2026', desc: 'The 2026 revision is still a draft, so no approved policy is in force.', sev: 'HIGH', lik: 'MEDIUM', status: 'OPEN', owner: 'Johan Berg', plan: 'Approve the revised policy at the December board meeting.', deadline: '2026-12-18', control: 'A.5.1 Policies for information security', checkUp: 'c6', opened: '2026-11-14',
      milestones: [{ t: 'Send the draft to management', planned: '2026-12-01', done: '2026-11-24' }, { t: 'Board approval', planned: '2026-12-18', done: null }] },
    { id: 'o2', title: 'No documented screening for contractors', desc: 'Employees are screened; contractors with system access are not.', sev: 'MEDIUM', lik: 'MEDIUM', status: 'OPEN', owner: null, plan: '', deadline: '', control: 'A.6.1 Screening', checkUp: 'c8', opened: '2026-11-02', milestones: [] },
    { id: 'o3', title: 'Business continuity plan not tested this year', desc: 'The plan exists but has not been exercised since 2025.', sev: 'HIGH', lik: 'LOW', status: 'OPEN', owner: 'Anna Sjöberg', plan: '', deadline: '2026-11-20', control: 'A.5.30 ICT readiness for business continuity', checkUp: 'c9', opened: '2026-10-08',
      milestones: [{ t: 'Book a tabletop exercise', planned: '2026-11-10', done: null }] },
    { id: 'o4', title: 'Supplier register incomplete', desc: 'Eleven suppliers with access to personal data are missing from the register.', sev: 'MEDIUM', lik: 'HIGH', status: 'MITIGATED', owner: 'Johan Berg', plan: 'Register completed on 2026-10-30 from the accounts payable list; reviewed quarterly.', deadline: '', control: 'A.5.19 Information security in supplier relationships', checkUp: 'c10', opened: '2026-09-15',
      milestones: [{ t: 'Collect the supplier list from Finance', planned: '2026-10-15', done: '2026-10-12' }, { t: 'Complete the register', planned: '2026-10-31', done: '2026-10-30' }] },
    { id: 'o5', title: 'Clock synchronisation not documented', desc: 'Time sources are configured but no standard describes them.', sev: 'LOW', lik: 'LOW', status: 'ACCEPTED', owner: 'Default Admin', plan: 'Accepted: low impact, documented in the next policy revision.', deadline: '', control: 'A.8.17 Clock synchronization', checkUp: 'c11', opened: '2026-08-21', milestones: [] },
  ];
  const canRead = (k) => k === 'ADMIN' || k === 'RISK_OWNER' || k === 'INTERNAL_AUDITOR';
  const canManage = (k) => k === 'ADMIN' || k === 'RISK_OWNER';
  const word = (v) => v.charAt(0) + v.slice(1).toLowerCase();
  const sevTone = (s) => s === 'CRITICAL' || s === 'HIGH' ? 'danger' : s === 'MEDIUM' ? 'warn' : '';
  const stTone = (s) => s === 'OPEN' ? 'warn' : s === 'MITIGATED' ? 'success' : s === 'CLOSED' ? 'done' : '';
  const late = (d) => d && d < TODAY;
  const sevOrder = { CRITICAL: 0, HIGH: 1, MEDIUM: 2, LOW: 3 };
  // The next thing someone has to do about an open Risk (new: the page does not compute this today)
  function next(r) {
    if (r.status !== 'OPEN') return null;
    if (!r.owner) return { t: 'Assign an owner', tone: 'danger' };
    if (late(r.deadline)) return { t: `Deadline passed (${r.deadline})`, tone: 'danger' };
    if (r.milestones.some((m) => !m.done && late(m.planned))) return { t: 'A milestone is late', tone: 'danger' };
    if (!r.plan) return { t: 'Write a Mitigation Plan', tone: 'warn' };
    return { t: 'Follow the plan' + (r.deadline ? ` to ${r.deadline}` : ''), tone: '' };
  }
  const chip = (r) => `<span class="chip ${stTone(r.status)}">${word(r.status)}</span>`;
  const sev = (r) => `<span class="chip ${sevTone(r.sev)}">${word(r.sev)}</span>`;
  const checkUpLink = (r) => `<a href="${Appbar.withRole('../check-ups/proposal-a.html')}">see the finding</a>`;

  const msList = (r, can) => `<div role="group" aria-label="Remediation milestones of ${esc(r.title)}" class="or-ms"><p class="or-k">Remediation milestones</p>
    ${r.milestones.length ? `<ul>${r.milestones.map((m, i) => `<li><span>${esc(m.t)}</span><span class="ro">planned ${m.planned}</span>${m.done ? `<span class="chip success">Done ${m.done}</span>` : `${late(m.planned) ? '<span class="chip danger">Late</span>' : ''}${can ? `<button class="btn" type="button" data-done="${i}">Mark done today</button><button class="btn ghost" type="button" data-del="${i}" aria-label="Delete milestone ${esc(m.t)}">Delete</button>` : ''}`}</li>`).join('')}</ul>` : '<p class="ro">None planned.</p>'}
    ${can ? `<div class="or-add"><label>New milestone<input data-mt aria-label="New milestone for ${esc(r.title)}"></label><label>Planned date<input type="date" data-md aria-label="Planned date of the new milestone"></label><button class="btn" type="button" data-add>Add milestone</button></div>` : ''}</div>`;

  // The panel for one Risk. A manager gets the owner control, the status form and the milestones; everyone else reads them.
  function panel(r, k) {
    const can = canManage(k);
    return `<div class="or-panel" data-risk="${r.id}"><p>${esc(r.desc)}</p>
      <p class="ro">Opened by an Internal Audit Nonconformity on ${esc(r.control)}: ${checkUpLink(r)}. Opened ${r.opened}.</p>
      ${can ? `<div class="or-grid"><label>Owner<select data-owner aria-label="Owner for ${esc(r.title)}"><option value="">Unassigned</option>${owners.map((o) => `<option ${o === r.owner ? 'selected' : ''}>${o}</option>`).join('')}</select></label><button class="btn" type="button" data-saveowner>Save owner</button></div>
        <div class="or-grid"><label>Status<select data-status aria-label="Status for ${esc(r.title)}">${STATUSES.map((s) => `<option value="${s}" ${s === r.status ? 'selected' : ''}>${word(s)}</option>`).join('')}</select></label>
        <label>Deadline (optional)<input type="date" data-deadline value="${r.deadline}" aria-label="Deadline for ${esc(r.title)}"></label></div>
        <label class="or-wide"><span data-planl>${r.status === 'MITIGATED' ? 'Mitigation Plan (required)' : 'Mitigation Plan (optional)'}</span><textarea rows="3" data-plan aria-label="Mitigation plan for ${esc(r.title)}">${esc(r.plan)}</textarea></label>
        <p class="or-err" role="alert" hidden></p><div><button class="btn primary" type="button" data-save>Save</button></div>`
      : `<p class="ro">Owner: ${r.owner ? esc(r.owner) : 'Unassigned'}${r.deadline ? ' &middot; Deadline ' + r.deadline : ''}</p>${r.plan ? `<p><span class="or-k">Mitigation Plan</span><br>${esc(r.plan)}</p>` : ''}`}
      ${msList(r, can)}${can ? '' : '<p class="ro">You can read Organization Risks; a Risk Owner or an Admin manages them.</p>'}</div>`;
  }
  function bind(root, r, done) {
    const q = (s) => root.querySelector(`[data-risk="${r.id}"] ${s}`), err = (m) => { const e = q('.or-err'); if (e) { e.textContent = m || ''; e.hidden = !m; } return !!m; };
    q('[data-status]')?.addEventListener('change', (e) => { q('[data-planl]').textContent = e.target.value === 'MITIGATED' ? 'Mitigation Plan (required)' : 'Mitigation Plan (optional)'; });
    q('[data-saveowner]')?.addEventListener('click', () => { r.owner = q('[data-owner]').value || null; Kit.toast(r.owner ? `Owner set to ${r.owner}` : 'Owner cleared'); done(); });
    q('[data-save]')?.addEventListener('click', () => {
      const s = q('[data-status]').value, plan = q('[data-plan]').value.trim();
      if (err(s === 'MITIGATED' && !plan ? 'A Mitigation Plan is required to mark a Risk Mitigated' : '')) return;
      r.status = s; r.plan = plan; r.deadline = q('[data-deadline]').value; Kit.toast('Risk saved'); done();
    });
    q('[data-add]')?.addEventListener('click', () => {
      const t = q('[data-mt]').value.trim(), d = q('[data-md]').value;
      if (!t || !d) { Kit.toast('A milestone needs a title and a planned date'); return; }
      r.milestones.push({ t, planned: d, done: null }); done();
    });
    root.querySelectorAll(`[data-risk="${r.id}"] [data-done]`).forEach((b) => b.addEventListener('click', () => { r.milestones[+b.dataset.done].done = TODAY; Kit.toast('Milestone completed'); done(); }));
    root.querySelectorAll(`[data-risk="${r.id}"] [data-del]`).forEach((b) => b.addEventListener('click', () => { r.milestones.splice(+b.dataset.del, 1); done(); }));
  }
  const gate = (el) => { el.innerHTML = `<section class="card"><div class="done-state"><h3>Organization Risks are not available to your role</h3><p>Switch the acting user in the header to Johan Berg (Risk Owner), Eva Nyström (Internal Auditor) or Default Admin.</p></div></section>`; };
  const roleDefault = () => { if (!/role=/.test(location.hash)) history.replaceState(null, '', '#role=RISK_OWNER'); };
  return { risks, owners, STATUSES, TODAY, canRead, canManage, word, sevTone, stTone, late, sevOrder, next, chip, sev, panel, bind, gate, roleDefault, esc };
})();
