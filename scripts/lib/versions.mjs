// Content-based cache-busting tokens for every `?v=` reference in the site.
//
// A file's token is a short hash of its own content (with `?v=` tokens blanked)
// plus the tokens of everything it pulls in: `?v=` references, relative imports
// without a token, and the tool modules loaded dynamically by the app
// shells. Change any file and every page, module and service worker that leads
// to it gets a new token, so visitors never mix old and new files.
//
// Used by scripts/stamp-versions.mjs (writes/checks the tokens) and
// scripts/build-tools-index.mjs (stamps the generated pages).
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');

// A quoted (or url(...)) local path followed by ?v=TOKEN. Template-literal
// tokens like ?v=${x} don't match, so dynamic URLs are left alone.
export const REF_RE = /(["'`(])((?:\.{1,2}\/|\/)?[\w@./-]+\.(?:m?js|css|json|png|svg|webp|ico|wasm|html|txt))\?v=([\w.-]+)/g;
// Relative ES module imports without a token: import x from './a.js', import('./a.js').
const IMPORT_RE = /(?:\bfrom\s*|\bimport\s*\(\s*|\bimport\s+)["'](\.{1,2}\/[^"'?]+\.m?js)["']/g;
// Service worker version string: const VERSION = 'pocket-everyday-…';
export const SW_VERSION_RE = /(const VERSION = ["'])(pocket-[a-z]+-)([\w.-]+)(["'])/;
// Pocket Everyday router: map of tool id → module token.
export const ROUTER_MAP_RE = /(const toolVersion = \{)([\s\S]*?)(\}\[toolId\])/;
const ROUTER_ENTRY_RE = /('([a-z0-9-]+)':\s*)(\d+|'[\w.-]+')/g;
// Pocket Dev, Pocket QA, Pocket Clean, Pocket SEO, Pocket Design, Pocket Creator, Pocket Student and Pocket Shop: one token for all of the app's tool modules.
export const TOOLS_VERSION_RE = /(const (?:DEV|QA|CLEAN|SEO|DESIGN|CREATOR|STUDENT|SHOP)_TOOLS_VERSION = )(\d+|"[\w.-]+")(;)/;

export const SERVICE_WORKERS = ['sw.js', 'apps/everyday/sw.js', 'apps/dev/sw.js', 'apps/qa/sw.js', 'apps/clean/sw.js', 'apps/seo/sw.js', 'apps/design/sw.js', 'apps/creator/sw.js', 'apps/student/sw.js', 'apps/shop/sw.js'];
export const ROUTER_FILE = 'apps/everyday/js/router.js';
const EVERYDAY_TOOLS_DIR = 'apps/everyday/js/tools';
// App shell file → folder of the tool modules it loads.
const SHELL_TOOLS = new Map([
  ['apps/dev/js/app.js', 'apps/dev/js/tools'],
  ['apps/qa/js/app.js', 'apps/qa/js/tools'],
  ['apps/clean/js/app.js', 'apps/clean/js/tools'],
  ['apps/seo/js/app.js', 'apps/seo/js/tools'],
  ['apps/design/js/app.js', 'apps/design/js/tools'],
  ['apps/creator/js/app.js', 'apps/creator/js/tools'],
  ['apps/student/js/app.js', 'apps/student/js/tools'],
  ['apps/shop/js/app.js', 'apps/shop/js/tools'],
]);

const TEXT_EXT = new Set(['.html', '.js', '.mjs', '.css', '.json', '.svg', '.txt']);
const rel = (abs) => path.relative(ROOT, abs).split(path.sep).join('/');
const sha = (s) => crypto.createHash('sha256').update(s).digest('hex').slice(0, 10);

// Resolve a reference the way the browser would. Most are relative to the
// referencing file; worker and lazy-script URLs are relative to the app page,
// so walk up the folders until the file exists.
export function resolveRef(fromAbs, ref) {
  if (ref.startsWith('/')) return path.join(ROOT, ref);
  let dir = path.dirname(fromAbs);
  for (;;) {
    const candidate = path.join(dir, ref);
    if (fs.existsSync(candidate)) return candidate;
    if (ref.startsWith('.') || dir === ROOT || !dir.startsWith(ROOT)) return path.join(path.dirname(fromAbs), ref);
    dir = path.dirname(dir);
  }
}

const memo = new Map();
const shellToolsDir = (abs) => [...SHELL_TOOLS.values()].find((dir) => dir === rel(path.dirname(abs)));
const listJs = (dir) => fs.readdirSync(path.join(ROOT, dir)).filter((f) => f.endsWith('.js')).sort().map((f) => path.join(ROOT, dir, f));

// Content with every token blanked, so a file's hash never depends on the
// tokens written into it.
export function normalize(text) {
  return text
    .replace(REF_RE, (m, q, p) => `${q}${p}?v=`)
    .replace(SW_VERSION_RE, '$1$2$4')
    .replace(TOOLS_VERSION_RE, '$1$3')
    .replace(ROUTER_MAP_RE, (m, a, body, c) => a + body.replace(ROUTER_ENTRY_RE, '$1') + c);
}

function dependencies(abs, text) {
  const deps = new Set();
  for (const m of text.matchAll(REF_RE)) deps.add(resolveRef(abs, m[2]));
  if (/\.m?js$/.test(abs)) {
    for (const m of text.matchAll(IMPORT_RE)) deps.add(path.join(path.dirname(abs), m[1]));
  }
  const name = rel(abs);
  if (SERVICE_WORKERS.includes(name)) {
    // Precached files without a token still change what the worker serves.
    for (const m of text.matchAll(/["'](\.{0,2}\/[^"'?*]+\.[a-z0-9]+)["']/g)) {
      const target = resolveRef(abs, m[1]);
      if (fs.existsSync(target) && fs.statSync(target).isFile()) deps.add(target);
    }
    // Tool templates are precached without ".html" (Cloudflare redirects
    // x.html to x), but their contents still belong in the version.
    for (const m of text.matchAll(/["'](\.{0,2}\/(?:[^"'?*]*\/)?templates\/[\w-]+)["']/g)) {
      const target = `${resolveRef(abs, m[1])}.html`;
      if (fs.existsSync(target)) deps.add(target);
    }
  }
  if (name === ROUTER_FILE) for (const f of listJs(EVERYDAY_TOOLS_DIR)) deps.add(f);
  if (SHELL_TOOLS.has(name)) for (const f of listJs(SHELL_TOOLS.get(name))) deps.add(f);
  deps.delete(abs);
  return [...deps].sort();
}

function deepHash(abs, stack = new Set()) {
  if (memo.has(abs)) return memo.get(abs);
  if (stack.has(abs)) return 'cycle';
  if (!fs.existsSync(abs)) throw new Error(`missing file: ${rel(abs)}`);
  stack.add(abs);
  const buf = fs.readFileSync(abs);
  let base = buf;
  let deps = [];
  if (TEXT_EXT.has(path.extname(abs))) {
    const text = buf.toString('utf8');
    base = normalize(text);
    deps = dependencies(abs, text);
  }
  const parts = deps.map((d) => `${rel(d)}=${tokenFor(d, stack)}`);
  const h = sha(`${rel(abs)}\n${parts.join('\n')}\n`.concat(typeof base === 'string' ? base : base.toString('base64')));
  stack.delete(abs);
  memo.set(abs, h);
  return h;
}

const toolsTokens = new Map();
export function toolsVersion(dir) {
  if (!toolsTokens.has(dir)) toolsTokens.set(dir, sha(listJs(dir).map((f) => `${rel(f)}=${deepHash(f)}`).join('\n')));
  return toolsTokens.get(dir);
}

// The token a reference to `abs` should carry.
export function tokenFor(abs, stack) {
  const dir = shellToolsDir(abs);
  if (dir) return toolsVersion(dir);
  return deepHash(abs, stack);
}

export const tokenForPath = (p) => tokenFor(path.join(ROOT, p));

// Rewrite every token in one file's text. Returns the new text.
export function stamp(abs, text) {
  const name = rel(abs);
  let out = text.replace(REF_RE, (m, q, p) => `${q}${p}?v=${tokenFor(resolveRef(abs, p))}`);
  if (name === ROUTER_FILE) {
    out = out.replace(ROUTER_MAP_RE, (m, a, body, c) => a + body.replace(ROUTER_ENTRY_RE, (e, k, id) => {
      return `${k}'${tokenFor(path.join(ROOT, EVERYDAY_TOOLS_DIR, `${id}.js`))}'`;
    }) + c);
  }
  if (SHELL_TOOLS.has(name)) out = out.replace(TOOLS_VERSION_RE, `$1"${toolsVersion(SHELL_TOOLS.get(name))}"$3`);
  if (SERVICE_WORKERS.includes(name)) out = out.replace(SW_VERSION_RE, `$1$2${deepHash(abs)}$4`);
  return out;
}

// Every file that may contain tokens (not the vendored libraries).
export function stampableFiles() {
  const out = [];
  const skipDirs = new Set(['node_modules', '.git', '.wrangler', 'lib', 'tests', 'scripts', 'docs', 'docker', '.github', '.claude']);
  const walk = (dir) => {
    for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
      if (entry.name.startsWith('.') && entry.name !== '.') continue;
      const abs = path.join(dir, entry.name);
      if (entry.isDirectory()) { if (!skipDirs.has(entry.name)) walk(abs); continue; }
      if (['.html', '.js', '.mjs', '.css'].includes(path.extname(entry.name))) out.push(abs);
    }
  };
  walk(ROOT);
  return out.sort();
}
