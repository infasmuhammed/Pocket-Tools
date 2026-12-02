// Guards for things that are easy to get out of sync by hand: tool modules,
// templates, shared-module URLs and service worker precache lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

// ---------- Pocket Dev ----------

const devApp = read('apps/dev/js/app.js');
const devSw = read('apps/dev/sw.js');
const devToolIds = [...devApp.match(/const TOOLS = \[([\s\S]*?)\n\];/)[1].matchAll(/id: "([a-z0-9-]+)"/g)].map((m) => m[1]);
const devToolsVersion = Number(/const DEV_TOOLS_VERSION = (\d+);/.exec(devApp)[1]);
const coreImport = /from "(\.\/core\.js\?v=\d+)";/.exec(devApp)[1];

test('Pocket Dev registry lists 27 tools', () => {
  assert.equal(devToolIds.length, 27);
});

test('every Pocket Dev tool has a module and a template', () => {
  for (const id of devToolIds) {
    assert.ok(exists(`apps/dev/js/tools/${id}.js`), `missing js/tools/${id}.js`);
    assert.ok(exists(`apps/dev/templates/${id}.html`), `missing templates/${id}.html`);
  }
  const modules = fs.readdirSync(path.join(root, 'apps/dev/js/tools')).map((f) => f.replace(/\.js$/, ''));
  assert.deepEqual(modules.sort(), [...devToolIds].sort(), 'no stray tool modules');
});

test('every Pocket Dev tool module imports core.js by the same URL as app.js', () => {
  // A different URL (e.g. another ?v=) would load a second, separate copy of core.js.
  const expected = coreImport.replace('./', '../');
  for (const id of devToolIds) {
    const source = read(`apps/dev/js/tools/${id}.js`);
    const imports = [...source.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
    assert.ok(imports.every((url) => url === expected), `${id}.js imports ${imports.join(', ')}; expected ${expected}`);
    assert.match(source, /export default init;\s*$/, `${id}.js must default-export its init function`);
  }
});

test('Pocket Dev service worker precaches core.js and every tool at the versions the app requests', () => {
  assert.ok(devSw.includes(`"${coreImport.replace('./', './js/')}"`), `sw.js must precache ${coreImport}`);
  const appVersion = /js\/app\.js\?v=(\d+)/.exec(read('apps/dev/index.html'))[1];
  assert.ok(devSw.includes(`"./js/app.js?v=${appVersion}"`), 'sw.js must precache the app.js version index.html loads');
  for (const id of devToolIds) {
    assert.ok(devSw.includes(`"./js/tools/${id}.js?v=${devToolsVersion}"`), `sw.js must precache js/tools/${id}.js?v=${devToolsVersion}`);
    assert.ok(devSw.includes(`"./templates/${id}.html"`), `sw.js must precache templates/${id}.html`);
  }
});

// ---------- Pocket Everyday ----------

test('Pocket Everyday service worker precaches each tool module at the version the router imports', () => {
  const router = read('apps/everyday/js/router.js');
  const sw = read('apps/everyday/sw.js');
  const versions = [...router.match(/const toolVersion = \{([\s\S]*?)\}\[toolId\]/)[1].matchAll(/'([a-z-]+)':\s*(\d+)/g)];
  assert.ok(versions.length >= 30);
  for (const [, id, version] of versions) {
    assert.ok(sw.includes(`'./js/tools/${id}.js?v=${version}'`), `sw.js must precache ./js/tools/${id}.js?v=${version}`);
  }
});

test('Pocket Everyday precache matches the app.js and router.js versions actually loaded', () => {
  const sw = read('apps/everyday/sw.js');
  const shell = read('sw.js');
  const appVersion = /js\/app\.js\?v=(\d+)/.exec(read('apps/everyday/index.html'))[1];
  const routerVersion = /'\.\/router\.js\?v=(\d+)'/.exec(read('apps/everyday/js/app.js'))[1];
  assert.ok(sw.includes(`'./js/app.js?v=${appVersion}'`), `apps/everyday/sw.js must precache app.js?v=${appVersion}`);
  assert.ok(sw.includes(`'./js/router.js?v=${routerVersion}'`), `apps/everyday/sw.js must precache router.js?v=${routerVersion}`);
  assert.ok(shell.includes(`'/apps/everyday/js/app.js?v=${appVersion}'`), `root sw.js must precache everyday app.js?v=${appVersion}`);
  assert.ok(shell.includes(`'/apps/everyday/js/router.js?v=${routerVersion}'`), `root sw.js must precache everyday router.js?v=${routerVersion}`);
});

test('root service worker precaches the Pocket Dev app.js and core.js versions actually loaded', () => {
  const shell = read('sw.js');
  const appVersion = /js\/app\.js\?v=(\d+)/.exec(read('apps/dev/index.html'))[1];
  assert.ok(shell.includes(`'/apps/dev/js/app.js?v=${appVersion}'`), `root sw.js must precache dev app.js?v=${appVersion}`);
  assert.ok(shell.includes(`'/apps/dev/js/${coreImport.replace('./', '')}'`), `root sw.js must precache dev ${coreImport}`);
});

// ---------- Security headers ----------

test('no page allows inline scripts', () => {
  const htmlFiles = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (['node_modules', '.git', '.wrangler', 'lib'].includes(entry.name)) continue;
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith('.html')) htmlFiles.push(rel);
    }
  };
  walk('.');
  for (const file of htmlFiles) {
    const html = read(file);
    const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] || '';
    assert.doesNotMatch(csp, /script-src[^;]*'unsafe-inline'/, `${file} CSP allows inline scripts`);
    // Executable inline scripts (anything but JSON-LD data blocks) would need 'unsafe-inline'.
    const inline = [...html.matchAll(/<script(?![^>]*\bsrc=)([^>]*)>([\s\S]*?)<\/script>/g)]
      .filter(([, attrs, body]) => !/application\/ld\+json/.test(attrs) && body.trim());
    assert.equal(inline.length, 0, `${file} has an inline <script>`);
    assert.doesNotMatch(html, /\son[a-z]+\s*=\s*["']/i, `${file} has an inline event handler`);
  }
  assert.doesNotMatch(read('_headers'), /script-src[^;\n]*'unsafe-inline'/, '_headers CSP allows inline scripts');
});
