import { UI } from '../core/ui.js';

const READING_WPM = 200;
const STORAGE_KEY = 'pt-word-counter-text-v2';
const WORD_RE = /[\p{L}\p{N}](?:[\p{L}\p{M}\p{N}'’\u200c\u200d-]|[.,](?=\p{N}))*/gu;
// Chinese, Japanese, Thai, Lao, Khmer and Burmese don't put spaces between words.
const NO_SPACES_RE = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}ー\p{Script=Thai}\p{Script=Lao}\p{Script=Khmer}\p{Script=Myanmar}]+/gu;

function formatNumber(value) {
  return new Intl.NumberFormat('en-US').format(value || 0);
}

function formatMinutes(words) {
  if (!words) return '0 min';
  const seconds = Math.round((words / READING_WPM) * 60);
  if (seconds < 60) return `${Math.max(1, seconds)} sec`;
  return `${Math.round(seconds / 60)} min`;
}

function escapeRegex(text) {
  return String(text || '').replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function sentenceChunks(text) {
  return String(text || '')
    .split(/(?<=[.!?।॥؟۔]['"’”)]*)\s+|(?<=[。！？])|\n+/)
    .map((part) => part.trim())
    .filter(Boolean);
}

function paragraphChunks(text) {
  return String(text || '')
    .split(/\n\s*\n/)
    .map((part) => part.trim())
    .filter(Boolean);
}

// An emoji is one character, not the two or more units it is stored in.
function countCharacters(text) {
  if (typeof Intl.Segmenter !== 'function' || !/[\u{1F000}-\u{1FAFF}\u200d\ufe0f]/u.test(text)) return Array.from(text).length;
  let count = 0;
  for (const { segment } of new Intl.Segmenter(undefined, { granularity: 'grapheme' }).segment(text)) {
    count += /\p{Extended_Pictographic}|\p{Regional_Indicator}/u.test(segment) ? 1 : Array.from(segment).length;
  }
  return count;
}

function countWords(text) {
  let extra = 0;
  const rest = String(text || '').replace(NO_SPACES_RE, (run) => {
    extra += typeof Intl.Segmenter === 'function'
      ? [...new Intl.Segmenter(undefined, { granularity: 'word' }).segment(run)].filter((part) => part.isWordLike).length
      : 1;
    return ' ';
  });
  return extra + (rest.match(WORD_RE) || []).length;
}

function getSelectionText(input) {
  if (!input) return '';
  const start = input.selectionStart ?? 0;
  const end = input.selectionEnd ?? 0;
  if (start === end) return '';
  return input.value.slice(Math.min(start, end), Math.max(start, end));
}

const WordCounter = {
  init() {
    this.inputEl = document.getElementById('wc-input');
    this.targetEl = document.getElementById('wc-target');
    this.findEl = document.getElementById('wc-find');
    this.wordsEl = document.getElementById('wc-words');
    this.charsEl = document.getElementById('wc-chars');
    this.charsNoSpaceEl = document.getElementById('wc-chars-no-space');
    this.sentencesEl = document.getElementById('wc-sentences');
    this.paragraphsEl = document.getElementById('wc-paragraphs');
    this.readingTimeEl = document.getElementById('wc-reading-time');
    this.averageSentenceEl = document.getElementById('wc-average-sentence');
    this.goalLabelEl = document.getElementById('wc-goal-label');
    this.goalFillEl = document.getElementById('wc-goal-fill');
    this.goalMetaEl = document.getElementById('wc-goal-meta');
    this.findCountEl = document.getElementById('wc-find-count');
    this.summaryEl = document.getElementById('wc-summary');
    this.activeLabelEl = document.getElementById('wc-active-label');
    this.selectionLabelEl = document.getElementById('wc-selection-label');
    this.selectionCardEl = document.getElementById('wc-selection-card');
    this.selectedWordsEl = document.getElementById('wc-selected-words');
    this.selectedCharsEl = document.getElementById('wc-selected-chars');
    this.btnCopy = document.getElementById('wc-copy');
    this.btnCopyStats = document.getElementById('wc-copy-stats');
    this.btnClear = document.getElementById('wc-clear');
    this.rafId = 0;
    this.saveTimer = 0;
    this.lastStats = null;
    this.boundKeydown = (event) => this.handleShortcut(event);
    this.boundBeforeUnload = () => this.flushSave();

    if (!this.inputEl) return;

    try {
      const saved = localStorage.getItem(STORAGE_KEY);
      if (saved) this.inputEl.value = saved;
    } catch {}

    this.inputEl.addEventListener('input', () => {
      this.scheduleAnalyze();
      this.scheduleSave();
    });
    this.inputEl.addEventListener('select', () => this.updateSelectionStats());
    this.inputEl.addEventListener('keyup', () => this.updateSelectionStats());
    this.inputEl.addEventListener('mouseup', () => this.updateSelectionStats());
    this.targetEl.addEventListener('input', () => this.scheduleAnalyze());
    this.findEl.addEventListener('input', () => this.scheduleAnalyze());
    document.addEventListener('keydown', this.boundKeydown);
    window.addEventListener('beforeunload', this.boundBeforeUnload);

    this.btnClear.addEventListener('click', () => this.clearText());

    this.btnCopy.addEventListener('click', () => {
      if (!this.inputEl.value) {
        UI.showError('No text to copy.');
        return;
      }
      UI.copyText(this.inputEl.value, 'Text copied.');
    });

    this.btnCopyStats.addEventListener('click', () => {
      UI.copyText(this.statsSummary(), 'Statistics copied.');
    });

    this.analyzeText();
    this.updateSelectionStats();
    window.setTimeout(() => {
      this.inputEl.focus({ preventScroll: true });
    }, 0);
  },

  destroy() {
    document.removeEventListener('keydown', this.boundKeydown);
    window.removeEventListener('beforeunload', this.boundBeforeUnload);
    if (this.rafId) cancelAnimationFrame(this.rafId);
    if (this.saveTimer) clearTimeout(this.saveTimer);
  },

  scheduleAnalyze() {
    if (this.rafId) cancelAnimationFrame(this.rafId);
    this.rafId = requestAnimationFrame(() => {
      this.rafId = 0;
      this.analyzeText();
      this.updateSelectionStats();
    });
  },

  scheduleSave() {
    if (this.saveTimer) clearTimeout(this.saveTimer);
    this.saveTimer = window.setTimeout(() => {
      this.flushSave();
    }, 120);
  },

  flushSave() {
    try {
      localStorage.setItem(STORAGE_KEY, this.inputEl.value || '');
      this.saveFailed = false;
    } catch {
      this.saveFailed = true;
      if (this.activeLabelEl && this.inputEl.value) this.activeLabelEl.textContent = 'Not saved in this browser';
      UI.storageFailed();
    }
  },

  handleShortcut(event) {
    const key = event.key.toLowerCase();
    if ((event.ctrlKey || event.metaKey) && key === 'l') {
      event.preventDefault();
      this.clearText();
    }
  },

  clearText() {
    const before = this.inputEl.value;
    if (before) {
      UI.showUndo('Text cleared.', () => {
        this.inputEl.value = before;
        this.flushSave();
        this.analyzeText();
        this.updateSelectionStats();
      });
    }
    this.inputEl.value = '';
    this.findEl.value = '';
    this.targetEl.value = '';
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {}
    this.analyzeText();
    this.updateSelectionStats();
    this.inputEl.focus();
  },

  getStats() {
    const text = this.inputEl.value || '';
    const wordCount = countWords(text);
    const chars = countCharacters(text);
    const charsNoSpaces = countCharacters(text.replace(/\s/g, ''));
    const sentences = sentenceChunks(text);
    const paragraphs = paragraphChunks(text);
    const averageWordsPerSentence = sentences.length ? (wordCount / sentences.length) : 0;
    const target = Math.max(0, Number(this.targetEl.value) || 0);
    const find = String(this.findEl.value || '').trim();
    const occurrences = find
      ? ((text.match(new RegExp(escapeRegex(find), 'gi')) || []).length)
      : 0;

    return {
      text,
      wordCount,
      chars,
      charsNoSpaces,
      sentenceCount: sentences.length,
      paragraphCount: paragraphs.length,
      readingTime: formatMinutes(wordCount),
      averageWordsPerSentence,
      target,
      progress: target ? Math.min(100, Math.round((wordCount / target) * 100)) : 0,
      occurrences,
      find,
    };
  },

  statsSummary() {
    const stats = this.lastStats || this.getStats();
    return [
      `Words: ${stats.wordCount}`,
      `Characters: ${stats.chars}`,
      `Characters (No Spaces): ${stats.charsNoSpaces}`,
      `Sentences: ${stats.sentenceCount}`,
      `Paragraphs: ${stats.paragraphCount}`,
      `Reading Time: ${stats.readingTime}`,
    ].join('\n');
  },

  analyzeText() {
    const stats = this.getStats();
    this.lastStats = stats;

    this.wordsEl.textContent = formatNumber(stats.wordCount);
    this.charsEl.textContent = formatNumber(stats.chars);
    this.charsNoSpaceEl.textContent = formatNumber(stats.charsNoSpaces);
    this.sentencesEl.textContent = formatNumber(stats.sentenceCount);
    this.paragraphsEl.textContent = formatNumber(stats.paragraphCount);
    this.readingTimeEl.textContent = stats.readingTime;
    this.averageSentenceEl.textContent = stats.averageWordsPerSentence ? stats.averageWordsPerSentence.toFixed(1) : '0';

    this.goalLabelEl.textContent = stats.target ? `${stats.progress}% of ${formatNumber(stats.target)}` : 'No target';
    this.goalFillEl.style.width = `${stats.progress}%`;
    this.goalMetaEl.textContent = stats.target
      ? `${formatNumber(stats.wordCount)} of ${formatNumber(stats.target)} words`
      : 'Set a target to track progress.';
    this.findCountEl.textContent = stats.find
      ? `Found ${formatNumber(stats.occurrences)} times`
      : 'Found 0 times';

    this.activeLabelEl.textContent = !stats.chars ? 'Ready to write' : this.saveFailed ? 'Not saved in this browser' : 'Autosaved locally';
    this.summaryEl.textContent = stats.chars
      ? `${formatNumber(stats.wordCount)} words, ${formatNumber(stats.chars)} characters, ${stats.readingTime} reading time.`
      : 'Start typing or paste your text here...';
  },

  updateSelectionStats() {
    const selectedText = getSelectionText(this.inputEl);
    const selectedChars = countCharacters(selectedText);
    const selectedWords = countWords(selectedText);
    const hasSelection = selectedChars > 0;
    this.selectionCardEl.classList.toggle('hidden', !hasSelection);
    this.selectionLabelEl.textContent = hasSelection
      ? `${formatNumber(selectedWords)} selected words`
      : 'No selection';
    this.selectedWordsEl.textContent = formatNumber(selectedWords);
    this.selectedCharsEl.textContent = formatNumber(selectedChars);
  },
};

export default WordCounter;
