// Set 4: Pocket Everyday → Utilities, Time, Fun and Security (8 tools).
const flat = (t) => t.replace(/\s+/g, ' ');

export const tests = [
  {
    app: 'everyday', id: 'unit-converter',
    async run(h) {
      await h.page.locator('#uc-category-grid button[data-category="temperature"]').click();
      await h.page.waitForTimeout(200);
      await h.select('#uc-from', { label: await h.page.$eval('#uc-from', (s) => [...s.options].find((o) => /celsius/i.test(o.text))?.text) });
      await h.select('#uc-to', { label: await h.page.$eval('#uc-to', (s) => [...s.options].find((o) => /fahrenheit/i.test(o.text))?.text) });
      await h.fill('#uc-value', 37);
      await h.page.waitForTimeout(250);
      h.expect(/98\.6/.test(await h.text('#uc-result')), `37 °C should be 98.6 °F: ${await h.text('#uc-result')}`);
      await h.page.locator('#uc-category-grid button[data-category="length"]').click();
      await h.select('#uc-from', { label: await h.page.$eval('#uc-from', (s) => [...s.options].find((o) => /^kilomet/i.test(o.text))?.text) });
      await h.select('#uc-to', { label: await h.page.$eval('#uc-to', (s) => [...s.options].find((o) => /^mile/i.test(o.text))?.text) });
      await h.fill('#uc-value', 10);
      await h.page.waitForTimeout(250);
      h.expect(/6\.21/.test(await h.text('#uc-result')), `10 km should be 6.21 mi: ${await h.text('#uc-result')}`);
    },
  },
  {
    app: 'everyday', id: 'qr-generator', empty: '#btn-qr-generate',
    async run(h) {
      await h.page.locator('#qr-type-grid button', { hasText: /wi-?fi/i }).first().click();
      await h.fill('#qr-wifi-name', 'Home Net');
      await h.fill('#qr-wifi-password', 'p@ss;word');
      await h.click('#btn-qr-generate');
      await h.page.waitForTimeout(400);
      const payload = await h.value('#qr-payload-preview');
      h.expect(/^WIFI:/.test(payload) && /S:Home Net;/.test(payload) && /P:p@ss\\;word;/.test(payload), `Wi-Fi payload wrong (special characters must be escaped): ${payload}`);
      const out = await h.download(() => h.click('#btn-qr-download'));
      h.expect(out?.image && out.image.w === out.image.h && out.image.w >= 200, `expected a square QR image, got ${JSON.stringify(out?.image || out)}`);
      await h.page.locator('#qr-type-grid button', { hasText: /^text/i }).first().click();
      await h.fill('#qr-text', 'Party 🎉🎂 at 7, नमस्ते');
      await h.click('#btn-qr-generate');
      await h.page.waitForTimeout(300);
      h.expect(await h.value('#qr-payload-preview') === 'Party 🎉🎂 at 7, नमस्ते', 'no QR code for text with emoji');
    },
  },
  {
    app: 'everyday', id: 'pomodoro', empty: false,
    async run(h) {
      const clock = () => h.page.evaluate(() => (document.querySelector('#tool-container').innerText.match(/\b\d{1,2}:\d{2}\b/) || [''])[0]);
      h.expect(await clock() === '25:00', `should start at 25:00, shows ${await clock()}`);
      await h.page.evaluate(() => { const Real = window.AudioContext; window.__sounds = 0; window.AudioContext = class extends Real { constructor(...a) { super(...a); window.__sounds += 1; } }; });
      await h.click('#btn-pomo-start');
      await h.page.waitForTimeout(2300);
      const running = await clock();
      h.expect(/^24:5[6-9]$/.test(running), `after ~2s should show 24:57-24:59, shows ${running}`);
      await h.click('#btn-pomo-pause');
      const paused = await clock();
      await h.page.waitForTimeout(1200);
      h.expect(await clock() === paused, 'timer kept running after Pause');
      await h.click('#btn-pomo-reset');
      h.expect(await clock() === '25:00', `Reset should go back to 25:00, shows ${await clock()}`);
      // Safari only plays a sound that was set up by a press, so Start must do it.
      h.expect(await h.page.evaluate(() => window.__sounds), 'Start did not set up the sound');
    },
  },
  {
    app: 'everyday', id: 'days-between',
    async run(h) {
      await h.fill('#db-start', '2026-01-01');
      await h.fill('#db-end', '2026-12-31');
      await h.click('#db-calculate');
      h.expect(/\b364\b/.test(await h.text('#db-days')), `1 Jan → 31 Dec 2026 is 364 days: ${await h.text('#db-days')}`);
      await h.openAll();
      h.expect(/\b260\b/.test(await h.text('#db-business-days')), `after 1 Jan up to 31 Dec 2026 has 260 weekdays: ${await h.text('#db-business-days')}`);
      await h.check('#db-include-start', true);
      await h.click('#db-calculate');
      h.expect(/\b365\b/.test(await h.text('#db-days')) && /\b261\b/.test(await h.text('#db-business-days')), `including 1 Jan: 365 days, 261 weekdays: ${await h.text('#db-days')} / ${await h.text('#db-business-days')}`);
      await h.check('#db-include-start', false);
      await h.fill('#db-start', '2024-02-28');
      await h.fill('#db-end', '2024-03-01');
      await h.click('#db-calculate');
      h.expect(/^2\b/.test(await h.text('#db-days')), `28 Feb → 1 Mar 2024 (leap year) is 2 days: ${await h.text('#db-days')}`);
    },
  },
  {
    app: 'everyday', id: 'timezone',
    async run(h) {
      await h.select('#tz-zone-a', 'Asia/Kolkata');
      await h.select('#tz-zone-b', 'America/New_York');
      await h.fill('#tz-meeting-date', '2026-12-03');
      await h.fill('#tz-meeting-time', '20:00');
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#tz-converted-time'));
      h.expect(/9:30|09:30/.test(t), `20:00 in Kolkata (3 Dec) is 9:30 in New York: ${t}`);
      await h.fill('#tz-meeting-date', '2026-07-03');
      await h.page.waitForTimeout(300);
      const summer = flat(await h.text('#tz-converted-time'));
      h.expect(/10:30/.test(summer), `in July (daylight saving) it is 10:30 in New York: ${summer}`);
    },
  },
  {
    app: 'everyday', id: 'team-generator',
    async run(h) {
      const names = ['Asha', 'Ben', 'Chen', 'Dev', 'Ema', 'Farid', 'Gita', 'Hugo'];
      await h.openAll();
      await h.fill('#tg-paste-names', names.join('\n'));
      await h.click('#tg-add-pasted');
      await h.select('#tg-team-count', '2').catch(() => {});
      await h.click('#tg-generate');
      await h.page.waitForTimeout(400);
      const out = flat(await h.text('#tg-results'));
      const missing = names.filter((n) => (out.match(new RegExp(`\\b${n}\\b`, 'g')) || []).length !== 1);
      h.expect(!missing.length, `every person must appear in exactly one team; problems: ${missing.join(', ')} in "${out.slice(0, 300)}"`);
    },
  },
  {
    app: 'everyday', id: 'random-decision',
    async run(h) {
      const options = ['Pizza', 'Sushi', 'Tacos', 'Curry'];
      await h.openAll();
      await h.page.locator('#rd-mode-grid button[data-rd-mode="pick"]').click();
      await h.fill('#rd-input', options.join('\n'));
      await h.click('#btn-rd-generate');
      await h.page.waitForTimeout(2500);
      const result = flat(await h.text('#rd-primary-result'));
      h.expect(options.some((o) => result.includes(o)), `result should be one of the options: "${result}"`);
      await h.page.locator('#rd-mode-grid button[data-rd-mode="shuffle"]').click();
      await h.click('#btn-rd-generate');
      await h.page.waitForTimeout(2500);
      const list = flat(await h.text('#rd-result-card'));
      h.expect(options.every((o) => list.includes(o)), `shuffle should list all four options: "${list}"`);
    },
  },
  {
    app: 'everyday', id: 'password-generator',
    async run(h) {
      await h.fill('#pg-length', 24);
      await h.click('#btn-pg-generate');
      const pw = (await h.text('#pg-output')) || (await h.value('#pg-output').catch(() => ''));
      h.expect(pw.length === 24, `length 24 requested, got ${pw.length}: ${pw}`);
      h.expect(/[A-Z]/.test(pw) && /[a-z]/.test(pw) && /\d/.test(pw) && /[^A-Za-z0-9]/.test(pw), `should mix upper, lower, digits and symbols: ${pw}`);
      await h.click('#btn-pg-generate');
      const pw2 = (await h.text('#pg-output')) || (await h.value('#pg-output').catch(() => ''));
      h.expect(pw2 !== pw, 'two generations gave the same password');
      await h.check('#pg-passphrase-mode', true);
      await h.click('#btn-pg-generate');
      const phrase = (await h.text('#pg-output')) || (await h.value('#pg-output').catch(() => ''));
      h.expect(/^[a-z]+([^a-z\s][a-z]+){3,}/i.test(phrase), `passphrase should be words joined by a separator: ${phrase}`);
    },
  },
];
