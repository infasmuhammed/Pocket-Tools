import { UI } from '../core/ui.js';

const STORAGE_KEY = 'pt-team-generator-state';
const MAX_MEMBERS = 100;
const HISTORY_LIMIT = 20;

const DEFAULT_NAMES = Array.from({ length: 10 }, (_, index) => `Team ${String.fromCharCode(65 + index)}`);
const COLOR_NAMES = ['Red Team', 'Blue Team', 'Green Team', 'Yellow Team', 'Black Team', 'White Team', 'Orange Team', 'Purple Team', 'Pink Team', 'Silver Team'];
const FUN_NAMES = ['Dragons', 'Titans', 'Warriors', 'Hunters', 'Rangers', 'Strikers', 'Blazers', 'Raiders', 'Falcons', 'Legends'];

const DEFAULT_STATE = {
  members: [],
  mode: 'equal',
  teamCount: 2,
  teamSize: 4,
  nameMode: 'default',
  travelMode: 'Team',
  captainMode: false,
  lockMode: 'none',
  lockA: '',
  lockB: '',
  history: [],
  currentId: null,
  selectedPerson: '',
  selectedAt: '',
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

const clamp = (value, min, max) => Math.max(min, Math.min(max, Number(value) || min));
const cleanName = (value) => String(value || '').trim().replace(/\s+/g, ' ');
const nowLabel = () => new Date().toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
const randomItem = (items) => items[Math.floor(Math.random() * items.length)];

const shuffle = (items) => items
  .map((item) => ({ item, sort: Math.random() }))
  .sort((a, b) => a.sort - b.sort)
  .map((entry) => entry.item);

const splitNames = (value) => String(value || '')
  .split(/[\n,;]+/)
  .map(cleanName)
  .filter(Boolean);

const uniqueNames = (names) => {
  const seen = new Set();
  const result = [];
  names.forEach((name) => {
    const key = name.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    result.push(name);
  });
  return result;
};

const modeLabel = (mode) => ({
  equal: 'Equal Teams',
  count: 'Team Count',
  size: 'Team Size',
  travel: 'Travel Mode',
}[mode] || 'Equal Teams');

const lockLabel = (mode) => ({
  none: 'No lock',
  together: 'Keep Together',
  separate: 'Keep Separate',
}[mode] || 'No lock');

const teamNamesFor = (count, nameMode, travelMode) => {
  if (travelMode && travelMode !== 'Team') {
    return Array.from({ length: count }, (_, index) => `${travelMode} ${index + 1}`);
  }

  if (nameMode === 'colors') return COLOR_NAMES.slice(0, count);
  if (nameMode === 'fun') return FUN_NAMES.slice(0, count);
  if (nameMode === 'random') return shuffle([...COLOR_NAMES, ...FUN_NAMES, ...DEFAULT_NAMES]).slice(0, count);
  return DEFAULT_NAMES.slice(0, count);
};

const teamsToText = (entry) => [
  'Team Generator',
  '',
  ...entry.teams.flatMap((team) => [
    team.captain ? `${team.name} - Captain: ${team.captain}` : team.name,
    ...team.members.map((member) => `- ${member}`),
    '',
  ]),
  `Created: ${entry.createdAt}`,
  'Generated using Pocket Everyday.',
].join('\n').trim();

export default {
  init() {
    const els = {
      memberName: document.getElementById('tg-member-name'),
      addMember: document.getElementById('tg-add-member'),
      importClipboard: document.getElementById('tg-import-clipboard'),
      pasteNames: document.getElementById('tg-paste-names'),
      addPasted: document.getElementById('tg-add-pasted'),
      shuffle: document.getElementById('tg-shuffle'),
      clearMembers: document.getElementById('tg-clear-members'),
      members: document.getElementById('tg-members'),
      modeGrid: document.getElementById('tg-mode-grid'),
      modeLabel: document.getElementById('tg-mode-label'),
      teamCount: document.getElementById('tg-team-count'),
      teamSize: document.getElementById('tg-team-size'),
      nameMode: document.getElementById('tg-name-mode'),
      travelMode: document.getElementById('tg-travel-mode'),
      captains: document.getElementById('tg-captains'),
      lockMode: document.getElementById('tg-lock-mode'),
      lockA: document.getElementById('tg-lock-a'),
      lockB: document.getElementById('tg-lock-b'),
      lockLabel: document.getElementById('tg-lock-label'),
      generatedAt: document.getElementById('tg-generated-at'),
      results: document.getElementById('tg-results'),
      generate: document.getElementById('tg-generate'),
      reroll: document.getElementById('tg-reroll'),
      copy: document.getElementById('tg-copy'),
      share: document.getElementById('tg-share'),
      selectedPerson: document.getElementById('tg-selected-person'),
      selectorTime: document.getElementById('tg-selector-time'),
      selectOne: document.getElementById('tg-select-one'),
      spin: document.getElementById('tg-spin'),
      statMembers: document.getElementById('tg-stat-members'),
      statTeams: document.getElementById('tg-stat-teams'),
      statSize: document.getElementById('tg-stat-size'),
      statTime: document.getElementById('tg-stat-time'),
      history: document.getElementById('tg-history'),
      historyCount: document.getElementById('tg-history-count'),
      copyHistory: document.getElementById('tg-copy-history'),
      clearHistory: document.getElementById('tg-clear-history'),
    };

    let state = safeStorage.get();
    if (!['equal', 'count', 'size'].includes(state.mode)) state.mode = 'equal';

    const save = () => safeStorage.set(state);
    const currentEntry = () => state.history.find((entry) => entry.id === state.currentId) || null;

    const addMembers = (names) => {
      const existing = new Set(state.members.map((name) => name.toLowerCase()));
      const fresh = [];
      names.forEach((name) => {
        const clean = cleanName(name);
        const key = clean.toLowerCase();
        if (!clean || existing.has(key) || fresh.some((entry) => entry.toLowerCase() === key)) return;
        fresh.push(clean);
      });
      if (!fresh.length) {
        UI.showError('No new names to add.');
        return;
      }
      if (state.members.length + fresh.length > MAX_MEMBERS) {
        UI.showError('Maximum 100 members.');
        return;
      }
      state.members.push(...fresh);
      save();
      render();
    };

    const optionList = () => {
      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = 'Select player';
      return [empty, ...state.members.map((name) => {
        const option = document.createElement('option');
        option.value = name;
        option.textContent = name;
        return option;
      })];
    };

    const renderLockOptions = () => {
      const previousA = state.members.includes(state.lockA) ? state.lockA : '';
      const previousB = state.members.includes(state.lockB) ? state.lockB : '';
      els.lockA.replaceChildren(...optionList());
      els.lockB.replaceChildren(...optionList());
      els.lockA.value = previousA;
      els.lockB.value = previousB;
      state.lockA = previousA;
      state.lockB = previousB;
      els.lockLabel.textContent = lockLabel(state.lockMode);
    };

    const renderMembers = () => {
      els.members.replaceChildren();
      if (!state.members.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No members added yet.';
        els.members.appendChild(empty);
        return;
      }

      state.members.forEach((name, index) => {
        const row = document.createElement('div');
        row.className = 'team-member-row';
        const number = document.createElement('span');
        number.className = 'team-member-number';
        number.textContent = String(index + 1);
        const input = document.createElement('input');
        input.type = 'text';
        input.value = name;
        input.setAttribute('aria-label', `Member ${index + 1}`);
        input.addEventListener('change', () => {
          const next = cleanName(input.value);
          if (!next) {
            state.members.splice(index, 1);
          } else {
            const duplicate = state.members.some((member, memberIndex) => memberIndex !== index && member.toLowerCase() === next.toLowerCase());
            if (duplicate) {
              UI.showError('This member is already added.');
              input.value = name;
              return;
            }
            state.members[index] = next;
          }
          save();
          render();
        });
        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => {
          state.members.splice(index, 1);
          save();
          render();
        });
        row.append(number, input, remove);
        els.members.appendChild(row);
      });
    };

    const renderModes = () => {
      els.modeLabel.textContent = modeLabel(state.mode);
      Array.from(els.modeGrid.querySelectorAll('[data-mode]')).forEach((button) => {
        const active = button.dataset.mode === state.mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
      els.teamCount.disabled = state.mode !== 'count' && state.mode !== 'travel';
      els.teamSize.disabled = state.mode !== 'size';
      els.travelMode.disabled = state.mode !== 'travel';
    };

    const renderResults = () => {
      const entry = currentEntry();
      els.results.replaceChildren();
      if (!entry) {
        els.generatedAt.textContent = 'Not generated yet';
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Add at least two members, then generate teams.';
        els.results.appendChild(empty);
        return;
      }

      els.generatedAt.textContent = `Created at ${entry.createdAt}`;
      entry.teams.forEach((team) => {
        const card = document.createElement('article');
        card.className = 'team-result-card';
        const title = document.createElement('div');
        title.className = 'team-result-title';
        const heading = document.createElement('h4');
        heading.textContent = team.name;
        const count = document.createElement('span');
        count.textContent = `${team.members.length} members`;
        title.append(heading, count);
        card.appendChild(title);
        if (team.captain) {
          const captain = document.createElement('div');
          captain.className = 'team-captain';
          captain.textContent = `Captain: ${team.captain}`;
          card.appendChild(captain);
        }
        const list = document.createElement('ul');
        team.members.forEach((member) => {
          const item = document.createElement('li');
          item.textContent = member;
          list.appendChild(item);
        });
        card.appendChild(list);
        els.results.appendChild(card);
      });
    };

    const renderStats = () => {
      const entry = currentEntry();
      els.statMembers.textContent = String(state.members.length);
      els.statTeams.textContent = entry ? String(entry.teams.length) : '0';
      els.statSize.textContent = entry ? entry.sizeSummary : '-';
      els.statTime.textContent = entry ? entry.duration : '-';
      els.selectedPerson.textContent = state.selectedPerson || 'Waiting';
      els.selectorTime.textContent = state.selectedAt ? `Selected at ${state.selectedAt}` : 'Ready';
    };

    const renderHistory = () => {
      els.history.replaceChildren();
      els.historyCount.textContent = `${state.history.length} saved`;
      if (!state.history.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No team results generated yet.';
        els.history.appendChild(empty);
        return;
      }

      state.history.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'team-history-row';
        const meta = document.createElement('div');
        meta.className = 'team-history-meta';
        const title = document.createElement('strong');
        title.textContent = `${entry.memberCount} members - ${entry.teams.length} teams`;
        const detail = document.createElement('span');
        detail.textContent = `${entry.modeLabel} - ${entry.createdAt}`;
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'team-history-row-actions';
        const copy = document.createElement('button');
        copy.className = 'btn btn-secondary';
        copy.type = 'button';
        copy.textContent = 'Copy';
        copy.addEventListener('click', () => UI.copyText(teamsToText(entry), 'Teams copied.'));
        const share = document.createElement('button');
        share.className = 'btn btn-secondary';
        share.type = 'button';
        share.textContent = 'Share';
        share.addEventListener('click', async () => {
          const text = teamsToText(entry);
          if (navigator.share) {
            try {
              await navigator.share({ title: 'Team Generator', text });
              return;
            } catch {}
          }
          UI.copyText(text, 'Teams copied for sharing.');
        });
        const load = document.createElement('button');
        load.className = 'btn btn-secondary';
        load.type = 'button';
        load.textContent = 'Regenerate';
        load.addEventListener('click', () => {
          state.currentId = entry.id;
          save();
          render();
        });
        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.addEventListener('click', () => {
          state.history = state.history.filter((item) => item.id !== entry.id);
          if (state.currentId === entry.id) state.currentId = state.history[0]?.id || null;
          save();
          render();
        });
        actions.append(copy, share, load, remove);
        row.append(meta, actions);
        els.history.appendChild(row);
      });
    };

    const render = () => {
      state.members = uniqueNames(state.members).slice(0, MAX_MEMBERS);
      if (state.selectedPerson && !state.members.includes(state.selectedPerson)) {
        state.selectedPerson = '';
        state.selectedAt = '';
      }
      state.teamCount = clamp(state.teamCount, 2, 10);
      state.teamSize = clamp(state.teamSize, 2, 50);
      els.teamCount.value = String(state.teamCount);
      els.teamSize.value = String(state.teamSize);
      els.nameMode.value = state.nameMode;
      els.travelMode.value = state.travelMode;
      els.captains.checked = state.captainMode;
      els.lockMode.value = state.lockMode;
      renderMembers();
      renderLockOptions();
      renderModes();
      renderResults();
      renderStats();
      renderHistory();
    };

    const resolveTeamCount = () => {
      const total = state.members.length;
      if (state.mode === 'equal') return Math.min(2, total);
      if (state.mode === 'size') return clamp(Math.ceil(total / state.teamSize), 2, Math.min(10, total));
      return clamp(state.teamCount, 2, Math.min(10, total));
    };

    const addUnitToSmallest = (teams, unit) => {
      const target = teams
        .map((team, index) => ({ index, size: team.length }))
        .sort((a, b) => a.size - b.size || a.index - b.index)[0];
      teams[target.index].push(...unit);
    };

    const generateTeams = () => {
      const start = performance.now();
      if (state.members.length < 2) {
        UI.showError('Add at least two members.');
        return null;
      }

      const teamCount = resolveTeamCount();
      const names = teamNamesFor(teamCount, state.nameMode, state.mode === 'travel' ? state.travelMode : 'Team');
      const teams = Array.from({ length: teamCount }, () => []);
      const lockedA = state.lockA;
      const lockedB = state.lockB;
      const hasLock = state.lockMode !== 'none' && lockedA && lockedB && lockedA !== lockedB && state.members.includes(lockedA) && state.members.includes(lockedB);
      let pool = [...state.members];

      if (hasLock && state.lockMode === 'separate' && teamCount > 1) {
        const order = shuffle(Array.from({ length: teamCount }, (_, index) => index));
        teams[order[0]].push(lockedA);
        teams[order[1]].push(lockedB);
        pool = pool.filter((name) => name !== lockedA && name !== lockedB);
      }

      const units = [];
      if (hasLock && state.lockMode === 'together') {
        units.push([lockedA, lockedB]);
        pool = pool.filter((name) => name !== lockedA && name !== lockedB);
      }
      shuffle(pool).forEach((name) => units.push([name]));
      shuffle(units).forEach((unit) => addUnitToSmallest(teams, unit));

      const namedTeams = teams.map((members, index) => ({
        name: names[index] || `Team ${index + 1}`,
        members,
        captain: state.captainMode && members.length ? members[0] : '',
      }));

      const sizes = namedTeams.map((team) => team.members.length);
      const sizeSummary = sizes.length ? `${Math.min(...sizes)}-${Math.max(...sizes)}` : '-';
      const entry = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2)}`,
        mode: state.mode,
        modeLabel: modeLabel(state.mode),
        memberCount: state.members.length,
        teams: namedTeams,
        sizeSummary,
        duration: `${Math.max(1, Math.round(performance.now() - start))} ms`,
        createdAt: nowLabel(),
      };
      state.history.unshift(entry);
      state.history = state.history.slice(0, HISTORY_LIMIT);
      state.currentId = entry.id;
      save();
      render();
      return entry;
    };

    const currentText = () => {
      const entry = currentEntry();
      return entry ? teamsToText(entry) : '';
    };

    const selectPerson = () => {
      if (!state.members.length) {
        UI.showError('Add at least one member.');
        return;
      }
      state.selectedPerson = randomItem(state.members);
      state.selectedAt = nowLabel();
      save();
      renderStats();
    };

    els.addMember.addEventListener('click', () => {
      const name = cleanName(els.memberName.value);
      if (!name) return UI.showError('Enter a member name.');
      addMembers([name]);
      els.memberName.value = '';
      return null;
    });
    els.memberName.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') els.addMember.click();
    });
    els.addPasted.addEventListener('click', () => {
      addMembers(splitNames(els.pasteNames.value));
      els.pasteNames.value = '';
    });
    els.importClipboard.addEventListener('click', async () => {
      if (!navigator.clipboard?.readText) {
        UI.showError('Clipboard import is not available here.');
        return;
      }
      try {
        const text = await navigator.clipboard.readText();
        addMembers(splitNames(text));
      } catch {
        UI.showError('Could not read clipboard.');
      }
    });
    els.shuffle.addEventListener('click', () => {
      state.members = shuffle(state.members);
      save();
      render();
    });
    els.clearMembers.addEventListener('click', () => {
      if (!state.members.length) return UI.showToast('No members to clear.');
      const before = { members: state.members, lockA: state.lockA, lockB: state.lockB, selectedPerson: state.selectedPerson, selectedAt: state.selectedAt };
      UI.showUndo('Members cleared.', () => { Object.assign(state, before); save(); render(); });
      state.members = [];
      state.lockA = '';
      state.lockB = '';
      state.selectedPerson = '';
      state.selectedAt = '';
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
    els.teamCount.addEventListener('change', () => {
      state.teamCount = clamp(els.teamCount.value, 2, 10);
      save();
      renderStats();
    });
    els.teamSize.addEventListener('change', () => {
      state.teamSize = clamp(els.teamSize.value, 2, 50);
      save();
      render();
    });
    els.nameMode.addEventListener('change', () => {
      state.nameMode = els.nameMode.value;
      save();
    });
    els.travelMode.addEventListener('change', () => {
      state.travelMode = els.travelMode.value;
      save();
    });
    els.captains.addEventListener('change', () => {
      state.captainMode = els.captains.checked;
      save();
    });
    els.lockMode.addEventListener('change', () => {
      state.lockMode = els.lockMode.value;
      save();
      render();
    });
    els.lockA.addEventListener('change', () => {
      state.lockA = els.lockA.value;
      save();
    });
    els.lockB.addEventListener('change', () => {
      state.lockB = els.lockB.value;
      save();
    });
    els.generate.addEventListener('click', generateTeams);
    els.reroll.addEventListener('click', generateTeams);
    els.copy.addEventListener('click', () => {
      const text = currentText();
      if (!text) return UI.showError('Generate teams first.');
      return UI.copyText(text, 'Teams copied.');
    });
    els.share.addEventListener('click', async () => {
      const text = currentText();
      if (!text) return UI.showError('Generate teams first.');
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Team Generator', text });
          return;
        } catch {}
      }
      UI.copyText(text, 'Teams copied for sharing.');
    });
    els.selectOne.addEventListener('click', selectPerson);
    els.spin.addEventListener('click', () => {
      if (!state.members.length) {
        UI.showError('Add at least one member.');
        return;
      }
      let ticks = 0;
      els.spin.disabled = true;
      const interval = setInterval(() => {
        els.selectedPerson.textContent = randomItem(state.members);
        ticks += 1;
        if (ticks >= 18) {
          clearInterval(interval);
          els.spin.disabled = false;
          selectPerson();
        }
      }, 55);
    });
    els.copyHistory.addEventListener('click', () => {
      if (!state.history.length) return UI.showError('No history to copy.');
      return UI.copyText(state.history.map(teamsToText).join('\n\n---\n\n'), 'History copied.');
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
