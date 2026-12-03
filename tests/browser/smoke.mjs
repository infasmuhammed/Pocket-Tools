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
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.wasm': 'application/wasm', '.txt': 'text/plain',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

// Production headers for every path (the "/*" block of _headers).
function siteHeaders() {
  const headers = {};
  const lines = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n');
  let inAll = false;
  for (const line of lines) {
    if (/^\S/.test(line)) { inAll = line.trim() === '/*'; continue; }
    const m = inAll && /^\s+([\w-]+):\s*(.+)$/.exec(line);
    if (m) headers[m[1]] = m[2].trim();
  }
  return headers;
}

function startServer() {
  const headers = siteHeaders();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404, headers).end('not found'); return; }
    res.writeHead(200, { ...headers, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

async function launch() {
  try {
    return await chromium.launch();
  } catch (err) {
    if (process.env.CI) throw err;
    return chromium.launch({ channel: 'chrome' }); // local fallback: installed Google Chrome
  }
}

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
for (const p of ['/home/', '/tools/', '/sponsor/', '/sponsor/terms/', '/privacy/', '/apps/everyday/', '/apps/dev/', '/tools/pdf-merge/']) {
  await check(p, async (page) => {
    await page.goto(base + p, { waitUntil: 'load' });
    await page.waitForTimeout(300);
  });
}

// 2. Every tool in both apps: it renders its header and the sponsor line, with no errors.
const { tools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tools.json'), 'utf8'));
for (const tool of tools) {
  await check(`${tool.app}: ${tool.id}`, async (page) => {
    await page.goto(base + tool.appUrl, { waitUntil: 'load' });
    await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
    await page.locator('#tool-container .ui-sponsor-line').first().waitFor({ state: 'attached', timeout: 4000 });
    const report = page.locator('#tool-container .ui-report a').first();
    await report.waitFor({ state: 'attached', timeout: 4000 });
    const href = await report.getAttribute('href');
    if (!href?.includes('/issues/new?') || !href.includes(encodeURIComponent(tool.appUrl.split('#/tool/')[1]))) throw new Error(`report link wrong: ${href}`);
    await page.waitForTimeout(250); // let init() finish and surface late errors
  });
}

// 3. Merge PDF end to end: make two PDFs, render thumbnails with PDF.js, merge with pdf-lib.
await check('everyday: merge-pdf end to end', async (page) => {
  await page.goto(`${base}/apps/everyday/#/tool/merge-pdf`, { waitUntil: 'load' });
  await page.locator('#tool-container input[type=file]').waitFor({ state: 'attached' });
  const result = await page.evaluate(async () => {
    const { loadPdfLib, loadPdfJs } = await import('/apps/everyday/js/core/lazy.js');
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

await browser.close();
server.close();
process.stdout.write('\n');
if (failures.length) {
  console.error(`\n${failures.length} of ${checked} checks failed:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`Browser smoke test passed: ${checked} checks (${tools.length} tools).`);
