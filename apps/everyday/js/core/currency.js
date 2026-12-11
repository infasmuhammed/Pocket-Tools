// Shared currency setting for the money tools.
// Default: the visitor's own currency and number format, worked out from the
// browser language (no network, no geolocation). The visitor can change it with
// the picker; the choice is remembered in this browser and shared by all tools.

const STORAGE_KEY = 'pt-currency';
export const CURRENCY_CHANGE_EVENT = 'pt-currency-change';
const FALLBACK_CURRENCY = 'USD';

// Region → currency for detection. Regions not listed fall back to USD.
const EURO = ['AT', 'BE', 'CY', 'DE', 'EE', 'ES', 'FI', 'FR', 'GR', 'HR', 'IE', 'IT', 'LT', 'LU', 'LV', 'MT', 'NL', 'PT', 'SI', 'SK'];
const REGION_CURRENCY = {
  ...Object.fromEntries(EURO.map((region) => [region, 'EUR'])),
  US: 'USD', GB: 'GBP', CA: 'CAD', AU: 'AUD', NZ: 'NZD', JP: 'JPY', CN: 'CNY', HK: 'HKD',
  SG: 'SGD', IN: 'INR', KR: 'KRW', TW: 'TWD', CH: 'CHF', SE: 'SEK', NO: 'NOK', DK: 'DKK',
  PL: 'PLN', CZ: 'CZK', HU: 'HUF', RO: 'RON', TR: 'TRY', IL: 'ILS', AE: 'AED', SA: 'SAR',
  QA: 'QAR', KW: 'KWD', ZA: 'ZAR', NG: 'NGN', KE: 'KES', EG: 'EGP', BR: 'BRL', MX: 'MXN',
  AR: 'ARS', CL: 'CLP', CO: 'COP', PE: 'PEN', ID: 'IDR', MY: 'MYR', TH: 'THB', PH: 'PHP',
  VN: 'VND', PK: 'PKR', BD: 'BDT', LK: 'LKR', NP: 'NPR', UA: 'UAH',
};

// Currencies offered in the picker (the detected one is added if missing).
export const PICKER_CURRENCIES = [
  'USD', 'EUR', 'GBP', 'JPY', 'CNY', 'INR', 'CAD', 'AUD', 'NZD', 'CHF', 'SGD', 'HKD',
  'KRW', 'SEK', 'NOK', 'DKK', 'PLN', 'CZK', 'TRY', 'AED', 'SAR', 'ILS', 'ZAR', 'NGN',
  'KES', 'BRL', 'MXN', 'ARS', 'IDR', 'MYR', 'THB', 'PHP', 'VND', 'PKR', 'BDT', 'LKR',
];

const isCurrencyCode = (code) => {
  if (typeof code !== 'string' || !/^[A-Z]{3}$/.test(code)) return false;
  try {
    new Intl.NumberFormat('en', { style: 'currency', currency: code });
    return true;
  } catch {
    return false;
  }
};

export function browserLocale() {
  const language = globalThis.navigator?.languages?.[0] || globalThis.navigator?.language;
  try {
    return Intl.getCanonicalLocales(language || 'en-US')[0];
  } catch {
    return 'en-US';
  }
}

export function detectCurrency(locale = browserLocale()) {
  let region = '';
  try {
    region = new Intl.Locale(locale).maximize().region || '';
  } catch { /* unknown locale */ }
  return REGION_CURRENCY[region] || FALLBACK_CURRENCY;
}

function storage() {
  try {
    return globalThis.localStorage || null;
  } catch {
    return null;
  }
}

export function getCurrency() {
  let saved = null;
  try {
    saved = storage()?.getItem(STORAGE_KEY);
  } catch { /* blocked storage */ }
  return isCurrencyCode(saved) ? saved : detectCurrency();
}

export function setCurrency(code) {
  if (!isCurrencyCode(code)) return;
  try {
    storage()?.setItem(STORAGE_KEY, code);
  } catch { /* blocked storage: the choice lasts for this page only */ }
  memoryCurrency = code;
  globalThis.dispatchEvent?.(new CustomEvent(CURRENCY_CHANGE_EVENT, { detail: { currency: code } }));
}

// Used when localStorage is blocked, so a choice still sticks for this page.
let memoryCurrency = null;
const activeCurrency = () => memoryCurrency || getCurrency();

const formatterCache = new Map();
function formatter(currency, locale) {
  const key = `${locale}|${currency}`;
  if (!formatterCache.has(key)) {
    formatterCache.set(key, new Intl.NumberFormat(locale, { style: 'currency', currency }));
  }
  return formatterCache.get(key);
}

// Formats an amount in the active (or given) currency, e.g. "$1,234.50",
// "1.234,50 €", "₹1,234.50". Rounds to cents first so 0.1 + 0.2 shows 0.30.
export function formatMoney(value, { currency = activeCurrency(), locale = browserLocale() } = {}) {
  const amount = Math.round((Number(value) || 0) * 100) / 100;
  return formatter(currency, locale).format(Object.is(amount, -0) ? 0 : amount);
}

export function currencySymbol(currency = activeCurrency(), locale = browserLocale()) {
  const part = formatter(currency, locale).formatToParts(0).find((p) => p.type === 'currency');
  return part ? part.value : currency;
}

function currencyLabel(code, locale) {
  let name = code;
  try {
    name = new Intl.DisplayNames([locale], { type: 'currency' }).of(code) || code;
  } catch { /* older browsers */ }
  const symbol = currencySymbol(code, locale);
  return symbol && symbol !== code ? `${code} · ${name} (${symbol})` : `${code} · ${name}`;
}

// Every currency the browser knows (ISO 4217), for tools that must offer all of them.
export function allCurrencyCodes() {
  try {
    const codes = Intl.supportedValuesOf?.('currency');
    if (Array.isArray(codes) && codes.length) return codes.filter(isCurrencyCode);
  } catch { /* older browsers */ }
  return [...PICKER_CURRENCIES];
}

// Fills a <select> with currencies, keeps it in sync with the shared setting,
// and updates any [data-currency-symbol] elements inside `root`.
// `onChange` runs after every change so the tool can re-render its numbers.
// `allCurrencies`: list the popular ones first, then every other currency.
// Returns a cleanup function.
export function mountCurrencyPicker(select, { root = document, onChange, allCurrencies = false } = {}) {
  const locale = browserLocale();
  const current = activeCurrency();
  const codes = PICKER_CURRENCIES.includes(current) ? PICKER_CURRENCIES : [current, ...PICKER_CURRENCIES];

  const updateSymbols = () => {
    const symbol = currencySymbol();
    root.querySelectorAll('[data-currency-symbol]').forEach((el) => { el.textContent = symbol; });
  };

  if (select) {
    const options = (list) => list.map((code) => new Option(currencyLabel(code, locale), code));
    if (allCurrencies) {
      const popular = document.createElement('optgroup');
      popular.label = 'Popular';
      popular.append(...options(codes));
      const rest = document.createElement('optgroup');
      rest.label = 'All currencies';
      rest.append(...options(allCurrencyCodes().filter((code) => !codes.includes(code))));
      select.replaceChildren(popular, rest);
    } else {
      select.replaceChildren(...options(codes));
    }
    select.value = current;
    select.addEventListener('change', () => setCurrency(select.value));
  }

  const handleChange = () => {
    if (select && select.value !== activeCurrency()) select.value = activeCurrency();
    updateSymbols();
    onChange?.(activeCurrency());
  };
  globalThis.addEventListener(CURRENCY_CHANGE_EVENT, handleChange);
  updateSymbols();
  return () => globalThis.removeEventListener(CURRENCY_CHANGE_EVENT, handleChange);
}
