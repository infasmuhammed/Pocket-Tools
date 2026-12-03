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

// ---------- write / check ----------

const data = await collect();
const missingPages = data.tools.filter((t) => !t.pageUrl).map((t) => `${t.app}:${t.id}`);
const outputs = {
  'tools/tools.json': `${JSON.stringify({ generatedBy: 'scripts/build-tools-index.mjs', count: data.tools.length, tools: data.tools }, null, 2)}\n`,
  // ?v= tokens come from file contents (scripts/lib/versions.mjs).
  'tools/index.html': stamp(path.join(root, 'tools/index.html'), renderPage(data)),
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
  console.log(`Wrote ${Object.keys(outputs).join(' and ')} (${data.tools.length} tools).`);
}
if (missingPages.length) console.warn(`Tools without a public page (linked to the app instead): ${missingPages.join(', ')}`);
