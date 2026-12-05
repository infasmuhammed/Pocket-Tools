import { test } from 'node:test';
import assert from 'node:assert/strict';
import { fingerprint, sourcesFor, updateDates } from '../scripts/build-sitemap-dates.mjs';

const xml = `<urlset>
  <url>
    <loc>https://pockettools.in/tools/a/</loc>
    <lastmod>2026-01-01</lastmod>
  </url>
  <url>
    <loc>https://pockettools.in/tools/b/</loc>
    <lastmod>2026-01-01</lastmod>
  </url>
</urlset>`;

test('sources: a page is its index.html; an app also has its service worker', () => {
  assert.deepEqual(sourcesFor('https://pockettools.in/tools/compress-pdf/'), ['tools/compress-pdf/index.html']);
  assert.deepEqual(sourcesFor('https://pockettools.in/apps/everyday/'), ['apps/everyday/index.html', 'apps/everyday/sw.js']);
  assert.throws(() => sourcesFor('https://example.com/x/'));
});

test('only pages whose content changed get today as lastmod', () => {
  const fps = { 'https://pockettools.in/tools/a/': fingerprint(['A']), 'https://pockettools.in/tools/b/': fingerprint(['B2']) };
  const state = { 'https://pockettools.in/tools/a/': fingerprint(['A']), 'https://pockettools.in/tools/b/': fingerprint(['B1']) };
  const r = updateDates(xml, state, fps, '2026-12-05');
  assert.deepEqual(r.changed, ['https://pockettools.in/tools/b/']);
  assert.match(r.xml, /tools\/a\/<\/loc>\s*<lastmod>2026-01-01</);
  assert.match(r.xml, /tools\/b\/<\/loc>\s*<lastmod>2026-12-05</);
  assert.deepEqual(r.state, fps);
});

test('a new page with no fingerprint yet gets today', () => {
  const fps = { 'https://pockettools.in/tools/a/': fingerprint(['A']), 'https://pockettools.in/tools/b/': fingerprint(['B']) };
  const r = updateDates(xml, { 'https://pockettools.in/tools/a/': fingerprint(['A']) }, fps, '2026-12-05');
  assert.deepEqual(r.changed, ['https://pockettools.in/tools/b/']);
});

test('nothing changed means identical output', () => {
  const fps = { 'https://pockettools.in/tools/a/': fingerprint(['A']), 'https://pockettools.in/tools/b/': fingerprint(['B']) };
  const r = updateDates(xml, fps, fps, '2026-12-05');
  assert.equal(r.xml, xml);
  assert.deepEqual(r.changed, []);
});
