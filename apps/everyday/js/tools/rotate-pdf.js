import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { isPasswordError } from '../core/pdf-pages.js';
import { loadPdfLib, loadPdfJs } from '../core/lazy.js';

const MAX_PAGES = 1000;
const MAX_MB = 200;
const MAX_THUMBNAILS = 160;
const DEFAULT_OUTPUT_NAME = 'Rotated-PDF.pdf';

const normalizeRotation = (degrees) => {
  const normalized = degrees % 360;
  return normalized < 0 ? normalized + 360 : normalized;
};

const cleanPdfName = (value, fallback = DEFAULT_OUTPUT_NAME) => {
  const cleaned = String(value || fallback).trim().replace(/[\\/:*?"<>|]+/g, '-');
  const name = cleaned || fallback;
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
};

const defaultOutputName = () => DEFAULT_OUTPUT_NAME;

const makePageId = (index) => `rp-page-${index + 1}`;

const yieldToMain = () => new Promise((resolve) => {
  if ('requestAnimationFrame' in window) {
    window.requestAnimationFrame(() => resolve());
    return;
  }
  window.setTimeout(resolve, 0);
});

export default {
  async init() {
    const upload = document.getElementById('rp-upload');
    const dropZone = document.getElementById('rp-drop-zone');
    const statusEl = document.getElementById('rp-status');
    const fileLabelEl = document.getElementById('rp-file-label');
    const previewPanelEl = document.getElementById('rp-preview-panel');
    const previewStatusEl = document.getElementById('rp-preview-status');
    const previewStageEl = document.getElementById('rp-preview-stage');
    const advancedEl = document.getElementById('rp-advanced');
    const outputNameEl = document.getElementById('rp-output-name');
    const pageHintEl = document.getElementById('rp-page-hint');
    const pageGridEl = document.getElementById('rp-page-grid');
    const resultEl = document.getElementById('rp-result');
    const resultSummaryEl = document.getElementById('rp-result-summary');
    const resultFileEl = document.getElementById('rp-result-file');
    const btnRotateLeft = document.getElementById('rp-rotate-left');
    const btnRotateRight = document.getElementById('rp-rotate-right');
    const btnRotate180 = document.getElementById('rp-rotate-180');
    const btnDownload = document.getElementById('rp-download');
    const btnSelectAll = document.getElementById('rp-select-all');
    const btnInvert = document.getElementById('rp-invert');
    const btnSelectedLeft = document.getElementById('rp-selected-left');
    const btnSelectedRight = document.getElementById('rp-selected-right');
    const btnSelected180 = document.getElementById('rp-selected-180');
    const btnSelectedReset = document.getElementById('rp-selected-reset');

    let pdfLib = null;
    let currentFile = null;
    let pdfBytes = null;
    let pageCount = 0;
    let pageStates = [];
    let activePreviewIndex = 0;
    let pdfJsDoc = null;
    let thumbnailRenderToken = 0;
    let previewRenderToken = 0;
    let loadingFile = false;
    let processing = false;

    const getPdfLib = async () => {
      if (!pdfLib) pdfLib = await loadPdfLib();
      return pdfLib;
    };

    const allIndices = () => Array.from({ length: pageCount }, (_, index) => index);

    const selectedIndices = () => pageStates.filter((page) => page.selected).map((page) => page.index);

    const changedIndices = () => pageStates.filter((page) => page.rotation !== 0).map((page) => page.index);

    const status = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const changedSummary = () => {
      const count = changedIndices().length;
      if (!currentFile) return 'Choose a PDF to begin.';
      if (!count) return 'Choose a rotation to preview the corrected PDF.';
      return `${count} page${count === 1 ? '' : 's'} rotated. Download when the preview looks right.`;
    };

    const updateControls = () => {
      const hasFile = Boolean(currentFile);
      const busy = loadingFile || processing;
      const selectedCount = selectedIndices().length;
      const changedCount = changedIndices().length;

      upload.disabled = busy;
      btnRotateLeft.disabled = !hasFile || busy;
      btnRotateRight.disabled = !hasFile || busy;
      btnRotate180.disabled = !hasFile || busy;
      btnDownload.disabled = !hasFile || busy || !changedCount;
      btnSelectAll.disabled = !hasFile || busy;
      btnInvert.disabled = !hasFile || busy;
      btnSelectedLeft.disabled = !hasFile || busy || !selectedCount;
      btnSelectedRight.disabled = !hasFile || busy || !selectedCount;
      btnSelected180.disabled = !hasFile || busy || !selectedCount;
      btnSelectedReset.disabled = !hasFile || busy || !selectedCount;
      [
        btnSelectAll,
        btnInvert,
        btnSelectedLeft,
        btnSelectedRight,
        btnSelected180,
        btnSelectedReset,
      ].forEach((button) => button.classList.toggle('hidden', !hasFile));

      fileLabelEl.textContent = currentFile ? currentFile.name : 'No PDF selected';
      previewPanelEl.classList.toggle('hidden', !hasFile);
      resultEl.classList.toggle('hidden', !hasFile || processing || !resultFileEl.textContent.trim());
      pageHintEl.textContent = currentFile
        ? `Selected ${selectedCount} of ${pageCount} page${pageCount === 1 ? '' : 's'}.`
        : 'Page thumbnails appear after upload.';
      previewStatusEl.textContent = currentFile
        ? `Previewing page ${Math.min(activePreviewIndex + 1, pageCount)} of ${pageCount}.`
        : 'Upload a PDF to preview rotation.';
    };

    const destroyPdfJsDoc = async () => {
      if (!pdfJsDoc) return;
      try {
        await pdfJsDoc.destroy();
      } catch {}
      pdfJsDoc = null;
    };

    const clearPreview = (message = 'Upload a PDF to preview orientation.') => {
      previewStageEl.replaceChildren(message);
    };

    const resetState = async () => {
      currentFile = null;
      pdfBytes = null;
      pageCount = 0;
      pageStates = [];
      activePreviewIndex = 0;
      upload.value = '';
      resultFileEl.textContent = '';
      resultSummaryEl.textContent = 'Your rotated PDF has been downloaded.';
      outputNameEl.value = defaultOutputName();
      thumbnailRenderToken += 1;
      previewRenderToken += 1;
      await destroyPdfJsDoc();
      pageGridEl.replaceChildren();
      clearPreview();
      status('Choose a PDF to begin.');
      updateControls();
    };

    const getPdfJsDoc = async () => {
      if (pdfJsDoc) return pdfJsDoc;
      const pdfjsLib = await loadPdfJs();
      const loadingTask = pdfjsLib.getDocument({ data: pdfBytes.slice(0) });
      pdfJsDoc = await loadingTask.promise;
      return pdfJsDoc;
    };

    const renderPageCanvas = async (pageIndex, mode = 'preview', extraRotation = 0) => {
      const pdf = await getPdfJsDoc();
      const page = await pdf.getPage(pageIndex + 1);
      const baseRotation = page.rotate || 0;
      const rotation = baseRotation + extraRotation;
      const baseViewport = page.getViewport({ scale: 1, rotation });
      const maxWidth = mode === 'preview'
        ? Math.max(220, Math.min(440, Math.floor((previewStageEl.clientWidth || 720) / 2) - 28))
        : 128;
      const maxScale = mode === 'preview' ? 1.1 : 0.45;
      const scale = Math.max(0.1, Math.min(maxScale, maxWidth / Math.max(baseViewport.width, 1)));
      const viewport = page.getViewport({ scale, rotation });
      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.round(viewport.width));
      canvas.height = Math.max(1, Math.round(viewport.height));
      const context = canvas.getContext('2d', { alpha: false });
      await page.render({ canvasContext: context, viewport }).promise;
      page.cleanup?.();
      return canvas;
    };

    const makePreviewCard = (label, canvas) => {
      const card = document.createElement('figure');
      card.className = 'rotate-pdf-preview-card ui-card';
      const caption = document.createElement('figcaption');
      caption.textContent = label;
      card.append(caption, canvas);
      return card;
    };

    const renderPreview = async () => {
      const token = ++previewRenderToken;
      if (!currentFile || !pageStates.length) {
        clearPreview();
        return;
      }

      previewStageEl.textContent = 'Rendering preview...';
      updateControls();

      try {
        const pageIndex = Math.min(activePreviewIndex, pageStates.length - 1);
        const delta = pageStates[pageIndex]?.rotation || 0;
        const [originalCanvas, rotatedCanvas] = await Promise.all([
          renderPageCanvas(pageIndex, 'preview', 0),
          renderPageCanvas(pageIndex, 'preview', delta),
        ]);
        if (token !== previewRenderToken) return;

        const comparison = document.createElement('div');
        comparison.className = 'rotate-pdf-preview-comparison';
        comparison.append(
          makePreviewCard('Original Page', originalCanvas),
          makePreviewCard(delta ? `Rotated Page (${delta}°)` : 'Rotated Page', rotatedCanvas),
        );
        previewStageEl.replaceChildren(comparison);
        updateControls();
      } catch (error) {
        console.error(error);
        if (token !== previewRenderToken) return;
        previewStageEl.textContent = 'Preview unavailable for this PDF.';
        updateControls();
      }
    };

    const refreshPageCards = () => {
      pageGridEl.querySelectorAll('.rotate-pdf-page-card').forEach((card) => {
        const index = Number.parseInt(card.dataset.pageIndex, 10);
        const page = pageStates[index];
        const checkbox = card.querySelector('input[type="checkbox"]');
        const badge = card.querySelector('.rotate-pdf-rotation-badge');
        if (checkbox) checkbox.checked = Boolean(page?.selected);
        if (badge) badge.textContent = `${page?.rotation || 0}°`;
        card.classList.toggle('is-selected', Boolean(page?.selected));
        card.classList.toggle('is-active', index === activePreviewIndex);
        card.classList.toggle('is-rotated', Boolean(page?.rotation));
      });
      updateControls();
    };

    const renderThumbnail = async (pageIndex, token) => {
      const slot = pageGridEl.querySelector(`.rotate-pdf-page-thumb[data-page-index="${pageIndex}"]`);
      if (!slot) return;
      if (pageIndex >= MAX_THUMBNAILS) {
        slot.textContent = `Page ${pageIndex + 1}`;
        return;
      }
      try {
        const canvas = await renderPageCanvas(pageIndex, 'thumb', pageStates[pageIndex]?.rotation || 0);
        if (token !== thumbnailRenderToken) return;
        slot.replaceChildren(canvas);
      } catch (error) {
        console.error(error);
        if (token !== thumbnailRenderToken) return;
        slot.textContent = 'Preview unavailable';
      }
    };

    const renderThumbnails = async () => {
      const token = ++thumbnailRenderToken;
      if (!currentFile || !advancedEl.open) return;
      const limit = Math.min(pageStates.length, MAX_THUMBNAILS);
      for (let index = 0; index < limit; index += 1) {
        if (token !== thumbnailRenderToken) return;
        await renderThumbnail(index, token);
        if (index % 6 === 5) await yieldToMain();
      }
    };

    const rerenderIndices = async (indices) => {
      if (!advancedEl.open) return;
      const token = ++thumbnailRenderToken;
      for (const index of indices.filter((item) => item < MAX_THUMBNAILS)) {
        if (token !== thumbnailRenderToken) return;
        await renderThumbnail(index, token);
      }
    };

    const renderPageGrid = () => {
      pageGridEl.replaceChildren();
      if (!advancedEl.open) return;
      if (!currentFile || !pageStates.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Upload a PDF to rotate specific pages.';
        pageGridEl.appendChild(empty);
        updateControls();
        return;
      }

      pageStates.forEach((page) => {
        const card = document.createElement('article');
        card.className = 'rotate-pdf-page-card ui-card';
        card.dataset.pageIndex = String(page.index);

        const thumb = document.createElement('button');
        thumb.className = 'rotate-pdf-page-thumb';
        thumb.type = 'button';
        thumb.dataset.pageIndex = String(page.index);
        thumb.textContent = page.index >= MAX_THUMBNAILS ? `Page ${page.index + 1}` : 'Rendering...';
        thumb.setAttribute('aria-label', `Preview page ${page.index + 1}`);
        thumb.onclick = () => {
          activePreviewIndex = page.index;
          refreshPageCards();
          renderPreview();
        };

        const head = document.createElement('div');
        head.className = 'rotate-pdf-page-head';

        const label = document.createElement('label');
        label.className = 'rotate-pdf-page-select';
        label.htmlFor = makePageId(page.index);
        const checkbox = document.createElement('input');
        checkbox.id = makePageId(page.index);
        checkbox.type = 'checkbox';
        checkbox.checked = page.selected;
        checkbox.setAttribute('aria-label', `Select page ${page.index + 1}`);
        checkbox.onchange = () => {
          page.selected = checkbox.checked;
          refreshPageCards();
        };
        const title = document.createElement('strong');
        title.textContent = `Page ${page.index + 1}`;
        label.append(checkbox, title);

        const badge = document.createElement('span');
        badge.className = 'rotate-pdf-rotation-badge';
        badge.textContent = `${page.rotation}°`;

        head.append(label, badge);
        card.append(thumb, head);
        pageGridEl.appendChild(card);
      });

      refreshPageCards();
      renderThumbnails();
    };

    const rotatePages = async (indices, delta) => {
      if (!currentFile) {
        UI.showError('Select a PDF first.');
        return;
      }
      if (!indices.length) {
        UI.showError('Choose at least one page first.');
        return;
      }

      indices.forEach((index) => {
        pageStates[index].rotation = normalizeRotation(pageStates[index].rotation + delta);
      });
      resultFileEl.textContent = '';
      resultEl.classList.add('hidden');
      status(changedSummary(), changedIndices().length ? 'success' : '');
      refreshPageCards();
      await Promise.all([rerenderIndices(indices), renderPreview()]);
    };

    const resetPages = async (indices) => {
      if (!indices.length) {
        UI.showError('Choose at least one page first.');
        return;
      }
      indices.forEach((index) => {
        pageStates[index].rotation = 0;
      });
      resultFileEl.textContent = '';
      resultEl.classList.add('hidden');
      status(changedSummary(), changedIndices().length ? 'success' : '');
      refreshPageCards();
      await Promise.all([rerenderIndices(indices), renderPreview()]);
    };

    const readPdfPageCount = async (bytes) => {
      const PDFLib = await getPdfLib();
      const pdf = await PDFLib.PDFDocument.load(bytes.slice(0));
      return pdf.getPageCount();
    };

    const loadFile = async (file) => {
      if (loadingFile || processing) return;

      loadingFile = true;
      upload.value = '';
      status('Reading PDF locally...');
      resultFileEl.textContent = '';
      resultEl.classList.add('hidden');
      updateControls();

      const validation = await FileHelper.validatePdf(file, MAX_MB);
      if (!validation.ok) {
        loadingFile = false;
        await resetState();
        status(validation.error, 'error');
        UI.showError(validation.error);
        return;
      }

      try {
        const bytes = await file.arrayBuffer();
        const count = await readPdfPageCount(bytes);
        if (count > MAX_PAGES) {
          throw new Error(`This PDF has ${count} pages. Maximum supported is ${MAX_PAGES} pages.`);
        }

        await destroyPdfJsDoc();
        currentFile = file;
        pdfBytes = bytes;
        pageCount = count;
        pageStates = allIndices().map((index) => ({ index, selected: true, rotation: 0 }));
        activePreviewIndex = 0;
        outputNameEl.value = defaultOutputName();
        loadingFile = false;
        status('PDF loaded. Choose a rotation.', 'success');
        updateControls();
        renderPageGrid();
        renderPreview();
      } catch (error) {
        console.warn(error);
        loadingFile = false;
        await resetState();
        const message = isPasswordError(error)
          ? 'This PDF is password protected. Remove the password first with Remove PDF Password, then try again.'
          : error.message || 'Could not read this PDF. It may be damaged.';
        status(message, 'error');
        UI.showError(message);
      }
    };

    const handleDrop = (event) => {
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
    };

    const downloadRotatedPdf = async () => {
      if (!currentFile) {
        UI.showError('Select a PDF first.');
        return;
      }

      const changed = changedIndices();
      if (!changed.length) {
        UI.showError('Rotate the PDF before downloading.');
        return;
      }

      processing = true;
      UI.setLoading(btnDownload, true, 'Download Rotated PDF');
      status('Creating rotated PDF locally...');
      updateControls();

      try {
        const PDFLib = await getPdfLib();
        const source = await PDFLib.PDFDocument.load(pdfBytes.slice(0));
        source.getPages().forEach((page, index) => {
          const delta = pageStates[index]?.rotation || 0;
          if (!delta) return;
          page.setRotation(PDFLib.degrees(normalizeRotation(page.getRotation().angle + delta)));
        });

        const outputBytes = await source.save();
        const filename = cleanPdfName(outputNameEl.value, defaultOutputName());
        FileHelper.downloadBlob(filename, new Blob([outputBytes], { type: 'application/pdf' }));
        resultSummaryEl.textContent = `${changed.length} page${changed.length === 1 ? '' : 's'} rotated.`;
        resultFileEl.textContent = filename;
        resultEl.classList.remove('hidden');
        status('Rotated PDF downloaded.', 'success');
        UI.showSuccess('Rotated PDF downloaded.');
      } catch (error) {
        console.error(error);
        UI.showError('Failed to rotate this PDF. It may be encrypted, damaged, or too large for this browser.');
        status('Export failed. Try a smaller or unlocked PDF.', 'error');
      } finally {
        processing = false;
        UI.setLoading(btnDownload, false, 'Download Rotated PDF');
        updateControls();
      }
    };

    upload.onchange = (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else upload.value = '';
    };

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', handleDrop);

    advancedEl.addEventListener('toggle', renderPageGrid);
    outputNameEl.addEventListener('input', updateControls);

    btnRotateLeft.onclick = () => rotatePages(allIndices(), -90);
    btnRotateRight.onclick = () => rotatePages(allIndices(), 90);
    btnRotate180.onclick = () => rotatePages(allIndices(), 180);
    btnDownload.onclick = downloadRotatedPdf;

    btnSelectAll.onclick = () => {
      pageStates.forEach((page) => { page.selected = true; });
      refreshPageCards();
    };

    btnInvert.onclick = () => {
      pageStates.forEach((page) => { page.selected = !page.selected; });
      refreshPageCards();
    };

    btnSelectedLeft.onclick = () => rotatePages(selectedIndices(), -90);
    btnSelectedRight.onclick = () => rotatePages(selectedIndices(), 90);
    btnSelected180.onclick = () => rotatePages(selectedIndices(), 180);
    btnSelectedReset.onclick = () => resetPages(selectedIndices());

    updateControls();
  },
};
