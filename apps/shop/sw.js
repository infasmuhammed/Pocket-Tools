const VERSION = "pocket-shop-7e96a4e19a";
const PRECACHE = `${VERSION}-precache`;
const RUNTIME = `${VERSION}-runtime`;
const RUNTIME_LIMIT = 50;

const PRECACHE_URLS = [
  "./",
  "./manifest.json?v=d0bbde13f7",
  "./css/styles.css?v=ff7b593cf9",
  "./js/theme.js?v=231b04f833",
  "./js/app.js?v=b736d7b244",
  "./js/core.js?v=777a4b6121",
  "./css/tool-layouts.css?v=487b22aac8",
  "./css/shop-layouts.css?v=67aedeb100",
  "../../shared/css/ui.css?v=1788c955f2",
  "../../shared/js/command-palette.js?v=4e313fcfba",
  "../../shared/css/site.css?v=b5bb6c9fd3",
  "../../shared/js/tool-report.js?v=52705cdecb",
  "../../shared/js/pwa-install.js?v=18b6f66a7e",
  "../../tools/tools.json",
  "./js/regex-worker.js?v=5eaf0b4932",
  "./assets/pocket-tools-logo.png",
  "./assets/pocket-tools-logo-180.png",
  "./assets/pocket-tools-logo-192.png",
  "./assets/pocket-tools-logo-512.png",
  "./assets/pocket-tools-logo-maskable-512.png",
  "./assets/pwa-icon-app.png",
  "./assets/pwa-icon-app-180.png",
  "./assets/pwa-icon-app-192.png",
  "./assets/pwa-icon-app-512.png",
  "./assets/pwa-icon-app-maskable-512.png",
  "./js/files.js?v=ae1e267c38",
  "./js/saved.js?v=955f1cee70",
  "./js/money.js?v=b3c83f01d4",
  "./js/sheets.js?v=78a4dcd8b7",
  "./js/barcode.js?v=8ab618f751",
  "./js/qr.js?v=65f2931e69",
  "./templates/margin-calculator",
  "./templates/sales-tax",
  "./templates/break-even",
  "./templates/price-tags",
  "./templates/barcode-labels",
  "./templates/sale-sign",
  "./templates/cash-counter",
  "./templates/restock-planner",
  "./templates/chat-links",
  "./js/tools/margin-calculator.js?v=47c396eada",
  "./js/tools/sales-tax.js?v=47c396eada",
  "./js/tools/break-even.js?v=47c396eada",
  "./js/tools/price-tags.js?v=47c396eada",
  "./js/tools/barcode-labels.js?v=47c396eada",
  "./js/tools/sale-sign.js?v=47c396eada",
  "./js/tools/cash-counter.js?v=47c396eada",
  "./js/tools/restock-planner.js?v=47c396eada",
  "./js/tools/chat-links.js?v=47c396eada"
];

function offlinePage() {
  // Friendly stand-in for the browser's own error screen. Plain HTML, no
  // script: "Try again" is a link to the same address.
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pocket Shop is offline</title>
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
    <p>Pocket Shop needs to be opened online once to save itself on this device. Reconnect and try again. After that, the tools work offline.</p>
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

// A redirected response can"t answer a page load: Chrome shows ERR_FAILED.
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

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    const requiredUrls = new Set([
      "./",
      "./css/styles.css?v=ff7b593cf9",
      "./js/theme.js?v=231b04f833",
      "./js/app.js?v=b736d7b244",
      "./js/core.js?v=777a4b6121",
        ]);
    const results = await Promise.allSettled(PRECACHE_URLS.map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload" });
        if (!response.ok) throw new Error(`Precache failed: ${url} (${response.status})`);
        await cache.put(url, await cleanResponse(response));
        return { ok: true, url };
      } catch (error) {
        if (requiredUrls.has(url)) throw error;
        console.warn("[sw] optional precache skipped:", url, error);
        return { ok: false, url };
      }
    }));
    const failedRequired = results.some((result, index) => result.status === "rejected" && requiredUrls.has(PRECACHE_URLS[index]));
    if (failedRequired) throw new Error("Required precache assets failed.");
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys
      .filter((key) => key.startsWith("pocket-shop-") && key !== PRECACHE && key !== RUNTIME)
      .map((key) => caches.delete(key)));
    await self.clients.claim();
  })());
});

async function trimRuntimeCache() {
  const cache = await caches.open(RUNTIME);
  const keys = await cache.keys();
  if (keys.length <= RUNTIME_LIMIT) return;
  await Promise.all(keys
    .slice(0, keys.length - RUNTIME_LIMIT)
    .map((request) => cache.delete(request)));
}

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

self.addEventListener("fetch", (event) => {
  const request = event.request;
  if (request.method !== "GET") return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    const networkTask = fetch(request)
      .then(async (fresh) => {
        if (fresh.ok) {
          const cache = await caches.open(PRECACHE);
          await cache.put("./", await cleanResponse(fresh.clone()));
        }
        return fresh;
      })
      .catch(() => null);

    event.waitUntil(networkTask);
    event.respondWith((async () => {
      const cached = await matchAppCache("./");

      if (cached) {
        return cleanResponse(cached);
      }

      const fresh = await networkTask;
      return (await cleanResponse(fresh)) || offlinePage();
    })());
    return;
  }

  // Only exact URL matches are served while online; a different ?v= copy is
  // used solely as an offline fallback, so old and new modules never mix.
  event.respondWith((async () => {
    const precache = await caches.open(PRECACHE);
    const staticMatch = await precache.match(request);
    if (staticMatch) return staticMatch;

    const runtime = await caches.open(RUNTIME);
    const runtimeMatch = await runtime.match(request);
    if (runtimeMatch) {
      event.waitUntil((async () => {
        try {
          const fresh = await fetch(request);
          if (fresh.ok) {
            await runtime.put(request, fresh.clone());
            await trimRuntimeCache();
          }
        } catch {}
      })());
      return runtimeMatch;
    }

    try {
      const fresh = await fetch(request);
      if (fresh.ok) {
        await runtime.put(request, fresh.clone());
        await trimRuntimeCache();
      }
      return fresh;
    } catch {
      const offlineCopy = await matchAppCache(request, { ignoreSearchFallback: true });
      if (offlineCopy) return offlineCopy;
      return new Response("", { status: 504, statusText: "Offline" });
    }
  })());
});
