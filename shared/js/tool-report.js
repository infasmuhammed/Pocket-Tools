// "Something not working? Report a problem" at the bottom of every tool in
// Pocket Everyday, Pocket Dev, Pocket QA, Pocket Clean, Pocket SEO, Pocket Design, Pocket Creator, Pocket Student and Pocket Shop. Opens a GitHub issue with the app, tool and
// browser filled in; the visitor sees and edits it before anything is sent.
// Pocket Tools has no error reporting (only cookie-free page-visit counts), so this is how we hear
// about bugs.
(() => {
  'use strict';

  const REPO = 'https://github.com/infasmuhammed/Pocket-Tools';
  const CLASS = 'ui-report';
  const APP_NAME = location.pathname.includes('/apps/dev/') ? 'Pocket Dev'
    : location.pathname.includes('/apps/qa/') ? 'Pocket QA'
      : location.pathname.includes('/apps/clean/') ? 'Pocket Clean'
        : location.pathname.includes('/apps/seo/') ? 'Pocket SEO'
        : location.pathname.includes('/apps/design/') ? 'Pocket Design'
        : location.pathname.includes('/apps/creator/') ? 'Pocket Creator'
        : location.pathname.includes('/apps/student/') ? 'Pocket Student'
        : location.pathname.includes('/apps/shop/') ? 'Pocket Shop' : 'Pocket Everyday';
  let scheduled = false;

  const toolId = () => (location.hash.match(/^#\/tool\/([\w-]+)/) || [])[1] || null;

  function browserName() {
    const ua = navigator.userAgent;
    const os = /Android/.test(ua) ? 'Android' : /iPhone|iPad|iPod/.test(ua) ? 'iOS' : /Mac OS X/.test(ua) ? 'macOS' : /Windows/.test(ua) ? 'Windows' : /Linux/.test(ua) ? 'Linux' : 'Other OS';
    const match = /(Edg|OPR|Firefox|FxiOS|CriOS|Chrome|Version)\/(\d+)/.exec(ua);
    const names = { Edg: 'Edge', OPR: 'Opera', FxiOS: 'Firefox', CriOS: 'Chrome', Version: 'Safari' };
    return match ? `${names[match[1]] || match[1]} ${match[2]} on ${os}` : os;
  }

  function issueUrl(id, name) {
    const body = [
      `**App:** ${APP_NAME}`,
      `**Tool:** ${name} (\`${id}\`)`,
      `**Browser:** ${browserName()}`,
      '',
      '**What happened?**',
      '',
      '',
      '**What did you expect?**',
      '',
      '',
      '**Steps to reproduce**',
      '1. ',
      '',
      '_Please don\'t attach private files. A screenshot or a made-up example file is enough._',
    ].join('\n');
    const params = new URLSearchParams({ title: `${name}: `, body, labels: 'bug' });
    return `${REPO}/issues/new?${params}`;
  }

  function render() {
    scheduled = false;
    const container = document.getElementById('tool-container');
    if (!container) return;
    const id = toolId();
    const header = container.querySelector('.tool-header');
    const existing = container.querySelector(`.${CLASS}`);
    if (!id || !header) { existing?.remove(); return; }
    if (existing?.dataset.tool === id) return;
    existing?.remove();

    const name = (header.querySelector('h1, h2')?.textContent || id).trim();
    const line = document.createElement('p');
    line.className = CLASS;
    line.dataset.tool = id;
    line.append('Something not working? ');
    const link = document.createElement('a');
    link.href = issueUrl(id, name);
    link.target = '_blank';
    link.rel = 'noopener';
    link.textContent = 'Report a problem';
    line.append(link, ' · ');
    const idea = document.createElement('a');
    idea.href = `${REPO}/issues/new?${new URLSearchParams({ title: `Idea for ${name}: `, labels: 'enhancement' })}`;
    idea.target = '_blank';
    idea.rel = 'noopener';
    idea.textContent = 'Suggest an improvement';
    line.append(idea);
    (header.parentElement || container).append(line);
  }

  // A plain timer, not requestAnimationFrame, so it also runs in background tabs.
  const schedule = () => {
    if (!scheduled) { scheduled = true; setTimeout(render, 0); }
  };

  function start() {
    const container = document.getElementById('tool-container');
    if (container) new MutationObserver(schedule).observe(container, { childList: true, subtree: true });
    window.addEventListener('hashchange', schedule);
    schedule();
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
  else start();
})();
