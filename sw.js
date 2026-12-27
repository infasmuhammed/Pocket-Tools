const VERSION = 'pocket-shell-260168ce36';
const CACHE = `${VERSION}-cache`;

const PRECACHE_URLS = [
  '/home/',
  '/home/css/styles.css?v=a759df1a49',
  '/tools/receipt-enhancer/',
  '/tools/tool-page.css?v=80957be49b',
  '/shared/js/command-palette.js?v=4e313fcfba',
  '/shared/css/site.css?v=b5bb6c9fd3',
  '/tools/tools.json',
  '/home/script.js?v=17765d18aa',
  '/apps/everyday/',
  '/apps/everyday/manifest.json?v=28ce511d53',
  '/apps/everyday/css/styles.css?v=7a170605ac',
  '/apps/everyday/css/tool-layouts.css?v=fe55b85030',
  '/shared/css/ui.css?v=1788c955f2',
  '/apps/everyday/js/theme.js?v=778bf8ced5',
  '/apps/everyday/js/app.js?v=224678d695',
  '/apps/everyday/js/router.js?v=a2b0aa247c',
  '/apps/everyday/js/registry.js?v=f884bb8482',
  '/apps/everyday/js/core/ui.js',
  '/apps/everyday/js/core/file.js',
  '/apps/everyday/js/core/validate.js',
  '/apps/everyday/js/core/lazy.js',
  '/apps/everyday/templates/pocket-split',
  '/apps/everyday/js/tools/pocket-split.js',
  '/apps/everyday/assets/pocket-tools-logo-192.png',
  '/favicon.ico',
  '/favicon-96x96.png',
  '/favicon-192x192.png',
  '/apple-touch-icon.png',
  '/apps/everyday/assets/pwa-icon-app-192.png',
  '/apps/dev/',
  '/apps/dev/manifest.json?v=20e8e0ade9',
  '/apps/dev/css/styles.css?v=ece635e98a',
  '/apps/dev/css/tool-layouts.css?v=6477214ebd',
  '/apps/dev/js/theme.js?v=fb1982f4b9',
  '/apps/dev/js/app.js?v=eb1b276ffa',
  '/apps/dev/js/core.js?v=0aa1153c75',
  '/apps/dev/js/regex-worker.js?v=f1d1b93d21',
  '/apps/dev/js/color-worker.js?v=99fb7232bc',
  '/apps/dev/assets/pocket-tools-logo-192.png',
  '/apps/dev/assets/pwa-icon-app-192.png',
  '/apps/qa/',
  '/apps/qa/manifest.json?v=3f354b0739',
  '/apps/qa/css/styles.css?v=0f60f2e368',
  '/apps/qa/css/tool-layouts.css?v=3105294b09',
  '/apps/qa/css/qa-layouts.css?v=8f2e043c88',
  '/apps/qa/js/theme.js?v=7b8784abe2',
  '/apps/qa/js/app.js?v=b4e36c0c21',
  '/apps/qa/js/core.js?v=35a46596cb',
  '/apps/qa/assets/pocket-tools-logo-192.png',
  '/apps/qa/assets/pwa-icon-app-192.png',
  '/apps/clean/',
  '/apps/clean/manifest.json?v=d863bc2a6c',
  '/apps/clean/css/styles.css?v=9ab81a10d3',
  '/apps/clean/css/tool-layouts.css?v=e73b15ba05',
  '/apps/clean/css/clean-layouts.css?v=fa1954fd8c',
  '/apps/clean/js/theme.js?v=48876d176e',
  '/apps/clean/js/app.js?v=1e583a6d85',
  '/apps/clean/js/core.js?v=315b01ecce',
  '/apps/clean/assets/pocket-tools-logo-192.png',
  '/apps/clean/assets/pwa-icon-app-192.png',
  '/apps/seo/',
  '/apps/seo/manifest.json?v=c31a9e5233',
  '/apps/seo/css/styles.css?v=7a89d129bf',
  '/apps/seo/css/tool-layouts.css?v=258be10155',
  '/apps/seo/css/seo-layouts.css?v=fbd8c48d76',
  '/apps/seo/js/theme.js?v=6ef7a92d2d',
  '/apps/seo/js/app.js?v=c296b29508',
  '/apps/seo/js/core.js?v=d83e5116c1',
  '/apps/seo/assets/pocket-tools-logo-192.png',
  '/apps/seo/assets/pwa-icon-app-192.png',
  '/apps/design/',
  '/apps/design/manifest.json?v=d43c8cadf3',
  '/apps/design/css/styles.css?v=bf2871aeee',
  '/apps/design/css/tool-layouts.css?v=1b53ea6fde',
  '/apps/design/css/design-layouts.css?v=beb3a233ae',
  '/apps/design/js/theme.js?v=2d5cbb3e12',
  '/apps/design/js/app.js?v=acb86862bf',
  '/apps/design/js/core.js?v=8424b6681e',
  '/apps/design/assets/pocket-tools-logo-192.png',
  '/apps/design/assets/pwa-icon-app-192.png',
  '/apps/creator/',
  '/apps/creator/manifest.json?v=24f8e79aae',
  '/apps/creator/css/styles.css?v=1cc3954352',
  '/apps/creator/css/tool-layouts.css?v=3598170027',
  '/apps/creator/css/creator-layouts.css?v=e7a3980b1a',
  '/apps/creator/js/theme.js?v=8f5242652f',
  '/apps/creator/js/app.js?v=4f2df2a125',
  '/apps/creator/js/core.js?v=c9e0eee19f',
  '/apps/creator/assets/pocket-tools-logo-192.png',
  '/apps/creator/assets/pwa-icon-app-192.png',
  '/apps/student/',
  '/apps/student/manifest.json?v=982fc6a687',
  '/apps/student/css/styles.css?v=17c3871909',
  '/apps/student/css/tool-layouts.css?v=3ed950ce6e',
  '/apps/student/css/student-layouts.css?v=0b099607d8',
  '/apps/student/js/theme.js?v=b7a1cf58f2',
  '/apps/student/js/app.js?v=b535df54b2',
  '/apps/student/js/core.js?v=c0e03c4342',
  '/apps/student/assets/pocket-tools-logo-192.png',
  '/apps/student/assets/pwa-icon-app-192.png',
  '/apps/shop/',
  '/apps/shop/manifest.json?v=d0bbde13f7',
  '/apps/shop/css/styles.css?v=ff7b593cf9',
  '/apps/shop/css/tool-layouts.css?v=487b22aac8',
  '/apps/shop/css/shop-layouts.css?v=67aedeb100',
  '/apps/shop/js/theme.js?v=231b04f833',
  '/apps/shop/js/app.js?v=b736d7b244',
  '/apps/shop/js/core.js?v=777a4b6121',
  '/apps/shop/assets/pocket-tools-logo-192.png',
  '/apps/shop/assets/pwa-icon-app-192.png',
];

const FALLBACKS = new Map([
  ['/', '/home/'],
  ['/home', '/home/'],
  ['/home/', '/home/'],
  ['/apps/everyday', '/apps/everyday/'],
  ['/apps/everyday/', '/apps/everyday/'],
  ['/apps/dev', '/apps/dev/'],
  ['/apps/dev/', '/apps/dev/'],
  ['/apps/qa', '/apps/qa/'],
  ['/apps/qa/', '/apps/qa/'],
  ['/apps/clean', '/apps/clean/'],
  ['/apps/clean/', '/apps/clean/'],
  ['/apps/seo', '/apps/seo/'],
  ['/apps/seo/', '/apps/seo/'],
  ['/apps/design', '/apps/design/'],
  ['/apps/design/', '/apps/design/'],
  ['/apps/creator', '/apps/creator/'],
  ['/apps/creator/', '/apps/creator/'],
  ['/apps/student', '/apps/student/'],
  ['/apps/student/', '/apps/student/'],
  ['/apps/shop', '/apps/shop/'],
  ['/apps/shop/', '/apps/shop/'],
]);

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

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.all(PRECACHE_URLS.map(async (url) => {
      const response = await fetch(url, { cache: 'reload' });
      if (!response.ok) throw new Error(`Shell precache failed: ${url}`);
      await cache.put(url, await cleanResponse(response));
    }));
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith('pocket-shell-') && key !== CACHE)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

function offlinePage() {
  // Friendly stand-in for the browser's own error screen. Plain HTML, no
  // script: "Try again" is a link to the same address.
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pocket Tools is offline</title>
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
    <p>This page isn't saved on this device yet. Reconnect and try again. Pocket apps you've opened before keep working offline.</p>
    <a href="">Try again</a>
  </main>
</body>
</html>`, {
    status: 200,
    headers: {
      'Content-Type': 'text/html; charset=utf-8',
      'Cache-Control': 'no-store',
    },
  });
}

async function cacheFirst(request, fallbackUrl = '') {
  const cache = await caches.open(CACHE);
  const cached = await cache.match(request);
  if (cached) return cached;
  if (fallbackUrl) {
    const fallback = await cache.match(fallbackUrl);
    if (fallback) return fallback;
  }
  return null;
}

self.addEventListener('fetch', (event) => {
  const request = event.request;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  const fallbackUrl = FALLBACKS.get(url.pathname) || '';
  const isShellPath = Boolean(fallbackUrl) || PRECACHE_URLS.some((path) => {
    const precacheUrl = new URL(path, self.location.origin);
    return precacheUrl.pathname === url.pathname && precacheUrl.search === url.search;
  });

  if (!isShellPath) return;

  const networkTask = fetch(request)
    .then(async (fresh) => {
      if (fresh.ok) {
        const cache = await caches.open(CACHE);
        await cache.put(request, await cleanResponse(fresh.clone()));
        if (fallbackUrl) await cache.put(fallbackUrl, await cleanResponse(fresh.clone()));
      }
      return fresh;
    })
    .catch(() => null);

  event.waitUntil(networkTask);
  event.respondWith((async () => {
    if (request.mode === 'navigate') {
      const cached = await cacheFirst(request, fallbackUrl);
      const fresh = await networkTask;
      return (await cleanResponse(fresh)) || (await cleanResponse(cached)) || offlinePage();
    }

    const cached = await cacheFirst(request, fallbackUrl);
    if (cached) return cleanResponse(cached);
    return (await cleanResponse(await networkTask)) || offlinePage();
  })());
});
