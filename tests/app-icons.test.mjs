// Every app needs its own icon: on a phone they sit next to each other.
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import test from 'node:test';

const apps = fs.readdirSync(new URL('../apps/', import.meta.url)).filter((name) => fs.existsSync(new URL(`../apps/${name}/manifest.json`, import.meta.url)));

test('no two apps share an icon, and every icon has the size it says', () => {
  const seen = new Map();
  for (const app of apps) {
    const dir = new URL(`../apps/${app}/`, import.meta.url);
    for (const icon of JSON.parse(fs.readFileSync(new URL('manifest.json', dir), 'utf8')).icons) {
      const file = fs.readFileSync(new URL(icon.src, dir));
      assert.equal(`${file.readUInt32BE(16)}x${file.readUInt32BE(20)}`, icon.sizes, `${app}: ${icon.src}`);
      const print = createHash('sha256').update(file).digest('hex');
      assert.ok(!seen.has(print) || seen.get(print) === app, `${app} has the same icon as ${seen.get(print)}: ${icon.src}`);
      seen.set(print, app);
    }
  }
});
