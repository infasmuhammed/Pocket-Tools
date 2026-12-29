import { UI } from '../core/ui.js';

const WORD_RE = /[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu;

const normalizeLineEndings = (text) => String(text || '').replace(/\r\n?/g, '\n');

const titleCase = (text) => String(text || '')
  .toLocaleLowerCase()
  // An apostrophe inside a word is not a new word: Don't, not Don'T.
  .replace(/(^|[^\p{L}\p{M}\p{N}'’]|(?<![\p{L}\p{M}\p{N}])['’])([\p{L}\p{N}])/gu, (match, prefix, letter) => `${prefix}${letter.toLocaleUpperCase()}`);

const sentenceCase = (text) => String(text || '')
  .toLocaleLowerCase()
  .replace(/(^\s*[\p{L}\p{N}]|[.!?]['"’”)]*\s+['"‘“(]*[\p{L}\p{N}])/gu, (chunk) => chunk.toLocaleUpperCase());

const cleanFormatting = (text) => normalizeLineEndings(text)
  .replace(/\t+/g, ' ')
  .split('\n')
  .map((line) => line.replace(/[ \u00a0]{2,}/g, ' ').trim())
  .join('\n')
  .replace(/\n{3,}/g, '\n\n')
  .trim();

const toWordParts = (text) => String(text || '')
  .replace(/['’]/g, '')
  .replace(/([A-Z]+)([A-Z][a-z])/g, '$1 $2')
  .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
  .replace(/[_-]+/g, ' ')
  .toLocaleLowerCase()
  .match(WORD_RE) || [];

const capitalize = (value) => value ? value.charAt(0).toLocaleUpperCase() + value.slice(1) : '';

const trimLeadingSpaces = (text) => normalizeLineEndings(text)
  .split('\n')
  .map((line) => line.replace(/^[ \t]+/g, ''))
  .join('\n');

const trimTrailingSpaces = (text) => normalizeLineEndings(text)
  .split('\n')
  .map((line) => line.replace(/[ \t]+$/g, ''))
  .join('\n');

const actions = {
  identity: { label: 'Live preview', apply: (text) => text },
  UPPERCASE: { label: 'UPPERCASE', apply: (text) => String(text || '').toLocaleUpperCase() },
  lowercase: { label: 'lowercase', apply: (text) => String(text || '').toLocaleLowerCase() },
  'Title Case': { label: 'Title Case', apply: titleCase },
  'Sentence case': { label: 'Sentence Case', apply: sentenceCase },
  'Clean Formatting': { label: 'Clean Formatting', apply: cleanFormatting },
  camelCase: {
    label: 'camelCase',
    apply: (text) => {
      const parts = toWordParts(text);
      return parts.length ? parts[0] + parts.slice(1).map(capitalize).join('') : '';
    },
  },
  PascalCase: {
    label: 'PascalCase',
    apply: (text) => toWordParts(text).map(capitalize).join(''),
  },
  snake_case: {
    label: 'snake_case',
    apply: (text) => toWordParts(text).join('_'),
  },
  'kebab-case': {
    label: 'kebab-case',
    apply: (text) => toWordParts(text).join('-'),
  },
  CONSTANT_CASE: {
    label: 'CONSTANT_CASE',
    apply: (text) => toWordParts(text).join('_').toLocaleUpperCase(),
  },
  'Remove Tabs': {
    label: 'Remove Tabs',
    apply: (text) => normalizeLineEndings(text).replace(/\t+/g, ' '),
  },
  'Remove Empty Lines': {
    label: 'Remove Empty Lines',
    apply: (text) => normalizeLineEndings(text)
      .split('\n')
      .filter((line) => line.trim() !== '')
      .join('\n'),
  },
  'Normalize Line Breaks': {
    label: 'Normalize Line Breaks',
    apply: normalizeLineEndings,
  },
  'Trim Leading Spaces': {
    label: 'Trim Leading Spaces',
    apply: trimLeadingSpaces,
  },
  'Trim Trailing Spaces': {
    label: 'Trim Trailing Spaces',
    apply: trimTrailingSpaces,
  },
};

export default {
  init() {
    const input = document.getElementById('cc-input');
    const output = document.getElementById('cc-output');
    const summary = document.getElementById('cc-summary');
    const activeLabel = document.getElementById('cc-active-label');
    const actionButtons = Array.from(document.querySelectorAll('[data-action]'));
    const copyBtn = document.getElementById('cc-copy');
    const clearBtn = document.getElementById('cc-clear');
    const swapBtn = document.getElementById('cc-swap');
    let activeActionKey = 'identity';
    let rafId = 0;

    if (!input || !output) return;

    const render = () => {
      rafId = 0;
      const before = input.value || '';
      const transformer = actions[activeActionKey] || actions.identity;
      const after = transformer.apply(before);
      output.value = after;
      activeLabel.textContent = transformer.label;
      summary.textContent = before
        ? `${transformer.label} applied. Copy the output when it looks right.`
        : 'Paste or type text, then choose an action.';
      actionButtons.forEach((button) => {
        button.classList.toggle('is-active', button.dataset.action === activeActionKey);
      });
    };

    const scheduleRender = () => {
      if (rafId) cancelAnimationFrame(rafId);
      rafId = requestAnimationFrame(render);
    };

    const setAction = (actionKey) => {
      activeActionKey = actionKey;
      scheduleRender();
    };

    const replaceInput = (text) => {
      input.value = text;
      scheduleRender();
      input.focus();
    };

    const handleDrop = async (event) => {
      const plainText = event.dataTransfer?.getData('text/plain');
      const file = Array.from(event.dataTransfer?.files || []).find((entry) => (
        /^text\//i.test(entry.type) || /\.(txt|md|markdown|csv|json|xml|html|css|js)$/i.test(entry.name)
      ));
      if (!plainText && !file) return;
      event.preventDefault();
      if (plainText) {
        replaceInput(plainText);
        return;
      }
      try {
        replaceInput(await file.text());
      } catch {
        UI.showError('Could not read dropped text file.');
      }
    };

    actionButtons.forEach((button) => {
      button.addEventListener('click', () => setAction(button.dataset.action));
    });

    input.addEventListener('input', scheduleRender);
    input.addEventListener('dragover', (event) => {
      if (event.dataTransfer?.types?.includes('text/plain') || event.dataTransfer?.types?.includes('Files')) {
        event.preventDefault();
      }
    });
    input.addEventListener('drop', handleDrop);

    copyBtn.addEventListener('click', () => {
      if (!output.value) {
        UI.showError('No output to copy.');
        return;
      }
      UI.copyText(output.value, 'Output copied.');
    });

    clearBtn.addEventListener('click', () => {
      input.value = '';
      activeActionKey = 'identity';
      render();
      input.focus();
    });

    swapBtn.addEventListener('click', () => {
      if (!output.value) {
        UI.showError('No output to swap.');
        return;
      }
      const previousInput = input.value;
      input.value = output.value;
      output.value = previousInput;
      activeActionKey = 'identity';
      render();
      input.focus();
      UI.showToast('Input and output swapped.', 'success');
    });

    render();
    window.setTimeout(() => input.focus({ preventScroll: true }), 0);
  },
};
