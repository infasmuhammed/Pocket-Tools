// Pocket Clean, in a real browser with real files (tests/fixtures/clean).
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { BROWSER } from '../launch.mjs';
import { docx, pdf, pptx, xlsx } from '../../fixtures/clean/documents.mjs';
import { movie, song } from '../../fixtures/clean/media.mjs';

const fixtures = path.join(path.dirname(fileURLToPath(import.meta.url)), '..', '..', 'fixtures', 'clean');
const file = (name) => ({ name, mimeType: { jpg: 'image/jpeg', tif: 'image/tiff' }[name.split('.').pop()] || `image/${name.split('.').pop()}`, buffer: fs.readFileSync(path.join(fixtures, name)) });
const add = async (h, sel, files) => { await h.page.locator(sel).setInputFiles(files); await h.page.waitForTimeout(300); };

// Draws the original and the last download, and compares every pixel.
const samePicture = (h, original) => h.page.evaluate(async (data) => {
  const pixels = async (blob) => {
    const bitmap = await createImageBitmap(blob);
    const canvas = new OffscreenCanvas(bitmap.width, bitmap.height);
    const g = canvas.getContext('2d');
    g.drawImage(bitmap, 0, 0);
    return `${bitmap.width}x${bitmap.height}:${g.getImageData(0, 0, bitmap.width, bitmap.height).data.join()}`;
  };
  const saved = window.__downloads.at(-1);
  const blob = saved.blob || await (await fetch(saved.href)).blob();
  return (await pixels(new Blob([new Uint8Array(data)], { type: blob.type }))) === (await pixels(blob));
}, [...original]);

export const tests = [
  {
    app: 'clean', id: 'metadata-viewer', file: { sel: '#mv-upload' },
    async run(h) {
      await add(h, '#mv-upload', [file('photo.jpg'), file('photo.heic'), { name: 'notes.pdf', mimeType: 'application/pdf', buffer: Buffer.from('%PDF-1.4') }]);
      await h.waitText('#mv-status', /hidden details found\s+in 2 pictures\. 1 file could not be read/);
      const text = await h.text('#mv-list');
      h.expect(/48\.858369, 2\.294481/.test(text) && /SecretCity/.test(text) && /SecretSerial/.test(text), `details missing: ${text.slice(0, 300)}`);
      h.expect(/not supported/.test(text), 'no message for the PDF');
      await h.click('#mv-list button');
      h.expect(/Location\n {2}GPS position: 48\.858369/.test((await h.copied()).at(-1) || ''), 'copied list');
      // One listener for both: Playwright only catches file pickers while someone
      // listens, and turning that off and on again can let a real one open in
      // Firefox, which then blocks every later one.
      let pickers = 0;
      h.page.on('filechooser', () => { pickers += 1; });
      for (const open of ['click', 'press']) {
        const before = pickers;
        await h.page.locator('#mv-drop')[open](open === 'press' ? 'Enter' : {});
        for (let i = 0; i < 80 && pickers === before; i += 1) await h.page.waitForTimeout(50);
        h.expect(pickers > before, `${open} on the upload box does not open the file picker`);
      }
      // The pictures go to Image Cleaner without choosing them again.
      await h.click('#mv-remove');
      await h.waitText('#ic-status', /hidden details found\s+in 2 pictures/);
    },
  },
  {
    app: 'clean', id: 'image-cleaner', file: { sel: '#ic-upload' },
    async run(h) {
      const canOpen = (name) => h.page.evaluate(async ([data, type]) => { try { await createImageBitmap(new Blob([new Uint8Array(data)], { type })); return true; } catch { return false; } }, [[...file(name).buffer], file(name).mimeType]);
      for (const name of ['photo.jpg', 'photo.png', 'photo.webp', 'anim.gif', 'photo.heic', 'photo.avif', 'photo.tif']) {
        await add(h, '#ic-upload', [file(name)]);
        await h.click('#ic-clean');
        await h.waitText('#ic-status', /1 picture cleaned and checked/);
        h.expect(/none left/.test(await h.text('.cl-summary')), `${name}: ${await h.text('.cl-summary')}`);
        const saved = await h.download(() => h.click('#ic-download'));
        const [base, ext] = name.split('.');
        h.expect(saved?.name === `${base}-clean.${ext}`, `file name: ${saved?.name}`);
        // Safari's engine ignores the original PNG's rotation while its XMP is there, and follows it
        // once the file is clean, so the two are drawn differently although the pixels are the same.
        if (!(BROWSER === 'webkit' && name === 'photo.png') && await canOpen(name)) h.expect(await samePicture(h, file(name).buffer), `${name}: the picture changed`);
        await h.click('#ic-clear');
      }
      // Several files with the same name become one ZIP. A bad file does not stop the others.
      await add(h, '#ic-upload', [file('photo.jpg'), file('photo.jpg'), { name: 'bad.png', mimeType: 'image/png', buffer: file('photo.png').buffer.subarray(0, 900) }]);
      await h.waitText('#ic-list', /damaged/);
      h.expect(/copyright owner/.test(await h.text('#ic-list')), 'no warning about copyright details');
      await h.click('#ic-clean');
      await h.waitText('#ic-status', /2 pictures cleaned/);
      const zip = await h.download(() => h.click('#ic-download'));
      h.expect(zip?.zip && zip.name === 'clean-pictures.zip', `ZIP: ${JSON.stringify(zip)}`);
      // Changing what to keep needs a new clean, and the choice is honoured.
      await h.openAll();
      await h.check('[value="credit"]');
      h.expect(await h.page.locator('#ic-download').isDisabled(), 'old result still offered');
      await h.click('#ic-clean');
      await h.waitText('#ic-status', /2 pictures cleaned/);
      h.expect(/2 details kept because you asked/.test(await h.text('#ic-list')), 'kept details not listed');
      await h.openAll();
    },
  },
  {
    app: 'clean', id: 'pdf-cleaner', file: { sel: '#pc-upload' },
    async run(h) {
      const upload = (name, data) => ({ name, mimeType: 'application/pdf', buffer: Buffer.from(data) });
      await add(h, '#pc-upload', [upload('report.pdf', pdf())]);
      await h.waitText('#pc-status', /hidden details found\s+in 1 PDF\. Answer the question above/);
      await h.openAll();
      const found = await h.text('#pc-list');
      h.expect(/SecretAuthor/.test(found) && /Earlier saved versions/.test(found) && /48\.858369/.test(found), `details missing: ${found.slice(0, 300)}`);
      // Nothing is cleaned before both questions are answered.
      await h.click('#pc-clean');
      await h.waitText('#pc-status', /One answer is needed first/);
      await h.check('[name="pc-comments"][value="names"]');
      await h.click('#pc-clean');
      await h.waitText('#pc-status', /One answer is needed first/);
      await h.check('[name="pc-attachments"][value="remove"]');
      await h.click('#pc-clean');
      await h.waitText('#pc-status', /1 PDF cleaned and checked/);
      const saved = await h.download(() => h.click('#pc-download'));
      h.expect(saved?.name === 'report-clean.pdf', `file name: ${saved?.name}`);
      // Two other PDF readers (pdf-lib and PDF.js) must agree about the pages.
      h.expect(saved.pdfPages === 2 && saved.pdfText?.join('|') === 'Visible page 1|Visible page 2', `pages: ${JSON.stringify([saved.pdfPages, saved.pdfText, saved.pdfError])}`);
      const text = await h.page.evaluate(async () => { const last = window.__downloads.at(-1); const blob = last.blob || await (await fetch(last.href)).blob(); return new TextDecoder('latin1').decode(await blob.arrayBuffer()); });
      h.expect(!/Secret|2026/.test(text) && /Visible page 1/.test(text) && /Visible comment/.test(text) && !/VisibleNotes/.test(text), 'the cleaned PDF is not right');
      // Signed, locked and damaged files are left alone, each with its own reason.
      await h.click('#pc-clear');
      const locked = fs.readFileSync(path.join(fixtures, '..', 'pdf', 'locked-rc4.pdf'));
      await add(h, '#pc-upload', [upload('signed.pdf', pdf({ signed: true })), upload('locked.pdf', locked), upload('cut.pdf', pdf().subarray(0, 900)), upload('plain.pdf', pdf({ versions: false }))]);
      await h.waitText('#pc-status', /in 1 PDF\. 3 files could not be cleaned/);
      const reasons = await h.text('#pc-list');
      h.expect(/digital signature/.test(reasons) && /locked with a password/.test(reasons) && /damaged/.test(reasons), `reasons: ${reasons.slice(0, 400)}`);
    },
  },
  {
    app: 'clean', id: 'office-cleaner', imperfect: false, file: { sel: '#oc-upload' },
    async run(h) {
      const files = { 'letter.docx': docx(), 'budget.xlsx': xlsx(), 'talk.pptx': pptx() };
      await add(h, '#oc-upload', Object.entries(files).map(([name, data]) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) })));
      await h.waitText('#oc-status', /hidden details found\s+in 3 files\. Answer the question above/);
      await h.openAll();
      const found = await h.text('#oc-list');
      h.expect(/SecretCompany/.test(found) && /Tracked changes/.test(found) && /Hidden sheet/.test(found) && /speaker notes/.test(found), `details missing: ${found.slice(0, 300)}`);
      for (const name of ['comments', 'changes', 'notes']) await h.check(`[name="oc-${name}"][value="remove"]`);
      await h.click('#oc-clean');
      await h.waitText('#oc-status', /3 files cleaned and checked/);
      h.expect(!/kept because/.test(await h.text('#oc-list')), 'something was kept');
      h.expect(/none left\. \d things? to check yourself/.test(await h.text('#oc-list')), 'hidden sheets and slides are not pointed out');
      const zip = await h.download(() => h.click('#oc-download'));
      h.expect(zip?.zip && zip.name === 'clean-documents.zip', `ZIP: ${JSON.stringify(zip)}`);
      // A new answer needs a new clean.
      await h.check('[name="oc-changes"][value="names"]');
      h.expect(await h.page.locator('#oc-download').isDisabled(), 'old result still offered');
      await h.click('#oc-clean');
      await h.waitText('#oc-list', /1 detail kept because you asked/);
      await h.openAll();
    },
  },
  {
    app: 'clean', id: 'media-cleaner', imperfect: false, file: { sel: '#vc-upload' },
    async run(h) {
      const upload = (name, data) => ({ name, mimeType: 'application/octet-stream', buffer: Buffer.from(data) });
      const last = () => h.page.evaluate(async () => { const saved = window.__downloads.at(-1); const blob = saved.blob || await (await fetch(saved.href)).blob(); return [blob.type, new TextDecoder('latin1').decode(await blob.arrayBuffer())]; });
      const files = { 'clip.mov': [movie(), 'video/quicktime'], 'clip.mp4': [movie({ brand: 'isom' }), 'video/mp4'], 'song.m4a': [movie({ brand: 'M4A ' }), 'audio/mp4'], 'song.mp3': [song(), 'audio/mpeg'] };
      for (const [name, [data, type]] of Object.entries(files)) {
        await add(h, '#vc-upload', [upload(name, data)]);
        await h.waitText('#vc-status', /hidden details found\s+in 1 file/);
        await h.openAll();
        const found = await h.text('#vc-list');
        h.expect(/48\.8584?\d*, 2\.294/.test(found) && /SecretArtist/.test(found) && /copyright owner|copyright notice/.test(found), `${name}: details missing: ${found.slice(0, 300)}`);
        await h.click('#vc-clean');
        await h.waitText('#vc-status', /1 file cleaned and checked/);
        h.expect(/none left/.test(await h.text('.cl-summary')), `${name}: ${await h.text('.cl-summary')}`);
        const saved = await h.download(() => h.click('#vc-download'));
        h.expect(saved?.name === name.replace('.', '-clean.'), `file name: ${saved?.name}`);
        const [mime, text] = await last();
        h.expect(mime === type && !/secret|2026|48\.8/i.test(text) && text.length > 700, `${name}: the cleaned file is not right (${mime}, ${text.length})`);
        await h.click('#vc-clear');
      }
      // Several files become one ZIP. Files it can't clean say why and don't stop the others.
      await add(h, '#vc-upload', [upload('a.mov', movie()), upload('a.mov', movie()), upload('bought.m4a', movie({ brand: 'M4A ', locked: true })), upload('cut.mp4', movie().subarray(0, 400)), upload('film.mkv', Buffer.alloc(600, 5))]);
      await h.waitText('#vc-status', /in 2 files\. 3 files could not be read/);
      const reasons = await h.text('#vc-list');
      h.expect(/copy-protected/.test(reasons) && /damaged/.test(reasons) && /not supported/.test(reasons), `reasons: ${reasons.slice(0, 400)}`);
      await h.openAll();
      await h.check('#vc-keep [value="title"]');
      await h.click('#vc-clean');
      await h.waitText('#vc-status', /2 files cleaned/);
      h.expect(/1 detail kept because you asked/.test(await h.text('#vc-list')), 'kept title not listed');
      const zip = await h.download(() => h.click('#vc-download'));
      h.expect(zip?.zip && zip.name === 'clean-media.zip', `ZIP: ${JSON.stringify(zip)}`);
      const [, text] = await last();
      h.expect(text.includes('a-clean-2.mov') && /SecretTitle/.test(text) && !/SecretArtist|2026/.test(text), 'the ZIP is not right');
      await h.openAll();
    },
  },
];
