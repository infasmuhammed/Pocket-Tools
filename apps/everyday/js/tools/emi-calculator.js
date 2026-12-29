import { formatMoney, mountCurrencyPicker } from '../core/currency.js?v=3c6b7e5874';

export const money = (value) => formatMoney(value);

export const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;

export function toMonths(tenure, unit) {
  const raw = Math.max(0, Number(tenure) || 0);
  return unit === 'years' ? Math.round(raw * 12) : Math.round(raw);
}

export function formatDuration(months) {
  const totalMonths = Math.max(0, Math.round(Number(months) || 0));
  const years = Math.floor(totalMonths / 12);
  const remMonths = totalMonths % 12;
  if (!years) return `${totalMonths} Month${totalMonths === 1 ? '' : 's'}`;
  if (!remMonths) return `${years} Year${years === 1 ? '' : 's'}`;
  return `${years} Year${years === 1 ? '' : 's'} ${remMonths} Month${remMonths === 1 ? '' : 's'}`;
}

export function calculateLoan(principal, annualRate, months) {
  const amount = Math.max(0, Number(principal) || 0);
  const rate = Math.max(0, Number(annualRate) || 0);
  const term = Math.max(0, Math.round(Number(months) || 0));

  if (!amount || !term) {
    return {
      monthlyEmi: 0,
      totalInterest: 0,
      totalPayment: 0,
    };
  }

  const monthlyRate = rate / 12 / 100;
  const monthlyEmi = monthlyRate === 0
    ? amount / term
    : (amount * monthlyRate) / -Math.expm1(-term * Math.log1p(monthlyRate)); // exact for tiny and huge rates
  const totalPayment = round2(monthlyEmi * term);
  const totalInterest = round2(Math.max(0, totalPayment - amount));

  return {
    monthlyEmi: round2(monthlyEmi),
    totalInterest,
    totalPayment,
  };
}

export function buildAmortizationSchedule(principal, annualRate, months) {
  const amount = Math.max(0, Number(principal) || 0);
  const rate = Math.max(0, Number(annualRate) || 0);
  const term = Math.max(0, Math.round(Number(months) || 0));
  const base = calculateLoan(amount, rate, term);

  if (!amount || !term) return [];

  const monthlyRate = rate / 12 / 100;
  let balance = amount;
  const schedule = [];

  for (let month = 1; month <= term; month += 1) {
    const interest = monthlyRate === 0 ? 0 : balance * monthlyRate;
    let principalPaid = base.monthlyEmi - interest;
    if (month === term || principalPaid > balance) principalPaid = balance;
    balance = Math.max(0, balance - principalPaid);

    schedule.push({
      month,
      emi: round2(base.monthlyEmi),
      principal: round2(principalPaid),
      interest: round2(interest),
      balance: round2(balance),
    });
  }

  return schedule;
}

export function simulateExtraPayment(principal, annualRate, months, extraAnnualPayment) {
  const amount = Math.max(0, Number(principal) || 0);
  const term = Math.max(0, Math.round(Number(months) || 0));
  const extra = Math.max(0, Number(extraAnnualPayment) || 0);
  const base = calculateLoan(amount, annualRate, term);

  if (!amount || !term || !extra) {
    return {
      interestSaved: 0,
      monthsSaved: 0,
      newMonths: term,
    };
  }

  const monthlyRate = Math.max(0, Number(annualRate) || 0) / 12 / 100;
  let balance = amount;
  let paidInterest = 0;
  let month = 0;

  while (balance > 0.01 && month < term) {
    month += 1;
    const interest = monthlyRate === 0 ? 0 : balance * monthlyRate;
    let principalPaid = base.monthlyEmi - interest;
    if (principalPaid <= 0) break;
    if (principalPaid > balance) principalPaid = balance;
    balance = Math.max(0, balance - principalPaid);
    paidInterest += interest;

    if (month % 12 === 0 && balance > 0) {
      balance = Math.max(0, balance - extra);
    }
  }

  return {
    interestSaved: round2(Math.max(0, base.totalInterest - paidInterest)),
    monthsSaved: Math.max(0, term - month),
    newMonths: month,
  };
}

export function compareLoans({ principal, optionA, optionB }) {
  const aMonths = toMonths(optionA.duration, optionA.unit);
  const bMonths = toMonths(optionB.duration, optionB.unit);
  const a = calculateLoan(principal, optionA.rate, aMonths);
  const b = calculateLoan(principal, optionB.rate, bMonths);
  const emiDifference = round2(Math.abs(a.monthlyEmi - b.monthlyEmi));
  const totalCostDifference = round2(Math.abs(a.totalPayment - b.totalPayment));
  let winner = 'No winner yet';

  if ((Number(principal) || 0) > 0 && aMonths > 0 && bMonths > 0) {
    if (a.totalPayment === b.totalPayment) winner = 'Both options tie';
    else winner = a.totalPayment < b.totalPayment ? 'Option A' : 'Option B';
  }

  return {
    optionA: a,
    optionB: b,
    emiDifference,
    totalCostDifference,
    winner,
  };
}

const MAX_MONTHS = 1200; // 100 years. A mistyped tenure must not build millions of rows.
const withinLimit = (months) => (months > MAX_MONTHS ? 0 : months);
const numberFrom = (el) => Math.max(0, Number.parseFloat(el?.value) || 0);
const hasNegativeValue = (els) => els.some((el) => Number.parseFloat(el?.value) < 0);

function setText(el, value) {
  if (el) el.textContent = value;
}

let stopCurrencyPicker = null;

export default {
  init() {
    const els = {
      principal: document.getElementById('emi-principal'),
      rate: document.getElementById('emi-rate'),
      tenure: document.getElementById('emi-tenure'),
      unitButtons: Array.from(document.querySelectorAll('[data-tenure-unit]')),
      status: document.getElementById('emi-status'),
      monthly: document.getElementById('emi-monthly'),
      totalInterest: document.getElementById('emi-total-interest'),
      totalPayment: document.getElementById('emi-total-payment'),
      extraAnnual: document.getElementById('emi-extra-annual'),
      extraInterestSaved: document.getElementById('emi-extra-interest-saved'),
      extraMonthsSaved: document.getElementById('emi-extra-months-saved'),
      extraNewDuration: document.getElementById('emi-extra-new-duration'),
      compareARate: document.getElementById('emi-compare-a-rate'),
      compareADuration: document.getElementById('emi-compare-a-duration'),
      compareAUnit: document.getElementById('emi-compare-a-unit'),
      compareBRate: document.getElementById('emi-compare-b-rate'),
      compareBDuration: document.getElementById('emi-compare-b-duration'),
      compareBUnit: document.getElementById('emi-compare-b-unit'),
      compareEmiDiff: document.getElementById('emi-compare-emi-diff'),
      compareTotalDiff: document.getElementById('emi-compare-total-diff'),
      compareWinner: document.getElementById('emi-compare-winner'),
      scheduleDetails: document.getElementById('emi-schedule-details'),
      scheduleBody: document.getElementById('emi-schedule-body'),
    };

    let tenureUnit = 'years';

    const getBaseInputs = () => {
      const principal = numberFrom(els.principal);
      const rate = numberFrom(els.rate);
      const months = withinLimit(toMonths(numberFrom(els.tenure), tenureUnit));
      return { principal, rate, months };
    };

    const renderSchedule = ({ principal, rate, months }) => {
      els.scheduleBody.replaceChildren();
      if (!els.scheduleDetails.open) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 5;
        cell.textContent = 'Open after entering loan details to see the schedule.';
        row.appendChild(cell);
        els.scheduleBody.appendChild(row);
        return;
      }

      const schedule = buildAmortizationSchedule(principal, rate, months);
      if (!schedule.length) {
        const row = document.createElement('tr');
        const cell = document.createElement('td');
        cell.colSpan = 5;
        cell.textContent = 'Enter a loan amount and tenure to see the schedule.';
        row.appendChild(cell);
        els.scheduleBody.appendChild(row);
        return;
      }

      schedule.forEach((item) => {
        const row = document.createElement('tr');
        [item.month, money(item.emi), money(item.principal), money(item.interest), money(item.balance)].forEach((value) => {
          const cell = document.createElement('td');
          cell.textContent = String(value);
          row.appendChild(cell);
        });
        els.scheduleBody.appendChild(row);
      });
    };

    const render = () => {
      const baseInputs = getBaseInputs();
      const base = calculateLoan(baseInputs.principal, baseInputs.rate, baseInputs.months);
      const extra = simulateExtraPayment(baseInputs.principal, baseInputs.rate, baseInputs.months, numberFrom(els.extraAnnual));
      const comparison = compareLoans({
        principal: baseInputs.principal,
        optionA: {
          rate: numberFrom(els.compareARate),
          duration: withinLimit(toMonths(numberFrom(els.compareADuration), els.compareAUnit.value)),
          unit: 'months',
        },
        optionB: {
          rate: numberFrom(els.compareBRate),
          duration: withinLimit(toMonths(numberFrom(els.compareBDuration), els.compareBUnit.value)),
          unit: 'months',
        },
      });

      setText(els.monthly, money(base.monthlyEmi));
      setText(els.totalInterest, money(base.totalInterest));
      setText(els.totalPayment, money(base.totalPayment));
      setText(els.extraInterestSaved, money(extra.interestSaved));
      setText(els.extraMonthsSaved, formatDuration(extra.monthsSaved));
      setText(els.extraNewDuration, formatDuration(extra.newMonths));
      setText(els.compareEmiDiff, money(comparison.emiDifference));
      setText(els.compareTotalDiff, money(comparison.totalCostDifference));
      setText(els.compareWinner, comparison.winner);

      if (hasNegativeValue([
        els.principal,
        els.rate,
        els.tenure,
        els.extraAnnual,
        els.compareARate,
        els.compareADuration,
        els.compareBRate,
        els.compareBDuration,
      ])) {
        els.status.textContent = 'Negative values are treated as 0.';
        els.status.classList.add('status-warning');
      } else if ([els.rate, els.compareARate, els.compareBRate].some((el) => el && Number(el.value) > 100)) {
        els.status.textContent = 'An interest rate above 100% a year is unusual. Check the rate.';
        els.status.classList.add('status-warning');
      } else if ([[els.tenure, tenureUnit], [els.compareADuration, els.compareAUnit.value], [els.compareBDuration, els.compareBUnit.value]].some(([el, unit]) => toMonths(numberFrom(el), unit) > MAX_MONTHS)) {
        els.status.textContent = 'Loans here can run for up to 100 years. Check the number of years or months.';
        els.status.classList.add('status-warning');
      } else if (!baseInputs.principal || !baseInputs.months) {
        els.status.textContent = 'Enter loan amount and tenure to calculate EMI instantly.';
        els.status.classList.remove('status-warning');
      } else {
        els.status.textContent = 'EMI calculation is ready.';
        els.status.classList.remove('status-warning');
      }

      renderSchedule(baseInputs);
    };

    els.unitButtons.forEach((button) => {
      button.addEventListener('click', () => {
        tenureUnit = button.dataset.tenureUnit || 'years';
        els.unitButtons.forEach((item) => item.classList.toggle('is-active', item === button));
        render();
      });
    });

    [
      els.principal,
      els.rate,
      els.tenure,
      els.extraAnnual,
      els.compareARate,
      els.compareADuration,
      els.compareAUnit,
      els.compareBRate,
      els.compareBDuration,
      els.compareBUnit,
    ].forEach((el) => {
      el?.addEventListener('input', render);
      el?.addEventListener('change', render);
    });

    els.scheduleDetails?.addEventListener('toggle', render);
    els.principal?.focus();
    stopCurrencyPicker?.();
    stopCurrencyPicker = mountCurrencyPicker(document.getElementById('emi-currency'), { onChange: () => render() });
    render();
  },

  destroy() {
    stopCurrencyPicker?.();
    stopCurrencyPicker = null;
  },
};
