// Builds the sponsor parts of the site from sponsor/sponsors.json:
//   home page "Sponsored" rows, /sponsor/ pricing and booking buttons,
//   and every contact link on the sponsor, terms and privacy pages.
//
// Each generated part sits between <!-- build:NAME --> and <!-- /build:NAME -->
// markers in the page; everything else in the page is hand-written.
//
//   node scripts/build-sponsors.mjs          write the pages
//   node scripts/build-sponsors.mjs --check  exit 1 if a page is out of date (npm test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const data = JSON.parse(read('sponsor/sponsors.json'));
const FALLBACK_CONTACT = 'https://github.com/infasmuhammed/Pocket-Tools/issues/new?title=Sponsorship%20enquiry';

// ---------- validate ----------
const problems = [];
const rowIds = new Set();
for (const row of data.rows || []) {
  if (!row.id || rowIds.has(row.id)) problems.push(`row id "${row.id}" is missing or repeated`);
  rowIds.add(row.id);
  if (!Number.isInteger(row.slots) || row.slots < 1) problems.push(`row "${row.id}": slots must be a positive whole number`);
  if (!(typeof row.price === 'number' && row.price > 0)) problems.push(`row "${row.id}": price must be a positive number`);
  if (row.checkout && !/^https:\/\//.test(row.checkout)) problems.push(`row "${row.id}": checkout must be an https:// link`);
}
if (data.contact && !/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(data.contact)) problems.push('contact must be an email address (or empty)');
for (const s of data.sponsors || []) {
  const label = s.name || '(no name)';
  if (!s.name) problems.push('a sponsor is missing its name');
  if (!rowIds.has(s.row)) problems.push(`${label}: row "${s.row}" does not exist`);
  if (!/^https:\/\//.test(s.url || '')) problems.push(`${label}: url must start with https://`);
  if (!/^\/sponsor\/logos\/[\w.-]+\.(svg|png|webp)$/.test(s.logo || '')) problems.push(`${label}: logo must be /sponsor/logos/<file>.svg|png|webp`);
  else if (!fs.existsSync(path.join(root, s.logo.slice(1)))) problems.push(`${label}: logo file ${s.logo} not found`);
}
for (const row of data.rows || []) {
  const taken = (data.sponsors || []).filter((s) => s.row === row.id).length;
  if (taken > row.slots) problems.push(`row "${row.id}" has ${taken} sponsors but only ${row.slots} slots`);
}
if (problems.length) {
  console.error(`sponsor/sponsors.json has problems:\n- ${problems.join('\n- ')}`);
  process.exit(1);
}

// ---------- render ----------
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const contactHref = data.contact ? `mailto:${data.contact}?subject=Sponsoring%20Pocket%20Tools` : FALLBACK_CONTACT;
const contactAttrs = data.contact ? '' : ' target="_blank" rel="noopener"';
const contactText = data.contact || 'open a sponsorship enquiry on GitHub';
const money = (n) => new Intl.NumberFormat('en-US', { style: 'currency', currency: data.currency || 'USD', maximumFractionDigits: 0 }).format(n);
const sponsorsIn = (row) => (data.sponsors || []).filter((s) => s.row === row.id);

function homeStrip(indent) {
  const rows = data.rows.map((row) => {
    const tiles = [
      ...sponsorsIn(row).map((s) => `<a class="sponsor-slot sponsor-slot-filled" href="${esc(s.url)}" target="_blank" rel="sponsored noopener"><img src="${esc(s.logo)}" alt="" width="40" height="40" loading="lazy"><span>${esc(s.name)}</span></a>`),
      ...Array.from({ length: row.slots - sponsorsIn(row).length }, () => `<a class="sponsor-slot" href="/sponsor/#book-${esc(row.id)}">Your logo here</a>`),
    ];
    return `<div class="sponsor-grid sponsor-grid-${esc(row.id)}" aria-label="${esc(row.name)}">\n${tiles.map((t) => `  ${t}`).join('\n')}\n</div>`;
  });
  return rows.join('\n').replace(/^/gm, indent);
}

function pricing(indent) {
  const cards = data.rows.map((row) => {
    const open = row.slots - sponsorsIn(row).length;
    const availability = open > 0 ? `${open} of ${row.slots} slots open` : 'Fully booked';
    const button = open <= 0
      ? `<a class="button secondary" href="${esc(contactHref)}"${contactAttrs}>Join the waitlist</a>`
      : row.checkout
        ? `<a class="button primary" href="${esc(row.checkout)}" target="_blank" rel="noopener">Book the ${esc(row.name.toLowerCase())}</a>`
        : `<a class="button primary" href="${esc(contactHref)}"${contactAttrs}>Ask to book</a>`;
    return `<article class="sponsor-plan" id="book-${esc(row.id)}">
  <h3>${esc(row.name)}</h3>
  <p class="sponsor-plan-summary">${esc(row.summary)}</p>
  <p class="sponsor-plan-price"><strong>${money(row.price)}</strong> / month</p>
  <ul>
    <li>Your logo, name and link</li>
    <li>On the pockettools.in home page</li>
    <li>Cancel anytime</li>
  </ul>
  <p class="sponsor-plan-open">${availability}</p>
  ${button}
</article>`;
  });
  return `<div class="sponsor-plans">\n${cards.map((c) => c.replace(/^/gm, '  ')).join('\n')}\n</div>`.replace(/^/gm, indent);
}

const contactLink = () => `<a href="${esc(contactHref)}"${contactAttrs}>${esc(contactText)}</a>`;
// General questions (privacy): the email if set, otherwise a plain GitHub issue.
const generalContact = () => (data.contact
  ? `<a href="mailto:${esc(data.contact)}">${esc(data.contact)}</a>`
  : '<a href="https://github.com/infasmuhammed/Pocket-Tools/issues/new" target="_blank" rel="noopener">open an issue on GitHub</a>');
const operator = () => esc(data.operator || 'Pocket Tools');

const PARTS = {
  'home/index.html': { 'sponsor-rows': homeStrip },
  'sponsor/index.html': { pricing, contact: contactLink },
  'sponsor/terms/index.html': { contact: contactLink, operator },
  'privacy/index.html': { contact: generalContact, operator },
};

// ---------- write / check ----------
const stale = [];
for (const [file, parts] of Object.entries(PARTS)) {
  const before = read(file);
  let after = before;
  for (const [name, render] of Object.entries(parts)) {
    const re = new RegExp(`(<!-- build:${name} -->)([\\s\\S]*?)(<!-- /build:${name} -->)`, 'g');
    let found = 0;
    after = after.replace(re, (m, open, inner, close) => {
      found += 1;
      const block = /\n/.test(inner);
      if (!block) return `${open}${render('')}${close}`;
      const closeIndent = (inner.match(/\n([ \t]*)$/) || ['', ''])[1];
      const indent = closeIndent;
      return `${open}\n${render(indent)}\n${closeIndent}${close}`;
    });
    if (!found) { console.error(`${file}: missing <!-- build:${name} --> markers`); process.exit(1); }
  }
  if (after !== before) {
    stale.push(file);
    if (!process.argv.includes('--check')) fs.writeFileSync(path.join(root, file), after);
  }
}

const summary = `${(data.sponsors || []).length} sponsor(s), rows: ${data.rows.map((r) => `${r.id} ${sponsorsIn(r).length}/${r.slots}`).join(', ')}`;
if (process.argv.includes('--check')) {
  if (stale.length) { console.error(`Sponsor sections out of date in: ${stale.join(', ')}. Run: node scripts/build-sponsors.mjs`); process.exit(1); }
  console.log(`Sponsor sections are up to date (${summary}).`);
} else {
  console.log(stale.length ? `Updated ${stale.join(', ')} (${summary}).` : `Nothing to update (${summary}).`);
}
