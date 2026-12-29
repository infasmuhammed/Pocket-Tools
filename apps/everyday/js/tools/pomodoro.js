const STORAGE_KEY = 'pt-pomodoro-timer-state';

export const PRESETS = {
  '25-5': { focus: 25, shortBreak: 5, longBreak: 15 },
  '45-15': { focus: 45, shortBreak: 15, longBreak: 30 },
  '50-10': { focus: 50, shortBreak: 10, longBreak: 20 },
  '90-20': { focus: 90, shortBreak: 20, longBreak: 30 },
};

const STATE_LABELS = {
  focus: 'FOCUS',
  shortBreak: 'SHORT BREAK',
  longBreak: 'LONG BREAK',
};

export function clampMinutes(value, min, max) {
  const parsed = Number.parseInt(value, 10);
  if (!Number.isFinite(parsed)) return min;
  return Math.min(max, Math.max(min, parsed));
}

export function formatTime(totalSeconds) {
  const safeSeconds = Math.max(0, Math.round(Number(totalSeconds) || 0));
  const minutes = Math.floor(safeSeconds / 60).toString().padStart(2, '0');
  const seconds = (safeSeconds % 60).toString().padStart(2, '0');
  return `${minutes}:${seconds}`;
}

export function secondsForState(settings, state) {
  if (state === 'shortBreak') return clampMinutes(settings.shortBreak, 1, 90) * 60;
  if (state === 'longBreak') return clampMinutes(settings.longBreak, 1, 120) * 60;
  return clampMinutes(settings.focus, 1, 180) * 60;
}

export function nextStateAfterCompletion(state, completedFocusSessions) {
  if (state === 'focus') {
    return completedFocusSessions > 0 && completedFocusSessions % 4 === 0 ? 'longBreak' : 'shortBreak';
  }
  return 'focus';
}

export function remainingSeconds(deadlineAt, now = Date.now()) {
  return Math.max(0, Math.ceil((Number(deadlineAt) - Number(now)) / 1000));
}

function safeRead() {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? JSON.parse(raw) : null;
  } catch {
    return null;
  }
}

function safeWrite(value) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
  } catch {}
}

// Browsers, iPhones above all, only allow sound that was set up by a press. So
// Start opens the sound, and the end of the timer uses it.
let sound = null;
function openSound() {
  const AudioContextCtor = window.AudioContext || window.webkitAudioContext;
  if (!sound && AudioContextCtor) sound = new AudioContextCtor();
  sound?.resume?.().catch?.(() => {});
}

function beep(enabled) {
  if (!enabled || !sound) return;
  const ctx = sound;
  ctx.resume?.().catch?.(() => {});
  const now = ctx.currentTime;
  [523.25, 659.25, 783.99].forEach((frequency, index) => {
    const oscillator = ctx.createOscillator();
    const gain = ctx.createGain();
    const startAt = now + index * 0.16;
    oscillator.type = 'sine';
    oscillator.frequency.value = frequency;
    gain.gain.setValueAtTime(0.0001, startAt);
    gain.gain.exponentialRampToValueAtTime(0.08, startAt + 0.02);
    gain.gain.exponentialRampToValueAtTime(0.0001, startAt + 0.22);
    oscillator.connect(gain);
    gain.connect(ctx.destination);
    oscillator.start(startAt);
    oscillator.stop(startAt + 0.24);
  });
}

export default {
  timer: null,
  deadlineAt: 0,
  timeLeft: 25 * 60,
  totalSeconds: 25 * 60,
  isRunning: false,
  state: 'focus',
  completedFocusSessions: 0,
  settings: {
    focus: 25,
    shortBreak: 5,
    longBreak: 15,
    sound: true,
  },
  wakeLock: null,

  init() {
    this.destroy();
    this.deadlineAt = 0;
    this.timeLeft = 25 * 60;
    this.totalSeconds = 25 * 60;
    this.isRunning = false;
    this.state = 'focus';
    this.completedFocusSessions = 0;
    this.settings = {
      focus: 25,
      shortBreak: 5,
      longBreak: 15,
      sound: true,
    };

    this.display = document.getElementById('pomo-display');
    this.fullscreenDisplay = document.getElementById('pomo-fullscreen-display');
    this.status = document.getElementById('pomo-status');
    this.fullscreenState = document.getElementById('pomo-fullscreen-state');
    this.progressLabel = document.getElementById('pomo-progress-label');
    this.fullscreenLabel = document.getElementById('pomo-fullscreen-label');
    this.progressBar = document.getElementById('pomo-progress-bar');
    this.stateLabel = document.getElementById('pomo-state-label');
    this.settingsLabel = document.getElementById('pomo-settings-label');
    this.focusEl = document.getElementById('pomo-focus-min');
    this.shortBreakEl = document.getElementById('pomo-short-break-min');
    this.longBreakEl = document.getElementById('pomo-long-break-min');
    this.soundEl = document.getElementById('pomo-sound-enabled');
    this.btnStart = document.getElementById('btn-pomo-start');
    this.btnPause = document.getElementById('btn-pomo-pause');
    this.btnReset = document.getElementById('btn-pomo-reset');
    this.btnFullscreen = document.getElementById('btn-pomo-fullscreen');
    this.fullscreen = document.getElementById('pomo-fullscreen');
    this.btnExitFullscreen = document.getElementById('btn-pomo-exit-fullscreen');
    this.btnFullscreenStart = document.getElementById('btn-pomo-fullscreen-start');
    this.btnFullscreenPause = document.getElementById('btn-pomo-fullscreen-pause');
    this.btnFullscreenReset = document.getElementById('btn-pomo-fullscreen-reset');
    this.presetButtons = Array.from(document.querySelectorAll('[data-pomo-preset]'));

    const saved = safeRead();
    if (saved) this.restore(saved);

    this.syncInputs();
    this.bindEvents();

    if (this.isRunning && this.deadlineAt > Date.now()) {
      this.timer = window.setInterval(() => this.tick(), 250);
      this.requestWakeLock();
    } else if (this.isRunning) {
      this.isRunning = false;
      this.deadlineAt = 0;
      this.timeLeft = 0;
      this.completeCurrentState({ playSound: false });
    }

    this.updateDisplay();
  },

  restore(saved) {
    this.state = ['focus', 'shortBreak', 'longBreak'].includes(saved.state) ? saved.state : 'focus';
    this.completedFocusSessions = Math.max(0, Number.parseInt(saved.completedFocusSessions, 10) || 0);
    this.settings = {
      focus: clampMinutes(saved.settings?.focus ?? 25, 1, 180),
      shortBreak: clampMinutes(saved.settings?.shortBreak ?? 5, 1, 90),
      longBreak: clampMinutes(saved.settings?.longBreak ?? 15, 1, 120),
      sound: saved.settings?.sound !== false,
    };
    this.totalSeconds = secondsForState(this.settings, this.state);
    this.timeLeft = Number.isFinite(saved.timeLeft)
      ? Math.max(0, Math.min(this.totalSeconds, Math.round(saved.timeLeft)))
      : this.totalSeconds;
    this.deadlineAt = Number(saved.deadlineAt) || 0;
    this.isRunning = Boolean(saved.isRunning && this.deadlineAt);
    if (this.isRunning) this.timeLeft = remainingSeconds(this.deadlineAt);
  },

  bindEvents() {
    this.btnStart.addEventListener('click', () => this.start());
    this.btnPause.addEventListener('click', () => this.pause());
    this.btnReset.addEventListener('click', () => this.reset());
    this.btnFullscreen.addEventListener('click', () => this.enterFullscreen());
    this.btnExitFullscreen.addEventListener('click', () => this.exitFullscreen());
    this.btnFullscreenStart.addEventListener('click', () => this.start());
    this.btnFullscreenPause.addEventListener('click', () => this.pause());
    this.btnFullscreenReset.addEventListener('click', () => this.reset());

    this.presetButtons.forEach((button) => {
      button.addEventListener('click', () => this.applyPreset(button.dataset.pomoPreset || '25-5'));
    });

    [this.focusEl, this.shortBreakEl, this.longBreakEl].forEach((input) => {
      input.addEventListener('input', () => this.updateDurations());
      input.addEventListener('change', () => this.syncInputs());
    });

    this.soundEl.addEventListener('change', () => {
      this.settings.sound = this.soundEl.checked;
      this.persist();
    });

    this.visibilityHandler = () => {
      if (this.isRunning) {
        this.tick();
        this.requestWakeLock();
      }
    };
    document.addEventListener('visibilitychange', this.visibilityHandler);

    this.fullscreenChangeHandler = () => {
      if (!document.fullscreenElement && this.isFullscreenActive()) {
        this.exitFullscreen({ skipNativeExit: true });
      }
    };
    document.addEventListener('fullscreenchange', this.fullscreenChangeHandler);

    this.keyHandler = (event) => {
      if (event.key === 'Escape' && this.isFullscreenActive()) this.exitFullscreen();
    };
    document.addEventListener('keydown', this.keyHandler);
  },

  syncInputs() {
    this.focusEl.value = this.settings.focus;
    this.shortBreakEl.value = this.settings.shortBreak;
    this.longBreakEl.value = this.settings.longBreak;
    this.soundEl.checked = this.settings.sound;
    this.updateSettingsLabel();
  },

  updateSettingsLabel() {
    this.settingsLabel.textContent = `${this.settings.focus} / ${this.settings.shortBreak}`;
  },

  applyPreset(key) {
    const preset = PRESETS[key] || PRESETS['25-5'];
    this.settings.focus = preset.focus;
    this.settings.shortBreak = preset.shortBreak;
    this.settings.longBreak = preset.longBreak;
    this.syncInputs();
    if (!this.isRunning) this.reset();
    else this.updateDisplay('Preset saved for the next reset.');
    this.persist();
  },

  updateDurations() {
    // The boxes themselves are only corrected when someone leaves them, or
    // nobody could clear a box and type a new number.
    const minutes = (input, old, max) => (input.value === '' ? old : clampMinutes(input.value, 1, max));
    this.settings.focus = minutes(this.focusEl, this.settings.focus, 180);
    this.settings.shortBreak = minutes(this.shortBreakEl, this.settings.shortBreak, 90);
    this.settings.longBreak = minutes(this.longBreakEl, this.settings.longBreak, 120);
    this.updateSettingsLabel();
    if (!this.isRunning) this.resetCurrentDuration();
    this.updateDisplay();
    this.persist();
  },

  resetCurrentDuration() {
    this.totalSeconds = secondsForState(this.settings, this.state);
    this.timeLeft = this.totalSeconds;
  },

  start() {
    if (this.isRunning) return;
    openSound();
    if (this.timeLeft <= 0) this.resetCurrentDuration();
    this.isRunning = true;
    this.deadlineAt = Date.now() + this.timeLeft * 1000;
    window.clearInterval(this.timer);
    this.timer = window.setInterval(() => this.tick(), 250);
    this.requestWakeLock();
    this.updateDisplay();
    this.persist();
  },

  pause() {
    if (this.isRunning) this.timeLeft = remainingSeconds(this.deadlineAt);
    this.isRunning = false;
    this.deadlineAt = 0;
    window.clearInterval(this.timer);
    this.timer = null;
    this.releaseWakeLock();
    this.updateDisplay();
    this.persist();
  },

  reset() {
    this.pause();
    this.state = 'focus';
    this.completedFocusSessions = 0;
    this.resetCurrentDuration();
    this.updateDisplay();
    this.persist();
  },

  completeCurrentState({ playSound = true } = {}) {
    const completedState = this.state;
    if (completedState === 'focus') this.completedFocusSessions += 1;
    this.state = nextStateAfterCompletion(completedState, this.completedFocusSessions);
    this.resetCurrentDuration();
    if (playSound) beep(this.settings.sound);
    this.updateDisplay(completedState === 'focus' ? 'Focus complete. Start your break.' : 'Break complete. Start focus.');
    this.persist();
  },

  tick() {
    this.timeLeft = remainingSeconds(this.deadlineAt);
    if (this.timeLeft <= 0) {
      window.clearInterval(this.timer);
      this.timer = null;
      this.isRunning = false;
      this.deadlineAt = 0;
      this.releaseWakeLock();
      this.completeCurrentState();
      return;
    }
    this.updateDisplay();
    this.persist();
  },

  updateDisplay(message = '') {
    const progress = this.totalSeconds ? ((this.totalSeconds - this.timeLeft) / this.totalSeconds) * 100 : 0;
    const display = formatTime(this.timeLeft);
    const stateLabel = STATE_LABELS[this.state] || STATE_LABELS.focus;
    const status = message || (this.isRunning
      ? `${Math.max(0, Math.min(100, Math.round(progress)))}% complete`
      : this.timeLeft < this.totalSeconds
        ? 'Paused'
        : 'Ready to start');

    this.display.textContent = display;
    this.fullscreenDisplay.textContent = display;
    this.status.textContent = stateLabel;
    this.fullscreenState.textContent = stateLabel;
    this.stateLabel.textContent = stateLabel;
    this.progressLabel.textContent = status;
    this.fullscreenLabel.textContent = status;
    this.progressBar.style.width = `${Math.max(0, Math.min(100, progress))}%`;
    this.btnStart.textContent = this.timeLeft < this.totalSeconds ? 'Resume' : 'Start';
    this.btnFullscreenStart.textContent = this.btnStart.textContent;
    this.btnPause.disabled = !this.isRunning;
    this.btnFullscreenPause.disabled = !this.isRunning;
  },

  async enterFullscreen() {
    this.fullscreen.classList.remove('hidden');
    this.fullscreen.setAttribute('aria-hidden', 'false');
    document.body.classList.add('pomo-fullscreen-active');
    this.updateDisplay();
    try {
      await this.fullscreen.requestFullscreen?.();
    } catch {}
  },

  async exitFullscreen({ skipNativeExit = false } = {}) {
    this.fullscreen.classList.add('hidden');
    this.fullscreen.setAttribute('aria-hidden', 'true');
    document.body.classList.remove('pomo-fullscreen-active');
    if (!skipNativeExit && document.fullscreenElement) {
      try {
        await document.exitFullscreen();
      } catch {}
    }
  },

  isFullscreenActive() {
    return !this.fullscreen.classList.contains('hidden');
  },

  async requestWakeLock() {
    if (!navigator.wakeLock || document.visibilityState !== 'visible') return;
    try {
      if (!this.wakeLock) {
        this.wakeLock = await navigator.wakeLock.request('screen');
        this.wakeLock.addEventListener('release', () => {
          this.wakeLock = null;
        }, { once: true });
      }
    } catch {}
  },

  releaseWakeLock() {
    if (!this.wakeLock) return;
    this.wakeLock.release().catch(() => {});
    this.wakeLock = null;
  },

  persist() {
    safeWrite({
      state: this.state,
      settings: this.settings,
      timeLeft: this.timeLeft,
      totalSeconds: this.totalSeconds,
      isRunning: this.isRunning,
      deadlineAt: this.deadlineAt,
      completedFocusSessions: this.completedFocusSessions,
    });
  },

  destroy() {
    window.clearInterval(this.timer);
    this.timer = null;
    this.deadlineAt = 0;
    this.isRunning = false;
    this.releaseWakeLock();
    if (this.fullscreen) {
      this.fullscreen.classList.add('hidden');
      this.fullscreen.setAttribute('aria-hidden', 'true');
    }
    document.body.classList.remove('pomo-fullscreen-active');
    if (this.visibilityHandler) {
      document.removeEventListener('visibilitychange', this.visibilityHandler);
      this.visibilityHandler = null;
    }
    if (this.fullscreenChangeHandler) {
      document.removeEventListener('fullscreenchange', this.fullscreenChangeHandler);
      this.fullscreenChangeHandler = null;
    }
    if (this.keyHandler) {
      document.removeEventListener('keydown', this.keyHandler);
      this.keyHandler = null;
    }
  },
};
