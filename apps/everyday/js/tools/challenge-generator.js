import { UI } from '../core/ui.js';

const STORAGE_KEY = 'pt-challenge-generator-state';
const MAX_PARTICIPANTS = 50;
const HISTORY_LIMIT = 20;
const RECENT_CHALLENGE_LIMIT = 12;

const CHALLENGES = [
  { id: 'travel-1', category: 'Travel', difficulty: 'Easy', text: 'Ask a local person for a food recommendation.' },
  { id: 'travel-2', category: 'Travel', difficulty: 'Easy', text: 'Take the funniest group photo nearby.' },
  { id: 'travel-3', category: 'Travel', difficulty: 'Easy', text: 'Take a photo without looking at the screen.' },
  { id: 'travel-4', category: 'Travel', difficulty: 'Easy', text: 'Find the weirdest object nearby and show the group.' },
  { id: 'travel-5', category: 'Travel', difficulty: 'Medium', text: 'Talk only in Malayalam for 10 minutes.' },
  { id: 'travel-6', category: 'Travel', difficulty: 'Medium', text: 'Walk backwards safely for 30 seconds while the group watches.' },
  { id: 'travel-7', category: 'Travel', difficulty: 'Medium', text: 'Take a selfie with a stranger after asking politely.' },
  { id: 'travel-8', category: 'Travel', difficulty: 'Hard', text: 'Ask someone nearby to suggest a hidden place worth visiting.' },
  { id: 'travel-9', category: 'Travel', difficulty: 'Hard', text: 'Record a 20-second travel guide voiceover for this place.' },
  { id: 'travel-10', category: 'Travel', difficulty: 'Extreme', text: 'Let the group choose your pose for the next group photo.' },

  { id: 'friends-1', category: 'Friends', difficulty: 'Easy', text: 'Reveal your most used emoji.' },
  { id: 'friends-2', category: 'Friends', difficulty: 'Easy', text: 'Describe everyone in the group in one word.' },
  { id: 'friends-3', category: 'Friends', difficulty: 'Easy', text: 'Tell a childhood story in one minute.' },
  { id: 'friends-4', category: 'Friends', difficulty: 'Easy', text: 'Show your oldest photo that is safe to show.' },
  { id: 'friends-5', category: 'Friends', difficulty: 'Medium', text: 'Buy tea or snacks for one person chosen by the group.' },
  { id: 'friends-6', category: 'Friends', difficulty: 'Medium', text: 'Give a funny award title to every participant.' },
  { id: 'friends-7', category: 'Friends', difficulty: 'Medium', text: 'Tell the group your funniest travel mistake.' },
  { id: 'friends-8', category: 'Friends', difficulty: 'Hard', text: 'Let the group choose your phone wallpaper for one hour.' },
  { id: 'friends-9', category: 'Friends', difficulty: 'Hard', text: 'Do a dramatic introduction for every person in the group.' },
  { id: 'friends-10', category: 'Friends', difficulty: 'Extreme', text: 'Let the group give you one harmless challenge to do right now.' },

  { id: 'truth-1', category: 'Truth', difficulty: 'Easy', text: 'What is one thing you are secretly proud of?' },
  { id: 'truth-2', category: 'Truth', difficulty: 'Easy', text: 'What is your most embarrassing memory that you can share?' },
  { id: 'truth-3', category: 'Truth', difficulty: 'Easy', text: 'What is something nobody here knows about you?' },
  { id: 'truth-4', category: 'Truth', difficulty: 'Easy', text: 'Who in this group would survive best on a trip?' },
  { id: 'truth-5', category: 'Truth', difficulty: 'Medium', text: 'What is one fear you want to overcome?' },
  { id: 'truth-6', category: 'Truth', difficulty: 'Medium', text: 'What was your first crush story?' },
  { id: 'truth-7', category: 'Truth', difficulty: 'Medium', text: 'What is one habit you want to change?' },
  { id: 'truth-8', category: 'Truth', difficulty: 'Hard', text: 'What is one apology you still owe someone?' },
  { id: 'truth-9', category: 'Truth', difficulty: 'Hard', text: 'What is a dream you have not told many people about?' },
  { id: 'truth-10', category: 'Truth', difficulty: 'Extreme', text: 'Answer one group-approved truth question honestly.' },

  { id: 'dare-1', category: 'Dare', difficulty: 'Easy', text: 'Sing one line from any song.' },
  { id: 'dare-2', category: 'Dare', difficulty: 'Easy', text: 'Act like a movie character for 20 seconds.' },
  { id: 'dare-3', category: 'Dare', difficulty: 'Easy', text: 'Take a funny selfie right now.' },
  { id: 'dare-4', category: 'Dare', difficulty: 'Easy', text: 'Say hello to the group in three different styles.' },
  { id: 'dare-5', category: 'Dare', difficulty: 'Medium', text: 'Dance for 20 seconds.' },
  { id: 'dare-6', category: 'Dare', difficulty: 'Medium', text: 'Call a friend and say hello in a dramatic voice.' },
  { id: 'dare-7', category: 'Dare', difficulty: 'Medium', text: 'Talk like a celebrity until your next turn.' },
  { id: 'dare-8', category: 'Dare', difficulty: 'Hard', text: 'Perform a mini stand-up bit for 30 seconds.' },
  { id: 'dare-9', category: 'Dare', difficulty: 'Hard', text: 'Let the group choose a harmless pose and hold it for 20 seconds.' },
  { id: 'dare-10', category: 'Dare', difficulty: 'Extreme', text: 'Complete a safe challenge chosen by the group.' },
];

const DEFAULT_STATE = {
  groupName: '',
  participants: [],
  mode: 'mixed',
  allowExtreme: false,
  timer: '',
  customText: '',
  history: [],
  currentId: null,
};

const safeStorage = {
  get() {
    try {
      const parsed = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
      return parsed && typeof parsed === 'object' ? { ...DEFAULT_STATE, ...parsed } : { ...DEFAULT_STATE };
    } catch {
      return { ...DEFAULT_STATE };
    }
  },
  set(state) {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      UI.storageFailed();
    }
  },
};

const randomItem = (items) => items[Math.floor(Math.random() * items.length)];
const cleanName = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const nowLabel = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const modeLabel = (mode) => mode.charAt(0).toUpperCase() + mode.slice(1);

const downloadText = (filename, content) => {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/plain;charset=utf-8' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
};

const formatEntry = (entry) => [
  `${entry.person} - ${entry.challenge}`,
  `Category: ${entry.category}`,
  `Difficulty: ${entry.difficulty}`,
  `Status: ${entry.status}`,
  `Generated At: ${entry.generatedAt}`,
].join('\n');

export default {
  init() {
    const els = {
      groupName: document.getElementById('cg-group-name'),
      participantName: document.getElementById('cg-participant-name'),
      addParticipant: document.getElementById('cg-add-participant'),
      shuffle: document.getElementById('cg-shuffle'),
      clearParticipants: document.getElementById('cg-clear-participants'),
      participants: document.getElementById('cg-participants'),
      modeGrid: document.getElementById('cg-mode-grid'),
      modeLabel: document.getElementById('cg-mode-label'),
      allowExtreme: document.getElementById('cg-extreme'),
      timer: document.getElementById('cg-timer'),
      timerLabel: document.getElementById('cg-timer-label'),
      customWrap: document.getElementById('cg-custom-wrap'),
      customList: document.getElementById('cg-custom-list'),
      generatedAt: document.getElementById('cg-generated-at'),
      person: document.getElementById('cg-person'),
      category: document.getElementById('cg-category'),
      difficulty: document.getElementById('cg-difficulty'),
      challengeText: document.getElementById('cg-challenge-text'),
      generate: document.getElementById('cg-generate'),
      spin: document.getElementById('cg-spin'),
      copy: document.getElementById('cg-copy'),
      share: document.getElementById('cg-share'),
      complete: document.getElementById('cg-complete'),
      skip: document.getElementById('cg-skip'),
      save: document.getElementById('cg-save'),
      history: document.getElementById('cg-history'),
      historyCount: document.getElementById('cg-history-count'),
      copyHistory: document.getElementById('cg-copy-history'),
      exportHistory: document.getElementById('cg-export-history'),
      clearHistory: document.getElementById('cg-clear-history'),
      statCompleted: document.getElementById('cg-stat-completed'),
      statSkipped: document.getElementById('cg-stat-skipped'),
      statRate: document.getElementById('cg-stat-rate'),
      statChampion: document.getElementById('cg-stat-champion'),
    };

    let state = safeStorage.get();

    const save = () => safeStorage.set(state);

    const customChallenges = () => state.customText
      .split('\n')
      .map((line, index) => ({ id: `custom-${index}-${line.trim().toLowerCase()}`, category: 'Custom', difficulty: 'Easy', text: line.trim() }))
      .filter((challenge) => challenge.text);

    const challengePool = () => {
      const base = state.mode === 'custom'
        ? customChallenges()
        : CHALLENGES.filter((challenge) => state.mode === 'mixed' || challenge.category.toLowerCase() === state.mode);
      return state.allowExtreme ? base : base.filter((challenge) => challenge.difficulty !== 'Extreme');
    };

    const currentEntry = () => state.history.find((entry) => entry.id === state.currentId) || null;

    const updateStats = () => {
      const completed = state.history.filter((entry) => entry.status === 'Completed').length;
      const skipped = state.history.filter((entry) => entry.status === 'Skipped').length;
      const resolved = completed + skipped + state.history.filter((entry) => entry.status === 'Failed').length;
      const championCounts = new Map();
      state.history.forEach((entry) => {
        if (entry.status === 'Completed') championCounts.set(entry.person, (championCounts.get(entry.person) || 0) + 1);
      });
      const champion = Array.from(championCounts.entries()).sort((a, b) => b[1] - a[1])[0];
      els.statCompleted.textContent = String(completed);
      els.statSkipped.textContent = String(skipped);
      els.statRate.textContent = resolved ? `${Math.round((completed / resolved) * 100)}%` : '0%';
      els.statChampion.textContent = champion ? champion[0] : '-';
    };

    const renderParticipants = () => {
      els.participants.replaceChildren();
      if (!state.participants.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No participants added yet.';
        els.participants.appendChild(empty);
        return;
      }

      state.participants.forEach((name, index) => {
        const row = document.createElement('div');
        row.className = 'challenge-participant-row';
        const number = document.createElement('span');
        number.className = 'challenge-participant-number';
        number.textContent = String(index + 1);
        const input = document.createElement('input');
        input.type = 'text';
        input.value = name;
        input.setAttribute('aria-label', `Participant ${index + 1}`);
        input.addEventListener('change', () => {
          const next = cleanName(input.value);
          if (!next) {
            state.participants.splice(index, 1);
          } else {
            state.participants[index] = next;
          }
          save();
          render();
        });
        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
          state.participants.splice(index, 1);
          save();
          render();
        });
        row.append(number, input, remove);
        els.participants.appendChild(row);
      });
    };

    const renderCurrent = () => {
      const entry = currentEntry();
      if (!entry) {
        els.generatedAt.textContent = 'Not generated yet';
        els.person.textContent = 'Waiting';
        els.category.textContent = '-';
        els.difficulty.textContent = '-';
        els.timerLabel.textContent = state.timer || 'None';
        els.challengeText.textContent = 'Add at least two participants, then generate a challenge.';
        return;
      }

      els.generatedAt.textContent = `Generated at ${entry.generatedAt}`;
      els.person.textContent = entry.person;
      els.category.textContent = entry.category;
      els.difficulty.textContent = entry.difficulty;
      els.timerLabel.textContent = entry.timer || 'None';
      els.challengeText.textContent = entry.challenge;
    };

    const renderHistory = () => {
      els.history.replaceChildren();
      els.historyCount.textContent = `${state.history.length} saved`;
      if (!state.history.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No challenges generated yet.';
        els.history.appendChild(empty);
        return;
      }

      state.history.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'challenge-history-row';
        const meta = document.createElement('div');
        meta.className = 'challenge-history-meta';
        const title = document.createElement('strong');
        title.textContent = `${entry.person} -> ${entry.challenge}`;
        const detail = document.createElement('span');
        detail.textContent = `${entry.category} - ${entry.difficulty} - ${entry.status} - ${entry.generatedAt}`;
        meta.append(title, detail);
        const select = document.createElement('select');
        select.setAttribute('aria-label', 'Challenge status');
        ['Pending', 'Completed', 'Skipped', 'Failed'].forEach((status) => {
          const option = document.createElement('option');
          option.value = status;
          option.textContent = status;
          option.selected = entry.status === status;
          select.appendChild(option);
        });
        select.addEventListener('change', () => {
          entry.status = select.value;
          save();
          render();
        });
        row.append(meta, select);
        els.history.appendChild(row);
      });
    };

    const renderModes = () => {
      els.modeLabel.textContent = modeLabel(state.mode);
      els.customWrap.classList.toggle('hidden', state.mode !== 'custom');
      Array.from(els.modeGrid.querySelectorAll('[data-mode]')).forEach((button) => {
        const active = button.dataset.mode === state.mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    const render = () => {
      els.groupName.value = state.groupName;
      els.allowExtreme.checked = state.allowExtreme;
      els.timer.value = state.timer;
      els.customList.value = state.customText;
      renderParticipants();
      renderModes();
      renderCurrent();
      renderHistory();
      updateStats();
    };

    const addParticipant = () => {
      const name = cleanName(els.participantName.value);
      if (!name) {
        UI.showError('Enter a participant name.');
        return;
      }
      if (state.participants.length >= MAX_PARTICIPANTS) {
        UI.showError('Maximum 50 participants.');
        return;
      }
      if (state.participants.some((entry) => entry.toLowerCase() === name.toLowerCase())) {
        UI.showError('This participant is already added.');
        return;
      }
      state.participants.push(name);
      els.participantName.value = '';
      save();
      render();
    };

    const chooseParticipant = () => {
      if (state.participants.length === 1) return state.participants[0];
      const last = state.history[0]?.person;
      const pool = state.participants.filter((name) => name !== last);
      return randomItem(pool.length ? pool : state.participants);
    };

    const chooseChallenge = () => {
      const pool = challengePool();
      if (!pool.length) return null;
      const recent = new Set(state.history.slice(0, RECENT_CHALLENGE_LIMIT).map((entry) => entry.challengeId));
      const fresh = pool.filter((challenge) => !recent.has(challenge.id));
      return randomItem(fresh.length ? fresh : pool);
    };

    const generate = () => {
      if (state.participants.length < 2) {
        UI.showError('Add at least two participants.');
        return null;
      }
      const challenge = chooseChallenge();
      if (!challenge) {
        UI.showError('Add at least one custom challenge.');
        return null;
      }
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        challengeId: challenge.id,
        person: chooseParticipant(),
        category: challenge.category,
        difficulty: challenge.difficulty,
        challenge: challenge.text,
        timer: state.timer,
        status: 'Pending',
        generatedAt: nowLabel(),
        saved: false,
      };
      state.history.unshift(entry);
      state.history = state.history.slice(0, HISTORY_LIMIT);
      state.currentId = entry.id;
      save();
      render();
      return entry;
    };

    const setCurrentStatus = (status) => {
      const entry = currentEntry();
      if (!entry) {
        UI.showError('Generate a challenge first.');
        return;
      }
      entry.status = status;
      save();
      render();
      UI.showSuccess(`Challenge marked ${status.toLowerCase()}.`);
    };

    const currentText = () => {
      const entry = currentEntry();
      if (!entry) return '';
      const group = state.groupName ? `${state.groupName}\n` : '';
      return `${group}${formatEntry(entry)}`;
    };

    els.addParticipant.addEventListener('click', addParticipant);
    els.participantName.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') addParticipant();
    });
    els.groupName.addEventListener('input', () => {
      state.groupName = els.groupName.value.trim();
      save();
    });
    els.shuffle.addEventListener('click', () => {
      state.participants = state.participants
        .map((name) => ({ name, sort: Math.random() }))
        .sort((a, b) => a.sort - b.sort)
        .map((entry) => entry.name);
      save();
      render();
    });
    els.clearParticipants.addEventListener('click', () => {
      if (!state.participants.length) return UI.showToast('No participants to clear.');
      const before = state.participants;
      UI.showUndo('Participants cleared.', () => { state.participants = before; save(); render(); });
      state.participants = [];
      save();
      render();
    });
    els.modeGrid.addEventListener('click', (event) => {
      const button = event.target.closest('[data-mode]');
      if (!button) return;
      state.mode = button.dataset.mode;
      save();
      render();
    });
    els.allowExtreme.addEventListener('change', () => {
      state.allowExtreme = els.allowExtreme.checked;
      save();
    });
    els.timer.addEventListener('change', () => {
      state.timer = els.timer.value;
      save();
      renderCurrent();
    });
    els.customList.addEventListener('input', () => {
      state.customText = els.customList.value;
      save();
    });
    els.generate.addEventListener('click', generate);
    els.spin.addEventListener('click', () => {
      if (state.participants.length < 2) {
        UI.showError('Add at least two participants.');
        return;
      }
      let ticks = 0;
      els.spin.disabled = true;
      const interval = setInterval(() => {
        els.person.textContent = randomItem(state.participants);
        ticks += 1;
        if (ticks >= 18) {
          clearInterval(interval);
          els.spin.disabled = false;
          generate();
        }
      }, 55);
    });
    els.copy.addEventListener('click', () => {
      const text = currentText();
      if (!text) return UI.showError('Generate a challenge first.');
      return UI.copyText(text, 'Challenge copied.');
    });
    els.share.addEventListener('click', async () => {
      const text = currentText();
      if (!text) return UI.showError('Generate a challenge first.');
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Pocket Challenge', text });
          return;
        } catch {}
      }
      UI.copyText(text, 'Challenge copied for sharing.');
    });
    els.complete.addEventListener('click', () => setCurrentStatus('Completed'));
    els.skip.addEventListener('click', () => setCurrentStatus('Skipped'));
    els.save.addEventListener('click', () => {
      const entry = currentEntry();
      if (!entry) return UI.showError('Generate a challenge first.');
      entry.saved = true;
      save();
      render();
      return UI.showSuccess('Memory saved.');
    });
    els.copyHistory.addEventListener('click', () => {
      if (!state.history.length) return UI.showError('No history to copy.');
      return UI.copyText(state.history.map(formatEntry).join('\n\n'), 'History copied.');
    });
    els.exportHistory.addEventListener('click', () => {
      if (!state.history.length) return UI.showError('No history to export.');
      const title = state.groupName || 'Pocket Challenge';
      downloadText('challenge-history.txt', `${title}\n\n${state.history.map(formatEntry).join('\n\n')}`);
    });
    els.clearHistory.addEventListener('click', () => {
      if (!state.history.length) return UI.showToast('History is already empty.');
      const before = { history: state.history, currentId: state.currentId };
      UI.showUndo('History cleared.', () => { Object.assign(state, before); save(); render(); });
      state.history = [];
      state.currentId = null;
      save();
      render();
    });

    render();
  },
};
