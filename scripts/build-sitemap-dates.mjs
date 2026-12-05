#!/usr/bin/env node
// Keeps <lastmod> in sitemap.xml true, so search engines know which pages to
// recrawl. Each sitemap URL has source files (a page's index.html; for the
// apps also their sw.js, whose VERSION changes with any app file). A short
// fingerprint of those files is kept in scripts/sitemap-dates.json; when it
// changes, the page's <lastmod> becomes today's date.
//
//   node scripts/build-sitemap-dates.mjs            update (part of npm run stamp)
//   node scripts/build-sitemap-dates.mjs --check    fail if a page changed without a new date (npm test)
//   node scripts/build-sitemap-dates.mjs --seed-from-git
//       one-off: set every date from the last commit that touched the page's files

import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const SITEMAP = path.join(ROOT, 'sitemap.xml');
const STATE = path.join(ROOT, 'scripts/sitemap-dates.json');
const SITE = 'https://pockettools.in';

export function sourcesFor(url) {
  if (!url.startsWith(`${SITE}/`) || !url.endsWith('/')) throw new Error(`Unexpected sitemap URL: ${url}`);
  const dir = url.slice(SITE.length + 1);
  const files = [`${dir}index.html`];
  const app = dir.match(/^apps\/([a-z-]+)\/$/);
  if (app) files.push(`apps/${app[1]}/sw.js`);
  return files;
}

export function fingerprint(contents) {
  const hash = crypto.createHash('sha256');
  for (const text of contents) hash.update(text).update('\0');
  return hash.digest('hex').slice(0, 16);
}

// Pure: returns the new sitemap text, the new state and the URLs whose date changed.
export function updateDates(xml, state, fingerprints, today) {
  const nextState = {};
  const changed = [];
  const out = xml.replace(/<url>([\s\S]*?)<\/url>/g, (block, inner) => {
    const url = inner.match(/<loc>([^<]+)<\/loc>/)?.[1].trim();
    if (!url) throw new Error('A sitemap <url> has no <loc>.');
    const fp = fingerprints[url];
    nextState[url] = fp;
    if (state[url] === fp) return block;
    changed.push(url);
    if (!/<lastmod>[^<]*<\/lastmod>/.test(inner)) throw new Error(`${url} has no <lastmod>.`);
    return block.replace(/<lastmod>[^<]*<\/lastmod>/, `<lastmod>${today}</lastmod>`);
  });
  return { xml: out, state: nextState, changed };
}

function lastCommitDate(files) {
  const out = execFileSync('git', ['log', '-1', '--format=%cs', '--', ...files], { cwd: ROOT, encoding: 'utf8' }).trim();
  return out || null;
}

function main(argv) {
  const check = argv.includes('--check');
  const seed = argv.includes('--seed-from-git');
  const xml = fs.readFileSync(SITEMAP, 'utf8');
  const urls = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
  const fingerprints = {};
  for (const url of urls) {
    const files = sourcesFor(url);
    for (const f of files) if (!fs.existsSync(path.join(ROOT, f))) throw new Error(`${url}: missing ${f}`);
    fingerprints[url] = fingerprint(files.map((f) => fs.readFileSync(path.join(ROOT, f), 'utf8')));
  }

  if (seed) {
    let seeded = xml;
    for (const url of urls) {
      const date = lastCommitDate(sourcesFor(url));
      if (!date) continue;
      const loc = `<loc>${url}</loc>`;
      seeded = seeded.replace(new RegExp(`(${loc.replace(/[.*+?^${}()|[\]\\/]/g, '\\$&')}\\s*<lastmod>)[^<]*(</lastmod>)`), (_, open, close) => `${open}${date}${close}`);
    }
    fs.writeFileSync(SITEMAP, seeded);
    fs.writeFileSync(STATE, `${JSON.stringify(fingerprints, null, 2)}\n`);
    console.log(`Seeded ${urls.length} sitemap dates from git.`);
    return;
  }

  const state = fs.existsSync(STATE) ? JSON.parse(fs.readFileSync(STATE, 'utf8')) : {};
  const today = process.env.SITEMAP_DATE || new Date().toISOString().slice(0, 10);
  const result = updateDates(xml, state, fingerprints, today);
  const stateChanged = JSON.stringify(result.state) !== JSON.stringify(state);

  if (check) {
    if (result.changed.length || stateChanged) {
      console.error(`Sitemap dates are stale for ${result.changed.length || 'some'} page(s)${result.changed.length ? `:\n  ${result.changed.join('\n  ')}` : ''}\nRun: npm run stamp`);
      process.exit(1);
    }
    console.log('Sitemap dates are current.');
    return;
  }
  if (result.xml !== xml) fs.writeFileSync(SITEMAP, result.xml);
  if (stateChanged) fs.writeFileSync(STATE, `${JSON.stringify(result.state, null, 2)}\n`);
  console.log(result.changed.length ? `Sitemap dates set to ${today} for:\n  ${result.changed.join('\n  ')}` : 'Sitemap dates are current.');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(error.message);
    process.exit(1);
  }
}
