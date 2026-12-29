import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib, loadPdfJs } from '../core/lazy.js';
import { lockedMessage } from '../core/pdf-pages.js';

const MAX_MB = 200;
const DEFAULT_OUTPUT_NAME = 'Numbered-PDF.pdf';
const DEFAULT_POSITION = 'bottom-center';

const clamp = (value, min, max) => Math.min(max, Math.max(min, Number.parseInt(value, 10) || min));
const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 1 : 2) + ' MB';
  if (value >= 1024) return Math.round(value / 1024) + ' KB';
  return value + ' B';
};

const cleanBase = (value, fallback = 'Numbered-PDF') => (
  String(value || fallback)
    .trim()
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-')
    .replace(/\.pdf$/i, '')
    .replace(/^\.+$/, '') || fallback
);

const numberedName = (name) => `${cleanBase(name, 'Numbered-PDF')}-Numbered.pdf`;

const cleanPdfName = (name, fallback = DEFAULT_OUTPUT_NAME) => `${cleanBase(name, fallback.replace(/\.pdf$/i, ''))}.pdf`;

const hexToRgb = (hex) => {
  const value = String(hex || '#111111').trim();
  const normalized = value.startsWith('#') ? value.slice(1) : value;
  const safe = normalized.length === 3
    ? normalized.split('').map((char) => char + char).join('')
    : normalized.padEnd(6, '0').slice(0, 6);
  const int = Number.parseInt(safe, 16);
  return {
    r: ((int >> 16) & 255) / 255,
    g: ((int >> 8) & 255) / 255,
    b: (int & 255) / 255,
  };
};

const titleCasePosition = (position) => String(position || DEFAULT_POSITION)
  .split('-')
  .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
  .join(' ');

const padNumber = (number, width) => String(number).padStart(width, '0');

const errorText = (error) => String(error?.message || error || '').toLowerCase();

// The page as people see it: only the part inside the crop box, turned the way
// viewers turn it. toPage() gives the place in the PDF for a place in that view.
export const visiblePage = (page) => {
  const media = page.getMediaBox();
  const crop = page.getCropBox();
  const left = Math.max(media.x, crop.x);
  const bottom = Math.max(media.y, crop.y);
  const right = Math.min(media.x + media.width, crop.x + crop.width);
  const top = Math.min(media.y + media.height, crop.y + crop.height);
  const box = right > left && top > bottom ? { left, bottom, right, top } : { left: media.x, bottom: media.y, right: media.x + media.width, top: media.y + media.height };
  const angle = ((Math.round(page.getRotation().angle / 90) * 90) % 360 + 360) % 360;
  const sideways = angle % 180 !== 0;
  const [w, h] = [box.right - box.left, box.top - box.bottom];
  const toPage = (x, y) => {
    if (angle === 90) return { x: box.right - y, y: box.bottom + x };
    if (angle === 180) return { x: box.right - x, y: box.top - y };
    if (angle === 270) return { x: box.left + y, y: box.top - x };
    return { x: box.left + x, y: box.bottom + y };
  };
  return { width: sideways ? h : w, height: sideways ? w : h, angle, toPage };
};

const encryptedMessage = (error) => {
  const text = errorText(error);
  return text.includes('encrypted') || text.includes('password');
};

export default {
  async init() {
    const upload = document.getElementById('pn-upload');
    const dropZone = document.getElementById('pn-drop-zone');
    const styleEl = document.getElementById('pn-style');
    const outputNameEl = document.getElementById('pn-output-name');
    const startEl = document.getElementById('pn-start');
    const sizeEl = document.getElementById('pn-size');
    const colorEl = document.getElementById('pn-color');
    const firstPageEl = document.getElementById('pn-first-page');
    const marginXEl = document.getElementById('pn-margin-x');
    const marginYEl = document.getElementById('pn-margin-y');
    const marginXLabelEl = document.getElementById('pn-margin-x-label');
    const marginYLabelEl = document.getElementById('pn-margin-y-label');
    const statusEl = document.getElementById('pn-status');
    const previewPanelEl = document.getElementById('pn-preview-panel');
    const previewStatusEl = document.getElementById('pn-preview-status');
    const validationEl = document.getElementById('pn-validation');
    const previewCanvas = document.getElementById('pn-preview');
    const previewEmpty = document.getElementById('pn-empty');
    const generateBtn = document.getElementById('pn-generate');
    const positionButtons = Array.from(document.querySelectorAll('#pn-position-grid [data-position]'));
    const resultEl = document.getElementById('pn-result');
    const resultSummaryEl = document.getElementById('pn-result-summary');
    const resultFileEl = document.getElementById('pn-result-file');

    if (!upload || !dropZone || !startEl || !firstPageEl || !statusEl || !generateBtn || !previewCanvas || !previewEmpty) return;

    let currentFile = null;
    let pageCount = 0;
    let currentPosition = DEFAULT_POSITION;
    let loadingFile = false;
    let processing = false;
    let previewToken = 0;
    let pdfLibPromise = null;

    const getPdfLib = () => {
      if (!pdfLibPromise) pdfLibPromise = loadPdfLib();
      return pdfLibPromise;
    };

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const clearResult = () => {
      resultEl?.classList.add('hidden');
      if (resultSummaryEl) resultSummaryEl.textContent = '';
      if (resultFileEl) resultFileEl.textContent = '';
    };

    const showResult = (filename, pageTotal, size) => {
      if (!resultEl) return;
      resultEl.classList.remove('hidden');
      if (resultSummaryEl) {
        resultSummaryEl.textContent = `${pageTotal} page${pageTotal === 1 ? '' : 's'} numbered (${formatBytes(size)}).`;
      }
      if (resultFileEl) resultFileEl.textContent = filename;
    };

    const getStartNumber = () => clamp(startEl.value, 1, 999999);
    const getNumberedPageCount = () => {
      if (!pageCount) return 0;
      return firstPageEl.checked ? pageCount : Math.max(pageCount - 1, 0);
    };

    const shouldNumberPage = (pageIndex) => firstPageEl.checked || pageIndex > 0;

    const sequenceNumberFor = (pageIndex) => {
      const startNumber = getStartNumber();
      return firstPageEl.checked ? startNumber + pageIndex : startNumber + Math.max(pageIndex - 1, 0);
    };

    const sequenceTotal = () => getStartNumber() + Math.max(getNumberedPageCount() - 1, 0);

    const getDisplayText = (pageIndex) => {
      const style = styleEl?.value || 'number';
      const number = sequenceNumberFor(pageIndex);
      if (style === 'two-digit') return padNumber(number, 2);
      if (style === 'three-digit') return padNumber(number, 3);
      if (style === 'page-number') return `Page ${number}`;
      if (style === 'page-of-total') return `Page ${number} of ${sequenceTotal()}`;
      return String(number);
    };

    const previewPageIndex = () => {
      if (!pageCount) return 0;
      if (firstPageEl.checked || pageCount === 1) return 0;
      return 1;
    };

    const positionFor = (position, textWidth, width, height, fontSize, marginX, marginY) => {
      let x = marginX;
      let y = marginY;
      if (position.includes('center')) x = (width - textWidth) / 2;
      else if (position.includes('right')) x = width - textWidth - marginX;
      if (position.includes('top')) y = height - marginY - fontSize;
      else y = marginY;
      return { x, y };
    };

    const updateButtonState = () => {
      positionButtons.forEach((button) => {
        const active = button.dataset.position === currentPosition;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-pressed', active ? 'true' : 'false');
      });
    };

    const updateMarginLabels = () => {
      if (marginXLabelEl && marginXEl) marginXLabelEl.textContent = `${clamp(marginXEl.value, 12, 96)} px`;
      if (marginYLabelEl && marginYEl) marginYLabelEl.textContent = `${clamp(marginYEl.value, 12, 96)} px`;
    };

    const resetPreview = (message = 'Select a PDF to preview page number placement.') => {
      previewCanvas.width = 0;
      previewCanvas.height = 0;
      previewCanvas.classList.add('hidden');
      previewEmpty.classList.remove('hidden');
      previewEmpty.textContent = message;
      if (previewStatusEl) previewStatusEl.textContent = 'Representative page preview appears after upload.';
    };

    const validate = () => {
      const startValue = Number.parseInt(startEl.value, 10);
      const busy = loadingFile || processing;
      const messages = [];
      if (!currentFile) messages.push('Select a PDF.');
      if (!Number.isInteger(startValue) || startValue < 1) messages.push('Start number must be 1 or greater.');
      if (!getNumberedPageCount()) messages.push('A single-page PDF cannot skip the first page.');

      const valid = !messages.length;
      generateBtn.disabled = busy || !valid;
      upload.disabled = busy;
      dropZone.classList.toggle('is-disabled', busy);
      [styleEl, outputNameEl, startEl, sizeEl, colorEl, firstPageEl, marginXEl, marginYEl].filter(Boolean).forEach((element) => {
        element.disabled = busy;
      });
      positionButtons.forEach((button) => { button.disabled = busy; });

      if (validationEl) {
        validationEl.textContent = valid ? 'Ready to add page numbers.' : messages.join(' ');
        validationEl.classList.toggle('valid', valid);
      }
      return valid;
    };

    const renderPreview = async () => {
      const token = ++previewToken;
      updateMarginLabels();
      validate();

      if (!currentFile) {
        previewPanelEl?.classList.add('hidden');
        resetPreview();
        return;
      }

      previewPanelEl?.classList.remove('hidden');

      try {
        const pdfjsLib = await loadPdfJs();
        const loading = pdfjsLib.getDocument({ data: await currentFile.arrayBuffer() });
        const pdf = await loading.promise;
        if (token !== previewToken) {
          if (loading.destroy) loading.destroy();
          return;
        }

        const pageIndex = previewPageIndex();
        const page = await pdf.getPage(pageIndex + 1);
        const baseViewport = page.getViewport({ scale: 1 });
        const scale = Math.min(1.35, 520 / Math.max(baseViewport.width, 1));
        const viewport = page.getViewport({ scale });
        // Each preview is drawn on its own canvas: changing two settings quickly
        // starts a second one before the first is done, and PDF.js can't draw
        // both on the same canvas.
        const canvas = document.createElement('canvas');
        const ctx = canvas.getContext('2d');
        canvas.width = Math.round(viewport.width);
        canvas.height = Math.round(viewport.height);
        await page.render({ canvasContext: ctx, viewport }).promise;
        if (token !== previewToken) {
          if (loading.destroy) loading.destroy();
          return;
        }

        if (shouldNumberPage(pageIndex)) {
          const fontSize = clamp(sizeEl?.value, 10, 18) * scale;
          const marginX = clamp(marginXEl?.value, 12, 96) * scale;
          const marginY = clamp(marginYEl?.value, 12, 96) * scale;
          const text = getDisplayText(pageIndex);
          ctx.save();
          ctx.font = `${fontSize}px sans-serif`;
          const textWidth = ctx.measureText(text).width;
          const drawPos = positionFor(currentPosition, textWidth, canvas.width, canvas.height, fontSize, marginX, marginY);
          ctx.fillStyle = colorEl?.value || '#111111';
          ctx.fillText(text, drawPos.x, canvas.height - drawPos.y);
          ctx.restore();
        }

        previewCanvas.width = canvas.width;
        previewCanvas.height = canvas.height;
        previewCanvas.getContext('2d').drawImage(canvas, 0, 0);
        previewCanvas.classList.remove('hidden');
        previewEmpty.classList.add('hidden');
        if (previewStatusEl) {
          previewStatusEl.textContent = shouldNumberPage(pageIndex)
            ? `${titleCasePosition(currentPosition)} preview: "${getDisplayText(pageIndex)}".`
            : 'First page is skipped, so the preview shows the next numbered page.';
        }
        if (loading.destroy) loading.destroy();
      } catch (error) {
        if (token !== previewToken) return;
        console.error(error);
        resetPreview('Preview is not available for this PDF.');
        if (previewStatusEl) previewStatusEl.textContent = 'Preview is not available for this PDF.';
      }

      validate();
    };

    const resetFile = () => {
      currentFile = null;
      pageCount = 0;
      upload.value = '';
      if (outputNameEl) outputNameEl.value = DEFAULT_OUTPUT_NAME;
      clearResult();
      previewPanelEl?.classList.add('hidden');
      resetPreview();
      setStatus('No PDF selected yet.');
      validate();
    };

    const loadFile = async (file) => {
      try {
        if (loadingFile || processing) return;
        loadingFile = true;
        clearResult();
        validate();
        setStatus('Reading PDF locally...', 'busy');

        const validation = await FileHelper.validatePdf(file, MAX_MB);
        if (!validation.ok) {
          resetFile();
          setStatus(validation.error, 'error');
          UI.showError(validation.error);
          return;
        }

        const PDFLib = await getPdfLib();
        const pdf = await PDFLib.PDFDocument.load(await file.arrayBuffer());
        const count = pdf.getPageCount();
        if (!count) {
          const message = 'This PDF has no pages to number.';
          resetFile();
          setStatus(message, 'error');
          UI.showError(message);
          return;
        }

        currentFile = file;
        pageCount = count;
        if (outputNameEl) outputNameEl.value = numberedName(file.name);
        setStatus(`${file.name} selected. Choose a position and add page numbers.`, 'ready');
        await renderPreview();
      } catch (error) {
        console.error(error);
        resetFile();
        const message = encryptedMessage(error)
          ? await lockedMessage(file)
          : 'Could not read this PDF. It may be corrupted or too large for this browser.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        loadingFile = false;
        upload.value = '';
        validate();
      }
    };

    upload.addEventListener('change', (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else upload.value = '';
    });

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (!loadingFile && !processing) dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      const file = Array.from(event.dataTransfer?.files || []).find((entry) => (
        entry.type === 'application/pdf' || /\.pdf$/i.test(entry.name)
      ));
      if (!file) {
        UI.showError('Drop one PDF file.');
        return;
      }
      loadFile(file);
    });

    positionButtons.forEach((button) => {
      button.addEventListener('click', async () => {
        currentPosition = button.dataset.position || DEFAULT_POSITION;
        clearResult();
        updateButtonState();
        await renderPreview();
      });
    });

    [styleEl, outputNameEl, startEl, sizeEl, colorEl, firstPageEl, marginXEl, marginYEl].filter(Boolean).forEach((element) => {
      element.addEventListener('input', async () => {
        clearResult();
        await renderPreview();
      });
      element.addEventListener('change', async () => {
        clearResult();
        await renderPreview();
      });
    });

    generateBtn.addEventListener('click', async () => {
      if (!validate()) {
        UI.showError(validationEl?.textContent || 'Check the page number settings.');
        return;
      }

      processing = true;
      clearResult();
      validate();
      UI.setLoading(generateBtn, true, 'Add Page Numbers');
      setStatus('Adding page numbers locally...', 'busy');

      try {
        const PDFLib = await getPdfLib();
        const pdf = await PDFLib.PDFDocument.load(await currentFile.arrayBuffer());
        const pages = pdf.getPages();
        const font = await pdf.embedFont(PDFLib.StandardFonts.Helvetica);
        const fontSize = clamp(sizeEl?.value, 10, 18);
        const marginX = clamp(marginXEl?.value, 12, 96);
        const marginY = clamp(marginYEl?.value, 12, 96);
        const color = hexToRgb(colorEl?.value || '#111111');

        for (const [index, page] of pages.entries()) {
          if (!shouldNumberPage(index)) continue;
          const text = getDisplayText(index);
          const textWidth = font.widthOfTextAtSize(text, fontSize);
          const view = visiblePage(page);
          const drawPos = positionFor(currentPosition, textWidth, view.width, view.height, fontSize, marginX, marginY);
          const at = view.toPage(drawPos.x, drawPos.y);
          page.drawText(text, {
            x: at.x,
            y: at.y,
            rotate: PDFLib.degrees(view.angle),
            size: fontSize,
            font,
            color: PDFLib.rgb(color.r, color.g, color.b),
          });
          if (index > 0 && index % 25 === 0) await yieldToMain();
        }

        const bytes = await pdf.save();
        const blob = new Blob([bytes], { type: 'application/pdf' });
        const filename = cleanPdfName(outputNameEl?.value, numberedName(currentFile.name));
        FileHelper.downloadBlob(filename, blob);
        showResult(filename, getNumberedPageCount(), blob.size);
        setStatus('Numbered PDF downloaded. Your original file stays unchanged.', 'ready');
        UI.showSuccess('Numbered PDF downloaded.');
      } catch (error) {
        console.error(error);
        const message = encryptedMessage(error)
          ? await lockedMessage(currentFile)
          : 'Could not add page numbers to this PDF.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        processing = false;
        UI.setLoading(generateBtn, false, 'Add Page Numbers');
        validate();
      }
    });

    updateButtonState();
    updateMarginLabels();
    resetFile();
  },
};
