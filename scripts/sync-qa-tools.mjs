#!/usr/bin/env node
// Pocket QA and Pocket Clean use Pocket Dev's shell files, and Pocket QA also
// includes some of its tools. Each app keeps its own files, so this script
// copies them from apps/dev. Edit the Pocket Dev file, never the copy.
//
//   node scripts/sync-qa-tools.mjs          copy (part of npm run stamp)
//   node scripts/sync-qa-tools.mjs --check  fail if a copy has drifted (npm test)
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');

export const SHARED_WITH_DEV = [
  'dummy-json', 'uuid-generator', 'lorem-ipsum', 'timestamp-converter',
  'json-formatter', 'xml-formatter', 'csv-json-converter',
  'regex-tester', 'jwt-decoder', 'base64', 'url-encoder', 'hash-generator', 'contrast-checker',
];

const SHELL = ['js/core.js', 'js/regex-worker.js', 'css/styles.css', 'css/tool-layouts.css'];
const COPIES = [
  ...[...SHELL, ...SHARED_WITH_DEV.flatMap((id) => [`js/tools/${id}.js`, `templates/${id}.html`])].map((file) => ['qa', file]),
  ...SHELL.map((file) => ['clean', file]),
];

// ?v= tokens differ between the apps (they depend on the file's path).
const blank = (text) => text.replace(/\?v=[\w.-]+/g, '?v=');

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [app, file] of COPIES) {
    const source = fs.readFileSync(path.join(ROOT, 'apps/dev', file), 'utf8');
    const target = path.join(ROOT, 'apps', app, file);
    if (fs.existsSync(target) && blank(fs.readFileSync(target, 'utf8')) === blank(source)) continue;
    stale.push(`apps/${app}/${file}`);
    if (!check) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.writeFileSync(target, source);
    }
  }
  if (check && stale.length) {
    console.error(`These copies differ from apps/dev:\n  ${stale.join('\n  ')}\nEdit the apps/dev file, then run: npm run stamp`);
    process.exit(1);
  }
  console.log(stale.length ? `Copied ${stale.length} file(s) from apps/dev.` : 'Copies match Pocket Dev.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
