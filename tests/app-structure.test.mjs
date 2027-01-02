// Guards for things that are easy to get out of sync by hand: tool modules,
// templates, shared-module URLs and service worker precache lists.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { execFileSync, execSync } from 'node:child_process';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const read = (p) => fs.readFileSync(path.join(root, p), 'utf8');
const exists = (p) => fs.existsSync(path.join(root, p));

// ---------- Pocket Dev, Pocket QA, Pocket Clean, Pocket SEO, Pocket Design, Pocket Creator, Pocket Student and Pocket Shop (same shell) ----------

const shellApp = (app, name, count, constant) => {
  const source = read(`apps/${app}/js/app.js`);
  return {
    app, name, count,
    sw: read(`apps/${app}/sw.js`),
    ids: [...source.match(/const TOOLS = \[([\s\S]*?)\n\];/)[1].matchAll(/id: "([a-z0-9-]+)"/g)].map((m) => m[1]),
    toolsVersion: new RegExp(`const ${constant} = "([\\w.-]+)";`).exec(source)[1],
    coreImport: /from "(\.\/core\.js\?v=[\w.-]+)";/.exec(source)[1],
  };
};
const shellApps = [shellApp('dev', 'Pocket Dev', 27, 'DEV_TOOLS_VERSION'), shellApp('qa', 'Pocket QA', 23, 'QA_TOOLS_VERSION'), shellApp('clean', 'Pocket Clean', 5, 'CLEAN_TOOLS_VERSION'), shellApp('seo', 'Pocket SEO', 5, 'SEO_TOOLS_VERSION'), shellApp('design', 'Pocket Design', 10, 'DESIGN_TOOLS_VERSION'), shellApp('creator', 'Pocket Creator', 8, 'CREATOR_TOOLS_VERSION'), shellApp('student', 'Pocket Student', 8, 'STUDENT_TOOLS_VERSION'), shellApp('shop', 'Pocket Shop', 9, 'SHOP_TOOLS_VERSION')];

for (const { app, name, count, sw, ids, toolsVersion, coreImport } of shellApps) {
  test(`${name} registry lists ${count} tools`, () => {
    assert.equal(ids.length, count);
  });

  test(`every ${name} tool has a module and a template`, () => {
    for (const id of ids) {
      assert.ok(exists(`apps/${app}/js/tools/${id}.js`), `missing js/tools/${id}.js`);
      assert.ok(exists(`apps/${app}/templates/${id}.html`), `missing templates/${id}.html`);
    }
    const modules = fs.readdirSync(path.join(root, `apps/${app}/js/tools`)).map((f) => f.replace(/\.js$/, ''));
    assert.deepEqual(modules.sort(), [...ids].sort(), 'no stray tool modules');
  });

  test(`every ${name} tool module imports core.js by the same URL as app.js`, () => {
    // A different URL (e.g. another ?v=) would load a second, separate copy of core.js.
    const expected = coreImport.replace('./', '../');
    for (const id of ids) {
      const source = read(`apps/${app}/js/tools/${id}.js`);
      const imports = [...source.matchAll(/from "([^"]+)"/g)].map((m) => m[1]);
      // Pocket Clean's tools also share files next to core.js; all must be precached.
      const others = imports.filter((url) => url !== expected);
      if (app === 'clean') {
        for (const url of others) assert.ok(/^\.\.\/(metadata|findings|cleaner|pdf-details|office-details|media-details)\.js\?v=/.test(url) && sw.includes(`"${url.replace('../', './js/')}"`), `${id}.js imports ${url}, which sw.js must precache`);
      } else if (app === 'design' || app === 'creator' || app === 'student' || app === 'shop') {
        for (const url of others) assert.ok(/^\.\.\/(files|pictures|saved|money|sheets|barcode|qr)\.js\?v=/.test(url) && sw.includes(`"${url.replace('../', './js/')}"`), `${id}.js imports ${url}, which sw.js must precache`);
      } else assert.deepEqual(others, [], `${id}.js may only import ${expected}`);
      assert.ok(imports.includes(expected) || (app === 'clean' && others.some((url) => url.includes('/cleaner.js'))), `${id}.js must import ${expected}`);
      assert.match(source, /export default init;\s*$/, `${id}.js must default-export its init function`);
    }
  });

  test(`${name} service worker precaches core.js and every tool at the versions the app requests`, () => {
    assert.ok(sw.includes(`"${coreImport.replace('./', './js/')}"`), `sw.js must precache ${coreImport}`);
    const appVersion = /js\/app\.js\?v=([\w.-]+)/.exec(read(`apps/${app}/index.html`))[1];
    assert.ok(sw.includes(`"./js/app.js?v=${appVersion}"`), 'sw.js must precache the app.js version index.html loads');
    for (const id of ids) {
      assert.ok(sw.includes(`"./js/tools/${id}.js?v=${toolsVersion}"`), `sw.js must precache js/tools/${id}.js?v=${toolsVersion}`);
      assert.ok(sw.includes(`"./templates/${id}"`), `sw.js must precache templates/${id} (no .html: Cloudflare redirects .html URLs)`);
    }
  });

  test(`root service worker precaches the ${name} app.js and core.js versions actually loaded`, () => {
    const shell = read('sw.js');
    const appVersion = /js\/app\.js\?v=([\w.-]+)/.exec(read(`apps/${app}/index.html`))[1];
    assert.ok(shell.includes(`'/apps/${app}/js/app.js?v=${appVersion}'`), `root sw.js must precache ${app} app.js?v=${appVersion}`);
    assert.ok(shell.includes(`'/apps/${app}/js/${coreImport.replace('./', '')}'`), `root sw.js must precache ${app} ${coreImport}`);
  });
}

for (const [app, name] of [['qa', 'Pocket QA'], ['clean', 'Pocket Clean'], ['seo', 'Pocket SEO'], ['design', 'Pocket Design'], ['creator', 'Pocket Creator'], ['student', 'Pocket Student'], ['shop', 'Pocket Shop']]) {
  test(`${name} keeps its own settings and loads its own layout file`, () => {
    for (const file of ['js/app.js', 'js/theme.js', 'sw.js']) {
      const others = ['everyday', 'dev', 'qa', 'clean', 'seo', 'design', 'creator', 'student', 'shop'].filter((other) => other !== app).join('|');
      assert.doesNotMatch(read(`apps/${app}/${file}`), new RegExp(`pt-(${others})-|pocket-(${others})-`), `apps/${app}/${file} must not share storage or caches with another app`);
    }
    const otherNames = ['Pocket Everyday', 'Pocket Dev', 'Pocket QA', 'Pocket Clean', 'Pocket SEO', 'Pocket Design', 'Pocket Creator', 'Pocket Student', 'Pocket Shop'].filter((other) => other !== name).join('|');
    assert.doesNotMatch(read(`apps/${app}/js/app.js`).replace(/\/\/.*/g, ''), new RegExp(otherNames), `${app} app.js shows another app's name`);
    const index = read(`apps/${app}/index.html`);
    const v = new RegExp(`css/${app}-layouts\\.css\\?v=([\\w.-]+)`).exec(index)?.[1];
    assert.ok(v && index.indexOf(`${app}-layouts.css`) > index.indexOf('tool-layouts.css'), `${app}-layouts.css must load after tool-layouts.css`);
    assert.ok(read(`apps/${app}/sw.js`).includes(`"./css/${app}-layouts.css?v=${v}"`), `${app} sw.js must precache ${app}-layouts.css`);
  });
}

// ---------- Pocket Everyday ----------

test('Pocket Everyday service worker precaches each tool module at the version the router imports', () => {
  const router = read('apps/everyday/js/router.js');
  const sw = read('apps/everyday/sw.js');
  const versions = [...router.match(/const toolVersion = \{([\s\S]*?)\}\[toolId\]/)[1].matchAll(/'([a-z-]+)':\s*'([\w.-]+)'/g)];
  assert.ok(versions.length >= 30);
  for (const [, id, version] of versions) {
    assert.ok(sw.includes(`'./js/tools/${id}.js?v=${version}'`), `sw.js must precache ./js/tools/${id}.js?v=${version}`);
  }
});

test('Pocket Everyday precache matches the app.js and router.js versions actually loaded', () => {
  const sw = read('apps/everyday/sw.js');
  const shell = read('sw.js');
  const appVersion = /js\/app\.js\?v=([\w.-]+)/.exec(read('apps/everyday/index.html'))[1];
  const routerVersion = /'\.\/router\.js\?v=([\w.-]+)'/.exec(read('apps/everyday/js/app.js'))[1];
  assert.ok(sw.includes(`'./js/app.js?v=${appVersion}'`), `apps/everyday/sw.js must precache app.js?v=${appVersion}`);
  assert.ok(sw.includes(`'./js/router.js?v=${routerVersion}'`), `apps/everyday/sw.js must precache router.js?v=${routerVersion}`);
  assert.ok(shell.includes(`'/apps/everyday/js/app.js?v=${appVersion}'`), `root sw.js must precache everyday app.js?v=${appVersion}`);
  assert.ok(shell.includes(`'/apps/everyday/js/router.js?v=${routerVersion}'`), `root sw.js must precache everyday router.js?v=${routerVersion}`);
});

test('money tools import the shared currency module by one URL, and it is precached', () => {
  const sw = read('apps/everyday/sw.js');
  const urls = new Set();
  for (const file of fs.readdirSync(path.join(root, 'apps/everyday/js/tools'))) {
    const m = read(`apps/everyday/js/tools/${file}`).match(/from '(\.\.\/core\/currency\.js[^']*)'/);
    if (m) urls.add(m[1]);
  }
  assert.equal(urls.size, 1, `currency.js imported by several URLs: ${[...urls].join(', ')}`);
  const url = [...urls][0];
  assert.ok(sw.includes(`'${url.replace('../', './js/')}'`), `apps/everyday/sw.js must precache ${url}`);
});

// ---------- Shared site files (⌘K search, site.css) ----------

const htmlFiles = (() => {
  const out = [];
  const walk = (dir) => {
    for (const entry of fs.readdirSync(path.join(root, dir), { withFileTypes: true })) {
      if (['node_modules', '.git', '.wrangler', 'lib', '.claude'].includes(entry.name)) continue;
      const rel = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(rel);
      else if (entry.name.endsWith('.html')) out.push(rel);
    }
  };
  walk('.');
  return out;
})();

test('search loads only on the home page and the app home pages, at one version', () => {
  const withSearch = ['home/index.html', 'apps/everyday/index.html', 'apps/dev/index.html', 'apps/qa/index.html', 'apps/clean/index.html', 'apps/seo/index.html', 'apps/design/index.html', 'apps/creator/index.html', 'apps/student/index.html', 'apps/shop/index.html'];
  const versions = new Set();
  for (const file of htmlFiles) {
    const m = read(file).match(/\/shared\/js\/command-palette\.js\?v=([\w.-]+)/);
    if (withSearch.includes(file)) {
      assert.ok(m, `${file} must load the search script`);
      versions.add(m[1]);
    } else {
      assert.equal(m, null, `${file} must not load the search script (search is only on the home pages)`);
    }
  }
  assert.equal(versions.size, 1, `search script loaded at several versions: ${[...versions].join(', ')}`);
  const v = [...versions][0];
  assert.ok(read('sw.js').includes(`'/shared/js/command-palette.js?v=${v}'`), `root sw.js must precache command-palette.js?v=${v}`);
  assert.ok(read('apps/everyday/sw.js').includes(`'../../shared/js/command-palette.js?v=${v}'`), 'everyday sw.js must precache the search script');
  assert.ok(read('apps/dev/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'dev sw.js must precache the search script');
  assert.ok(read('apps/qa/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'qa sw.js must precache the search script');
  assert.ok(read('apps/clean/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'clean sw.js must precache the search script');
  assert.ok(read('apps/seo/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'seo sw.js must precache the search script');
  assert.ok(read('apps/design/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'design sw.js must precache the search script');
  assert.ok(read('apps/creator/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'creator sw.js must precache the search script');
  assert.ok(read('apps/student/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'student sw.js must precache the search script');
  assert.ok(read('apps/shop/sw.js').includes(`"../../shared/js/command-palette.js?v=${v}"`), 'shop sw.js must precache the search script');
  assert.match(read('home/index.html'), /data-tool-search/, 'home page needs the search box');
});

test('pages that use the shared stylesheet all load the same version', () => {
  const versions = new Set();
  for (const file of ['home/index.html', 'apps/everyday/index.html', 'apps/dev/index.html', 'apps/qa/index.html', 'apps/clean/index.html', 'apps/seo/index.html', 'apps/design/index.html', 'apps/creator/index.html', 'apps/student/index.html', 'apps/shop/index.html', 'tools/index.html', 'sponsor/index.html']) {
    const m = read(file).match(/\/shared\/css\/site\.css\?v=([\w.-]+)/);
    assert.ok(m, `${file} must load /shared/css/site.css`);
    versions.add(m[1]);
  }
  assert.equal(versions.size, 1, `site.css loaded at several versions: ${[...versions].join(', ')}`);
  const v = [...versions][0];
  assert.ok(read('sw.js').includes(`'/shared/css/site.css?v=${v}'`), 'root sw.js must precache site.css');
  assert.ok(read('apps/everyday/sw.js').includes(`'../../shared/css/site.css?v=${v}'`), 'everyday sw.js must precache site.css');
  assert.ok(read('apps/dev/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'dev sw.js must precache site.css');
  assert.ok(read('apps/qa/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'qa sw.js must precache site.css');
  assert.ok(read('apps/clean/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'clean sw.js must precache site.css');
  assert.ok(read('apps/seo/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'seo sw.js must precache site.css');
  assert.ok(read('apps/design/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'design sw.js must precache site.css');
  assert.ok(read('apps/creator/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'creator sw.js must precache site.css');
  assert.ok(read('apps/student/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'student sw.js must precache site.css');
  assert.ok(read('apps/shop/sw.js').includes(`"../../shared/css/site.css?v=${v}"`), 'shop sw.js must precache site.css');
});

test('the ⌘K search loads the generated tool list', () => {
  const palette = read('shared/js/command-palette.js');
  assert.match(palette, /const TOOLS_URL = '\/tools\/tools\.json';/);
  const data = JSON.parse(read('tools/tools.json'));
  assert.equal(data.count, 114);
  // 13 Pocket Dev tools are also in Pocket QA and 5 in Pocket Design; they are counted once and keep one public page.
  assert.equal(data.tools.filter((t) => t.copyOf).length, 18);
  assert.equal(data.tools.length, 132);
  assert.ok(data.tools.every((t) => (t.pageUrl || t.copyOf) && t.appUrl && t.name && t.desc), 'every tool has a page, app link, name and description');
});

test('no India-specific or old donation content remains', () => {
  // Case-insensitive words, plus case-sensitive acronyms (so "between-input" isn't "en-IN").
  // "Dubai (GST)" is Gulf Standard Time and India stays in the timezone list, so both are allowed.
  const bannedWords = /aadhaar|aadhar|buymeachai|ezee\.li|₹/i;
  const bannedAcronyms = /\bUPI\b|\ben-IN\b|\bGST\b(?!\))/;
  const banned = { test: (line) => bannedWords.test(line) || bannedAcronyms.test(line) };
  const files = [
    ...htmlFiles.filter((f) => !f.startsWith('node_modules')),
    ...['apps/everyday/js', 'apps/dev/js', 'apps/qa/js', 'apps/clean/js', 'apps/seo/js', 'apps/design/js', 'apps/creator/js', 'apps/student/js', 'apps/shop/js', 'shared/js', 'home'].flatMap((dir) => {
      const out = [];
      const walk = (d) => fs.readdirSync(path.join(root, d), { withFileTypes: true }).forEach((e) => {
        const rel = path.join(d, e.name);
        if (e.isDirectory()) walk(rel);
        else if (rel.endsWith('.js')) out.push(rel);
      });
      walk(dir);
      return out;
    }),
  ].filter((f) => !f.endsWith('core/currency.js')) // INR stays as one option in the currency list
    // The ID masker names Aadhaar and PAN in its metadata and FAQ only, because people
    // search for those words. Its visible name and headings stay international.
    .filter((f) => f !== path.join('tools', 'id-mask', 'index.html'));
  for (const file of files) {
    const hit = read(file).split('\n').find((line) => banned.test(line));
    assert.equal(hit, undefined, `${file}: ${hit && hit.trim().slice(0, 120)}`);
  }
  // On the ID masker page, the title and headings must stay free of them.
  const idMask = read('tools/id-mask/index.html');
  const visibleNames = [...idMask.matchAll(/<(title|h1|h2)[^>]*>([^<]*)</g)].map((m) => m[2]).join(' | ');
  assert.doesNotMatch(visibleNames, /aadhaar|aadhar|\bPAN\b/i, `ID masker title or headings: ${visibleNames}`);
  assert.doesNotMatch(idMask, /og:title" content="[^"]*(aadhaar|\bPAN\b)/i, 'ID masker og:title');
});

// ---------- Docker self-hosting ----------

// pockettools.in counts visits with Cloudflare Web Analytics; the image must not.
const withoutAnalyticsHosts = (text) => text
  .replaceAll(' https://static.cloudflareinsights.com', '')
  .replaceAll(' https://cloudflareinsights.com', '');

test('Docker nginx config sends the same CSP as _headers, minus the analytics hosts', () => {
  const cloudflare = /Content-Security-Policy: (.+)/.exec(read('_headers'))[1].trim();
  const nginx = /add_header Content-Security-Policy "([^"]+)"/.exec(read('docker/pocket-security-headers.conf'))[1];
  assert.equal(nginx, withoutAnalyticsHosts(cloudflare));
  assert.doesNotMatch(nginx, /cloudflare/);
});

test('the Docker build removes the analytics beacon and changes nothing else', () => {
  assert.match(read('Dockerfile'), /^RUN sh \/usr\/local\/bin\/strip-analytics\.sh \/usr\/share\/nginx\/html\b/m);
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'pocket-docker-'));
  try {
    const files = execSync("git ls-files '*.html'", { cwd: root, encoding: 'utf8' }).trim().split('\n');
    for (const file of files) {
      fs.mkdirSync(path.join(copy, path.dirname(file)), { recursive: true });
      fs.copyFileSync(path.join(root, file), path.join(copy, file));
    }
    execFileSync('sh', [path.join(root, 'docker/strip-analytics.sh'), copy]);
    for (const file of files) {
      let html = fs.readFileSync(path.join(copy, file), 'utf8');
      assert.doesNotMatch(html, /cloudflareinsights/, `${file} still mentions the beacon`);
      if (file === 'privacy/index.html') {
        const note = /^ *<p class="section-copy">This is a self-hosted copy\..*<\/p>\n\n/m;
        assert.match(html, note, 'the privacy page must say the visit counter is not in this copy');
        html = html.replace(note, '');
      }
      const expected = withoutAnalyticsHosts(read(file)).replace(/^ *<script defer src="https:\/\/static\.cloudflareinsights\.com\/[^\n]*\n/gm, '');
      assert.equal(html, expected, `${file} changed in some other way`);
    }
  } finally {
    fs.rmSync(copy, { recursive: true, force: true });
  }
});

test('Docker nginx config has every redirect from _redirects', () => {
  const nginx = read('docker/nginx.conf');
  const rules = read('_redirects').split('\n').map((l) => l.trim().split(/\s+/)).filter((p) => p.length >= 2 && p[0].startsWith('/'));
  for (const [from, to] of rules) {
    assert.ok(new RegExp(`location = ${from.replace(/[/.]/g, '\\$&')}\\s+\\{ return 301 ${to.replace(/[/.]/g, '\\$&')}; \\}`).test(nginx), `nginx.conf is missing ${from} -> ${to}`);
  }
});

test('Dockerfile copies every public folder', () => {
  const dockerfile = read('Dockerfile');
  const publicDirs = fs.readdirSync(root, { withFileTypes: true })
    .filter((e) => e.isDirectory() && !e.name.startsWith('.') && !['node_modules', 'docs', 'scripts', 'tests', 'docker', 'worker', 'Claude outputs'].includes(e.name))
    .map((e) => e.name);
  for (const dir of publicDirs) {
    assert.match(dockerfile, new RegExp(`^COPY ${dir} \\./${dir}$`, 'm'), `Dockerfile does not copy ${dir}/`);
  }
});

// ---------- Shared tool UI (shared/css/ui.css) ----------

const everydayTemplates = fs.readdirSync(path.join(root, 'apps/everyday/templates')).filter((f) => f.endsWith('.html'));
const uiTools = everydayTemplates
  .filter((f) => /^<div class="[^"]*\bui-tool\b/.test(read(`apps/everyday/templates/${f}`)))
  .map((f) => f.replace(/\.html$/, ''));
const LITERAL_COLOUR = /#[0-9a-fA-F]{3,8}\b|\brgba?\(|\bhsla?\(|\boklch\(|gradient\(/;

test('tools on the shared UI have no old skin, badges or decoration left', () => {
  const registryIds = [...read('apps/everyday/js/registry.js').matchAll(/id: '([a-z-]+)',\s*name:/g)].map((m) => m[1]);
  assert.equal(registryIds.length, 37);
  const notMigrated = registryIds.filter((id) => !uiTools.includes(id));
  assert.deepEqual(notMigrated, [], `every Pocket Everyday tool must use ui.css; not yet: ${notMigrated.join(', ')}`);
  const styles = read('apps/everyday/css/styles.css');
  assert.doesNotMatch(styles, /-devskin\b/, 'old per-tool skins must not come back to styles.css');
  for (const id of uiTools) {
    const html = read(`apps/everyday/templates/${id}.html`);
    const rootClass = /^<div class="([^"]*)"/.exec(html)[1];
    assert.doesNotMatch(rootClass, /-devskin\b/, `${id}: root still has a devskin class`);
    assert.doesNotMatch(html, /class="tool-badges"/, `${id}: decorative badges are not used inside tools`);
    assert.doesNotMatch(styles, new RegExp(`\\.${id}-devskin\\b`), `${id}: old skin rules are still in styles.css`);
    assert.doesNotMatch(styles, new RegExp(`(^|[\\s,>+~])\\.${id}-[\\w-]+`, 'm'), `${id}: tool rules are still in styles.css (move layout to tool-layouts.css)`);
  }
});

test('tool-layouts.css holds layout only: no colours, fonts, shadows or backgrounds', () => {
  const css = read('apps/everyday/css/tool-layouts.css').replace(/\/\*[\s\S]*?\*\//g, '');
  css.split('\n').forEach((line, i) => {
    assert.doesNotMatch(line, LITERAL_COLOUR, `tool-layouts.css:${i + 1} has a colour: ${line.trim()}`);
    assert.doesNotMatch(line, /^\s*(color|background(-color|-image)?|border(-top|-right|-bottom|-left)?(-color)?|box-shadow|font-family|letter-spacing|text-transform)\s*:/, `tool-layouts.css:${i + 1} sets a visual style; use ui.css: ${line.trim()}`);
    assert.doesNotMatch(line, /^\s*(body|html|:root)[^{]*\{/, `tool-layouts.css:${i + 1} styles the whole page`);
  });
});

test('ui.css uses literal colours only to define its tokens', () => {
  const css = read('shared/css/ui.css').replace(/\/\*[\s\S]*?\*\//g, '');
  css.split('\n').forEach((line, i) => {
    if (LITERAL_COLOUR.test(line)) assert.match(line, /^\s*--ui-[\w-]+\s*:/, `ui.css:${i + 1} uses a colour outside a --ui-* token: ${line.trim()}`);
  });
});

test('Pocket Everyday loads and precaches ui.css and tool-layouts.css at the same versions', () => {
  const index = read('apps/everyday/index.html');
  const ui = /\/shared\/css\/ui\.css\?v=([\w.-]+)/.exec(index)?.[1];
  const layouts = /css\/tool-layouts\.css\?v=([\w.-]+)/.exec(index)?.[1];
  assert.ok(ui && layouts, 'index.html must load ui.css and tool-layouts.css');
  assert.ok(index.indexOf('ui.css') > index.indexOf('css/styles.css') && index.indexOf('tool-layouts.css') > index.indexOf('ui.css'), 'load order must be styles.css, ui.css, tool-layouts.css');
  assert.ok(read('apps/everyday/sw.js').includes(`'../../shared/css/ui.css?v=${ui}'`), 'everyday sw.js must precache ui.css');
  assert.ok(read('apps/everyday/sw.js').includes(`'./css/tool-layouts.css?v=${layouts}'`), 'everyday sw.js must precache tool-layouts.css');
  assert.ok(read('sw.js').includes(`'/shared/css/ui.css?v=${ui}'`), 'root sw.js must precache ui.css');
  assert.ok(read('sw.js').includes(`'/apps/everyday/css/tool-layouts.css?v=${layouts}'`), 'root sw.js must precache tool-layouts.css');
});

for (const { app, name } of shellApps) {
  test(`${name} tools use ui.css: container, buttons, no badges, no tool skin left`, () => {
    const index = read(`apps/${app}/index.html`);
    assert.match(index, /id="tool-container" class="[^"]*\bui-tool\b/, `${name} #tool-container must have the ui-tool class`);
    const styles = read(`apps/${app}/css/styles.css`);
    assert.doesNotMatch(styles, /[.#]tool-container\b/, 'tool-area rules belong in css/tool-layouts.css (layout only)');
    assert.doesNotMatch(styles, /215,\s*120,\s*85|#d77855/i, 'no orange left in the styles');
    for (const file of fs.readdirSync(path.join(root, `apps/${app}/templates`))) {
      const html = read(`apps/${app}/templates/${file}`);
      assert.doesNotMatch(html, /class="tool-badges"/, `${file}: decorative badges are not used inside tools`);
      for (const m of html.matchAll(/<button\b[^>]*class="([^"]*)"/g)) {
        const classes = m[1].split(/\s+/);
        if (classes.includes('btn-secondary')) assert.ok(classes.includes('btn'), `${file}: secondary buttons need class="btn btn-secondary"`);
      }
    }
  });

  test(`${name} layout files hold layout only and are loaded and precached`, () => {
    const layoutFiles = fs.readdirSync(path.join(root, `apps/${app}/css`)).filter((f) => f.endsWith('-layouts.css'));
    const css = layoutFiles.map((f) => read(`apps/${app}/css/${f}`)).join('\n').replace(/\/\*[\s\S]*?\*\//g, '');
    css.split('\n').forEach((line, i) => {
      assert.doesNotMatch(line, LITERAL_COLOUR, `apps/${app} layout line ${i + 1} has a colour: ${line.trim()}`);
      assert.doesNotMatch(line, /^\s*(color|background(-color|-image)?|border(-top|-right|-bottom|-left)?(-color)?|box-shadow|font-family|letter-spacing|text-transform)\s*:/, `apps/${app} layout line ${i + 1} sets a visual style: ${line.trim()}`);
    });
    const index = read(`apps/${app}/index.html`);
    const ui = /\/shared\/css\/ui\.css\?v=([\w.-]+)/.exec(index)?.[1];
    const layouts = /css\/tool-layouts\.css\?v=([\w.-]+)/.exec(index)?.[1];
    assert.ok(ui && layouts, 'index.html must load ui.css and tool-layouts.css');
    assert.ok(index.indexOf('tool-layouts.css') > index.indexOf('ui.css') && index.indexOf('ui.css') > index.indexOf('css/styles.css'), 'load order: styles.css, ui.css, tool-layouts.css');
    const sw = read(`apps/${app}/sw.js`);
    assert.ok(sw.includes(`"../../shared/css/ui.css?v=${ui}"`), 'sw.js must precache ui.css');
    assert.ok(sw.includes(`"./css/tool-layouts.css?v=${layouts}"`), 'sw.js must precache tool-layouts.css');
    assert.ok(sw.includes(`"./css/styles.css?v=${/css\/styles\.css\?v=([\w.-]+)/.exec(index)[1]}"`), 'sw.js must precache the styles.css version index.html loads');
    assert.equal(/\/shared\/css\/ui\.css\?v=([\w.-]+)/.exec(read('apps/everyday/index.html'))[1], ui, 'both apps must load the same ui.css version');
  });
}

// ---------- Sponsorship ----------

test('sponsorship: no donation links, honest wording, rows match the data file', () => {
  const pages = htmlFiles.filter((f) => /^(home|tools|sponsor|privacy|apps\/everyday\/index|apps\/dev\/index|apps\/qa\/index|apps\/clean\/index|apps\/seo\/index|apps\/design\/index|apps\/creator\/index|apps\/student\/index|apps\/shop\/index)/.test(f));
  for (const file of pages) {
    const html = read(file);
    assert.doesNotMatch(html, /donate|github\.com\/sponsors|ko-fi\.com|buymeacoffee/i, `${file}: donations are not offered`);
    assert.doesNotMatch(html, /\bno ads\b|\bad-free\b|\bad free\b/i, `${file}: paid sponsor logos are advertising, so don't claim "no ads" (say "no ad networks")`);
  }
  const data = JSON.parse(read('sponsor/sponsors.json'));
  const home = read('home/index.html');
  for (const row of data.rows) {
    const grid = new RegExp(`<div class="sponsor-grid sponsor-grid-${row.id}"[^>]*>([\\s\\S]*?)</div>`).exec(home);
    assert.ok(grid, `home page is missing the ${row.id} sponsor row`);
    assert.equal((grid[1].match(/class="sponsor-slot/g) || []).length, row.slots, `${row.id} row must show ${row.slots} slots`);
  }
  for (const m of home.matchAll(/<a class="sponsor-slot sponsor-slot-filled"[^>]*>/g)) {
    assert.match(m[0], /rel="sponsored noopener"/, 'sponsor links must use rel="sponsored noopener"');
    assert.match(m[0], /href="https:\/\//, 'sponsor links must be https');
  }
  for (const file of ['sponsor/index.html', 'sponsor/terms/index.html', 'privacy/index.html']) {
    assert.ok(exists(file), `${file} must exist`);
  }
  assert.match(read('sponsor/index.html'), /href="\/sponsor\/terms\/"/, '/sponsor/ must link to the sponsorship terms');
});

test('in-tool sponsor line: script loaded and precached in both apps, every tool has a header to attach to', () => {
  const versions = new Set();
  for (const app of ['everyday', 'dev']) {
    const index = read(`apps/${app}/index.html`);
    const v = /\/shared\/js\/tool-sponsors\.js\?v=([\w.-]+)/.exec(index)?.[1];
    assert.ok(v, `apps/${app}/index.html must load /shared/js/tool-sponsors.js`);
    versions.add(v);
    const sw = read(`apps/${app}/sw.js`);
    assert.ok(sw.includes(`../../shared/js/tool-sponsors.js?v=${v}`), `apps/${app}/sw.js must precache tool-sponsors.js?v=${v}`);
    assert.ok(exists(`apps/${app}/sponsors.json`), `apps/${app}/sponsors.json must exist (run node scripts/build-sponsors.mjs)`);
    for (const file of fs.readdirSync(path.join(root, `apps/${app}/templates`))) {
      if (file === 'challenge-generator.html') continue; // unregistered
      assert.match(read(`apps/${app}/templates/${file}`), /class="tool-header\b/, `apps/${app}/templates/${file}: needs a .tool-header for the sponsor line`);
    }
  }
  assert.equal(versions.size, 1, 'both apps must load the same tool-sponsors.js version');
  const data = JSON.parse(read('sponsor/sponsors.json'));
  assert.ok(data.inTool.maxPerTool <= 3, 'at most three sponsors in any one tool');
});

test('sponsor placeholders: per-app data has the limits, the chip links to /sponsor/, the page script is loaded', () => {
  const data = JSON.parse(read('sponsor/sponsors.json'));
  for (const app of ['everyday', 'dev']) {
    const appData = JSON.parse(read(`apps/${app}/sponsors.json`));
    assert.equal(appData.maxPerTool, data.inTool.maxPerTool, `apps/${app}/sponsors.json: maxPerTool must match`);
    assert.equal(typeof appData.appWideOpen, 'boolean', `apps/${app}/sponsors.json: appWideOpen missing`);
    const appPackage = data.inTool.packages.find((p) => p.id === 'app');
    assert.equal(appData.prices.app, appPackage.price, `apps/${app}/sponsors.json: app-wide price must match`);
  }
  const script = read('shared/js/tool-sponsors.js');
  assert.match(script, /\/sponsor\/\?app=\$\{APP\}&tool=/, 'placeholder must link to /sponsor/?app=…&tool=…');
  assert.match(script, /#book-app/, 'home card must link to the app-wide package');
  assert.match(script, /localStorage/, 'hiding the placeholder must be remembered');
  const page = read('sponsor/index.html');
  const v = /<script defer src="\/sponsor\/sponsor-page\.js\?v=[\w.-]+"><\/script>/.exec(page);
  assert.ok(v, '/sponsor/ must load sponsor-page.js');
  assert.ok(exists('sponsor/sponsor-page.js'), 'sponsor/sponsor-page.js must exist');
  for (const id of ['book-app', 'book-category', 'book-tool', 'in-tool']) {
    assert.match(page, new RegExp(`id="${id}"`), `/sponsor/ needs #${id} for the placeholder links`);
  }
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

test('cache-busting tokens are generated, not hand-numbered', () => {
  // scripts/stamp-versions.mjs writes 10-character content hashes; npm test runs it with --check.
  const files = ['home/index.html', 'apps/everyday/index.html', 'apps/dev/index.html', 'apps/qa/index.html', 'apps/clean/index.html', 'apps/seo/index.html', 'apps/design/index.html', 'apps/creator/index.html', 'apps/student/index.html', 'apps/shop/index.html', 'sw.js', 'apps/everyday/sw.js', 'apps/dev/sw.js', 'apps/qa/sw.js', 'apps/clean/sw.js', 'apps/seo/sw.js', 'apps/design/sw.js', 'apps/creator/sw.js', 'apps/student/sw.js', 'apps/shop/sw.js', 'apps/everyday/js/router.js', 'apps/everyday/js/core/lazy.js'];
  for (const file of files) {
    for (const m of read(file).matchAll(/\?v=([\w.-]+)/g)) {
      assert.match(m[1], /^[0-9a-f]{10}$/, `${file}: ?v=${m[1]} is not a generated token (run npm run stamp)`);
    }
  }
  for (const sw of ['sw.js', 'apps/everyday/sw.js', 'apps/dev/sw.js', 'apps/qa/sw.js', 'apps/clean/sw.js', 'apps/seo/sw.js', 'apps/design/sw.js', 'apps/creator/sw.js', 'apps/student/sw.js', 'apps/shop/sw.js']) {
    assert.match(read(sw), /const VERSION = ["']pocket-[a-z]+-[0-9a-f]{10}["']/, `${sw}: VERSION must be generated`);
  }
});

test('Pocket Everyday loads PDF.js as a module from lib/, and the old UMD build is gone', () => {
  const lazy = read('apps/everyday/js/core/lazy.js');
  assert.match(lazy, /new URL\('\.\.\/\.\.\/lib\/pdf\.min\.mjs\?v=[0-9a-f]{10}', import\.meta\.url\)/);
  assert.match(lazy, /new URL\('\.\.\/\.\.\/lib\/pdf\.worker\.min\.mjs\?v=[0-9a-f]{10}', import\.meta\.url\)/);
  assert.ok(!exists('apps/everyday/lib/pdf.min.js') && !exists('apps/everyday/lib/pdf.worker.min.js'), 'old PDF.js 2.x files must be removed');
  const version = /pdfjsVersion\s*=\s*"([\d.]+)"|version:"([\d.]+)"|"([\d.]+)"/.exec(read('apps/everyday/lib/pdf.min.mjs'));
  assert.ok(version, 'pdf.min.mjs must be present');
});

// Cloudflare answers templates/<id>.html with a 307 to templates/<id>, so a
// ".html" URL costs every first tool load an extra round trip.
test('tool templates are fetched and precached without .html', () => {
  for (const file of ['apps/everyday/js/router.js', 'apps/dev/js/app.js', 'apps/qa/js/app.js', 'apps/clean/js/app.js', 'apps/seo/js/app.js', 'apps/design/js/app.js', 'apps/creator/js/app.js', 'apps/student/js/app.js', 'apps/shop/js/app.js', 'apps/everyday/sw.js', 'apps/dev/sw.js', 'apps/qa/sw.js', 'apps/clean/sw.js', 'apps/seo/sw.js', 'apps/design/sw.js', 'apps/creator/sw.js', 'apps/student/sw.js', 'apps/shop/sw.js', 'sw.js']) {
    assert.doesNotMatch(read(file), /templates\/[^"'`\s]*\.html/, `${file}: use templates/<id>, not templates/<id>.html`);
  }
  const everydaySw = read('apps/everyday/sw.js');
  const registry = read('apps/everyday/js/registry.js');
  const ids = fs.readdirSync(path.join(root, 'apps/everyday/templates'))
    .map((n) => n.replace(/\.html$/, ''))
    .filter((id) => registry.includes(`'${id}'`));
  assert.ok(ids.length > 30, 'expected the Pocket Everyday tools in registry.js');
  for (const id of ids) {
    assert.ok(everydaySw.includes(`'./templates/${id}'`), `apps/everyday/sw.js must precache templates/${id}`);
  }
});

test('every page loads Cloudflare Web Analytics and its CSP allows it', () => {
  const pages = execSync("git ls-files '*.html'", { cwd: root, encoding: 'utf8' }).trim().split('\n')
    .filter((f) => !/^apps\/(everyday|dev|qa|clean|seo|design|creator|student|shop)\/templates\//.test(f) && read(f).includes('</head>'));
  for (const file of pages) {
    const html = read(file);
    assert.match(html, /<script defer src="https:\/\/static\.cloudflareinsights\.com\/beacon\.min\.js" data-cf-beacon='\{"token": "[0-9a-f]{32}"\}'><\/script>/, `${file} is missing the analytics beacon`);
    const csp = /http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1];
    if (csp) {
      assert.match(csp, /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/, `${file} CSP blocks the beacon script`);
      assert.match(csp, /connect-src [^;]*https:\/\/cloudflareinsights\.com/, `${file} CSP blocks the beacon report`);
    }
  }
  const header = /Content-Security-Policy: (.+)/.exec(read('_headers'))[1];
  assert.match(header, /script-src [^;]*https:\/\/static\.cloudflareinsights\.com/);
  assert.match(header, /connect-src [^;]*https:\/\/cloudflareinsights\.com/);
});

test('links to a part of the same page lead somewhere', () => {
  const pages = ['home', 'tools', 'privacy', 'sponsor', ...fs.readdirSync(path.join(root, 'tools'), { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => `tools/${entry.name}`)];
  for (const page of pages) {
    const file = `${page}/index.html`;
    if (!fs.existsSync(path.join(root, file))) continue;
    const html = read(file);
    for (const [, id] of html.matchAll(/href="#([\w-]+)"/g)) assert.ok(html.includes(`id="${id}"`), `${file} links to #${id}, which is not on the page`);
  }
});

// Color squares once went white because a script set --cp-color and no
// stylesheet used it any more.
test('every CSS variable a tool script sets is used by that app', () => {
  for (const app of fs.readdirSync(path.join(root, 'apps'))) {
    const files = (dir, ext) => (exists(`apps/${app}/${dir}`) ? fs.readdirSync(path.join(root, 'apps', app, dir), { recursive: true }) : [])
      .map(String).filter((f) => f.endsWith(ext)).map((f) => read(`apps/${app}/${dir}/${f}`)).join('\n');
    const scripts = files('js', '.js');
    const used = `${files('css', '.css')}\n${read('shared/css/ui.css')}\n${scripts}`;
    const set = new Set([...scripts.matchAll(/setProperty\(\s*['"](--[\w-]+)['"]|[;"'`\s](--[\w-]+):\s*\$\{/g)].map((m) => m[1] || m[2]));
    for (const name of set) assert.ok(used.includes(`var(${name}`), `${app}: ${name} is set by a script but no style uses it`);
  }
});
