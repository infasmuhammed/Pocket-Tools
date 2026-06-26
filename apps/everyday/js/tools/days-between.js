const DAY_MS = 24 * 60 * 60 * 1000;

const MODES = {
  between: {
    label: 'Days Between Dates',
    startLabel: 'Start Date',
    endLabel: 'End Date',
  },
  age: {
    label: 'Age Calculator',
    startLabel: 'Birth Date',
    endLabel: 'Age On',
  },
  countdown: {
    label: 'Countdown',
    startLabel: 'From Date',
    endLabel: 'Target Date',
  },
};

export function parseDateInput(value) {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(value || ''));
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const date = new Date(Date.UTC(year, month - 1, day));
  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }
  return {
    year,
    month,
    day,
    dayNumber: Math.trunc(date.getTime() / DAY_MS),
    value: `${match[1]}-${match[2]}-${match[3]}`,
  };
}

export function isoFromParts(parts) {
  const year = String(parts.year).padStart(4, '0');
  const month = String(parts.month).padStart(2, '0');
  const day = String(parts.day).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function partsFromDayNumber(dayNumber) {
  const date = new Date(dayNumber * DAY_MS);
  return {
    year: date.getUTCFullYear(),
    month: date.getUTCMonth() + 1,
    day: date.getUTCDate(),
    dayNumber,
    value: date.toISOString().slice(0, 10),
  };
}

export function addDays(parts, days) {
  return partsFromDayNumber(parts.dayNumber + days);
}

function lastDayOfMonth(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function addMonthsClamped(parts, monthsToAdd) {
  const monthIndex = parts.year * 12 + (parts.month - 1) + monthsToAdd;
  const year = Math.floor(monthIndex / 12);
  const month = (monthIndex % 12) + 1;
  const day = Math.min(parts.day, lastDayOfMonth(year, month));
  return parseDateInput(`${String(year).padStart(4, '0')}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
}

function orderedDates(startValue, endValue) {
  const start = parseDateInput(startValue);
  const end = parseDateInput(endValue);
  if (!start || !end) return null;
  return start.dayNumber <= end.dayNumber
    ? { start, end, from: start, to: end, direction: 'forward' }
    : { start, end, from: end, to: start, direction: 'backward' };
}

export function totalDaysBetween(startValue, endValue, includeStart = false) {
  const dates = orderedDates(startValue, endValue);
  if (!dates) return null;
  return dates.to.dayNumber - dates.from.dayNumber + (includeStart ? 1 : 0);
}

export function businessDayInfo(startValue, endValue, includeStart = false) {
  const dates = orderedDates(startValue, endValue);
  if (!dates) return { businessDays: 0, weekendDays: 0 };

  let businessDays = 0;
  let weekendDays = 0;
  const firstDay = dates.from.dayNumber + (includeStart ? 0 : 1);

  for (let dayNumber = firstDay; dayNumber <= dates.to.dayNumber; dayNumber += 1) {
    const day = new Date(dayNumber * DAY_MS).getUTCDay();
    if (day === 0 || day === 6) weekendDays += 1;
    else businessDays += 1;
  }

  return { businessDays, weekendDays };
}

export function calendarDuration(startValue, endValue, includeStart = false) {
  const dates = orderedDates(startValue, endValue);
  if (!dates) return { years: 0, months: 0, days: 0 };

  const end = includeStart ? addDays(dates.to, 1) : dates.to;
  let totalMonths = (end.year - dates.from.year) * 12 + (end.month - dates.from.month);
  let candidate = addMonthsClamped(dates.from, totalMonths);

  if (candidate.dayNumber > end.dayNumber) {
    totalMonths -= 1;
    candidate = addMonthsClamped(dates.from, totalMonths);
  }

  return {
    years: Math.floor(totalMonths / 12),
    months: totalMonths % 12,
    days: Math.max(0, end.dayNumber - candidate.dayNumber),
  };
}

export function formatNumber(value) {
  return Number(value || 0).toLocaleString('en-US');
}

function todayParts() {
  const now = new Date();
  return parseDateInput(`${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`);
}

function withYearOffset(parts, years) {
  const targetYear = parts.year + years;
  const day = Math.min(parts.day, lastDayOfMonth(targetYear, parts.month));
  return parseDateInput(`${String(targetYear).padStart(4, '0')}-${String(parts.month).padStart(2, '0')}-${String(day).padStart(2, '0')}`);
}

function plural(value, word) {
  return `${formatNumber(value)} ${word}${Number(value) === 1 ? '' : 's'}`;
}

export function calculateDateResult(startValue, endValue, options = {}) {
  const includeStart = options.includeStart === true;
  const businessMode = options.businessMode === true;
  const mode = MODES[options.mode] ? options.mode : 'between';
  const dates = orderedDates(startValue, endValue);
  if (!dates) return null;

  const totalDays = totalDaysBetween(startValue, endValue, includeStart);
  const business = businessDayInfo(startValue, endValue, includeStart);
  const duration = calendarDuration(startValue, endValue, includeStart);
  const primaryDays = businessMode && mode !== 'age' ? business.businessDays : totalDays;

  let mainLabel = businessMode && mode !== 'age' ? 'Business Days' : 'Total Days';
  let mainValue = `${formatNumber(primaryDays)} Days`;
  let direction = dates.direction === 'backward' ? `${formatNumber(primaryDays)} days apart` : `${formatNumber(primaryDays)} days`;

  if (mode === 'age') {
    mainLabel = 'Age';
    mainValue = `${formatNumber(duration.years)} Years`;
    direction = `${duration.years} years old`;
  } else if (mode === 'countdown') {
    mainLabel = businessMode ? 'Business Days' : dates.direction === 'forward' ? 'Days Remaining' : 'Days Since';
    direction = dates.direction === 'forward'
      ? `${formatNumber(primaryDays)} days remaining`
      : `${formatNumber(primaryDays)} days ago`;
  }

  return {
    mode,
    totalDays,
    businessDays: business.businessDays,
    weekendDays: business.weekendDays,
    hours: totalDays * 24,
    minutes: totalDays * 24 * 60,
    duration,
    mainLabel,
    mainValue,
    direction,
  };
}

export default {
  init() {
    const today = todayParts();
    const nextWeek = addDays(today, 7);
    const nextMonth = addDays(today, 30);
    const ageStart = withYearOffset(today, -25);

    const els = {
      modeLabel: document.getElementById('db-mode-label'),
      startLabel: document.getElementById('db-start-label-text'),
      endLabel: document.getElementById('db-end-label-text'),
      start: document.getElementById('db-start'),
      end: document.getElementById('db-end'),
      calculate: document.getElementById('db-calculate'),
      includeStart: document.getElementById('db-include-start'),
      businessMode: document.getElementById('db-business-mode'),
      error: document.getElementById('db-error'),
      directionLabel: document.getElementById('db-direction-label'),
      mainLabel: document.getElementById('db-main-label'),
      days: document.getElementById('db-days'),
      yearsPart: document.getElementById('db-years-part'),
      monthsPart: document.getElementById('db-months-part'),
      daysPart: document.getElementById('db-days-part'),
      businessDays: document.getElementById('db-business-days'),
      weekendDays: document.getElementById('db-weekend-days'),
      hours: document.getElementById('db-hours'),
      minutes: document.getElementById('db-minutes'),
    };

    const modeButtons = Array.from(document.querySelectorAll('[data-db-mode]'));
    let mode = 'between';

    function setMode(nextMode) {
      mode = MODES[nextMode] ? nextMode : 'between';
      const config = MODES[mode];
      els.modeLabel.textContent = config.label;
      els.startLabel.textContent = config.startLabel;
      els.endLabel.textContent = config.endLabel;
      modeButtons.forEach((button) => {
        const active = button.dataset.dbMode === mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', String(active));
      });

      if (mode === 'between') {
        els.start.value = isoFromParts(today);
        els.end.value = isoFromParts(nextWeek);
      } else if (mode === 'age') {
        els.start.value = isoFromParts(ageStart);
        els.end.value = isoFromParts(today);
        els.businessMode.checked = false;
      } else {
        els.start.value = isoFromParts(today);
        els.end.value = isoFromParts(nextMonth);
      }
      render();
    }

    function render() {
      const result = calculateDateResult(els.start.value, els.end.value, {
        mode,
        includeStart: els.includeStart.checked,
        businessMode: els.businessMode.checked,
      });

      if (!result) {
        els.error.classList.remove('hidden');
        els.directionLabel.textContent = 'Select dates';
        return;
      }

      els.error.classList.add('hidden');
      els.mainLabel.textContent = result.mainLabel;
      els.days.textContent = result.mainValue;
      els.directionLabel.textContent = result.direction;
      els.yearsPart.textContent = formatNumber(result.duration.years);
      els.monthsPart.textContent = formatNumber(result.duration.months);
      els.daysPart.textContent = formatNumber(result.duration.days);
      els.businessDays.textContent = formatNumber(result.businessDays);
      els.weekendDays.textContent = formatNumber(result.weekendDays);
      els.hours.textContent = formatNumber(result.hours);
      els.minutes.textContent = formatNumber(result.minutes);
    }

    modeButtons.forEach((button) => {
      button.addEventListener('click', () => setMode(button.dataset.dbMode || 'between'));
    });
    [els.start, els.end].forEach((input) => {
      input.addEventListener('input', render);
      input.addEventListener('change', render);
    });
    [els.includeStart, els.businessMode].forEach((input) => input.addEventListener('change', render));
    els.calculate.addEventListener('click', render);

    setMode('between');
  },
};
