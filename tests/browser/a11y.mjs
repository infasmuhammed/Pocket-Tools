#!/usr/bin/env node
// Accessibility audit with axe-core: every site page and every tool, light
// and dark. Prints violations grouped by rule. Exit 1 on any "serious" or
// "critical" violation.
//
//   npm run test:a11y            (add --all to also fail on moderate/minor)
import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { BROWSER, launch, openPage } from './launch.mjs';
import { startServer } from './server.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const AXE = fs.readFileSync(createRequire(import.meta.url).resolve('axe-core/axe.min.js'), 'utf8');
const strictAll = process.argv.includes('--all');

const server = await startServer();
const base = `http://127.0.0.1:${server.address().port}`;
const browser = await launch();

const { tools } = JSON.parse(fs.readFileSync(path.join(ROOT, 'tools/tools.json'), 'utf8'));
const targets = [
  ...['/home/', '/tools/', '/sponsor/', '/sponsor/terms/', '/privacy/', '/apps/everyday/', '/apps/dev/', '/apps/qa/', '/apps/clean/', '/apps/seo/', '/apps/design/', '/apps/creator/', '/apps/student/', '/apps/shop/', '/tools/compress-image-to-50kb/', '/tools/photo-pdf/'].map((p) => ({ name: p, url: p })),
  ...tools.filter((t) => t.pageUrl).map((t) => ({ name: t.pageUrl, url: t.pageUrl })),
  ...tools.map((t) => ({ name: `${t.app}: ${t.id}`, url: t.appUrl, tool: true })),
];

const byRule = new Map();
for (const scheme of ['light', 'dark']) {
  // bypassCSP only so the audit script can be injected; the page itself runs as normal.
  const context = await browser.newContext({ serviceWorkers: 'block', bypassCSP: true, colorScheme: scheme });
  for (const target of targets) {
    const page = await context.newPage();
    await openPage(page, base + target.url);
    if (target.tool) await page.locator('#tool-container .tool-header').first().waitFor({ timeout: 8000 }).catch(() => {});
    await page.waitForTimeout(300);
    await page.addScriptTag({ content: AXE });
    const result = await page.evaluate(async (isTool) => {
      const context = isTool ? { include: ['#view-tool'] } : document;
      const r = await window.axe.run(context, { resultTypes: ['violations'] });
      return r.violations.map((v) => ({ id: v.id, impact: v.impact, help: v.help, nodes: v.nodes.slice(0, 3).map((n) => n.target.join(' ')), count: v.nodes.length }));
    }, Boolean(target.tool));
    for (const v of result) {
      const entry = byRule.get(v.id) || { ...v, pages: new Map() };
      entry.pages.set(`${target.name} (${scheme})`, { count: v.count, nodes: v.nodes });
      byRule.set(v.id, entry);
    }
    await page.close();
    process.stdout.write(result.length ? 'x' : '.');
  }
  await context.close();
}
await browser.close();
server.close();
process.stdout.write('\n');

const order = { critical: 0, serious: 1, moderate: 2, minor: 3 };
const rules = [...byRule.values()].sort((a, b) => order[a.impact] - order[b.impact] || b.pages.size - a.pages.size);
for (const r of rules) {
  console.log(`\n[${r.impact}] ${r.id}: ${r.help} (${r.pages.size} page/theme combos)`);
  for (const [page, info] of [...r.pages].slice(0, 6)) console.log(`   ${page}: ${info.count}× e.g. ${info.nodes[0]}`);
}
const failing = rules.filter((r) => strictAll || r.impact === 'serious' || r.impact === 'critical');
console.log(`\n${rules.length} rule(s) violated; ${failing.length} blocking.`);
process.exit(failing.length ? 1 : 0);
