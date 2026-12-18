// Fixtures and shared rendering for the Organization Policy proposals (#609, part of #552). Static: nothing is saved, state
// lives in this page's memory so the buttons work in the prototype. Acting user = Appbar.role(); people match appbar.js ROLES.
// "Organization Policy" is the working name of the record (the term is settled on #552's slice 1). It is distinct from a Control:
// it implements one or more Organizational Controls, has an owner, readers, a review cadence in months, and versions.
// Rules shown here (product owner, #552): a version-specific link plus a retained copy; an Admin who is not the author approves
// and marks the version major or minor (the number follows from that); only a major version asks readers again; acknowledgements
// record the User and the exact version; the owner reviews on the cadence (My tasks item 30 days ahead).
(function () {
  const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
  const TODAY = '2026-12-18';
  const addDays = (iso, n) => new Date(Date.parse(iso) + n * 864e5).toISOString().slice(0, 10);
  const addMonths = (iso, m) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCMonth(d.getUTCMonth() + m); return d.toISOString().slice(0, 10); };
  const days = (iso) => Math.round((Date.parse(iso) - Date.parse(TODAY)) / 864e5);
  const fmt = (iso) => iso ? new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' }) : '';
  const plural = (n, w, many) => n + ' ' + (n === 1 ? w : many || w + 's');
  const rel = (n) => n === 0 ? 'today' : n > 0 ? 'in ' + plural(n, 'day') : plural(-n, 'day') + ' ago';
  const REVIEW_LEAD = 30;

  // Active Users. Viewers have no acting-user entry in the header, but they are readers and must acknowledge.
  const USERS = {
    'Marcus Lindqvist': 'System Owner', 'Sara Ek': 'Reviewer', 'Johan Berg': 'Risk Owner', 'Lena Holm': 'Business Risk Owner',
    'Anna Sjöberg': 'Compliance Manager', 'Eva Nyström': 'Internal Auditor', 'Default Admin': 'Admin', 'Karin Dahl': 'Viewer', 'Oskar Lund': 'Viewer',
  };
  const WHO = { SYSTEM_OWNER: 'Marcus Lindqvist', REVIEWER: 'Sara Ek', RISK_OWNER: 'Johan Berg', BUSINESS_RISK_OWNER: 'Lena Holm', COMPLIANCE_MANAGER: 'Anna Sjöberg', INTERNAL_AUDITOR: 'Eva Nyström', ADMIN: 'Default Admin' };
  const ROLE_NAMES = ['Admin', 'Compliance Manager', 'Risk Owner', 'System Owner', 'Reviewer', 'Viewer', 'Business Risk Owner', 'Internal Auditor'];
  const ORG_CONTROLS = [
    ['A.5.10', 'Acceptable use of information and other associated assets'], ['A.5.12', 'Classification of information'], ['A.5.13', 'Labelling of information'],
    ['A.5.15', 'Access control'], ['A.5.18', 'Access rights'], ['A.5.19', 'Information security in supplier relationships'], ['A.6.7', 'Remote working'],
  ];
  const ctlName = (code) => (ORG_CONTROLS.find((c) => c[0] === code) || [0, ''])[1];

  const v = (o) => ({ returns: [], link: '', summary: '', copy: null, ...o });
  const P = [
    {
      id: 'POL-1', title: 'Acceptable use policy', controls: ['A.5.10'], owner: 'Anna Sjöberg', readers: { all: true }, months: 12, created: '2025-11-20', createdBy: 'Anna Sjöberg', reviewedOn: '2026-10-02', reviews: [],
      versions: [
        v({ n: '1.0', kind: 'major', st: 'approved', author: 'Anna Sjöberg', drafted: '2025-11-24', submitted: '2025-11-28', approver: 'Default Admin', approved: '2025-12-02', published: '2025-12-02', summary: 'First version, replacing the intranet page.', link: 'https://docs.example.org/policies/acceptable-use/v1.0', copy: { name: 'acceptable-use-policy-v1.0.pdf', kb: 142 } }),
        v({ n: '1.1', kind: 'minor', st: 'approved', author: 'Anna Sjöberg', drafted: '2026-02-24', submitted: '2026-02-27', approver: 'Default Admin', approved: '2026-03-04', published: '2026-03-04', summary: 'Private devices on the guest network clarified.', link: 'https://docs.example.org/policies/acceptable-use/v1.1', copy: { name: 'acceptable-use-policy-v1.1.pdf', kb: 144 } }),
        v({ n: '2.0', kind: 'major', st: 'approved', author: 'Anna Sjöberg', drafted: '2026-09-14', submitted: '2026-09-25', approver: 'Default Admin', approved: '2026-10-02', published: '2026-10-02', summary: 'Generative AI tools added; personal use of company accounts removed.', link: 'https://docs.example.org/policies/acceptable-use/v2.0', copy: { name: 'acceptable-use-policy-v2.0.pdf', kb: 188 },
          returns: [{ by: 'Default Admin', on: '2026-09-20', reason: 'Say who may approve exceptions to section 6.' }] }),
        v({ n: null, kind: null, st: 'submitted', author: 'Anna Sjöberg', drafted: '2026-12-14', submitted: '2026-12-16', summary: 'Guest Wi-Fi sentence added to section 4; contact address for questions updated.', link: 'https://docs.example.org/policies/acceptable-use/v2-next', copy: { name: 'acceptable-use-policy-draft-2026-12-16.pdf', kb: 151 } }),
      ],
      acks: [
        ...['Anna Sjöberg|2025-12-03', 'Default Admin|2025-12-03', 'Marcus Lindqvist|2025-12-04', 'Johan Berg|2025-12-05', 'Eva Nyström|2025-12-08', 'Lena Holm|2025-12-09', 'Sara Ek|2025-12-10', 'Karin Dahl|2025-12-10', 'Oskar Lund|2025-12-11'].map((s) => ({ who: s.split('|')[0], on: s.split('|')[1], ver: '1.0' })),
        ...['Anna Sjöberg|2026-10-02', 'Default Admin|2026-10-03', 'Johan Berg|2026-10-06', 'Eva Nyström|2026-10-09', 'Lena Holm|2026-11-18'].map((s) => ({ who: s.split('|')[0], on: s.split('|')[1], ver: '2.0' })),
      ],
    },
    {
      id: 'POL-2', title: 'Information classification policy', controls: ['A.5.12', 'A.5.13'], owner: 'Johan Berg', readers: { roles: ['System Owner', 'Reviewer', 'Risk Owner'] }, months: 6, created: '2026-05-28', createdBy: 'Default Admin', reviewedOn: '2026-06-20', reviews: [],
      versions: [v({ n: '1.0', kind: 'major', st: 'approved', author: 'Johan Berg', drafted: '2026-06-02', submitted: '2026-06-12', approver: 'Default Admin', approved: '2026-06-20', published: '2026-06-20', summary: 'Four classes (public, internal, confidential, secret) and the labelling rule.', link: 'https://docs.example.org/policies/classification/v1.0', copy: { name: 'information-classification-policy-v1.0.pdf', kb: 203 } })],
      acks: [{ who: 'Johan Berg', on: '2026-06-20', ver: '1.0' }, { who: 'Marcus Lindqvist', on: '2026-06-22', ver: '1.0' }],
    },
    {
      id: 'POL-3', title: 'Access control policy', controls: ['A.5.15', 'A.5.18'], owner: 'Anna Sjöberg', readers: { roles: ['System Owner', 'Reviewer', 'Admin'] }, months: 12, created: '2026-12-01', createdBy: 'Anna Sjöberg', reviewedOn: null, reviews: [],
      versions: [v({ n: null, kind: null, st: 'submitted', author: 'Default Admin', drafted: '2026-12-08', submitted: '2026-12-15', summary: 'First version: joiner, mover and leaver rules, and the access review each quarter.', link: 'https://docs.example.org/policies/access-control/v-first', copy: { name: 'access-control-policy-draft.pdf', kb: 176 } })],
      acks: [],
    },
    {
      id: 'POL-4', title: 'Remote working policy', controls: ['A.6.7'], owner: 'Lena Holm', readers: { all: true }, months: 12, created: '2025-05-20', createdBy: 'Anna Sjöberg', reviewedOn: '2025-11-10', reviews: [{ on: '2025-11-10', by: 'Lena Holm', outcome: 'minor', note: 'Public Wi-Fi sentence reworded; no other change.' }],
      versions: [
        v({ n: '1.0', kind: 'major', st: 'approved', author: 'Lena Holm', drafted: '2025-05-22', submitted: '2025-05-30', approver: 'Default Admin', approved: '2025-06-02', published: '2025-06-02', summary: 'First version.', link: 'https://docs.example.org/policies/remote-working/v1.0', copy: { name: 'remote-working-policy-v1.0.pdf', kb: 118 } }),
        v({ n: '1.1', kind: 'minor', st: 'approved', author: 'Lena Holm', drafted: '2025-11-03', submitted: '2025-11-06', approver: 'Default Admin', approved: '2025-11-10', published: '2025-11-10', summary: 'Public Wi-Fi sentence reworded.', link: 'https://docs.example.org/policies/remote-working/v1.1', copy: { name: 'remote-working-policy-v1.1.pdf', kb: 119 } }),
      ],
      acks: Object.keys(USERS).filter((u) => u !== 'Oskar Lund').map((u, i) => ({ who: u, on: addDays('2025-06-03', i), ver: '1.0' })),
    },
    {
      id: 'POL-5', title: 'Supplier security policy', controls: ['A.5.19'], owner: 'Johan Berg', readers: { roles: ['System Owner', 'Business Risk Owner'] }, months: 12, created: '2026-11-02', createdBy: 'Default Admin', reviewedOn: '2026-11-20', reviews: [],
      versions: [v({ n: '1.0', kind: 'major', st: 'approved', author: 'Johan Berg', drafted: '2026-11-04', submitted: '2026-11-13', approver: 'Default Admin', approved: '2026-11-20', published: '2026-11-20', summary: 'Security requirements in supplier agreements and the yearly supplier check.', link: 'https://docs.example.org/policies/supplier-security/v1.0', copy: { name: 'supplier-security-policy-v1.0.pdf', kb: 167 } })],
      acks: [{ who: 'Lena Holm', on: '2026-11-23', ver: '1.0' }],
    },
  ];

  const byId = (id) => P.find((p) => p.id === id);
  const key = () => Appbar.role().key;
  const me = () => WHO[key()];
  const approvedOf = (p) => p.versions.filter((x) => x.st === 'approved');
  const currentOf = (p) => approvedOf(p).slice(-1)[0] || null;
  const openOf = (p) => p.versions.find((x) => x.st !== 'approved') || null; // the one draft or submitted version
  const nextReview = (p) => p.reviewedOn ? addMonths(p.reviewedOn, p.months) : null;
  const reviewLeft = (p) => nextReview(p) ? days(nextReview(p)) : null;
  const reviewState = (p) => { const d = reviewLeft(p); return d === null ? 'none' : d < 0 ? 'overdue' : d <= REVIEW_LEAD ? 'soon' : 'ok'; };
  const readersOf = (p) => Object.keys(USERS).filter((u) => p.readers.all || p.readers.roles.includes(USERS[u]));
  const readersText = (p) => p.readers.all ? 'All active Users (' + readersOf(p).length + ')' : p.readers.roles.join(', ') + ' (' + plural(readersOf(p).length, 'User') + ')';
  // An acknowledgement stays valid from the latest approved major version on; a minor version keeps it.
  const validVers = (p) => { const a = approvedOf(p); let i = a.length - 1; while (i > 0 && a[i].kind !== 'major') i--; return a.slice(Math.max(i, 0)).map((x) => x.n); };
  const ackOf = (p, who) => p.acks.filter((a) => a.who === who && validVers(p).includes(a.ver)).slice(-1)[0] || null;
  const lapsedOf = (p, who) => !ackOf(p, who) && p.acks.some((a) => a.who === who);
  const ackCount = (p) => readersOf(p).filter((u) => ackOf(p, u)).length;
  const outstanding = (p) => currentOf(p) ? readersOf(p).filter((u) => !ackOf(p, u)) : [];
  const isStaff = (p) => ['Admin', 'Compliance Manager'].includes(USERS[me()]) || p.owner === me();
  const canRead = (p) => isStaff(p) || (!!currentOf(p) && readersOf(p).includes(me()));
  const canEditDraft = (p) => isStaff(p);
  const canEditPolicy = () => ['Admin', 'Compliance Manager'].includes(USERS[me()]);
  const nextNumbers = (p) => { const c = currentOf(p); if (!c) return { major: '1.0', minor: '1.0' }; const [a, b] = c.n.split('.').map(Number); return { major: (a + 1) + '.0', minor: a + '.' + (b + 1) }; };
  const stateLabel = (p) => { const o = openOf(p), c = currentOf(p); return o && o.st === 'submitted' ? 'Waiting for approval' : o ? 'Draft' : c ? 'Approved' : 'No version'; };

  function chip(p) {
    const o = openOf(p), c = currentOf(p);
    if (o && o.st === 'submitted') return '<span class="chip wait">Waiting for approval</span>';
    if (o) return '<span class="chip draft">Draft</span>';
    return c ? '<span class="chip frozen">Approved v' + c.n + '</span>' : '<span class="chip draft">No version</span>';
  }
  const kindChip = (k) => k ? `<span class="chip ${k}">${k === 'major' ? 'Major' : 'Minor'}</span>` : '';
  const stChip = (x, cur) => x.st === 'approved' ? (cur ? '<span class="chip frozen">Current</span>' : '<span class="chip plain minor">Superseded</span>') : x.st === 'submitted' ? '<span class="chip wait">Waiting for approval</span>' : '<span class="chip draft">Draft</span>';
  function reviewChip(p) {
    const d = reviewLeft(p), s = reviewState(p);
    if (s === 'none') return '<span class="chip draft">Review starts at approval</span>';
    if (s === 'overdue') return `<span class="chip over">Review overdue ${plural(-d, 'day')}</span>`;
    if (s === 'soon') return `<span class="chip due-soon">Review in ${plural(d, 'day')}</span>`;
    return `<span class="chip plain">Review ${fmt(nextReview(p))}</span>`;
  }
  const bar = (n, of) => `<div class="bar" role="img" aria-label="${n} of ${of}"><i style="width:${of ? Math.round(100 * n / of) : 0}%"></i></div>`;
  const ctlList = (p) => p.controls.map((c) => `<span class="chip plain" title="${esc(ctlName(c))}">${esc(c)}</span>`).join(' ');

  function summary(p) {
    const c = currentOf(p);
    return `<dl class="kv">
      <dt>Owner</dt><dd>${esc(p.owner)} <span class="muted-s">${esc(USERS[p.owner])}</span></dd>
      <dt>Implements</dt><dd>${p.controls.map((x) => `${esc(x)} ${esc(ctlName(x))}`).join('<br>')}</dd>
      <dt>Readers</dt><dd>${esc(readersText(p))}</dd>
      <dt>Review</dt><dd>every ${plural(p.months, 'month')}${nextReview(p) ? ', next ' + esc(fmt(nextReview(p))) : ''}</dd>
      <dt>Current</dt><dd>${c ? 'v' + c.n + ' ' + kindChip(c.kind) + ' <span class="muted-s">approved ' + esc(fmt(c.approved)) + '</span>' : '<span class="nolink">no approved version yet</span>'}</dd>
    </dl>`;
  }

  // A frozen version: the approved text is kept in the app as the uploaded copy; the link points at the document system.
  function versionBox(p, x) {
    const cur = currentOf(p) === x;
    const frozen = x.st === 'approved';
    const links = `<ul class="refs"><li><span class="u"><a class="lk" href="${esc(x.link)}" onclick="return false">${esc(x.link)}</a></span><small>Version-specific link in the document system</small></li>
      <li>${x.copy ? `<span class="u"><b>${esc(x.copy.name)}</b> <span class="muted-s">${x.copy.kb} KB</span></span><small>${frozen ? 'Retained copy of the approved text, frozen in the app' : 'Uploaded copy, becomes the retained copy on approval'}</small>` : '<span class="nolink">No copy uploaded yet</span>'}</li></ul>`;
    const head = `<div class="row"><b>${x.n ? 'Version ' + esc(x.n) : 'Next version'}</b>${kindChip(x.kind)}${stChip(x, cur)}</div>`;
    const dates = frozen
      ? `<dl class="kv"><dt>Drafted</dt><dd>${esc(x.author)}, ${esc(fmt(x.drafted))}</dd><dt>Submitted</dt><dd>${esc(fmt(x.submitted))}</dd><dt>Approved</dt><dd>${esc(x.approver)}, ${esc(fmt(x.approved))}</dd><dt>Published</dt><dd>${esc(fmt(x.published))}</dd>${cur && nextReview(p) ? '<dt>Next review</dt><dd>' + esc(fmt(nextReview(p))) + '</dd>' : ''}</dl>`
      : `<dl class="kv"><dt>Drafted</dt><dd>${esc(x.author)}, ${esc(fmt(x.drafted))}</dd>${x.submitted ? '<dt>Submitted</dt><dd>' + esc(fmt(x.submitted)) + '</dd>' : ''}</dl>`;
    const rets = x.returns.map((r) => `<div class="dec bad"><b>Sent back by ${esc(r.by)}</b> ${esc(fmt(r.on))}<div class="q">${esc(r.reason)}</div></div>`).join('');
    return `<div class="${frozen ? 'frozen-box' : 'draft-box'}">${frozen ? '<div class="lock">Frozen: cannot be edited</div>' : ''}${head}${x.summary ? '<p class="muted-s" style="margin:0">' + esc(x.summary) + '</p>' : ''}${links}${dates}${rets}</div>`;
  }

  // Everything the acting user can do to the open (draft or submitted) version.
  function draftPanel(p) {
    const o = openOf(p);
    if (!o) return canEditDraft(p) ? `<div class="note">No draft. <button class="btn" type="button" data-act="newdraft" data-pol="${p.id}">Start a draft</button></div>` : '';
    const n = nextNumbers(p);
    if (o.st === 'draft') {
      if (!canEditDraft(p)) return '<div class="note">A draft is in progress. Only the owner, a Compliance Manager or an Admin can edit it.</div>';
      return `<div class="fm actbox" data-pol="${p.id}"><h3 style="margin:0;font-size:.88rem">Draft: editable until submitted</h3>
        <label class="f">Link to this version in the document system (required)<input type="url" name="link" value="${esc(o.link)}" placeholder="https://docs.example.org/policies/..."></label>
        <label class="f">What changed<textarea name="summary">${esc(o.summary)}</textarea></label>
        <div class="row">${o.copy ? `<span class="chip plain">${esc(o.copy.name)} &middot; ${o.copy.kb} KB</span>` : '<span class="nolink">No copy uploaded</span>'}<button class="btn" type="button" data-act="attach" data-pol="${p.id}">${o.copy ? 'Replace copy' : 'Upload copy (PDF)'}</button></div>
        <div class="err" data-err></div>
        <div class="actions"><button class="btn" type="button" data-act="savedraft" data-pol="${p.id}">Save draft</button><button class="btn primary" type="button" data-act="submit" data-pol="${p.id}">Submit for approval</button></div>
        <p class="hint">The version number is set by the approver: ${n.minor} if minor, ${n.major} if major.</p></div>`;
    }
    // submitted
    const isAdmin = USERS[me()] === 'Admin';
    if (!isAdmin) return `<div class="note"><b>Submitted ${esc(fmt(o.submitted))} by ${esc(o.author)}.</b> It is frozen while it waits for an Admin who did not write it. ${o.author === me() ? 'You will see the decision in My tasks.' : ''}</div>`;
    if (o.author === me()) return `<div class="note warn"><b>You wrote this version.</b> The approver must be an Admin who is not the author, so another Admin has to decide it. Approve and Send back are off for you.</div>
      <div class="actions"><button class="btn primary" type="button" disabled>Approve</button><button class="btn" type="button" disabled>Send back</button></div>`;
    const c = currentOf(p), cnt = c ? ackCount(p) : 0, tot = readersOf(p).length;
    return `<div class="fm actbox" data-pol="${p.id}"><h3 style="margin:0;font-size:.88rem">Decide this version</h3>
      <fieldset><legend>Mark the version</legend>
        <label class="chk"><input type="radio" name="kind" value="minor" checked> <span><b>Minor</b>, becomes ${n.minor}.${c ? ' ' + plural(cnt, 'existing acknowledgement') + ' stay valid; nobody is asked again.' : ''}</span></label>
        <label class="chk"><input type="radio" name="kind" value="major"> <span><b>Major</b>, becomes ${n.major}. ${plural(tot, 'reader')} get a My tasks item to acknowledge it again.</span></label></fieldset>
      <p class="hint">Approving freezes the link and the uploaded copy, publishes the version today and starts the next review ${p.months} months on (${esc(fmt(addMonths(TODAY, p.months)))}).</p>
      <label class="f">Reason, required to send back<textarea name="reason" placeholder="What the author has to change"></textarea></label>
      <div class="err" data-err></div>
      <div class="actions"><button class="btn primary" type="button" data-act="approve" data-pol="${p.id}">Approve</button><button class="btn bad" type="button" data-act="sendback" data-pol="${p.id}">Send back</button></div></div>`;
  }

  function ackList(p, opts) {
    const c = currentOf(p);
    if (!c) return '<p class="muted-s">Nothing to acknowledge until a version is approved.</p>';
    const rs = readersOf(p), n = ackCount(p);
    const rows = rs.map((u) => {
      const a = ackOf(p, u);
      return `<li class="${a ? '' : 'no'}"><span>${esc(u)} <small>${esc(USERS[u])}</small></span>${a ? `<span><span class="chip success plain">Acknowledged v${esc(a.ver)}</span> <small>${esc(fmt(a.on))}${a.ver !== c.n ? ', still valid' : ''}</small></span>` : `<span><span class="chip warn plain">${lapsedOf(p, u) ? 'Asked again' : 'Not yet'}</span> <small>${lapsedOf(p, u) ? 'only v' + esc(p.acks.filter((x) => x.who === u).slice(-1)[0].ver) + ' acknowledged' : ''}</small></span>`}</li>`;
    }).join('');
    return `<div class="row"><b>${n} of ${rs.length}</b><span class="muted-s">acknowledged v${esc(c.n)}, or an earlier version that is still valid</span></div>${bar(n, rs.length)}
      ${opts && opts.compact ? '' : `<ul class="ppl">${rows}</ul>`}
      <p class="hint">Valid from v${esc(validVers(p)[0])} on: a minor version keeps an acknowledgement, a major version asks again.</p>`;
  }

  function reviewPanel(p) {
    const s = reviewState(p);
    if (s === 'none') return '<p class="muted-s">The review clock starts when the first version is approved.</p>';
    const own = p.owner === me();
    const d = reviewLeft(p);
    const status = s === 'overdue' ? `<div class="note bad"><b>Review overdue.</b> It was due ${esc(fmt(nextReview(p)))}, ${plural(-d, 'day')} ago. The owner and Compliance Managers see it as overdue in the register and on My tasks.</div>`
      : s === 'soon' ? `<div class="note warn"><b>Review due ${esc(fmt(nextReview(p)))}</b> (${rel(d)}). The owner got a My tasks item on ${esc(fmt(addDays(nextReview(p), -REVIEW_LEAD)))}.</div>`
      : `<div class="note">Next review ${esc(fmt(nextReview(p)))} (${rel(d)}). The owner gets a My tasks item ${REVIEW_LEAD} days before, on ${esc(fmt(addDays(nextReview(p), -REVIEW_LEAD)))}.</div>`;
    const act = !own ? '<p class="hint">Only the owner records a review.</p>' : openOf(p) ? '<p class="hint">A version is already in progress, so the outcome "start a new draft" is not offered.</p>' : '';
    const buttons = own ? `<div class="fm actbox" data-pol="${p.id}"><label class="f">Note (optional)<textarea name="note" placeholder="What you checked"></textarea></label>
      <div class="actions"><button class="btn primary" type="button" data-act="review-none" data-pol="${p.id}">Reviewed: no change</button><button class="btn" type="button" data-act="review-draft" data-pol="${p.id}" ${openOf(p) ? 'disabled' : ''}>Reviewed: start a new draft</button></div></div>` : '';
    return `<div class="stack">${status}${buttons}${act}${p.reviews.length ? '<ul class="refs">' + p.reviews.slice().reverse().map((r) => `<li><span class="u">${esc(fmt(r.on))}: ${esc(r.by)}, ${r.outcome === 'draft' ? 'started a new draft' : 'no change'}</span>${r.note ? '<small>' + esc(r.note) + '</small>' : ''}</li>`).join('') + '</ul>' : ''}</div>`;
  }

  function settingsForm(p) {
    const can = canEditPolicy();
    return `<div class="fm actbox" data-pol="${p.id}">
      <label class="f">Title<input type="text" name="title" value="${esc(p.title)}" ${can ? '' : 'disabled'}></label>
      <div class="two"><label class="f">Owner<select name="owner" ${can ? '' : 'disabled'}>${Object.keys(USERS).map((u) => `<option ${u === p.owner ? 'selected' : ''}>${esc(u)}</option>`).join('')}</select></label>
      <label class="f">Review every (months)<input type="number" min="1" step="1" name="months" value="${p.months}" ${can ? '' : 'disabled'}></label></div>
      <fieldset><legend>Implements (Organizational Controls)</legend>${ORG_CONTROLS.map((c) => `<label class="chk"><input type="checkbox" name="ctl" value="${c[0]}" ${p.controls.includes(c[0]) ? 'checked' : ''} ${can ? '' : 'disabled'}> <span>${esc(c[0])} ${esc(c[1])}</span></label>`).join('')}</fieldset>
      <fieldset><legend>Readers</legend>
        <label class="chk"><input type="radio" name="readers" value="all" ${p.readers.all ? 'checked' : ''} ${can ? '' : 'disabled'}> <span>All active Users</span></label>
        <label class="chk"><input type="radio" name="readers" value="roles" ${p.readers.all ? '' : 'checked'} ${can ? '' : 'disabled'}> <span>Chosen roles</span></label>
        <div class="row">${ROLE_NAMES.map((r) => `<label class="chk"><input type="checkbox" name="role" value="${r}" ${!p.readers.all && p.readers.roles.includes(r) ? 'checked' : ''} ${can ? '' : 'disabled'}> ${r}</label>`).join('')}</div></fieldset>
      <div class="err" data-err></div>
      ${can ? `<div class="actions"><button class="btn primary" type="button" data-act="savesettings" data-pol="${p.id}">Save policy</button></div><p class="hint">Changing readers changes who gets an acknowledgement item; it never removes an acknowledgement already given.</p>` : '<p class="hint">Only a Compliance Manager or an Admin edits the policy itself.</p>'}</div>`;
  }

  // The policy's own append-only history: who drafted, submitted, approved, published, acknowledged and reviewed which version.
  function events(p) {
    const e = [{ on: p.created, who: p.createdBy, what: 'Created the policy', cls: 'evt' }];
    p.versions.forEach((x, i) => {
      const nm = x.n ? 'v' + x.n : 'the next version';
      e.push({ on: x.drafted, who: x.author, what: 'Drafted ' + nm, cls: 'evt' });
      x.returns.forEach((r) => e.push({ on: r.on, who: r.by, what: 'Sent ' + nm + ' back: ' + r.reason, cls: 'bad' }));
      if (x.submitted) e.push({ on: x.submitted, who: x.author, what: 'Submitted ' + nm + ' for approval', cls: 'wait' });
      if (x.st === 'approved') { e.push({ on: x.approved, who: x.approver, what: 'Approved v' + x.n + ' as ' + x.kind, cls: 'ok' }); e.push({ on: x.published, who: 'system', what: 'Published v' + x.n + (x.kind === 'major' ? ', readers asked to acknowledge it' : ', existing acknowledgements kept'), cls: 'ok' }); }
    });
    p.acks.forEach((a) => e.push({ on: a.on, who: a.who, what: 'Acknowledged v' + a.ver, cls: 'evt' }));
    p.reviews.forEach((r) => e.push({ on: r.on, who: r.by, what: 'Reviewed: ' + (r.outcome === 'draft' ? 'started a new draft' : 'no change') + (r.note ? '. ' + r.note : ''), cls: 'ok' }));
    return e.sort((a, b) => (a.on < b.on ? 1 : a.on > b.on ? -1 : 0));
  }
  function historyHtml(p, limit) {
    const e = events(p), shown = limit ? e.slice(0, limit) : e;
    return `<ol class="tl">${shown.map((x) => `<li class="t-${x.cls}"><div class="h"><b>${esc(x.who)}</b> ${esc(x.what)}</div><div class="when">${esc(fmt(x.on))}</div></li>`).join('')}</ol>${limit && e.length > limit ? `<p class="muted-s">${e.length - limit} older entries</p>` : ''}`;
  }

  // From the Organizational Control: every policy that implements it.
  function controlCard(code) {
    const ps = P.filter((p) => p.controls.includes(code) && canRead(p));
    return `<div class="drawer"><header><span class="code">${esc(code)} ${esc(ctlName(code))}</span><small>Organizational Control &middot; applies to the whole Organization</small></header>
      <div class="sec"><h3>Policies</h3>${ps.length ? ps.map((p) => {
        const c = currentOf(p);
        return `<div class="cu"><div class="row"><b>${esc(p.title)}</b>${chip(p)}${reviewChip(p)}</div>
          <div class="muted-s">Owner ${esc(p.owner)} &middot; ${c ? 'v' + esc(c.n) + ' published ' + esc(fmt(c.published)) + ' &middot; ' + ackCount(p) + ' of ' + readersOf(p).length + ' readers acknowledged' : 'no approved version yet'}</div>
          ${c ? `<div><a class="lk" href="${esc(c.link)}" onclick="return false">Document v${esc(c.n)}</a> &middot; <span class="muted-s">${esc(c.copy.name)}</span></div>` : ''}
          <div><a class="lk" data-open-pol="${p.id}" href="#">Open the policy</a></div></div>`;
      }).join('') : '<p class="muted-s">No policy implements this Control yet.</p>'}</div>
      <div class="sec"><h3>Unchanged by policies</h3><p class="muted-s" style="margin:0">A policy is evidence that the Organization has written down how it handles the Control. It changes no Organization Control Implementation, no System's Control status and no Framework score.</p></div></div>`;
  }

  // My tasks for the acting role.
  function tasks(rk) {
    const who = WHO[rk], out = [];
    P.forEach((p) => {
      const c = currentOf(p), o = openOf(p);
      if (c && readersOf(p).includes(who) && !ackOf(p, who)) out.push({ k: 'ack', pol: p.id, t: 'Read and acknowledge ' + p.title + ' v' + c.n, s: (lapsedOf(p, who) ? 'A major version: you acknowledged an earlier one. ' : 'New for you. ') + 'Published ' + fmt(c.published), tone: lapsedOf(p, who) ? 'warn' : 'plain', go: 'Open to read' });
      if (o && o.st === 'submitted' && USERS[who] === 'Admin' && o.author !== who) out.push({ k: 'approve', pol: p.id, t: 'Approve or send back ' + p.title, s: 'Submitted by ' + o.author + ', ' + fmt(o.submitted) + ', waiting ' + plural(-days(o.submitted), 'day'), tone: 'wait', go: 'Decide' });
      if (o && o.st === 'draft' && o.returns.length && canEditDraft(p) && o.author === who) out.push({ k: 'fix', pol: p.id, t: 'Fix the draft of ' + p.title, s: 'Sent back by ' + o.returns.slice(-1)[0].by + ': ' + o.returns.slice(-1)[0].reason, tone: 'warn', go: 'Open the draft' });
      if (p.owner === who && c && reviewLeft(p) <= REVIEW_LEAD) out.push({ k: 'review', pol: p.id, t: 'Review ' + p.title, s: (reviewLeft(p) < 0 ? 'Overdue since ' : 'Due ') + fmt(nextReview(p)) + ' (' + rel(reviewLeft(p)) + ')', tone: reviewLeft(p) < 0 ? 'bad' : 'warn', go: 'Record the review' });
    });
    return out;
  }
  function tasksHtml(rk) {
    const ts = tasks(rk);
    if (!ts.length) return '<p class="muted-s">Nothing waits for you.</p>';
    return '<div class="tasks">' + ts.map((t) => `<div class="task"><div><div class="t">${esc(t.t)}</div><div class="s">${esc(t.s)}</div></div><button class="btn ${t.tone === 'bad' ? 'bad' : ''}" type="button" data-open-pol="${t.pol}" data-task="${t.k}">${esc(t.go)}</button></div>`).join('') + '</div>';
  }

  // The reader's step: read the exact approved version, then acknowledge it. The record keeps the User and that version.
  function ackStep(p) {
    const c = currentOf(p), who = me();
    if (!c) return '<p class="muted-s">No approved version to acknowledge yet.</p>';
    if (!readersOf(p).includes(who)) return '<div class="note">You are not one of this policy\'s readers (' + esc(readersText(p)) + '), so it asks nothing of you.</div>';
    const a = ackOf(p, who);
    if (a) return `<div class="note ok"><b>You acknowledged v${esc(a.ver)}</b> on ${esc(fmt(a.on))}.${a.ver !== c.n ? ' The current v' + esc(c.n) + ' is a minor version, so that still counts.' : ''} You are asked again only after a major version.</div>`;
    return `<div class="fm actbox" data-pol="${p.id}">${lapsedOf(p, who) ? '<div class="note warn"><b>Asked again.</b> v' + esc(c.n) + ' is a major version, so earlier acknowledgements no longer count.</div>' : ''}
      <label class="chk"><input type="checkbox" name="read"> <span>I have read and understood <b>${esc(p.title)} v${esc(c.n)}</b>, published ${esc(fmt(c.published))}.</span></label>
      <div class="err" data-err></div><div class="actions"><button class="btn primary" type="button" data-act="ack" data-pol="${p.id}">Acknowledge v${esc(c.n)}</button></div>
      <p class="hint">Recorded as ${esc(who)} and v${esc(c.n)}, with today's date.</p></div>`;
  }

  // Click handling shared by the three pages. onChange(polId, action) runs after a successful change; onOpen(polId, task) opens a policy.
  function bind(root, onChange, onOpen) {
    const fail = (box, msg) => { const e = box && box.querySelector('[data-err]'); if (e) e.textContent = msg; return false; };
    root.addEventListener('click', (e) => {
      const op = e.target.closest('[data-open-pol]');
      if (op) { e.preventDefault(); if (onOpen) onOpen(op.dataset.openPol, op.dataset.task); return; }
      const b = e.target.closest('[data-act]'); if (!b || b.disabled) return;
      const p = byId(b.dataset.pol), box = b.closest('.actbox'), act = b.dataset.act, o = p && openOf(p);
      const val = (n) => { const el = box && box.querySelector('[name="' + n + '"]'); return el ? el.value.trim() : ''; };
      if (act === 'newdraft') { p.versions.push(v({ n: null, kind: null, st: 'draft', author: me(), drafted: TODAY })); }
      else if (act === 'attach') { o.copy = { name: p.title.toLowerCase().replace(/[^a-z0-9]+/g, '-') + '-draft.pdf', kb: 150 }; o.link = val('link') || o.link; o.summary = val('summary') || o.summary; }
      else if (act === 'savedraft' || act === 'submit') {
        o.link = val('link'); o.summary = val('summary');
        if (act === 'submit') {
          if (!o.link) return fail(box, 'Add the link to this version in the document system.');
          if (!o.copy) return fail(box, 'Upload a copy of the text; it is kept when the version is approved.');
          o.st = 'submitted'; o.submitted = TODAY;
        }
      }
      else if (act === 'approve') {
        if (USERS[me()] !== 'Admin' || o.author === me()) return fail(box, 'Only an Admin who is not the author approves.');
        const kind = (box.querySelector('[name="kind"]:checked') || {}).value || 'minor', n = nextNumbers(p);
        Object.assign(o, { st: 'approved', kind, n: n[kind], approver: me(), approved: TODAY, published: TODAY });
        p.reviewedOn = TODAY;
      }
      else if (act === 'sendback') {
        const reason = val('reason'); if (!reason) return fail(box, 'Say what the author has to change.');
        o.returns.push({ by: me(), on: TODAY, reason }); o.st = 'draft'; o.submitted = null;
      }
      else if (act === 'ack') {
        const c = currentOf(p); if (!box.querySelector('[name="read"]').checked) return fail(box, 'Tick the box to confirm you have read this version.');
        p.acks.push({ who: me(), on: TODAY, ver: c.n });
      }
      else if (act === 'review-none' || act === 'review-draft') {
        p.reviews.push({ on: TODAY, by: me(), outcome: act === 'review-draft' ? 'draft' : 'none', note: val('note') }); p.reviewedOn = TODAY;
        if (act === 'review-draft') p.versions.push(v({ n: null, kind: null, st: 'draft', author: me(), drafted: TODAY }));
      }
      else if (act === 'savesettings') {
        const months = parseInt(val('months'), 10); if (!(months >= 1)) return fail(box, 'Review every a whole number of months, 1 or more.');
        const ctl = [...box.querySelectorAll('[name="ctl"]:checked')].map((x) => x.value); if (!ctl.length) return fail(box, 'Pick at least one Organizational Control.');
        const all = box.querySelector('[name="readers"]:checked').value === 'all', roles = [...box.querySelectorAll('[name="role"]:checked')].map((x) => x.value);
        if (!all && !roles.length) return fail(box, 'Pick at least one role, or choose all active Users.');
        Object.assign(p, { title: val('title') || p.title, owner: val('owner'), months, controls: ctl, readers: all ? { all: true } : { roles } });
      }
      else return;
      if (onChange) onChange(p.id, act);
    });
  }

  window.OP = { esc, TODAY, fmt, days, rel, plural, addDays, addMonths, P, USERS, WHO, ORG_CONTROLS, ctlName, byId, key, me, approvedOf, currentOf, openOf, nextReview, reviewLeft, reviewState, readersOf, readersText, ackOf, lapsedOf, ackCount, outstanding, canRead, canEditDraft, canEditPolicy, isStaff, stateLabel, chip, kindChip, stChip, reviewChip, bar, ctlList, summary, versionBox, draftPanel, ackList, ackStep, reviewPanel, settingsForm, events, historyHtml, controlCard, tasks, tasksHtml, bind, validVers };
})();
