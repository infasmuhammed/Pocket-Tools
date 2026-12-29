#!/usr/bin/env node
// Functional test of every tool, set by set. Each tool gets real input (files
// made in the page, typed values) and the real result is checked: the text it
// shows, or the file it downloads (decoded: image size, PDF pages, ZIP).
// Every tool also gets the shared checks:
//   - no JavaScript errors, failed requests or CSP violations
//   - the primary action with no input doesn't crash
//   - no sideways scrolling on a 390px-wide phone
//   - reachable with the keyboard (Tab lands inside the tool)
//   - no error when it is left straight after an edit
//   - typing in every box, long text and imperfect files (tools/person.mjs)
// And each app is opened offline once its service worker is installed.
//
//   npm run test:tools                    all sets
//   npm run test:tools -- photos pdf      only these sets
//   npm run test:tools -- --offline-only  only the offline check
//   npm run test:tools -- --retry         a tool that fails gets a second try (for the
//                                         daily test of the live site: networks hiccup)
//
// BASE_URL=http://localhost:8080 tests a running copy (such as the Docker
// container) instead of the files in this folder.
//
// Sets live in tests/browser/tools/<set>.mjs.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSER, launch, openPage } from './launch.mjs';
import { ROOT, startServer } from './server.mjs';
import { makeHarness, pageInit } from './tools/harness.mjs';
import { imperfectFiles, longText, typeIntoEveryBox } from './tools/person.mjs';

const SETS = ['photos', 'pdf', 'text-money', 'everyday-more', 'dev-colors-mobile', 'dev-format-encode', 'dev-data-ai', 'qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop'];
const wanted = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const offlineOnly = process.argv.includes('--offline-only');
const runSets = offlineOnly ? [] : wanted.length ? SETS.filter((s) => wanted.includes(s)) : SETS;
const retry = process.argv.includes('--retry');
const skipOffline = !offlineOnly && (process.argv.includes('--no-offline') || wanted.length > 0);

const { tools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tools.json'), 'utf8'));
const byKey = new Map(tools.map((t) => [`${t.app}:${t.id}`, t]));

const server = process.env.BASE_URL ? null : await startServer();
const base = server ? `http://127.0.0.1:${server.address().port}` : process.env.BASE_URL.replace(/\/$/, '');
const browser = await launch();
const contextOptions = { serviceWorkers: 'block', acceptDownloads: false, viewport: { width: 1280, height: 900 }, locale: 'en-US', timezoneId: 'Asia/Kolkata' };
const newVisitor = async (options = {}) => {
  const visitor = await browser.newContext({ ...contextOptions, ...options });
  await visitor.addInitScript(pageInit);
  return visitor;
};
const shared = await newVisitor();

const failures = [];
let checked = 0;

function watch(page, problems) {
  page.on('pageerror', (err) => problems.push(`JS error: ${err.message}`));
  page.on('console', (msg) => {
    if (msg.type() !== 'error') return;
    // The response check below reports these itself, with the address.
    if (/^Failed to load resource: the server responded/.test(msg.text()) && msg.location().url.startsWith(base)) return;
    problems.push(`console error: ${msg.text()}`);
  });
  page.on('requestfailed', (req) => {
    if (req.url().startsWith(base) && !/net::ERR_ABORTED/.test(req.failure()?.errorText || '')) problems.push(`request failed: ${req.url().replace(base, '')}`);
  });
  page.on('response', (res) => {
    // Safari loads linked pages early, and Cloudflare refuses that for some of
    // them. The page itself still opens when someone follows the link.
    if (res.headers()['cf-speculation-refused']) return;
    if (res.url().startsWith(base) && res.status() >= 400) problems.push(`HTTP ${res.status()}: ${res.url().replace(base, '')}`);
  });
  page.on('dialog', (d) => d.accept().catch(() => {}));
}

async function openTool(page, tool) {
  await openPage(page, base + tool.appUrl);
  await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 8000 });
  await page.waitForTimeout(300);
}

async function runTest(set, test, again = false) {
  const tool = byKey.get(`${test.app}:${test.id}`);
  const name = `[${set}] ${test.app}: ${test.id}`;
  if (!tool) { failures.push(`${name}\n    not in tools.json`); return; }
  const problems = [];
  const fail = (msg) => problems.push(msg);

  // 1. The real workflow. A second try starts clean: tools remember what was typed.
  const context = again ? await newVisitor() : shared;
  let page = await context.newPage();
  watch(page, problems);
  try {
    await openTool(page, tool);
    await test.run(makeHarness(page, { fail }), tool);
  } catch (err) {
    problems.push(err.message.split('\n')[0]);
  }
  await page.waitForTimeout(200);
  await page.close();

  // 2. Shared checks on a fresh page: empty action, phone width, keyboard.
  page = await context.newPage();
  watch(page, problems);
  try {
    await page.setViewportSize({ width: 390, height: 844 });
    await openTool(page, tool);
    const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
    if (overflow > 1) {
      const culprit = await page.evaluate(() => {
        const w = window.innerWidth;
        const el = [...document.querySelectorAll('#tool-container *')].find((e) => e.getBoundingClientRect().right > w + 1 && getComputedStyle(e).position !== 'fixed');
        return el ? `${el.tagName.toLowerCase()}${el.id ? '#' + el.id : ''}.${[...el.classList].join('.')}` : '?';
      });
      problems.push(`phone: page scrolls sideways by ${overflow}px (e.g. ${culprit})`);
    }
    if (test.empty !== false) {
      const primary = test.empty || '#tool-container :is(.btn-primary, button.primary):visible';
      const btn = page.locator(primary).first();
      if (await btn.count() && await btn.isEnabled().catch(() => false)) await btn.click({ timeout: 3000 }).catch(() => {});
      await page.waitForTimeout(300);
    }
    if (test.file) {
      // A corrupt file with the right extension must be rejected with a visible
      // message, not crash. (Logging it to the console is fine.)
      const bogus = test.file.pdf
        ? { kind: 'text', text: 'not really a pdf', name: 'broken.pdf', type: 'application/pdf' }
        : { kind: 'text', text: 'not really an image', name: 'broken.jpg', type: 'image/jpeg' };
      const mark = problems.length;
      await page.evaluate(() => {
        window.__seen = [];
        new MutationObserver((ms) => {
          for (const m of ms) {
            if (m.type === 'characterData') window.__seen.push(m.target.textContent || '');
            for (const n of m.addedNodes) window.__seen.push(n.innerText || n.textContent || '');
          }
        }).observe(document.body, { childList: true, subtree: true, characterData: true });
      });
      await page.evaluate(([s, sp]) => window.__setFiles(s, [sp]), [test.file.sel, bogus]).catch((err) => problems.push(`broken file: ${err.message}`));
      await page.waitForTimeout(1500);
      const logged = problems.splice(mark).filter((p) => !p.startsWith('console error'));
      problems.push(...logged.map((p) => `broken file: ${p}`));
      const told = await page.evaluate(() => {
        const re = /not (a )?(supported|valid|readable)|could ?n[o']t|unable|unsupported|invalid|damaged|corrupt|failed|error|skipped|rejected|do(es)? not match/i;
        return window.__seen.some((t) => re.test(t)) || re.test(document.body.innerText);
      });
      if (!told) problems.push('broken file: no message shown to the user');
    }
    // Tab from the top of the page, not from the button clicked above: Safari's Tab
    // skips buttons, so from there it may never come back to a field.
    await page.evaluate(() => {
      document.body.tabIndex = -1;
      document.body.focus();
      document.body.removeAttribute('tabindex');
      document.querySelector('#tool-container')?.scrollIntoView();
    });
    let inside = false;
    for (let i = 0; i < 40 && !inside; i += 1) {
      await page.keyboard.press('Tab');
      inside = await page.evaluate(() => Boolean(document.activeElement?.closest('#tool-container .tool-header ~ *, #tool-container section, #tool-container .panel, #tool-container form, #tool-container [class*="-tool"] > *')) && !document.activeElement.closest('.ui-sponsor-line, .ui-report'));
    }
    if (!inside) problems.push('keyboard: Tab never reaches the tool controls');
    // Leaving straight after an edit: a delayed update must not hit a closed tool.
    await page.evaluate(() => {
      document.querySelectorAll('#tool-container :is(input, textarea, select):not([type="file"])').forEach((el) => el.dispatchEvent(new Event('input', { bubbles: true })));
      location.hash = '#/';
    });
    await page.waitForTimeout(400);
  } catch (err) {
    problems.push(`shared checks: ${err.message.split('\n')[0]}`);
  }
  await page.close();

  // 3. What a person does. In a browser of its own: tools remember what is typed.
  const visitor = await newVisitor({ viewport: { width: 390, height: 844 } });
  try {
    page = await visitor.newPage();
    watch(page, problems);
    if (test.file && test.imperfect !== false) {
      await openTool(page, tool);
      problems.push(...await imperfectFiles(page, test.file));
      await page.goto('about:blank');
    }
    await openTool(page, tool);
    problems.push(...await typeIntoEveryBox(page));
    problems.push(...await longText(page));
  } catch (err) {
    problems.push(`person checks: ${err.message.split('\n')[0]}`);
  }
  await visitor.close();
  if (again) await context.close();

  checked += 1;
  const allowed = (p) => test.allowConsole?.some((re) => p.startsWith('console error') && re.test(p));
  const unique = [...new Set(problems)].filter((p) => !allowed(p));
  if (unique.length && retry && !again) {
    console.log(`\n${name}: trying again after\n    ${unique.join('\n    ')}`);
    checked -= 1;
    await runTest(set, test, true);
    return;
  }
  if (unique.length) failures.push(`${name}\n    ${unique.join('\n    ')}`);
  process.stdout.write(unique.length ? 'F' : '.');
}

for (const set of runSets) {
  const mod = await import(path.join(path.dirname(fileURLToPath(import.meta.url)), 'tools', `${set}.mjs`));
  process.stdout.write(`\n${set.padEnd(20)} `);
  for (const test of mod.tests) await runTest(set, test);
}

// 3. Offline: install each app's service worker, go offline, open every tool.
if (!skipOffline) {
  process.stdout.write(`\n${'offline'.padEnd(20)} `);
  for (const app of ['everyday', 'dev', 'qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop']) {
    const ctx = await browser.newContext();
    const page = await ctx.newPage();
    const problems = [];
    let current = 'app home';
    page.on('pageerror', (err) => problems.push(`${current}: JS error: ${err.message} ${(err.stack || '').split('\n')[1]?.trim() || ''}`));
    try {
      await page.goto(`${base}/apps/${app}/`, { waitUntil: 'load' });
      // Active means every file is saved. (Asked again and again here, because
      // waitForFunction takes the promise itself for a yes and doesn't wait.)
      const saved = () => page.evaluate(async () => (await navigator.serviceWorker.getRegistration())?.active?.state === 'activated');
      for (let i = 0; i < 300 && !(await saved()); i += 1) await page.waitForTimeout(100);
      if (!(await saved())) problems.push('not ready for offline use after 30 seconds');
      // A real page load served by the service worker (opening or reloading a
      // tool link). Switching tools only changes the #hash, so this is the one
      // path that catches a bad cached page (e.g. ERR_FAILED from a redirect).
      const firstTool = tools.find((t) => t.app === app);
      const reload = async (label) => {
        current = label;
        try {
          await page.goto(base + firstTool.appUrl, { waitUntil: 'load' });
          await page.reload({ waitUntil: 'load' });
          const ok = await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
          if (!ok) problems.push(`${label}: ${firstTool.id} did not open`);
        } catch (err) { problems.push(`${label}: ${err.message.split('\n')[0]}`); }
      };
      await reload('reload a tool link online');
      // Firefox can't open saved pages while a test holds a route (see launch.mjs).
      await ctx.unrouteAll();
      await ctx.setOffline(true);
      await reload('reload a tool link offline');
      for (const tool of tools.filter((t) => t.app === app)) {
        current = tool.id;
        await page.goto(base + tool.appUrl, { waitUntil: 'load' }).catch(() => {});
        const ok = await page.locator('#tool-container .tool-header').first().waitFor({ state: 'visible', timeout: 6000 }).then(() => true, () => false);
        if (!ok) problems.push(`${tool.id} does not open offline`);
      }
    } catch (err) {
      problems.push(err.message.split('\n')[0]);
    }
    await ctx.close();
    checked += 1;
    if (problems.length) failures.push(`[offline] ${app}\n    ${[...new Set(problems)].join('\n    ')}`);
    process.stdout.write(problems.length ? 'F' : '.');
  }
}

await browser.close();
server?.close();
process.stdout.write('\n');
if (failures.length) {
  console.error(`\n${failures.length} of ${checked} failed:\n  ${failures.join('\n  ')}`);
  process.exit(1);
}
console.log(`Tool tests passed: ${checked} checks.`);
