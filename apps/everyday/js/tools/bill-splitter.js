import { UI } from '../core/ui.js';
import { formatMoney, mountCurrencyPicker } from '../core/currency.js?v=3c6b7e5874';

const MODE_LABELS = {
  equal: 'Equal Split',
  percent: 'Percentage Split',
  shares: 'Share-Based Split',
  manual: 'Exact Amount Split',
};

const MODE_HELP = {
  equal: 'Equal Split divides the full total equally between all included people.',
  percent: 'Percentage Split assigns the total using participant percentages. The total must equal 100%.',
  shares: 'Share-Based Split uses weighted shares. More shares means a larger portion of the total.',
  manual: 'Exact Amount Split lets you type each person’s final payable amount. The total must match exactly.',
};

const makeId = () => (
  globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : `${Date.now()}-${Math.random()}`
);

const money = (value) => formatMoney(value);
const valueNum = (element) => Math.max(0, Number.parseFloat(element.value) || 0);

function createPerson(index) {
  return {
    id: makeId(),
    name: `Person ${index}`,
    percent: 0,
    shares: 1,
    amount: 0,
  };
}

function roundMoney(value) {
  return Math.round((Number(value) || 0) * 100) / 100;
}

// Splits totalCents in proportion to weights so the parts always add up to
// totalCents exactly (largest-remainder method; ties go to the earlier person).
export function distributeByWeights(totalCents, weights) {
  const weightSum = weights.reduce((sum, weight) => sum + weight, 0);
  if (!weightSum || totalCents <= 0) return weights.map(() => 0);
  const exact = weights.map((weight) => (totalCents * weight) / weightSum);
  const parts = exact.map((value) => Math.floor(value));
  let remainder = totalCents - parts.reduce((sum, part) => sum + part, 0);
  const order = exact
    .map((value, index) => ({ index, fraction: value - Math.floor(value) }))
    .sort((a, b) => b.fraction - a.fraction || a.index - b.index);
  for (let i = 0; remainder > 0 && i < order.length; i += 1, remainder -= 1) {
    parts[order[i].index] += 1;
  }
  return parts;
}

export function computeAllocations(people, mode, total) {
  let allocations = [];
  let status = '';
  let validationBalance = 0;
  const totalCents = Math.round((Number(total) || 0) * 100);
  const nonNegative = (value) => Math.max(0, Number(value) || 0);

  if (!people.length) {
    return { total, allocations, status: 'Add at least one person to split the bill.', validationBalance: total };
  }

  if (mode === 'equal') {
    const parts = distributeByWeights(totalCents, people.map(() => 1));
    allocations = people.map((person, index) => ({
      ...person,
      total: parts[index] / 100,
      detail: 'Equal share',
    }));
  } else if (mode === 'percent') {
    const percentTotal = roundMoney(people.reduce((sum, person) => sum + nonNegative(person.percent), 0));
    validationBalance = roundMoney(100 - percentTotal);
    const percentValid = Math.abs(validationBalance) <= 0.01;
    // Only spread rounding pennies when the percentages really add up to 100%;
    // otherwise show each person's raw share so the mismatch stays visible.
    const parts = percentValid ? distributeByWeights(totalCents, people.map((person) => nonNegative(person.percent))) : null;
    allocations = people.map((person, index) => ({
      ...person,
      total: parts ? parts[index] / 100 : roundMoney(total * (nonNegative(person.percent) / 100)),
      detail: `${roundMoney(person.percent)}%`,
    }));
    if (!percentValid) {
      status = `Percent total is ${percentTotal.toFixed(2)}%. It must equal 100%.`;
    }
  } else if (mode === 'shares') {
    const weights = people.map((person) => nonNegative(person.shares));
    const shareTotal = weights.reduce((sum, weight) => sum + weight, 0);
    validationBalance = shareTotal;
    const parts = distributeByWeights(totalCents, weights);
    allocations = people.map((person, index) => ({
      ...person,
      total: parts[index] / 100,
      detail: `${weights[index]} shares`,
    }));
    if (!shareTotal) {
      status = 'Add at least one share across the participants.';
    }
  } else {
    const amountTotal = roundMoney(people.reduce((sum, person) => sum + nonNegative(person.amount), 0));
    validationBalance = roundMoney(total - amountTotal);
    allocations = people.map((person) => ({
      ...person,
      total: roundMoney(nonNegative(person.amount)),
      detail: 'Exact amount',
    }));
    if (Math.abs(validationBalance) > 0.01) {
      status = `Exact split is off by ${money(validationBalance)}.`;
    }
  }

  const finalTotal = roundMoney(allocations.reduce((sum, person) => sum + person.total, 0));
  const resultBalance = roundMoney(total - finalTotal);

  if (!status && Math.abs(resultBalance) > 0.02) {
    status = `Split total is off by ${money(resultBalance)}.`;
  }

  return {
    total,
    allocations,
    status,
    validationBalance: mode === 'percent' ? validationBalance : resultBalance,
  };
}

function buildSummaryLines({ bill, tax, service, tip, total, allocations }) {
  return [
    'Bill Splitter',
    `Bill Amount: ${money(bill)}`,
    `Tax: ${money(tax)}`,
    `Service Charge: ${money(service)}`,
    `Tip: ${money(tip)}`,
    `Grand Total: ${money(total)}`,
    '',
    ...allocations.map((item) => `${item.name}: ${money(item.total)}`),
  ];
}

let stopCurrencyPicker = null;

export default {
  init() {
    const amountEl = document.getElementById('bs-amount');
    const taxEl = document.getElementById('bs-tax');
    const serviceEl = document.getElementById('bs-service');
    const tipEl = document.getElementById('bs-tip');
    const personNameEl = document.getElementById('bs-person-name');
    const peopleListEl = document.getElementById('bs-people-list');
    const resultListEl = document.getElementById('bs-result-list');
    const summaryOutputEl = document.getElementById('bs-summary-output');
    const statusEl = document.getElementById('bs-status');
    const modeHelpEl = document.getElementById('bs-mode-help');
    const modeLabelEl = document.getElementById('bs-mode-label');
    const participantLabelEl = document.getElementById('bs-participant-label');
    const balanceLabelEl = document.getElementById('bs-balance-label');
    const addBtn = document.getElementById('bs-add-person');
    const quickAddBtn = document.getElementById('bs-quick-add');
    const copySummaryBtn = document.getElementById('bs-copy-summary');
    const shareSummaryBtn = document.getElementById('bs-share-summary');
    const clearAllBtn = document.getElementById('bs-clear-all');
    const modeButtons = Array.from(document.querySelectorAll('[data-mode]'));

    const statEls = {
      bill: document.getElementById('bs-stat-bill'),
      charges: document.getElementById('bs-stat-charges'),
      total: document.getElementById('bs-stat-total'),
      people: document.getElementById('bs-stat-people'),
      tax: document.getElementById('bs-result-tax'),
      service: document.getElementById('bs-result-service'),
      tip: document.getElementById('bs-result-tip'),
      balance: document.getElementById('bs-result-balance'),
    };

    let mode = 'equal';
    let people = [createPerson(1), createPerson(2), createPerson(3)];
    let lastSummary = '';

    const totalCharges = () => valueNum(taxEl) + valueNum(serviceEl) + valueNum(tipEl);
    const billAmount = () => valueNum(amountEl);
    const grandTotal = () => roundMoney(billAmount() + totalCharges());

    const activeNames = () => people.map((person) => person.name.trim()).filter(Boolean);

    const modeDefaultValues = () => {
      if (mode !== 'percent') return;
      const even = people.length ? roundMoney(100 / people.length) : 0;
      let allocated = 0;
      people.forEach((person, index) => {
        const next = index === people.length - 1 ? roundMoney(100 - allocated) : even;
        person.percent = next;
        allocated = roundMoney(allocated + next);
      });
    };

    const allocationState = () => computeAllocations(people, mode, grandTotal());

    const renderResults = (state) => {
      resultListEl.replaceChildren();

      if (!people.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No participants added yet.';
        resultListEl.appendChild(empty);
        return;
      }

      state.allocations.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'split-result-row bill-splitter-result-row';

        const meta = document.createElement('div');
        meta.className = 'bill-splitter-result-meta';

        const name = document.createElement('strong');
        name.textContent = entry.name.trim() || 'Unnamed';

        const detail = document.createElement('span');
        detail.textContent = entry.detail;

        meta.append(name, detail);

        const amount = document.createElement('strong');
        amount.className = 'bill-splitter-result-amount';
        amount.textContent = money(entry.total);

        row.append(meta, amount);
        resultListEl.appendChild(row);
      });
    };

    const renderPeople = () => {
      peopleListEl.replaceChildren();

      if (!people.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Add your first participant to begin.';
        peopleListEl.appendChild(empty);
        return;
      }

      people.forEach((person, index) => {
        const card = document.createElement('div');
        card.className = 'split-person-card bill-splitter-person-card';

        const main = document.createElement('div');
        main.className = 'split-person-main bill-splitter-person-main';

        const badge = document.createElement('span');
        badge.className = 'bill-splitter-person-index';
        badge.textContent = String(index + 1);

        const nameGroup = document.createElement('div');
        nameGroup.className = 'input-group split-person-name';

        const nameLabel = document.createElement('label');
        nameLabel.textContent = 'Person';

        const nameInput = document.createElement('input');
        nameInput.type = 'text';
        nameInput.value = person.name;
        nameInput.placeholder = `Person ${index + 1}`;
        nameInput.addEventListener('input', () => {
          person.name = nameInput.value;
          renderTotals();
        });

        nameGroup.append(nameLabel, nameInput);

        const valueGroup = document.createElement('div');
        valueGroup.className = 'input-group bill-splitter-value-group';

        const valueLabel = document.createElement('label');
        valueLabel.textContent = mode === 'percent'
          ? 'Percent'
          : mode === 'shares'
            ? 'Shares'
            : mode === 'manual'
              ? 'Amount'
              : 'Split';

        const valueInput = document.createElement('input');
        valueInput.type = 'number';
        valueInput.min = '0';
        valueInput.step = mode === 'shares' ? '1' : '0.01';

        if (mode === 'equal') {
          valueInput.value = '';
          valueInput.placeholder = 'Auto';
          valueInput.disabled = true;
        } else if (mode === 'percent') {
          valueInput.value = String(person.percent || 0);
        } else if (mode === 'shares') {
          valueInput.value = String(person.shares || 0);
        } else {
          valueInput.value = String(person.amount || 0);
        }

        valueInput.addEventListener('input', () => {
          if (mode === 'percent') {
            person.percent = Math.max(0, Number.parseFloat(valueInput.value) || 0);
          } else if (mode === 'shares') {
            person.shares = Math.max(0, Number.parseFloat(valueInput.value) || 0);
          } else if (mode === 'manual') {
            person.amount = Math.max(0, Number.parseFloat(valueInput.value) || 0);
          }
          renderTotals();
        });

        valueGroup.append(valueLabel, valueInput);

        const actions = document.createElement('div');
        actions.className = 'split-person-actions bill-splitter-person-actions';

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
          people = people.filter((item) => item.id !== person.id);
          if (mode === 'percent') modeDefaultValues();
          renderAll();
        });

        actions.append(remove);
        main.append(badge, nameGroup, valueGroup, actions);
        card.append(main);
        peopleListEl.appendChild(card);
      });
    };

    // Everything except the list of people. Used while someone types in that
    // list: drawing it again would take the cursor out of the box.
    const renderTotals = () => {
      const bill = billAmount();
      const tax = valueNum(taxEl);
      const service = valueNum(serviceEl);
      const tip = valueNum(tipEl);
      const total = grandTotal();
      const state = allocationState();

      modeLabelEl.textContent = MODE_LABELS[mode];
      participantLabelEl.textContent = `${people.length} participant${people.length === 1 ? '' : 's'}`;
      balanceLabelEl.textContent = state.status ? 'Needs attention' : 'Balanced';
      modeHelpEl.textContent = MODE_HELP[mode];

      statEls.bill.textContent = money(bill);
      statEls.charges.textContent = money(tax + service + tip);
      statEls.total.textContent = money(total);
      statEls.people.textContent = String(people.length);
      statEls.tax.textContent = money(tax);
      statEls.service.textContent = money(service);
      statEls.tip.textContent = money(tip);
      statEls.balance.textContent = mode === 'percent'
        ? `${state.validationBalance.toFixed(2)}%`
        : money(state.validationBalance);

      if (!bill && !totalCharges()) {
        statusEl.textContent = 'Enter the bill amount and add people to start splitting.';
        statusEl.classList.remove('status-warning');
      } else if (state.status) {
        statusEl.textContent = state.status;
        statusEl.classList.add('status-warning');
      } else {
        statusEl.textContent = 'Split is ready. Copy or share the summary.';
        statusEl.classList.remove('status-warning');
      }

      renderResults(state);

      const summary = buildSummaryLines({
        bill,
        tax,
        service,
        tip,
        total,
        allocations: state.allocations,
      }).join('\n');
      lastSummary = summary;
      summaryOutputEl.value = summary;
    };

    const renderAll = () => {
      renderPeople();
      renderTotals();
    };

    const addPerson = (name = '') => {
      const nextIndex = people.length + 1;
      const trimmed = name.trim();
      people.push({
        ...createPerson(nextIndex),
        name: trimmed || `Person ${nextIndex}`,
      });
      if (mode === 'percent') modeDefaultValues();
      personNameEl.value = '';
      renderAll();
    };

    modeButtons.forEach((button) => {
      button.addEventListener('click', () => {
        mode = button.dataset.mode || 'equal';
        modeButtons.forEach((item) => item.classList.toggle('is-active', item === button));
        if (mode === 'percent') modeDefaultValues();
        renderAll();
      });
    });

    [amountEl, taxEl, serviceEl, tipEl].forEach((element) => {
      element.addEventListener('input', renderAll);
    });

    addBtn.onclick = () => addPerson(personNameEl.value);
    quickAddBtn.onclick = () => addPerson('');

    personNameEl.addEventListener('keydown', (event) => {
      if (event.key === 'Enter') {
        event.preventDefault();
        addPerson(personNameEl.value);
      }
    });

    copySummaryBtn.onclick = () => {
      if (!people.length) return UI.showError('Add at least one person first.');
      return UI.copyText(lastSummary, 'Bill summary copied.');
    };

    shareSummaryBtn.onclick = async () => {
      if (!people.length) return UI.showError('Add at least one person first.');
      if (navigator.share) {
        try {
          await navigator.share({ text: lastSummary, title: 'Bill Splitter' });
          return;
        } catch {}
      }
      return UI.copyText(lastSummary, 'Share is unavailable here. Summary copied instead.');
    };

    clearAllBtn.onclick = () => {
      const before = {
        amount: amountEl.value, tax: taxEl.value, service: serviceEl.value, tip: tipEl.value,
        name: personNameEl.value, mode, people,
      };
      UI.showUndo('Bill cleared.', () => {
        amountEl.value = before.amount; taxEl.value = before.tax; serviceEl.value = before.service;
        tipEl.value = before.tip; personNameEl.value = before.name;
        mode = before.mode; people = before.people;
        modeButtons.forEach((item) => item.classList.toggle('is-active', item.dataset.mode === mode));
        renderAll();
      });
      amountEl.value = '';
      taxEl.value = '';
      serviceEl.value = '';
      tipEl.value = '';
      personNameEl.value = '';
      mode = 'equal';
      modeButtons.forEach((item) => item.classList.toggle('is-active', item.dataset.mode === 'equal'));
      people = [createPerson(1), createPerson(2), createPerson(3)];
      renderAll();
    };

    modeDefaultValues();
    stopCurrencyPicker?.();
    stopCurrencyPicker = mountCurrencyPicker(document.getElementById('bs-currency'), { onChange: () => renderAll() });
    renderAll();
  },

  destroy() {
    stopCurrencyPicker?.();
    stopCurrencyPicker = null;
  },
};
