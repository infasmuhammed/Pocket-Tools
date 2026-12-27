#!/usr/bin/env node
// Browser smoke test: opens every page and every tool in a real Chromium and
// fails on any JavaScript error, failed request or Content-Security-Policy
// violation. Also runs Merge PDF end to end (PDF.js + pdf-lib).
//
//   npm run test:browser
//
// The site is served by a tiny built-in static server that sends the same CSP
// as production (from _headers), so inline-script mistakes are caught here.
// Uses Playwright's Chromium (CI installs it) or, if that's missing, a local
// Google Chrome.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSER, launch, openPage } from './launch.mjs';

import { ROOT, startServer } from './server.mjs';

// Collects everything that should never happen on a page.
function watch(page, base) {
  const problems = [];
  page.on('pageerror', (err) => problems.push(`JS error: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() === 'error') problems.push(`console error: ${msg.text()}`);
  });
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(base)) problems.push(`request failed: ${req.url().replace(base, '')} (${req.failure()?.errorText})`);
  });
  page.on('response', (res) => {
    if (res.url().startsWith(base) && res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url().replace(base, '')}`);
  });
  return problems;
}

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
// Service workers off: every run tests the files on disk, not a cached copy.
const context = await browser.newContext({ serviceWorkers: 'block' });

const failures = [];
let checked = 0;
async function check(name, fn) {
  const page = await context.newPage();
  const problems = watch(page, base);
  try {
    await fn(page);
  } catch (err) {
    problems.push(err.message.split('\n')[0]);
  }
  await page.close();
  checked += 1;
  if (problems.length) failures.push(`${name}\n    ${[...new Set(problems)].join('\n    ')}`);
  process.stdout.write(problems.length ? 'F' : '.');
}

// 1. Site pages.
for (const p of ['/home/', '/tools/', '/sponsor/', '/sponsor/terms/', '/privacy/', '/apps/everyday/', '/apps/dev/', '/apps/qa/', '/apps/clean/', '/apps/seo/', '/apps/design/', '/apps/creator/', '/apps/student/', '/apps/shop/', '/tools/pdf-merge/']) {
  await check(p, async (page) => {
    await openPage(page, base + p);
    await page.waitForTimeout(300);
  });
}

// 2. Every tool in every app: it renders its header and the sponsor line, with no errors.
const { tools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tools.json'), 'utf8'));
for (const tool of tools) {
  await check(`${tool.app}: ${tool.id}`, async (page) => {
    await openPage(page, base + tool.appUrl);
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
    // Pocket QA has no sponsor spots.
    if (!['qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop'].includes(tool.app)) await page.locator('#tool-container .ui-sponsor-line').first().waitFor({ state: 'attached', timeout: 4000 });
    const report = page.locator('#tool-container .ui-report a').first();
    await report.waitFor({ state: 'attached', timeout: 4000 });
    const href = await report.getAttribute('href');
    if (!href?.includes('/issues/new?') || !href.includes(encodeURIComponent(tool.appUrl.split('#/tool/')[1]))) throw new Error(`report link wrong: ${href}`);
    await page.waitForTimeout(250); // let init() finish and surface late errors
  });
}

// 3. Merge PDF end to end: make two PDFs, render thumbnails with PDF.js, merge with pdf-lib.
await check('everyday: merge-pdf end to end', async (page) => {
  await openPage(page, `${base}/apps/everyday/#/tool/merge-pdf`);
  await page.locator('#tool-container input[type=file]').waitFor({ state: 'attached' });
  const result = await page.evaluate(async () => {
    const { loadPdfLib, loadPdfJs } = await import(new URL('/apps/everyday/js/core/lazy.js', location.href).href);
    const PDFLib = await loadPdfLib();
    const make = async (label, pages) => {
      const doc = await PDFLib.PDFDocument.create();
      const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
      for (let i = 1; i <= pages; i += 1) doc.addPage([300, 400]).drawText(`${label} ${i}`, { x: 40, y: 200, size: 20, font });
      return new File([await doc.save()], `${label}.pdf`, { type: 'application/pdf' });
    };
    const input = document.querySelector('#tool-container input[type=file]');
    const dt = new DataTransfer();
    dt.items.add(await make('Alpha', 2));
    dt.items.add(await make('Beta', 3));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
    const wait = (ms) => new Promise((r) => setTimeout(r, ms));
    const button = (text) => [...document.querySelectorAll('#tool-container button')].find((b) => b.textContent.includes(text));
    const container = document.querySelector('#tool-container');
    for (let i = 0; i < 80 && !/2 PDFs added/.test(container.textContent); i += 1) await wait(100);
    for (let i = 0; i < 40 && !button('Generate Page Thumbnails'); i += 1) await wait(100);
    document.querySelectorAll('#tool-container details').forEach((d) => { d.open = true; });
    button('Generate Page Thumbnails').click();
    let drawn = 0;
    for (let i = 0; i < 60 && drawn < 5; i += 1) {
      await wait(100);
      drawn = [...document.querySelectorAll('#tool-container canvas')].filter((c) => {
        const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data;
        for (let j = 0; j < d.length; j += 16) if (d[j] < 150) return true;
        return false;
      }).length;
    }
    const blobs = [];
    const original = URL.createObjectURL;
    URL.createObjectURL = (b) => { blobs.push(b); return original.call(URL, b); };
    HTMLAnchorElement.prototype.click = () => {}; // don't trigger a real download
    button('Merge PDFs').click();
    for (let i = 0; i < 60 && !blobs.length; i += 1) await wait(100);
    const pdf = blobs.find((b) => b.type === 'application/pdf');
    if (!pdf) return { drawn, pages: 0 };
    const lib = await loadPdfJs();
    const merged = await lib.getDocument({ data: await pdf.arrayBuffer() }).promise;
    const third = await (await merged.getPage(3)).getTextContent();
    return { drawn, pages: merged.numPages, third: third.items.map((t) => t.str).join(' ').trim() };
  });
  if (result.drawn < 5) throw new Error(`only ${result.drawn} of 5 page thumbnails rendered`);
  if (result.pages !== 5 || result.third !== 'Beta 1') throw new Error(`merged PDF wrong: ${JSON.stringify(result)}`);
});

// 4. Switching tools before the first one has loaded: the slow tool must not
//    start up on the page of the tool that replaced it (both apps).
for (const [app, slow, next] of [['everyday', 'photo-pdf', 'color-picker'], ['dev', 'image-color-extractor', 'uuid-generator']]) {
  await check(`${app}: switch tools while one is still loading`, async (page) => {
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route(new RegExp(`/tools/${slow}\\.js`), async (route) => { await held; await route.continue(); });
    await page.goto(`${base}/apps/${app}/#/tool/${slow}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(300);
    await page.evaluate((id) => { location.hash = `#/tool/${id}`; }, next);
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
    release();
    await page.waitForTimeout(800);
    const title = await page.locator('#tool-container .tool-header h2').first().textContent();
    const want = tools.find((t) => t.app === app && t.id === next).name;
    if (!title?.includes(want)) throw new Error(`expected ${want} on screen, got ${title}`);
  });
}

// 4b. A tool may only appear once its code has loaded. Shown earlier, it looks
//     ready but ignores the file someone chooses or the button they press.
for (const [app, id] of [['everyday', 'compress-pdf'], ['dev', 'json-formatter'], ['qa', 'bug-report'], ['clean', 'pdf-cleaner'], ['seo', 'robots-txt'], ['design', 'shadow-maker'], ['creator', 'subtitle-tool'], ['student', 'gpa-calculator'], ['shop', 'margin-calculator']]) {
  await check(`${app}: nothing to press before the tool's code has loaded`, async (page) => {
    let release;
    const held = new Promise((r) => { release = r; });
    await page.route(new RegExp(`/tools/${id}\\.js`), async (route) => { await held; await route.continue(); });
    await page.goto(`${base}/apps/${app}/#/tool/${id}`, { waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(700);
    const early = await page.locator('#tool-container :is(input, button, select, textarea)').count();
    const loading = await page.locator('#tool-container .ui-loader').count();
    release();
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
    if (early || !loading) throw new Error(`${early} controls were shown before the tool could use them`);
  });
}

// 5. Link settings (#/tool/<id>?name=value) from the exact-search pages set the
//    marked controls, and values a control does not accept are ignored.
const presetCases = [
  ['image-compressor?method=target&target=50&format=jpeg', { '#ic-compression-mode': 'target', '#ic-target-kb': '50', '#ic-format': 'image/jpeg' }],
  ['image-compressor?format=evil&target=-5&ic-filename=x', { '#ic-format': 'original', '#ic-target-kb': '250', '#ic-filename': '' }],
  ['photo-pdf?page=a4p', { '#pp-page-size': 'a4p' }],
  ['format-converter?format=png', { '#fc-format': 'image/png' }],
];
for (const [route, want] of presetCases) {
  await check(`everyday: link settings ${route}`, async (page) => {
    await openPage(page, `${base}/apps/everyday/#/tool/${route}`);
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
    await page.waitForTimeout(300);
    for (const [selector, value] of Object.entries(want)) {
      const got = await page.locator(selector).inputValue();
      if (got !== value) throw new Error(`${selector}: expected "${value}", got "${got}"`);
    }
  });
}

// 6. Every exact-search page opens, and its buttons lead to a tool that loads.
const searchPages = fs.readdirSync(path.join(ROOT, 'tools'))
  .filter((d) => fs.existsSync(path.join(ROOT, 'tools', d, 'index.html')) && fs.readFileSync(path.join(ROOT, 'tools', d, 'index.html'), 'utf8').includes('Generated by scripts/build-search-pages.mjs'));
for (const slug of searchPages) {
  await check(`search page: ${slug}`, async (page) => {
    await openPage(page, `${base}/tools/${slug}/`);
    const href = await page.locator('.actions .button.primary').first().getAttribute('href');
    await openPage(page, base + href);
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
  });
}

await browser.close();
server.close();
process.stdout.write('\n');
if (failures.length) {
  console.error(`\n${failures.length} of ${checked} checks failed:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`Browser smoke test passed: ${checked} checks (${tools.length} tools).`);
