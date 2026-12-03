#!/usr/bin/env node
// Sets every `?v=` cache-busting token, the Pocket Everyday tool-module tokens,
// DEV_TOOLS_VERSION and the three service worker versions from file contents.
//
//   node scripts/stamp-versions.mjs          update the files
//   node scripts/stamp-versions.mjs --check  fail if any token is stale (npm test)
//
// Run it after changing any page, script, stylesheet or library. No more
// hand-bumping ?v=N or VERSION. See scripts/lib/versions.mjs for how tokens work.
import fs from 'node:fs';
import path from 'node:path';
import { ROOT, stamp, stampableFiles } from './lib/versions.mjs';

const check = process.argv.includes('--check');
const stale = [];
let missing = null;

for (const abs of stampableFiles()) {
  const before = fs.readFileSync(abs, 'utf8');
  let after;
  try {
    after = stamp(abs, before);
  } catch (err) {
    missing = `${path.relative(ROOT, abs)}: ${err.message}`;
    break;
  }
  if (after === before) continue;
  stale.push(path.relative(ROOT, abs));
  if (!check) fs.writeFileSync(abs, after);
}

if (missing) {
  console.error(`Broken reference in ${missing}`);
  process.exit(1);
}
if (check && stale.length) {
  console.error(`Cache-busting tokens are out of date in:\n  ${stale.join('\n  ')}\nRun: node scripts/stamp-versions.mjs`);
  process.exit(1);
}
console.log(stale.length ? `${check ? 'Stale' : 'Updated'}: ${stale.length} file(s).` : 'All version tokens are current.');
