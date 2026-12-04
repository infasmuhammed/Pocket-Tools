// Builds the list of every tool from the two app registries and writes:
//   tools/tools.json    used by the ⌘K search on every page
//   tools/index.html    the "All tools" page
//
// Run after adding, removing or renaming a tool:
//   node scripts/build-tools-index.mjs          (write files)
//   node scripts/build-tools-index.mjs --check  (exit 1 if they are out of date; used by npm test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { stamp } from './lib/versions.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const SITE = 'https://pockettools.in';

// ---------- collect ----------

async function everydayTools() {
  const registry = await import(pathToFileURL(path.join(root, 'apps/everyday/js/registry.js')).href);
  const labels = new Map(registry.CATEGORIES.map((c) => [c.id, c.label]));
  return {
    app: 'everyday', appName: 'Pocket Everyday', categories: registry.CATEGORIES,
    tools: registry.TOOLS.map((t) => ({ id: t.id, name: t.name, category: t.category, categoryLabel: labels.get(t.category), desc: t.desc })),
  };
}

function devTools() {
  const source = read('apps/dev/js/app.js');
  const block = (name) => source.match(new RegExp(`const ${name} = \\[([\\s\\S]*?)\\n\\];`))[1];
  const field = (line, key) => (line.match(new RegExp(`${key}: "((?:[^"\\\\]|\\\\.)*)"`)) || [])[1];
  const categories = block('CATEGORIES').split('\n').filter((l) => l.includes('id:')).map((l) => ({ id: field(l, 'id'), label: field(l, 'label') }));
  const labels = new Map(categories.map((c) => [c.id, c.label]));
  const tools = block('TOOLS').split('\n').filter((l) => l.includes('id:')).map((l) => ({
    id: field(l, 'id'), name: field(l, 'name'), category: field(l, 'category'), categoryLabel: labels.get(field(l, 'category')), desc: field(l, 'desc'),
  }));
  return { app: 'dev', appName: 'Pocket Dev', categories, tools };
}

// app + tool id → public page slug, read from each page's main "Open" button.
function landingPages() {
  const map = new Map();
  for (const slug of fs.readdirSync(path.join(root, 'tools'))) {
    const file = path.join(root, 'tools', slug, 'index.html');
    if (!fs.existsSync(file) || slug === 'index.html') continue;
    const m = fs.readFileSync(file, 'utf8').match(/class="button primary" href="\/apps\/(everyday|dev)\/#\/tool\/([a-z0-9-]+)"/);
    if (m) map.set(`${m[1]}:${m[2]}`, slug);
  }
  return map;
}

async function collect() {
  const pages = landingPages();
  const apps = [await everydayTools(), devTools()];
  const tools = [];
  for (const app of apps) {
    for (const t of app.tools) {
      const slug = pages.get(`${app.app}:${t.id}`);
      tools.push({
        id: t.id, app: app.app, appName: app.appName, name: t.name, desc: t.desc,
        category: t.category, categoryLabel: t.categoryLabel,
        appUrl: `/apps/${app.app}/#/tool/${t.id}`,
        pageUrl: slug ? `/tools/${slug}/` : null,
      });
    }
  }
  return { apps, tools };
}

// ---------- render ----------

const unesc = (s) => String(s).replace(/<[^>]+>/g, '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&amp;/g, '&').replace(/\s+/g, ' ').trim();
const esc = (s) => String(s ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

function renderPage({ apps, tools }) {
  const total = tools.length;
  const sections = apps.map((app) => {
    const groups = app.categories.map((cat) => {
      const items = tools.filter((t) => t.app === app.app && t.category === cat.id);
      if (!items.length) return '';
      return `
        <div class="all-tools-group" data-group>
          <h3>${esc(cat.label)}</h3>
          <div class="related-grid">
${items.map((t) => `            <a class="related-link" href="${esc(t.pageUrl || t.appUrl)}" data-tool-card data-search="${esc(`${t.name} ${t.desc} ${cat.label} ${app.appName}`.toLowerCase())}">
              <strong>${esc(t.name)}</strong>
              <span>${esc(t.desc)}</span>
            </a>`).join('\n')}
          </div>
        </div>`;
    }).join('');
    const count = tools.filter((t) => t.app === app.app).length;
    return `
    <section class="section" id="${app.app}" aria-labelledby="${app.app}-title" data-app-section>
      <p class="label">${esc(app.appName)} · ${count} tools</p>
      <h2 id="${app.app}-title">${app.app === 'everyday' ? 'Files, PDFs, images, text, money and time' : 'Code, data, colors, encoding and mobile'}</h2>
      <p class="section-copy"><a href="/apps/${app.app}/">Open ${esc(app.appName)}</a> to install it as an app and use every tool offline.</p>${groups}
    </section>`;
  }).join('\n');

  const itemList = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: 'All Pocket Tools',
    numberOfItems: total,
    itemListElement: tools.map((t, i) => ({ '@type': 'ListItem', position: i + 1, name: t.name, url: `${SITE}${t.pageUrl || t.appUrl}` })),
  };
  const description = `All ${total} free Pocket Tools on one page: private, offline browser tools for files, PDFs, images, text, money, time, code and data. No uploads, no sign-up.`;

  return `<!DOCTYPE html>
<!-- Generated by scripts/build-tools-index.mjs. Do not edit by hand. -->
<html lang="en">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0, viewport-fit=cover">
  <meta name="theme-color" content="#121211">
  <meta name="description" content="${esc(description)}">
  <meta name="robots" content="index, follow, max-snippet:-1, max-image-preview:large">
  <meta name="application-name" content="Pocket Tools">
  <meta name="author" content="Pocket Tools">
  <link rel="canonical" href="${SITE}/tools/">

  <meta property="og:type" content="website">
  <meta property="og:site_name" content="Pocket Tools">
  <meta property="og:title" content="All Tools | Pocket Tools">
  <meta property="og:description" content="${esc(description)}">
  <meta property="og:url" content="${SITE}/tools/">
  <meta property="og:image" content="${SITE}/og-image.png">
  <meta property="og:image:width" content="1200">
  <meta property="og:image:height" content="630">
  <meta property="og:image:alt" content="Pocket Tools: free, private browser tools">

  <meta name="twitter:card" content="summary_large_image">
  <meta name="twitter:title" content="All Tools | Pocket Tools">
  <meta name="twitter:description" content="${esc(description)}">
  <meta name="twitter:image" content="${SITE}/og-image.png">

  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; object-src 'none'; base-uri 'self'; form-action 'self';">

  <title>All Tools | ${total} Free Private Browser Tools | Pocket Tools</title>

  <script type="application/ld+json">
${JSON.stringify(itemList, null, 2)}
  </script>
  <link rel="icon" href="/favicon.ico" sizes="48x48">
  <link rel="icon" type="image/png" sizes="96x96" href="/favicon-96x96.png">
  <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png">
  <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png">
  <link rel="stylesheet" href="/tools/tool-page.css?v=2">
  <link rel="stylesheet" href="/shared/css/site.css?v=4">
  <script defer src="/shared/js/all-tools.js?v=1"></script>
</head>
<body>
  <header class="topbar">
    <a class="brand" href="/home/" aria-label="Pocket Tools home">
      <img src="/apps/everyday/assets/pocket-tools-logo-192.png" alt="" aria-hidden="true">
      <span>Pocket Tools</span>
    </a>
    <nav class="nav" aria-label="Primary navigation">
      <a href="/home/">Home</a>
      <a href="/apps/everyday/">Pocket Everyday</a>
      <a href="/apps/dev/">Pocket Dev</a>
      <a href="https://github.com/infasmuhammed/Pocket-Tools" target="_blank" rel="noopener">GitHub</a>
    </nav>
  </header>
  <main>
    <section class="hero all-tools-hero" aria-labelledby="page-title">
      <div class="hero-copy">
        <p class="label">All tools</p>
        <h1 id="page-title">Every Pocket Tool on one page.</h1>
        <p>${total} free tools that run in your browser. Nothing is uploaded, nothing is tracked, and installed apps keep working offline.</p>
        <div class="all-tools-filter">
          <label for="all-tools-filter">Filter tools</label>
          <input id="all-tools-filter" type="search" placeholder="Type to filter, e.g. pdf, json, color" autocomplete="off">
          <p id="all-tools-count" class="all-tools-count" aria-live="polite">Showing all ${total} tools.</p>
        </div>
      </div>
    </section>
${sections}
    <p class="section all-tools-empty" id="all-tools-empty" hidden>No tools match that filter.</p>
  </main>
  <footer class="footer">
    <span>Pocket Tools</span>
    <div class="footer-links">
      <a href="/home/">Home</a>
      <a href="/tools/">All tools</a>
      <a href="/sponsor/">Sponsor</a>
      <a href="/privacy/">Privacy</a>
    </div>
  </footer>
</body>
</html>
`;
}

// ---------- tool page extras ----------
// Adds the tool-specific "Good to know" section and FAQs from
// scripts/tool-page-extras.mjs to each tools/<slug>/index.html, between marker
// comments, and keeps the page's FAQPage data in step with the visible FAQ.
// Safe to run repeatedly: the marked blocks are replaced, never duplicated.

const FACTS_START = '<!-- tool-extras:facts (generated by scripts/build-tools-index.mjs) -->';
const FACTS_END = '<!-- /tool-extras:facts -->';
const FAQ_START = '<!-- tool-extras:faq (generated by scripts/build-tools-index.mjs) -->';
const FAQ_END = '<!-- /tool-extras:faq -->';
const between = (start, end) => new RegExp(`\\n?[ \\t]*${start.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}[\\s\\S]*?${end.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}`);

// nameHtml is already HTML (taken from the page's <h1>), so it is not escaped again.
function toolPageWithExtras(html, slug, nameHtml, extras) {
  let out = html.replace(between(FACTS_START, FACTS_END), '').replace(between(FAQ_START, FAQ_END), '');
  if (!extras) return out;

  const facts = `
    ${FACTS_START}
    <section class="section" aria-labelledby="good-to-know-title">
      <p class="label">Good to know</p>
      <h2 id="good-to-know-title">${nameHtml} features and limits</h2>
      <ul class="steps facts">
${extras.facts.map((f) => `        <li>${esc(f)}</li>`).join('\n')}
      </ul>
    </section>
    ${FACTS_END}`;
  const faqSection = out.indexOf('\n    <section class="section">\n      <p class="label">FAQ</p>');
  if (faqSection < 0) throw new Error(`tools/${slug}/index.html: FAQ section not found`);
  out = `${out.slice(0, faqSection)}${facts}${out.slice(faqSection)}`;

  const faqItems = `
        ${FAQ_START}
${extras.faqs.map(([q, a]) => `        <article>
          <h3>${esc(q)}</h3>
          <p>${esc(a)}</p>
        </article>`).join('\n')}
        ${FAQ_END}`;
  const faqClose = out.indexOf('\n      </div>\n    </section>', out.indexOf('<div class="faq">'));
  if (faqClose < 0) throw new Error(`tools/${slug}/index.html: end of FAQ list not found`);
  out = `${out.slice(0, faqClose)}${faqItems}${out.slice(faqClose)}`;

  // FAQPage data is rebuilt from the questions shown on the page, so the two always match.
  const ldRe = /(<script type="application\/ld\+json">\s*)(\{[^<]*?"@type": "FAQPage"[^<]*?\})(\s*<\/script>)/;
  const ld = out.match(ldRe);
  if (!ld) throw new Error(`tools/${slug}/index.html: FAQPage data not found`);
  const data = JSON.parse(ld[2]);
  const faqHtml = out.slice(out.indexOf('<div class="faq">'), out.indexOf('\n      </div>\n    </section>', out.indexOf('<div class="faq">')));
  data.mainEntity = [...faqHtml.matchAll(/<h3>([\s\S]*?)<\/h3>\s*<p>([\s\S]*?)<\/p>/g)].map(([, q, a]) => ({
    '@type': 'Question', name: unesc(q), acceptedAnswer: { '@type': 'Answer', text: unesc(a) },
  }));
  // \u003c keeps "<" out of the script block, so text like "<p>" can never close it.
  const json = JSON.stringify(data, null, 2).replace(/</g, '\\u003c').split('\n').join('\n  ');
  return out.replace(ldRe, `$1${json}$3`);
}

async function toolPageOutputs(tools) {
  const { EXTRAS } = await import(pathToFileURL(path.join(root, 'scripts/tool-page-extras.mjs')).href);
  const outputs = {};
  const bySlug = new Map(tools.filter((t) => t.pageUrl).map((t) => [t.pageUrl.split('/')[2], t]));
  for (const slug of Object.keys(EXTRAS)) {
    if (!bySlug.has(slug)) throw new Error(`scripts/tool-page-extras.mjs: no tool page for "${slug}"`);
  }
  for (const [slug, tool] of bySlug) {
    const file = `tools/${slug}/index.html`;
    const nameHtml = (read(file).match(/<h1>([^<]+)<\/h1>/) || [])[1] || esc(tool.name);
    outputs[file] = toolPageWithExtras(read(file), slug, nameHtml, EXTRAS[slug]);
  }
  const missing = [...bySlug.keys()].filter((slug) => !EXTRAS[slug]);
  if (missing.length) console.warn(`Tool pages without extras in scripts/tool-page-extras.mjs: ${missing.join(', ')}`);
  return outputs;
}

// ---------- write / check ----------

const data = await collect();
const missingPages = data.tools.filter((t) => !t.pageUrl).map((t) => `${t.app}:${t.id}`);
const outputs = {
  'tools/tools.json': `${JSON.stringify({ generatedBy: 'scripts/build-tools-index.mjs', count: data.tools.length, tools: data.tools }, null, 2)}\n`,
  // ?v= tokens come from file contents (scripts/lib/versions.mjs).
  'tools/index.html': stamp(path.join(root, 'tools/index.html'), renderPage(data)),
  ...(await toolPageOutputs(data.tools)),
};

if (process.argv.includes('--check')) {
  const stale = Object.entries(outputs).filter(([file, content]) => !fs.existsSync(path.join(root, file)) || read(file) !== content).map(([file]) => file);
  if (stale.length) {
    console.error(`Out of date: ${stale.join(', ')}. Run: node scripts/build-tools-index.mjs`);
    process.exit(1);
  }
  console.log(`Tool index is up to date (${data.tools.length} tools).`);
} else {
  for (const [file, content] of Object.entries(outputs)) {
    fs.mkdirSync(path.dirname(path.join(root, file)), { recursive: true });
    fs.writeFileSync(path.join(root, file), content);
  }
  console.log(`Wrote tools/tools.json, tools/index.html and ${Object.keys(outputs).length - 2} tool pages (${data.tools.length} tools).`);
}
if (missingPages.length) console.warn(`Tools without a public page (linked to the app instead): ${missingPages.join(', ')}`);
