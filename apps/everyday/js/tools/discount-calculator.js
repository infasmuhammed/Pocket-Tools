import { UI } from '../core/ui.js';
import { formatMoney, mountCurrencyPicker } from '../core/currency.js?v=22de48256b';

const money = (value) => formatMoney(value);
const round2 = (value) => Math.round((Number(value) || 0) * 100) / 100;
const percentText = (value) => `${round2(value).toFixed(2).replace(/\.00$/, '')}%`;
const numberFrom = (el) => Math.max(0, Number.parseFloat(el?.value) || 0);
const clampPercent = (value) => Math.max(0, Math.min(100, Number(value) || 0));

export function computeDeal({ originalPrice, discountPercent, couponValue, cashbackValue, taxPercent }) {
  const original = Math.max(0, Number(originalPrice) || 0);
  const discount = clampPercent(discountPercent);
  const coupon = Math.max(0, Number(couponValue) || 0);
  const cashback = Math.max(0, Number(cashbackValue) || 0);
  const tax = Math.max(0, Number(taxPercent) || 0);

  const discountAmount = round2(original * (discount / 100));
  const afterDiscount = round2(Math.max(0, original - discountAmount));
  const appliedCoupon = round2(Math.min(coupon, afterDiscount));
  const taxableAmount = round2(Math.max(0, afterDiscount - appliedCoupon));
  const taxAmount = round2(taxableAmount * (tax / 100));
  const finalPrice = round2(taxableAmount + taxAmount);
  const appliedCashback = round2(Math.min(cashback, finalPrice));
  const effectivePrice = round2(Math.max(0, finalPrice - appliedCashback));
  const savings = round2(Math.max(0, original - effectivePrice));
  const savingsPercent = original > 0 ? round2((savings / original) * 100) : 0;

  return {
    originalPrice: original,
    discountPercent: discount,
    discountAmount,
    couponValue: appliedCoupon,
    cashbackValue: appliedCashback,
    taxPercent: tax,
    taxAmount,
    finalPrice,
    effectivePrice,
    savings,
    savingsPercent,
  };
}

function buildCopyText(result, bestDealText) {
  return [
    'Discount Calculator',
    `Original Price: ${money(result.originalPrice)}`,
    `Discount: ${percentText(result.discountPercent)}`,
    `Final Price: ${money(result.finalPrice)}`,
    `You Save: ${money(result.savings)} (${percentText(result.savingsPercent)})`,
    `Effective Price: ${money(result.effectivePrice)}`,
    `Best Deal: ${bestDealText}`,
  ].join('\n');
}

let stopCurrencyPicker = null;

export default {
  init() {
    const priceEl = document.getElementById('dc-price');
    const discountEl = document.getElementById('dc-discount');
    const couponEl = document.getElementById('dc-coupon');
    const cashbackEl = document.getElementById('dc-cashback');
    const taxEl = document.getElementById('dc-tax');
    const compareToggleEl = document.getElementById('dc-compare-toggle');
    const compareFieldsEl = document.getElementById('dc-compare-fields');
    const offerBDiscountEl = document.getElementById('dc-offer-b-discount');
    const offerBCouponEl = document.getElementById('dc-offer-b-coupon');
    const offerBCashbackEl = document.getElementById('dc-offer-b-cashback');

    const finalPriceEl = document.getElementById('dc-final-price');
    const youSaveEl = document.getElementById('dc-you-save');
    const savingsPercentEl = document.getElementById('dc-savings-percent');
    const bestDealEl = document.getElementById('dc-best-deal');
    const compareResultEl = document.getElementById('dc-compare-result');
    const statusEl = document.getElementById('dc-status');
    const copyBtn = document.getElementById('dc-copy');
    const clearBtn = document.getElementById('dc-clear');

    let lastCopyText = '';

    const readCurrentDeal = () => computeDeal({
      originalPrice: numberFrom(priceEl),
      discountPercent: numberFrom(discountEl),
      couponValue: numberFrom(couponEl),
      cashbackValue: numberFrom(cashbackEl),
      taxPercent: numberFrom(taxEl),
    });

    const readOtherDeal = () => computeDeal({
      originalPrice: numberFrom(priceEl),
      discountPercent: numberFrom(offerBDiscountEl),
      couponValue: numberFrom(offerBCouponEl),
      cashbackValue: numberFrom(offerBCashbackEl),
      taxPercent: numberFrom(taxEl),
    });

    const render = () => {
      const current = readCurrentDeal();
      const comparing = Boolean(compareToggleEl?.checked);
      let bestDealText = 'Current deal';

      compareFieldsEl.classList.toggle('hidden', !comparing);
      compareResultEl?.classList.toggle('hidden', !comparing);

      const negative = [priceEl, discountEl, couponEl, cashbackEl, taxEl, offerBDiscountEl, offerBCouponEl, offerBCashbackEl]
        .some((el) => el && el.value !== '' && Number(el.value) < 0);

      if (negative) {
        statusEl.textContent = "Amounts can't be negative. Negative values are treated as 0.";
      } else if (comparing && current.originalPrice > 0) {
        const other = readOtherDeal();
        const difference = round2(Math.abs(current.effectivePrice - other.effectivePrice));

        if (difference === 0) {
          bestDealText = 'Both deals tie';
          statusEl.textContent = `Both deals match at ${money(current.effectivePrice)}.`;
        } else if (current.effectivePrice < other.effectivePrice) {
          bestDealText = `Current deal saves ${money(difference)} more`;
          statusEl.textContent = `Current deal is better by ${money(difference)}.`;
        } else {
          bestDealText = `Other deal saves ${money(difference)} more`;
          statusEl.textContent = `Other deal is better by ${money(difference)}.`;
        }
      } else if (current.originalPrice > 0) {
        const rawDiscount = Number(discountEl.value);
        statusEl.textContent = discountEl.value !== '' && (rawDiscount < 0 || rawDiscount > 100)
          ? 'Discount must be between 0% and 100%. The result uses the nearest valid value.'
          : 'Final price and savings are ready.';
      } else {
        statusEl.textContent = 'Enter original price and discount to see the result instantly.';
      }

      finalPriceEl.textContent = money(current.finalPrice);
      youSaveEl.textContent = money(current.savings);
      savingsPercentEl.textContent = percentText(current.savingsPercent);
      bestDealEl.textContent = bestDealText;
      lastCopyText = buildCopyText(current, bestDealText);
    };

    [
      priceEl,
      discountEl,
      couponEl,
      cashbackEl,
      taxEl,
      compareToggleEl,
      offerBDiscountEl,
      offerBCouponEl,
      offerBCashbackEl,
    ].forEach((el) => {
      el?.addEventListener('input', render);
      el?.addEventListener('change', render);
    });

    copyBtn?.addEventListener('click', () => {
      UI.copyText(lastCopyText, 'Result copied.');
    });

    clearBtn?.addEventListener('click', () => {
      [
        priceEl,
        discountEl,
        couponEl,
        cashbackEl,
        taxEl,
        offerBDiscountEl,
        offerBCouponEl,
        offerBCashbackEl,
      ].forEach((el) => {
        if (el) el.value = '';
      });
      if (compareToggleEl) compareToggleEl.checked = false;
      priceEl?.focus();
      render();
    });

    priceEl?.focus();
    stopCurrencyPicker?.();
    stopCurrencyPicker = mountCurrencyPicker(document.getElementById('dc-currency'), { onChange: () => render() });
    render();
  },

  destroy() {
    stopCurrencyPicker?.();
    stopCurrencyPicker = null;
  },
};
