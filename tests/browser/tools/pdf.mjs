// Set 2: Pocket Everyday → Documents (7 tools).
const pdf = (label, pages) => ({ kind: 'pdf', label, pages, name: `${label}.pdf` });

async function waitEnabled(h, sel, what, timeout = 15000) {
  return h.waitFor((s) => { const b = document.querySelector(s); return b && !b.disabled; }, sel, { timeout, what });
}

export const tests = [
  {
    app: 'everyday', id: 'merge-pdf', file: { sel: '#mp-upload', pdf: true },
    async run(h) {
      await h.upload('#mp-upload', [pdf('Alpha', 2), pdf('Beta', 3), pdf('Gamma', 1)]);
      await h.waitText('#tool-container', /3 PDFs added/);
      await waitEnabled(h, '#mp-merge', 'Merge button');
      const out = await h.download(() => h.click('#mp-merge'), { timeout: 30000 });
      h.expect(out?.pdfPages === 6, `expected 6 pages, got ${JSON.stringify(out?.pdfPages)}`);
      h.expect(out?.pdfText?.[0] === 'Alpha 1' && out?.pdfText?.[2] === 'Beta 1' && out?.pdfText?.[5] === 'Gamma 1', `pages out of order: ${JSON.stringify(out?.pdfText)}`);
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
      h.expect(/incorrect password|wrong password/i.test(await h.text('#tool-container')), 'wrong password: no message shown');
      await h.fill('#up-pass', 'open-sesame-42');
      const out = await h.download(() => h.click('#up-generate'), { timeout: 60000 });
      h.expect(out?.pdfPages === 2 && !out.pdfEncrypted && out.pdfText?.[0] === 'Locked 1', `expected an unlocked 2-page PDF, got ${JSON.stringify(out)}`);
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
