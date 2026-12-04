import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfJs } from '../core/lazy.js';
import { cleanBaseName, formatBytes, isPasswordError, parsePageList, pageListLabel, renderPageToCanvas } from '../core/pdf-pages.js';

const MAX_MB = 200;
const MAX_PAGES = 500; // per export; each page becomes an image in memory until the ZIP is built

let cancelled = false;

export default {
  async init() {
    const upload = document.getElementById('pti-upload');
    const dropZone = document.getElementById('pti-drop-zone');
    const statusEl = document.getElementById('pti-status');
    const fileLabelEl = document.getElementById('pti-file-label');
    const formatEl = document.getElementById('pti-format');
    const dpiEl = document.getElementById('pti-dpi');
    const pagesEl = document.getElementById('pti-pages');
    const generateBtn = document.getElementById('pti-generate');
    const cancelBtn = document.getElementById('pti-cancel');
    const resultEl = document.getElementById('pti-result');
    const resultTitleEl = document.getElementById('pti-result-title');
    const resultSummaryEl = document.getElementById('pti-result-summary');
    if (!upload || !dropZone || !generateBtn) return;

    let currentFile = null;
    let pageCount = 0;
    let processing = false;
    cancelled = false;

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const updateControls = () => {
      upload.disabled = processing;
      dropZone.classList.toggle('is-disabled', processing);
      for (const el of [formatEl, dpiEl, pagesEl]) el.disabled = processing;
      generateBtn.disabled = processing || !currentFile;
      cancelBtn.classList.toggle('hidden', !processing);
      fileLabelEl.textContent = currentFile ? `${currentFile.name} · ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}` : 'No PDF selected';
    };

    const clearResult = () => resultEl.classList.add('hidden');

    const loadFile = async (file) => {
      if (processing) return;
      upload.value = '';
      clearResult();
      setStatus('Checking PDF locally...', 'busy');
      const validation = await FileHelper.validatePdf(file, MAX_MB);
      if (!validation.ok) {
        currentFile = null;
        setStatus(validation.error, 'error');
        UI.showError(validation.error);
        updateControls();
        return;
      }
      let task = null;
      try {
        const pdfjs = await loadPdfJs();
        task = pdfjs.getDocument({ data: await file.arrayBuffer() });
        const doc = await task.promise;
        currentFile = file;
        pageCount = doc.numPages;
        setStatus(`${file.name} is ready (${formatBytes(file.size)}, ${pageCount} ${pageCount === 1 ? 'page' : 'pages'}).`, 'ready');
      } catch (error) {
        currentFile = null;
        const message = isPasswordError(error)
          ? 'This PDF is password protected. Remove the password first with Remove PDF Password, then try again.'
          : 'Could not open this PDF. It may be damaged or unsupported.';
        console.warn(error);
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        task?.destroy();
        updateControls();
      }
    };

    const convert = async () => {
      if (!currentFile || processing) return;
      const { indices, invalid } = parsePageList(pagesEl.value, pageCount);
      if (invalid.length) {
        const message = `Check the page list: ${invalid.join(', ')} is not between 1 and ${pageCount}.`;
        setStatus(message, 'error');
        UI.showError(message);
        pagesEl.focus();
        return;
      }
      const pages = indices.length ? indices : Array.from({ length: pageCount }, (_, i) => i);
      if (pages.length > MAX_PAGES) {
        const message = `That is ${pages.length} pages. Convert up to ${MAX_PAGES} at a time, for example 1-${MAX_PAGES}.`;
        setStatus(message, 'error');
        UI.showError(message);
        return;
      }

      const mime = formatEl.value === 'image/png' ? 'image/png' : 'image/jpeg';
      const ext = mime === 'image/png' ? 'png' : 'jpg';
      const scale = (Number(dpiEl.value) || 150) / 72;
      const base = cleanBaseName(currentFile.name, 'PDF');
      const digits = String(pageCount).length;

      processing = true;
      cancelled = false;
      clearResult();
      updateControls();
      UI.setLoading(generateBtn, true, 'Convert to Images');
      let task = null;
      const entries = [];
      let totalBytes = 0;
      let reduced = false;
      try {
        const pdfjs = await loadPdfJs();
        task = pdfjs.getDocument({ data: await currentFile.arrayBuffer() });
        const doc = await task.promise;
        for (let n = 0; n < pages.length; n += 1) {
          if (cancelled) throw new DOMException('Cancelled', 'AbortError');
          setStatus(`Drawing page ${n + 1} of ${pages.length}...`, 'busy');
          const page = await doc.getPage(pages[n] + 1);
          const { canvas, limited } = await renderPageToCanvas(page, scale, { background: '#ffffff' });
          reduced ||= limited;
          const blob = await new Promise((resolve, reject) => canvas.toBlob((b) => (b ? resolve(b) : reject(new Error('Could not encode the image.'))), mime, 0.9));
          canvas.width = 0;
          canvas.height = 0;
          page.cleanup();
          entries.push({ name: `${base}-page-${String(pages[n] + 1).padStart(digits, '0')}.${ext}`, blob });
          totalBytes += blob.size;
        }

        if (entries.length === 1) {
          FileHelper.downloadBlob(entries[0].name, entries[0].blob);
        } else {
          setStatus('Packing images into a ZIP...', 'busy');
          await FileHelper.downloadZip(`${base}-images.zip`, entries);
        }
        const what = entries.length === 1 ? `1 ${ext.toUpperCase()} image` : `${entries.length} ${ext.toUpperCase()} images in a ZIP`;
        resultTitleEl.textContent = entries.length === 1 ? 'Image downloaded' : 'ZIP downloaded';
        resultSummaryEl.textContent = `${what}, ${formatBytes(totalBytes)} in total (pages ${pageListLabel(pages)}).${reduced ? ' Very large pages were drawn at a lower resolution so your browser could handle them.' : ''}`;
        resultEl.classList.remove('hidden');
        setStatus(`Done: ${what}.`, 'ready');
        UI.showSuccess(entries.length === 1 ? 'Image downloaded.' : 'ZIP downloaded.');
      } catch (error) {
        if (error?.name === 'AbortError') {
          setStatus('Conversion cancelled. Nothing was downloaded.', '');
        } else {
          console.warn(error);
          const message = isPasswordError(error)
            ? 'This PDF is password protected. Remove the password first, then try again.'
            : 'Could not convert this PDF. Try a lower resolution or fewer pages.';
          setStatus(message, 'error');
          UI.showError(message);
        }
      } finally {
        task?.destroy();
        processing = false;
        UI.setLoading(generateBtn, false, 'Convert to Images');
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
    for (const el of [formatEl, dpiEl, pagesEl]) el.addEventListener('input', clearResult);
    generateBtn.onclick = convert;
    cancelBtn.onclick = () => { cancelled = true; };

    updateControls();
  },

  destroy() {
    cancelled = true;
  },
};
