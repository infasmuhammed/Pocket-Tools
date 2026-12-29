#!/usr/bin/env node
// Pocket QA, Pocket Clean, Pocket SEO, Pocket Design, Pocket Creator, Pocket Student and Pocket Shop use Pocket Dev's shell
// files. Pocket QA and Pocket Design also include some of its tools. Each app keeps its own files, so this script
// copies them from apps/dev. Edit the Pocket Dev file, never the copy.
// Pocket Clean's PDF engine is copied from Pocket Everyday in the same way, and
// files.js in Pocket Creator, Pocket Student and Pocket Shop from Pocket Design,
// saved.js in Pocket Shop from Pocket Student,
// qr.js in Pocket Everyday from Pocket Shop.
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

export const DESIGN_FROM_DEV = [
  'contrast-checker', 'color-converter', 'palette-generator', 'gradient-generator', 'image-color-extractor',
];

// App → its Pocket Dev tools.
export const FROM_DEV = { qa: SHARED_WITH_DEV, design: DESIGN_FROM_DEV };

const SHELL = ['js/core.js', 'js/regex-worker.js', 'css/styles.css', 'css/tool-layouts.css'];
const COPIES = [
  ...['qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop'].flatMap((app) => SHELL.map((file) => [app, file])),
  ...Object.entries(FROM_DEV).flatMap(([app, ids]) => ids.flatMap((id) => [[app, `js/tools/${id}.js`], [app, `templates/${id}.html`]])),
].map(([app, file]) => [`apps/dev/${file}`, `apps/${app}/${file}`]);
COPIES.push(
  ['apps/dev/js/color-worker.js', 'apps/design/js/color-worker.js'],
  ['apps/design/js/files.js', 'apps/creator/js/files.js'],
  ['apps/design/js/files.js', 'apps/student/js/files.js'],
  ['apps/design/js/files.js', 'apps/shop/js/files.js'],
  ['apps/student/js/saved.js', 'apps/shop/js/saved.js'],
  ['apps/shop/js/qr.js', 'apps/everyday/js/core/qr.js'],
  ['apps/everyday/lib/qpdf.js', 'apps/clean/lib/qpdf.js'],
  ['apps/everyday/lib/qpdf.wasm', 'apps/clean/lib/qpdf.wasm'],
  ['apps/everyday/js/core/pdf-repair.js', 'apps/clean/js/pdf-repair.js'],
);

// ?v= tokens differ between the apps (they depend on the file's path).
const blank = (text) => text.replace(/\?v=[\w.-]+/g, '?v=');

function main() {
  const check = process.argv.includes('--check');
  const stale = [];
  for (const [from, to] of COPIES) {
    const [source, target] = [path.join(ROOT, from), path.join(ROOT, to)];
    const same = /\.wasm$/.test(from)
      ? () => fs.readFileSync(target).equals(fs.readFileSync(source))
      : () => blank(fs.readFileSync(target, 'utf8')) === blank(fs.readFileSync(source, 'utf8'));
    if (fs.existsSync(target) && same()) continue;
    stale.push(to);
    if (!check) {
      fs.mkdirSync(path.dirname(target), { recursive: true });
      fs.copyFileSync(source, target);
    }
  }
  if (check && stale.length) {
    console.error(`These copies differ from the original in apps/dev, apps/design or apps/everyday:\n  ${stale.join('\n  ')}\nEdit the original, then run: npm run stamp`);
    process.exit(1);
  }
  console.log(stale.length ? `Copied ${stale.length} file(s).` : 'Copies match the originals.');
}

if (process.argv[1] === fileURLToPath(import.meta.url)) main();
