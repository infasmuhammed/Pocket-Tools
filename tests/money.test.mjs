// Calculation tests for the Pocket Everyday money tools.
// Run with: npm test
import { test } from 'node:test';
import assert from 'node:assert/strict';

import { calculateLoan, toMonths, simulateExtraPayment } from '../apps/everyday/js/tools/emi-calculator.js';
import { computeDeal } from '../apps/everyday/js/tools/discount-calculator.js';
import {
  calculatePercentageChange,
  calculateReverseOriginal,
  calculatePercentageDifference,
} from '../apps/everyday/js/tools/percentage-change.js';
import { computeAllocations, distributeByWeights } from '../apps/everyday/js/tools/bill-splitter.js';
import {
  distributeCents,
  calculateBalances,
  calculateSettlements,
} from '../apps/everyday/js/tools/pocket-split.js';

const sum = (values) => values.reduce((total, value) => total + value, 0);
const cents = (value) => Math.round(value * 100);

// ---------- EMI ----------

test('EMI matches standard reference values', () => {
  // ₹1,00,000 at 12% for 12 months: textbook EMI is ₹8,884.88
  assert.equal(calculateLoan(100000, 12, 12).monthlyEmi, 8884.88);
  // ₹10,00,000 at 10% for 20 years: ₹9,650.22
  assert.equal(calculateLoan(1000000, 10, toMonths(20, 'years')).monthlyEmi, 9650.22);
});

test('EMI at 0% interest is principal divided by months', () => {
  const loan = calculateLoan(120000, 0, 12);
  assert.equal(loan.monthlyEmi, 10000);
  assert.equal(loan.totalInterest, 0);
  assert.equal(loan.totalPayment, 120000);
});

test('EMI totals are consistent', () => {
  const loan = calculateLoan(500000, 8.5, 60);
  assert.ok(Math.abs(loan.totalPayment - loan.monthlyEmi * 60) < 1, 'total ≈ EMI × months');
  assert.equal(loan.totalInterest, Math.round((loan.totalPayment - 500000) * 100) / 100);
});

test('EMI handles empty and negative input without NaN', () => {
  for (const loan of [calculateLoan(0, 10, 12), calculateLoan(100000, 10, 0), calculateLoan(-5, -1, -3)]) {
    assert.deepEqual(loan, { monthlyEmi: 0, totalInterest: 0, totalPayment: 0 });
  }
});

test('tenure in years converts to months', () => {
  assert.equal(toMonths(2.5, 'years'), 30);
  assert.equal(toMonths(18, 'months'), 18);
});

test('extra yearly payments shorten the loan and save interest', () => {
  const result = simulateExtraPayment(1000000, 9, 240, 100000);
  assert.ok(result.newMonths < 240);
  assert.equal(result.monthsSaved, 240 - result.newMonths);
  assert.ok(result.interestSaved > 0);
});

// ---------- Discount ----------

test('simple discount', () => {
  const deal = computeDeal({ originalPrice: 1000, discountPercent: 20 });
  assert.equal(deal.discountAmount, 200);
  assert.equal(deal.finalPrice, 800);
  assert.equal(deal.savings, 200);
  assert.equal(deal.savingsPercent, 20);
});

test('discount, then coupon, then tax, then cashback are applied in order', () => {
  const deal = computeDeal({ originalPrice: 1000, discountPercent: 10, couponValue: 100, taxPercent: 18, cashbackValue: 50 });
  // 1000 − 10% = 900 → − ₹100 coupon = 800 → + 18% tax = 944 → − ₹50 cashback = 894
  assert.equal(deal.finalPrice, 944);
  assert.equal(deal.effectivePrice, 894);
  assert.equal(deal.savings, 106);
});

test('coupon and cashback can never push the price below zero', () => {
  const deal = computeDeal({ originalPrice: 100, discountPercent: 50, couponValue: 500, cashbackValue: 500 });
  assert.equal(deal.couponValue, 50);
  assert.equal(deal.finalPrice, 0);
  assert.equal(deal.effectivePrice, 0);
});

test('discount percent is clamped to 0–100', () => {
  assert.equal(computeDeal({ originalPrice: 100, discountPercent: 150 }).finalPrice, 0);
  assert.equal(computeDeal({ originalPrice: 100, discountPercent: -20 }).finalPrice, 100);
});

// ---------- Percentage change ----------

test('percentage increase and decrease', () => {
  assert.equal(calculatePercentageChange(200, 250).percentageChange, 25);
  assert.equal(calculatePercentageChange(200, 250).direction, 'Increase');
  assert.equal(calculatePercentageChange(250, 200).percentageChange, -20);
  assert.equal(calculatePercentageChange(250, 200).direction, 'Decrease');
});

test('percentage change from zero is undefined, not Infinity', () => {
  assert.equal(calculatePercentageChange(0, 50).percentageChange, null);
  assert.equal(calculatePercentageChange(0, 0).percentageChange, 0);
});

test('percentage change from a negative base uses its absolute value', () => {
  assert.equal(calculatePercentageChange(-100, -50).percentageChange, 50);
});

test('reverse percentage finds the original value', () => {
  assert.equal(calculateReverseOriginal(120, 20, 'increase'), 100);
  assert.equal(calculateReverseOriginal(80, 20, 'decrease'), 100);
  assert.equal(calculateReverseOriginal(0, 100, 'decrease'), null);
});

test('percentage difference is symmetric', () => {
  assert.equal(calculatePercentageDifference(40, 60), 40);
  assert.equal(calculatePercentageDifference(60, 40), 40);
  assert.equal(calculatePercentageDifference(0, 0), 0);
});

// ---------- Bill splitter ----------

const people = (n, extra = () => ({})) => Array.from({ length: n }, (_, i) => ({ id: `p${i}`, name: `P${i}`, ...extra(i) }));

test('equal split adds up to the bill exactly', () => {
  const { allocations, status } = computeAllocations(people(3), 'equal', 100);
  assert.deepEqual(allocations.map((a) => a.total), [33.34, 33.33, 33.33]);
  assert.equal(sum(allocations.map((a) => cents(a.total))), 10000);
  assert.equal(status, '');
});

test('equal split always sums exactly, across many bill sizes', () => {
  for (let n = 1; n <= 9; n += 1) {
    for (const bill of [0.01, 1, 9.99, 100, 333.33, 1234.56, 99999.99]) {
      const { allocations } = computeAllocations(people(n), 'equal', bill);
      assert.equal(sum(allocations.map((a) => cents(a.total))), cents(bill), `${n} people, ₹${bill}`);
    }
  }
});

test('shares split is proportional and sums exactly', () => {
  const { allocations, status } = computeAllocations(people(3, (i) => ({ shares: [1, 2, 3][i] })), 'shares', 100);
  assert.deepEqual(allocations.map((a) => a.total), [16.67, 33.33, 50]);
  assert.equal(sum(allocations.map((a) => cents(a.total))), 10000);
  assert.equal(status, '');
});

test('shares split with no shares asks for shares', () => {
  const { allocations, status } = computeAllocations(people(2, () => ({ shares: 0 })), 'shares', 100);
  assert.deepEqual(allocations.map((a) => a.total), [0, 0]);
  assert.match(status, /at least one share/);
});

test('percent split that totals 100% sums exactly', () => {
  const { allocations, status } = computeAllocations(people(3, () => ({ percent: 33.3333 })), 'percent', 100);
  assert.equal(status, '');
  assert.equal(sum(allocations.map((a) => cents(a.total))), 10000);
});

test('percent split that does not total 100% is flagged', () => {
  const { status, validationBalance } = computeAllocations(people(2, () => ({ percent: 40 })), 'percent', 100);
  assert.match(status, /80\.00%/);
  assert.equal(validationBalance, 20);
});

test('exact amounts that do not match the bill are flagged', () => {
  const { status } = computeAllocations(people(2, (i) => ({ amount: [30, 50][i] })), 'amount', 100);
  assert.match(status, /off by/);
  const ok = computeAllocations(people(2, (i) => ({ amount: [30, 70][i] })), 'amount', 100);
  assert.equal(ok.status, '');
});

test('splitting with nobody asks for people', () => {
  assert.match(computeAllocations([], 'equal', 100).status, /Add at least one person/);
});

test('distributeByWeights never loses or invents money', () => {
  assert.deepEqual(distributeByWeights(100, [1, 1, 1]), [34, 33, 33]);
  assert.deepEqual(distributeByWeights(0, [1, 2]), [0, 0]);
  assert.deepEqual(distributeByWeights(500, [0, 0]), [0, 0]);
  assert.equal(sum(distributeByWeights(1001, [3, 7, 11, 13])), 1001);
});

// ---------- Trip expense tracker ----------

const members = ['A', 'B', 'C'].map((name) => ({ id: name, name }));

test('distributeCents splits remainders without losing paise', () => {
  const shares = distributeCents(1000, ['A', 'B', 'C']);
  assert.deepEqual([...shares.values()], [334, 333, 333]);
});

test('balances net to zero and settlements clear every debt', () => {
  const expenses = [
    { amount: 900, paidById: 'A', participantIds: ['A', 'B', 'C'], splitMode: 'equal' },
    { amount: 300, paidById: 'B', participantIds: ['B', 'C'], splitMode: 'equal' },
    { amount: 100.01, paidById: 'C', participantIds: ['A', 'B', 'C'], splitMode: 'equal' },
  ];
  const balances = calculateBalances(members, expenses);
  assert.equal(sum(balances.map((row) => row.cents)), 0, 'balances must net to zero');

  const settlements = calculateSettlements(balances);
  const after = new Map(balances.map((row) => [row.member.id, row.cents]));
  settlements.forEach(({ from, to, cents: amount }) => {
    assert.ok(amount > 0);
    after.set(from.id, after.get(from.id) + amount);
    after.set(to.id, after.get(to.id) - amount);
  });
  assert.deepEqual([...after.values()], [0, 0, 0], 'everyone is square after settling');
});

test('custom split is used when it matches the amount, equal split otherwise', () => {
  const custom = { amount: 100, paidById: 'A', participantIds: ['A', 'B'], splitMode: 'custom', shareCents: { A: 2500, B: 7500 } };
  assert.deepEqual(calculateBalances(members, [custom]).map((r) => r.cents), [7500, -7500, 0]);

  const broken = { ...custom, shareCents: { A: 1000, B: 1000 } };
  assert.deepEqual(calculateBalances(members, [broken]).map((r) => r.cents), [5000, -5000, 0]);
});

test('expenses paid by someone who left the trip are ignored', () => {
  const expenses = [{ amount: 50, paidById: 'Z', participantIds: ['A', 'B'], splitMode: 'equal' }];
  assert.deepEqual(calculateBalances(members, expenses).map((r) => r.cents), [0, 0, 0]);
});

// ---------- Invoice & Quotation Maker ----------

import {
  calculateTotals,
  currencyDigits,
  toMinor,
  documentNumber,
  specialPrice,
  footerLinkRect,
  FOOTER_URL,
} from '../apps/everyday/js/tools/invoice-maker.js';

test('invoice totals: discount, then tax, all in cents', () => {
  const items = [
    { name: 'Case', qty: '2', rate: '250' },
    { name: 'Guard', qty: '1', rate: '350' },
    { name: 'Charger', qty: '1', rate: '1199.5' },
  ];
  const t = calculateTotals({ items, discount: '5', discountType: 'percent', taxRate: '18' }, 2);
  assert.deepEqual(t.lines, [50000, 35000, 119950]);
  assert.equal(t.subtotal, 204950);
  assert.equal(t.discount, 10248); // 102.475 rounds up
  assert.equal(t.tax, 35046); // 18% of 1,947.02
  assert.equal(t.total, 204950 - 10248 + 35046);
});

test('invoice lines never drift: 3 × 0.10 is exactly 0.30', () => {
  const t = calculateTotals({ items: [{ qty: '3', rate: '0.1' }] }, 2);
  assert.equal(t.total, 30);
  assert.equal(toMinor('1.005', 2), 101);
});

test('invoice amount discount cannot go below zero, and bad input counts as zero', () => {
  const t = calculateTotals({ items: [{ qty: '1', rate: '10' }], discount: '50', discountType: 'amount' }, 2);
  assert.equal(t.discount, 1000);
  assert.equal(t.total, 0);
  const bad = calculateTotals({ items: [{ qty: '-2', rate: 'abc' }, { qty: '', rate: '5' }], discount: '-5', taxRate: 'x' }, 2);
  assert.equal(bad.total, 0);
});

test('invoice uses each currency’s own decimals', () => {
  assert.equal(currencyDigits('USD'), 2);
  assert.equal(currencyDigits('JPY'), 0);
  assert.equal(currencyDigits('KWD'), 3);
  // ¥99.6 is ¥100; KWD keeps fils.
  assert.equal(calculateTotals({ items: [{ qty: '3', rate: '99.6' }] }, 0).total, 300);
  assert.equal(calculateTotals({ items: [{ qty: '1', rate: '1.2345' }] }, 3).total, 1235);
});

test('invoice numbers count per document type', () => {
  assert.equal(documentNumber('invoice', 1), 'INV-0001');
  assert.equal(documentNumber('quotation', 42), 'QT-0042');
  assert.equal(documentNumber('receipt', 12345), 'RCT-12345');
});

test('invoice special prices: charged at the customer price, savings shown', () => {
  const items = [
    { qty: '2', rate: '250', special: '200' },
    { qty: '1', rate: '350', special: '' },
    { qty: '1', rate: '1199', special: '1050' },
  ];
  const t = calculateTotals({ items, taxRate: '18' }, 2);
  assert.deepEqual(t.regular, [50000, 35000, 119900]);
  assert.deepEqual(t.lines, [40000, 35000, 105000]);
  assert.equal(t.regularSubtotal, 204900);
  assert.equal(t.savings, 24900);
  assert.equal(t.subtotal, 180000);
  assert.equal(t.tax, 32400);
  assert.equal(t.total, 212400);
  assert.equal(t.saved, 24900);
});

test('invoice special price: empty means none, 0 means free, discount adds to savings', () => {
  assert.equal(specialPrice({ special: '' }), null);
  assert.equal(specialPrice({ special: '0' }), 0);
  assert.equal(specialPrice({ special: 'abc' }), null);
  const free = calculateTotals({ items: [{ qty: '1', rate: '10', special: '0' }] }, 2);
  assert.equal(free.total, 0);
  assert.equal(free.savings, 1000);
  const both = calculateTotals({ items: [{ qty: '1', rate: '100', special: '80' }], discount: '10', discountType: 'percent' }, 2);
  assert.equal(both.discount, 800); // 10% of the special-price subtotal
  assert.equal(both.saved, 2000 + 800);
  // A special price above the rate is charged, but is not shown as a saving.
  const higher = calculateTotals({ items: [{ qty: '1', rate: '100', special: '120' }] }, 2);
  assert.equal(higher.total, 12000);
  assert.equal(higher.savings, 0);
});

test('invoice footer link sits at the bottom centre of an A4 page and points to the tool page', () => {
  const [x1, y1, x2, y2] = footerLinkRect();
  assert.ok(x1 > 150 && x2 < 445 && x1 < x2, `x: ${x1}..${x2}`);
  assert.ok(y1 > 10 && y2 < 60 && y1 < y2, `y: ${y1}..${y2}`);
  assert.equal(FOOTER_URL, 'https://pockettools.in/tools/invoice-generator/');
});
