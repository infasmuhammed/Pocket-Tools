import { UI } from '../core/ui.js';

const HISTORY_KEY = 'pt-random-decision-history';
const HISTORY_MAX = 20;

const MODE_META = {
  wheel: { label: 'Wheel Spin', subtitle: 'Most engaging mode for group decisions.' },
  pick: { label: 'Random Pick', subtitle: 'Fast single or multi-person picking.' },
  best3: { label: 'Best of Three', subtitle: 'Great for narrowing big lists quickly.' },
  shuffle: { label: 'Shuffle List', subtitle: 'Reorders the whole list randomly.' },
  elimination: { label: 'Elimination', subtitle: 'Removes one option at a time until one remains.' },
};

const TEMPLATES = {
  food: ['Pizza', 'Burger', 'Mandi', 'Shawarma', 'Fried Rice', 'Biriyani'],
  movie: ['Movie A', 'Movie B', 'Movie C', 'Movie D'],
  weekend: ['Beach', 'Mall', 'Road Trip', 'Stay Home', 'Cafe Hop'],
  travel: ['Beach', 'Mountains', 'City break', 'Lake cabin', 'Road trip'],
  pay: ['Alex', 'Sam', 'Jordan', 'Taylor', 'Riley'],
  'truth-dare': ['Truth', 'Dare', 'Truth', 'Dare', 'Truth'],
};

const SafeStorage = (() => {
  const memory = new Map();
  const getStorage = () => {
    try {
      return window.localStorage || null;
    } catch {
      return null;
    }
  };

  return {
    getItem(key) {
      const storage = getStorage();
      if (storage) {
        try {
          return storage.getItem(key);
        } catch {}
      }
      return memory.has(key) ? memory.get(key) : null;
    },
    setItem(key, value) {
      const storage = getStorage();
      if (storage) {
        try {
          storage.setItem(key, value);
          return true;
        } catch {}
      }
      memory.set(key, value);
      return false;
    },
  };
})();

function randomIndex(max) {
  return Math.floor(Math.random() * max);
}

function shuffle(list) {
  const items = [...list];
  for (let i = items.length - 1; i > 0; i -= 1) {
    const j = randomIndex(i + 1);
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

function getOptions(text) {
  return String(text || '')
    .split('\n')
    .map((value) => value.trim())
    .filter(Boolean);
}

function drawWheel(ctx, canvas, options, rotation = 0) {
  const width = canvas.width;
  const height = canvas.height;
  const cx = width / 2;
  const cy = height / 2;
  const radius = Math.min(width, height) / 2 - 18;
  // Colours come from the shared UI tokens, so the wheel is gray and follows light/dark mode.
  const tokens = getComputedStyle(canvas.closest('.ui-tool') || canvas);
  const token = (name, fallback) => tokens.getPropertyValue(name).trim() || fallback;
  const surface2 = token('--ui-surface-2', '#f5f5f5');
  const surface3 = token('--ui-surface-3', '#ececec');
  const border = token('--ui-border-strong', '#c9c9c9');
  const text = token('--ui-text', '#0a0a0a');
  const muted = token('--ui-muted', '#676767');
  const inverseBg = token('--ui-inverse-bg', '#0a0a0a');
  const inverseText = token('--ui-inverse-text', '#ffffff');
  const font = token('--ui-font', 'system-ui, sans-serif');
  // Alternate two shades; with an odd count, the last slice uses a third so neighbours never match.
  const sliceFill = (index, count) => (count % 2 === 1 && index === count - 1 && count > 1 ? border : index % 2 === 0 ? surface2 : surface3);

  ctx.clearRect(0, 0, width, height);
  ctx.save();
  ctx.translate(cx, cy);
  ctx.rotate(rotation);

  if (!options.length) {
    ctx.beginPath();
    ctx.fillStyle = surface2;
    ctx.strokeStyle = border;
    ctx.lineWidth = 2;
    ctx.arc(0, 0, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
    ctx.fillStyle = muted;
    ctx.font = `700 20px ${font}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText('Add options', 0, 0);
    ctx.restore();
    return;
  }

  const slice = (Math.PI * 2) / options.length;
  options.forEach((option, index) => {
    const start = (index * slice) - (Math.PI / 2);
    const end = start + slice;

    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.arc(0, 0, radius, start, end);
    ctx.closePath();
    ctx.fillStyle = sliceFill(index, options.length);
    ctx.fill();
    ctx.strokeStyle = border;
    ctx.lineWidth = 1.5;
    ctx.stroke();

    ctx.save();
    ctx.rotate(start + slice / 2);
    ctx.textAlign = 'right';
    ctx.fillStyle = text;
    ctx.font = `700 16px ${font}`;
    const label = option.length > 18 ? `${option.slice(0, 18)}…` : option;
    ctx.fillText(label, radius - 20, 0);
    ctx.restore();
  });

  ctx.beginPath();
  ctx.fillStyle = inverseBg;
  ctx.arc(0, 0, radius * 0.14, 0, Math.PI * 2);
  ctx.fill();
  ctx.lineWidth = 3;
  ctx.strokeStyle = inverseText;
  ctx.stroke();
  ctx.restore();
}

function copySummaryText(result, modeLabel) {
  const lines = [
    `Tonight's Choice: ${result.primary}`,
    `Selection Method: ${modeLabel}`,
  ];
  if (result.items.length > 1) lines.push(`Result List: ${result.items.join(', ')}`);
  lines.push('Selected using Pocket Everyday');
  return lines.join('\n');
}

export default {
  init() {
    const els = {
      input: document.getElementById('rd-input'),
      countLabel: document.getElementById('rd-count-label'),
      modeLabel: document.getElementById('rd-mode-label'),
      wheelLabel: document.getElementById('rd-wheel-label'),
      resultMode: document.getElementById('rd-result-mode'),
      resultTitle: document.getElementById('rd-result-title'),
      resultSubtitle: document.getElementById('rd-result-subtitle'),
      resultBadge: document.getElementById('rd-result-badge'),
      primaryResult: document.getElementById('rd-primary-result'),
      resultList: document.getElementById('rd-result-list'),
      progress: document.getElementById('rd-progress'),
      pickCount: document.getElementById('rd-pick-count'),
      spinSpeed: document.getElementById('rd-spin-speed'),
      eliminationDelay: document.getElementById('rd-elimination-delay'),
      statOptions: document.getElementById('rd-stat-options'),
      statSelected: document.getElementById('rd-stat-selected'),
      statMode: document.getElementById('rd-stat-mode'),
      statHistory: document.getElementById('rd-stat-history'),
      historyList: document.getElementById('rd-history-list'),
      generate: document.getElementById('btn-rd-generate'),
      reset: document.getElementById('btn-rd-reset'),
      copyResult: document.getElementById('btn-rd-copy-result'),
      copySummary: document.getElementById('btn-rd-copy-summary'),
      share: document.getElementById('btn-rd-share'),
      copyHistory: document.getElementById('btn-rd-copy-history'),
      clearHistory: document.getElementById('btn-rd-clear-history'),
      canvas: document.getElementById('rd-wheel-canvas'),
    };

    const ctx = els.canvas.getContext('2d');
    const modeButtons = Array.from(document.querySelectorAll('[data-rd-mode]'));
    const templateButtons = Array.from(document.querySelectorAll('[data-rd-template]'));

    let currentMode = 'pick';
    let currentOptions = [];
    let currentRotation = 0;
    let isRunning = false;
    let latestResult = null;

    function loadHistory() {
      try {
        const raw = JSON.parse(SafeStorage.getItem(HISTORY_KEY) || '[]');
        return Array.isArray(raw) ? raw : [];
      } catch {
        return [];
      }
    }

    function saveHistory(history) {
      if (!SafeStorage.setItem(HISTORY_KEY, JSON.stringify(history.slice(0, HISTORY_MAX)))) UI.storageFailed();
    }

    function updateCounts() {
      currentOptions = getOptions(els.input.value);
      const count = currentOptions.length;
      els.countLabel.textContent = `${count} option${count === 1 ? '' : 's'}`;
      els.statOptions.textContent = String(count);
      drawWheel(ctx, els.canvas, currentOptions, currentRotation);
    }

    function setMode(nextMode) {
      currentMode = nextMode;
      const meta = MODE_META[nextMode];
      modeButtons.forEach((button) => button.classList.toggle('is-active', button.dataset.rdMode === nextMode));
      els.modeLabel.textContent = meta.label;
      els.wheelLabel.textContent = meta.subtitle;
      els.resultMode.textContent = meta.label;
      els.statMode.textContent = meta.label;
      els.generate.textContent = nextMode === 'pick' ? 'Pick Random' : 'Generate Result';
    }

    function setButtonsEnabled(enabled) {
      els.copyResult.disabled = !enabled;
      els.copySummary.disabled = !enabled;
      els.share.disabled = !enabled;
    }

    function renderResult(result) {
      latestResult = result;
      els.primaryResult.textContent = result.primary || '-';
      els.resultBadge.textContent = result.badge;
      els.resultTitle.textContent = result.primary || 'No result yet';
      els.resultSubtitle.textContent = result.subtitle;
      els.statSelected.textContent = result.primary || '-';
      els.resultList.innerHTML = '';
      result.items.forEach((item, index) => {
        const chip = document.createElement('div');
        chip.className = 'random-decision-result-chip';
        chip.textContent = result.items.length > 1 ? `${index + 1}. ${item}` : item;
        els.resultList.appendChild(chip);
      });
      setButtonsEnabled(Boolean(result.primary));
    }

    function renderHistory() {
      const history = loadHistory();
      els.statHistory.textContent = String(history.length);
      els.historyList.innerHTML = '';

      if (!history.length) {
        const empty = document.createElement('div');
        empty.className = 'random-decision-history-row';
        empty.textContent = 'No decisions saved yet.';
        els.historyList.appendChild(empty);
        return;
      }

      history.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'random-decision-history-row';

        const meta = document.createElement('div');
        meta.className = 'random-decision-history-meta';

        const strong = document.createElement('strong');
        strong.textContent = entry.primary;

        const span = document.createElement('span');
        span.textContent = `${entry.mode} • ${entry.time}`;

        meta.append(strong, span);

        const details = document.createElement('div');
        details.className = 'random-decision-history-payload';
        details.textContent = entry.items.join(', ');

        row.append(meta, details);
        els.historyList.appendChild(row);
      });
    }

    function pushHistory(result) {
      const history = loadHistory();
      history.unshift({
        primary: result.primary,
        items: result.items,
        mode: MODE_META[currentMode].label,
        time: new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' }),
      });
      saveHistory(history);
      renderHistory();
    }

    function validateOptions() {
      updateCounts();
      if (currentOptions.length < 2) {
        throw new Error('Enter at least two options.');
      }
      return currentOptions;
    }

    function stopRun() {
      isRunning = false;
      UI.setLoading(els.generate, false, currentMode === 'pick' ? 'Pick Random' : 'Generate Result');
    }

    async function animateWheel(options) {
      const speedMap = { slow: 4800, normal: 3400, fast: 2400 };
      const duration = speedMap[els.spinSpeed.value] || 3400;
      const winnerIndex = randomIndex(options.length);
      const slice = (Math.PI * 2) / options.length;
      const targetCenter = -((winnerIndex * slice) + (slice / 2));
      const extraTurns = (Math.PI * 2) * (4 + randomIndex(3));
      const finalRotation = currentRotation + extraTurns + targetCenter;
      const startRotation = currentRotation;
      const startTime = performance.now();

      return new Promise((resolve) => {
        function frame(now) {
          const elapsed = now - startTime;
          const progress = Math.min(1, elapsed / duration);
          const eased = 1 - Math.pow(1 - progress, 4);
          currentRotation = startRotation + ((finalRotation - startRotation) * eased);
          drawWheel(ctx, els.canvas, options, currentRotation);
          els.progress.textContent = `Spinning… ${options[winnerIndex]}`;

          if (progress < 1) {
            requestAnimationFrame(frame);
            return;
          }

          currentRotation = finalRotation % (Math.PI * 2);
          drawWheel(ctx, els.canvas, options, currentRotation);
          resolve(options[winnerIndex]);
        }

        requestAnimationFrame(frame);
      });
    }

    async function runElimination(options) {
      const pool = [...options];
      const removed = [];
      const delay = Number(els.eliminationDelay.value) || 550;

      while (pool.length > 1 && isRunning) {
        const index = randomIndex(pool.length);
        const removedItem = pool.splice(index, 1)[0];
        removed.push(removedItem);
        els.progress.textContent = `Eliminated: ${removedItem} • ${pool.length} left`;
        drawWheel(ctx, els.canvas, pool, currentRotation);
        await new Promise((resolve) => window.setTimeout(resolve, delay));
      }

      return {
        winner: pool[0],
        removed,
      };
    }

    async function generate() {
      if (isRunning) return;

      let options;
      try {
        options = validateOptions();
      } catch (error) {
        UI.showError(error.message);
        return;
      }

      isRunning = true;
      UI.setLoading(els.generate, true, currentMode === 'pick' ? 'Pick Random' : 'Generate Result');
      els.progress.textContent = 'Deciding…';

      try {
        if (currentMode === 'wheel') {
          const winner = await animateWheel(options);
          const result = {
            primary: winner,
            items: [winner],
            badge: 'Wheel winner',
            subtitle: 'The wheel made the final call.',
          };
          renderResult(result);
          pushHistory(result);
          UI.showSuccess('Decision made.');
        } else if (currentMode === 'pick') {
          const count = Math.max(1, Math.min(options.length, Number(els.pickCount.value) || 1));
          const picked = shuffle(options).slice(0, count);
          const result = {
            primary: picked[0],
            items: picked,
            badge: count > 1 ? `${count} random picks` : 'Random winner',
            subtitle: count > 1 ? 'Multiple picks selected fairly.' : 'Random pick completed instantly.',
          };
          renderResult(result);
          pushHistory(result);
          els.progress.textContent = count > 1 ? `Picked ${count} options.` : `Picked ${picked[0]}.`;
          UI.showSuccess('Decision made.');
        } else if (currentMode === 'best3') {
          const finalists = shuffle(options).slice(0, Math.min(3, options.length));
          const result = {
            primary: finalists[0],
            items: finalists,
            badge: 'Top 3 finalists',
            subtitle: 'Use these three finalists to make the final call.',
          };
          renderResult(result);
          pushHistory(result);
          els.progress.textContent = 'Best of three finalists selected.';
          UI.showSuccess('Finalists ready.');
        } else if (currentMode === 'shuffle') {
          const shuffled = shuffle(options);
          const result = {
            primary: shuffled[0],
            items: shuffled,
            badge: 'Shuffled list',
            subtitle: 'The full list has been reordered randomly.',
          };
          renderResult(result);
          pushHistory(result);
          els.progress.textContent = 'List shuffled.';
          UI.showSuccess('List shuffled.');
        } else if (currentMode === 'elimination') {
          const { winner, removed } = await runElimination(options);
          const ordered = [winner, ...removed.reverse()];
          const result = {
            primary: winner,
            items: ordered,
            badge: 'Elimination winner',
            subtitle: 'One option survived the full elimination round.',
          };
          renderResult(result);
          pushHistory(result);
          els.progress.textContent = `Winner after elimination: ${winner}`;
          UI.showSuccess('Elimination complete.');
        }
      } catch (error) {
        UI.showError(error.message || 'Could not make a decision.');
      } finally {
        stopRun();
      }
    }

    function resetTool() {
      if (isRunning) return;
      els.input.value = '';
      els.pickCount.value = '1';
      els.spinSpeed.value = 'normal';
      els.eliminationDelay.value = '550';
      currentRotation = 0;
      latestResult = null;
      setMode('pick');
      updateCounts();
      renderResult({
        primary: '-',
        items: [],
        badge: 'No result yet',
        subtitle: 'Add options and pick one at random.',
      });
      els.progress.textContent = 'Ready when you are.';
      setButtonsEnabled(false);
    }

    function applyTemplate(name) {
      const values = TEMPLATES[name];
      if (!values) return;
      els.input.value = values.join('\n');
      if (name === 'pay') els.pickCount.value = '1';
      updateCounts();
    }

    function historyText() {
      return loadHistory()
        .map((entry, index) => `${index + 1}. ${entry.primary} • ${entry.mode} • ${entry.time} • ${entry.items.join(', ')}`)
        .join('\n');
    }

    els.input.addEventListener('input', updateCounts);
    els.generate.addEventListener('click', generate);
    els.reset.addEventListener('click', resetTool);

    modeButtons.forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.rdMode || 'wheel'));
    });

    templateButtons.forEach((button) => {
      button.addEventListener('click', () => applyTemplate(button.dataset.rdTemplate));
    });

    els.copyResult.addEventListener('click', () => {
      if (!latestResult) return UI.showError('Generate a result first.');
      UI.copyText(latestResult.primary, 'Result copied.');
    });

    els.copySummary.addEventListener('click', () => {
      if (!latestResult) return UI.showError('Generate a result first.');
      UI.copyText(copySummaryText(latestResult, MODE_META[currentMode].label), 'Decision summary copied.');
    });

    els.share.addEventListener('click', async () => {
      if (!latestResult) return UI.showError('Generate a result first.');
      const text = copySummaryText(latestResult, MODE_META[currentMode].label);
      if (!navigator.share) {
        await UI.copyText(text, 'Share text copied.');
        return;
      }
      try {
        await navigator.share({
          title: 'Random Decision',
          text,
        });
      } catch (error) {
        if (error?.name !== 'AbortError') UI.showError('Could not share the result.');
      }
    });

    els.copyHistory.addEventListener('click', () => {
      const text = historyText();
      if (!text) return UI.showError('No history to copy yet.');
      UI.copyText(text, 'History copied.');
    });

    els.clearHistory.addEventListener('click', () => {
      const before = loadHistory();
      if (!before.length) return UI.showToast('History is already empty.');
      saveHistory([]);
      renderHistory();
      UI.showUndo('History cleared.', () => { saveHistory(before); renderHistory(); });
    });

    setMode('pick');
    renderResult({
      primary: '-',
      items: [],
      badge: 'No result yet',
      subtitle: 'Add options and pick one at random.',
    });
    updateCounts();
    renderHistory();
    setButtonsEnabled(false);
  },
};
