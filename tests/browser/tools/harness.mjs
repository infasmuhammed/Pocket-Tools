// Helpers for the per-tool functional tests (tests/browser/tools.mjs).
//
// Each test gets `h`, bound to one page with the tool open:
//   h.upload('#x-upload', [{ kind: 'image', w: 800, h: 600 }])   real files, made in the page
//   h.fill('#x', '42'), h.select('#x', 'png'), h.click('#x'), h.check('#x')
//   h.text('#x')                       visible text of an element
//   await h.download(() => h.click('#x-download'))   -> { name, type, size, image?, pdfPages?, zip? }
//   h.expect(cond, message)
//
// Downloads never touch the disk: anchor clicks and blob URLs are captured in
// the page, and the result is decoded there (image size, PDF page count,
// ZIP signature) so tests can check the real output.

// Runs in the page before any tool script.
export function pageInit() {
  const blobs = new Map();
  const original = URL.createObjectURL;
  URL.createObjectURL = (obj) => {
    const url = original.call(URL, obj);
    if (obj instanceof Blob) blobs.set(url, obj);
    return url;
  };
  URL.revokeObjectURL = () => {}; // keep blobs readable for the test
  window.__downloads = [];
  const record = (a) => {
    if (!a.hasAttribute('download')) return false;
    window.__downloads.push({ name: a.download || '', href: a.href, blob: blobs.get(a.href) || null });
    return true;
  };
  const click = HTMLAnchorElement.prototype.click;
  HTMLAnchorElement.prototype.click = function () { if (!record(this)) click.call(this); };
  document.addEventListener('click', (e) => {
    const a = e.target.closest?.('a[download]');
    if (a && record(a)) e.preventDefault();
  }, true);
  // Clipboard: record what tools copy (headless has no real clipboard permission).
  window.__copied = [];
  try {
    Object.defineProperty(navigator, 'clipboard', {
      configurable: true,
      value: {
        writeText: async (t) => { window.__copied.push(String(t)); },
        readText: async () => window.__copied.at(-1) || '',
        write: async () => { window.__copied.push('[blob]'); },
      },
    });
  } catch {}
  // Keep share sheets out of the way so tools fall back to a download.
  try { Object.defineProperty(navigator, 'canShare', { configurable: true, value: () => false }); } catch {}

  window.__makeFile = async (spec) => {
    const kind = spec.kind || 'image';
    if (kind === 'image') {
      const w = spec.w || 800; const h = spec.h || 600;
      const c = document.createElement('canvas'); c.width = w; c.height = h;
      const g = c.getContext('2d');
      const grad = g.createLinearGradient(0, 0, w, h);
      grad.addColorStop(0, spec.from || '#d77855'); grad.addColorStop(1, spec.to || '#2b5797');
      g.fillStyle = spec.fill || grad; g.fillRect(0, 0, w, h);
      if (spec.ink !== false) {
        g.fillStyle = spec.ink || '#111'; g.font = `${Math.round(h / 8)}px sans-serif`;
        g.fillText(spec.label || 'Pocket 123', w * 0.1, h * 0.5);
        g.fillRect(w * 0.1, h * 0.6, w * 0.6, Math.max(2, h * 0.02));
      }
      const type = spec.type || 'image/png';
      const blob = await new Promise((r) => c.toBlob(r, type, 0.92));
      const ext = type.split('/')[1].replace('jpeg', 'jpg');
      return new File([blob], spec.name || `photo-${w}x${h}.${ext}`, { type, lastModified: 1700000000000 });
    }
    if (kind === 'pdf') {
      const { loadPdfLib } = await import(new URL('/apps/everyday/js/core/lazy.js', location.href).href);
      const PDFLib = await loadPdfLib();
      const doc = await PDFLib.PDFDocument.create();
      const font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
      for (let i = 1; i <= (spec.pages || 1); i += 1) {
        const page = doc.addPage(spec.size || [300, 400]);
        page.drawText(`${spec.label || 'Page'} ${i}`, { x: 40, y: 200, size: 20, font });
        if (spec.photo) {
          // A noisy full-page photo, stored as PNG: big, and very compressible as a JPEG page.
          const [pw, ph] = spec.size || [300, 400];
          const c = document.createElement('canvas'); c.width = pw * 3; c.height = ph * 3;
          const g = c.getContext('2d');
          const img = g.createImageData(c.width, c.height);
          for (let p = 0; p < img.data.length; p += 4) {
            const v = (p / 4) % c.width;
            img.data[p] = (v * 7 + i * 40) % 256; img.data[p + 1] = (Math.random() * 60 + 90) | 0; img.data[p + 2] = (v * 3) % 256; img.data[p + 3] = 255;
          }
          g.putImageData(img, 0, 0);
          const png = await new Promise((r) => c.toBlob(r, 'image/png'));
          const embedded = await doc.embedPng(new Uint8Array(await png.arrayBuffer()));
          page.drawImage(embedded, { x: 0, y: 0, width: pw, height: ph, opacity: 0.6 });
          page.drawText(`${spec.label || 'Page'} ${i}`, { x: 40, y: 200, size: 20, font });
        }
      }
      if (spec.cjk) {
        // Chinese text in a non-embedded CID font with the predefined UniGB-UCS2-H
        // CMap: pdf.js can only read it with its character maps (lib/pdfjs/cmaps).
        const { PDFString, PDFHexString, pushGraphicsState, popGraphicsState, beginText, endText, setFontAndSize, moveText, showText } = PDFLib;
        const ctx = doc.context;
        const cid = ctx.register(ctx.obj({
          Type: 'Font', Subtype: 'CIDFontType0', BaseFont: 'STSong-Light',
          CIDSystemInfo: { Registry: PDFString.of('Adobe'), Ordering: PDFString.of('GB1'), Supplement: 2 },
          FontDescriptor: ctx.register(ctx.obj({ Type: 'FontDescriptor', FontName: 'STSong-Light', Flags: 6, FontBBox: [-25, -254, 1000, 880], ItalicAngle: 0, Ascent: 880, Descent: -120, CapHeight: 880, StemV: 93 })),
        }));
        const type0 = ctx.register(ctx.obj({ Type: 'Font', Subtype: 'Type0', BaseFont: 'STSong-Light', Encoding: 'UniGB-UCS2-H', DescendantFonts: [cid] }));
        for (const page of doc.getPages()) {
          const key = page.node.newFontDictionary('CJK', type0);
          page.pushOperators(pushGraphicsState(), beginText(), setFontAndSize(key, 32), moveText(40, 120), showText(PDFHexString.of('4E2D65876D4B8BD5')), endText(), popGraphicsState());
        }
      }
      const bytes = await doc.save();
      return new File([bytes], spec.name || `${spec.label || 'doc'}.pdf`, { type: 'application/pdf' });
    }
    if (kind === 'text') return new File([spec.text || 'hello'], spec.name || 'file.txt', { type: spec.type || 'text/plain' });
    if (kind === 'bytes') return new File([new Uint8Array(spec.size || 10)], spec.name || 'file.bin', { type: spec.type || 'application/octet-stream' });
    throw new Error(`unknown file kind ${kind}`);
  };

  window.__setFiles = async (selector, specs) => {
    const input = document.querySelector(selector);
    if (!input) throw new Error(`no file input ${selector}`);
    const dt = new DataTransfer();
    for (const spec of specs) dt.items.add(await window.__makeFile(spec));
    input.files = dt.files;
    input.dispatchEvent(new Event('input', { bubbles: true }));
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  // Feed a file the tool just downloaded back into a file input (e.g. protect → unlock).
  window.__setFilesFromDownload = async (selector, index = -1, name) => {
    const d = window.__downloads.at(index);
    const blob = d.blob || await (await fetch(d.href)).blob();
    const input = document.querySelector(selector);
    const dt = new DataTransfer();
    dt.items.add(new File([blob], name || d.name || 'file', { type: blob.type }));
    input.files = dt.files;
    input.dispatchEvent(new Event('change', { bubbles: true }));
  };

  window.__describe = async (d) => {
    let blob = d.blob;
    if (!blob && d.href) { try { blob = await (await fetch(d.href)).blob(); } catch {} }
    const out = { name: d.name, type: blob?.type || '', size: blob?.size || 0 };
    if (!blob) return out;
    const head = new Uint8Array(await blob.slice(0, 8).arrayBuffer());
    const sig = String.fromCharCode(...head);
    if (sig.startsWith('PK')) out.zip = true;
    if (sig.startsWith('%PDF')) {
      out.pdf = true;
      const raw = new TextDecoder('latin1').decode(new Uint8Array(await blob.arrayBuffer()));
      out.pdfEncrypted = /\/Encrypt\b/.test(raw);
      try {
        const { loadPdfLib } = await import(new URL('/apps/everyday/js/core/lazy.js', location.href).href);
        if (!window.PDFLib && !location.pathname.startsWith('/apps/everyday/')) {
          // Other apps don't have pdf-lib, so read their PDFs with Pocket Everyday's copy.
          await new Promise((resolve, reject) => document.head.append(Object.assign(document.createElement('script'), { src: '/apps/everyday/lib/pdf-lib.min.js', onload: resolve, onerror: reject })));
        }
        const PDFLib = await loadPdfLib();
        const doc = await PDFLib.PDFDocument.load(await blob.arrayBuffer(), { ignoreEncryption: true });
        out.pdfPages = doc.getPageCount();
        out.pdfSizes = doc.getPages().map((p) => { const s = p.getSize(); return [Math.round(s.width), Math.round(s.height)]; });
        out.pdfRotations = doc.getPages().map((p) => p.getRotation().angle);
        if (!out.pdfEncrypted) {
          const { loadPdfJs } = await import(new URL('/apps/everyday/js/core/lazy.js', location.href).href);
          const lib = await loadPdfJs();
          const pdf = await lib.getDocument({ data: new Uint8Array(await blob.arrayBuffer()) }).promise;
          out.pdfText = [];
          for (let i = 1; i <= Math.min(pdf.numPages, 6); i += 1) {
            out.pdfText.push((await (await pdf.getPage(i)).getTextContent()).items.map((t) => t.str).join(' ').replace(/\s+/g, ' ').trim());
          }
        }
      } catch (err) { if (!out.pdfEncrypted) out.pdfError = err.message; }
    }
    if (/^image\//.test(blob.type) || head[0] === 0x89 || (head[0] === 0xff && head[1] === 0xd8)) {
      try {
        const bmp = await createImageBitmap(blob);
        out.image = { w: bmp.width, h: bmp.height };
        const c = new OffscreenCanvas(Math.min(64, bmp.width), Math.min(64, bmp.height));
        const g = c.getContext('2d'); g.drawImage(bmp, 0, 0, c.width, c.height);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        let gray = true; let alpha = false;
        for (let i = 0; i < px.length; i += 4) {
          if (Math.abs(px[i] - px[i + 1]) > 12 || Math.abs(px[i + 1] - px[i + 2]) > 12) gray = false;
          if (px[i + 3] < 250) alpha = true;
        }
        out.image.gray = gray; out.image.alpha = alpha;
      } catch (err) { out.imageError = err.message; }
    }
    if (/json|text|csv|xml|html|css|svg/.test(blob.type) || /\.(json|txt|csv|xml|html|css|svg|md|ics)$/i.test(d.name)) {
      out.text = (await blob.text()).slice(0, 4000);
    }
    return out;
  };
}

export function makeHarness(page, { fail }) {
  const root = '#tool-container';
  const q = (sel) => page.locator(sel.startsWith('#') || sel.startsWith('.') || sel.startsWith('[') ? sel : sel).first();
  const h = {
    page,
    expect(cond, msg) { if (!cond) fail(msg); return cond; },
    async upload(sel, specs) { await page.evaluate(([s, sp]) => window.__setFiles(s, sp), [sel, specs]); await page.waitForTimeout(400); },
    async fill(sel, value) { await q(sel).fill(String(value)); await q(sel).dispatchEvent('change'); await page.waitForTimeout(120); },
    async type(sel, value) { await q(sel).click(); await page.keyboard.type(String(value)); await page.waitForTimeout(120); },
    async select(sel, value) { await q(sel).selectOption(value); await page.waitForTimeout(150); },
    async check(sel, on = true) { await q(sel).setChecked(on, { force: true }); await page.waitForTimeout(120); },
    async setRange(sel, value) {
      await page.evaluate(([s, v]) => { const el = document.querySelector(s); el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); }, [sel, String(value)]);
      await page.waitForTimeout(150);
    },
    async openAll() { await page.evaluate(() => document.querySelectorAll('#tool-container details').forEach((d) => { d.open = true; })); await page.waitForTimeout(150); },
    async click(sel, opts = {}) { await q(sel).click({ timeout: 5000, ...opts }); await page.waitForTimeout(opts.wait ?? 200); },
    async clickText(text, scope = root) { await page.locator(`${scope} :is(button,a,[role=button],label)`, { hasText: text }).first().click({ timeout: 5000 }); await page.waitForTimeout(200); },
    async text(sel) { return (await q(sel).innerText({ timeout: 5000 })).trim(); },
    async value(sel) { return q(sel).inputValue({ timeout: 5000 }); },
    async visible(sel) { return q(sel).isVisible(); },
    async count(sel) { return page.locator(sel).count(); },
    async waitFor(fn, arg, { timeout = 8000, what = 'condition' } = {}) {
      try { await page.waitForFunction(fn, arg, { timeout }); } catch { fail(`timed out waiting for ${what}`); return false; }
      return true;
    },
    async waitText(sel, re, timeout = 8000) {
      const src = re.source; const flags = re.flags;
      return h.waitFor(([s, r, f]) => { const el = document.querySelector(s); return el && new RegExp(r, f).test(el.innerText || el.value || ''); }, [sel, src, flags], { timeout, what: `${sel} to match ${re}` });
    },
    async copied() { return page.evaluate(() => window.__copied.slice()); },
    // Run an action and return the first new download, decoded.
    async download(action, { timeout = 15000, count = 1 } = {}) {
      const before = await page.evaluate(() => window.__downloads.length);
      await action();
      try {
        await page.waitForFunction(([b, n]) => window.__downloads.length >= b + n, [before, count], { timeout });
      } catch { fail('no download happened'); return null; }
      await page.waitForTimeout(150);
      const all = await page.evaluate(async (b) => Promise.all(window.__downloads.slice(b).map((d) => window.__describe(d))), before);
      return count === 1 ? all[0] : all;
    },
    async uploadDownload(sel, index = -1, name) { await page.evaluate(([s, i, n]) => window.__setFilesFromDownload(s, i, n), [sel, index, name]); await page.waitForTimeout(500); },
    async downloads() { return page.evaluate(() => window.__downloads.length); },
  };
  return h;
}
