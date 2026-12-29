// Set 2: Pocket Everyday → Documents (7 tools).
import fs from 'node:fs';

const sample = (name) => ({ name: 'payslip.pdf', mimeType: 'application/pdf', buffer: fs.readFileSync(new URL(`../../fixtures/pdf/${name}.pdf`, import.meta.url)) });
// One page with 60,000 lines on it.
const slowPdf = () => {
  const lines = `0.5 w\n${Array.from({ length: 60000 }, (_, i) => `${(i * 37) % 600} ${(i * 91) % 800} m ${(i * 53) % 600} ${(i * 17) % 800} l S`).join('\n')}`;
  const objects = ['<</Type/Catalog/Pages 2 0 R>>', '<</Type/Pages/Kids[3 0 R]/Count 1>>', '<</Type/Page/Parent 2 0 R/MediaBox[0 0 600 800]/Contents 4 0 R>>', `<</Length ${lines.length}>>stream\n${lines}\nendstream`];
  let file = '%PDF-1.4\n';
  const offsets = objects.map((object, i) => { const at = file.length; file += `${i + 1} 0 obj${object}endobj\n`; return at; });
  return Buffer.from(`${file}xref\n0 5\n0000000000 65535 f \n${offsets.map((at) => `${String(at).padStart(10, '0')} 00000 n \n`).join('')}trailer<</Size 5/Root 1 0 R>>\nstartxref\n${file.length}\n%%EOF`);
};
const pdf = (label, pages) => ({ kind: 'pdf', label, pages, name: `${label}.pdf` });

async function waitEnabled(h, sel, what, timeout = 15000) {
  return h.waitFor((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout, what });
}

export const tests = [
  {
    app: 'everyday', id: 'pdf-to-image', file: { sel: '#pti-upload', pdf: true },
    async run(h) {
      await h.upload('#pti-upload', [pdf('Shot', 3)]);
      await h.waitText('#pti-status', /3 pages/);
      // One page → one JPG at 150 DPI (300 × 400 pt page → 625 × 833 px).
      await h.fill('#pti-pages', '2');
      await waitEnabled(h, '#pti-generate', 'Convert button');
      const one = await h.download(() => h.click('#pti-generate'), { timeout: 30000 });
      h.expect(one?.image && /page-2\.jpg$/.test(one.name), `expected page-2 JPG, got ${JSON.stringify(one)}`);
      h.expect(Math.abs(one.image.w - 625) <= 2 && Math.abs(one.image.h - 833) <= 2, `wrong size ${one.image?.w}x${one.image?.h}`);
      // All pages as PNG → a ZIP.
      await h.fill('#pti-pages', '');
      await h.page.selectOption('#pti-format', 'image/png');
      await waitEnabled(h, '#pti-generate', 'Convert button');
      const zip = await h.download(() => h.click('#pti-generate'), { timeout: 30000 });
      h.expect(zip?.zip && /\.zip$/.test(zip.name), `expected a ZIP, got ${JSON.stringify(zip)}`);
      // Out-of-range page list: explains, does not download.
      const before = await h.downloads();
      await h.fill('#pti-pages', '7');
      await h.click('#pti-generate');
      await h.waitText('#pti-status', /not between 1 and 3/);
      h.expect((await h.downloads()) === before, 'an invalid page list still downloaded');
      // Chinese text in a CID font: pdf.js must fetch its character map, or the text is drawn blank.
      const warnings = [];
      const onConsole = (m) => { if (/cMapUrl|standardFontDataUrl/.test(m.text())) warnings.push(m.text()); };
      h.page.on('console', onConsole);
      await h.upload('#pti-upload', [{ ...pdf('Chinese', 1), cjk: true }]);
      await h.waitText('#pti-status', /1 page\b/);
      await h.fill('#pti-pages', '');
      await waitEnabled(h, '#pti-generate', 'Convert button');
      const cjk = await h.download(() => h.click('#pti-generate'), { timeout: 30000 });
      h.page.off('console', onConsole);
      h.expect(cjk?.image, `expected an image for the Chinese PDF, got ${JSON.stringify(cjk)}`);
      const cmap = await h.page.evaluate(() => fetch('/apps/everyday/lib/pdfjs/cmaps/UniGB-UCS2-H.bcmap').then((r) => r.ok && r.headers.get('content-length') !== '0'));
      h.expect(cmap, 'the UniGB-UCS2-H character map is not served');
      h.expect(warnings.length === 0, `pdf.js could not read the font: ${warnings[0]}`);
    },
  },
  {
    app: 'everyday', id: 'compress-pdf', file: { sel: '#cp-upload', pdf: true },
    async run(h) {
      await h.upload('#cp-upload', [{ ...pdf('Scan', 3), photo: true }]);
      await h.waitText('#cp-status', /is ready/);
      await h.page.selectOption('#cp-level', 'strong');
      await waitEnabled(h, '#cp-generate', 'Compress button');
      const out = await h.download(() => h.click('#cp-generate'), { timeout: 60000 });
      if (!out) throw new Error(`no compressed PDF; tool said: ${await h.page.locator('#cp-status').textContent()} / ${await h.page.locator('#cp-result-summary').textContent()}`);
      h.expect(out?.pdfPages === 3, `expected 3 pages, got ${JSON.stringify(out?.pdfPages)}`);
      h.expect(JSON.stringify(out.pdfSizes) === JSON.stringify([[300, 400], [300, 400], [300, 400]]), `page sizes changed: ${JSON.stringify(out.pdfSizes)}`);
      await h.waitText('#cp-result-summary', /% smaller/);
      // Keep text on a tiny text-only PDF: either smaller, or an honest "not smaller" with no download.
      await h.upload('#cp-upload', [pdf('Words', 1)]);
      await h.page.selectOption('#cp-level', 'lossless');
      await waitEnabled(h, '#cp-generate', 'Compress button');
      await h.click('#cp-generate');
      await h.waitText('#cp-result-summary', /% smaller|not smaller/, 30000);
    },
  },
  {
    app: 'everyday', id: 'merge-pdf', file: { sel: '#mp-upload', pdf: true },
    // The tool logs why pdf-lib refused the PDF with limits.
    allowConsole: [/is encrypted/, /: Error$/],
    async run(h) {
      await h.upload('#mp-upload', [pdf('Alpha', 2), pdf('Beta', 3), pdf('Gamma', 1)]);
      await h.waitText('#tool-container', /3 PDFs added/);
      await waitEnabled(h, '#mp-merge', 'Merge button');
      const out = await h.download(() => h.click('#mp-merge'), { timeout: 30000 });
      h.expect(out?.pdfPages === 6, `expected 6 pages, got ${JSON.stringify(out?.pdfPages)}`);
      h.expect(out?.pdfText?.[0] === 'Alpha 1' && out?.pdfText?.[2] === 'Beta 1' && out?.pdfText?.[5] === 'Gamma 1', `pages out of order: ${JSON.stringify(out?.pdfText)}`);
      // Opens without a password, but may not be changed: says so, and how to unlock it.
      await h.page.locator('#mp-upload').setInputFiles([sample('limits-only'), sample('limits-only')]);
      await h.waitText('body', /opens without a password, but whoever made it has blocked changes/);
    },
  },
  {
    app: 'everyday', id: 'split-pdf', file: { sel: '#sp-upload', pdf: true },
    async run(h) {
      await h.upload('#sp-upload', [pdf('Page', 6)]);
      await h.page.locator('input[name="sp-method"][value="range"]').check({ force: true });
      await h.fill('#sp-range', '2-4');
      await waitEnabled(h, '#sp-generate', 'Split button');
      const out = await h.download(() => h.click('#sp-generate'), { timeout: 30000 });
      h.expect(out?.pdfPages === 3, `expected 3 pages, got ${JSON.stringify(out?.pdfPages)}`);
      h.expect(out?.pdfText?.[0] === 'Page 2' && out?.pdfText?.[2] === 'Page 4', `wrong pages: ${JSON.stringify(out?.pdfText)}`);
      // One page, and a range written with a long dash.
      for (const [range, count] of [['3', 1], ['2–3', 2]]) {
        await h.fill('#sp-range', range);
        const some = await h.download(() => h.click('#sp-generate'), { timeout: 30000 });
        h.expect(some?.pdfPages === count, `"${range}" should give ${count} page(s), got ${JSON.stringify(some?.pdfPages)}`);
      }
      // Invalid range: must not download, must explain.
      const before = await h.downloads();
      await h.fill('#sp-range', '9-12');
      await h.click('#sp-generate').catch(() => {});
      await h.page.waitForTimeout(800);
      h.expect((await h.downloads()) === before, 'an out-of-range split still downloaded a file');
    },
  },
  {
    app: 'everyday', id: 'protect-pdf', file: { sel: '#ppr-upload', pdf: true },
    async run(h) {
      await h.upload('#ppr-upload', [pdf('Secret', 2)]);
      await h.fill('#ppr-pass', 'Tr0ub4dor&3');
      await h.fill('#ppr-confirm', 'Tr0ub4dor&3');
      await waitEnabled(h, '#ppr-generate', 'Protect button', 30000);
      const out = await h.download(() => h.click('#ppr-generate'), { timeout: 60000 });
      h.expect(out?.pdf && out.pdfEncrypted, `expected an encrypted PDF, got ${JSON.stringify(out)}`);
    },
  },
  {
    app: 'everyday', id: 'page-numbers', file: { sel: '#pn-upload', pdf: true },
    async run(h) {
      await h.upload('#pn-upload', [pdf('Body', 4)]);
      await h.fill('#pn-start', 5);
      await waitEnabled(h, '#pn-generate', 'Add Page Numbers button');
      const out = await h.download(() => h.click('#pn-generate'), { timeout: 30000 });
      h.expect(out?.pdfPages === 4, `expected 4 pages, got ${out?.pdfPages}`);
      h.expect(/\b5\b/.test(out?.pdfText?.[0] || '') && /\b8\b/.test(out?.pdfText?.[3] || ''), `numbers 5..8 not found: ${JSON.stringify(out?.pdfText)}`);
      // A page that is slow to draw, with settings changed while it is being drawn.
      // PDF.js logs an error when two previews share a canvas, which fails this test.
      await h.page.locator('#pn-upload').setInputFiles({ name: 'slow.pdf', mimeType: 'application/pdf', buffer: slowPdf() });
      await h.waitText('#pn-preview-status', /preview: "/, 20000);
      await h.page.evaluate(async () => {
        const start = document.querySelector('#pn-start');
        for (let i = 0; i < 24; i += 1) {
          start.value = 100 + i;
          start.dispatchEvent(new Event('input', { bubbles: true }));
          await new Promise((resolve) => setTimeout(resolve, 20 + i * 6));
        }
      });
      await h.waitText('#pn-preview-status', /123/, 20000);
      h.expect(await h.visible('#pn-preview'), 'quick changes lost the preview');
    },
  },
  {
    app: 'everyday', id: 'rotate-pdf', file: { sel: '#rp-upload', pdf: true },
    async run(h) {
      await h.upload('#rp-upload', [pdf('Turn', 3)]);
      await waitEnabled(h, '#rp-rotate-right', 'rotate buttons');
      await h.click('#rp-rotate-right');
      await waitEnabled(h, '#rp-download', 'Download button');
      const out = await h.download(() => h.click('#rp-download'), { timeout: 30000 });
      h.expect(out?.pdfPages === 3 && out.pdfRotations.every((r) => r === 90), `expected 3 pages at 90°, got ${JSON.stringify(out?.pdfRotations)}`);
    },
  },
  {
    app: 'everyday', id: 'unprotect-pdf', file: { sel: '#up-upload', pdf: true },
    allowConsole: [/invalid password|Incorrect password/],
    async run(h) {
      // Make a locked PDF with Password Protect PDF, then unlock it here.
      await h.page.goto(h.page.url().replace('unprotect-pdf', 'protect-pdf'));
      await h.page.locator('#ppr-upload').waitFor({ state: 'attached' });
      await h.upload('#ppr-upload', [pdf('Locked', 2)]);
      await h.fill('#ppr-pass', 'open-sesame-42');
      await h.fill('#ppr-confirm', 'open-sesame-42');
      await waitEnabled(h, '#ppr-generate', 'Protect button', 30000);
      const locked = await h.download(() => h.click('#ppr-generate'), { timeout: 60000 });
      if (!h.expect(locked?.pdfEncrypted, 'could not make a locked PDF to test with')) return;
      await h.page.evaluate(() => { location.hash = '#/tool/unprotect-pdf'; });
      await h.page.locator('#up-upload').waitFor({ state: 'attached' });
      await h.uploadDownload('#up-upload', -1, 'locked.pdf');
      // Wrong password first: no file, a message.
      await h.fill('#up-pass', 'wrong-password');
      await waitEnabled(h, '#up-generate', 'Unlock button', 30000);
      const before = await h.downloads();
      await h.click('#up-generate');
      await h.page.waitForTimeout(3000);
      h.expect((await h.downloads()) === before, 'a wrong password still produced a file');
      h.expect(/password did not open/i.test(await h.text('#up-validation')), 'wrong password: no message shown');
      await h.fill('#up-pass', 'open-sesame-42');
      const out = await h.download(() => h.click('#up-generate'), { timeout: 60000 });
      h.expect(out?.pdfPages === 2 && !out.pdfEncrypted && out.pdfText?.[0] === 'Locked 1', `expected an unlocked 2-page PDF, got ${JSON.stringify(out)}`);
      // Locked PDFs as payroll and bank programs write them, each with a small
      // fault that PDF viewers ignore. The right password must open them all.
      const unlocks = async (name, password, spec = sample(name)) => {
        await h.page.locator('#up-upload').setInputFiles(spec);
        await h.waitText('#up-status', /selected/);
        await h.fill('#up-pass', password);
        await waitEnabled(h, '#up-generate', 'Unlock button', 30000);
        const file = await h.download(() => h.click('#up-generate'), { timeout: 30000 });
        h.expect(file?.pdfPages === 2 && !file.pdfEncrypted && file.pdfText?.join() === 'Sample payslip 1,Sample payslip 2', `${name}: not unlocked: ${JSON.stringify(file)} / ${await h.text('#up-validation')}`);
      };
      for (const name of ['locked-fault', 'locked-extra-data', 'locked-index', 'locked-pointer', 'locked-cut-short', 'locked-rc4']) await unlocks(name, 'payslip-2026');
      await unlocks('locked-accent', 'Gehälter26');
      await unlocks('locked-rc4', ' payslip-2026 ');
      await unlocks('locked-rc4', 'owner-2026');
      // Phones may pass on a PDF without its name ending or type.
      await unlocks('no type', 'payslip-2026', { ...sample('locked-fault'), name: 'payslip', mimeType: 'application/octet-stream' });
      // What is wrong is said plainly, and nothing is downloaded.
      const refuses = async (name, password, message) => {
        const count = await h.downloads();
        await h.page.locator('#up-upload').setInputFiles(sample(name));
        await h.waitText('#up-status', /selected/);
        await h.fill('#up-pass', password);
        await h.click('#up-generate');
        await h.waitText('#up-validation', message);
        h.expect((await h.downloads()) === count, `${name}: a file was downloaded`);
      };
      for (const name of ['locked-fault', 'locked-index', 'locked-pointer']) await refuses(name, 'not-this-one', /password did not open/);
      await refuses('limits-only', 'not-this-one', /already opens without a password/);
      // The other PDF tools name the real problem too.
      await h.page.evaluate(() => { location.hash = '#/tool/rotate-pdf'; });
      await h.page.locator('#rp-upload').waitFor({ state: 'attached' });
      await h.page.locator('#rp-upload').setInputFiles(sample('locked-rc4'));
      await h.waitText('#tool-container', /password protected\. Remove the password first/);
      await h.page.evaluate(() => { location.hash = '#/tool/compress-pdf'; });
      await h.page.locator('#cp-upload').waitFor({ state: 'attached' });
      await h.page.locator('#cp-upload').setInputFiles(sample('locked-rc4'));
      await h.waitText('#cp-status', /is ready/);
      await h.page.selectOption('#cp-level', 'lossless');
      await h.click('#cp-generate');
      await h.waitText('#cp-status', /password protected/);
    },
  },
  {
    app: 'everyday', id: 'id-masker', file: { sel: '#idm-upload' },
    async run(h) {
      await h.upload('#idm-upload', [{ kind: 'image', w: 1200, h: 760, from: '#f3f3f3', to: '#dcdcdc', label: 'ID 1234 5678 9012' }]);
      await h.page.waitForTimeout(600);
      await h.page.locator('#idm-editor-canvas').scrollIntoViewIfNeeded();
      const box = await h.page.locator('#idm-editor-canvas').boundingBox();
      await h.page.mouse.move(box.x + box.width * 0.1, box.y + box.height * 0.4);
      await h.page.mouse.down();
      await h.page.mouse.move(box.x + box.width * 0.6, box.y + box.height * 0.55, { steps: 8 });
      await h.page.mouse.up();
      await waitEnabled(h, '#idm-download', 'Download button');
      const out = await h.download(() => h.click('#idm-download'), { timeout: 20000 });
      h.expect(out?.image?.w === 1200 && out?.image?.h === 760, `expected a 1200x760 image, got ${JSON.stringify(out?.image || out)}`);
    },
  },
];
