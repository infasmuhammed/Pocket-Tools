import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfJs, loadPdfLib } from '../core/lazy.js';
import { cleanBaseName, formatBytes, isPasswordError, renderPageToCanvas } from '../core/pdf-pages.js';

const MAX_MB = 200;
const MAX_IMAGE_PAGES = 500;

// Image levels: page resolution (72 = 1:1) and JPEG quality.
const LEVELS = {
  lossless: { note: 'Text, links and vector graphics stay exactly as they are. Savings depend on the file: often modest, sometimes none.' },
  balanced: { dpi: 150, quality: 0.72, note: 'Each page becomes a 150 DPI image. Good for scans and photo-heavy PDFs; text is no longer selectable or searchable.' },
  strong: { dpi: 100, quality: 0.55, note: 'Each page becomes a 100 DPI image. Smallest files, still readable on screen; text is no longer selectable or searchable.' },
};

let qpdfPromise = null;
function loadQpdf() {
  if (!qpdfPromise) {
    qpdfPromise = import('../../lib/qpdf.js').then(({ default: createModule }) => createModule({
      locateFile: () => new URL('../../lib/qpdf.wasm', import.meta.url).href,
      noInitialRun: true,
    })).catch((error) => {
      qpdfPromise = null;
      throw error;
    });
  }
  return qpdfPromise;
}

let cancelled = false;

export default {
  async init() {
    const upload = document.getElementById('cp-upload');
    const dropZone = document.getElementById('cp-drop-zone');
    const statusEl = document.getElementById('cp-status');
    const fileLabelEl = document.getElementById('cp-file-label');
    const levelEl = document.getElementById('cp-level');
    const levelNoteEl = document.getElementById('cp-level-note');
    const generateBtn = document.getElementById('cp-generate');
    const cancelBtn = document.getElementById('cp-cancel');
    const resultEl = document.getElementById('cp-result');
    const resultTitleEl = document.getElementById('cp-result-title');
    const resultSummaryEl = document.getElementById('cp-result-summary');
    if (!upload || !dropZone || !generateBtn) return;

    let currentFile = null;
    let processing = false;
    cancelled = false;

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const updateControls = () => {
      upload.disabled = processing;
      dropZone.classList.toggle('is-disabled', processing);
      levelEl.disabled = processing;
      generateBtn.disabled = processing || !currentFile;
      cancelBtn.classList.toggle('hidden', !processing || levelEl.value === 'lossless');
      fileLabelEl.textContent = currentFile ? `${currentFile.name} · ${formatBytes(currentFile.size)}` : 'No PDF selected';
      levelNoteEl.textContent = (LEVELS[levelEl.value] || LEVELS.balanced).note;
    };

    const clearResult = () => resultEl.classList.add('hidden');

    const loadFile = async (file) => {
      if (processing) return;
      upload.value = '';
      clearResult();
      const validation = await FileHelper.validatePdf(file, MAX_MB);
      if (!validation.ok) {
        currentFile = null;
        setStatus(validation.error, 'error');
        UI.showError(validation.error);
      } else {
        currentFile = file;
        setStatus(`${file.name} is ready (${formatBytes(file.size)}).`, 'ready');
      }
      updateControls();
    };

    const compressLossless = async (file) => {
      const stamp = Date.now();
      const inputPath = `/compress-in-${stamp}.pdf`;
      const outputPath = `/compress-out-${stamp}.pdf`;
      const qpdf = await loadQpdf();
      try {
        qpdf.FS.writeFile(inputPath, new Uint8Array(await file.arrayBuffer()));
        const exitCode = qpdf.callMain([
          '--object-streams=generate',
          '--compress-streams=y',
          '--recompress-flate',
          '--compression-level=9',
          '--remove-unreferenced-resources=yes',
          inputPath,
          outputPath,
        ]);
        // qpdf exit code 3 means "succeeded with warnings".
        if (exitCode !== 0 && exitCode !== 3) throw new Error(`qpdf exited with ${exitCode}`);
        return new Blob([qpdf.FS.readFile(outputPath)], { type: 'application/pdf' });
      } finally {
        try { qpdf.FS.unlink(inputPath); } catch {}
        try { qpdf.FS.unlink(outputPath); } catch {}
      }
    };

    const compressAsImages = async (file, { dpi, quality }) => {
      const [pdfjs, PDFLib] = await Promise.all([loadPdfJs(), loadPdfLib()]);
      const task = pdfjs.getDocument({ data: await file.arrayBuffer() });
      try {
        const doc = await task.promise;
        if (doc.numPages > MAX_IMAGE_PAGES) throw new RangeError(`This PDF has ${doc.numPages} pages. Balanced and Strong work on up to ${MAX_IMAGE_PAGES}; use Keep text, or split the PDF first.`);
        const out = await PDFLib.PDFDocument.create();
        for (let i = 1; i <= doc.numPages; i += 1) {
          if (cancelled) throw new DOMException('Cancelled', 'AbortError');
          setStatus(`Compressing page ${i} of ${doc.numPages}...`, 'busy');
          const page = await doc.getPage(i);
          const { canvas, widthPt, heightPt } = await renderPageToCanvas(page, dpi / 72);
          const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode a page.'))), 'image/jpeg', quality));
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
          const image = await out.embedJpg(new Uint8Array(await blob.arrayBuffer()));
          const target = out.addPage([widthPt, heightPt]);
          target.drawImage(image, { x: 0, y: 0, width: widthPt, height: heightPt });
        }
        setStatus('Saving the compressed PDF...', 'busy');
        return new Blob([await out.save({ useObjectStreams: true })], { type: 'application/pdf' });
      } finally {
        task.destroy();
      }
    };

    const compress = async () => {
      if (!currentFile || processing) return;
      const levelKey = LEVELS[levelEl.value] ? levelEl.value : 'balanced';
      const level = LEVELS[levelKey];
      processing = true;
      cancelled = false;
      clearResult();
      updateControls();
      UI.setLoading(generateBtn, true, 'Compress PDF');
      setStatus(levelKey === 'lossless' ? 'Rewriting the PDF more efficiently...' : 'Preparing pages...', 'busy');
      try {
        const blob = levelKey === 'lossless' ? await compressLossless(currentFile) : await compressAsImages(currentFile, level);
        const before = currentFile.size;
        const after = blob.size;
        if (after >= before * 0.98) {
          const tip = levelKey === 'strong'
            ? 'This PDF is already about as small as it can get here.'
            : `Try ${levelKey === 'lossless' ? 'Balanced' : 'Strong'} for a smaller file.`;
          resultTitleEl.textContent = 'Already well compressed';
          resultSummaryEl.textContent = `The result was not smaller than the original (${formatBytes(before)}), so nothing was downloaded. ${tip}`;
          resultEl.classList.remove('hidden');
          setStatus('Not smaller than the original, so nothing was downloaded.', 'error');
          UI.showToast('That PDF did not get smaller, so nothing was downloaded.', 'warning');
          return;
        }
        const name = `${cleanBaseName(currentFile.name, 'PDF')}-compressed.pdf`;
        FileHelper.downloadBlob(name, blob);
        const saved = Math.round((1 - after / before) * 100);
        resultTitleEl.textContent = 'Compressed PDF downloaded';
        resultSummaryEl.textContent = `${formatBytes(before)} → ${formatBytes(after)}: ${saved}% smaller. Saved as ${name}.`;
        resultEl.classList.remove('hidden');
        setStatus(`Done: ${saved}% smaller.`, 'ready');
        UI.showSuccess(`PDF compressed: ${saved}% smaller.`);
      } catch (error) {
        if (error?.name === 'AbortError') {
          setStatus('Compression cancelled. Nothing was downloaded.', '');
        } else {
          console.warn(error);
          const message = error instanceof RangeError
            ? error.message
            : isPasswordError(error)
              ? 'This PDF is password protected. Remove the password first with Remove PDF Password, then try again.'
              : 'Could not compress this PDF. It may be damaged or unsupported.';
          setStatus(message, 'error');
          UI.showError(message);
        }
      } finally {
        processing = false;
        UI.setLoading(generateBtn, false, 'Compress PDF');
        updateControls();
      }
    };

    upload.onchange = (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
    };
    dropZone.addEventListener('dragover', (event) => { event.preventDefault(); dropZone.classList.add('dragging'); });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      const file = Array.from(event.dataTransfer?.files || []).find((f) => f.type === 'application/pdf' || /\.pdf$/i.test(f.name));
      if (file) loadFile(file);
      else UI.showError('Drop one PDF file.');
    });
    levelEl.addEventListener('change', () => { clearResult(); updateControls(); });
    generateBtn.onclick = compress;
    cancelBtn.onclick = () => { cancelled = true; };

    updateControls();
  },

  destroy() {
    cancelled = true;
  },
};
