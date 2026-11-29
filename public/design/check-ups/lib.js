// Behaviour shared by the three Check-ups proposals: the status of a Check-up, the answer form (Yes / No / N/A, a description required for No and N/A,
// evidence links, at most 10), the Internal Auditor's evaluation (final, with a confirmation) and the withdrawal (a reason, final). Nothing leaves the page.
(function () {
  const esc = Kit.esc, D = CU_DATA, LABEL = { YES: 'Yes', NO: 'No', NA: 'N/A' }, OUT = { CONFORMING: 'Conforming', OBSERVATION: 'Observation', NONCONFORMITY: 'Nonconformity' };
  const OUT_TONE = { CONFORMING: 'success', OBSERVATION: 'warn', NONCONFORMITY: 'danger' };
  const answered = (c) => !!c.response;
  function state(c) {
    if (c.withdrawal) return { key: 'withdrawn', label: 'Withdrawn', tone: '' };
    if (c.evaluation) return { key: 'evaluated', label: OUT[c.evaluation.outcome], tone: OUT_TONE[c.evaluation.outcome] };
    if (answered(c)) return { key: 'answered', label: 'Answered', tone: 'success' };
    if (c.auditStatus === 'LAUNCHED' && c.due < D.today) return { key: 'overdue', label: 'Overdue', tone: 'danger' };
    return { key: c.auditStatus === 'LAUNCHED' ? 'open' : 'notanswered', label: c.auditStatus === 'LAUNCHED' ? 'Open' : 'Not answered', tone: 'warn' };
  }
  const chip = (c) => { const s = state(c); return `<span class="chip ${s.tone}">${s.label}</span>`; };
  const locked = (c) => c.evaluation ? 'This Check-up has been evaluated, so its response can no longer be changed'
    : c.withdrawal ? "This Check-up has been withdrawn, so it can't be answered or its response changed"
    : c.auditStatus !== 'LAUNCHED' ? "This Check-up can't be answered: its Internal Audit is closed" : null;
  const isAuditor = (r) => r.key === 'INTERNAL_AUDITOR';
  const visible = (r) => isAuditor(r) ? D.checkUps : D.checkUps.filter((c) => c.recipient === r.person);
  const canAnswer = (c, r) => !isAuditor(r) && c.recipient === r.person && !locked(c);
  const canEvaluate = (c, r) => isAuditor(r) && answered(c) && !c.evaluation && !c.withdrawal && c.auditStatus === 'LAUNCHED';
  const canWithdraw = (c, r) => isAuditor(r) && !c.evaluation && !c.withdrawal && c.auditStatus === 'LAUNCHED';
  const dueText = (c) => { const d = Math.round((new Date(c.due) - new Date(D.today)) / 864e5); return d < 0 ? `${-d} day${d === -1 ? '' : 's'} late` : d === 0 ? 'due today' : `due in ${d} day${d === 1 ? '' : 's'}`; };

  // One question, as the recipient answers it (idx is 0-based)
  function qField(c, q, i) {
    const need = q.answer === 'NO' || q.answer === 'NA';
    return `<fieldset class="cu-q" data-q="${q.id}"><legend>${i + 1}. ${esc(q.text)}</legend>
      ${q.guidance ? `<p class="cu-guide">Guidance: ${esc(q.guidance)}</p>` : ''}
      <div class="cu-radios">${['YES', 'NO', 'NA'].map((a) => `<label><input type="radio" name="a-${c.id}-${q.id}" value="${a}" ${q.answer === a ? 'checked' : ''} aria-label="${LABEL[a]} for question ${i + 1}"> ${LABEL[a]}</label>`).join('')}</div>
      <textarea rows="2" aria-label="Description for question ${i + 1}${need ? ' (required)' : ''}" placeholder="${need ? 'Required: explain the answer' : 'Optional'}">${esc(q.description)}</textarea></fieldset>`;
  }
  const evidenceField = (c) => `<label class="cu-ev"><b>Evidence links</b><span class="cu-guide">One http(s) URL per line, at most 10. Links only: nothing is uploaded.</span>
    <textarea rows="3" aria-label="Evidence links">${esc(c.evidence.join('\n'))}</textarea></label>`;
  const problemsBox = () => '<ul class="cu-problems" role="alert" hidden></ul>';
  const answerForm = (c) => `<form class="cu-form" data-cu="${c.id}" novalidate>${c.questions.map((q, i) => qField(c, q, i)).join('')}${evidenceField(c)}${problemsBox()}
    <div class="cu-row"><button class="btn primary" type="submit">${answered(c) ? 'Save changes' : 'Submit response'}</button><span class="cu-guide">${answered(c) ? 'You can change it until the Internal Auditor evaluates it. ' : ''}Submitting changes no status anywhere.</span></div></form>`;

  const link = (u) => /^https?:\/\//.test(u) ? `<li><a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(u)}</a></li>` : '';
  function readQuestions(c) {
    return `<ol class="cu-read">${c.questions.map((q) => `<li><b>${esc(q.text)}</b>${q.guidance ? `<span class="cu-guide">Guidance: ${esc(q.guidance)}</span>` : ''}
      ${q.answer ? `<span><span class="cu-guide">Answer: </span><span class="chip plain ${q.answer === 'YES' ? 'success' : 'warn'}">${LABEL[q.answer]}</span></span>${q.description ? `<span>${esc(q.description)}</span>` : ''}` : '<span class="cu-guide">Not answered yet.</span>'}</li>`).join('')}</ol>
      ${c.response ? `<h4 class="cu-h">Evidence links</h4>${c.evidence.length ? `<ul class="cu-links">${c.evidence.map(link).join('')}</ul>` : '<p class="cu-guide">No evidence links.</p>'}` : ''}`;
  }
  const responseLine = (c) => c.response ? `<p class="cu-guide">Submitted by ${esc(c.response.by)} on ${c.response.at}.</p>` : '';

  // Evaluation (Internal Auditor), the recorded outcome, the withdrawal and the Risk a Nonconformity opened
  function outcomeBlock(c, r) {
    let h = '';
    if (c.withdrawal) h += `<section class="cu-box"><h4 class="cu-h">Withdrawn</h4><p class="cu-guide">Withdrawn by ${esc(c.withdrawal.by)} on ${c.withdrawal.at}. A withdrawal is final.</p><p>${esc(c.withdrawal.reason)}</p></section>`;
    if (c.evaluation) h += `<section class="cu-box"><h4 class="cu-h">Evaluation</h4><p>${chip(c)} <span class="cu-guide">Evaluated by ${esc(c.evaluation.by)} on ${c.evaluation.at}. An evaluation is final.</span></p><p>${esc(c.evaluation.comment) || '<span class="cu-guide">No comment.</span>'}</p></section>`;
    else if (canEvaluate(c, r)) h += `<form class="cu-box cu-eval" data-cu="${c.id}" novalidate><h4 class="cu-h">Evaluate this Check-up</h4>
      <p class="cu-guide">An evaluation is final: once recorded it can't be changed, and the recipient can no longer change the response.</p>
      <fieldset class="cu-radios cu-out"><legend>Outcome</legend>${Object.keys(OUT).map((o) => `<label class="o-${o}"><input type="radio" name="o-${c.id}" value="${o}"> ${OUT[o]}</label>`).join('')}</fieldset>
      <label class="cu-ev"><b>Comment <span data-cm>(optional for Conforming)</span></b><textarea rows="3" aria-label="Comment"></textarea></label>${problemsBox()}
      <div class="cu-row"><button class="btn primary" type="submit">Record evaluation</button></div></form>`;
    else if (answered(c) && !c.withdrawal) h += '<p class="cu-guide">Not evaluated yet.</p>';
    if (c.risk) h += `<section class="cu-box"><h4 class="cu-h">Risk opened</h4><p><b>${esc(c.risk.title)}</b> <span class="chip warn">${c.risk.status === 'OPEN' ? 'Open' : c.risk.status}</span> ${c.risk.systemName ? `<a href="#">On ${esc(c.risk.systemName)}</a>` : (r.key === 'RISK_OWNER' || r.key === 'ADMIN' || isAuditor(r) ? `<a href="${Appbar.withRole('../org-risks/proposal-a.html')}">Organization Risks</a>` : '<span class="cu-guide">Organization Risk (belongs to no System)</span>')}</p><p class="cu-guide">${esc(c.risk.description)}</p></section>`;
    if (canWithdraw(c, r)) h += `<details class="cu-box cu-wd" data-cu="${c.id}"><summary>Withdraw this Check-up</summary><p class="cu-guide">For a Check-up that should not be answered or evaluated after all. It leaves the recipient's tasks; any response stays on record. A withdrawal is final.</p>
      <label class="cu-ev"><b>Reason (required)</b><textarea rows="2" aria-label="Reason"></textarea></label>${problemsBox()}<div class="cu-row"><button class="btn" type="button" data-act="withdraw">Withdraw Check-up</button></div></details>`;
    return h;
  }
  const lockLine = (c, r) => { const l = locked(c); return l ? `<p class="cu-lock" role="note">${l}.</p>` : (!c.recipient ? '' : (isAuditor(r) && !answered(c) ? '<p class="cu-lock" role="note">An Internal Auditor can’t answer a Check-up: the role is read-only.</p>' : '')); };

  const fail = (root, list) => { const ul = root.querySelector('.cu-problems'); ul.innerHTML = list.map((p) => `<li>${esc(p)}</li>`).join(''); ul.hidden = !list.length; return list.length > 0; };
  // Wire the forms inside root; done() is called after a change so the page can redraw
  function bind(root, c, done) {
    root.querySelectorAll('.cu-q').forEach((fs) => fs.addEventListener('change', () => {
      const v = fs.querySelector('input:checked')?.value, ta = fs.querySelector('textarea');
      ta.placeholder = v === 'NO' || v === 'NA' ? 'Required: explain the answer' : 'Optional';
    }));
    root.querySelectorAll('form.cu-form').forEach((f) => f.addEventListener('submit', (e) => {
      e.preventDefault();
      const probs = [], answers = c.questions.map((q, i) => { const fs = f.querySelector(`[data-q="${q.id}"]`), a = fs.querySelector('input:checked')?.value || null, d = fs.querySelector('textarea').value.trim();
        if (!a) probs.push(`Question ${i + 1} needs an answer: Yes, No or N/A`); else if (a !== 'YES' && !d) probs.push(`Question ${i + 1}: a description is required for ${LABEL[a]}`); return { a, d }; });
      const links = f.querySelector('.cu-ev textarea').value.split('\n').map((s) => s.trim()).filter(Boolean);
      links.forEach((l) => { if (!/^https?:\/\/\S+$/.test(l)) probs.push(`"${l.length > 60 ? l.slice(0, 60) + '...' : l}" is not an http(s) URL`); });
      if (links.length > 10) probs.push('At most 10 evidence links');
      if (fail(f, probs)) return;
      const who = Appbar.role().person, now = D.today;
      c.questions.forEach((q, i) => { q.answer = answers[i].a; q.description = answers[i].d; }); c.evidence = links;
      c.response = c.response ? { ...c.response, changed: who, changedAt: now } : { by: who, at: now };
      Kit.toast('Response saved'); done('saved');
    }));
    root.querySelectorAll('form.cu-eval').forEach((f) => {
      const upd = () => { const v = f.querySelector('input:checked')?.value; f.querySelector('[data-cm]').textContent = v && v !== 'CONFORMING' ? '(required)' : '(optional for Conforming)'; };
      f.addEventListener('change', upd);
      f.addEventListener('submit', (e) => {
        e.preventDefault();
        const v = f.querySelector('input:checked')?.value, cm = f.querySelector('textarea').value.trim(), probs = [];
        if (!v) probs.push('Pick an outcome: Conforming, Observation or Nonconformity'); else if (v !== 'CONFORMING' && !cm) probs.push(`A comment is required for ${OUT[v]}`);
        if (fail(f, probs)) return;
        if (!f.querySelector('.cu-confirm')) { const p = document.createElement('div'); p.className = 'cu-confirm'; p.setAttribute('role', 'alertdialog'); p.setAttribute('aria-label', 'Confirm the evaluation');
          p.innerHTML = `<p>Record this Check-up as <b>${OUT[v]}</b>? An evaluation is final: it can't be changed, and the recipient can no longer change the response.</p><div class="cu-row"><button class="btn primary" type="button" data-ok>Record ${OUT[v]}</button><button class="btn ghost" type="button" data-no>Cancel</button></div>`;
          f.appendChild(p); p.querySelector('[data-ok]').focus();
          p.querySelector('[data-no]').onclick = () => p.remove();
          p.querySelector('[data-ok]').onclick = () => { c.evaluation = { outcome: v, comment: cm, by: Appbar.role().person, at: D.today };
            if (v === 'NONCONFORMITY') c.risk = { title: `Nonconformity on ${c.code} ${c.title}`, status: 'OPEN', systemName: c.target === 'Organization' ? null : c.target, description: 'Opened by this evaluation, linked to this Check-up.' };
            Kit.toast('Evaluation recorded' + (v === 'NONCONFORMITY' ? ' and a Risk opened' : '')); done('evaluated'); };
        }
      });
    });
    root.querySelectorAll('[data-act=withdraw]').forEach((b) => b.addEventListener('click', () => {
      const box = b.closest('.cu-wd'), reason = box.querySelector('textarea').value.trim();
      if (fail(box, reason ? [] : ['A reason is required to withdraw a Check-up'])) return;
      if (!b.dataset.sure) { b.dataset.sure = '1'; b.textContent = 'Confirm: a withdrawal is final'; b.classList.add('primary'); return; }
      c.withdrawal = { reason, by: Appbar.role().person, at: D.today }; Kit.toast('Check-up withdrawn'); done('withdrawn');
    }));
  }
  window.CU = { D, state, chip, locked, visible, canAnswer, canEvaluate, isAuditor, dueText, answerForm, readQuestions, responseLine, outcomeBlock, lockLine, bind, answered, OUT };
})();
