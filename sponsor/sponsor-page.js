// /sponsor/?app=everyday&tool=merge-pdf (from the "Your logo here" chip in a tool)
// or /sponsor/?app=dev (from the app home screen card): say which tool or app the
// visitor came from and highlight the packages that fit it.
(() => {
  'use strict';

  const params = new URLSearchParams(location.search);

  // Back from Dodo checkout (return_url in worker/index.js).
  if (params.has('booked')) {
    const hero = document.querySelector('.hero');
    if (hero) {
      const note = document.createElement('p');
      note.className = 'sponsor-tool-note';
      note.setAttribute('role', 'status');
      note.textContent = 'Thanks for booking. We review every sponsor by hand and put your logo live within two working days. Your receipt from Dodo Payments is on its way by email.';
      hero.append(note);
    }
    params.delete('booked');
    history.replaceState(history.state, '', location.pathname + (params.toString() ? `?${params}` : '') + location.hash);
  }

  const app = params.get('app');
  const toolId = params.get('tool');
  const APP_NAMES = { everyday: 'Pocket Everyday', dev: 'Pocket Dev' };
  if (!APP_NAMES[app] && !toolId) return;

  const section = document.getElementById('in-tool');
  const grid = section?.querySelector('.sponsor-plans');
  if (!section || !grid) return;

  function suggest(ids) {
    for (const id of ids) document.getElementById(id)?.classList.add('is-suggested');
  }

  // Mention the tool or app in the GitHub enquiry title (no effect on checkout links).
  function tagEnquiries(subject) {
    for (const link of section.querySelectorAll('a[href^="https://github.com/"][href*="/issues/new"]')) {
      const url = new URL(link.href);
      url.searchParams.set('title', `Sponsorship enquiry: ${subject}`);
      link.href = url.href;
    }
  }

  function showNote(parts) {
    const note = document.createElement('p');
    note.className = 'sponsor-tool-note';
    note.setAttribute('role', 'status');
    note.append(...parts);
    grid.before(note);
  }

  const strong = (text) => {
    const node = document.createElement('strong');
    node.textContent = text;
    return node;
  };

  if (!toolId) {
    const name = APP_NAMES[app];
    showNote(['You came from ', strong(name), '. The app-wide package puts your logo in every one of its tools.']);
    suggest(['book-app']);
    tagEnquiries(`${name} (app-wide)`);
    return;
  }

  fetch('/tools/tools.json', { credentials: 'same-origin' })
    .then((response) => (response.ok ? response.json() : null))
    .then((data) => {
      const tools = data?.tools || [];
      const tool = tools.find((t) => t.id === toolId && (!APP_NAMES[app] || t.app === app));
      if (!tool) return;
      showNote([
        'Sponsoring ', strong(tool.name), ` in ${tool.appName}. Pick the single tool, or the whole ${tool.categoryLabel} category (`,
        String(tools.filter((t) => t.app === tool.app && t.category === tool.category).length),
        ' tools).',
      ]);
      suggest(['book-tool', 'book-category']);
      tagEnquiries(`${tool.name} (${tool.appName})`);
    })
    .catch(() => {});
})();
