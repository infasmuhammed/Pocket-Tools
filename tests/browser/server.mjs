// Tiny static server for the browser tests. Sends the production headers from
// the "/*" block of _headers (including the CSP), so CSP mistakes are caught,
// and redirects /x/index.html to /x/ like production does.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', '..');
const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.mjs': 'text/javascript',
  '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon', '.webp': 'image/webp', '.wasm': 'application/wasm', '.txt': 'text/plain',
  '.xml': 'application/xml', '.webmanifest': 'application/manifest+json',
};

// Production headers for every path (the "/*" block of _headers).
function siteHeaders() {
  const headers = {};
  const lines = fs.readFileSync(path.join(ROOT, '_headers'), 'utf8').split('\n');
  let inAll = false;
  for (const line of lines) {
    if (/^\S/.test(line)) { inAll = line.trim() === '/*'; continue; }
    const m = inAll && /^\s+([\w-]+):\s*(.+)$/.exec(line);
    if (m) headers[m[1]] = m[2].trim();
  }
  return headers;
}

// Pages load the Cloudflare Web Analytics beacon. Cloudflare rejects visits
// from this local address (a console error) and tests must not count visits,
// so pages are served without the tag. Done here rather than with Playwright
// request routing, which misses or breaks service-worker requests.
const BEACON = /<script defer src="https:\/\/static\.cloudflareinsights\.com\/[^"]*"[^>]*><\/script>\n?/g;
const withoutAnalytics = (html) => html.replace(BEACON, '');

export function startServer() {
  const headers = siteHeaders();
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://localhost');
    let file = path.join(ROOT, decodeURIComponent(url.pathname));
    if (!file.startsWith(ROOT)) { res.writeHead(403).end(); return; }
    // Like production (Cloudflare's auto-trailing-slash): /x/index.html → 307 /x/
    if (url.pathname.endsWith('/index.html')) {
      res.writeHead(307, { ...headers, Location: url.pathname.slice(0, -'index.html'.length) + url.search }).end();
      return;
    }
    // Like production: /x.html → 307 /x, and /x serves x.html.
    if (url.pathname.endsWith('.html') && url.pathname !== '/404.html' && fs.existsSync(file)) {
      res.writeHead(307, { ...headers, Location: url.pathname.slice(0, -'.html'.length) + url.search }).end();
      return;
    }
    if (!fs.existsSync(file) && fs.existsSync(`${file}.html`)) file = `${file}.html`;
    if (fs.existsSync(file) && fs.statSync(file).isDirectory()) file = path.join(file, 'index.html');
    if (!fs.existsSync(file)) { res.writeHead(404, headers).end('not found'); return; }
    res.writeHead(200, { ...headers, 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
    if (file.endsWith('.html')) { res.end(withoutAnalytics(fs.readFileSync(file, 'utf8'))); return; }
    fs.createReadStream(file).pipe(res);
  });
  return new Promise((resolve) => server.listen(0, '127.0.0.1', () => resolve(server)));
}

