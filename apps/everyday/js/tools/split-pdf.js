import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib, loadPdfJs } from '../core/lazy.js';
import { lockedMessage } from '../core/pdf-pages.js';

const MAX_PAGES = 1000;
const MAX_MB = 200;
const MAX_THUMBNAILS = 160;

const makePageId = (index) => `sp-page-${index + 1}`;
const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 1 : 2) + ' MB';
  if (value >= 1024) return Math.round(value / 1024) + ' KB';
  return value + ' B';
};

const plural = (count, singular, pluralText = `${singular}s`) => `${count} ${count === 1 ? singular : pluralText}`;

const cleanBase = (value, fallback = 'Split-PDF') => (
  String(value || fallback)
    .trim()
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-')
    .replace(/\.(pdf|zip)$/i, '')
    .replace(/^\.+$/, '') || fallback
);

const cleanPdfName = (value, fallback = 'Split-PDF.pdf') => {
  const base = cleanBase(value, fallback.replace(/\.pdf$/i, ''));
  return `${base}.pdf`;
};

const cleanZipName = (value, fallback = 'Split-PDF.zip') => {
  const base = cleanBase(value, fallback.replace(/\.zip$/i, ''));
  return `${base}.zip`;
};

const rotateAngle = (angle, delta) => ((angle + delta) % 360 + 360) % 360;

const rangeLabel = (indices) => {
  if (!indices.length) return '-';
  const pages = [...new Set(indices.map((index) => index + 1))].sort((a, b) => a - b);
  const chunks = [];
  let start = pages[0];
  let prev = pages[0];
  for (let i = 1; i <= pages.length; i += 1) {
    const current = pages[i];
    if (current === prev + 1) {
      prev = current;
      continue;
    }
    chunks.push(start === prev ? String(start) : `${start}-${prev}`);
    start = current;
    prev = current;
  }
  return chunks.join(', ');
};

const parsePageList = (value, max) => {
  const pages = new Set();
  const invalid = [];
  String(value || '').split(',').map((part) => part.trim()).filter(Boolean).forEach((part) => {
    if (/[-–—]/.test(part)) {
      const match = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
      if (!match) {
        invalid.push(part);
        return;
      }
      const start = Number.parseInt(match[1], 10);
      const end = Number.parseInt(match[2], 10);
      if (!Number.isInteger(start) || !Number.isInteger(end) || start < 1 || end < start || end > max) {
        invalid.push(part);
        return;
      }
      for (let page = start; page <= end; page += 1) pages.add(page - 1);
      return;
    }

    if (!/^\d+$/.test(part)) {
      invalid.push(part);
      return;
    }
    const page = Number.parseInt(part, 10);
    if (!Number.isInteger(page) || page < 1 || page > max) {
      invalid.push(part);
      return;
    }
    pages.add(page - 1);
  });
  return { indices: Array.from(pages).sort((a, b) => a - b), invalid };
};

const parseSingleRange = (value, max) => {
  const trimmed = String(value || '').trim();
  const match = trimmed.match(/^(\d+)(?:\s*(?:-|–|—|to)\s*(\d+))?$/i);
  if (!match) return { indices: [], error: 'Enter a range like 5-10, or one page like 5.' };
  const start = Number.parseInt(match[1], 10);
  const end = Number.parseInt(match[2] ?? match[1], 10);
  if (start < 1 || end < start || end > max) {
    return { indices: [], error: `Range must be between 1 and ${max}.` };
  }
  const indices = [];
  for (let page = start; page <= end; page += 1) indices.push(page - 1);
  return { indices, error: '' };
};

const errorText = (error) => String(error?.message || error || '').toLowerCase();

const encryptedMessage = (error) => {
  const text = errorText(error);
  return text.includes('encrypted') || text.includes('password');
};

export default {
  async init() {
    const upload = document.getElementById('sp-upload');
    const dropZone = document.getElementById('sp-drop-zone');
    const statusEl = document.getElementById('sp-status');
    const methodCards = Array.from(document.querySelectorAll('input[name="sp-method"]'));
    const workPanelEl = document.getElementById('sp-work-panel');
    const fileSummaryEl = document.getElementById('sp-file-summary');
    const pageHintEl = document.getElementById('sp-page-hint');
    const pagesGroupEl = document.getElementById('sp-pages-group');
    const pagesInputEl = document.getElementById('sp-pages-input');
    const rangeGroupEl = document.getElementById('sp-range-group');
    const rangeEl = document.getElementById('sp-range');
    const pageGridEl = document.getElementById('sp-page-grid');
    const outputNameEl = document.getElementById('sp-output-name');
    const btnGenerate = document.getElementById('sp-generate');
    const btnSelectAll = document.getElementById('sp-select-all');
    const btnInvert = document.getElementById('sp-invert');
    const btnRotateLeft = document.getElementById('sp-rotate-left');
    const btnRotateRight = document.getElementById('sp-rotate-right');
    const resultEl = document.getElementById('sp-result');
    const resultTitleEl = document.getElementById('sp-result-title');
    const resultSummaryEl = document.getElementById('sp-result-summary');
    const resultFileEl = document.getElementById('sp-result-file');

    if (!upload || !dropZone || !statusEl || !workPanelEl || !pageGridEl || !btnGenerate) return;

    let currentFile = null;
    let pageCount = 0;
    let pageStates = [];
    let currentMode = 'pages';
    let loadingFile = false;
    let exporting = false;
    let renderToken = 0;
    let pdfLibPromise = null;

    const getPdfLib = () => {
      if (!pdfLibPromise) pdfLibPromise = loadPdfLib();
      return pdfLibPromise;
    };

    const allIndices = () => Array.from({ length: pageCount }, (_, index) => index);
    const selectedIndices = () => pageStates.filter((page) => page.selected).map((page) => page.index);

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const clearResult = () => {
      resultEl?.classList.add('hidden');
      if (resultTitleEl) resultTitleEl.textContent = '';
      if (resultSummaryEl) resultSummaryEl.textContent = '';
      if (resultFileEl) resultFileEl.textContent = '';
    };

    const showResult = (title, summary, filename) => {
      if (!resultEl) return;
      resultEl.classList.remove('hidden');
      if (resultTitleEl) resultTitleEl.textContent = title;
      if (resultSummaryEl) resultSummaryEl.textContent = summary;
      if (resultFileEl) resultFileEl.textContent = filename;
    };

    const getSelection = () => {
      if (!currentFile || !pageCount) return { indices: [], error: '' };
      if (currentMode === 'pages') {
        const typed = parsePageList(pagesInputEl?.value, pageCount);
        const indices = typed.indices.length ? typed.indices : selectedIndices();
        return {
          indices,
          error: typed.invalid.length ? `Invalid page entry: ${typed.invalid[0]}.` : '',
        };
      }
      if (currentMode === 'range') return parseSingleRange(rangeEl?.value, pageCount);
      return { indices: allIndices(), error: '' };
    };

    const getOutputPlan = () => {
      const selection = getSelection();
      if (selection.error) return { outputs: [], selection, zip: false };
      if (currentMode === 'every-page') {
        const stem = cleanBase(outputNameEl?.value, 'Split-PDF');
        return {
          outputs: selection.indices.map((index) => ({
            name: `${stem}-Page-${index + 1}.pdf`,
            indices: [index],
          })),
          selection,
          zip: true,
        };
      }
      return {
        outputs: selection.indices.length
          ? [{ name: cleanPdfName(outputNameEl?.value), indices: selection.indices }]
          : [],
        selection,
        zip: false,
      };
    };

    const activePageStates = () => {
      const active = new Set(getSelection().indices);
      return pageStates.filter((page) => active.has(page.index));
    };

    const updateMethodCards = () => {
      methodCards.forEach((input) => {
        input.closest('.split-pdf-method-card')?.classList.toggle('is-active', input.checked);
      });
    };

    const updateModeUI = () => {
      const hasFile = Boolean(currentFile);
      const plan = getOutputPlan();
      const selection = plan.selection;
      pagesGroupEl?.classList.toggle('hidden', currentMode !== 'pages');
      rangeGroupEl?.classList.toggle('hidden', currentMode !== 'range');
      workPanelEl.classList.toggle('hidden', !hasFile);

      const busy = loadingFile || exporting;
      upload.disabled = busy;
      dropZone.classList.toggle('is-disabled', busy);
      if (pagesInputEl) pagesInputEl.disabled = busy || !hasFile || currentMode !== 'pages';
      if (rangeEl) rangeEl.disabled = busy || !hasFile || currentMode !== 'range';
      if (outputNameEl) outputNameEl.disabled = busy || !hasFile;
      btnGenerate.disabled = busy || !hasFile || Boolean(selection.error) || !plan.outputs.length;
      btnGenerate.textContent = currentMode === 'every-page' ? 'Download ZIP' : 'Download Split PDF';

      const canSelect = hasFile && currentMode === 'pages' && !busy;
      const hasActive = activePageStates().length > 0;
      if (btnSelectAll) btnSelectAll.disabled = !canSelect;
      if (btnInvert) btnInvert.disabled = !canSelect;
      if (btnRotateLeft) btnRotateLeft.disabled = busy || !hasFile || !hasActive;
      if (btnRotateRight) btnRotateRight.disabled = busy || !hasFile || !hasActive;

      if (fileSummaryEl) {
        fileSummaryEl.textContent = currentFile
          ? `${currentFile.name} · ${plural(pageCount, 'page')} · ${formatBytes(currentFile.size)}`
          : 'Upload a PDF to begin.';
      }

      if (pageHintEl) {
        if (!hasFile) {
          pageHintEl.textContent = 'Page thumbnails appear after upload.';
        } else if (selection.error) {
          pageHintEl.textContent = selection.error;
        } else if (currentMode === 'every-page') {
          pageHintEl.textContent = `${plural(pageCount, 'page')} will export as separate PDFs in a ZIP.`;
        } else {
          pageHintEl.textContent = `${plural(selection.indices.length, 'page')} selected: ${rangeLabel(selection.indices)}.`;
        }
      }
    };

    const updatePageCards = () => {
      const selection = getSelection();
      const selectedSet = new Set(selection.indices);
      const canToggle = currentMode === 'pages' && !loadingFile && !exporting;

      pageGridEl.querySelectorAll('.split-pdf-page-card').forEach((card) => {
        const index = Number.parseInt(card.dataset.pageIndex, 10);
        const selected = selectedSet.has(index);
        card.classList.toggle('is-selected', selected);
        card.classList.toggle('is-readonly', !canToggle);
        const checkbox = card.querySelector('input[type="checkbox"]');
        if (checkbox) {
          checkbox.checked = selected;
          checkbox.disabled = !canToggle;
        }
      });
      updateModeUI();
    };

    const syncPageInputFromSelection = () => {
      if (pagesInputEl && currentMode === 'pages') {
        pagesInputEl.value = rangeLabel(selectedIndices()) === '-' ? '' : rangeLabel(selectedIndices());
      }
    };

    const togglePage = (index, checked) => {
      const page = pageStates[index];
      if (!page || currentMode !== 'pages' || loadingFile || exporting) return;
      page.selected = checked;
      syncPageInputFromSelection();
      clearResult();
      updatePageCards();
    };

    const renderPageGrid = () => {
      pageGridEl.replaceChildren();
      if (!currentFile || !pageStates.length) return;

      pageStates.forEach((page) => {
        const card = document.createElement('label');
        card.className = 'split-pdf-page-card ui-card';
        card.dataset.pageIndex = String(page.index);
        card.htmlFor = makePageId(page.index);

        const preview = document.createElement('div');
        preview.className = 'split-pdf-page-thumb';
        preview.dataset.pageIndex = String(page.index);
        preview.textContent = page.index < MAX_THUMBNAILS ? 'Rendering...' : 'Preview limited';

        const row = document.createElement('div');
        row.className = 'split-pdf-page-row';
        const checkbox = document.createElement('input');
        checkbox.id = makePageId(page.index);
        checkbox.type = 'checkbox';
        checkbox.onchange = () => togglePage(page.index, checkbox.checked);

        const title = document.createElement('strong');
        title.textContent = `Page ${page.index + 1}`;

        const rotation = document.createElement('span');
        rotation.className = 'split-pdf-page-rotation';
        rotation.dataset.rotationFor = String(page.index);
        rotation.textContent = page.rotation ? `${page.rotation} deg` : '';

        row.append(checkbox, title, rotation);
        card.append(preview, row);
        pageGridEl.appendChild(card);
      });

      updatePageCards();
      renderThumbnails();
    };

    const updateRotationLabels = () => {
      pageStates.forEach((page) => {
        const label = pageGridEl.querySelector(`.split-pdf-page-rotation[data-rotation-for="${page.index}"]`);
        if (label) label.textContent = page.rotation ? `${page.rotation} deg` : '';
      });
    };

    const renderThumbnails = async () => {
      const token = ++renderToken;
      if (!currentFile || !pageStates.length) return;

      let loading = null;
      try {
        const pdfjsLib = await loadPdfJs();
        loading = pdfjsLib.getDocument({ data: await currentFile.arrayBuffer() });
        const pdf = await loading.promise;
        const renderable = pageStates.slice(0, MAX_THUMBNAILS);
        for (const pageState of renderable) {
          if (token !== renderToken) break;
          const slot = pageGridEl.querySelector(`.split-pdf-page-thumb[data-page-index="${pageState.index}"]`);
          if (!slot) continue;
          const page = await pdf.getPage(pageState.index + 1);
          const base = page.getViewport({ scale: 1, rotation: pageState.rotation });
          const scale = Math.min(0.34, 118 / Math.max(base.width, 1));
          const viewport = page.getViewport({ scale, rotation: pageState.rotation });
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(viewport.width);
          canvas.height = Math.round(viewport.height);
          await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
          slot.replaceChildren(canvas);
          await yieldToMain();
        }
        if (pageCount > MAX_THUMBNAILS && pageHintEl) {
          pageHintEl.textContent = `Showing thumbnails for the first ${MAX_THUMBNAILS} pages. All pages remain selectable.`;
        }
      } catch (error) {
        console.error(error);
        UI.showError('Could not render page thumbnails. Splitting still works.');
        pageGridEl.querySelectorAll('.split-pdf-page-thumb').forEach((slot) => {
          slot.textContent = 'Preview unavailable';
        });
      } finally {
        if (loading?.destroy) loading.destroy();
      }
    };

    const resetFile = () => {
      currentFile = null;
      pageCount = 0;
      pageStates = [];
      upload.value = '';
      pageGridEl.replaceChildren();
      if (pagesInputEl) pagesInputEl.value = '';
      if (rangeEl) rangeEl.value = '';
      clearResult();
      updateModeUI();
      setStatus('No PDF selected yet.');
    };

    const loadFile = async (file) => {
      try {
        if (loadingFile || exporting) return;
        loadingFile = true;
        clearResult();
        updateModeUI();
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
          const message = 'This PDF has no pages to split.';
          resetFile();
          setStatus(message, 'error');
          UI.showError(message);
          return;
        }
        if (count > MAX_PAGES) {
          const message = `This PDF has ${count} pages. Maximum supported is ${MAX_PAGES} pages.`;
          resetFile();
          setStatus(message, 'error');
          UI.showError(message);
          return;
        }

        currentFile = file;
        pageCount = count;
        pageStates = allIndices().map((index) => ({
          index,
          selected: false,
          rotation: 0,
        }));
        if (rangeEl) rangeEl.value = count === 1 ? '1-1' : `1-${count}`;
        if (pagesInputEl) pagesInputEl.value = '';
        renderPageGrid();
        setStatus(`${file.name} loaded. Choose a method and select pages.`, 'ready');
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
        updateModeUI();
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

    const makePdfBlob = async (PDFLib, source, output) => {
      const pdf = await PDFLib.PDFDocument.create();
      const copiedPages = await pdf.copyPages(source, output.indices);
      copiedPages.forEach((page, index) => {
        const pageState = pageStates[output.indices[index]];
        if (pageState?.rotation) {
          const existingRotation = page.getRotation().angle || 0;
          page.setRotation(PDFLib.degrees(rotateAngle(existingRotation, pageState.rotation)));
        }
        pdf.addPage(page);
      });
      const pdfBytes = await pdf.save();
      return new Blob([pdfBytes], { type: 'application/pdf' });
    };

    upload.onchange = (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else upload.value = '';
    };

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (!loadingFile && !exporting) dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', handleDrop);

    methodCards.forEach((input) => {
      input.addEventListener('change', () => {
        if (!input.checked) return;
        currentMode = input.value;
        clearResult();
        updateMethodCards();
        updatePageCards();
      });
    });

    [pagesInputEl, rangeEl, outputNameEl].filter(Boolean).forEach((input) => {
      input.addEventListener('input', () => {
        if (input === pagesInputEl && currentMode === 'pages') {
          const typed = parsePageList(pagesInputEl.value, pageCount);
          if (!typed.invalid.length) {
            const typedSet = new Set(typed.indices);
            pageStates.forEach((page) => { page.selected = typedSet.has(page.index); });
          }
        }
        clearResult();
        updatePageCards();
      });
    });

    btnSelectAll?.addEventListener('click', () => {
      if (!currentFile || currentMode !== 'pages') return;
      pageStates.forEach((page) => { page.selected = true; });
      syncPageInputFromSelection();
      clearResult();
      updatePageCards();
    });

    btnInvert?.addEventListener('click', () => {
      if (!currentFile || currentMode !== 'pages') return;
      pageStates.forEach((page) => { page.selected = !page.selected; });
      syncPageInputFromSelection();
      clearResult();
      updatePageCards();
    });

    const rotateActivePages = (delta) => {
      if (!currentFile) return;
      activePageStates().forEach((page) => { page.rotation = rotateAngle(page.rotation, delta); });
      clearResult();
      updateRotationLabels();
      renderThumbnails();
      updatePageCards();
    };

    btnRotateLeft?.addEventListener('click', () => rotateActivePages(-90));
    btnRotateRight?.addEventListener('click', () => rotateActivePages(90));

    btnGenerate.addEventListener('click', async () => {
      if (!currentFile) {
        UI.showError('Select a PDF first.');
        return;
      }

      const plan = getOutputPlan();
      if (plan.selection.error) {
        UI.showError(plan.selection.error);
        return;
      }
      if (!plan.outputs.length) {
        UI.showError(currentMode === 'pages' ? 'Select at least one page to export.' : 'Enter a valid page range.');
        return;
      }

      exporting = true;
      clearResult();
      updateModeUI();
      UI.setLoading(btnGenerate, true, currentMode === 'every-page' ? 'Download ZIP' : 'Download Split PDF');
      setStatus('Preparing download locally...', 'busy');

      try {
        const PDFLib = await getPdfLib();
        const source = await PDFLib.PDFDocument.load(await currentFile.arrayBuffer());

        if (plan.zip) {
          const entries = [];
          for (const output of plan.outputs) {
            entries.push({ name: output.name, blob: await makePdfBlob(PDFLib, source, output) });
            await yieldToMain();
          }
          const filename = cleanZipName(outputNameEl?.value, 'Split-PDF.zip');
          await FileHelper.downloadZip(filename, entries);
          showResult('Split PDFs downloaded', `${plural(entries.length, 'PDF')} exported in a ZIP.`, filename);
          setStatus('Split PDFs downloaded as a ZIP.', 'ready');
          UI.showSuccess('Split PDFs downloaded as a ZIP.');
        } else {
          const output = plan.outputs[0];
          const blob = await makePdfBlob(PDFLib, source, output);
          FileHelper.downloadBlob(output.name, blob);
          showResult('Split PDF downloaded', `${plural(output.indices.length, 'page')} exported into one PDF (${formatBytes(blob.size)}).`, output.name);
          setStatus('Split PDF downloaded.', 'ready');
          UI.showSuccess('Split PDF downloaded.');
        }
      } catch (error) {
        console.error(error);
        const message = encryptedMessage(error)
          ? await lockedMessage(currentFile)
          : 'Failed to split this PDF. It may be corrupted, damaged, or too large for this browser.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        exporting = false;
        UI.setLoading(btnGenerate, false, currentMode === 'every-page' ? 'Download ZIP' : 'Download Split PDF');
        updateModeUI();
      }
    });

    updateMethodCards();
    updateModeUI();
  },
};
