// Help prototypes compare a catalog landing page with a persistent reader.
(function () {
  const proposal = document.body.dataset.proposal;
  const reader = proposal === 'B';
  const topics = window.HELP_TOPICS;
  const roles = window.HELP_ROLES;
  const assignments = window.HELP_ASSIGNMENTS;
  const overview = 'system-lifecycle';
  const taskIds = Object.keys(topics).filter(id => id !== overview);
  const roleIds = [...roles, ...assignments].map(([id, title, intro, related, sections]) => {
    topics[id] = { title, intro, related, sections };
    return id;
  });
  const requested = new URLSearchParams(location.search).get('topic');
  const topic = requested === 'tasks' || requested === 'roles' || Object.hasOwn(topics, requested)
    ? requested : reader ? overview : '';
  const { esc } = Kit;
  const path = id => id ? '?topic=' + id : location.pathname;
  const link = (id, text, attrs = '') =>
    `<a href="${esc(Appbar.withRole(path(id)))}" data-keep-role ${attrs}>${esc(text)}</a>`;
  const trail = (middle = '') => `<nav class="trail" aria-label="Breadcrumb">
    ${link('', 'Help')}${middle ? `<span aria-hidden="true">/</span>${link(middle, middle === 'tasks' ? 'Task guides' : 'Role guides')}` : ''}
  </nav>`;

  function guideList(ids, descriptions = false) {
    return `<ul class="guide-list">${ids.map(id => {
      const item = topics[id];
      return `<li><a class="guide-row" href="${esc(Appbar.withRole(path(id)))}" data-keep-role>
        <span><strong>${esc(item.title)}</strong>${descriptions ? `<span>${esc(item.intro)}</span>` : ''}</span>
        ${Appbar.icon('arrow')}
      </a></li>`;
    }).join('')}</ul>`;
  }

  function guideCard(title, ids, descriptions = false) {
    return `<section class="card guide-card"><div class="card-h"><h2>${esc(title)}</h2></div>
      ${guideList(ids, descriptions)}</section>`;
  }

  function landing() {
    const destinations = [
      [overview, 'How it works', 'See how classification, Controls, Risks, and Internal Audits connect as one System moves through the app.', 'framework'],
      ['tasks', 'Task guides', 'Get the steps for work such as comparing Candidates, preparing an Assessment, or evaluating a Check-up.', 'checkup'],
      ['roles', 'Role guides', 'Find your responsibilities, where your work appears, and what to hand off to others.', 'admin'],
    ];
    return `<section class="hero help-hero">
      <h1>Help</h1>
      <ol class="life-preview" aria-label="The life of a System">
        <li>Classify</li><li>Assess</li><li>Authorize</li><li>Maintain</li>
      </ol>
    </section>
    <nav class="help-paths" aria-label="Browse Help">
      ${destinations.map(([id, title, intro, icon]) => `
        <a class="card spot help-path" href="${esc(Appbar.withRole(path(id)))}" data-keep-role>
          <span class="path-icon">${Appbar.icon(icon, 21)}</span>
          <h2>${title}</h2>
          <p>${intro}</p>
          <span class="path-arrow">${Appbar.icon('arrow', 19)}</span>
        </a>`).join('')}
    </nav>
    <div class="help-columns">
      ${guideCard('Common tasks', ['create-system', 'compare-candidates', 'run-risk-analysis', 'answer-check-up'])}
      ${guideCard('Find your role', ['compliance-manager', 'internal-auditor', 'risk-owner', 'admin'])}
    </div>`;
  }

  function index(kind) {
    const tasks = kind === 'tasks';
    return `
      <header class="help-heading"><h1>${tasks ? 'Task guides' : 'Role guides'}</h1>
        <p>${tasks ? 'Follow the steps and check who can act at each handoff.' : 'Find your app role or a responsibility you’ve been assigned.'}</p>
      </header>
      <div class="index-sections">
        ${tasks
          ? guideCard('Systems and evaluation', taskIds.slice(0, 6), true)
            + guideCard('Audit and administration', taskIds.slice(6), true)
          : guideCard('App roles', roles.map(([id]) => id))
            + guideCard('Assigned responsibilities', assignments.map(([id]) => id))}
      </div>`;
  }

  function article(id) {
    const { title, intro, before, sections, steps, who, related } = topics[id];
    return `<article class="card help-article">
      <header class="help-heading"><h1>${esc(title)}</h1><p>${esc(intro)}</p></header>
      <div class="article-body">
        ${who ? `<section class="who"><h2>Who can do this</h2><p>${esc(who)}</p></section>` : ''}
        ${before ? `<section><h2>Before you start</h2><p>${esc(before)}</p></section>` : ''}
        ${stepList(steps)}
        ${(sections || []).map(([heading, body]) =>
          `<section><h2>${esc(heading)}</h2><p>${esc(body)}</p></section>`).join('')}
      </div>
      ${related?.length ? `<section class="related"><div class="card-h"><h2>Related guides</h2></div>${guideList(related)}</section>` : ''}
    </article>`;
  }

  function stepList(steps) {
    return steps ? `<section class="help-steps"><h2>Steps</h2>
      <ol>${steps.map(step => `<li>${esc(step)}</li>`).join('')}</ol>
    </section>` : '';
  }

  function readerGroup(title, ids, overviewId) {
    return `<section class="reader-group"><h2>${link(overviewId, title, topic === overviewId ? 'aria-current="page"' : '')}</h2>
      <ul>${ids.map(id => `<li>${link(id, topics[id].title, topic === id ? 'aria-current="page"' : '')}</li>`).join('')}</ul>
    </section>`;
  }

  function sidebar() {
    return `<nav class="card help-sidebar" aria-label="Help articles">
      <div class="card-h"><span class="reader-title">Help</span></div>
      <section class="reader-group"><h2>How it works</h2>
        <ul><li>${link(overview, topics[overview].title, topic === overview ? 'aria-current="page"' : '')}</li></ul>
      </section>
      ${readerGroup('Task guides', taskIds, 'tasks')}
      ${readerGroup('Role guides', roles.map(([id]) => id), 'roles')}
      <section class="reader-group"><h2>Assigned responsibilities</h2>
        <ul>${assignments.map(([id, title]) => `<li>${link(id, title, topic === id ? 'aria-current="page"' : '')}</li>`).join('')}</ul>
      </section>
    </nav>`;
  }

  function mobileNav() {
    const options = ids => ids.map(id =>
      `<option value="${id}"${topic === id ? ' selected' : ''}>${esc(topics[id]?.title || (id === 'tasks' ? 'All tasks' : 'All roles'))}</option>`).join('');
    return `<form class="card help-mobile" id="helpBrowse">
      <label for="helpTopic">Browse Help</label>
      <select class="sel" id="helpTopic">
        <optgroup label="How it works">${options([overview])}</optgroup>
        <optgroup label="Task guides">${options(['tasks', ...taskIds])}</optgroup>
        <optgroup label="Role guides">${options(['roles', ...roles.map(([id]) => id)])}</optgroup>
        <optgroup label="Assigned responsibilities">${options(assignments.map(([id]) => id))}</optgroup>
      </select>
      <button class="btn" type="submit">Open</button>
    </form>`;
  }

  const app = document.getElementById('help');
  const variant = 'proposal-' + (reader ? 'a' : 'b') + '.html';
  Appbar.mount({
    current: 'help',
    proposal: { label: proposal, siblings: [[reader ? 'A' : 'B', variant + (topic ? path(topic) : '')]] },
    items: () => [
      ['Help', 'How it works', overview, 'framework'],
      ['Help', 'Task guides', 'tasks', 'checkup'],
      ['Help', 'Role guides', 'roles', 'admin'],
    ].map(([group, label, id, icon]) => ({ group, label, icon, href: Appbar.withRole(path(id)) })),
  });

  if (!topic) {
    app.innerHTML = landing();
  } else {
    const content = topic === 'tasks' || topic === 'roles' ? index(topic) : article(topic);
    if (reader) {
      app.innerHTML = `${sidebar()}${mobileNav()}<div class="reader-content">${content}</div>`;
      document.getElementById('helpBrowse').addEventListener('submit', event => {
        event.preventDefault();
        location.href = Appbar.withRole(path(document.getElementById('helpTopic').value));
      });
    } else {
      const section = taskIds.includes(topic) ? 'tasks' : roleIds.includes(topic) ? 'roles' : '';
      app.innerHTML = `${trail(section)}${content}`;
    }
    document.title = (topics[topic]?.title || (topic === 'tasks' ? 'Task guides' : 'Role guides')) + ' · Help';
  }
})();
