export const round2 = (value) => Math.round((Number(value) || 0) * 1_000_000) / 1_000_000;

export function formatNumber(value) {
  const rounded = round2(value);
  if (!Number.isFinite(rounded)) return 'Not defined';
  return rounded.toLocaleString(undefined, {
    maximumFractionDigits: 6,
    minimumFractionDigits: Number.isInteger(rounded) ? 0 : 2,
  });
}

export function formatPercent(value) {
  if (value === null || !Number.isFinite(value)) return 'Not defined';
  return `${formatNumber(value)}%`;
}

export function calculatePercentageChange(originalValue, newValue) {
  const original = Number(originalValue) || 0;
  const next = Number(newValue) || 0;
  const absoluteDifference = round2(next - original);
  const direction = absoluteDifference > 0 ? 'Increase' : absoluteDifference < 0 ? 'Decrease' : 'No Change';
  const percentageChange = original === 0
    ? (next === 0 ? 0 : null)
    : round2((absoluteDifference / Math.abs(original)) * 100);

  return {
    original,
    newValue: next,
    percentageChange,
    absoluteDifference,
    direction,
  };
}

export function calculateReverseOriginal(finalValue, percentChange, direction) {
  const final = Number(finalValue) || 0;
  const percent = Math.max(0, Number(percentChange) || 0);
  const factor = direction === 'decrease' ? 1 - (percent / 100) : 1 + (percent / 100);

  if (factor === 0) return null;
  return round2(final / factor);
}

export function calculatePercentageDifference(valueA, valueB) {
  const a = Number(valueA) || 0;
  const b = Number(valueB) || 0;
  const denominator = (Math.abs(a) + Math.abs(b)) / 2;
  if (denominator === 0) return 0;
  return round2((Math.abs(a - b) / denominator) * 100);
}

const numberFrom = (el) => Number.parseFloat(el?.value) || 0;

function setText(el, value) {
  if (el) el.textContent = value;
}

export default {
  init() {
    const els = {
      original: document.getElementById('pc-original'),
      newValue: document.getElementById('pc-new'),
      percentChange: document.getElementById('pc-percent-change'),
      absoluteDifference: document.getElementById('pc-absolute-difference'),
      direction: document.getElementById('pc-direction'),
      status: document.getElementById('pc-status'),
      reverseFinal: document.getElementById('pc-reverse-final'),
      reversePercent: document.getElementById('pc-reverse-percent'),
      reverseDirection: document.getElementById('pc-reverse-direction'),
      reverseOriginalResult: document.getElementById('pc-reverse-original-result'),
      differenceA: document.getElementById('pc-difference-a'),
      differenceB: document.getElementById('pc-difference-b'),
      percentageDifference: document.getElementById('pc-percentage-difference'),
    };

    const renderMain = () => {
      const result = calculatePercentageChange(numberFrom(els.original), numberFrom(els.newValue));
      setText(els.percentChange, formatPercent(result.percentageChange));
      setText(els.absoluteDifference, formatNumber(result.absoluteDifference));
      setText(els.direction, result.direction);

      if (result.percentageChange === null) {
        els.status.textContent = 'Percentage change is not defined when the original value is 0.';
        els.status.classList.add('status-warning');
      } else if (!result.original && !result.newValue) {
        els.status.textContent = 'Enter original and new values to calculate the change instantly.';
        els.status.classList.remove('status-warning');
      } else {
        els.status.textContent = 'Percentage change is ready.';
        els.status.classList.remove('status-warning');
      }
    };

    const renderReverse = () => {
      const original = calculateReverseOriginal(
        numberFrom(els.reverseFinal),
        numberFrom(els.reversePercent),
        els.reverseDirection.value,
      );
      setText(els.reverseOriginalResult, original === null ? 'Not defined' : formatNumber(original));
    };

    const renderDifference = () => {
      const difference = calculatePercentageDifference(numberFrom(els.differenceA), numberFrom(els.differenceB));
      setText(els.percentageDifference, formatPercent(difference));
    };

    const render = () => {
      renderMain();
      renderReverse();
      renderDifference();
    };

    [
      els.original,
      els.newValue,
      els.reverseFinal,
      els.reversePercent,
      els.reverseDirection,
      els.differenceA,
      els.differenceB,
    ].forEach((el) => {
      el?.addEventListener('input', render);
      el?.addEventListener('change', render);
    });

    els.original?.focus();
    render();
  },
};
