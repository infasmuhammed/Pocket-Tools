// Filter box for the /tools/ page. Without JavaScript the full list still shows.
(() => {
  'use strict';
  const input = document.getElementById('all-tools-filter');
  if (!input) return;
  const cards = [...document.querySelectorAll('[data-tool-card]')];
  const groups = [...document.querySelectorAll('[data-group]')];
  const sections = [...document.querySelectorAll('[data-app-section]')];
  const count = document.getElementById('all-tools-count');
  const empty = document.getElementById('all-tools-empty');
  const total = cards.length;

  const apply = () => {
    const words = input.value.toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    cards.forEach((card) => {
      const match = words.every((word) => card.dataset.search.includes(word));
      card.hidden = !match;
      if (match) shown += 1;
    });
    groups.forEach((group) => { group.hidden = !group.querySelector('[data-tool-card]:not([hidden])'); });
    sections.forEach((section) => { section.hidden = !section.querySelector('[data-tool-card]:not([hidden])'); });
    count.textContent = words.length ? `Showing ${shown} of ${total} tools.` : `Showing all ${total} tools.`;
    empty.hidden = shown > 0;
  };

  input.addEventListener('input', apply);
  // Support links like /tools/?q=pdf
  const q = new URLSearchParams(location.search).get('q');
  if (q) { input.value = q; apply(); }
})();
