import { UI } from '../core/ui.js';

const FAVORITES_KEY = 'pt-unit-converter-favorites';
const HISTORY_KEY = 'pt-unit-converter-history';

const CATEGORIES = {
  length: {
    label: 'Length',
    units: {
      'Millimeter': 0.001,
      'Centimeter': 0.01,
      'Meter': 1,
      'Kilometer': 1000,
      'Inch': 0.0254,
      'Foot': 0.3048,
      'Yard': 0.9144,
      'Mile': 1609.344,
      'Nautical Mile': 1852,
    },
    defaultFrom: 'Kilometer',
    defaultTo: 'Mile',
    popular: [
      ['Kilometer', 'Mile'],
      ['Foot', 'Meter'],
      ['Centimeter', 'Foot'],
      ['Mile', 'Kilometer'],
    ],
  },
  weight: {
    label: 'Weight',
    units: {
      'Milligram': 0.000001,
      'Gram': 0.001,
      'Kilogram': 1,
      'Ton': 1000,
      'Ounce': 0.028349523125,
      'Pound': 0.45359237,
      'Stone': 6.35029318,
    },
    defaultFrom: 'Kilogram',
    defaultTo: 'Pound',
    popular: [
      ['Kilogram', 'Pound'],
      ['Gram', 'Kilogram'],
      ['Pound', 'Kilogram'],
      ['Stone', 'Kilogram'],
    ],
  },
  temperature: {
    label: 'Temperature',
    custom: true,
    units: {
      'Celsius': 'C',
      'Fahrenheit': 'F',
      'Kelvin': 'K',
    },
    defaultFrom: 'Celsius',
    defaultTo: 'Fahrenheit',
    popular: [
      ['Celsius', 'Fahrenheit'],
      ['Fahrenheit', 'Celsius'],
      ['Celsius', 'Kelvin'],
      ['Kelvin', 'Celsius'],
    ],
  },
  area: {
    label: 'Area',
    units: {
      'Square Meter': 1,
      'Square Kilometer': 1000000,
      'Square Foot': 0.09290304,
      'Square Yard': 0.83612736,
      'Acre': 4046.8564224,
      'Hectare': 10000,
    },
    defaultFrom: 'Square Meter',
    defaultTo: 'Square Foot',
    popular: [
      ['Square Meter', 'Square Foot'],
      ['Acre', 'Hectare'],
      ['Hectare', 'Acre'],
      ['Square Kilometer', 'Square Meter'],
    ],
  },
  volume: {
    label: 'Volume',
    units: {
      'Milliliter': 0.001,
      'Liter': 1,
      'Cubic Meter': 1000,
      'Cup': 0.2365882365,
      'Pint': 0.473176473,
      'Gallon': 3.785411784,
    },
    defaultFrom: 'Liter',
    defaultTo: 'Gallon',
    popular: [
      ['Liter', 'Gallon'],
      ['Milliliter', 'Liter'],
      ['Cup', 'Milliliter'],
      ['Gallon', 'Liter'],
    ],
  },
  speed: {
    label: 'Speed',
    units: {
      'km/h': 0.2777777778,
      'mph': 0.44704,
      'm/s': 1,
      'knots': 0.5144444444,
    },
    defaultFrom: 'km/h',
    defaultTo: 'mph',
    popular: [
      ['km/h', 'mph'],
      ['mph', 'km/h'],
      ['m/s', 'km/h'],
      ['knots', 'km/h'],
    ],
  },
  time: {
    label: 'Time',
    units: {
      'Second': 1,
      'Minute': 60,
      'Hour': 3600,
      'Day': 86400,
      'Week': 604800,
      'Month': 2629800,
      'Year': 31557600,
    },
    defaultFrom: 'Hour',
    defaultTo: 'Minute',
    popular: [
      ['Hour', 'Minute'],
      ['Day', 'Hour'],
      ['Week', 'Day'],
      ['Month', 'Day'],
    ],
  },
  'data-storage': {
    label: 'Data Storage',
    units: {
      'Bit': 0.125,
      'Byte': 1,
      'KB': 1000,
      'MB': 1000000,
      'GB': 1000000000,
      'TB': 1000000000000,
      'PB': 1000000000000000,
    },
    defaultFrom: 'GB',
    defaultTo: 'MB',
    popular: [
      ['GB', 'MB'],
      ['MB', 'KB'],
      ['TB', 'GB'],
      ['Byte', 'Bit'],
    ],
  },
  energy: {
    label: 'Energy',
    units: {
      'Joule': 1,
      'Kilojoule': 1000,
      'Calorie': 4.184,
      'Kilocalorie': 4184,
      'Watt-hour': 3600,
      'Kilowatt-hour': 3600000,
    },
    defaultFrom: 'Kilocalorie',
    defaultTo: 'Kilojoule',
    popular: [
      ['Kilocalorie', 'Kilojoule'],
      ['Joule', 'Watt-hour'],
      ['Kilowatt-hour', 'Joule'],
      ['Calorie', 'Joule'],
    ],
  },
  pressure: {
    label: 'Pressure',
    units: {
      'Pascal': 1,
      'Bar': 100000,
      'PSI': 6894.757293168,
      'Atmosphere': 101325,
    },
    defaultFrom: 'Bar',
    defaultTo: 'PSI',
    popular: [
      ['Bar', 'PSI'],
      ['PSI', 'Bar'],
      ['Atmosphere', 'Bar'],
      ['Pascal', 'Bar'],
    ],
  },
  'fuel-economy': {
    label: 'Fuel Economy',
    custom: true,
    units: {
      'km/L': 'KML',
      'L/100km': 'L100',
      'MPG (US)': 'MPGUS',
      'MPG (UK)': 'MPGUK',
    },
    defaultFrom: 'km/L',
    defaultTo: 'MPG (US)',
    popular: [
      ['km/L', 'MPG (US)'],
      ['L/100km', 'km/L'],
      ['MPG (US)', 'km/L'],
      ['MPG (UK)', 'km/L'],
    ],
  },
};

const CATEGORY_ORDER = Object.keys(CATEGORIES);

function safeRead(key, fallback) {
  try {
    const raw = localStorage.getItem(key);
    return raw ? JSON.parse(raw) : fallback;
  } catch {
    return fallback;
  }
}

function safeWrite(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch {}
}

function roundValue(value) {
  return Math.round((Number(value) || 0) * 1000000) / 1000000;
}

function fmt(value) {
  const number = Number(value) || 0;
  if (Math.abs(number) >= 1e15 || (Math.abs(number) > 0 && Math.abs(number) < 0.0001)) {
    return number.toExponential(4).replace(/\.?0+e/, 'e');
  }
  return number.toLocaleString('en-US', {
    maximumFractionDigits: 6,
  });
}

function sentenceCase(value) {
  return String(value || '').trim();
}

function convertTemperature(value, from, to) {
  let celsius = 0;
  if (from === 'Celsius') celsius = value;
  if (from === 'Fahrenheit') celsius = (value - 32) * 5 / 9;
  if (from === 'Kelvin') celsius = value - 273.15;
  if (to === 'Celsius') return celsius;
  if (to === 'Fahrenheit') return (celsius * 9 / 5) + 32;
  return celsius + 273.15;
}

function fuelToBase(value, unit) {
  if (unit === 'km/L') return value;
  if (unit === 'L/100km') return value ? 100 / value : 0;
  if (unit === 'MPG (US)') return value * 0.4251437075;
  return value * 0.3540061899;
}

function fuelFromBase(value, unit) {
  if (unit === 'km/L') return value;
  if (unit === 'L/100km') return value ? 100 / value : 0;
  if (unit === 'MPG (US)') return value / 0.4251437075;
  return value / 0.3540061899;
}

function convert(categoryId, value, from, to) {
  const category = CATEGORIES[categoryId];
  if (!category) return 0;
  if (categoryId === 'temperature') return convertTemperature(value, from, to);
  if (categoryId === 'fuel-economy') {
    return fuelFromBase(fuelToBase(value, from), to);
  }
  const baseValue = value * category.units[from];
  return baseValue / category.units[to];
}

function pluralize(unit, value) {
  const count = Math.abs(Number(value));
  if (unit === 'Foot') return count === 1 ? unit : 'Feet';
  if (unit === 'Inch') return count === 1 ? unit : 'Inches';
  if (['Mile', 'Yard', 'Meter', 'Kilometer', 'Centimeter', 'Millimeter', 'Second', 'Minute', 'Hour', 'Day', 'Week', 'Month', 'Year', 'Liter', 'Cup', 'Pint', 'Gallon', 'Joule', 'Calorie', 'Watt-hour', 'Bar', 'Atmosphere', 'Byte', 'Bit', 'Pound', 'Ounce', 'Stone', 'Gram', 'Kilogram', 'Milligram', 'Ton'].includes(unit)) {
    return count === 1 ? unit : `${unit}s`;
  }
  return unit;
}

export default {
  init() {
    const els = {
      categoryLabel: document.getElementById('uc-category-label'),
      rangeLabel: document.getElementById('uc-range-label'),
      directionLabel: document.getElementById('uc-direction-label'),
      value: document.getElementById('uc-value'),
      from: document.getElementById('uc-from'),
      to: document.getElementById('uc-to'),
      swap: document.getElementById('uc-swap'),
      result: document.getElementById('uc-result'),
      resultLabel: document.getElementById('uc-result-label'),
      primaryInput: document.getElementById('uc-primary-input'),
      inputStat: document.getElementById('uc-input-stat'),
      outputStat: document.getElementById('uc-output-stat'),
      fromStat: document.getElementById('uc-from-stat'),
      toStat: document.getElementById('uc-to-stat'),
      multiple: document.getElementById('uc-multiple'),
      multipleResults: document.getElementById('uc-multiple-results'),
      favorites: document.getElementById('uc-favorites'),
      history: document.getElementById('uc-history'),
      popularRow: document.getElementById('uc-popular-row'),
      copyResult: document.getElementById('uc-copy-result'),
      copyAll: document.getElementById('uc-copy-all'),
      shareResult: document.getElementById('uc-share-result'),
      saveFavorite: document.getElementById('uc-save-favorite'),
    };

    const categoryButtons = Array.from(document.querySelectorAll('#uc-category-grid [data-category]'));
    let categoryId = 'length';
    let favorites = safeRead(FAVORITES_KEY, []);
    let history = safeRead(HISTORY_KEY, []);
    let lastSummary = '';
    let lastAllResults = '';
    let historyTimer = 0;

    function setCategory(nextCategory) {
      categoryId = nextCategory;
      const category = CATEGORIES[categoryId];
      if (!category) return;

      categoryButtons.forEach((button) => {
        button.classList.toggle('is-active', button.dataset.category === categoryId);
      });

      els.categoryLabel.textContent = category.label;
      const unitNames = Object.keys(category.units);
      els.from.replaceChildren();
      els.to.replaceChildren();
      unitNames.forEach((unit) => {
        els.from.add(new Option(unit, unit));
        els.to.add(new Option(unit, unit));
      });
      els.from.value = category.defaultFrom || unitNames[0];
      els.to.value = category.defaultTo || unitNames[Math.min(1, unitNames.length - 1)];
      renderPopular();
      render();
    }

    function renderPopular() {
      const category = CATEGORIES[categoryId];
      els.popularRow.replaceChildren();
      category.popular.forEach(([from, to]) => {
        const button = document.createElement('button');
        button.className = 'btn btn-secondary';
        button.type = 'button';
        button.textContent = `${from} -> ${to}`;
        button.onclick = () => {
          els.from.value = from;
          els.to.value = to;
          render(true);
        };
        els.popularRow.appendChild(button);
      });
    }

    function currentValue() {
      return Number.parseFloat(els.value.value) || 0;
    }

    function buildSummary(value, from, to, result) {
      const category = CATEGORIES[categoryId];
      return [
        'Unit Converter',
        `Category: ${category.label}`,
        `Input: ${fmt(value)} ${sentenceCase(from)}`,
        `Converted: ${fmt(result)} ${sentenceCase(to)}`,
      ].join('\n');
    }

    function buildAllResults(value, from, resultMap) {
      const category = CATEGORIES[categoryId];
      const lines = [
        'Unit Converter',
        `Category: ${category.label}`,
        `Input: ${fmt(value)} ${sentenceCase(from)}`,
      ];
      resultMap.forEach(({ unit, value: converted }) => {
        lines.push(`${unit}: ${fmt(converted)}`);
      });
      return lines.join('\n');
    }

    function remember(value, from, to, result) {
      const record = {
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        categoryId,
        value: roundValue(value),
        from,
        to,
        result: roundValue(result),
      };
      history = [record, ...history.filter((item) => !(item.categoryId === record.categoryId && item.value === record.value && item.from === record.from && item.to === record.to))].slice(0, 10);
      safeWrite(HISTORY_KEY, history);
      renderHistory();
    }

    function renderFavorites() {
      els.favorites.replaceChildren();
      if (!favorites.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No favorite conversions saved yet.';
        els.favorites.appendChild(empty);
        return;
      }

      favorites.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'unit-converter-row';

        const meta = document.createElement('div');
        meta.className = 'unit-converter-row-meta';
        const strong = document.createElement('strong');
        strong.textContent = `${item.from} -> ${item.to}`;
        const sub = document.createElement('span');
        sub.textContent = CATEGORIES[item.categoryId]?.label || 'Saved conversion';
        meta.append(strong, sub);

        const use = document.createElement('button');
        use.className = 'btn btn-secondary';
        use.type = 'button';
        use.textContent = 'Use';
        use.onclick = () => {
          setCategory(item.categoryId);
          els.from.value = item.from;
          els.to.value = item.to;
          render();
        };

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.onclick = () => {
          favorites = favorites.filter((entry) => entry.id !== item.id);
          safeWrite(FAVORITES_KEY, favorites);
          renderFavorites();
        };

        row.append(meta, use, remove);
        els.favorites.appendChild(row);
      });
    }

    function renderHistory() {
      els.history.replaceChildren();
      if (!history.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'No recent conversions yet.';
        els.history.appendChild(empty);
        return;
      }

      history.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'unit-converter-row';

        const meta = document.createElement('div');
        meta.className = 'unit-converter-row-meta';
        const strong = document.createElement('strong');
        strong.textContent = `${fmt(item.value)} ${item.from} -> ${fmt(item.result)} ${item.to}`;
        const sub = document.createElement('span');
        sub.textContent = CATEGORIES[item.categoryId]?.label || 'Recent conversion';
        meta.append(strong, sub);

        const use = document.createElement('button');
        use.className = 'btn btn-secondary';
        use.type = 'button';
        use.textContent = 'Reuse';
        use.onclick = () => {
          setCategory(item.categoryId);
          els.value.value = String(item.value);
          els.from.value = item.from;
          els.to.value = item.to;
          render();
        };

        row.append(meta, use);
        els.history.appendChild(row);
      });
    }

    function renderMultipleResults(value, from) {
      els.multipleResults.replaceChildren();
      if (!els.multiple.checked) {
        els.multipleResults.classList.add('hidden');
        return [];
      }

      els.multipleResults.classList.remove('hidden');
      const units = Object.keys(CATEGORIES[categoryId].units).filter((unit) => unit !== from);
      const results = units.map((unit) => ({ unit, value: convert(categoryId, value, from, unit) }));
      results.forEach((item) => {
        const metric = document.createElement('div');
        metric.className = 'metric';
        const label = document.createElement('span');
        label.textContent = item.unit;
        const strong = document.createElement('strong');
        strong.textContent = fmt(item.value);
        metric.append(label, strong);
        els.multipleResults.appendChild(metric);
      });
      return results;
    }

    function render(storeHistory = false) {
      const from = els.from.value;
      const to = els.to.value;
      if (!from || !to) return;
      const value = currentValue();
      const result = convert(categoryId, value, from, to);
      const category = CATEGORIES[categoryId];
      const multipleResults = renderMultipleResults(value, from);

      els.rangeLabel.textContent = `${from} to ${to}`;
      els.directionLabel.textContent = `${fmt(value)} ${from} = ${fmt(result)} ${to}`;
      els.primaryInput.textContent = `${fmt(value)} ${pluralize(from, value)}`;
      els.result.textContent = fmt(result);
      els.resultLabel.textContent = pluralize(to, result);
      els.inputStat.textContent = fmt(value);
      els.outputStat.textContent = fmt(result);
      els.fromStat.textContent = from;
      els.toStat.textContent = to;

      lastSummary = buildSummary(value, from, to, result);
      lastAllResults = buildAllResults(value, from, multipleResults.length ? multipleResults : [{ unit: to, value: result }]);

      if (storeHistory) remember(value, from, to, result);
      els.categoryLabel.textContent = category.label;
    }

    function saveFavorite() {
      const from = els.from.value;
      const to = els.to.value;
      const exists = favorites.find((item) => item.categoryId === categoryId && item.from === from && item.to === to);
      if (exists) {
        UI.showError('This favorite is already saved.');
        return;
      }
      favorites = [{
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
        categoryId,
        from,
        to,
      }, ...favorites].slice(0, 12);
      safeWrite(FAVORITES_KEY, favorites);
      renderFavorites();
      UI.showSuccess('Favorite saved.');
    }

    function queueHistoryCommit() {
      window.clearTimeout(historyTimer);
      historyTimer = window.setTimeout(() => render(true), 650);
    }

    categoryButtons.forEach((button) => {
      button.addEventListener('click', () => setCategory(button.dataset.category));
    });

    els.value.addEventListener('input', () => {
      render(false);
      queueHistoryCommit();
    });
    els.value.addEventListener('blur', () => render(true));
    els.from.addEventListener('change', () => render(true));
    els.to.addEventListener('change', () => render(true));
    els.multiple.addEventListener('change', () => render(false));
    els.swap.addEventListener('click', () => {
      const from = els.from.value;
      els.from.value = els.to.value;
      els.to.value = from;
      render(true);
    });

    els.copyResult.onclick = () => UI.copyText(lastSummary, 'Conversion copied.');
    els.copyAll.onclick = () => UI.copyText(lastAllResults, 'All results copied.');
    els.shareResult.onclick = async () => {
      if (navigator.share) {
        try {
          await navigator.share({ title: 'Unit Converter', text: lastSummary });
          return;
        } catch {}
      }
      return UI.copyText(lastSummary, 'Share is unavailable here. Conversion copied instead.');
    };
    els.saveFavorite.onclick = saveFavorite;

    renderFavorites();
    renderHistory();
    setCategory(categoryId);
    render(false);
  },
};
