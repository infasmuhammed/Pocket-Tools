#!/usr/bin/env node
// Responsive layout audit: every site page and every tool at 13 widths, from a
// 320px phone to a 1920px desktop. Fails on:
//   - sideways scrolling
//   - a control or block sticking out of the panel/card it sits in
//   - siblings in a row or grid overlapping each other
//   - button, label or tab text cut off
//   - buttons, fields or boxes stacked flush against each other (no gap)
//   - a panel that stays in view sliding over its neighbours when scrolling
//
//   npm run test:layout
//   npm run test:layout -- social-resizer image-compressor     only these tools
import fs from 'node:fs';
import path from 'node:path';
import { BROWSER, launch, openPage } from './launch.mjs';
import { ROOT, startServer } from './server.mjs';
import { makeHarness, pageInit } from './tools/harness.mjs';

const WIDTHS = [320, 360, 390, 430, 600, 768, 820, 900, 1024, 1180, 1280, 1440, 1920];
const only = process.argv.slice(2).filter((a) => !a.startsWith('-'));
const { tools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tools.json'), 'utf8'));
const pages = [
  ...['/home/', '/tools/', '/sponsor/', '/sponsor/terms/', '/privacy/', '/apps/everyday/', '/apps/dev/', '/apps/qa/', '/apps/clean/', '/apps/seo/', '/apps/design/', '/apps/creator/', '/apps/student/', '/apps/shop/', '/tools/pdf-merge/', '/tools/json-formatter/', '/tools/compress-image-to-50kb/', '/tools/photo-and-signature-for-online-forms/'].map((p) => ({ name: p, url: p, scope: 'body' })),
  ...tools.map((t) => ({ name: `${t.app}: ${t.id}`, id: t.id, url: t.appUrl, scope: '#tool-container', tool: true })),
].filter((p) => !only.length || only.some((o) => p.name.includes(o)));

// Runs in the page: returns layout problems at the current width.
function audit(scope) {
  const root = document.querySelector(scope) || document.body;
  const vw = window.innerWidth;
  const out = [];
  const name = (el) => {
    if (el.id) return `#${el.id}`;
    const cls = [...el.classList].filter((c) => !/^(is-|active|hidden)/.test(c)).slice(0, 2).join('.');
    return `${el.tagName.toLowerCase()}${cls ? '.' + cls : ''}`;
  };
  const path2 = (el) => { const p = el.parentElement; return p && p !== root ? `${name(p)} > ${name(el)}` : name(el); };
  const shown = (el) => {
    const s = getComputedStyle(el);
    if (s.display === 'none' || s.visibility === 'hidden' || Number(s.opacity) === 0) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0;
  };
  const clipsOrScrolls = (el) => { const s = getComputedStyle(el); return /(auto|scroll|hidden|clip)/.test(s.overflowX + s.overflow); };
  const outOfFlow = (el) => /absolute|fixed/.test(getComputedStyle(el).position);
  const srOnly = (el) => { const s = getComputedStyle(el); return s.clipPath === 'inset(50%)' || (s.position === 'absolute' && parseFloat(s.width) <= 1); };
  const skip = (el) => srOnly(el) || el.closest('.ui-sponsor-line, .sr-only, .visually-hidden, [aria-hidden="true"], svg, canvas, option, datalist, .command-palette, dialog:not([open])');

  // 1. Sideways scroll.
  const over = document.documentElement.scrollWidth - vw;
  if (over > 1) {
    const culprit = [...root.querySelectorAll('*')].find((e) => shown(e) && !outOfFlow(e) && e.getBoundingClientRect().right > vw + 1 && !e.closest('[style*="overflow"]'));
    out.push(`page scrolls sideways by ${over}px${culprit ? ` (${path2(culprit)})` : ''}`);
  }

  const all = [...root.querySelectorAll('*')].filter((el) => !skip(el) && shown(el));
  // 2. Sticking out of a bordered/filled box (panel, card, fieldset, details).
  const isBox = (el) => {
    const s = getComputedStyle(el);
    return parseFloat(s.borderRightWidth) > 0 || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || clipsOrScrolls(el);
  };
  const reported = new Set();
  for (const el of all) {
    if (outOfFlow(el) || /^(TD|TH|TR|SPAN|A|STRONG|EM|B|I|SMALL|CODE|LABEL)$/.test(el.tagName) && getComputedStyle(el).display.startsWith('inline')) continue;
    const r = el.getBoundingClientRect();
    for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) {
      if (clipsOrScrolls(p)) break; // inside a scroller/clipper: fine (or hidden on purpose)
      if (!isBox(p)) continue;
      const pr = p.getBoundingClientRect();
      const s = getComputedStyle(p);
      const right = pr.right - parseFloat(s.borderRightWidth);
      const left = pr.left + parseFloat(s.borderLeftWidth);
      if (r.right > right + 2 || r.left < left - 2) {
        const key = `${name(p)}|${name(el)}`;
        if (!reported.has(key) && ![...reported].some((k) => k.startsWith(`${name(p)}|`))) {
          reported.add(key);
          out.push(`${path2(el)} sticks out of ${name(p)} by ${Math.round(Math.max(r.right - right, left - r.left))}px`);
        }
      }
      break; // only the nearest box matters
    }
  }

  // 3. Siblings overlapping in a flex/grid container.
  for (const parent of all) {
    const d = getComputedStyle(parent).display;
    if (!/flex|grid/.test(d)) continue;
    const kids = [...parent.children].filter((k) => !skip(k) && shown(k) && !outOfFlow(k));
    for (let i = 0; i < kids.length; i += 1) {
      const a = kids[i].getBoundingClientRect();
      for (let j = i + 1; j < kids.length; j += 1) {
        const b = kids[j].getBoundingClientRect();
        const w = Math.min(a.right, b.right) - Math.max(a.left, b.left);
        const h = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
        if (w > 3 && h > 3) { out.push(`${name(kids[i])} and ${name(kids[j])} overlap in ${name(parent)} (${Math.round(w)}×${Math.round(h)}px)`); j = kids.length; i = kids.length; }
      }
    }
  }

  // 4. Text cut off in buttons, labels, tabs, chips.
  for (const el of all) {
    if (!el.matches('button, .btn, label, [role="tab"], .chip, .tool-card h3, .ui-choice, summary, h1, h2, h3')) continue;
    const s = getComputedStyle(el);
    if (el.scrollWidth > el.clientWidth + 2 && /(hidden|clip)/.test(s.overflowX) && s.textOverflow !== 'ellipsis') {
      out.push(`text cut off in ${path2(el)} ("${el.textContent.trim().slice(0, 30)}")`);
    } else if (el.matches('button, .btn') && el.scrollWidth > el.clientWidth + 2) {
      out.push(`text spills out of ${path2(el)} ("${el.textContent.trim().slice(0, 30)}")`);
    }
  }
  // 5. Boxes stacked with no breathing room: a button, field or bordered box
  //    sitting flush (0-3px) against another one below it.
  const solid = (el) => {
    if (el.matches('button, .btn, input:not([type="checkbox"]):not([type="radio"]):not([type="range"]), select, textarea')) return true;
    const s = getComputedStyle(el);
    return parseFloat(s.borderTopWidth) > 0 && parseFloat(s.borderBottomWidth) > 0 && !/inline/.test(s.display);
  };
  const boxes = all.filter((el) => solid(el) && !outOfFlow(el) && !el.closest('summary, table, .ui-segmented, [role="tablist"], [role="radiogroup"]'));
  const panelOf = (el) => { for (let p = el.parentElement; p && p !== document.body; p = p.parentElement) if (solid(p) || clipsOrScrolls(p) || p.matches('section, details, article, .panel, .tool-panel, .image-panel')) return p; return null; };
  const touching = new Set();
  for (const a of boxes) {
    const ra = a.getBoundingClientRect();
    for (const b of boxes) {
      if (a === b || a.contains(b) || b.contains(a) || panelOf(a) !== panelOf(b)) continue;
      const rb = b.getBoundingClientRect();
      const gap = rb.top - ra.bottom;
      const across = Math.min(ra.right, rb.right) - Math.max(ra.left, rb.left);
      if (gap >= -1 && gap < 4 && across > 24) {
        const key = `${name(a)} / ${name(b)}`;
        if (!touching.has(key)) { touching.add(key); out.push(`${path2(a)} touches ${path2(b)} below it (${Math.round(gap)}px gap)`); }
      }
    }
  }
  return [...new Set(out)];
}

// Panels that stay in view while the page scrolls must not slide over their neighbours.
async function auditScrolled() {
  const sticky = [...document.querySelectorAll('#tool-container *')].filter((el) => getComputedStyle(el).position === 'sticky');
  const out = new Set();
  for (const part of sticky.length ? [0.25, 0.5, 0.75, 1] : []) {
    window.scrollTo(0, (document.documentElement.scrollHeight - innerHeight) * part);
    await new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    for (const el of sticky) {
      const a = el.getBoundingClientRect();
      for (const other of el.parentElement.children) {
        const b = other.getBoundingClientRect();
        if (other !== el && Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3) {
          out.add(`"${el.getAttribute('aria-label') || el.className}" covers "${other.getAttribute('aria-label') || other.className}" while scrolling`);
        }
      }
    }
  }
  window.scrollTo(0, 0);
  return [...out];
}

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();
const context = await browser.newContext({ serviceWorkers: 'block', viewport: { width: 1280, height: 900 }, locale: 'en-US' });
await context.addInitScript(pageInit);
const findings = [];

// Each tool is also audited after its real workflow (from the tool tests) has
// run, so previews, results and lists are on screen.
const workflows = new Map();
for (const set of ['photos', 'pdf', 'text-money', 'everyday-more', 'dev-colors-mobile', 'dev-format-encode', 'dev-data-ai', 'qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop']) {
  const { tests } = await import(`./tools/${set}.mjs`);
  for (const t of tests) workflows.set(`${t.app}: ${t.id}`, t);
}
const expanded = [];
for (const target of pages) {
  expanded.push(target);
  if (target.tool && workflows.has(target.name)) expanded.push({ ...target, name: `${target.name} (with content)`, workflow: workflows.get(target.name) });
}
pages.splice(0, pages.length, ...expanded);

for (const target of pages) {
  const page = await context.newPage();
  const opened = await openPage(page, base + target.url)
    .then(() => true, (err) => { findings.push(`${target.name}: could not open (${err.message.split('\n')[0]})`); return false; });
  if (!opened) { await page.close(); process.stdout.write('x'); continue; }
  if (target.tool) await page.locator('#tool-container .tool-header').first().waitFor({ timeout: 8000 }).catch(() => {});
  await page.waitForTimeout(300);
  if (target.workflow) {
    await target.workflow.run(makeHarness(page, { fail: () => {} })).catch(() => {});
    await page.evaluate(() => document.querySelectorAll('#tool-container details').forEach((d) => { d.open = true; }));
    await page.waitForTimeout(300);
  }
  page.on('dialog', (d) => d.accept().catch(() => {}));
  const byIssue = new Map();
  for (const width of WIDTHS) {
    await page.setViewportSize({ width, height: 900 });
    await page.waitForTimeout(120);
    for (const issue of [...await page.evaluate(audit, target.scope), ...(width === 1440 && target.tool ? await page.evaluate(auditScrolled) : [])]) {
      if (!byIssue.has(issue.replace(/\d+px|\d+×\d+px/g, 'N'))) byIssue.set(issue.replace(/\d+px|\d+×\d+px/g, 'N'), { issue, widths: [] });
      byIssue.get(issue.replace(/\d+px|\d+×\d+px/g, 'N')).widths.push(width);
    }
  }
  await page.close();
  for (const { issue, widths } of byIssue.values()) findings.push(`${target.name} @ ${widths.join(',')}: ${issue}`);
  process.stdout.write(byIssue.size ? 'x' : '.');
}

await browser.close();
server.close();
process.stdout.write('\n');
if (findings.length) {
  console.log(`\n${findings.length} layout problem(s):\n  ${findings.join('\n  ')}`);
  process.exit(1);
}
console.log(`Layout audit passed: ${pages.length} pages × ${WIDTHS.length} widths.`);
