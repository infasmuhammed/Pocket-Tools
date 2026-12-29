import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib, loadPdfJs } from '../core/lazy.js';
import { lockedMessage } from '../core/pdf-pages.js';

const MAX_FILES = 100;
const MAX_FILE_MB = 200;
const MAX_THUMBNAILS = 80;

const makeId = () => (
  globalThis.crypto && typeof globalThis.crypto.randomUUID === 'function'
    ? globalThis.crypto.randomUUID()
    : String(Date.now()) + '-' + String(Math.random())
);

const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return (value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 1 : 2) + ' MB';
  if (value >= 1024) return Math.round(value / 1024) + ' KB';
  return value + ' B';
};

const plural = (count, singular, pluralText = `${singular}s`) => `${count} ${count === 1 ? singular : pluralText}`;

const normalizeFileName = (value) => {
  const cleaned = String(value || 'Merged-PDF.pdf')
    .trim()
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-')
    .replace(/^\.+$/, '');
  const name = cleaned || 'Merged-PDF.pdf';
  return /\.pdf$/i.test(name) ? name : `${name}.pdf`;
};

const rotateAngle = (angle, delta) => ((angle + delta) % 360 + 360) % 360;

const errorText = (error) => String(error?.message || error || '').toLowerCase();

const encryptedMessage = (error) => {
  const text = errorText(error);
  return text.includes('encrypted') || text.includes('password');
};

const pdfReadError = async (file, error) => {
  if (encryptedMessage(error)) {
    return `${file.name}: ${await lockedMessage(file)}`;
  }
  return `${file.name}: this PDF could not be read. It may be corrupted or too large for this browser.`;
};

const digestBuffer = async (buffer, file) => {
  try {
    if (globalThis.crypto?.subtle) {
      const hash = await globalThis.crypto.subtle.digest('SHA-256', buffer);
      return Array.from(new Uint8Array(hash), (byte) => byte.toString(16).padStart(2, '0')).join('');
    }
  } catch (error) {
    console.warn('PDF duplicate hash failed:', error);
  }
  return `${file.name}:${file.size}:${file.lastModified}`;
};

export default {
  async init() {
    const upload = document.getElementById('mp-upload');
    const dropZone = document.getElementById('mp-drop-zone');
    const statusEl = document.getElementById('mp-status');
    const queuePanelEl = document.getElementById('mp-queue-panel');
    const listEl = document.getElementById('mp-list');
    const btnMerge = document.getElementById('mp-merge');
    const btnClear = document.getElementById('mp-clear');
    const advancedEl = document.getElementById('mp-advanced');
    const outputNameEl = document.getElementById('mp-output-name');
    const btnPreview = document.getElementById('mp-preview-toggle');
    const btnSelectAll = document.getElementById('mp-select-all');
    const pagesListEl = document.getElementById('mp-pages-list');
    const pageHintEl = document.getElementById('mp-page-hint');
    const resultEl = document.getElementById('mp-result');
    const resultSummaryEl = document.getElementById('mp-result-summary');
    const resultFileEl = document.getElementById('mp-result-file');

    if (!upload || !dropZone || !statusEl || !queuePanelEl || !listEl || !btnMerge || !btnClear) return;

    let items = [];
    let draggedFileId = '';
    let draggedPageId = '';
    let previewMode = false;
    let thumbRenderId = 0;
    let importing = false;
    let merging = false;
    let pdfLibPromise = null;

    const getPdfLib = () => {
      if (!pdfLibPromise) pdfLibPromise = loadPdfLib();
      return pdfLibPromise;
    };

    const allPages = () => items.flatMap((item) => item.pages);
    const pagesToMerge = () => allPages().filter((page) => page.selected);
    const totalPages = () => items.reduce((sum, item) => sum + item.pages.length, 0);

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const clearResult = () => {
      resultEl?.classList.add('hidden');
      if (resultSummaryEl) resultSummaryEl.textContent = '';
      if (resultFileEl) resultFileEl.textContent = '';
    };

    const refreshDuplicates = () => {
      const counts = new Map();
      items.forEach((item) => counts.set(item.fingerprint, (counts.get(item.fingerprint) || 0) + 1));
      items.forEach((item) => { item.duplicate = counts.get(item.fingerprint) > 1; });
    };

    const updateControls = () => {
      const hasItems = items.length > 0;
      const busy = importing || merging;
      const includedPages = pagesToMerge().length;
      queuePanelEl.classList.toggle('hidden', !hasItems);
      dropZone.classList.toggle('is-disabled', busy);
      upload.disabled = busy;
      btnMerge.disabled = busy || includedPages < 1;
      btnClear.disabled = busy || !hasItems;
      if (outputNameEl) outputNameEl.disabled = busy;
      if (btnPreview) btnPreview.disabled = busy || !hasItems;
      if (btnSelectAll) btnSelectAll.disabled = busy || !hasItems;
      if (pageHintEl) {
        pageHintEl.textContent = hasItems
          ? `${plural(includedPages, 'page')} included from ${plural(totalPages(), 'page')}.`
          : 'Upload PDFs first.';
      }
    };

    const showMergeResult = (filename, docCount, pageCount, size) => {
      if (!resultEl) return;
      resultEl.classList.remove('hidden');
      if (resultSummaryEl) {
        resultSummaryEl.textContent = `${plural(docCount, 'document')} merged into ${plural(pageCount, 'page')} (${formatBytes(size)}).`;
      }
      if (resultFileEl) resultFileEl.textContent = filename;
    };

    const createPageState = (fileId, count) => Array.from({ length: count }, (_, index) => ({
      id: makeId(),
      fileId,
      sourceIndex: index,
      selected: true,
      rotation: 0,
    }));

    const renderEmpty = (target, text) => {
      const empty = document.createElement('div');
      empty.className = 'empty-state';
      empty.textContent = text;
      target.appendChild(empty);
    };

    const renderFileList = () => {
      listEl.replaceChildren();
      if (!items.length) return;

      items.forEach((item, index) => {
        const row = document.createElement('article');
        row.className = 'file-order-row merge-pdf-file-row merge-pdf-doc-row';
        row.draggable = !merging && !importing;
        row.addEventListener('dragstart', () => { draggedFileId = item.id; });
        row.addEventListener('dragover', (event) => event.preventDefault());
        row.addEventListener('drop', () => {
          if (merging || importing) return;
          const from = items.findIndex((entry) => entry.id === draggedFileId);
          const to = items.findIndex((entry) => entry.id === item.id);
          if (from < 0 || to < 0 || from === to) return;
          const [entry] = items.splice(from, 1);
          items.splice(to, 0, entry);
          clearResult();
          renderAll();
        });

        const number = document.createElement('span');
        number.className = 'merge-pdf-order-number';
        number.textContent = String(index + 1);
        number.setAttribute('aria-hidden', 'true');

        const meta = document.createElement('div');
        meta.className = 'merge-pdf-file-meta';

        const title = document.createElement('strong');
        title.textContent = item.file.name;

        const keptPages = item.pages.filter((page) => page.selected).length;
        const detail = document.createElement('span');
        const keptText = keptPages === item.pageCount ? '' : ` · ${plural(keptPages, 'page')} included`;
        detail.textContent = `${plural(item.pageCount, 'page')} · ${formatBytes(item.file.size)}${keptText}`;
        meta.append(title, detail);

        if (item.duplicate) {
          const duplicate = document.createElement('span');
          duplicate.className = 'merge-pdf-warning-badge';
          duplicate.textContent = 'Duplicate PDF detected';
          meta.appendChild(duplicate);
        }

        const actions = document.createElement('div');
        actions.className = 'row-actions merge-pdf-row-actions';

        const up = document.createElement('button');
        up.className = 'btn btn-secondary';
        up.type = 'button';
        up.textContent = 'Up';
        up.disabled = index === 0 || merging || importing;
        up.onclick = () => moveFile(item.id, -1);

        const down = document.createElement('button');
        down.className = 'btn btn-secondary';
        down.type = 'button';
        down.textContent = 'Down';
        down.disabled = index === items.length - 1 || merging || importing;
        down.onclick = () => moveFile(item.id, 1);

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.disabled = merging || importing;
        remove.onclick = () => removeFile(item.id);

        actions.append(up, down, remove);
        row.append(number, meta, actions);
        listEl.appendChild(row);
      });
    };

    const renderPageList = () => {
      if (!pagesListEl) return;
      pagesListEl.replaceChildren();
      if (!advancedEl?.open) return;
      if (!items.length) {
        renderEmpty(pagesListEl, 'Upload PDFs before using the page organizer.');
        return;
      }

      items.forEach((item) => {
        const section = document.createElement('section');
        section.className = 'merge-pdf-page-group';

        const heading = document.createElement('div');
        heading.className = 'merge-pdf-page-group-head';
        const title = document.createElement('strong');
        title.textContent = item.file.name;
        const detail = document.createElement('span');
        detail.textContent = `${plural(item.pages.filter((page) => page.selected).length, 'page')} included`;
        heading.append(title, detail);

        const grid = document.createElement('div');
        grid.className = 'merge-pdf-page-grid';

        item.pages.forEach((page, index) => {
          const card = document.createElement('article');
          card.className = 'merge-pdf-page-card ui-card';
          card.classList.toggle('is-muted', !page.selected);
          card.draggable = !merging && !importing;
          card.addEventListener('dragstart', () => { draggedPageId = page.id; });
          card.addEventListener('dragover', (event) => event.preventDefault());
          card.addEventListener('drop', () => {
            if (merging || importing) return;
            const from = item.pages.findIndex((entry) => entry.id === draggedPageId);
            const to = item.pages.findIndex((entry) => entry.id === page.id);
            if (from < 0 || to < 0 || from === to) return;
            const [entry] = item.pages.splice(from, 1);
            item.pages.splice(to, 0, entry);
            clearResult();
            renderAll();
          });

          const preview = document.createElement('div');
          preview.className = 'merge-pdf-page-preview';
          preview.dataset.fileId = item.id;
          preview.dataset.pageId = page.id;
          preview.textContent = previewMode ? 'Rendering...' : 'Preview off';

          const meta = document.createElement('div');
          meta.className = 'merge-pdf-page-meta';
          const pageTitle = document.createElement('strong');
          pageTitle.textContent = `Page ${page.sourceIndex + 1}`;
          const pageDetail = document.createElement('span');
          pageDetail.textContent = page.rotation ? `${page.rotation} deg rotation` : 'No rotation';
          meta.append(pageTitle, pageDetail);

          const selectedLabel = document.createElement('label');
          selectedLabel.className = 'merge-pdf-page-select';
          const checkbox = document.createElement('input');
          checkbox.type = 'checkbox';
          checkbox.checked = page.selected;
          checkbox.disabled = merging || importing;
          checkbox.onchange = () => setPageSelected(item.id, page.id, checkbox.checked);
          const checkText = document.createElement('span');
          checkText.textContent = 'Include page';
          selectedLabel.append(checkbox, checkText);

          const actions = document.createElement('div');
          actions.className = 'merge-pdf-page-actions';

          const pageUp = document.createElement('button');
          pageUp.className = 'btn btn-secondary';
          pageUp.type = 'button';
          pageUp.textContent = 'Left';
          pageUp.disabled = index === 0 || merging || importing;
          pageUp.onclick = () => movePage(item.id, page.id, -1);

          const pageDown = document.createElement('button');
          pageDown.className = 'btn btn-secondary';
          pageDown.type = 'button';
          pageDown.textContent = 'Right';
          pageDown.disabled = index === item.pages.length - 1 || merging || importing;
          pageDown.onclick = () => movePage(item.id, page.id, 1);

          const rotateLeft = document.createElement('button');
          rotateLeft.className = 'btn btn-secondary';
          rotateLeft.type = 'button';
          rotateLeft.textContent = 'Rotate Left';
          rotateLeft.disabled = merging || importing;
          rotateLeft.onclick = () => rotatePage(item.id, page.id, -90);

          const rotateRight = document.createElement('button');
          rotateRight.className = 'btn btn-secondary';
          rotateRight.type = 'button';
          rotateRight.textContent = 'Rotate Right';
          rotateRight.disabled = merging || importing;
          rotateRight.onclick = () => rotatePage(item.id, page.id, 90);

          const remove = document.createElement('button');
          remove.className = 'btn btn-secondary';
          remove.type = 'button';
          remove.textContent = 'Remove Page';
          remove.disabled = merging || importing;
          remove.onclick = () => removePage(item.id, page.id);

          actions.append(pageUp, pageDown, rotateLeft, rotateRight, remove);
          card.append(preview, meta, selectedLabel, actions);
          grid.appendChild(card);
        });

        section.append(heading, grid);
        pagesListEl.appendChild(section);
      });
    };

    const renderThumbnails = async () => {
      const renderId = ++thumbRenderId;
      if (!previewMode || !advancedEl?.open || !items.length || !pagesListEl) return;

      let rendered = 0;
      let pdfjsLib = null;
      try {
        pdfjsLib = await loadPdfJs();
      } catch (error) {
        console.error(error);
        UI.showError('Could not load PDF previews. Merging still works.');
        return;
      }

      for (const item of items) {
        if (rendered >= MAX_THUMBNAILS || renderId !== thumbRenderId) break;
        let loading = null;
        try {
          loading = pdfjsLib.getDocument({ data: await item.file.arrayBuffer() });
          const pdf = await loading.promise;
          for (const pageState of item.pages) {
            if (rendered >= MAX_THUMBNAILS || renderId !== thumbRenderId) break;
            const slot = pagesListEl.querySelector(
              `.merge-pdf-page-preview[data-file-id="${item.id}"][data-page-id="${pageState.id}"]`,
            );
            if (!slot) continue;
            const page = await pdf.getPage(pageState.sourceIndex + 1);
            const base = page.getViewport({ scale: 1, rotation: pageState.rotation });
            const scale = Math.min(0.42, 140 / Math.max(base.width, 1));
            const viewport = page.getViewport({ scale, rotation: pageState.rotation });
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(viewport.width);
            canvas.height = Math.round(viewport.height);
            await page.render({ canvasContext: canvas.getContext('2d'), viewport }).promise;
            slot.replaceChildren(canvas);
            rendered += 1;
            await yieldToMain();
          }
        } catch (error) {
          console.error(error);
          pagesListEl.querySelectorAll(`.merge-pdf-page-preview[data-file-id="${item.id}"]`).forEach((slot) => {
            slot.textContent = 'Preview unavailable';
          });
        } finally {
          if (loading?.destroy) loading.destroy();
        }
      }

      if (previewMode && totalPages() > MAX_THUMBNAILS && pageHintEl) {
        pageHintEl.textContent = `Showing thumbnails for the first ${MAX_THUMBNAILS} pages. All page controls still apply.`;
      }
    };

    const renderAll = () => {
      refreshDuplicates();
      renderFileList();
      renderPageList();
      updateControls();
      renderThumbnails();
    };

    function moveFile(id, direction) {
      if (merging || importing) return;
      const index = items.findIndex((item) => item.id === id);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= items.length) return;
      const [item] = items.splice(index, 1);
      items.splice(next, 0, item);
      clearResult();
      renderAll();
    }

    function removeFile(id) {
      if (merging || importing) return;
      items = items.filter((item) => item.id !== id);
      clearResult();
      renderAll();
      setStatus(items.length ? `${plural(items.length, 'PDF')} ready to merge.` : 'No PDFs selected yet.');
    }

    function movePage(fileId, pageId, direction) {
      if (merging || importing) return;
      const item = items.find((entry) => entry.id === fileId);
      if (!item) return;
      const index = item.pages.findIndex((page) => page.id === pageId);
      const next = index + direction;
      if (index < 0 || next < 0 || next >= item.pages.length) return;
      const [page] = item.pages.splice(index, 1);
      item.pages.splice(next, 0, page);
      clearResult();
      renderAll();
    }

    function removePage(fileId, pageId) {
      if (merging || importing) return;
      const item = items.find((entry) => entry.id === fileId);
      if (!item) return;
      item.pages = item.pages.filter((page) => page.id !== pageId);
      if (!item.pages.length) {
        items = items.filter((entry) => entry.id !== fileId);
      }
      clearResult();
      renderAll();
      if (!items.length) setStatus('No PDFs selected yet.');
    }

    function rotatePage(fileId, pageId, delta) {
      if (merging || importing) return;
      const item = items.find((entry) => entry.id === fileId);
      const page = item?.pages.find((entry) => entry.id === pageId);
      if (!page) return;
      page.rotation = rotateAngle(page.rotation, delta);
      clearResult();
      renderAll();
    }

    function setPageSelected(fileId, pageId, selected) {
      if (merging || importing) return;
      const item = items.find((entry) => entry.id === fileId);
      const page = item?.pages.find((entry) => entry.id === pageId);
      if (!page) return;
      page.selected = selected;
      clearResult();
      renderAll();
    }

    const addFiles = async (files) => {
      const incoming = Array.from(files || []);
      try {
        if (importing) {
          setStatus('Still reading PDFs. Please wait.', 'warning');
          return;
        }
        if (!incoming.length) return;

        const remainingSlots = MAX_FILES - items.length;
        if (remainingSlots <= 0) {
          UI.showError(`Maximum ${MAX_FILES} PDFs reached.`);
          return;
        }

        importing = true;
        clearResult();
        updateControls();
        setStatus('Reading PDFs locally...', 'busy');

        const PDFLib = await getPdfLib();
        const accepted = [];

        if (incoming.length > remainingSlots) {
          UI.showError(`Only ${remainingSlots} more PDF${remainingSlots === 1 ? '' : 's'} can be added.`);
        }

        for (const file of incoming.slice(0, remainingSlots)) {
          const validation = await FileHelper.validatePdf(file, MAX_FILE_MB);
          if (!validation.ok) {
            UI.showError(`${file.name}: ${validation.error}`);
            continue;
          }

          try {
            const buffer = await file.arrayBuffer();
            const fingerprint = await digestBuffer(buffer, file);
            const pdf = await PDFLib.PDFDocument.load(buffer);
            const pageCount = pdf.getPageCount();
            if (!pageCount) {
              UI.showError(`${file.name}: this PDF has no pages to merge.`);
              continue;
            }

            const id = makeId();
            accepted.push({
              id,
              file,
              fingerprint,
              pageCount,
              duplicate: false,
              pages: createPageState(id, pageCount),
            });
          } catch (error) {
            console.error(error);
            UI.showError(await pdfReadError(file, error));
          }

          await yieldToMain();
        }

        if (accepted.length) {
          items = items.concat(accepted);
          refreshDuplicates();
          renderAll();
          const duplicateCount = items.filter((item) => item.duplicate).length;
          setStatus(
            duplicateCount
              ? `${plural(accepted.length, 'PDF')} added. Duplicate PDFs detected; you can still merge if intentional.`
              : `${plural(accepted.length, 'PDF')} added. Arrange order, then merge.`,
            duplicateCount ? 'warning' : 'ready',
          );
        } else {
          renderAll();
          setStatus(items.length ? `${plural(items.length, 'PDF')} ready to merge.` : 'No valid PDFs were added.', items.length ? 'ready' : 'warning');
        }
      } finally {
        importing = false;
        upload.value = '';
        // Re-draw the rows: they were drawn while importing, with their buttons disabled.
        renderFileList();
        renderPageList();
        updateControls();
      }
    };

    const handleDrop = (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      const files = Array.from(event.dataTransfer?.files || []);
      if (!files.length) {
        UI.showError('Drop one or more PDF files.');
        return;
      }
      addFiles(files);
    };

    upload.onchange = (event) => addFiles(event.target.files);

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      if (!importing && !merging) dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', handleDrop);

    btnPreview?.addEventListener('click', () => {
      previewMode = !previewMode;
      btnPreview.textContent = previewMode ? 'Hide Page Thumbnails' : 'Generate Page Thumbnails';
      renderAll();
    });

    btnSelectAll?.addEventListener('click', () => {
      allPages().forEach((page) => { page.selected = true; });
      clearResult();
      renderAll();
    });

    btnClear.addEventListener('click', () => {
      if (merging || importing) return;
      items = [];
      previewMode = false;
      thumbRenderId += 1;
      if (btnPreview) btnPreview.textContent = 'Generate Page Thumbnails';
      upload.value = '';
      clearResult();
      renderAll();
      setStatus('No PDFs selected yet.');
    });

    advancedEl?.addEventListener('toggle', () => {
      renderPageList();
      renderThumbnails();
    });

    btnMerge.addEventListener('click', async () => {
      const mergePages = pagesToMerge();
      if (!mergePages.length) {
        UI.showError('Select at least one PDF page to merge.');
        return;
      }

      merging = true;
      clearResult();
      updateControls();
      UI.setLoading(btnMerge, true, 'Merge PDFs');
      setStatus('Merging PDFs locally...', 'busy');

      try {
        const PDFLib = await getPdfLib();
        const mergedPdf = await PDFLib.PDFDocument.create();
        let mergedPageCount = 0;

        for (const item of items) {
          const pagesForFile = item.pages.filter((page) => page.selected);
          if (!pagesForFile.length) continue;

          const source = await PDFLib.PDFDocument.load(await item.file.arrayBuffer());
          const copiedPages = await mergedPdf.copyPages(source, pagesForFile.map((page) => page.sourceIndex));
          copiedPages.forEach((copiedPage, index) => {
            const pageState = pagesForFile[index];
            const existingRotation = copiedPage.getRotation().angle || 0;
            copiedPage.setRotation(PDFLib.degrees(rotateAngle(existingRotation, pageState.rotation)));
            mergedPdf.addPage(copiedPage);
            mergedPageCount += 1;
          });
          await yieldToMain();
        }

        if (!mergedPageCount) throw new Error('No pages were available to merge.');

        const pdfBytes = await mergedPdf.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        const filename = normalizeFileName(outputNameEl?.value);
        FileHelper.downloadBlob(filename, blob);
        showMergeResult(filename, items.length, mergedPageCount, blob.size);
        setStatus('Merged PDF downloaded.', 'ready');
        UI.showSuccess('Merged PDF downloaded.');
      } catch (error) {
        console.error(error);
        const message = encryptedMessage(error)
          ? 'A password-protected PDF cannot be merged here. Remove the password first with Remove PDF Password, then try again.'
          : 'Failed to merge PDFs. One file may be corrupted, damaged, or too large for this browser.';
        setStatus(message, 'error');
        UI.showError(message);
      } finally {
        merging = false;
        UI.setLoading(btnMerge, false, 'Merge PDFs');
        renderFileList();
        renderPageList();
        updateControls();
      }
    });

    renderAll();
  },
};
