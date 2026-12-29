import { UI } from '../core/ui.js';

const RECENT_KEY = 'pt-grocery-recent-lists';

const TEMPLATES = {
  weekly: {
    budget: 2500,
    items: [
      { name: 'Rice', qty: 5, unit: 'kg', customUnit: '', price: 60, category: 'Groceries', notes: '', status: 'pending' },
      { name: 'Milk', qty: 3, unit: 'L', customUnit: '', price: 55, category: 'Dairy', notes: '', status: 'pending' },
      { name: 'Eggs', qty: 12, unit: 'piece', customUnit: '', price: 7, category: 'Groceries', notes: '', status: 'pending' },
      { name: 'Oil', qty: 1, unit: 'L', customUnit: '', price: 165, category: 'Groceries', notes: '', status: 'pending' },
    ],
  },
  monthly: {
    budget: 9000,
    items: [
      { name: 'Rice', qty: 25, unit: 'kg', customUnit: '', price: 58, category: 'Groceries', notes: 'Family stock', status: 'pending' },
      { name: 'Detergent', qty: 2, unit: 'pack', customUnit: '', price: 220, category: 'Household', notes: '', status: 'pending' },
      { name: 'Toothpaste', qty: 3, unit: 'piece', customUnit: '', price: 95, category: 'Personal Care', notes: '', status: 'pending' },
      { name: 'Cooking Oil', qty: 5, unit: 'L', customUnit: '', price: 158, category: 'Groceries', notes: '', status: 'pending' },
    ],
  },
  hostel: {
    budget: 1800,
    items: [
      { name: 'Instant Noodles', qty: 6, unit: 'pack', customUnit: '', price: 18, category: 'Snacks', notes: '', status: 'pending' },
      { name: 'Bread', qty: 2, unit: 'piece', customUnit: '', price: 45, category: 'Groceries', notes: '', status: 'pending' },
      { name: 'Peanut Butter', qty: 1, unit: 'box', customUnit: '', price: 170, category: 'Groceries', notes: '', status: 'pending' },
      { name: 'Soap', qty: 2, unit: 'piece', customUnit: '', price: 38, category: 'Personal Care', notes: '', status: 'pending' },
    ],
  },
  vegetable: {
    budget: 1200,
    items: [
      { name: 'Tomato', qty: 2, unit: 'kg', customUnit: '', price: 35, category: 'Vegetables', notes: '', status: 'pending' },
      { name: 'Onion', qty: 2, unit: 'kg', customUnit: '', price: 28, category: 'Vegetables', notes: '', status: 'pending' },
      { name: 'Potato', qty: 3, unit: 'kg', customUnit: '', price: 32, category: 'Vegetables', notes: '', status: 'pending' },
      { name: 'Green Chili', qty: 250, unit: 'g', customUnit: '', price: 80, category: 'Vegetables', notes: 'Price per kg', status: 'pending' },
    ],
  },
  household: {
    budget: 3000,
    items: [
      { name: 'Floor Cleaner', qty: 2, unit: 'L', customUnit: '', price: 145, category: 'Household', notes: '', status: 'pending' },
      { name: 'Dishwash Liquid', qty: 1, unit: 'L', customUnit: '', price: 110, category: 'Household', notes: '', status: 'pending' },
      { name: 'Garbage Bags', qty: 2, unit: 'pack', customUnit: '', price: 70, category: 'Household', notes: '', status: 'pending' },
      { name: 'Tissue Box', qty: 3, unit: 'box', customUnit: '', price: 65, category: 'Household', notes: '', status: 'pending' },
    ],
  },
};

function money(value) {
  return Number(value || 0).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function quantity(value) {
  const number = Number(value || 0);
  return Number.isInteger(number) ? String(number) : String(Number(number.toFixed(3)));
}

function unitFactor(unit) {
  if (unit === 'g') return 1 / 1000;
  if (unit === 'ml') return 1 / 1000;
  return 1;
}

function normalizeUnit(unit, customUnit) {
  if (unit === 'custom') return (customUnit || 'custom').trim() || 'custom';
  return unit;
}

function unitLabel(unit, customUnit, qtyValue = 1) {
  const qty = Number(qtyValue || 1);
  const value = normalizeUnit(unit, customUnit);
  const pluralMap = {
    piece: qty === 1 ? 'piece' : 'pieces',
    pack: qty === 1 ? 'pack' : 'packs',
    box: qty === 1 ? 'box' : 'boxes',
    kg: 'kg',
    g: 'g',
    L: 'L',
    ml: 'ml',
  };
  if (pluralMap[value]) return pluralMap[value];
  if (value === customUnit?.trim()) return qty === 1 ? value : `${value}s`;
  return value;
}

function lineTotal(item) {
  return Number(item.qty || 0) * Number(item.price || 0) * unitFactor(item.unit);
}

function lineDetail(item) {
  return `${quantity(item.qty)} ${unitLabel(item.unit, item.customUnit, item.qty)} @ ${money(item.price)}/${{ g: 'kg', ml: 'L' }[item.unit] || unitLabel(item.unit, item.customUnit, 1)}`;
}

function uid() {
  return `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
}

function saveBlob(filename, type, text) {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function safeReadRecent() {
  try {
    const raw = localStorage.getItem(RECENT_KEY);
    return raw ? JSON.parse(raw) : [];
  } catch {
    return [];
  }
}

function safeWriteRecent(value) {
  try {
    localStorage.setItem(RECENT_KEY, JSON.stringify(value));
  } catch {}
}

export default {
  init() {
    const els = {
      item: document.getElementById('gc-item'),
      qty: document.getElementById('gc-qty'),
      unit: document.getElementById('gc-unit'),
      customUnit: document.getElementById('gc-custom-unit'),
      price: document.getElementById('gc-price'),
      category: document.getElementById('gc-category'),
      notes: document.getElementById('gc-notes'),
      statusInput: document.getElementById('gc-status-input'),
      budget: document.getElementById('gc-budget'),
      template: document.getElementById('gc-template'),
      loadTemplate: document.getElementById('gc-load-template'),
      add: document.getElementById('gc-add'),
      clear: document.getElementById('gc-clear'),
      copy: document.getElementById('gc-copy'),
      copySummary: document.getElementById('gc-copy-summary'),
      downloadTxt: document.getElementById('gc-download-txt'),
      downloadCsv: document.getElementById('gc-download-csv'),
      list: document.getElementById('gc-list'),
      recentLists: document.getElementById('gc-recent-lists'),
      count: document.getElementById('gc-count'),
      purchasedCount: document.getElementById('gc-purchased-count'),
      pendingCount: document.getElementById('gc-pending-count'),
      total: document.getElementById('gc-total'),
      budgetStat: document.getElementById('gc-budget-stat'),
      remaining: document.getElementById('gc-remaining'),
      budgetStatus: document.getElementById('gc-budget-status'),
      status: document.getElementById('gc-status'),
      listSubtitle: document.getElementById('gc-list-subtitle'),
    };

    let items = [];
    let recentLists = safeReadRecent();
    let autosaveTimer = 0;

    function updateCustomUnitState() {
      const enabled = els.unit.value === 'custom';
      els.customUnit.disabled = !enabled;
      if (!enabled) els.customUnit.value = '';
    }

    function serializeState() {
      return {
        id: uid(),
        savedAt: new Date().toISOString(),
        budget: Number(els.budget.value) || 0,
        itemCount: items.length,
        items: items.map((item) => ({ ...item })),
      };
    }

    function saveRecentSnapshot() {
      if (!items.length) return;
      const snapshot = serializeState();
      recentLists = [
        snapshot,
        ...recentLists.filter((entry) => {
          const sameBudget = Number(entry.budget || 0) === Number(snapshot.budget || 0);
          const sameItems = JSON.stringify(entry.items || []) === JSON.stringify(snapshot.items || []);
          return !(sameBudget && sameItems);
        }),
      ].slice(0, 10);
      safeWriteRecent(recentLists);
      renderRecentLists();
    }

    function queueRecentSnapshot() {
      window.clearTimeout(autosaveTimer);
      autosaveTimer = window.setTimeout(saveRecentSnapshot, 700);
    }

    function summary() {
      // A skipped item is not bought, so it does not count.
      const total = items.reduce((sum, item) => sum + (item.status === 'skipped' ? 0 : lineTotal(item)), 0);
      const purchased = items.filter((item) => item.status === 'purchased').length;
      const skipped = items.filter((item) => item.status === 'skipped').length;
      const pending = items.filter((item) => item.status !== 'purchased' && item.status !== 'skipped').length;
      const budget = Number(els.budget.value) || 0;
      const remaining = budget ? budget - total : null;
      return { total, purchased, pending, skipped, budget, remaining };
    }

    function buildListText() {
      const { total, purchased, pending, budget, remaining } = summary();
      const lines = items.map((item, index) =>
        `${index + 1}. ${item.name} [${item.category}] - ${lineDetail(item)} = ${money(lineTotal(item))} (${item.status})${item.notes ? ` - ${item.notes}` : ''}`
      );
      lines.push('');
      lines.push(`Items: ${items.length}`);
      lines.push(`Purchased: ${purchased}`);
      lines.push(`Pending: ${pending}`);
      lines.push(`Total Cost: ${money(total)}`);
      if (budget) {
        lines.push(`Budget: ${money(budget)}`);
        lines.push(remaining >= 0 ? `Remaining Budget: ${money(remaining)}` : `Over Budget: ${money(Math.abs(remaining))}`);
      }
      return lines.join('\n');
    }

    function buildSummaryText() {
      const { total, purchased, pending, budget, remaining } = summary();
      const lines = [
        'Grocery List + Price Calculator',
        `Items: ${items.length}`,
        `Purchased: ${purchased}`,
        `Pending: ${pending}`,
        `Total Cost: ${money(total)}`,
      ];
      if (budget) {
        lines.push(`Budget: ${money(budget)}`);
        lines.push(remaining >= 0 ? `Remaining Budget: ${money(remaining)}` : `Over Budget: ${money(Math.abs(remaining))}`);
      }
      return lines.join('\n');
    }

    function buildCsv() {
      const rows = [
        ['Item Name', 'Quantity', 'Unit', 'Price Per Unit', 'Category', 'Notes', 'Status', 'Item Total'],
        ...items.map((item) => [
          item.name,
          quantity(item.qty),
          unitLabel(item.unit, item.customUnit, item.qty),
          money(item.price),
          item.category,
          item.notes,
          item.status,
          money(lineTotal(item)),
        ]),
      ];
      return rows.map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
    }

    function renderRecentLists() {
      els.recentLists.replaceChildren();
      if (!recentLists.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No recent lists saved yet.';
        els.recentLists.appendChild(empty);
        return;
      }

      recentLists.forEach((entry) => {
        const row = document.createElement('div');
        row.className = 'grocery-recent-row';

        const meta = document.createElement('div');
        meta.className = 'grocery-recent-meta';
        const title = document.createElement('strong');
        title.textContent = `${entry.itemCount || 0} items`;
        const subtitle = document.createElement('span');
        const date = new Date(entry.savedAt);
        subtitle.textContent = `${date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' })} · Budget ${entry.budget ? money(entry.budget) : '-'}`;
        meta.append(title, subtitle);

        const load = document.createElement('button');
        load.className = 'btn btn-secondary';
        load.type = 'button';
        load.textContent = 'Load';
        load.onclick = () => {
          items = (entry.items || []).map((item) => ({ ...item }));
          els.budget.value = entry.budget || '';
          render();
        };

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.onclick = () => {
          recentLists = recentLists.filter((item) => item.id !== entry.id);
          safeWriteRecent(recentLists);
          renderRecentLists();
        };

        row.append(meta, load, remove);
        els.recentLists.appendChild(row);
      });
    }

    function render() {
      els.list.replaceChildren();
      const { total, purchased, pending, budget, remaining } = summary();

      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No grocery items added yet.';
        els.list.appendChild(empty);
      }

      items.forEach((item, index) => {
        const row = document.createElement('div');
        row.className = 'grocery-row grocery-card';

        const main = document.createElement('div');
        main.className = 'grocery-row-main';

        const status = document.createElement('select');
        status.className = 'grocery-inline-select';
        status.innerHTML = `
          <option value="pending">Pending</option>
          <option value="purchased">Purchased</option>
          <option value="skipped">Skipped</option>
        `;
        status.value = item.status;
        status.onchange = () => {
          item.status = status.value;
          render();
          queueRecentSnapshot();
        };

        const meta = document.createElement('div');
        meta.className = 'grocery-row-meta';
        const name = document.createElement('strong');
        name.textContent = item.name;
        const detail = document.createElement('span');
        detail.textContent = `${item.category} · ${lineDetail(item)}${item.notes ? ` · ${item.notes}` : ''}`;
        meta.append(name, detail);

        const totalValue = document.createElement('strong');
        totalValue.className = 'grocery-row-total';
        totalValue.textContent = money(lineTotal(item));

        const actions = document.createElement('div');
        actions.className = 'grocery-row-actions';

        const duplicate = document.createElement('button');
        duplicate.className = 'btn btn-secondary';
        duplicate.type = 'button';
        duplicate.textContent = 'Duplicate';
        duplicate.onclick = () => {
          items.splice(index + 1, 0, { ...item, id: uid(), status: 'pending' });
          render();
          queueRecentSnapshot();
        };

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Delete';
        remove.onclick = () => {
          items.splice(index, 1);
          render();
          queueRecentSnapshot();
        };

        actions.append(duplicate, remove);
        main.append(status, meta, totalValue, actions);
        row.append(main);
        els.list.appendChild(row);
      });

      els.count.textContent = String(items.length);
      els.purchasedCount.textContent = String(purchased);
      els.pendingCount.textContent = String(pending);
      els.total.textContent = money(total);
      els.budgetStat.textContent = budget ? money(budget) : '-';
      els.remaining.textContent = budget ? money(Math.abs(remaining)) : '-';
      els.listSubtitle.textContent = `${items.length} items ready`;

      if (!budget) {
        els.budgetStatus.textContent = 'No budget set';
        els.status.textContent = 'Your shopping lists stay on your device. No data is uploaded.';
      } else if (remaining >= 0) {
        els.budgetStatus.textContent = `Remaining ${money(remaining)}`;
        els.status.textContent = `Within budget by ${money(remaining)}.`;
      } else {
        els.budgetStatus.textContent = `Over by ${money(Math.abs(remaining))}`;
        els.status.textContent = `Budget warning: over by ${money(Math.abs(remaining))}.`;
      }
    }

    function addItem() {
      const name = els.item.value.trim();
      const qty = Number(els.qty.value);
      const unit = els.unit.value;
      const customUnit = els.customUnit.value.trim();
      const price = Number(els.price.value);
      if (!name) return UI.showError('Enter an item name.');
      if (!Number.isFinite(qty) || qty <= 0) return UI.showError('Enter a valid quantity.');
      if (!Number.isFinite(price) || price < 0) return UI.showError('Enter a valid price.');
      if (unit === 'custom' && !customUnit) return UI.showError('Enter a custom unit name.');

      items.push({
        id: uid(),
        name,
        qty,
        unit,
        customUnit,
        price,
        category: els.category.value,
        notes: els.notes.value.trim(),
        status: els.statusInput.value,
      });

      els.item.value = '';
      els.qty.value = '1';
      els.unit.value = 'piece';
      els.customUnit.value = '';
      els.price.value = '';
      els.category.value = 'Groceries';
      els.notes.value = '';
      els.statusInput.value = 'pending';
      updateCustomUnitState();
      els.item.focus();
      render();
      queueRecentSnapshot();
    }

    function clearList() {
      if (!items.length) return UI.showToast('The list is already empty.');
      const before = items;
      items = [];
      render();
      UI.showUndo('List cleared.', () => { items = before; render(); });
    }

    function loadTemplate() {
      const key = els.template.value;
      const template = TEMPLATES[key];
      if (!template) return;
      items = template.items.map((item) => ({ ...item, id: uid() }));
      els.budget.value = template.budget || '';
      render();
      queueRecentSnapshot();
    }

    els.unit.addEventListener('change', updateCustomUnitState);
    els.add.onclick = addItem;
    els.clear.onclick = clearList;
    els.loadTemplate.onclick = loadTemplate;
    els.budget.addEventListener('input', () => {
      render();
      queueRecentSnapshot();
    });

    [els.item, els.qty, els.unit, els.customUnit, els.price, els.category, els.notes].forEach((el) => {
      el.addEventListener('keydown', (event) => {
        if (event.key === 'Enter') addItem();
      });
    });

    els.copy.onclick = () => {
      if (!items.length) return UI.showError('Add items first.');
      return UI.copyText(buildListText(), 'Shopping list copied.');
    };
    els.copySummary.onclick = () => {
      if (!items.length) return UI.showError('Add items first.');
      return UI.copyText(buildSummaryText(), 'Shopping summary copied.');
    };
    els.downloadTxt.onclick = () => {
      if (!items.length) return UI.showError('Add items first.');
      saveBlob('grocery-list.txt', 'text/plain;charset=utf-8', buildListText());
      UI.showSuccess('TXT downloaded.');
    };
    els.downloadCsv.onclick = () => {
      if (!items.length) return UI.showError('Add items first.');
      saveBlob('grocery-list.csv', 'text/csv;charset=utf-8', buildCsv());
      UI.showSuccess('CSV downloaded.');
    };

    updateCustomUnitState();
    renderRecentLists();
    render();
  },
};
