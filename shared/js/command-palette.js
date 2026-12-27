// ⌘K / Ctrl+K tool search for the home page and the app home screens.
// Opens a search dialog over all
// tools (from /tools/tools.json, same origin, loaded on first use) and jumps
// straight into the chosen tool. No network calls beyond this site.
(() => {
  'use strict';

  // Not versioned on purpose: /tools/ is served with revalidation, so this stays fresh.
  const TOOLS_URL = '/tools/tools.json';
  const MAX_RESULTS = 12;
  const isMac = /Mac|iPhone|iPad|iPod/.test(navigator.platform || navigator.userAgent || '');
  const shortcutLabel = isMac ? '⌘K' : 'Ctrl K';

  let tools = null;
  let loading = null;
  let dialog = null;
  let input = null;
  let list = null;
  let status = null;
  let results = [];
  let active = 0;
  let lastFocus = null;

  const el = (tag, attrs = {}, children = []) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else node.setAttribute(key, value);
    }
    node.append(...children);
    return node;
  };

  const searchIcon = () => {
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', '0 0 24 24');
    svg.setAttribute('width', '18');
    svg.setAttribute('height', '18');
    svg.setAttribute('fill', 'none');
    svg.setAttribute('stroke', 'currentColor');
    svg.setAttribute('stroke-width', '2');
    svg.setAttribute('stroke-linecap', 'round');
    svg.setAttribute('aria-hidden', 'true');
    const circle = document.createElementNS(svg.namespaceURI, 'circle');
    circle.setAttribute('cx', '11'); circle.setAttribute('cy', '11'); circle.setAttribute('r', '7');
    const line = document.createElementNS(svg.namespaceURI, 'path');
    line.setAttribute('d', 'M20 20l-3.5-3.5');
    svg.append(circle, line);
    return svg;
  };

  function loadTools() {
    if (tools) return Promise.resolve(tools);
    if (!loading) {
      loading = fetch(TOOLS_URL, { credentials: 'same-origin' })
        .then((response) => {
          if (!response.ok) throw new Error(`HTTP ${response.status}`);
          return response.json();
        })
        .then((data) => {
          tools = (data.tools || []).map((tool) => ({
            ...tool,
            haystack: `${tool.name} ${tool.desc} ${tool.categoryLabel} ${tool.appName}`.toLowerCase(),
            nameLower: tool.name.toLowerCase(),
          }));
          return tools;
        })
        .catch((error) => {
          loading = null;
          throw error;
        });
    }
    return loading;
  }

  // Higher is better; 0 means no match. Every query word must match somewhere.
  function score(tool, words) {
    let total = 0;
    for (const word of words) {
      if (tool.nameLower.startsWith(word)) total += 100;
      else if (tool.nameLower.split(/[^a-z0-9]+/).some((part) => part.startsWith(word))) total += 60;
      else if (tool.nameLower.includes(word)) total += 40;
      else if (tool.haystack.includes(word)) total += 15;
      else return 0;
    }
    return total;
  }

  function currentApp() {
    const match = location.pathname.match(/^\/apps\/(everyday|dev|qa|clean|seo|design|creator|student|shop)\//);
    return match ? match[1] : null;
  }

  function search(query) {
    const words = query.toLowerCase().split(/\s+/).filter(Boolean);
    const here = currentApp();
    // Some Pocket Dev tools are in Pocket QA too: list each once, from the app you're in.
    const inQa = new Set(tools.filter((tool) => tool.copyOf).map((tool) => tool.id));
    const pool = tools.filter((tool) => here === 'qa' ? !(tool.app === 'dev' && inQa.has(tool.id)) : !tool.copyOf);
    if (!words.length) {
      // No query yet: tools from the app you're in first, then the rest.
      return [...pool].sort((a, b) => (a.app === here ? 0 : 1) - (b.app === here ? 0 : 1)).slice(0, MAX_RESULTS);
    }
    return pool
      .map((tool) => ({ tool, value: score(tool, words) }))
      .filter((entry) => entry.value > 0)
      .map((entry) => ({ ...entry, value: entry.value + (entry.tool.app === here ? 5 : 0) }))
      .sort((a, b) => b.value - a.value || a.tool.name.localeCompare(b.tool.name))
      .slice(0, MAX_RESULTS)
      .map((entry) => entry.tool);
  }

  function render() {
    results = search(input.value);
    active = Math.min(active, Math.max(0, results.length - 1));
    list.replaceChildren(...results.map((tool, index) => {
      const option = el('li', {
        id: `pt-palette-option-${index}`,
        role: 'option',
        class: 'pt-palette-option',
        'aria-selected': String(index === active),
      }, [
        el('span', { class: 'pt-palette-name', text: tool.name }),
        el('span', { class: 'pt-palette-desc', text: tool.desc }),
        el('span', { class: `pt-palette-app pt-palette-app-${tool.app}`, text: { dev: 'Dev', qa: 'QA', clean: 'Clean', seo: 'SEO', design: 'Design', creator: 'Creator', student: 'Student', shop: 'Shop' }[tool.app] || 'Everyday' }),
      ]);
      option.addEventListener('mousemove', () => { if (active !== index) { active = index; highlight(); } });
      option.addEventListener('click', () => open(tool));
      return option;
    }));
    status.textContent = results.length
      ? `${results.length} ${results.length === 1 ? 'tool' : 'tools'}`
      : 'No tools match. Try another word.';
    highlight();
  }

  function highlight() {
    [...list.children].forEach((option, index) => {
      const selected = index === active;
      option.setAttribute('aria-selected', String(selected));
      if (selected) option.scrollIntoView({ block: 'nearest' });
    });
    if (results.length) input.setAttribute('aria-activedescendant', `pt-palette-option-${active}`);
    else input.removeAttribute('aria-activedescendant');
  }

  // Opens the tool inside its app. When already in that app, only the hash
  // changes and the app's router takes over without a reload.
  function open(tool) {
    close();
    location.href = new URL(tool.appUrl, location.origin).href;
  }

  function buildDialog() {
    input = el('input', {
      type: 'search',
      class: 'pt-palette-input',
      placeholder: 'Search all tools…',
      'aria-label': 'Search all tools',
      role: 'combobox',
      'aria-expanded': 'true',
      'aria-controls': 'pt-palette-list',
      'aria-autocomplete': 'list',
      autocomplete: 'off',
      spellcheck: 'false',
    });
    list = el('ul', { id: 'pt-palette-list', class: 'pt-palette-list', role: 'listbox', 'aria-label': 'Tools' });
    status = el('p', { class: 'pt-palette-status', 'aria-live': 'polite' });
    const allLink = el('a', { class: 'pt-palette-all', href: '/tools/', text: 'See all tools →' });
    const hint = el('span', { class: 'pt-palette-hint', text: '↑↓ to move · Enter to open · Esc to close' });

    dialog = el('dialog', { class: 'pt-palette', 'aria-label': 'Search tools' }, [
      el('div', { class: 'pt-palette-field' }, [searchIcon(), input]),
      list,
      el('div', { class: 'pt-palette-footer' }, [status, hint, allLink]),
    ]);

    input.addEventListener('input', () => { active = 0; render(); });
    input.addEventListener('keydown', (event) => {
      if (event.key === 'ArrowDown') { event.preventDefault(); if (results.length) { active = (active + 1) % results.length; highlight(); } }
      else if (event.key === 'ArrowUp') { event.preventDefault(); if (results.length) { active = (active - 1 + results.length) % results.length; highlight(); } }
      else if (event.key === 'Enter') { event.preventDefault(); if (results[active]) open(results[active]); }
      // A search input would otherwise use the first Escape to clear its text.
      else if (event.key === 'Escape') { event.preventDefault(); close(); }
    });
    // Click on the backdrop (outside the panel) closes it.
    dialog.addEventListener('click', (event) => { if (event.target === dialog) close(); });
    dialog.addEventListener('close', () => { lastFocus?.focus?.(); });
    document.body.append(dialog);
  }

  function show() {
    if (!dialog) buildDialog();
    if (dialog.open) { input.select(); return; }
    lastFocus = document.activeElement;
    input.value = '';
    active = 0;
    list.replaceChildren();
    status.textContent = 'Loading tools…';
    dialog.showModal();
    input.focus();
    loadTools()
      .then(() => { if (dialog.open) render(); })
      .catch(() => {
        status.textContent = 'Search needs one online visit to load the tool list.';
      });
  }

  function close() {
    if (dialog?.open) dialog.close();
  }

  // Search is offered only where it helps: the site home page (a search box
  // marked data-tool-search) and the home screen of each app (a header icon
  // that hides while a tool is open). Other pages don't load this script.
  let appIcon = null;
  const inAppTool = () => /^#\/tool\//.test(location.hash);

  function updateAppIcon() {
    if (!appIcon) return;
    appIcon.hidden = inAppTool();
    if (appIcon.hidden) close();
  }

  function searchAvailable() {
    if (appIcon) return !appIcon.hidden;
    return document.querySelector('[data-tool-search]') !== null;
  }

  function addTrigger() {
    document.querySelectorAll('[data-tool-search]').forEach((button) => {
      button.setAttribute('aria-keyshortcuts', isMac ? 'Meta+K' : 'Control+K');
      button.addEventListener('click', show);
      button.querySelectorAll('[data-shortcut-label]').forEach((kbd) => { kbd.textContent = shortcutLabel; });
    });

    const appHeader = document.querySelector('.app-header');
    if (appHeader) {
      document.body.classList.add('pt-in-app');
      appIcon = el('button', {
        type: 'button',
        class: 'btn-icon pt-search-icon',
        'aria-label': `Search all tools (${shortcutLabel})`,
        title: `Search all tools (${shortcutLabel})`,
        'aria-keyshortcuts': isMac ? 'Meta+K' : 'Control+K',
      }, [searchIcon()]);
      appIcon.addEventListener('click', show);
      // Same slot as the Back button, which only shows inside a tool (when this hides).
      appHeader.insertBefore(appIcon, appHeader.querySelector('h1'));
      window.addEventListener('hashchange', updateAppIcon);
      updateAppIcon();
    }
  }

  const typingInField = (target) => target instanceof HTMLElement
    && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));

  document.addEventListener('keydown', (event) => {
    if ((event.metaKey || event.ctrlKey) && !event.altKey && event.key.toLowerCase() === 'k') {
      if (dialog?.open) { event.preventDefault(); close(); return; }
      if (!searchAvailable()) return; // inside a tool: leave the shortcut alone
      event.preventDefault();
      show();
    } else if (event.key === '/' && !event.metaKey && !event.ctrlKey && !event.altKey && !typingInField(event.target) && !dialog?.open && searchAvailable()) {
      event.preventDefault();
      show();
    }
  });

  // Warm the list on first hover of a search control so opening feels instant.
  document.addEventListener('pointerover', (event) => {
    if (event.target.closest?.('[data-tool-search], .pt-search-icon')) loadTools().catch(() => {});
  }, { passive: true });

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', addTrigger);
  else addTrigger();
})();
