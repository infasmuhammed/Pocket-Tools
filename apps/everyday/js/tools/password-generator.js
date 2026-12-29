const UPPER = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
const LOWER = 'abcdefghijklmnopqrstuvwxyz';
const NUMBERS = '0123456789';
const SYMBOLS = '!@#$%^&*()_+-=,.?:;~|';
const SIMILAR = 'O0Il1';
const MIN_LENGTH = 8;
const MAX_LENGTH = 128;

const PASSPHRASE_LEFT = [
  'able', 'amber', 'apple', 'atlas', 'autumn', 'baker', 'beach', 'bright',
  'brisk', 'cabin', 'calm', 'cedar', 'cinder', 'civic', 'clear', 'cloud',
  'cobalt', 'copper', 'coral', 'crisp', 'daily', 'delta', 'ember', 'equal',
  'fable', 'field', 'forest', 'future', 'gentle', 'glad', 'golden', 'harbor',
  'hazel', 'honest', 'indigo', 'ivory', 'jolly', 'kind', 'lagoon', 'lively',
  'lotus', 'lunar', 'maple', 'meadow', 'modern', 'morning', 'north', 'novel',
  'ocean', 'olive', 'opal', 'orbit', 'pearl', 'pepper', 'pixel', 'quiet',
  'rapid', 'river', 'royal', 'silver', 'solar', 'steady', 'summer', 'velvet',
];

const PASSPHRASE_RIGHT = [
  'anchor', 'artist', 'beacon', 'bridge', 'canvas', 'castle', 'circle', 'comet',
  'craft', 'dawn', 'dream', 'feather', 'flame', 'garden', 'glimmer', 'harvest',
  'haven', 'horizon', 'island', 'lantern', 'leaf', 'marble', 'market', 'memory',
  'mirror', 'motion', 'mountain', 'notebook', 'oasis', 'paper', 'planet', 'pocket',
  'prairie', 'quartz', 'ribbon', 'rocket', 'saffron', 'signal', 'skyline', 'spark',
  'spring', 'station', 'stone', 'studio', 'summit', 'temple', 'thunder', 'timber',
  'travel', 'valley', 'velvet', 'violet', 'voyage', 'water', 'window', 'winter',
  'wonder', 'zephyr', 'harbor', 'meadow', 'orbit', 'river', 'forest', 'field',
];

export const PRESETS = {
  simple: {
    label: 'Simple preset',
    mode: 'password',
    length: 12,
    upper: true,
    lower: true,
    numbers: true,
    symbols: false,
    similar: true,
  },
  strong: {
    label: 'Strong preset',
    mode: 'password',
    length: 16,
    upper: true,
    lower: true,
    numbers: true,
    symbols: true,
    similar: true,
  },
  maximum: {
    label: 'Maximum preset',
    mode: 'password',
    length: 32,
    upper: true,
    lower: true,
    numbers: true,
    symbols: true,
    similar: true,
  },
};

function secureCrypto(cryptoApi = globalThis.crypto) {
  if (!cryptoApi?.getRandomValues) {
    throw new Error('Secure random generation is unavailable in this browser.');
  }
  return cryptoApi;
}

export function cryptoRandomInt(maxExclusive, cryptoApi = globalThis.crypto) {
  secureCrypto(cryptoApi);
  if (!Number.isSafeInteger(maxExclusive) || maxExclusive < 1 || maxExclusive > 0x100000000) {
    throw new Error('Secure random range is invalid.');
  }

  const range = 0x100000000;
  const limit = range - (range % maxExclusive);
  const buffer = new Uint32Array(1);

  while (true) {
    cryptoApi.getRandomValues(buffer);
    if (buffer[0] < limit) return buffer[0] % maxExclusive;
  }
}

export function clampLength(value) {
  const parsed = Number(value);
  if (!Number.isFinite(parsed)) return 16;
  return Math.min(MAX_LENGTH, Math.max(MIN_LENGTH, Math.floor(parsed)));
}

function withoutSimilar(chars, excludeSimilar) {
  if (!excludeSimilar) return chars;
  return [...chars].filter((char) => !SIMILAR.includes(char)).join('');
}

export function buildCharacterPool(options = {}) {
  const sets = [];
  const excludeSimilar = !!options.similar;
  const candidates = [
    { enabled: options.upper !== false, chars: withoutSimilar(UPPER, excludeSimilar) },
    { enabled: options.lower !== false, chars: withoutSimilar(LOWER, excludeSimilar) },
    { enabled: !!options.numbers, chars: withoutSimilar(NUMBERS, excludeSimilar) },
    { enabled: !!options.symbols, chars: SYMBOLS },
  ];

  candidates.forEach((candidate) => {
    if (candidate.enabled && candidate.chars) sets.push(candidate.chars);
  });

  if (!sets.length) {
    throw new Error('Select at least one character type.');
  }

  const pool = sets.join('');
  if (!pool.length) {
    throw new Error('The selected character set is empty.');
  }

  return { pool, sets, diversity: sets.length };
}

export function entropyBits(length, poolSize) {
  if (!length || !poolSize) return 0;
  return Math.round(length * Math.log2(poolSize));
}

function shuffle(chars, cryptoApi) {
  const copy = [...chars];
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const swapIndex = cryptoRandomInt(index + 1, cryptoApi);
    [copy[index], copy[swapIndex]] = [copy[swapIndex], copy[index]];
  }
  return copy;
}

export function generatePassword(options = {}, cryptoApi = globalThis.crypto) {
  secureCrypto(cryptoApi);
  const length = clampLength(options.length);
  const { pool, sets, diversity } = buildCharacterPool(options);
  const chars = [];

  sets.forEach((set) => {
    chars.push(set[cryptoRandomInt(set.length, cryptoApi)]);
  });

  while (chars.length < length) {
    chars.push(pool[cryptoRandomInt(pool.length, cryptoApi)]);
  }

  const value = shuffle(chars, cryptoApi).slice(0, length).join('');
  return {
    value,
    length,
    diversity,
    entropy: entropyBits(length, pool.length),
  };
}

export function generatePassphrase(options = {}, cryptoApi = globalThis.crypto) {
  secureCrypto(cryptoApi);
  const wordCount = Math.min(7, Math.max(4, Number(options.wordCount) || 5));
  const separator = ['-', ' ', '_'].includes(options.separator) ? options.separator : '-';
  const words = [];

  for (let index = 0; index < wordCount; index += 1) {
    const left = PASSPHRASE_LEFT[cryptoRandomInt(PASSPHRASE_LEFT.length, cryptoApi)];
    const right = PASSPHRASE_RIGHT[cryptoRandomInt(PASSPHRASE_RIGHT.length, cryptoApi)];
    words.push(`${left}${right}`);
  }

  return {
    value: words.join(separator),
    length: words.length,
    diversity: 2,
    entropy: entropyBits(wordCount, PASSPHRASE_LEFT.length * PASSPHRASE_RIGHT.length),
  };
}

export function estimateStrength(value, entropy = 0, diversity = 1) {
  const length = value.length;
  let score = 0;

  if (length >= 10) score += 1;
  if (length >= 14) score += 1;
  if (length >= 20) score += 1;
  if (diversity >= 3) score += 1;
  if (diversity >= 4) score += 1;
  if (entropy >= 50) score += 1;
  if (entropy >= 80) score += 1;
  if (entropy >= 120) score += 1;

  if (score <= 2) return { label: 'Weak', width: 24 };
  if (score <= 4) return { label: 'Fair', width: 48 };
  if (score <= 6) return { label: 'Strong', width: 76 };
  return { label: 'Excellent', width: 100 };
}

function visibleText(value, hidden) {
  return hidden ? '•'.repeat(Math.min(value.length, 40)) : value;
}

function copyWithSelection(text) {
  const textarea = document.createElement('textarea');
  textarea.value = text;
  textarea.setAttribute('readonly', '');
  textarea.style.position = 'fixed';
  textarea.style.top = '0';
  textarea.style.left = '0';
  textarea.style.opacity = '0';
  document.body.appendChild(textarea);
  window.focus?.();
  textarea.focus({ preventScroll: true });
  textarea.select();
  textarea.setSelectionRange(0, text.length);
  const copied = document.execCommand?.('copy') || false;
  textarea.remove();
  return copied;
}

async function copyToClipboard(text) {
  if (copyWithSelection(text)) return;

  if (navigator.clipboard?.writeText) {
    await navigator.clipboard.writeText(text);
    return;
  }

  throw new Error('Copy failed. Select the password and copy it manually.');
}

export default {
  init() {
    const els = {
      output: document.getElementById('pg-output'),
      outputLabel: document.getElementById('pg-output-label'),
      entropy: document.getElementById('pg-entropy'),
      strengthLabel: document.getElementById('pg-strength-label'),
      strengthBar: document.getElementById('pg-strength-bar'),
      copyConfirm: document.getElementById('pg-copy-confirm'),
      presetLabel: document.getElementById('pg-preset-label'),
      status: document.getElementById('pg-status'),
      length: document.getElementById('pg-length'),
      passphraseMode: document.getElementById('pg-passphrase-mode'),
      characterOptions: document.getElementById('pg-character-options'),
      passphrasePanel: document.getElementById('pg-passphrase-panel'),
      upper: document.getElementById('pg-upper'),
      lower: document.getElementById('pg-lower'),
      numbers: document.getElementById('pg-numbers'),
      symbols: document.getElementById('pg-symbols'),
      similar: document.getElementById('pg-similar'),
      wordCount: document.getElementById('pg-word-count'),
      separator: document.getElementById('pg-separator'),
      generate: document.getElementById('btn-pg-generate'),
      copy: document.getElementById('btn-pg-copy'),
      regenerate: document.getElementById('btn-pg-regenerate'),
      toggle: document.getElementById('btn-pg-toggle'),
    };

    let hidden = false;
    let lastValue = '';
    let copyTimer = null;

    function setStatus(message, isError = false) {
      els.status.textContent = message;
      els.status.classList.toggle('is-error', isError);
    }

    function selectedOptions() {
      return {
        length: els.length.value,
        upper: els.upper.checked,
        lower: els.lower.checked,
        numbers: els.numbers.checked,
        symbols: els.symbols.checked,
        similar: els.similar.checked,
      };
    }

    function updateModeUI() {
      const passphrase = els.passphraseMode.checked;
      els.outputLabel.textContent = passphrase ? 'Generated Passphrase' : 'Generated Password';
      els.characterOptions.classList.toggle('hidden', passphrase);
      els.passphrasePanel.classList.toggle('hidden', !passphrase);
      els.length.disabled = passphrase;
      els.presetLabel.textContent = passphrase ? 'Passphrase mode' : els.presetLabel.textContent;
    }

    function updateResult(result, mode) {
      lastValue = result.value;
      const strength = estimateStrength(result.value, result.entropy, result.diversity);
      els.output.textContent = visibleText(result.value, hidden);
      els.entropy.textContent = `${strength.label} · ${result.entropy} bits`;
      els.strengthLabel.textContent = strength.label;
      els.strengthBar.style.width = `${strength.width}%`;
      els.copy.disabled = false;
      els.toggle.disabled = false;
      setStatus(mode === 'passphrase'
        ? 'Passphrase generated locally with Web Crypto randomness.'
        : 'Password generated locally with Web Crypto randomness.');
    }

    function generateValue() {
      try {
        clearTimeout(copyTimer);
        els.copyConfirm.textContent = '';
        updateModeUI();
        if (els.passphraseMode.checked) {
          const result = generatePassphrase({
            wordCount: els.wordCount.value,
            separator: els.separator.value,
          });
          updateResult(result, 'passphrase');
          return;
        }

        const result = generatePassword(selectedOptions());
        updateResult(result, 'password');
      } catch (error) {
        lastValue = '';
        els.output.textContent = 'Adjust settings';
        els.entropy.textContent = 'Generation blocked';
        els.strengthLabel.textContent = 'Needs input';
        els.strengthBar.style.width = '0%';
        els.copy.disabled = true;
        els.toggle.disabled = true;
        setStatus(error.message, true);
      }
    }

    function applyPreset(name) {
      const preset = PRESETS[name];
      if (!preset) return;

      els.passphraseMode.checked = false;
      els.length.value = String(preset.length);
      els.upper.checked = preset.upper;
      els.lower.checked = preset.lower;
      els.numbers.checked = preset.numbers;
      els.symbols.checked = preset.symbols;
      els.similar.checked = preset.similar;
      els.presetLabel.textContent = preset.label;

      document.querySelectorAll('[data-pg-preset]').forEach((button) => {
        button.classList.toggle('is-active', button.dataset.pgPreset === name);
      });

      generateValue();
    }

    document.querySelectorAll('[data-pg-preset]').forEach((button) => {
      button.addEventListener('click', () => applyPreset(button.dataset.pgPreset));
    });

    [
      els.length,
      els.passphraseMode,
      els.upper,
      els.lower,
      els.numbers,
      els.symbols,
      els.similar,
      els.wordCount,
      els.separator,
    ].forEach((input) => input.addEventListener('input', () => {
      if (!els.passphraseMode.checked) els.presetLabel.textContent = 'Custom settings';
      generateValue();
    }));

    // Corrected when someone leaves the box, not while they type.
    els.length.addEventListener('change', () => { els.length.value = String(clampLength(els.length.value)); });

    els.generate.addEventListener('click', generateValue);
    els.regenerate.addEventListener('click', generateValue);

    els.copy.addEventListener('click', async () => {
      if (!lastValue) {
        setStatus('Generate a password first.', true);
        return;
      }

      try {
        await copyToClipboard(lastValue);
        els.copyConfirm.textContent = '✓ Copied';
        els.copy.textContent = '✓ Copied';
        setStatus(els.passphraseMode.checked ? 'Passphrase copied to clipboard.' : 'Password copied to clipboard.');
        clearTimeout(copyTimer);
        copyTimer = setTimeout(() => {
          els.copyConfirm.textContent = '';
          els.copy.textContent = 'Copy';
        }, 1400);
      } catch (error) {
        setStatus(error.message, true);
      }
    });

    els.toggle.addEventListener('click', () => {
      hidden = !hidden;
      els.toggle.textContent = hidden ? 'Show' : 'Hide';
      els.toggle.setAttribute('aria-pressed', hidden ? 'true' : 'false');
      els.output.textContent = visibleText(lastValue, hidden);
    });

    updateModeUI();
    generateValue();
  },
};
