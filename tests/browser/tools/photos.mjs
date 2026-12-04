// Set 1: Pocket Everyday → Photos (11 tools).
const big = { kind: 'image', w: 1600, h: 1200, type: 'image/png' };

export const tests = [
  {
    app: 'everyday', id: 'image-compressor', file: { sel: '#ic-upload' },
    async run(h) {
      await h.upload('#ic-upload', [big, { kind: 'image', w: 900, h: 900, type: 'image/jpeg', name: 'two.jpg' }]);
      await h.select('#ic-format', 'image/jpeg').catch(() => h.select('#ic-format', 'jpeg'));
      await h.click('#ic-process', { wait: 300 });
      await h.waitFor(() => !document.querySelector('#ic-download-all')?.disabled && document.querySelector('#ic-download-all')?.offsetParent, null, { timeout: 20000, what: 'compression to finish' });
      const zip = await h.download(() => h.click('#ic-download-all'), { timeout: 20000 });
      h.expect(zip && (zip.zip || zip.image), `download-all gave ${JSON.stringify(zip)}`);
    },
  },
  {
    app: 'everyday', id: 'format-converter', file: { sel: '#fc-upload' },
    async run(h) {
      await h.upload('#fc-upload', [big]);
      await h.select('#fc-format', { index: 0 });
      // Safari can't encode WebP/AVIF; the tool marks those "(unavailable)".
      const opts = await h.page.$$eval('#fc-format option', (o) => o.filter((x) => !x.disabled).map((x) => x.value));
      const target = opts.find((v) => /webp/.test(v)) || 'image/jpeg';
      const ext = target.split('/')[1];
      await h.select('#fc-format', target);
      await h.click('#fc-convert');
      await h.waitFor(() => !document.querySelector('#fc-download-all')?.disabled, null, { timeout: 20000, what: 'conversion' });
      const out = await h.download(() => h.click('#fc-download-all'), { timeout: 20000 });
      h.expect(out && (out.zip || (out.image && out.type.includes(ext))), `expected ${ext}, got ${JSON.stringify(out)}`);
      if (out?.image) h.expect(out.image.w === 1600 && out.image.h === 1200, `size changed: ${out.image.w}x${out.image.h}`);
    },
  },
  {
    app: 'everyday', id: 'bulk-renamer', file: { sel: '#br-upload' },
    async run(h) {
      await h.upload('#br-upload', [{ kind: 'image', w: 200, h: 200, name: 'IMG_001.png' }, { kind: 'image', w: 200, h: 200, name: 'IMG_002.png' }, { kind: 'image', w: 200, h: 200, name: 'IMG_003.png' }]);
      await h.fill('#br-pattern', 'trip-{n}');
      await h.waitText('#br-list', /trip-0*1\.png/);
      const text = await h.text('#br-list');
      h.expect(/trip-0*3\.png/.test(text), `preview missing trip-003: ${text.slice(0, 200)}`);
      const out = await h.download(() => h.click('#br-download'), { timeout: 20000 });
      h.expect(out?.zip, `expected a ZIP, got ${JSON.stringify(out)}`);
    },
  },
  {
    app: 'everyday', id: 'social-resizer', file: { sel: '#sr-upload' },
    async run(h) {
      await h.upload('#sr-upload', [big]);
      await h.openAll();
      await h.check('#sr-custom-enabled', true);
      await h.fill('#sr-custom-width', 1080);
      await h.fill('#sr-custom-height', 1350);
      const out = await h.download(() => h.click('#sr-download'), { timeout: 20000 });
      h.expect(out?.image?.w === 1080 && out?.image?.h === 1350, `expected 1080x1350, got ${JSON.stringify(out?.image || out)}`);
    },
  },
  {
    app: 'everyday', id: 'ratio-cropper', file: { sel: '#rc-upload' },
    async run(h) {
      await h.upload('#rc-upload', [big]);
      await h.openAll();
      await h.fill('#rc-custom-w', 1);
      await h.fill('#rc-custom-h', 1);
      await h.click('#rc-apply-custom');
      const out = await h.download(() => h.click('#rc-export-current'), { timeout: 20000 });
      h.expect(out?.image && Math.abs(out.image.w - out.image.h) <= 2, `expected a square crop, got ${JSON.stringify(out?.image || out)}`);
    },
  },
  {
    app: 'everyday', id: 'photo-pdf', file: { sel: '#pp-upload' },
    async run(h) {
      await h.upload('#pp-upload', [big, { kind: 'image', w: 600, h: 900, type: 'image/jpeg', name: 'b.jpg' }, { kind: 'image', w: 900, h: 600, name: 'c.png' }]);
      await h.waitText('#pp-list', /c\.png|3/);
      const out = await h.download(() => h.click('#pp-generate'), { timeout: 30000 });
      h.expect(out?.pdfPages === 3, `expected a 3-page PDF, got ${JSON.stringify(out)}`);
    },
  },
  {
    app: 'everyday', id: 'color-picker', file: { sel: '#cp-upload' },
    async run(h) {
      await h.upload('#cp-upload', [{ kind: 'image', w: 400, h: 300, fill: '#3366cc', ink: false }]);
      await h.page.locator('#cp-canvas').click({ position: { x: 50, y: 50 } });
      await h.page.waitForTimeout(300);
      await h.click('#cp-copy-hex');
      const copied = (await h.copied()).join(' ');
      h.expect(/#?3366cc/i.test(copied), `expected #3366CC copied, got "${copied}"`);
    },
  },
  {
    app: 'everyday', id: 'watermark', file: { sel: '#wm-upload' },
    async run(h) {
      await h.upload('#wm-upload', [big]);
      await h.fill('#wm-text', '© Pocket Test');
      const out = await h.download(() => h.click('#wm-export-current'), { timeout: 20000 });
      h.expect(out?.image?.w === 1600 && out?.image?.h === 1200, `expected 1600x1200 image, got ${JSON.stringify(out?.image || out)}`);
    },
  },
  {
    app: 'everyday', id: 'black-and-white', file: { sel: '#bw-upload' },
    async run(h) {
      await h.upload('#bw-upload', [big]);
      await h.click('#bw-preset-document');
      const out = await h.download(() => h.click('#bw-download'), { timeout: 20000 });
      h.expect(out?.image?.gray, `expected a grayscale image, got ${JSON.stringify(out?.image || out)}`);
    },
  },
  {
    app: 'everyday', id: 'receipt-enhancer', file: { sel: '#re-upload' },
    async run(h) {
      await h.upload('#re-upload', [{ kind: 'image', w: 900, h: 1400, from: '#e8e2d0', to: '#bdb7a6', ink: '#222', label: 'TOTAL 42.00' }]);
      await h.page.waitForTimeout(800);
      if (await h.visible('#re-accept-crop')) await h.click('#re-accept-crop');
      const img = await h.download(() => h.click('#re-download-current'), { timeout: 20000 });
      h.expect(img?.image, `expected an image, got ${JSON.stringify(img)}`);
      const pdf = await h.download(() => h.click('#re-download-pdf'), { timeout: 20000 });
      h.expect(pdf?.pdfPages === 1, `expected a 1-page PDF, got ${JSON.stringify(pdf)}`);
    },
  },
  {
    app: 'everyday', id: 'signature-png', file: { sel: '#sig-file-input' },
    async run(h) {
      const box = await h.page.locator('#sig-draw-canvas').boundingBox();
      await h.page.mouse.move(box.x + 30, box.y + box.height / 2);
      await h.page.mouse.down();
      for (let i = 1; i <= 20; i += 1) await h.page.mouse.move(box.x + 30 + i * (box.width - 60) / 20, box.y + box.height / 2 + Math.sin(i / 2) * 30);
      await h.page.mouse.up();
      await h.page.waitForTimeout(400);
      const out = await h.download(() => h.click('#sig-download'), { timeout: 15000 });
      h.expect(out?.image?.alpha && /png/.test(out.type), `expected a transparent PNG, got ${JSON.stringify(out)}`);
    },
  },
];
