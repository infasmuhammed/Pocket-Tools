#!/usr/bin/env node
// Tells search engines that support IndexNow (Bing, Yandex, Seznam, Naver and
// others) which public pages changed, so they recrawl them soon instead of
// whenever they next visit.
//
//   node scripts/indexnow.mjs --since <git ref>   pages changed since that commit
//   node scripts/indexnow.mjs --all               every page in sitemap.xml
//   add --dry-run to print the list without sending it
//   add --wait to first wait until pockettools.in serves the changed files
//
// Runs after each push to main (.github/workflows/indexnow.yml). The key is
// public by design: it only proves the pings come from the site's owner,
// because the same key is served at https://pockettools.in/<key>.txt.

import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

export const SITE = 'https://pockettools.in';
export const KEY = '78c8cfca7cf6079cb4c44ac474e9414e';
const ENDPOINT = 'https://api.indexnow.org/indexnow';
const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export function sitemapUrls(xml) {
  return [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1].trim());
}

// Changed repo files → public page URLs that are in the sitemap.
// A page's own index.html maps to its URL; any change inside an app maps to
// that app's home page (the tools there live behind #/ routes).
export function urlsForChangedFiles(files, sitemap) {
  const known = new Set(sitemap);
  const urls = new Set();
  for (const file of files) {
    const page = file.match(/^(.+\/)?index\.html$/);
    if (page) {
      const url = `${SITE}/${page[1] || ''}`;
      if (known.has(url)) urls.add(url);
      continue;
    }
    const app = file.match(/^apps\/([a-z-]+)\//);
    if (app && known.has(`${SITE}/apps/${app[1]}/`)) urls.add(`${SITE}/apps/${app[1]}/`);
  }
  return [...urls].sort();
}

function changedFiles(since) {
  const out = execFileSync('git', ['diff', '--name-only', '--diff-filter=AMR', since, 'HEAD'], { cwd: ROOT, encoding: 'utf8' });
  return out.split('\n').map((f) => f.trim()).filter(Boolean);
}

// Wait until the live site serves the same bytes as these repo files, so a
// search engine that crawls straight away sees the new version.
async function waitForDeploy(files, { timeoutMs = 20 * 60_000 } = {}) {
  const checks = files.filter((f) => /^(.+\/)?index\.html$/.test(f) || /^apps\/[a-z-]+\/sw\.js$/.test(f)).slice(0, 3);
  if (!checks.length) return;
  const deadline = Date.now() + timeoutMs;
  for (const file of checks) {
    const local = fs.readFileSync(path.join(ROOT, file), 'utf8');
    const url = `${SITE}/${file.replace(/index\.html$/, '')}`;
    for (;;) {
      const live = await fetch(url, { cache: 'no-store' }).then((r) => (r.ok ? r.text() : ''), () => '');
      if (live === local) break;
      if (Date.now() > deadline) throw new Error(`Timed out waiting for ${url} to be deployed.`);
      await new Promise((r) => setTimeout(r, 15_000));
    }
    console.log(`Live: ${url}`);
  }
}

async function main(argv) {
  const dryRun = argv.includes('--dry-run');
  const sinceAt = argv.indexOf('--since');
  const since = sinceAt >= 0 ? argv[sinceAt + 1] : null;
  if (!argv.includes('--all') && !since) {
    console.error('Usage: node scripts/indexnow.mjs (--all | --since <git ref>) [--wait] [--dry-run]');
    process.exit(2);
  }
  const keyFile = path.join(ROOT, `${KEY}.txt`);
  if (!fs.existsSync(keyFile) || fs.readFileSync(keyFile, 'utf8').trim() !== KEY) {
    throw new Error(`${KEY}.txt must exist at the site root and contain the key.`);
  }

  const sitemap = sitemapUrls(fs.readFileSync(path.join(ROOT, 'sitemap.xml'), 'utf8'));
  let files = [];
  let urls;
  if (since && !/^0+$/.test(since)) {
    files = changedFiles(since);
    urls = urlsForChangedFiles(files, sitemap);
  } else {
    urls = sitemap;
  }
  if (!urls.length) {
    console.log('No public pages changed; nothing to send.');
    return;
  }
  console.log(`${urls.length} page(s):\n  ${urls.join('\n  ')}`);
  if (dryRun) return;
  if (argv.includes('--wait')) await waitForDeploy(files);

  const res = await fetch(ENDPOINT, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(SITE).host, key: KEY, keyLocation: `${SITE}/${KEY}.txt`, urlList: urls.slice(0, 10_000) }),
  });
  // 200 = received, 202 = received and the key is still being checked.
  if (res.status !== 200 && res.status !== 202) {
    throw new Error(`IndexNow answered ${res.status}: ${(await res.text()).slice(0, 300)}`);
  }
  console.log(`IndexNow accepted ${urls.length} page(s) (HTTP ${res.status}).`);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  main(process.argv.slice(2)).catch((error) => {
    console.error(error.message);
    process.exit(1);
  });
}
