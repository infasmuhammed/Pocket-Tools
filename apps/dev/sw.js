const VERSION = "pocket-dev-466f86699d";
const PRECACHE = `${VERSION}-precache`;
const RUNTIME = `${VERSION}-runtime`;
const RUNTIME_LIMIT = 50;

const PRECACHE_URLS = [
  "./",
  "./index.html",
  "./manifest.json?v=20e8e0ade9",
  "./css/styles.css?v=12de498356",
  "./js/theme.js?v=fb1982f4b9",
  "./js/app.js?v=079d46122e",
  "./js/core.js?v=fec78b0adb",
  "./css/tool-layouts.css?v=a9867de17b",
  "../../shared/css/ui.css?v=6108e6236c",
  "../../shared/js/command-palette.js?v=6a0eb134e1",
  "../../shared/css/site.css?v=747b6259dc",
  "../../shared/js/tool-sponsors.js?v=e0b8083608",
  "../../shared/js/tool-report.js?v=c61acc09b4",
  "../../tools/tools.json",
  "./js/regex-worker.js?v=f1d1b93d21",
  "./js/color-worker.js?v=99fb7232bc",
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
  "./templates/app-icon-sizes.html",
  "./templates/base64.html",
  "./templates/case-converter.html",
  "./templates/color-converter.html",
  "./templates/contrast-checker.html",
  "./templates/css-minifier.html",
  "./templates/csv-json-converter.html",
  "./templates/dummy-json.html",
  "./templates/flutter-color.html",
  "./templates/gradient-generator.html",
  "./templates/hash-generator.html",
  "./templates/html-formatter.html",
  "./templates/image-color-extractor.html",
  "./templates/json-formatter.html",
  "./templates/jsonl-validator.html",
  "./templates/jwt-decoder.html",
  "./templates/lorem-ipsum.html",
  "./templates/markdown-preview.html",
  "./templates/mobile-density.html",
  "./templates/palette-generator.html",
  "./templates/regex-tester.html",
  "./templates/semver-compare.html",
  "./templates/timestamp-converter.html",
  "./templates/token-estimator.html",
  "./templates/url-encoder.html",
  "./templates/uuid-generator.html",
  "./templates/xml-formatter.html",
  "./js/tools/app-icon-sizes.js?v=1cd64b0bb0",
  "./js/tools/base64.js?v=1cd64b0bb0",
  "./js/tools/case-converter.js?v=1cd64b0bb0",
  "./js/tools/color-converter.js?v=1cd64b0bb0",
  "./js/tools/contrast-checker.js?v=1cd64b0bb0",
  "./js/tools/css-minifier.js?v=1cd64b0bb0",
  "./js/tools/csv-json-converter.js?v=1cd64b0bb0",
  "./js/tools/dummy-json.js?v=1cd64b0bb0",
  "./js/tools/flutter-color.js?v=1cd64b0bb0",
  "./js/tools/gradient-generator.js?v=1cd64b0bb0",
  "./js/tools/hash-generator.js?v=1cd64b0bb0",
  "./js/tools/html-formatter.js?v=1cd64b0bb0",
  "./js/tools/image-color-extractor.js?v=1cd64b0bb0",
  "./js/tools/json-formatter.js?v=1cd64b0bb0",
  "./js/tools/jsonl-validator.js?v=1cd64b0bb0",
  "./js/tools/jwt-decoder.js?v=1cd64b0bb0",
  "./js/tools/lorem-ipsum.js?v=1cd64b0bb0",
  "./js/tools/markdown-preview.js?v=1cd64b0bb0",
  "./js/tools/mobile-density.js?v=1cd64b0bb0",
  "./js/tools/palette-generator.js?v=1cd64b0bb0",
  "./js/tools/regex-tester.js?v=1cd64b0bb0",
  "./js/tools/semver-compare.js?v=1cd64b0bb0",
  "./js/tools/timestamp-converter.js?v=1cd64b0bb0",
  "./js/tools/token-estimator.js?v=1cd64b0bb0",
  "./js/tools/url-encoder.js?v=1cd64b0bb0",
  "./js/tools/uuid-generator.js?v=1cd64b0bb0",
  "./js/tools/xml-formatter.js?v=1cd64b0bb0",
];

function offlinePage() {
  return new Response(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  <title>Pocket Dev is offline</title>
  <style>
    body{margin:0;min-height:100vh;display:grid;place-items:center;background:#0e0e0d;color:#f5f3ef;font-family:ui-monospace,SFMono-Regular,Menlo,Monaco,Consolas,"Liberation Mono",monospace}
    main{width:min(100% - 40px,440px)}
    h1{font-size:24px;line-height:1.25;margin:0 0 14px}
    p{color:#b4b0a8;line-height:1.7;margin:0}
  </style>
</head>
<body>
  <main>
    <h1>Pocket Dev needs one online load.</h1>
    <p>Reconnect once to finish caching the app. After that, the developer tools can open offline.</p>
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

self.addEventListener("install", (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(PRECACHE);
    const requiredUrls = new Set([
      "./",
      "./index.html",
      "./css/styles.css?v=12de498356",
      "./js/theme.js?v=fb1982f4b9",
      "./js/app.js?v=079d46122e",
      "./js/core.js?v=fec78b0adb",
      "./js/color-worker.js?v=99fb7232bc",
    ]);
    const results = await Promise.allSettled(PRECACHE_URLS.map(async (url) => {
      try {
        const response = await fetch(url, { cache: "reload" });
        if (!response.ok) throw new Error(`Precache failed: ${url} (${response.status})`);
        await cache.put(url, response);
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
      .filter((key) => key.startsWith("pocket-dev-") && key !== PRECACHE && key !== RUNTIME)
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
          await cache.put("./index.html", fresh.clone());
        }
        return fresh;
      })
      .catch(() => null);

    event.waitUntil(networkTask);
    event.respondWith((async () => {
      const cached = await matchAppCache("./index.html");

      if (cached) {
        return cached;
      }

      const fresh = await networkTask;
      return fresh || offlinePage();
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
