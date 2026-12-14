// Invoice & Quotation Maker: a one-page bill for small shops.
// The bill is drawn on a canvas, so the preview is exactly what goes into the
// PDF, and every currency symbol and script prints (pdf-lib's built-in fonts
// can't draw many currency symbols or non-Latin names). Business details, notes and
// the current draft are kept in this browser only.
import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib } from '../core/lazy.js';
import { browserLocale, getCurrency, mountCurrencyPicker } from '../core/currency.js?v=3c6b7e5874';

const STORAGE_KEY = 'pt-invoice-maker';

export const DOC_TYPES = {
  invoice: { title: 'INVOICE', prefix: 'INV-', party: 'Bill to', dateLabel: 'Due date', dueField: 'Due date (optional)' },
  quotation: { title: 'QUOTATION', prefix: 'QT-', party: 'Quotation for', dateLabel: 'Valid until', dueField: 'Valid until (optional)' },
  receipt: { title: 'RECEIPT', prefix: 'RCT-', party: 'Received from', dateLabel: '', dueField: '' },
};

// ---------- money (pure, tested in tests/money.test.mjs) ----------

// Decimal places a currency uses: 2 for USD, 0 for JPY, 3 for KWD.
export function currencyDigits(code) {
  try {
    return new Intl.NumberFormat('en', { style: 'currency', currency: code }).resolvedOptions().maximumFractionDigits;
  } catch {
    return 2;
  }
}

const num = (value) => {
  const n = Number.parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
};

// Rounds a decimal amount to whole minor units (cents), avoiding 1.005 → 1.00.
export function toMinor(value, digits) {
  return Math.round(Number(`${num(value)}e${digits}`)) || 0;
}

// A special price for this customer, or null when the line uses the normal rate.
// "0" is a real price (a free item); an empty box means no special price.
export function specialPrice(item) {
  const raw = String(item?.special ?? '').trim();
  if (!raw) return null;
  const n = Number.parseFloat(raw);
  return Number.isFinite(n) && n >= 0 ? n : null;
}

// All amounts in minor units, so the total always matches the lines.
// regular: what each line costs at the normal rate. lines: what is charged.
// savings: how much the special prices take off the regular total.
export function calculateTotals({ items = [], discount = 0, discountType = 'percent', taxRate = 0 }, digits = 2) {
  const regular = items.map((item) => Math.round(num(item.qty) * toMinor(item.rate, digits)));
  const lines = items.map((item, i) => {
    const special = specialPrice(item);
    return special === null ? regular[i] : Math.round(num(item.qty) * toMinor(special, digits));
  });
  const regularSubtotal = regular.reduce((sum, value) => sum + value, 0);
  const subtotal = lines.reduce((sum, value) => sum + value, 0);
  const savings = Math.max(0, regularSubtotal - subtotal);
  const discountMinor = discountType === 'amount'
    ? Math.min(toMinor(discount, digits), subtotal)
    : Math.round(subtotal * Math.min(num(discount), 100) / 100);
  const taxable = subtotal - discountMinor;
  const tax = Math.round(taxable * Math.min(num(taxRate), 100) / 100);
  return { regular, lines, regularSubtotal, savings, subtotal, discount: discountMinor, tax, total: taxable + tax, saved: savings + discountMinor };
}

export function formatNumber(n) {
  const text = String(Math.round(Number(n) * 1000) / 1000);
  return text === 'NaN' ? '0' : text;
}

export function documentNumber(type, counter) {
  const prefix = (DOC_TYPES[type] || DOC_TYPES.invoice).prefix;
  return `${prefix}${String(Math.max(1, counter | 0)).padStart(4, '0')}`;
}

// ---------- drawing ----------

// Where the "Made with pockettools.in" footer goes, so the PDF can make it a link.
export const FOOTER_URL = 'https://pockettools.in/tools/invoice-generator/';

const PAGE_W = 1240; // A4 at 150 dpi
const PAGE_H = 1754;
const M = 90;
const FONT = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Noto Sans", Helvetica, Arial, sans-serif';
const C = {
  ink: '#1d1d1b',
  muted: '#6b6a66',
  faint: '#a9a7a1',
  line: '#e3e1dc',
  head: '#f4f2ee',
  accent: '#b4532e',
  save: '#2f7a4d',
};

const font = (size, weight = 400) => `${weight} ${size}px ${FONT}`;
const FOOTER_TEXT = 'Made with pockettools.in';
const FOOTER_Y = PAGE_H - M + 10;

// The footer's clickable area in PDF points (origin bottom left) for an A4 page.
// Generous on purpose: easy to tap on a phone.
export function footerLinkRect(pageW = 595.28, pageH = 841.89) {
  const k = pageW / PAGE_W;
  const halfW = 170;
  return [
    (PAGE_W / 2 - halfW) * k,
    pageH - (FOOTER_Y + 34) * k,
    (PAGE_W / 2 + halfW) * k,
    pageH - (FOOTER_Y - 10) * k,
  ];
}

// Splits text into lines that fit maxWidth, breaking long words if needed.
function wrap(ctx, text, maxWidth) {
  const out = [];
  for (const para of String(text || '').split(/\r?\n/)) {
    const words = para.split(/\s+/).filter(Boolean);
    if (!words.length) { if (para.length || out.length) out.push(''); continue; }
    let line = '';
    for (let word of words) {
      while (ctx.measureText(word).width > maxWidth && word.length > 1) {
        let cut = word.length - 1;
        while (cut > 1 && ctx.measureText(word.slice(0, cut)).width > maxWidth) cut -= 1;
        if (line) { out.push(line); line = ''; }
        out.push(word.slice(0, cut));
        word = word.slice(cut);
      }
      const test = line ? `${line} ${word}` : word;
      if (ctx.measureText(test).width <= maxWidth) line = test;
      else { out.push(line); line = word; }
    }
    if (line) out.push(line);
  }
  while (out.length && out[out.length - 1] === '') out.pop();
  return out;
}

function text(ctx, value, x, y, { size = 22, weight = 400, color = C.ink, align = 'left' } = {}) {
  ctx.font = font(size, weight);
  ctx.fillStyle = color;
  ctx.textAlign = align;
  ctx.textBaseline = 'top';
  ctx.fillText(value, x, y);
}

function newPage(scale) {
  const canvas = document.createElement('canvas');
  canvas.width = Math.round(PAGE_W * scale);
  canvas.height = Math.round(PAGE_H * scale);
  const ctx = canvas.getContext('2d');
  ctx.scale(scale, scale);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, PAGE_W, PAGE_H);
  return { canvas, ctx };
}

// data: everything on the bill. preview: show grey hints for empty fields.
// Returns one canvas per page.
export function drawBill(data, { scale = 1, preview = false, logo = null } = {}) {
  const meta = DOC_TYPES[data.type] || DOC_TYPES.invoice;
  const digits = currencyDigits(data.currency);
  const locale = data.locale || 'en-US';
  const amount = new Intl.NumberFormat(locale, { minimumFractionDigits: digits, maximumFractionDigits: digits });
  const money = new Intl.NumberFormat(locale, { style: 'currency', currency: data.currency, minimumFractionDigits: digits, maximumFractionDigits: digits });
  const fromMinor = (minor) => minor / 10 ** digits;
  const symbol = (money.formatToParts(0).find((p) => p.type === 'currency') || {}).value || data.currency;
  const totals = calculateTotals(data, digits);
  const dateText = (iso) => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '')) return '';
    const [y, m, d] = iso.split('-').map(Number);
    try {
      return new Intl.DateTimeFormat(locale, { dateStyle: 'medium', timeZone: 'UTC' }).format(new Date(Date.UTC(y, m - 1, d)));
    } catch {
      return iso;
    }
  };

  const pages = [];
  let page = newPage(scale);
  pages.push(page);
  let ctx = page.ctx;
  const bottom = PAGE_H - M - 40;
  const contentW = PAGE_W - 2 * M;

  // ----- header: logo and business on the left, title on the right -----
  let leftX = M;
  let y = M;
  if (logo) {
    const box = 130;
    const ratio = Math.min(box / logo.width, box / logo.height);
    const w = logo.width * ratio;
    const h = logo.height * ratio;
    ctx.drawImage(logo, M, M + (box - h) / 2, w, h);
    leftX = M + w + 28;
  }
  const rightW = 380;
  const leftW = PAGE_W - M - rightW - leftX - 20;
  const shop = data.shop || {};
  const shopName = shop.name || (preview ? 'Your business name' : '');
  ctx.font = font(38, 600);
  for (const line of wrap(ctx, shopName, leftW).slice(0, 2)) {
    text(ctx, line, leftX, y, { size: 38, weight: 600, color: shop.name ? C.ink : C.faint });
    y += 48;
  }
  ctx.font = font(21);
  const shopLines = [
    ...wrap(ctx, shop.address, leftW),
    ...[shop.phone, shop.email].filter(Boolean).flatMap((v) => wrap(ctx, v, leftW)),
    ...wrap(ctx, shop.taxId, leftW),
  ];
  y += 4;
  for (const line of shopLines.slice(0, 8)) {
    text(ctx, line, leftX, y, { size: 21, color: C.muted });
    y += 29;
  }
  const leftBottom = Math.max(y, logo ? M + 130 : y);

  let ry = M - 4;
  text(ctx, meta.title, PAGE_W - M, ry, { size: 50, weight: 700, color: C.accent, align: 'right' });
  ry += 66;
  if (data.number) {
    text(ctx, `No. ${data.number}`, PAGE_W - M, ry, { size: 22, color: C.muted, align: 'right' });
    ry += 32;
  }
  y = Math.max(leftBottom, ry) + 22;
  ctx.fillStyle = C.accent;
  ctx.fillRect(M, y, contentW, 4);
  y += 34;

  // ----- customer and dates -----
  const customer = data.customer || {};
  const partyTop = y;
  if (customer.name || customer.details || preview) {
    text(ctx, meta.party, M, y, { size: 19, weight: 600, color: C.muted });
    y += 30;
    const name = customer.name || (preview ? 'Customer name' : '');
    if (name) {
      ctx.font = font(27, 600);
      for (const line of wrap(ctx, name, 620).slice(0, 2)) {
        text(ctx, line, M, y, { size: 27, weight: 600, color: customer.name ? C.ink : C.faint });
        y += 36;
      }
    }
    ctx.font = font(21);
    for (const line of wrap(ctx, customer.details, 620).slice(0, 4)) {
      text(ctx, line, M, y, { size: 21, color: C.muted });
      y += 29;
    }
  }
  let dy = partyTop;
  const dates = [['Date', dateText(data.date)]];
  if (meta.dateLabel && data.due) dates.push([meta.dateLabel, dateText(data.due)]);
  for (const [label, value] of dates) {
    if (!value) continue;
    text(ctx, value, PAGE_W - M, dy, { size: 22, color: C.ink, align: 'right' });
    ctx.font = font(22);
    const valueW = ctx.measureText(value).width;
    text(ctx, label, PAGE_W - M - valueW - 16, dy, { size: 22, color: C.muted, align: 'right' });
    dy += 34;
  }
  y = Math.max(y, dy) + 30;

  // ----- items table -----
  const rows = (data.items || []).map((item, i) => ({ item, i, amount: totals.lines[i], special: specialPrice(item) }))
    .filter(({ item }) => preview || item.name || num(item.rate) || specialPrice(item) !== null);
  // A "Your price" column appears only when some line has a special price.
  const hasSpecial = rows.some((r) => r.special !== null);
  const right = M + contentW - 18;
  const cols = hasSpecial ? {
    n: { x: M + 18, w: 50 },
    item: { x: M + 70, w: contentW - 70 - 100 - 170 - 180 - 200 - 10 },
    qty: { right: right - 200 - 180 - 170 },
    rate: { right: right - 200 - 180 },
    price: { right: right - 200 },
    amt: { right },
  } : {
    n: { x: M + 18, w: 50 },
    item: { x: M + 70, w: contentW - 70 - 120 - 190 - 210 - 10 },
    qty: { right: M + contentW - 400 - 20 },
    rate: { right: M + contentW - 210 - 20 },
    amt: { right },
  };
  const tableHead = () => {
    ctx.fillStyle = C.head;
    ctx.fillRect(M, y, contentW, 50);
    const ty = y + 14;
    text(ctx, '#', cols.n.x, ty, { size: 20, weight: 600, color: C.muted });
    text(ctx, 'Item', cols.item.x, ty, { size: 20, weight: 600, color: C.muted });
    text(ctx, 'Qty', cols.qty.right, ty, { size: 20, weight: 600, color: C.muted, align: 'right' });
    text(ctx, `Rate (${symbol})`, cols.rate.right, ty, { size: 20, weight: 600, color: C.muted, align: 'right' });
    if (hasSpecial) text(ctx, `Your price (${symbol})`, cols.price.right, ty, { size: 20, weight: 600, color: C.muted, align: 'right' });
    text(ctx, `Amount (${symbol})`, cols.amt.right, ty, { size: 20, weight: 600, color: C.muted, align: 'right' });
    y += 50;
  };
  const breakPage = () => {
    page = newPage(scale);
    pages.push(page);
    ctx = page.ctx;
    y = M;
    text(ctx, `${meta.title}${data.number ? ` ${data.number}` : ''} (continued)`, M, y, { size: 20, color: C.muted });
    y += 44;
  };

  tableHead();
  if (!rows.length && preview) {
    text(ctx, 'Your items appear here', cols.item.x, y + 18, { size: 22, color: C.faint });
    y += 64;
  }
  rows.forEach(({ item, amount: lineAmount, special }, index) => {
    ctx.font = font(22);
    const lines = wrap(ctx, item.name || (preview ? 'Item' : ''), cols.item.w);
    const h = Math.max(1, lines.length) * 30 + 26;
    if (y + h > bottom) {
      breakPage();
      tableHead();
    }
    const ty = y + 14;
    text(ctx, String(index + 1), cols.n.x, ty, { size: 22, color: C.muted });
    lines.forEach((line, li) => text(ctx, line, cols.item.x, ty + li * 30, { size: 22, color: item.name ? C.ink : C.faint }));
    text(ctx, formatNumber(num(item.qty)), cols.qty.right, ty, { size: 22, align: 'right' });
    const rateText = amount.format(fromMinor(toMinor(item.rate, digits)));
    const reduced = special !== null && toMinor(special, digits) !== toMinor(item.rate, digits);
    if (reduced && num(item.rate)) {
      // Normal rate crossed out, so the customer sees the price they were given.
      text(ctx, rateText, cols.rate.right, ty, { size: 22, color: C.muted, align: 'right' });
      ctx.font = font(22);
      const w = ctx.measureText(rateText).width;
      ctx.fillStyle = C.muted;
      ctx.fillRect(cols.rate.right - w, ty + 12, w, 2);
    } else if (num(item.rate) || special === null) {
      text(ctx, rateText, cols.rate.right, ty, { size: 22, align: 'right' });
    }
    if (hasSpecial) {
      const priceText = amount.format(fromMinor(toMinor(special === null ? item.rate : special, digits)));
      text(ctx, priceText, cols.price.right, ty, { size: 22, weight: reduced ? 600 : 400, align: 'right' });
    }
    text(ctx, amount.format(fromMinor(lineAmount)), cols.amt.right, ty, { size: 22, align: 'right' });
    y += h;
    ctx.fillStyle = C.line;
    ctx.fillRect(M, y - 1, contentW, 1);
  });
  y += 30;

  // ----- totals (right) and notes (left) -----
  const totalRows = [];
  if (totals.savings) {
    totalRows.push(['Total at regular rates', money.format(fromMinor(totals.regularSubtotal))]);
    totalRows.push(['Special price savings', `-${money.format(fromMinor(totals.savings))}`]);
  }
  totalRows.push(['Subtotal', money.format(fromMinor(totals.subtotal))]);
  if (totals.discount) {
    const pct = data.discountType === 'amount' ? '' : ` (${formatNumber(num(data.discount))}%)`;
    totalRows.push([`Discount${pct}`, `-${money.format(fromMinor(totals.discount))}`]);
  }
  if (num(data.taxRate)) totalRows.push([`${data.taxName || 'Tax'} (${formatNumber(num(data.taxRate))}%)`, money.format(fromMinor(totals.tax))]);
  const totalsW = 470;
  const totalsH = totalRows.length * 38 + 20 + 60 + (totals.saved ? 34 : 0) + (data.type === 'receipt' ? 34 : 0);

  const notesW = contentW - totalsW - 60;
  const notes = data.notes || {};
  const noteBlocks = [];
  ctx.font = font(24, 600);
  const thanks = wrap(ctx, notes.thanks, notesW);
  if (thanks.length) noteBlocks.push({ lines: thanks, size: 24, weight: 600, color: C.ink, gap: 14 });
  ctx.font = font(20);
  if (notes.payment) {
    noteBlocks.push({ lines: ['Payment details'], size: 19, weight: 600, color: C.muted, gap: 4 });
    noteBlocks.push({ lines: wrap(ctx, notes.payment, notesW), size: 20, weight: 400, color: C.ink, gap: 14 });
  }
  if (notes.terms) {
    noteBlocks.push({ lines: ['Terms'], size: 19, weight: 600, color: C.muted, gap: 4 });
    noteBlocks.push({ lines: wrap(ctx, notes.terms, notesW), size: 20, weight: 400, color: C.muted, gap: 14 });
  }
  const lineH = (b) => b.size + 9;
  const notesH = noteBlocks.reduce((sum, b) => sum + b.lines.length * lineH(b) + b.gap, 0);

  if (y + Math.max(totalsH, notesH) > bottom) breakPage();

  let ty = y;
  const tx = PAGE_W - M;
  for (const [label, value] of totalRows) {
    text(ctx, label, tx - totalsW, ty, { size: 22, color: C.muted });
    text(ctx, value, tx, ty, { size: 22, align: 'right' });
    ty += 38;
  }
  ctx.fillStyle = C.ink;
  ctx.fillRect(tx - totalsW, ty + 4, totalsW, 2);
  ty += 22;
  text(ctx, 'Total', tx - totalsW, ty + 4, { size: 30, weight: 700 });
  text(ctx, money.format(fromMinor(totals.total)), tx, ty, { size: 36, weight: 700, color: C.accent, align: 'right' });
  ty += 56;
  if (totals.saved) {
    text(ctx, `You saved ${money.format(fromMinor(totals.saved))} on this ${data.type === 'quotation' ? 'quotation' : 'bill'}`, tx, ty, { size: 21, weight: 600, color: C.save, align: 'right' });
    ty += 34;
  }
  if (data.type === 'receipt') text(ctx, 'Paid in full', tx, ty, { size: 21, weight: 600, color: C.muted, align: 'right' });

  let ny = y;
  for (const block of noteBlocks) {
    for (const line of block.lines) {
      text(ctx, line, M, ny, { size: block.size, weight: block.weight, color: block.color });
      ny += lineH(block);
    }
    ny += block.gap;
  }

  // ----- footer on every page -----
  pages.forEach(({ ctx: pctx }, i) => {
    const fy = FOOTER_Y;
    if (data.footer) text(pctx, FOOTER_TEXT, PAGE_W / 2, fy, { size: 18, color: C.faint, align: 'center' });
    if (pages.length > 1) text(pctx, `Page ${i + 1} of ${pages.length}`, PAGE_W - M, fy, { size: 18, color: C.faint, align: 'right' });
  });

  return pages.map((p) => p.canvas);
}

// ---------- storage ----------

function today(offsetDays = 0) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

const emptyItem = () => ({ name: '', qty: '1', rate: '', special: '' });

function defaultState() {
  return {
    shop: { name: '', address: '', phone: '', email: '', taxId: '', logo: '' },
    notes: { thanks: 'Thank you for your business.', payment: '', terms: '' },
    taxName: '',
    taxRate: '',
    footer: true,
    counters: { invoice: 1, quotation: 1, receipt: 1 },
    draft: {
      type: 'invoice',
      number: documentNumber('invoice', 1),
      date: today(),
      due: '',
      customer: { name: '', details: '' },
      items: [emptyItem()],
      discount: '',
      discountType: 'percent',
    },
  };
}

function loadState() {
  const base = defaultState();
  try {
    const saved = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
    if (!saved || typeof saved !== 'object') return base;
    const str = (v, max = 400) => (typeof v === 'string' ? v.slice(0, max) : '');
    const draft = saved.draft || {};
    const type = DOC_TYPES[draft.type] ? draft.type : 'invoice';
    const items = Array.isArray(draft.items) ? draft.items.slice(0, 200).map((it) => ({
      name: str(it?.name, 300), qty: str(it?.qty, 20), rate: str(it?.rate, 20), special: str(it?.special, 20),
    })) : [];
    const counters = {};
    for (const key of Object.keys(DOC_TYPES)) counters[key] = Math.max(1, Number(saved.counters?.[key]) | 0);
    return {
      shop: {
        name: str(saved.shop?.name), address: str(saved.shop?.address), phone: str(saved.shop?.phone),
        email: str(saved.shop?.email), taxId: str(saved.shop?.taxId),
        logo: /^data:image\/(png|jpeg);base64,/.test(saved.shop?.logo || '') ? saved.shop.logo : '',
      },
      notes: {
        thanks: typeof saved.notes?.thanks === 'string' ? str(saved.notes.thanks) : base.notes.thanks,
        payment: str(saved.notes?.payment), terms: str(saved.notes?.terms),
      },
      taxName: str(saved.taxName, 20),
      taxRate: str(saved.taxRate, 20),
      footer: saved.footer !== false,
      counters,
      draft: {
        type,
        number: str(draft.number, 30) || documentNumber(type, counters[type]),
        date: str(draft.date, 10) || today(),
        due: str(draft.due, 10),
        customer: { name: str(draft.customer?.name), details: str(draft.customer?.details) },
        items: items.length ? items : [emptyItem()],
        discount: str(draft.discount, 20),
        discountType: draft.discountType === 'amount' ? 'amount' : 'percent',
      },
    };
  } catch {
    return base;
  }
}

function saveState(state) {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    UI.storageFailed();
  }
}

// Shrinks a logo to at most 480 px so it stays small in storage.
async function logoToDataUrl(file) {
  const img = await FileHelper.loadImage(file);
  const max = 480;
  const ratio = Math.min(1, max / Math.max(img.naturalWidth || img.width, img.naturalHeight || img.height));
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round((img.naturalWidth || img.width) * ratio));
  canvas.height = Math.max(1, Math.round((img.naturalHeight || img.height) * ratio));
  canvas.getContext('2d').drawImage(img, 0, 0, canvas.width, canvas.height);
  const png = canvas.toDataURL('image/png');
  if (png.length < 400_000) return png;
  const ctx = canvas.getContext('2d');
  ctx.globalCompositeOperation = 'destination-over';
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  return canvas.toDataURL('image/jpeg', 0.9);
}

function loadImageUrl(url) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error('Could not read the logo.'));
    img.src = url;
  });
}

const canvasBlob = (canvas, type, quality) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error('Could not create the file.'))), type, quality);
});

const safeFileName = (value) => String(value || 'bill').replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-').replace(/\s+/g, '-').slice(0, 60) || 'bill';

// ---------- tool ----------

let cleanup = [];

export default {
  init() {
    const $ = (id) => document.getElementById(id);
    const root = document.querySelector('.invoice-maker-tool');
    if (!root) return;
    const state = loadState();
    let logoImage = null;
    let renderTimer = 0;
    let saveTimer = 0;

    const els = {
      typeButtons: [...root.querySelectorAll('[data-inv-type]')],
      number: $('inv-number'), currency: $('inv-currency'), date: $('inv-date'), due: $('inv-due'),
      dueGroup: $('inv-due-group'), dueLabel: $('inv-due-label'),
      logoInput: $('inv-logo-input'), logoPreview: $('inv-logo-preview'), logoEmpty: $('inv-logo-empty'), logoRemove: $('inv-logo-remove'),
      shopName: $('inv-shop-name'), shopAddress: $('inv-shop-address'), shopPhone: $('inv-shop-phone'),
      shopEmail: $('inv-shop-email'), shopTax: $('inv-shop-tax'),
      customerTitle: $('inv-customer-title'), customerName: $('inv-customer-name'), customerDetails: $('inv-customer-details'),
      items: $('inv-items'), itemCount: $('inv-item-count'), addItem: $('inv-add-item'),
      discount: $('inv-discount'), discountType: $('inv-discount-type'), taxName: $('inv-tax-name'), taxRate: $('inv-tax-rate'),
      regularRow: $('inv-regular-row'), regular: $('inv-regular'), savingsRow: $('inv-savings-row'), savings: $('inv-savings'),
      savedRow: $('inv-saved-row'), saved: $('inv-saved'),
      subtotal: $('inv-subtotal'), discountRow: $('inv-discount-row'), discountTotal: $('inv-discount-total'),
      taxRow: $('inv-tax-row'), taxLabel: $('inv-tax-label'), taxTotal: $('inv-tax-total'), total: $('inv-total'),
      thanks: $('inv-thanks'), payment: $('inv-payment'), terms: $('inv-terms'), footer: $('inv-footer'),
      preview: $('inv-preview'), pageCount: $('inv-page-count'), status: $('inv-status'),
      download: $('inv-download'), share: $('inv-share'), downloadImage: $('inv-download-image'), newBill: $('inv-new'),
    };

    const currency = () => getCurrency();
    const data = () => ({
      ...state.draft,
      shop: state.shop,
      notes: state.notes,
      taxName: state.taxName,
      taxRate: state.taxRate,
      footer: state.footer,
      currency: currency(),
      locale: browserLocale(),
    });

    const setStatus = (message, kind = '') => {
      els.status.textContent = message;
      els.status.classList.toggle('is-error', kind === 'error');
      els.status.classList.toggle('is-success', kind === 'success');
    };

    const scheduleSave = () => {
      clearTimeout(saveTimer);
      saveTimer = setTimeout(() => saveState(state), 300);
    };

    const updateTotals = () => {
      const code = currency();
      const digits = currencyDigits(code);
      const fmt = new Intl.NumberFormat(browserLocale(), { style: 'currency', currency: code, minimumFractionDigits: digits, maximumFractionDigits: digits });
      const t = calculateTotals({ ...state.draft, taxRate: state.taxRate }, digits);
      const show = (minor) => fmt.format(minor / 10 ** digits);
      els.regularRow.classList.toggle('hidden', !t.savings);
      els.savingsRow.classList.toggle('hidden', !t.savings);
      els.regular.textContent = show(t.regularSubtotal);
      els.savings.textContent = `-${show(t.savings)}`;
      els.savedRow.classList.toggle('hidden', !t.saved);
      els.saved.textContent = `Customer saves ${show(t.saved)}`;
      els.subtotal.textContent = show(t.subtotal);
      els.discountRow.classList.toggle('hidden', !t.discount);
      els.discountTotal.textContent = `-${show(t.discount)}`;
      els.taxRow.classList.toggle('hidden', !num(state.taxRate));
      els.taxLabel.textContent = `${state.taxName || 'Tax'} (${formatNumber(num(state.taxRate))}%)`;
      els.taxTotal.textContent = show(t.tax);
      els.total.textContent = show(t.total);
      els.items.querySelectorAll('[data-line-amount]').forEach((el, i) => { el.textContent = show(t.lines[i] || 0); });
      const count = state.draft.items.length;
      els.itemCount.textContent = `${count} item${count === 1 ? '' : 's'}`;
    };

    const renderPreview = () => {
      const pages = drawBill(data(), { preview: true, logo: logoImage });
      pages.forEach((canvas) => {
        canvas.className = 'invoice-page';
        canvas.setAttribute('aria-hidden', 'true');
      });
      els.preview.replaceChildren(...pages);
      els.pageCount.textContent = `${pages.length} page${pages.length === 1 ? '' : 's'}`;
    };

    const refresh = () => {
      updateTotals();
      clearTimeout(renderTimer);
      renderTimer = setTimeout(renderPreview, 120);
      scheduleSave();
    };

    // ----- item rows -----
    const itemRow = (item, index) => {
      const row = document.createElement('div');
      row.className = 'invoice-item-row';
      const field = (key, type, label, attrs = {}) => {
        const input = document.createElement('input');
        input.type = type;
        input.value = item[key];
        input.setAttribute('aria-label', `${label} ${index + 1}`);
        input.dataset.key = key;
        Object.entries(attrs).forEach(([k, v]) => input.setAttribute(k, v));
        input.addEventListener('input', () => {
          state.draft.items[index][key] = input.value;
          refresh();
        });
        return input;
      };
      const name = field('name', 'text', 'Item', { maxlength: '300', placeholder: 'Item or service', class: 'invoice-item-name' });
      const qty = field('qty', 'number', 'Quantity', { min: '0', step: 'any', inputmode: 'decimal', placeholder: 'Qty' });
      const rate = field('rate', 'number', 'Rate', { min: '0', step: 'any', inputmode: 'decimal', placeholder: 'Rate' });
      const special = field('special', 'number', 'Special price', { min: '0', step: 'any', inputmode: 'decimal', placeholder: 'Optional' });
      const amount = document.createElement('output');
      amount.className = 'invoice-item-amount';
      amount.dataset.lineAmount = '';
      const remove = document.createElement('button');
      remove.type = 'button';
      remove.className = 'btn btn-secondary btn-icon';
      remove.textContent = '×';
      remove.setAttribute('aria-label', `Remove item ${index + 1}`);
      remove.addEventListener('click', () => {
        const removed = state.draft.items.splice(index, 1)[0];
        if (!state.draft.items.length) state.draft.items.push(emptyItem());
        renderItems();
        refresh();
        if (removed && (removed.name || removed.rate || removed.special)) {
          UI.showUndo('Item removed.', () => {
            state.draft.items.splice(index, 0, removed);
            const last = state.draft.items.at(-1);
            if (state.draft.items.length > 1 && !last.name && !last.rate && !last.special) state.draft.items.pop();
            renderItems();
            refresh();
          });
        }
      });
      const labelled = (text, el) => {
        const wrapEl = document.createElement('label');
        wrapEl.className = 'invoice-cell';
        const tag = document.createElement('span');
        tag.className = 'invoice-cell-label';
        tag.textContent = text;
        tag.setAttribute('aria-hidden', 'true');
        wrapEl.append(tag, el);
        return wrapEl;
      };
      row.append(name, labelled('Qty', qty), labelled('Rate', rate), labelled('Special', special), labelled('Amount', amount), remove);
      return row;
    };

    function renderItems() {
      els.items.replaceChildren(...state.draft.items.map(itemRow));
    }

    // ----- type -----
    const applyType = () => {
      const meta = DOC_TYPES[state.draft.type];
      els.typeButtons.forEach((btn) => {
        const active = btn.dataset.invType === state.draft.type;
        btn.classList.toggle('is-active', active);
        btn.setAttribute('aria-checked', String(active));
      });
      els.customerTitle.textContent = meta.party;
      els.dueGroup.classList.toggle('hidden', !meta.dateLabel);
      if (meta.dueField) els.dueLabel.textContent = meta.dueField;
    };

    // ----- fill the form from state -----
    const fillForm = () => {
      els.number.value = state.draft.number;
      els.date.value = state.draft.date;
      els.due.value = state.draft.due;
      els.shopName.value = state.shop.name;
      els.shopAddress.value = state.shop.address;
      els.shopPhone.value = state.shop.phone;
      els.shopEmail.value = state.shop.email;
      els.shopTax.value = state.shop.taxId;
      els.customerName.value = state.draft.customer.name;
      els.customerDetails.value = state.draft.customer.details;
      els.discount.value = state.draft.discount;
      els.discountType.value = state.draft.discountType;
      els.taxName.value = state.taxName;
      els.taxRate.value = state.taxRate;
      els.thanks.value = state.notes.thanks;
      els.payment.value = state.notes.payment;
      els.terms.value = state.notes.terms;
      els.footer.checked = state.footer;
      applyType();
      renderItems();
    };

    const showLogo = async () => {
      const has = Boolean(state.shop.logo);
      els.logoPreview.classList.toggle('hidden', !has);
      els.logoEmpty.classList.toggle('hidden', has);
      els.logoRemove.classList.toggle('hidden', !has);
      if (has) {
        els.logoPreview.src = state.shop.logo;
        try {
          logoImage = await loadImageUrl(state.shop.logo);
        } catch {
          logoImage = null;
        }
      } else {
        els.logoPreview.removeAttribute('src');
        logoImage = null;
      }
      renderPreview();
    };

    // ----- bindings -----
    const on = (el, event, fn) => {
      el.addEventListener(event, fn);
      cleanup.push(() => el.removeEventListener(event, fn));
    };
    const bind = (el, set) => on(el, 'input', () => { set(el.value); refresh(); });

    els.typeButtons.forEach((btn) => on(btn, 'click', () => {
      const type = btn.dataset.invType;
      if (type === state.draft.type) return;
      state.draft.type = type;
      state.draft.number = documentNumber(type, state.counters[type]);
      els.number.value = state.draft.number;
      applyType();
      refresh();
    }));
    bind(els.number, (v) => { state.draft.number = v.trim(); });
    bind(els.date, (v) => { state.draft.date = v; });
    bind(els.due, (v) => { state.draft.due = v; });
    bind(els.shopName, (v) => { state.shop.name = v; });
    bind(els.shopAddress, (v) => { state.shop.address = v; });
    bind(els.shopPhone, (v) => { state.shop.phone = v; });
    bind(els.shopEmail, (v) => { state.shop.email = v; });
    bind(els.shopTax, (v) => { state.shop.taxId = v; });
    bind(els.customerName, (v) => { state.draft.customer.name = v; });
    bind(els.customerDetails, (v) => { state.draft.customer.details = v; });
    bind(els.discount, (v) => { state.draft.discount = v; });
    on(els.discountType, 'change', () => { state.draft.discountType = els.discountType.value; refresh(); });
    bind(els.taxName, (v) => { state.taxName = v; });
    bind(els.taxRate, (v) => { state.taxRate = v; });
    bind(els.thanks, (v) => { state.notes.thanks = v; });
    bind(els.payment, (v) => { state.notes.payment = v; });
    bind(els.terms, (v) => { state.notes.terms = v; });
    on(els.footer, 'change', () => { state.footer = els.footer.checked; refresh(); });

    on(els.addItem, 'click', () => {
      if (state.draft.items.length >= 200) return UI.showError('A bill can have up to 200 items.');
      state.draft.items.push(emptyItem());
      renderItems();
      refresh();
      els.items.lastElementChild?.querySelector('input')?.focus();
    });

    on(els.logoInput, 'change', async () => {
      const file = els.logoInput.files?.[0];
      els.logoInput.value = '';
      if (!file) return;
      const check = FileHelper.validateImage(file, 10);
      if (!check.ok) return UI.showError(check.error);
      try {
        state.shop.logo = await logoToDataUrl(file);
        saveState(state);
        await showLogo();
        UI.showSuccess('Logo saved on this device.');
      } catch {
        UI.showError('Could not read that image. Try a PNG or JPG.');
      }
    });
    on(els.logoRemove, 'click', async () => {
      state.shop.logo = '';
      saveState(state);
      await showLogo();
    });

    // ----- output -----
    const validate = () => {
      if (!state.shop.name.trim()) {
        els.shopName.focus();
        setStatus('Add your business name first.', 'error');
        return false;
      }
      const hasItem = state.draft.items.some((it) => it.name.trim() && (num(it.rate) || specialPrice(it) !== null));
      if (!hasItem) {
        els.items.querySelector('input')?.focus();
        setStatus('Add at least one item with a rate.', 'error');
        return false;
      }
      return true;
    };

    // After a bill goes out, the next one gets the next number.
    const markUsed = () => {
      const type = state.draft.type;
      if (state.draft.number === documentNumber(type, state.counters[type])) {
        state.counters[type] += 1;
        saveState(state);
      }
    };

    const fileBase = () => safeFileName(state.draft.number || DOC_TYPES[state.draft.type].title.toLowerCase());

    const makePdf = async () => {
      const PDFLib = await loadPdfLib();
      const doc = await PDFLib.PDFDocument.create();
      const meta = DOC_TYPES[state.draft.type];
      doc.setTitle(`${meta.title[0]}${meta.title.slice(1).toLowerCase()} ${state.draft.number}`.trim());
      doc.setCreator('Pocket Tools');
      doc.setProducer('Pocket Tools (pockettools.in)');
      for (const canvas of drawBill(data(), { scale: 1.5, logo: logoImage })) {
        const jpg = await canvasBlob(canvas, 'image/jpeg', 0.92);
        const image = await doc.embedJpg(await jpg.arrayBuffer());
        const page = doc.addPage([595.28, 841.89]);
        page.drawImage(image, { x: 0, y: 0, width: 595.28, height: 841.89 });
        if (state.footer) {
          // The bill is an image, so the footer link is a PDF link annotation over it.
          const link = doc.context.register(doc.context.obj({
            Type: 'Annot',
            Subtype: 'Link',
            Rect: footerLinkRect(),
            Border: [0, 0, 0],
            A: { Type: 'Action', S: 'URI', URI: PDFLib.PDFString.of(FOOTER_URL) },
          }));
          page.node.set(PDFLib.PDFName.of('Annots'), doc.context.obj([link]));
        }
      }
      const bytes = await doc.save();
      return new File([bytes], `${fileBase()}.pdf`, { type: 'application/pdf' });
    };

    const run = async (button, label, task) => {
      if (!validate()) return;
      UI.setLoading(button, true);
      try {
        await task();
      } catch (error) {
        if (error?.name !== 'AbortError') {
          console.error('[invoice-maker]', error);
          setStatus('Could not create the file. Try again.', 'error');
        }
      } finally {
        UI.setLoading(button, false, label);
      }
    };

    on(els.download, 'click', () => run(els.download, 'Download PDF', async () => {
      const file = await makePdf();
      FileHelper.downloadBlob(file.name, file);
      markUsed();
      setStatus(`${file.name} downloaded.`, 'success');
    }));

    on(els.share, 'click', () => run(els.share, 'Share PDF', async () => {
      const file = await makePdf();
      if (navigator.share && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: file.name });
        markUsed();
        setStatus('Shared.', 'success');
      } else {
        FileHelper.downloadBlob(file.name, file);
        markUsed();
        setStatus(`This browser can't share files, so ${file.name} was downloaded instead.`, 'success');
      }
    }));

    on(els.downloadImage, 'click', () => run(els.downloadImage, 'Download image', async () => {
      const pages = drawBill(data(), { scale: 1, logo: logoImage });
      const out = document.createElement('canvas');
      out.width = pages[0].width;
      out.height = pages.reduce((h, c) => h + c.height, 0);
      let oy = 0;
      const octx = out.getContext('2d');
      for (const c of pages) { octx.drawImage(c, 0, oy); oy += c.height; }
      const blob = await canvasBlob(out, 'image/png');
      FileHelper.downloadBlob(`${fileBase()}.png`, blob);
      markUsed();
      setStatus(`${fileBase()}.png downloaded.`, 'success');
    }));

    on(els.newBill, 'click', () => {
      const previous = structuredClone(state.draft);
      const type = state.draft.type;
      state.draft = {
        ...defaultState().draft,
        type,
        number: documentNumber(type, state.counters[type]),
        discountType: previous.discountType,
      };
      fillForm();
      refresh();
      setStatus('New bill started. Your business details and notes are kept.');
      UI.showUndo('Started a new bill.', () => {
        state.draft = previous;
        fillForm();
        refresh();
      });
    });

    cleanup.push(mountCurrencyPicker(els.currency, { root, allCurrencies: true, onChange: refresh }));
    cleanup.push(() => { clearTimeout(renderTimer); clearTimeout(saveTimer); saveState(state); });

    fillForm();
    updateTotals();
    showLogo();
  },

  destroy() {
    cleanup.forEach((fn) => fn());
    cleanup = [];
  },
};
