import { test } from 'node:test';
import assert from 'node:assert/strict';
import { detectCurrency, formatMoney, currencySymbol, PICKER_CURRENCIES } from '../apps/everyday/js/core/currency.js?v=1';

// Intl uses narrow no-break spaces in some locales; compare with plain spaces.
const plain = (s) => s.replace(/[  ]/g, ' ');

test('currency is detected from the browser language', () => {
  assert.equal(detectCurrency('en-US'), 'USD');
  assert.equal(detectCurrency('en-GB'), 'GBP');
  assert.equal(detectCurrency('de-DE'), 'EUR');
  assert.equal(detectCurrency('fr'), 'EUR'); // "fr" maximizes to France
  assert.equal(detectCurrency('ja-JP'), 'JPY');
  assert.equal(detectCurrency('pt-BR'), 'BRL');
  assert.equal(detectCurrency('en-IN'), 'INR');
  assert.equal(detectCurrency('en'), 'USD');
});

test('unknown regions fall back to USD', () => {
  assert.equal(detectCurrency('en-AQ'), 'USD');
  assert.equal(detectCurrency('not a locale'), 'USD');
});

test('amounts use the currency and the number format of the locale', () => {
  assert.equal(formatMoney(1234.5, { currency: 'USD', locale: 'en-US' }), '$1,234.50');
  assert.equal(plain(formatMoney(1234.5, { currency: 'EUR', locale: 'de-DE' })), '1.234,50 €');
  assert.equal(formatMoney(1234.5, { currency: 'GBP', locale: 'en-GB' }), '£1,234.50');
  assert.equal(formatMoney(100000, { currency: 'INR', locale: 'en-IN' }), '₹1,00,000.00');
  assert.equal(formatMoney(1234.5, { currency: 'JPY', locale: 'ja-JP' }), '￥1,235');
});

test('amounts are rounded to cents and never show -0', () => {
  assert.equal(formatMoney(0.1 + 0.2, { currency: 'USD', locale: 'en-US' }), '$0.30');
  assert.equal(formatMoney(-0.001, { currency: 'USD', locale: 'en-US' }), '$0.00');
  assert.equal(formatMoney('not a number', { currency: 'USD', locale: 'en-US' }), '$0.00');
});

test('currency symbols come from Intl', () => {
  assert.equal(currencySymbol('USD', 'en-US'), '$');
  assert.equal(currencySymbol('EUR', 'en-US'), '€');
});

test('every picker currency is a valid ISO 4217 code', () => {
  for (const code of PICKER_CURRENCIES) {
    assert.doesNotThrow(() => new Intl.NumberFormat('en', { style: 'currency', currency: code }), code);
  }
  assert.equal(new Set(PICKER_CURRENCIES).size, PICKER_CURRENCIES.length, 'no duplicates');
});
