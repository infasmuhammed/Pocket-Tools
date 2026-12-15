// Picks the browser engine for the browser tests.
//   BROWSER=webkit npm run test:tools     Safari's engine
//   BROWSER=firefox npm run test:tools    Firefox
// Default is Chromium. Locally, if Playwright's Chromium isn't installed, the
// installed Google Chrome is used instead.
import { chromium, firefox, webkit } from 'playwright';

export const BROWSER = (process.env.BROWSER || 'chromium').toLowerCase();
const engines = { chromium, firefox, webkit };

export async function launch() {
  const engine = engines[BROWSER];
  if (!engine) throw new Error(`Unknown BROWSER "${BROWSER}". Use chromium, webkit or firefox.`);
  let browser;
  try {
    browser = await engine.launch();
  } catch (err) {
    if (process.env.CI || BROWSER !== 'chromium') throw err;
    browser = await chromium.launch({ channel: 'chrome' });
  }
  return withoutAnalytics(browser);
}

// Pages load the Cloudflare Web Analytics beacon. Tests serve from a local
// address Cloudflare rejects (a console error) and must not count visits, so
// every context gets an empty script instead.
function withoutAnalytics(browser) {
  const newContext = browser.newContext.bind(browser);
  browser.newContext = async (...args) => {
    const context = await newContext(...args);
    await context.route(/^https:\/\/static\.cloudflareinsights\.com\//, (route) =>
      route.fulfill({ status: 200, contentType: 'text/javascript', body: '' }));
    return context;
  };
  return browser;
}

// Opens a page without depending on the load event alone: slow CI runners
// (WebKit on Linux especially) now and then miss it within 30s. Waits for the
// page structure, retries once, then gives fonts and images up to 15s more.
export async function openPage(page, url) {
  try {
    await page.goto(url, { waitUntil: 'domcontentloaded' });
  } catch {
    await page.goto(url, { waitUntil: 'domcontentloaded', timeout: 60000 });
  }
  await page.waitForLoadState('load', { timeout: 15000 }).catch(() => {
    // Not a failure on its own, but worth seeing if it keeps happening.
    console.warn(`\n[${BROWSER}] slow page: load event not fired after 15s: ${url}`);
  });
}
