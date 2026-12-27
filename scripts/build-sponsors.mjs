// Builds the sponsor parts of the site from sponsor/sponsors.json:
//   home page "Sponsored" rows, /sponsor/ pricing and booking buttons (home rows
//   and in-tool packages), every contact link on the sponsor, terms and privacy
//   pages, and apps/everyday/sponsors.json + apps/dev/sponsors.json (which
//   sponsors show inside which tool; read by shared/js/tool-sponsors.js).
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
// ---- in-tool sponsors ----
// Pocket QA, Pocket Clean, Pocket SEO, Pocket Design, Pocket Creator, Pocket Student and Pocket Shop have no sponsor spots, so their tools are left out of the slot counts.
const allTools = JSON.parse(read('tools/tools.json')).tools.filter((t) => !['qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop'].includes(t.app)); // { id, app, category, … }
const inTool = data.inTool || { maxPerTool: 3, packages: [] };
const pkg = Object.fromEntries((inTool.packages || []).map((p) => [p.id, p]));
for (const p of inTool.packages || []) {
  if (!(typeof p.price === 'number' && p.price > 0)) problems.push(`package "${p.id}": price must be a positive number`);
  if (p.checkout && !/^https:\/\//.test(p.checkout)) problems.push(`package "${p.id}": checkout must be an https:// link`);
}
const APPS = ['everyday', 'dev'];
for (const s of data.toolSponsors || []) {
  const label = s.name || '(no name)';
  if (!s.name) problems.push('a tool sponsor is missing its name');
  if (!pkg[s.package]) problems.push(`${label}: package "${s.package}" does not exist`);
  if (!APPS.includes(s.app)) problems.push(`${label}: app must be "everyday" or "dev"`);
  if (s.package === 'category' && !allTools.some((t) => t.app === s.app && t.category === s.category)) problems.push(`${label}: no ${s.app} category "${s.category}"`);
  if (s.package === 'tool' && !allTools.some((t) => t.app === s.app && t.id === s.tool)) problems.push(`${label}: no ${s.app} tool "${s.tool}"`);
  if (!/^https:\/\//.test(s.url || '')) problems.push(`${label}: url must start with https://`);
  if (!/^\/sponsor\/logos\/[\w.-]+\.(svg|png|webp)$/.test(s.logo || '')) problems.push(`${label}: logo must be /sponsor/logos/<file>.svg|png|webp`);
  else if (!fs.existsSync(path.join(root, s.logo.slice(1)))) problems.push(`${label}: logo file ${s.logo} not found`);
}
const toolSponsorsFor = (tool) => (data.toolSponsors || []).filter((s) => s.app === tool.app && (
  s.package === 'app' || (s.package === 'category' && s.category === tool.category) || (s.package === 'tool' && s.tool === tool.id)));
const PKG_ORDER = { app: 0, category: 1, tool: 2 };
for (const app of APPS) {
  const n = (data.toolSponsors || []).filter((s) => s.app === app && s.package === 'app').length;
  if (n > 1) problems.push(`${app}: ${n} app-wide sponsors, only 1 allowed`);
}
const categories = [...new Set(allTools.map((t) => `${t.app}:${t.category}`))];
for (const key of categories) {
  const [app, category] = key.split(':');
  const n = (data.toolSponsors || []).filter((s) => s.app === app && s.package === 'category' && s.category === category).length;
  if (n > (pkg.category?.perCategory || 2)) problems.push(`${key}: ${n} category sponsors, only ${pkg.category?.perCategory || 2} allowed`);
}
for (const tool of allTools) {
  const n = toolSponsorsFor(tool).length;
  if (n > inTool.maxPerTool) problems.push(`${tool.app}:${tool.id} would show ${n} sponsors, max ${inTool.maxPerTool}`);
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

// Booking goes through the Worker (worker/index.js), which opens a Dodo checkout
// that also asks for the company name, website and logo URL.
function bookButton(planId, checkout, label, open) {
  if (!open) return `<a class="button secondary" href="${esc(contactHref)}"${contactAttrs}>Join the waitlist</a>`;
  if (checkout) return `<a class="button primary" href="/api/sponsor-checkout?plan=${esc(planId)}" target="_blank" rel="nofollow noopener">${esc(label)}</a>`;
  return `<a class="button primary" href="${esc(contactHref)}"${contactAttrs}>Ask to book</a>`;
}

function card({ id, kicker, name, summary, price, availability, button }) {
  return `<article class="app-card sponsor-plan" id="${esc(id)}">
  <span>${esc(kicker)}</span>
  <h3>${esc(name)}</h3>
  <p>${esc(summary)}</p>
  <p class="sponsor-plan-price"><strong>${money(price)}</strong> / month</p>
  <p class="sponsor-plan-open">${esc(availability)}</p>
  ${button}
</article>`;
}

const grid = (cards, cols, indent) => `<div class="app-grid sponsor-plans sponsor-plans-${cols}">\n${cards.map((c) => c.replace(/^/gm, '  ')).join('\n')}\n</div>`.replace(/^/gm, indent);

function pricing(indent) {
  const cards = data.rows.map((row) => {
    const open = row.slots - sponsorsIn(row).length;
    return card({
      id: `book-${row.id}`,
      kicker: 'Home page',
      name: row.name,
      summary: row.summary,
      price: row.price,
      availability: open > 0 ? `${open} of ${row.slots} slots open` : 'Fully booked',
      button: bookButton(row.id, row.checkout, `Book the ${row.name.toLowerCase()}`, open > 0),
    });
  });
  return grid(cards, data.rows.length, indent);
}

function inToolPricing(indent) {
  const ts = data.toolSponsors || [];
  const cards = (inTool.packages || []).map((p) => {
    let availability; let open;
    if (p.id === 'app') {
      const free = APPS.filter((a) => !ts.some((s) => s.app === a && s.package === 'app'));
      open = free.length > 0;
      availability = free.length === APPS.length ? 'Open in both apps' : free.length ? `Open in Pocket ${free[0] === 'dev' ? 'Dev' : 'Everyday'}` : 'Fully booked';
    } else if (p.id === 'category') {
      const total = categories.length * (p.perCategory || 2);
      const used = ts.filter((s) => s.package === 'category').length;
      open = used < total;
      availability = `${total - used} of ${total} category slots open`;
    } else {
      const withRoom = allTools.filter((t) => toolSponsorsFor(t).length < inTool.maxPerTool).length;
      open = withRoom > 0;
      availability = `${withRoom} of ${allTools.length} tools have room`;
    }
    return card({ id: `book-${p.id}`, kicker: 'Inside the tools', name: p.name, summary: p.summary, price: p.price, availability, button: bookButton(p.id, p.checkout, `Book ${p.name.toLowerCase()}`, open) });
  });
  return grid(cards, cards.length, indent);
}

const contactLink = () => `<a href="${esc(contactHref)}"${contactAttrs}>${esc(contactText)}</a>`;
// General questions (privacy): the email if set, otherwise a plain GitHub issue.
const generalContact = () => (data.contact
  ? `<a href="mailto:${esc(data.contact)}">${esc(data.contact)}</a>`
  : '<a href="https://github.com/infasmuhammed/Pocket-Tools/issues/new" target="_blank" rel="noopener">open an issue on GitHub</a>');
const operator = () => esc(data.operator || 'Pocket Tools');

const PARTS = {
  'home/index.html': { 'sponsor-rows': homeStrip },
  'sponsor/index.html': { pricing, 'in-tool-pricing': inToolPricing, contact: contactLink },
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

// Per-app list of who shows in which tool (only tools with sponsors).
for (const app of APPS) {
  const tools = {};
  for (const tool of allTools.filter((t) => t.app === app)) {
    const list = toolSponsorsFor(tool).sort((a, b) => PKG_ORDER[a.package] - PKG_ORDER[b.package]);
    if (list.length) tools[tool.id] = list.map((s) => ({ name: s.name, url: s.url, logo: s.logo }));
  }
  const file = `apps/${app}/sponsors.json`;
  const appWideOpen = !(data.toolSponsors || []).some((s) => s.app === app && s.package === 'app');
  const content = `${JSON.stringify({ generatedBy: 'scripts/build-sponsors.mjs', maxPerTool: inTool.maxPerTool, appWideOpen, prices: Object.fromEntries((inTool.packages || []).map((p) => [p.id, p.price])), currency: data.currency || 'USD', tools }, null, 2)}\n`;
  if (!fs.existsSync(path.join(root, file)) || read(file) !== content) {
    stale.push(file);
    if (!process.argv.includes('--check')) fs.writeFileSync(path.join(root, file), content);
  }
}

const summary = `home: ${(data.sponsors || []).length} sponsor(s) (${data.rows.map((r) => `${r.id} ${sponsorsIn(r).length}/${r.slots}`).join(', ')}), in-tool: ${(data.toolSponsors || []).length}`;
if (process.argv.includes('--check')) {
  if (stale.length) { console.error(`Sponsor sections out of date in: ${stale.join(', ')}. Run: node scripts/build-sponsors.mjs`); process.exit(1); }
  console.log(`Sponsor sections are up to date (${summary}).`);
} else {
  console.log(stale.length ? `Updated ${stale.join(', ')} (${summary}).` : `Nothing to update (${summary}).`);
}
