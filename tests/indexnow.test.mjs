import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { KEY, SITE, sitemapUrls, urlsForChangedFiles } from '../scripts/indexnow.mjs';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const sitemap = sitemapUrls(fs.readFileSync(path.join(root, 'sitemap.xml'), 'utf8'));

test('the IndexNow key file is at the site root and holds the key', () => {
  assert.match(KEY, /^[a-f0-9]{32}$/);
  assert.equal(fs.readFileSync(path.join(root, `${KEY}.txt`), 'utf8').trim(), KEY);
});

test('changed files map to sitemap URLs', () => {
  const urls = urlsForChangedFiles([
    'tools/compress-pdf/index.html',
    'home/index.html',
    'apps/everyday/js/tools/compress-pdf.js',
    'apps/everyday/sw.js',
    'apps/dev/css/app.css',
    'scripts/build-tools-index.mjs',
    'README.md',
    'tools/not-a-real-page/index.html',
  ], sitemap);
  assert.deepEqual(urls, [
    `${SITE}/apps/dev/`,
    `${SITE}/apps/everyday/`,
    `${SITE}/home/`,
    `${SITE}/tools/compress-pdf/`,
  ]);
});

test('repo-only changes send nothing', () => {
  assert.deepEqual(urlsForChangedFiles(['scripts/x.mjs', 'tests/y.mjs', '.github/workflows/ci.yml', 'docs/a.md'], sitemap), []);
});

test('every sitemap URL is on the site', () => {
  assert.ok(sitemap.length > 50);
  for (const url of sitemap) assert.ok(url.startsWith(`${SITE}/`), url);
});
