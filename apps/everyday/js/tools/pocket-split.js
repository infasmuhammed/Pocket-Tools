import { UI } from '../core/ui.js';

const STORAGE_KEY = 'pocket-split-state-v1';
const CATEGORIES = ['Travel', 'Food', 'Fuel', 'Accommodation', 'Shopping', 'Tickets', 'Miscellaneous'];
const SPLIT_EQUAL = 'equal';
const SPLIT_CUSTOM = 'custom';
const CURRENCY_SYMBOL = '₹';
const LOCALE_STRING = 'en-IN';
let activeCurrencySymbol = CURRENCY_SYMBOL;
let activeLocaleString = LOCALE_STRING;

function createSafeStorage(storageName) {
  const memory = new Map();
  const getStorage = () => {
    try {
      return window[storageName] || null;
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
      const stringValue = String(value);
      const storage = getStorage();
      if (storage) {
        try {
          storage.setItem(key, stringValue);
          return;
        } catch {}
      }
      memory.set(key, stringValue);
    },
    removeItem(key) {
      const storage = getStorage();
      if (storage) {
        try {
          storage.removeItem(key);
          return;
        } catch {}
      }
      memory.delete(key);
    },
  };
}

const SafeStorage = createSafeStorage('localStorage');

const makeId = () => (
  globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : String(Date.now()) + '-' + String(Math.random())
);

const configureFormat = (trip = {}) => {
  activeCurrencySymbol = typeof trip.currencySymbol === 'string' && trip.currencySymbol
    ? trip.currencySymbol
    : CURRENCY_SYMBOL;
  activeLocaleString = typeof trip.localeString === 'string' && trip.localeString
    ? trip.localeString
    : LOCALE_STRING;
};

const money = (value) => activeCurrencySymbol + (Math.round((Number(value) || 0) * 100) / 100).toLocaleString(activeLocaleString, {
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

const toCents = (value) => Math.round((Number(value) || 0) * 100);
const fromCents = (value) => value / 100;
const normalizeAmount = (value) => {
  const amount = Number(value);
  return Number.isFinite(amount) && amount > 0 ? Math.round(amount * 100) / 100 : 0;
};
const formatAmountInput = (cents) => (fromCents(cents)).toFixed(2);
const signedMoney = (cents) => {
  if (cents > 0) return '+' + money(fromCents(cents));
  if (cents < 0) return '-' + money(fromCents(Math.abs(cents)));
  return money(0);
};

const cleanString = (value) => (typeof value === 'string' ? value.trim() : '');

export function distributeCents(totalCents, ids) {
  const shares = new Map();
  if (!ids.length) return shares;

  const baseShare = Math.floor(totalCents / ids.length);
  let remainder = totalCents % ids.length;
  ids.forEach((id) => {
    const share = baseShare + (remainder > 0 ? 1 : 0);
    remainder = Math.max(0, remainder - 1);
    shares.set(id, share);
  });
  return shares;
}

function normalizeShareMap(rawShareCents, participantIds, amountCents) {
  const shares = {};
  const source = rawShareCents && typeof rawShareCents === 'object' ? rawShareCents : {};
  participantIds.forEach((id) => {
    const cents = Math.max(0, Math.round(Number(source[id]) || 0));
    shares[id] = cents;
  });

  const total = Object.values(shares).reduce((sum, cents) => sum + cents, 0);
  if (total === amountCents) return shares;

  const equalShares = distributeCents(amountCents, participantIds);
  participantIds.forEach((id) => {
    shares[id] = equalShares.get(id) || 0;
  });
  return shares;
}

export function expenseShareRows(expense, participantIds, amountCents) {
  if (expense.splitMode === SPLIT_CUSTOM && expense.shareCents && typeof expense.shareCents === 'object') {
    const rows = participantIds.map((memberId) => ({
      memberId,
      cents: Math.max(0, Math.round(Number(expense.shareCents[memberId]) || 0)),
    }));
    const total = rows.reduce((sum, row) => sum + row.cents, 0);
    if (total === amountCents) return rows;
  }

  const equalShares = distributeCents(amountCents, participantIds);
  return participantIds.map((memberId) => ({
    memberId,
    cents: equalShares.get(memberId) || 0,
  }));
}

function formatDateTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return 'Saved expense';
  return new Intl.DateTimeFormat(activeLocaleString, {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    hour12: true,
  }).format(date);
}

function blankState() {
  return {
    trip: {
      name: '',
      startDate: '',
      endDate: '',
      currencySymbol: CURRENCY_SYMBOL,
      localeString: LOCALE_STRING,
    },
    members: [],
    expenses: [],
    updatedAt: '',
  };
}

function sanitizeState(input) {
  const next = blankState();
  if (!input || typeof input !== 'object') return next;

  const trip = input.trip && typeof input.trip === 'object' ? input.trip : {};
  next.trip.name = typeof trip.name === 'string' ? trip.name : '';
  next.trip.startDate = typeof trip.startDate === 'string' ? trip.startDate : '';
  next.trip.endDate = typeof trip.endDate === 'string' ? trip.endDate : '';
  next.trip.currencySymbol = typeof trip.currencySymbol === 'string' && trip.currencySymbol
    ? trip.currencySymbol
    : CURRENCY_SYMBOL;
  next.trip.localeString = typeof trip.localeString === 'string' && trip.localeString
    ? trip.localeString
    : LOCALE_STRING;

  if (Array.isArray(input.members)) {
    next.members = input.members.map((member) => ({
      id: cleanString(member?.id) || makeId(),
      name: typeof member?.name === 'string' ? member.name : '',
    }));
  }

  const memberIds = new Set(next.members.map((member) => member.id));
  if (Array.isArray(input.expenses)) {
    next.expenses = input.expenses
      .map((expense) => {
        const amount = normalizeAmount(expense?.amount);
        const amountCents = toCents(amount);
        const participantIds = Array.isArray(expense?.participantIds)
          ? uniqueValidIds(expense.participantIds.map(cleanString), memberIds)
          : [];
        const splitMode = expense?.splitMode === SPLIT_CUSTOM ? SPLIT_CUSTOM : SPLIT_EQUAL;
        return {
          id: cleanString(expense?.id) || makeId(),
          name: typeof expense?.name === 'string' ? expense.name : '',
          amount,
          paidById: cleanString(expense?.paidById),
          category: CATEGORIES.includes(expense?.category) ? expense.category : 'Miscellaneous',
          participantIds,
          splitMode,
          shareCents: splitMode === SPLIT_CUSTOM
            ? normalizeShareMap(expense?.shareCents, participantIds, amountCents)
            : {},
          createdAt: typeof expense?.createdAt === 'string' ? expense.createdAt : new Date().toISOString(),
          updatedAt: typeof expense?.updatedAt === 'string' ? expense.updatedAt : '',
        };
      })
      .filter((expense) => expense.name.trim() && expense.amount > 0);
  }
  next.updatedAt = typeof input.updatedAt === 'string' ? input.updatedAt : '';
  return next;
}

function loadState() {
  try {
    return sanitizeState(JSON.parse(SafeStorage.getItem(STORAGE_KEY) || 'null'));
  } catch {
    return blankState();
  }
}

function uniqueValidIds(ids, validIds) {
  const seen = new Set();
  const result = [];
  ids.forEach((id) => {
    if (!validIds.has(id) || seen.has(id)) return;
    seen.add(id);
    result.push(id);
  });
  return result;
}

export function calculateBalances(members, expenses) {
  const validIds = new Set(members.map((member) => member.id));
  const balances = new Map(members.map((member) => [member.id, 0]));

  expenses.forEach((expense) => {
    const amount = toCents(expense.amount);
    if (!amount || !validIds.has(expense.paidById)) return;

    const participantIds = uniqueValidIds(expense.participantIds, validIds);
    if (!participantIds.length) return;

    balances.set(expense.paidById, (balances.get(expense.paidById) || 0) + amount);

    expenseShareRows(expense, participantIds, amount).forEach(({ memberId, cents }) => {
      balances.set(memberId, (balances.get(memberId) || 0) - cents);
    });
  });

  return members.map((member) => ({
    member,
    cents: balances.get(member.id) || 0,
  }));
}

export function calculateSettlements(balanceRows) {
  const debtors = balanceRows
    .filter((row) => row.cents < 0)
    .map((row) => ({ member: row.member, cents: Math.abs(row.cents) }))
    .sort((a, b) => b.cents - a.cents);
  const creditors = balanceRows
    .filter((row) => row.cents > 0)
    .map((row) => ({ member: row.member, cents: row.cents }))
    .sort((a, b) => b.cents - a.cents);

  const settlements = [];
  let debtorIndex = 0;
  let creditorIndex = 0;

  while (debtorIndex < debtors.length && creditorIndex < creditors.length) {
    const debtor = debtors[debtorIndex];
    const creditor = creditors[creditorIndex];
    const amount = Math.min(debtor.cents, creditor.cents);

    if (amount > 0) {
      settlements.push({
        from: debtor.member,
        to: creditor.member,
        cents: amount,
      });
    }

    debtor.cents -= amount;
    creditor.cents -= amount;
    if (debtor.cents === 0) debtorIndex += 1;
    if (creditor.cents === 0) creditorIndex += 1;
  }

  return settlements;
}

function calculateStats(members, expenses) {
  const validIds = new Set(members.map((member) => member.id));
  const paidTotals = new Map(members.map((member) => [member.id, 0]));
  const categoryTotals = new Map(CATEGORIES.map((category) => [category, 0]));
  let totalCents = 0;

  expenses.forEach((expense) => {
    const amount = toCents(expense.amount);
    if (!amount) return;

    totalCents += amount;
    const category = CATEGORIES.includes(expense.category) ? expense.category : 'Miscellaneous';
    categoryTotals.set(category, (categoryTotals.get(category) || 0) + amount);
    if (validIds.has(expense.paidById)) {
      paidTotals.set(expense.paidById, (paidTotals.get(expense.paidById) || 0) + amount);
    }
  });

  const highestSpender = members
    .map((member) => ({ member, cents: paidTotals.get(member.id) || 0 }))
    .sort((a, b) => b.cents - a.cents)[0] || null;

  const topCategory = CATEGORIES
    .map((category) => ({ category, cents: categoryTotals.get(category) || 0 }))
    .sort((a, b) => b.cents - a.cents)[0] || null;

  return {
    totalCents,
    paidTotals,
    categoryTotals,
    highestSpender: highestSpender && highestSpender.cents > 0 ? highestSpender : null,
    topCategory: topCategory && topCategory.cents > 0 ? topCategory : null,
  };
}

export default {
  init() {
    const tripNameEl = document.getElementById('ps-trip-name');
    const startDateEl = document.getElementById('ps-start-date');
    const endDateEl = document.getElementById('ps-end-date');
    const resetTripBtn = document.getElementById('ps-reset-trip');
    const memberNameEl = document.getElementById('ps-member-name');
    const addMemberBtn = document.getElementById('ps-add-member');
    const membersListEl = document.getElementById('ps-members-list');
    const expenseNameEl = document.getElementById('ps-expense-name');
    const expenseAmountEl = document.getElementById('ps-expense-amount');
    const paidByEl = document.getElementById('ps-paid-by');
    const categoryEl = document.getElementById('ps-category');
    const splitModeEls = Array.from(document.querySelectorAll('input[name="ps-split-mode"]'));
    const participantsListEl = document.getElementById('ps-participants-list');
    const selectAllParticipantsBtn = document.getElementById('ps-select-all-participants');
    const clearParticipantsBtn = document.getElementById('ps-clear-participants');
    const allocationStatusEl = document.getElementById('ps-allocation-status');
    const addExpenseBtn = document.getElementById('ps-add-expense');
    const cancelEditBtn = document.getElementById('ps-cancel-edit');
    const expenseStatusEl = document.getElementById('ps-expense-status');
    const historyListEl = document.getElementById('ps-history-list');
    const clearExpensesBtn = document.getElementById('ps-clear-expenses');
    const storageStatusEl = document.getElementById('ps-storage-status');
    const memberCountEl = document.getElementById('ps-member-count');
    const expenseCountEl = document.getElementById('ps-expense-count');
    const totalExpenseEl = document.getElementById('ps-total-expense');
    const statTotalEl = document.getElementById('ps-stat-total');
    const statHighestEl = document.getElementById('ps-stat-highest');
    const statCategoryEl = document.getElementById('ps-stat-category');
    const categoryListEl = document.getElementById('ps-category-list');
    const balanceListEl = document.getElementById('ps-balance-list');
    const settlementListEl = document.getElementById('ps-settlement-list');
    const copySummaryBtn = document.getElementById('ps-copy-summary');
    const copyDetailBtn = document.getElementById('ps-copy-detail');
    const exportOutputEl = document.getElementById('ps-export-output');

    let state = loadState();
    let saveTimer = null;
    let editingExpenseId = '';
    let customSplitLocks = new Set();

    const setStatus = (message) => {
      storageStatusEl.textContent = message;
    };

    const clearExportOutput = () => {
      exportOutputEl.value = '';
    };

    const saveState = (message = 'Saved in this browser.') => {
      state.updatedAt = new Date().toISOString();
      SafeStorage.setItem(STORAGE_KEY, JSON.stringify(state));
      clearExportOutput();
      setStatus(message);
    };

    const queueSave = () => {
      clearTimeout(saveTimer);
      clearExportOutput();
      saveTimer = setTimeout(() => saveState(), 180);
    };

    const syncTripFromInputs = () => {
      state.trip.name = tripNameEl.value;
      state.trip.startDate = startDateEl.value;
      state.trip.endDate = endDateEl.value;
    };

    const namedMembers = () => state.members;

    const memberDisplayName = (member) => member?.name?.trim() || 'Unknown';

    const memberName = (memberId) => {
      const member = state.members.find((item) => item.id === memberId);
      return memberDisplayName(member);
    };

    const normalizedMemberName = (value) => cleanString(value).toLowerCase();

    const hasDuplicateMemberName = (name, excludedMemberId = '') => {
      const normalized = normalizedMemberName(name);
      if (!normalized) return false;
      return state.members.some((member) => (
        member.id !== excludedMemberId && normalizedMemberName(member.name) === normalized
      ));
    };

    const tripTitle = () => state.trip.name.trim() || 'Trip Expense Tracker';

    const currentReportData = () => {
      const members = namedMembers();
      const balances = calculateBalances(members, state.expenses);
      const settlements = calculateSettlements(balances);
      const stats = calculateStats(members, state.expenses);
      return { members, balances, settlements, stats };
    };

    const currentSplitMode = () => (
      splitModeEls.find((input) => input.checked)?.value === SPLIT_CUSTOM ? SPLIT_CUSTOM : SPLIT_EQUAL
    );

    const setSplitMode = (mode) => {
      const nextMode = mode === SPLIT_CUSTOM ? SPLIT_CUSTOM : SPLIT_EQUAL;
      splitModeEls.forEach((input) => {
        input.checked = input.value === nextMode;
      });
      participantsListEl.classList.toggle('custom-mode', nextMode === SPLIT_CUSTOM);
    };

    const readParticipantIds = () => Array.from(participantsListEl.querySelectorAll('input[type="checkbox"]:checked'))
      .map((input) => input.value);

    const shareInputFor = (memberId) => Array.from(
      participantsListEl.querySelectorAll('.pocket-split-share-input'),
    ).find((input) => input.dataset.memberId === memberId) || null;

    const participantCheckboxFor = (memberId) => Array.from(
      participantsListEl.querySelectorAll('input[type="checkbox"]'),
    ).find((input) => input.value === memberId) || null;

    const readShareInputCents = (memberId) => {
      const input = shareInputFor(memberId);
      if (!input) return 0;
      return toCents(normalizeAmount(input.value));
    };

    const writeShareInputCents = (memberId, cents) => {
      const input = shareInputFor(memberId);
      if (!input) return;
      input.value = formatAmountInput(Math.max(0, cents));
    };

    const customAllocationState = () => {
      const totalCents = toCents(normalizeAmount(expenseAmountEl.value));
      const participantIds = readParticipantIds();
      const shareRows = participantIds.map((memberId) => {
        const input = shareInputFor(memberId);
        const rawValue = input?.value === '' ? 0 : Number(input?.value);
        const cents = readShareInputCents(memberId);
        return {
          memberId,
          cents,
          isNegative: Number.isFinite(rawValue) && rawValue < 0,
          isTooLarge: totalCents > 0 && cents > totalCents,
        };
      });
      const allocatedCents = shareRows.reduce((sum, row) => sum + row.cents, 0);
      const remainingCents = totalCents - allocatedCents;
      const hasInvalidShare = shareRows.some((row) => row.isNegative || row.isTooLarge);
      return {
        totalCents,
        participantIds,
        shareRows,
        allocatedCents,
        remainingCents,
        isValid: totalCents > 0 && participantIds.length > 0 && !hasInvalidShare && remainingCents === 0,
        hasInvalidShare,
      };
    };

    const redistributeCustomShares = () => {
      if (currentSplitMode() !== SPLIT_CUSTOM) return;

      const totalCents = toCents(normalizeAmount(expenseAmountEl.value));
      const participantIds = readParticipantIds();
      const participantSet = new Set(participantIds);
      customSplitLocks = new Set(Array.from(customSplitLocks).filter((memberId) => participantSet.has(memberId)));

      const lockedIds = participantIds.filter((memberId) => customSplitLocks.has(memberId));
      const unlockedIds = participantIds.filter((memberId) => !customSplitLocks.has(memberId));
      const lockedTotalCents = lockedIds.reduce((sum, memberId) => sum + readShareInputCents(memberId), 0);
      const remainingCents = totalCents - lockedTotalCents;

      if (remainingCents < 0) {
        unlockedIds.forEach((memberId) => writeShareInputCents(memberId, 0));
      } else {
        const shares = distributeCents(remainingCents, unlockedIds);
        unlockedIds.forEach((memberId) => writeShareInputCents(memberId, shares.get(memberId) || 0));
      }

      updateExpenseFormState();
    };

    const setExpenseStatus = () => {
      if (!namedMembers().length) {
        expenseStatusEl.textContent = 'Add members before logging expenses.';
        return;
      }
      expenseStatusEl.textContent = editingExpenseId ? 'Editing expense.' : 'Ready to log expenses.';
    };

    function updateExpenseFormState() {
      setExpenseStatus();
      const hasMembers = Boolean(namedMembers().length);
      const isCustom = currentSplitMode() === SPLIT_CUSTOM;
      allocationStatusEl.classList.toggle('hidden', !isCustom);
      participantsListEl.classList.toggle('custom-mode', isCustom);

      if (!isCustom) {
        addExpenseBtn.disabled = !hasMembers;
        allocationStatusEl.classList.remove('valid', 'invalid');
        return;
      }

      const allocation = customAllocationState();
      const remainingLabel = allocation.remainingCents < 0
        ? '-' + money(fromCents(Math.abs(allocation.remainingCents)))
        : money(fromCents(allocation.remainingCents));
      allocationStatusEl.textContent = `Allocated: ${money(fromCents(allocation.allocatedCents))} / ${money(fromCents(allocation.totalCents))} · Remaining: ${remainingLabel}`;
      allocationStatusEl.classList.toggle('valid', allocation.isValid);
      allocationStatusEl.classList.toggle('invalid', !allocation.isValid);
      addExpenseBtn.disabled = !hasMembers || !allocation.isValid;
    }


    const renderExpenseControls = (selectedParticipantIds = null, paidById = '', selectedShareCents = {}) => {
      const members = namedMembers();
      const isCustom = currentSplitMode() === SPLIT_CUSTOM;
      const selectedSet = selectedParticipantIds
        ? new Set(selectedParticipantIds)
        : new Set(members.map((member) => member.id));
      const preferredPaidBy = paidById || paidByEl.value || members[0]?.id || '';
      const hasShareSeed = selectedShareCents && Object.keys(selectedShareCents).length > 0;

      paidByEl.replaceChildren();
      participantsListEl.replaceChildren();
      participantsListEl.classList.toggle('custom-mode', isCustom);
      paidByEl.disabled = !members.length;
      addExpenseBtn.disabled = !members.length;
      selectAllParticipantsBtn.disabled = !members.length;
      clearParticipantsBtn.disabled = !members.length;

      if (!members.length) {
        const option = document.createElement('option');
        option.value = '';
        option.textContent = 'Add members first';
        paidByEl.appendChild(option);

        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No participants yet.';
        participantsListEl.appendChild(empty);
        updateExpenseFormState();
        return;
      }

      members.forEach((member) => {
        const option = document.createElement('option');
        option.value = member.id;
        option.textContent = memberDisplayName(member);
        paidByEl.appendChild(option);

        const row = document.createElement('div');
        row.className = 'pocket-split-participant-row';

        const label = document.createElement('label');
        label.className = 'pocket-split-participant-check';
        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.value = member.id;
        checkbox.checked = selectedSet.has(member.id);

        const text = document.createElement('span');
        text.textContent = memberDisplayName(member);
        const shareInput = document.createElement('input');
        shareInput.type = 'number';
        shareInput.min = '0';
        shareInput.step = '0.01';
        shareInput.placeholder = '0.00';
        shareInput.className = 'pocket-split-share-input';
        shareInput.dataset.memberId = member.id;
        shareInput.value = checkbox.checked
          ? formatAmountInput(Math.max(0, Math.round(Number(selectedShareCents[member.id]) || 0)))
          : '';
        shareInput.disabled = !checkbox.checked || !isCustom;

        checkbox.onchange = () => {
          if (!checkbox.checked) {
            customSplitLocks.delete(member.id);
            shareInput.value = '';
          }
          shareInput.disabled = !checkbox.checked || currentSplitMode() !== SPLIT_CUSTOM;
          if (currentSplitMode() === SPLIT_CUSTOM) {
            redistributeCustomShares();
          } else {
            updateExpenseFormState();
          }
        };

        shareInput.oninput = () => {
          if (!checkbox.checked) {
            checkbox.checked = true;
            shareInput.disabled = false;
          }
          if (shareInput.value === '') {
            customSplitLocks.delete(member.id);
            writeShareInputCents(member.id, 0);
            redistributeCustomShares();
            return;
          }
          customSplitLocks.add(member.id);
          redistributeCustomShares();
        };

        shareInput.onblur = () => {
          if (shareInput.value === '') {
            customSplitLocks.delete(member.id);
            writeShareInputCents(member.id, 0);
            redistributeCustomShares();
            return;
          }
          shareInput.value = formatAmountInput(readShareInputCents(member.id));
          updateExpenseFormState();
        };

        label.append(checkbox, text);
        row.append(label, shareInput);
        participantsListEl.appendChild(row);
      });

      paidByEl.value = members.some((member) => member.id === preferredPaidBy) ? preferredPaidBy : members[0].id;
      if (isCustom && !hasShareSeed) {
        redistributeCustomShares();
      } else {
        updateExpenseFormState();
      }
    };

    const resetExpenseForm = () => {
      editingExpenseId = '';
      customSplitLocks = new Set();
      expenseNameEl.value = '';
      expenseAmountEl.value = '';
      categoryEl.value = 'Travel';
      setSplitMode(SPLIT_EQUAL);
      addExpenseBtn.textContent = 'Add Expense';
      cancelEditBtn.classList.add('hidden');
      renderExpenseControls();
    };

    const expenseParticipantSummary = (expense) => {
      const validIds = new Set(namedMembers().map((member) => member.id));
      const participantIds = uniqueValidIds(expense.participantIds, validIds);
      if (expense.splitMode === SPLIT_CUSTOM) {
        const shareRows = expenseShareRows(expense, participantIds, toCents(expense.amount));
        return `Shares: ${shareRows.map((row) => `${memberName(row.memberId)} ${money(fromCents(row.cents))}`).join(', ') || 'None'}`;
      }
      return `Participants: ${participantIds.map(memberName).join(', ') || 'None'}`;
    };

    const renderMembers = () => {
      membersListEl.replaceChildren();

      if (!state.members.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No members added yet.';
        membersListEl.appendChild(empty);
        return;
      }

      state.members.forEach((member, index) => {
        const card = document.createElement('div');
        card.className = 'split-person-card pocket-split-member-card';

        const main = document.createElement('div');
        main.className = 'split-person-main pocket-split-member-main';

        const badge = document.createElement('span');
        badge.className = 'pocket-split-member-index';
        badge.textContent = String(index + 1);

        const nameGroup = document.createElement('div');
        nameGroup.className = 'input-group split-person-name';

        const label = document.createElement('label');
        label.textContent = 'Member';

        const input = document.createElement('input');
        input.type = 'text';
        input.value = member.name;
        input.placeholder = 'Name';
        input.autocomplete = 'off';
        let lastValidName = member.name;
        input.oninput = () => {
          member.name = input.value;
          clearExportOutput();
          if (input.value.trim() && !hasDuplicateMemberName(input.value, member.id)) {
            queueSave();
          } else {
            clearTimeout(saveTimer);
          }

          const displayName = memberDisplayName(member);
          Array.from(paidByEl.options).forEach((option) => {
            if (option.value === member.id) option.textContent = displayName;
          });
          participantsListEl.querySelectorAll('label').forEach((participantLabel) => {
            const checkbox = participantLabel.querySelector('input');
            if (checkbox?.value !== member.id) return;
            const text = participantLabel.querySelector('span');
            if (text) text.textContent = displayName;
          });
        };

        input.onblur = () => {
          const nextName = input.value.trim();
          if (!nextName) {
            input.value = lastValidName;
            member.name = lastValidName;
            UI.showError('Member name cannot be empty.');
          } else if (hasDuplicateMemberName(nextName, member.id)) {
            input.value = lastValidName;
            member.name = lastValidName;
            UI.showError('Member name already exists.');
          } else {
            member.name = nextName;
            input.value = nextName;
            lastValidName = nextName;
            queueSave();
          }

          const displayName = memberDisplayName(member);
          Array.from(paidByEl.options).forEach((option) => {
            if (option.value === member.id) option.textContent = displayName;
          });
          participantsListEl.querySelectorAll('label').forEach((participantLabel) => {
            const checkbox = participantLabel.querySelector('input');
            if (checkbox?.value !== member.id) return;
            const text = participantLabel.querySelector('span');
            if (text) text.textContent = displayName;
          });
          renderHistory();
          renderSummary();
        };

        nameGroup.append(label, input);

        const actions = document.createElement('div');
        actions.className = 'split-person-actions';

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.onclick = () => {
          const isUsed = state.expenses.some((expense) => (
            expense.paidById === member.id || expense.participantIds.includes(member.id)
          ));
          if (isUsed) {
            UI.showError('Delete expenses involving this member first.');
            return;
          }
          state.members = state.members.filter((item) => item.id !== member.id);
          saveState('Member removed. Saved in this browser.');
          renderMembers();
          renderExpenseControls(readParticipantIds(), paidByEl.value);
          renderSummary();
        };

        actions.append(remove);
        main.append(badge, nameGroup, actions);
        card.append(main);
        membersListEl.appendChild(card);
      });
    };

    const renderHistory = () => {
      historyListEl.replaceChildren();

      if (!state.expenses.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No expenses logged yet.';
        historyListEl.appendChild(empty);
        return;
      }

      const expenses = state.expenses.slice().sort((a, b) => {
        const left = new Date(a.createdAt).getTime() || 0;
        const right = new Date(b.createdAt).getTime() || 0;
        return right - left;
      });

      expenses.forEach((expense) => {
        const row = document.createElement('div');
        row.className = 'pocket-split-history-row';

        const meta = document.createElement('div');
        meta.className = 'pocket-split-history-meta';

        const name = document.createElement('strong');
        name.textContent = expense.name.trim();

        const detail = document.createElement('span');
        detail.textContent = `${formatDateTime(expense.createdAt)} · ${expense.category} · ${expense.splitMode === SPLIT_CUSTOM ? 'Custom split' : 'Equal split'}`;

        const paid = document.createElement('span');
        paid.textContent = `Paid by ${memberName(expense.paidById)}`;

        const participants = document.createElement('span');
        participants.textContent = expenseParticipantSummary(expense);

        meta.append(name, detail, paid, participants);

        const amount = document.createElement('strong');
        amount.className = 'pocket-split-history-amount';
        amount.textContent = money(expense.amount);

        const actions = document.createElement('div');
        actions.className = 'pocket-split-history-actions';

        const edit = document.createElement('button');
        edit.className = 'btn btn-secondary';
        edit.type = 'button';
        edit.textContent = 'Edit';
        edit.onclick = () => {
          editingExpenseId = expense.id;
          expenseNameEl.value = expense.name;
          expenseAmountEl.value = String(expense.amount);
          categoryEl.value = CATEGORIES.includes(expense.category) ? expense.category : 'Miscellaneous';
          setSplitMode(expense.splitMode === SPLIT_CUSTOM ? SPLIT_CUSTOM : SPLIT_EQUAL);
          customSplitLocks = expense.splitMode === SPLIT_CUSTOM ? new Set(expense.participantIds) : new Set();
          addExpenseBtn.textContent = 'Save Expense';
          cancelEditBtn.classList.remove('hidden');
          renderExpenseControls(expense.participantIds, expense.paidById, expense.shareCents || {});
          expenseNameEl.focus();
        };

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.onclick = () => {
          if (!window.confirm('Delete this expense from Trip Expense Tracker?')) return;
          state.expenses = state.expenses.filter((item) => item.id !== expense.id);
          if (editingExpenseId === expense.id) resetExpenseForm();
          saveState('Expense deleted. Saved in this browser.');
          renderHistory();
          renderSummary();
        };

        actions.append(edit, remove);
        row.append(meta, amount, actions);
        historyListEl.appendChild(row);
      });
    };

    const renderStats = (members, stats) => {
      statTotalEl.textContent = money(fromCents(stats.totalCents));
      statHighestEl.textContent = stats.highestSpender
        ? `${memberDisplayName(stats.highestSpender.member)} ${money(fromCents(stats.highestSpender.cents))}`
        : 'None';
      statCategoryEl.textContent = stats.topCategory
        ? `${stats.topCategory.category} ${money(fromCents(stats.topCategory.cents))}`
        : 'None';

      categoryListEl.replaceChildren();
      const categoryRows = CATEGORIES
        .map((category) => ({ category, cents: stats.categoryTotals.get(category) || 0 }))
        .filter((row) => row.cents > 0);

      if (!categoryRows.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = members.length ? 'No category totals yet.' : 'Add members and expenses to see category totals.';
        categoryListEl.appendChild(empty);
        return;
      }

      categoryRows.forEach((row) => {
        const item = document.createElement('div');
        item.className = 'pocket-split-category-row';

        const category = document.createElement('strong');
        category.textContent = row.category;

        const amount = document.createElement('span');
        amount.textContent = money(fromCents(row.cents));

        item.append(category, amount);
        categoryListEl.appendChild(item);
      });
    };

    const renderSummary = () => {
      const totalExpense = state.expenses.reduce((sum, expense) => sum + (Number(expense.amount) || 0), 0);

      const members = namedMembers();
      memberCountEl.textContent = String(members.length);
      expenseCountEl.textContent = String(state.expenses.length);
      totalExpenseEl.textContent = money(totalExpense);

      balanceListEl.replaceChildren();
      settlementListEl.replaceChildren();
      const stats = calculateStats(members, state.expenses);
      renderStats(members, stats);
      if (!members.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Add members to begin.';
        balanceListEl.appendChild(empty);

        const settlementEmpty = document.createElement('div');
        settlementEmpty.className = 'empty-state';
        settlementEmpty.textContent = 'Add members to calculate settlements.';
        settlementListEl.appendChild(settlementEmpty);
        return;
      }

      const balances = calculateBalances(members, state.expenses);
      const settlements = calculateSettlements(balances);

      balances.forEach(({ member, cents }) => {
        const row = document.createElement('div');
        const statusClass = cents > 0 ? 'positive' : cents < 0 ? 'negative' : 'neutral';
        row.className = `split-result-row pocket-split-balance-row ${statusClass}`;
        row.setAttribute(
          'aria-label',
          cents > 0
            ? `${memberDisplayName(member)} should receive ${money(fromCents(cents))}`
            : cents < 0
              ? `${memberDisplayName(member)} owes ${money(fromCents(Math.abs(cents)))}`
              : `${memberDisplayName(member)} is settled`,
        );

        const name = document.createElement('strong');
        name.textContent = memberDisplayName(member);

        const amount = document.createElement('span');
        amount.textContent = signedMoney(cents);

        row.append(name, amount);
        balanceListEl.appendChild(row);
      });

      if (!state.expenses.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Add expenses to calculate settlements.';
        settlementListEl.appendChild(empty);
        return;
      }

      if (!settlements.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'All balances are settled.';
        settlementListEl.appendChild(empty);
        return;
      }

      settlements.forEach((settlement) => {
        const row = document.createElement('div');
        row.className = 'pocket-split-settlement-row';
        row.setAttribute(
          'aria-label',
          `${memberDisplayName(settlement.from)} pays ${memberDisplayName(settlement.to)} ${money(fromCents(settlement.cents))}`,
        );

        const route = document.createElement('div');
        route.className = 'pocket-split-settlement-route';

        const from = document.createElement('strong');
        from.textContent = memberDisplayName(settlement.from);

        const arrow = document.createElement('span');
        arrow.textContent = 'pays';

        const to = document.createElement('strong');
        to.textContent = memberDisplayName(settlement.to);

        route.append(from, arrow, to);

        const amount = document.createElement('strong');
        amount.className = 'pocket-split-settlement-amount';
        amount.textContent = money(fromCents(settlement.cents));

        row.append(route, amount);
        settlementListEl.appendChild(row);
      });
    };

    const paidLines = (members, stats) => {
      const rows = members
        .map((member) => ({ member, cents: stats.paidTotals.get(member.id) || 0 }))
        .filter((row) => row.cents > 0)
        .sort((a, b) => b.cents - a.cents);

      if (!rows.length) return ['- No payments yet'];
      return rows.map((row) => `- ${memberDisplayName(row.member)}: ${money(fromCents(row.cents))}`);
    };

    const settlementLines = (settlements) => {
      if (!settlements.length) return ['- All settled'];
      return settlements.map((settlement) => (
        `- ${memberDisplayName(settlement.from)} -> ${memberDisplayName(settlement.to)}: ${money(fromCents(settlement.cents))}`
      ));
    };

    const netPositionLines = (balances) => {
      if (!balances.length) return ['No members yet'];

      const receivableLines = balances
        .filter((row) => row.cents > 0)
        .map((row) => `${memberDisplayName(row.member)} should receive ${money(fromCents(row.cents))}`);
      const payableLines = balances
        .filter((row) => row.cents < 0)
        .map((row) => `${memberDisplayName(row.member)} should pay ${money(fromCents(Math.abs(row.cents)))}`);

      if (!receivableLines.length && !payableLines.length) return ['All members are settled.'];
      if (receivableLines.length && payableLines.length) return [...receivableLines, '', ...payableLines];
      return [...receivableLines, ...payableLines];
    };

    const buildWhatsAppSummary = () => {
      const { members, balances, settlements, stats } = currentReportData();
      const lines = [
        tripTitle(),
        'Trip Expense Tracker',
        `Members: ${members.length}`,
        `Total Expense: ${money(fromCents(stats.totalCents))}`,
        '',
        'Who Paid',
        ...paidLines(members, stats),
        '',
        'Net Position',
        ...netPositionLines(balances),
        '',
        'Final Settlement',
        ...settlementLines(settlements),
      ];
      return lines.join('\n');
    };

    const buildDetailedReport = () => {
      const { members, balances, settlements, stats } = currentReportData();
      const categoryRows = CATEGORIES
        .map((category) => ({ category, cents: stats.categoryTotals.get(category) || 0 }))
        .filter((row) => row.cents > 0);
      const lines = [
        tripTitle(),
        'Trip Expense Tracker',
      ];

      if (state.trip.startDate || state.trip.endDate) {
        lines.push(`Dates: ${state.trip.startDate || 'Not set'} to ${state.trip.endDate || 'Not set'}`);
      }

      lines.push(
        `Members: ${members.length}`,
        `Total Expense: ${money(fromCents(stats.totalCents))}`,
        `Highest Spender: ${stats.highestSpender ? `${memberDisplayName(stats.highestSpender.member)} ${money(fromCents(stats.highestSpender.cents))}` : 'None'}`,
        `Most Shared Category: ${stats.topCategory ? `${stats.topCategory.category} ${money(fromCents(stats.topCategory.cents))}` : 'None'}`,
        '',
        'Members',
        ...(members.length ? members.map((member) => `- ${memberDisplayName(member)}`) : ['- None']),
        '',
        'Expense by Category',
        ...(categoryRows.length ? categoryRows.map((row) => `- ${row.category}: ${money(fromCents(row.cents))}`) : ['- None']),
        '',
        'Who Paid',
        ...paidLines(members, stats),
        '',
        'Expenses',
      );

      if (!state.expenses.length) {
        lines.push('- None');
      } else {
        state.expenses
          .slice()
          .sort((a, b) => (new Date(a.createdAt).getTime() || 0) - (new Date(b.createdAt).getTime() || 0))
          .forEach((expense, index) => {
            lines.push(
              `${index + 1}. ${expense.name.trim()}`,
              `   Time: ${formatDateTime(expense.createdAt)}`,
              `   Category: ${expense.category}`,
              `   Split: ${expense.splitMode === SPLIT_CUSTOM ? 'Custom' : 'Equal'}`,
              `   Amount: ${money(expense.amount)}`,
              `   Paid By: ${memberName(expense.paidById)}`,
              `   ${expenseParticipantSummary(expense)}`,
            );
          });
      }

      lines.push(
        '',
        'Net Position',
        ...netPositionLines(balances),
        '',
        'Final Settlement',
        ...settlementLines(settlements),
      );

      return lines.join('\n');
    };

    const copyExportText = async (text, successMessage) => {
      exportOutputEl.value = text;
      exportOutputEl.focus();
      exportOutputEl.select();

      if (navigator.clipboard && window.isSecureContext) {
        try {
          await navigator.clipboard.writeText(text);
          UI.showSuccess(successMessage);
          return true;
        } catch {}
      }

      if (document.execCommand) {
        try {
          if (document.execCommand('copy')) {
            UI.showSuccess(successMessage);
            return true;
          }
        } catch {}
      }

      try {
        exportOutputEl.setSelectionRange(0, exportOutputEl.value.length);
      } catch {}

      UI.showError('Copy failed. Report text is selected.');
      return false;
    };

    const addMember = () => {
      const name = memberNameEl.value.trim();
      if (!name) return UI.showError('Enter a member name.');
      if (hasDuplicateMemberName(name)) return UI.showError('Member name already exists.');

      state.members.push({ id: makeId(), name });
      memberNameEl.value = '';
      saveState('Member added. Saved in this browser.');
      renderMembers();
      renderExpenseControls();
      renderSummary();
      memberNameEl.focus();
    };

    const saveExpense = () => {
      const name = expenseNameEl.value.trim();
      const amount = normalizeAmount(expenseAmountEl.value);
      const paidById = paidByEl.value;
      const category = CATEGORIES.includes(categoryEl.value) ? categoryEl.value : 'Miscellaneous';
      const participantIds = readParticipantIds();
      const members = namedMembers();
      const splitMode = currentSplitMode();
      const allocation = splitMode === SPLIT_CUSTOM ? customAllocationState() : null;
      const shareCents = {};

      if (!members.length) return UI.showError('Add members before logging expenses.');
      if (!name) return UI.showError('Enter an expense name.');
      if (!Number.isFinite(amount) || amount <= 0) return UI.showError('Enter a valid amount.');
      if (!members.some((member) => member.id === paidById)) return UI.showError('Choose who paid.');
      if (!participantIds.length) return UI.showError('Select at least one participant.');
      if (allocation?.hasInvalidShare) return UI.showError('Custom split amounts cannot be negative or more than the expense.');
      if (allocation && !allocation.isValid) return UI.showError('Custom split must allocate the full expense amount.');

      if (allocation) {
        allocation.shareRows.forEach((row) => {
          shareCents[row.memberId] = row.cents;
        });
      }

      if (editingExpenseId) {
        const existing = state.expenses.find((expense) => expense.id === editingExpenseId);
        if (!existing) {
          resetExpenseForm();
          return UI.showError('Expense not found.');
        }

        existing.name = name;
        existing.amount = amount;
        existing.paidById = paidById;
        existing.category = category;
        existing.participantIds = participantIds;
        existing.splitMode = splitMode;
        existing.shareCents = splitMode === SPLIT_CUSTOM ? shareCents : {};
        existing.updatedAt = new Date().toISOString();
        saveState('Expense updated. Saved in this browser.');
        UI.showSuccess('Expense updated.');
      } else {
        state.expenses.push({
          id: makeId(),
          name,
          amount,
          paidById,
          category,
          participantIds,
          splitMode,
          shareCents: splitMode === SPLIT_CUSTOM ? shareCents : {},
          createdAt: new Date().toISOString(),
          updatedAt: '',
        });
        saveState('Expense added. Saved in this browser.');
        UI.showSuccess('Expense added.');
      }

      resetExpenseForm();
      renderHistory();
      renderSummary();
    };

    const renderAll = () => {
      configureFormat(state.trip);
      tripNameEl.value = state.trip.name;
      startDateEl.value = state.trip.startDate;
      endDateEl.value = state.trip.endDate;
      setStatus(state.updatedAt ? 'Loaded from this browser.' : 'Stored in this browser.');
      renderMembers();
      renderExpenseControls();
      renderHistory();
      renderSummary();
    };

    [tripNameEl, startDateEl, endDateEl].forEach((el) => {
      el.addEventListener('input', () => {
        syncTripFromInputs();
        queueSave();
      });
    });

    addMemberBtn.onclick = addMember;
    memberNameEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addMember();
      }
    });

    addExpenseBtn.onclick = saveExpense;
    cancelEditBtn.onclick = resetExpenseForm;

    expenseAmountEl.addEventListener('input', () => {
      if (currentSplitMode() === SPLIT_CUSTOM) {
        redistributeCustomShares();
      } else {
        updateExpenseFormState();
      }
    });

    splitModeEls.forEach((input) => {
      input.addEventListener('change', () => {
        setSplitMode(currentSplitMode());
        Array.from(participantsListEl.querySelectorAll('.pocket-split-share-input')).forEach((shareInput) => {
          const checkbox = participantCheckboxFor(shareInput.dataset.memberId);
          shareInput.disabled = currentSplitMode() !== SPLIT_CUSTOM || !checkbox?.checked;
        });
        if (currentSplitMode() === SPLIT_CUSTOM) {
          redistributeCustomShares();
        } else {
          updateExpenseFormState();
        }
      });
    });

    [expenseNameEl, expenseAmountEl].forEach((el) => {
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') {
          event.preventDefault();
          saveExpense();
        }
      });
    });

    selectAllParticipantsBtn.onclick = () => {
      participantsListEl.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
        checkbox.checked = true;
      });
      participantsListEl.querySelectorAll('.pocket-split-share-input').forEach((shareInput) => {
        shareInput.disabled = currentSplitMode() !== SPLIT_CUSTOM;
      });
      if (currentSplitMode() === SPLIT_CUSTOM) {
        redistributeCustomShares();
      } else {
        updateExpenseFormState();
      }
    };

    clearParticipantsBtn.onclick = () => {
      participantsListEl.querySelectorAll('input[type="checkbox"]').forEach((checkbox) => {
        checkbox.checked = false;
      });
      customSplitLocks = new Set();
      participantsListEl.querySelectorAll('.pocket-split-share-input').forEach((shareInput) => {
        shareInput.value = '';
        shareInput.disabled = true;
      });
      updateExpenseFormState();
    };

    clearExpensesBtn.onclick = () => {
      if (!state.expenses.length) return UI.showError('No expenses to clear.');
      if (!window.confirm('Clear all expenses for this trip?')) return;
      state.expenses = [];
      resetExpenseForm();
      exportOutputEl.value = '';
      saveState('Expenses cleared. Saved in this browser.');
      renderHistory();
      renderSummary();
      UI.showSuccess('Expenses cleared.');
    };

    copySummaryBtn.onclick = () => {
      if (!state.expenses.length) return UI.showError('Add expenses before copying a summary.');
      return copyExportText(buildWhatsAppSummary(), 'WhatsApp summary copied.');
    };

    copyDetailBtn.onclick = () => {
      if (!state.expenses.length) return UI.showError('Add expenses before copying a report.');
      return copyExportText(buildDetailedReport(), 'Detailed report copied.');
    };

    resetTripBtn.onclick = () => {
      if (!window.confirm('Reset Trip Expense Tracker data for this browser?')) return;
      clearTimeout(saveTimer);
      state = blankState();
      editingExpenseId = '';
      exportOutputEl.value = '';
      SafeStorage.removeItem(STORAGE_KEY);
      renderAll();
      UI.showSuccess('Trip Expense Tracker reset.');
    };

    renderAll();
  }
};
