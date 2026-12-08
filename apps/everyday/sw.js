// Pocket Tools — service worker.
// Strategy: full app precache for offline-first install, plus runtime refreshes.

const VERSION = 'pocket-everyday-02be70e526';
const PRECACHE = `${VERSION}-precache`;
const RUNTIME  = `${VERSION}-runtime`;
const RUNTIME_MAX_ENTRIES = 120;

const PRECACHE_URLS = [
  './',
  './manifest.json?v=28ce511d53',
  './css/styles.css?v=7a170605ac',
  './css/tool-layouts.css?v=8022830e21',
  '../../shared/css/ui.css?v=1788c955f2',
  './js/theme.js?v=778bf8ced5',
  './js/app.js?v=e1771a2a33',
  './js/router.js?v=3ab559f86b',
  './js/registry.js?v=4bfd9f9932',
  './js/core/ui.js',
  './js/core/file.js',
  './js/core/validate.js',
  './js/core/lazy.js',
  './js/core/pdf-pages.js',
  './js/core/currency.js?v=22de48256b',

  // Shared site search (served from outside this app's folder)
  '../../shared/js/command-palette.js?v=6a0eb134e1',
  '../../shared/css/site.css?v=b5bb6c9fd3',
  '../../shared/js/tool-sponsors.js?v=e0b8083608',
  '../../shared/js/tool-report.js?v=c61acc09b4',
  '../../shared/js/pwa-install.js?v=18b6f66a7e',
  '../../tools/tools.json',

  // Libraries
  './lib/qrcode.min.js',
  './lib/pdf-lib.min.js',
  './lib/pdf.min.mjs?v=b81367e3dc',
  './lib/pdf.worker.min.mjs?v=2de140386d',
  './lib/qpdf.js',
  './lib/qpdf.wasm',

  // Assets
  './assets/pocket-tools-logo.png',
  './assets/pocket-tools-logo-180.png',
  './assets/pocket-tools-logo-192.png',
  './assets/pocket-tools-logo-512.png',
  './assets/pocket-tools-logo-maskable-512.png',
  './assets/pwa-icon-app.png',
  './assets/pwa-icon-app-180.png',
  './assets/pwa-icon-app-192.png',
  './assets/pwa-icon-app-512.png',
  './assets/pwa-icon-app-maskable-512.png',

  // Tool templates
  './templates/image-compressor.html',
  './templates/format-converter.html',
  './templates/bulk-renamer.html',
  './templates/social-resizer.html',
  './templates/ratio-cropper.html',
  './templates/photo-pdf.html',
  './templates/color-picker.html',
  './templates/watermark.html',
  './templates/black-and-white.html',
  './templates/merge-pdf.html',
  './templates/compress-pdf.html',
  './templates/pdf-to-image.html',
  './templates/split-pdf.html',
  './templates/protect-pdf.html',
  './templates/page-numbers.html',
  './templates/rotate-pdf.html',
  './templates/unprotect-pdf.html',
  './templates/id-masker.html',
  './templates/receipt-enhancer.html',
  './templates/word-counter.html',
  './templates/case-converter.html',
  './templates/bill-splitter.html',
  './templates/pocket-split.html',
  './templates/discount-calculator.html',
  './templates/emi-calculator.html',
  './templates/percentage-change.html',
  './templates/unit-converter.html',
  './templates/grocery-calculator.html',
  './templates/pomodoro.html',
  './templates/days-between.html',
  './templates/timezone.html',
  './templates/team-generator.html',
  './templates/password-generator.html',
  './templates/qr-generator.html',
  './templates/random-decision.html',
  './templates/signature-png.html',

  // Tool scripts
  './js/tools/image-compressor.js?v=a21aff13dd',
  './js/tools/format-converter.js?v=645d60b143',
  './js/tools/bulk-renamer.js?v=039ae90793',
  './js/tools/social-resizer.js?v=c7aa2f7df6',
  './js/tools/ratio-cropper.js?v=d84628f5b4',
  './js/tools/photo-pdf.js?v=7bf96bba98',
  './js/tools/color-picker.js?v=8bbbf2c162',
  './js/tools/watermark.js?v=60691e8e1b',
  './js/tools/black-and-white.js?v=3ae0e64828',
  './js/tools/merge-pdf.js?v=d82f94f27f',
  './js/tools/compress-pdf.js?v=8388e82c37',
  './js/tools/pdf-to-image.js?v=c74c775928',
  './js/tools/split-pdf.js?v=e6e6c7c988',
  './js/tools/protect-pdf.js?v=f01c300127',
  './js/tools/page-numbers.js?v=fb9c302ea6',
  './js/tools/rotate-pdf.js?v=fe1c1522eb',
  './js/tools/unprotect-pdf.js?v=3bbbe1b308',
  './js/tools/id-masker.js?v=da8fd3a5f1',
  './js/tools/receipt-enhancer.js?v=94810ae945',
  './js/tools/word-counter.js?v=0bd9287ddf',
  './js/tools/case-converter.js?v=407f630c69',
  './js/tools/bill-splitter.js?v=234f40ac11',
  './js/tools/pocket-split.js?v=0ce043de6f',
  './js/tools/discount-calculator.js?v=a10fb10f55',
  './js/tools/emi-calculator.js?v=4337d715cc',
  './js/tools/percentage-change.js?v=0581f824fd',
  './js/tools/unit-converter.js?v=e80a8c1e9d',
  './js/tools/grocery-calculator.js?v=bf653fb0d6',
  './js/tools/pomodoro.js?v=0293415c27',
  './js/tools/days-between.js?v=d9fb3d206c',
  './js/tools/timezone.js?v=decb2cd2da',
  './js/tools/team-generator.js?v=72f649fdc4',
  './js/tools/password-generator.js?v=bf2f157a86',
  './js/tools/qr-generator.js?v=16a9246d06',
  './js/tools/random-decision.js?v=cced0dd425',
  './js/tools/signature-png.js?v=4c1bd3537e',
];

// A redirected response can't answer a page load: Chrome shows ERR_FAILED.
// The server redirects index.html to the folder URL, so a precached copy can
// carry the redirect flag. Store and serve a clean copy instead.
async function cleanResponse(response) {
  if (!response || !response.redirected) return response;
  return new Response(await response.blob(), {
    status: response.status,
    statusText: response.statusText,
    headers: response.headers,
  });
}

function offlinePage() {
  // Friendly stand-in for the browser's own error screen. Plain HTML, no
  // script: "Try again" is a link to the same address.
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pocket Everyday is offline</title>
  <style>
    :root{--bg:#f7f7f5;--fg:#141413;--muted:#6b6a66;--line:#d9d7d1;color-scheme:light dark}
    @media (prefers-color-scheme:dark){:root{--bg:#0e0e0d;--fg:#f5f3ef;--muted:#a6a29a;--line:#34332f}}
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:var(--bg);color:var(--fg);font-family:system-ui,-apple-system,"Segoe UI",Roboto,sans-serif}
    main{width:min(100% - 32px,420px);text-align:center}
    .dots{display:flex;justify-content:center;gap:8px;margin-bottom:28px}
    .dots span{width:10px;height:10px;border-radius:50%;background:var(--fg);animation:b 1.2s ease-in-out infinite}
    .dots span:nth-child(2){animation-delay:.15s}.dots span:nth-child(3){animation-delay:.3s}
    @keyframes b{0%,80%,100%{transform:translateY(0);opacity:.3}40%{transform:translateY(-10px);opacity:1}}
    h1{font-size:22px;line-height:1.3;margin:0 0 12px}
    p{color:var(--muted);line-height:1.65;margin:0 0 24px}
    a{display:inline-block;padding:12px 22px;border-radius:999px;background:var(--fg);color:var(--bg);font-weight:600;text-decoration:none}
    a:focus-visible{outline:2px solid var(--fg);outline-offset:3px}
    @media (prefers-reduced-motion:reduce){.dots span{animation:none;opacity:.6}}
  </style>
</head>
<body>
  <main>
    <div class="dots" aria-hidden="true"><span></span><span></span><span></span></div>
    <h1>You're offline</h1>
    <p>Pocket Everyday needs to be opened online once to save itself on this device. Reconnect and try again. After that, the tools work offline.</p>
    <a href="">Try again</a>
  </main>
</body>
</html>`, {
    status: 200,
    headers: {
      "Content-Type": "text/html; charset=utf-8",
      "Cache-Control": "no-store",
    },
  });
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      const res = await fetch(url, { cache: 'reload' });
      if (!res.ok) throw new Error(`Precache failed: ${url} (${res.status})`);
      await cache.put(url, await cleanResponse(res));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter(k => k.startsWith('pocket-everyday-') && k !== PRECACHE && k !== RUNTIME)
      .map(k => caches.delete(k)));
    await self.clients.claim();
  })());
});

async function matchAppCache(request, options = {}) {
  const fallbackIgnoresSearch = Boolean(options.ignoreSearchFallback);
  const runtimeFirst = Boolean(options.runtimeFirst);
  const precache = await caches.open(PRECACHE);
  const runtime = await caches.open(RUNTIME);

  let cached = runtimeFirst ? await runtime.match(request) : await precache.match(request);
  if (cached) return cached;
  cached = runtimeFirst ? await precache.match(request) : await runtime.match(request);
  if (cached) return cached;
  if (!fallbackIgnoresSearch) return undefined;

  cached = await runtime.match(request, { ignoreSearch: true });
  if (cached) return cached;
  return precache.match(request, { ignoreSearch: true });
}

async function putRuntime(request, response) {
  const cache = await caches.open(RUNTIME);
  await cache.put(request, response);
  const keys = await cache.keys();
  const overflow = keys.length - RUNTIME_MAX_ENTRIES;
  if (overflow > 0) {
    await Promise.all(keys.slice(0, overflow).map((key) => cache.delete(key)));
  }
}

self.addEventListener('fetch', (event) => {
  const req = event.request;

  // Only handle same-origin GETs
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  // Navigation requests → app shell fallback (so refresh on a tool route works offline)
  if (req.mode === 'navigate') {
    const networkTask = fetch(req)
      .then(async (fresh) => {
        if (fresh.ok) {
          const cache = await caches.open(PRECACHE);
          await cache.put('./', await cleanResponse(fresh.clone()));
        }
        return fresh;
      })
      .catch(() => null);

    event.waitUntil(networkTask);
    event.respondWith((async () => {
      const cached = await matchAppCache('./');
      if (cached) {
        return cleanResponse(cached);
      }

      const fresh = await networkTask;
      return (await cleanResponse(fresh)) || offlinePage();
    })());
    return;
  }

  // Cache-first for everything else (templates, tool JS, lib, assets).
  // Only exact URL matches are served while online; a different ?v= copy is
  // used solely as an offline fallback, so old and new modules never mix.
  event.respondWith((async () => {
    const cached = await matchAppCache(req);
    if (cached) {
      // Stale-while-revalidate: refresh in background
      event.waitUntil((async () => {
        try {
          const fresh = await fetch(req);
          if (fresh.ok) {
            await putRuntime(req, fresh.clone());
          }
        } catch { /* offline — ignore */ }
      })());
      return cached;
    }
    try {
      const fresh = await fetch(req);
      if (fresh.ok) {
        await putRuntime(req, fresh.clone());
      }
      return fresh;
    } catch (err) {
      const offlineCopy = await matchAppCache(req, { ignoreSearchFallback: true });
      if (offlineCopy) return offlineCopy;
      return new Response('', { status: 504, statusText: 'Offline' });
    }
  })());
});
