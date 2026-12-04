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
  try {
    return await engine.launch();
  } catch (err) {
    if (process.env.CI || BROWSER !== 'chromium') throw err;
    return chromium.launch({ channel: 'chrome' });
  }
}
