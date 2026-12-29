import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_FILES = 100;
const MAX_BATCH_BYTES = 500 * 1024 * 1024;
const MAX_ZIP_BYTES = 300 * 1024 * 1024;
const MIN_TARGET_DIMENSION = 16;
const ENCODABLE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/avif']);
const MIME_EXTENSIONS = {
  'image/jpeg': 'jpg',
  'image/png': 'png',
  'image/webp': 'webp',
  'image/avif': 'avif',
};
const MIME_LABELS = {
  'image/jpeg': 'JPEG',
  'image/png': 'PNG',
  'image/webp': 'WebP',
  'image/avif': 'AVIF',
  'image/gif': 'GIF',
  'image/bmp': 'BMP',
  'image/heic': 'HEIC/HEIF',
};
const LEVEL_QUALITIES = {
  light: 0.88,
  balanced: 0.78,
  strong: 0.62,
  smallest: 0.42,
};
const yieldToMain = () => new Promise(resolve => setTimeout(resolve, 0));

let cleanupCurrentInstance = null;

class CancelledError extends Error {
  constructor() {
    super('Processing cancelled.');
    this.name = 'CancelledError';
  }
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit++;
  }
  return `${value.toFixed(unit === 0 ? 0 : value >= 100 ? 0 : 1)} ${units[unit]}`;
}

function baseName(name) {
  return String(name || 'image').replace(/\.[^/.]+$/, '');
}

function safeNamePart(value) {
  return String(value || '')
    .trim()
    .replace(/\.[^/.]+$/, '')
    .replace(/[\\/:*?"<>|\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80);
}

function outputName(file, mime, id, customStem = '', batchSize = 1) {
  const custom = safeNamePart(customStem);
  // Duplicate names inside a batch ZIP are numbered by FileHelper.createZip.
  const stem = custom || `${safeNamePart(baseName(file.name)) || 'image'}-optimized`;
  return `${stem}.${MIME_EXTENSIONS[mime] || 'png'}`;
}

function ratioText(original, output) {
  if (!Number.isFinite(original) || original === 0) return '0%';
  if (!Number.isFinite(output)) return '0%';
  const percentage = ((original - output) / original) * 100;
  if (Math.abs(percentage) < 0.05) return 'same size';
  return `${Math.abs(percentage).toFixed(1)}% ${percentage >= 0 ? 'smaller' : 'larger'}`;
}

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function normalizeHexColor(value) {
  return /^#[0-9a-f]{6}$/i.test(String(value || '')) ? value : '#ffffff';
}

function extractJpegExifSegments(bytes) {
  if (bytes.length < 4 || bytes[0] !== 0xff || bytes[1] !== 0xd8) return [];
  const segments = [];
  let offset = 2;
  while (offset + 4 <= bytes.length && bytes[offset] === 0xff) {
    while (bytes[offset] === 0xff) offset++;
    const marker = bytes[offset];
    if (marker === 0xda || marker === 0xd9) break;
    if (offset + 3 >= bytes.length) break;
    const length = (bytes[offset + 1] << 8) | bytes[offset + 2];
    const start = offset - 1;
    const end = offset + 1 + length;
    if (length < 2 || end > bytes.length) break;
    const isExif = marker === 0xe1
      && bytes[offset + 3] === 0x45
      && bytes[offset + 4] === 0x78
      && bytes[offset + 5] === 0x69
      && bytes[offset + 6] === 0x66
      && bytes[offset + 7] === 0x00
      && bytes[offset + 8] === 0x00;
    if (isExif) segments.push(bytes.slice(start, end));
    offset = end;
  }
  return segments;
}

async function preserveJpegExif(sourceFile, outputBlob) {
  try {
    const sourceBytes = new Uint8Array(await sourceFile.slice(0, 2 * 1024 * 1024).arrayBuffer());
    const segments = extractJpegExifSegments(sourceBytes);
    if (!segments.length) return outputBlob;

    const outputBytes = new Uint8Array(await outputBlob.arrayBuffer());
    if (outputBytes.length < 2 || outputBytes[0] !== 0xff || outputBytes[1] !== 0xd8) return outputBlob;
    return new Blob([outputBytes.slice(0, 2), ...segments, outputBytes.slice(2)], { type: 'image/jpeg' });
  } catch {
    return outputBlob;
  }
}

function resizeDimensions(width, height, settings) {
  const fitWithinSafeArea = (nextWidth, nextHeight) => {
    let finalW = Math.max(1, Math.round(nextWidth));
    let finalH = Math.max(1, Math.round(nextHeight));
    const maxArea = 16_777_216;
    let safetyScaled = false;
    if (finalW * finalH > maxArea) {
      const safeScale = Math.sqrt(maxArea / (finalW * finalH));
      finalW = Math.max(1, Math.floor(finalW * safeScale));
      finalH = Math.max(1, Math.floor(finalH * safeScale));
      safetyScaled = true;
    }
    return { width: finalW, height: finalH, safetyScaled };
  };

  const mode = settings.resizeMode;
  const value = settings.resizeValue;
  if (mode === 'original') return fitWithinSafeArea(width, height);

  if (mode.startsWith('preset-')) {
    const targetWidth = Number(mode.split('-')[1]);
    if (width <= targetWidth) return fitWithinSafeArea(width, height);
    const scale = targetWidth / width;
    return fitWithinSafeArea(targetWidth, height * scale);
  }

  if (mode === 'percent') {
    const scale = clamp(value, 1, 500) / 100;
    return fitWithinSafeArea(width * scale, height * scale);
  }

  if (!settings.lockAspect && ['width', 'height'].includes(mode)) {
    return fitWithinSafeArea(value, settings.resizeValueHeight);
  }

  if (mode === 'width') {
    const nextWidth = Math.max(1, Math.round(value));
    return fitWithinSafeArea(nextWidth, height * (nextWidth / width));
  }

  if (mode === 'height') {
    const nextHeight = Math.max(1, Math.round(value));
    return fitWithinSafeArea(width * (nextHeight / height), nextHeight);
  }

  return fitWithinSafeArea(width, height);
}

export default {
  init() {
    cleanupCurrentInstance?.();

    const root = document.querySelector('.image-compressor-tool');
    const upload = document.getElementById('ic-upload');
    const dropZone = document.getElementById('ic-drop-zone');
    const compressionModeEl = document.getElementById('ic-compression-mode');
    const levelEl = document.getElementById('ic-level');
    const levelGroup = document.getElementById('ic-level-group');
    const formatEl = document.getElementById('ic-format');
    const resizeModeEl = document.getElementById('ic-resize-mode');
    const resizeValueEl = document.getElementById('ic-resize-value');
    const resizeValueGroup = document.getElementById('ic-resize-value-group');
    const resizeValueLabel = document.getElementById('ic-resize-value-label');
    const resizeValueHeightEl = document.getElementById('ic-resize-value-height');
    const resizeValueHeightGroup = document.getElementById('ic-resize-value-height-group');
    const lockAspectEl = document.getElementById('ic-lock-aspect');
    const lockAspectCheck = lockAspectEl.closest('.ic-check');
    const fineTuneEl = document.getElementById('ic-fine-tune');
    const stripMetadataEl = document.getElementById('ic-strip-metadata');
    const filenameEl = document.getElementById('ic-filename');
    const jpegBackgroundEl = document.getElementById('ic-jpeg-bg');
    const qualityEl = document.getElementById('ic-quality');
    const qualityVal = document.getElementById('ic-quality-val');
    const targetKbEl = document.getElementById('ic-target-kb');
    const targetGroup = document.getElementById('ic-target-group');
    const btnProcess = document.getElementById('ic-process');
    const btnCancel = document.getElementById('ic-cancel');
    const btnClear = document.getElementById('ic-clear');
    const btnSelectAll = document.getElementById('ic-select-all');
    const btnDownloadSelected = document.getElementById('ic-download-selected');
    const btnDownloadAll = document.getElementById('ic-download-all');
    const fileCountEl = document.getElementById('ic-file-count');
    const originalSizeEl = document.getElementById('ic-original-size');
    const outputSizeEl = document.getElementById('ic-output-size');
    const savedSizeEl = document.getElementById('ic-saved-size');
    const selectionCountEl = document.getElementById('ic-selection-count');
    const statusEl = document.getElementById('ic-status');
    const summaryRow = document.getElementById('ic-summary-row');
    const queuePanel = document.getElementById('ic-queue-panel');
    const emptyEl = document.getElementById('ic-empty');
    const listEl = document.getElementById('ic-list');
    const previewPanel = document.getElementById('ic-preview-panel');
    const previewName = document.getElementById('ic-preview-name');
    const previewOriginal = document.getElementById('ic-preview-original');
    const previewOutput = document.getElementById('ic-preview-output');
    const previewOriginalMeta = document.getElementById('ic-preview-original-meta');
    const previewOutputMeta = document.getElementById('ic-preview-output-meta');
    const canvas = document.getElementById('ic-canvas');
    let ctx = null;
    if (canvas) {
      try {
        ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'display-p3' });
      } catch {
        ctx = null;
      }
      if (!ctx) {
        try {
          ctx = canvas.getContext('2d', { alpha: true, colorSpace: 'srgb' });
        } catch {
          ctx = null;
        }
      }
      if (!ctx) ctx = canvas.getContext('2d', { alpha: true });
    }

    if (!root || !ctx) {
      UI.showError('Image processing is unavailable in this browser.');
      return;
    }

    let active = true;
    let items = [];
    let importing = false;
    let processing = false;
    let zipDownloading = false;
    let cancelRequested = false;
    let settingsRevision = 0;
    let previewItem = null;
    let previousResizeMode = resizeModeEl.value;
    let suppressForcedControlSync = false;
    const outputSupport = new Map();
    const cleanupFns = [];

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      cleanupFns.push(() => target.removeEventListener(type, handler, options));
    };

    const setStatus = (message) => {
      if (active) statusEl.textContent = message;
    };

    const releaseOutput = (item) => {
      if (item.output?.url) URL.revokeObjectURL(item.output.url);
      item.output = null;
    };

    const releaseItem = (item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      releaseOutput(item);
      item.file = null;
      item.rowEl = null;
    };

    const resetCanvas = () => {
      canvas.width = 0;
      canvas.height = 0;
      canvas.width = 1;
      canvas.height = 1;
      ctx.clearRect(0, 0, 1, 1);
    };

    const checkCancelled = () => {
      if (cancelRequested || !active) throw new CancelledError();
    };

    const checkFormatSupport = async (mime) => {
      try {
        const test = document.createElement('canvas');
        test.width = 2;
        test.height = 2;
        const blob = await new Promise(resolve => test.toBlob(resolve, mime, 0.8));
        return Boolean(blob && blob.type === mime);
      } catch {
        return false;
      }
    };

    const updateFormatSupport = async () => {
      const mimes = ['image/jpeg', 'image/png', 'image/webp', 'image/avif'];
      const results = await Promise.all(mimes.map(async mime => [mime, await checkFormatSupport(mime)]));
      if (!active) return;
      for (const [mime, supported] of results) outputSupport.set(mime, supported);

      for (const option of formatEl.options) {
        if (option.value === 'original') continue;
        const supported = Boolean(outputSupport.get(option.value));
        option.disabled = !supported;
        option.textContent = option.textContent.replace(' (unsupported)', '') + (supported ? '' : ' (unsupported)');
      }

      if (formatEl.selectedOptions[0]?.disabled) formatEl.value = 'original';
      updateControls();
    };

    const resolvedOutput = (item, requestedMime, settings) => {
      if (requestedMime !== 'original') {
        return { mime: requestedMime, note: '' };
      }

      const sourceMime = item.inspection.mime;
      if (sourceMime === 'image/png' && settings.compressionMode === 'target') {
        return {
          mime: 'image/jpeg',
          note: 'PNG does not support target size compression, converted to JPEG.',
        };
      }
      if (ENCODABLE_MIMES.has(sourceMime) && outputSupport.get(sourceMime) !== false) {
        return { mime: sourceMime, note: '' };
      }

      const fallbackMime = settings.compressionMode === 'target'
        ? 'image/jpeg'
        : outputSupport.get('image/webp') === false
          ? 'image/jpeg'
          : 'image/webp';
      return {
        mime: fallbackMime,
        note: `${MIME_LABELS[sourceMime] || 'Source format'} cannot be re-encoded by this browser, so this result uses ${MIME_LABELS[fallbackMime]}.`,
      };
    };

    const updatePreview = () => {
      const item = previewItem;
      previewPanel.classList.toggle('hidden', !item?.output);
      if (!item?.output) {
        previewOriginal.removeAttribute('src');
        previewOutput.removeAttribute('src');
        return;
      }

      previewName.textContent = item.file.name;
      previewOriginal.src = item.previewUrl;
      previewOriginalMeta.textContent = formatBytes(item.file.size);
      previewOutput.src = item.output.url;
      previewOutput.classList.remove('hidden');
      const note = item.output.note ? ` · ${item.output.note}` : '';
      previewOutputMeta.textContent = `${formatBytes(item.output.blob.size)} · ${ratioText(item.file.size, item.output.blob.size)} · ${item.output.width}x${item.output.height}${note}`;
    };

    const itemStatus = (item) => {
      if (item.status === 'reading') return 'Reading dimensions…';
      if (item.status === 'processing') return 'Processing locally…';
      if (item.error) return item.error;
      if (item.output) {
        const stale = item.stale ? ' · settings changed' : '';
        const note = item.output.note ? ` · ${item.output.note}` : '';
        return `${formatBytes(item.file.size)} → ${formatBytes(item.output.blob.size)} · ${ratioText(item.file.size, item.output.blob.size)}${stale}${note}`;
      }
      return `${formatBytes(item.file.size)} · ready`;
    };

    const updateItemDOM = (item) => {
      const row = item.rowEl;
      if (!row?.isConnected) return;

      row.classList.toggle('is-stale', Boolean(item.stale && item.output));
      row.classList.toggle('is-active', previewItem === item);
      row.setAttribute('aria-label', `Preview ${item.file.name}`);

      const details = row.querySelector('.image-row-meta span');
      if (details) {
        details.textContent = itemStatus(item);
        details.classList.toggle('status-error', Boolean(item.error));
      }

      const select = row.querySelector('.ic-row-select');
      if (select) {
        select.checked = item.selected;
        select.disabled = processing;
      }

      const compare = row.querySelector('[data-action="compare"]');
      if (compare) compare.disabled = processing || !item.output;

      const download = row.querySelector('[data-action="download"]');
      if (download) download.disabled = processing || !item.output;

      const remove = row.querySelector('[data-action="remove"]');
      if (remove) remove.disabled = processing;
    };

    const activatePreview = (item) => {
      const previous = previewItem;
      previewItem = item || null;
      if (previous && previous !== item) updateItemDOM(previous);
      if (item) updateItemDOM(item);
      updatePreview();
    };

    const renderList = () => {
      listEl.replaceChildren();

      for (const item of items) {
        const row = document.createElement('article');
        row.className = 'image-row ic-image-row';
        row.classList.toggle('is-stale', Boolean(item.stale && item.output));
        row.classList.toggle('is-active', previewItem === item);
        row.tabIndex = 0;
        row.setAttribute('aria-label', `Preview ${item.file.name}`);

        const select = document.createElement('input');
        select.type = 'checkbox';
        select.className = 'ic-row-select';
        select.checked = item.selected;
        select.disabled = processing;
        select.setAttribute('aria-label', `Select ${item.file.name}`);
        select.addEventListener('click', event => event.stopPropagation());
        select.addEventListener('change', () => {
          item.selected = select.checked;
          updateSummary();
        });

        const image = document.createElement('img');
        image.src = item.previewUrl;
        image.alt = '';
        image.onerror = () => {
          const thumb = document.createElement('div');
          thumb.className = 'file-thumb';
          thumb.textContent = item.inspection.format.toUpperCase();
          image.replaceWith(thumb);
        };

        const meta = document.createElement('div');
        meta.className = 'image-row-meta';
        const title = document.createElement('strong');
        title.textContent = item.file.name;
        const details = document.createElement('span');
        details.textContent = itemStatus(item);
        details.classList.toggle('status-error', Boolean(item.error));
        meta.append(title, details);

        const actions = document.createElement('div');
        actions.className = 'image-row-actions';

        const previewButton = document.createElement('button');
        previewButton.className = 'btn btn-secondary';
        previewButton.dataset.action = 'compare';
        previewButton.textContent = 'Compare';
        previewButton.disabled = processing || !item.output;
        previewButton.addEventListener('click', event => {
          event.stopPropagation();
          activatePreview(item);
        });
        actions.appendChild(previewButton);

        const download = document.createElement('button');
        download.className = 'btn btn-secondary';
        download.dataset.action = 'download';
        download.textContent = 'Download';
        download.disabled = processing || !item.output;
        download.addEventListener('click', event => {
          event.stopPropagation();
          if (item.output) FileHelper.downloadBlob(item.output.name, item.output.blob);
        });
        actions.appendChild(download);

        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.dataset.action = 'remove';
        remove.textContent = 'Remove';
        remove.disabled = processing;
        remove.addEventListener('click', event => {
          event.stopPropagation();
          if (previewItem === item) previewItem = items.find(candidate => candidate !== item) || null;
          items = items.filter(candidate => candidate !== item);
          releaseItem(item);
          renderList();
          updatePreview();
          setStatus(`${items.length} image${items.length === 1 ? '' : 's'} in the queue.`);
        });
        actions.appendChild(remove);

        row.addEventListener('click', () => {
          activatePreview(item);
        });
        row.addEventListener('keydown', event => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault();
            activatePreview(item);
          }
        });

        row.append(select, image, meta, actions);
        item.rowEl = row;
        listEl.appendChild(row);
      }

      updateSummary();
    };

    const updateSummary = () => {
      const originalTotal = items.reduce((sum, item) => sum + (item.file?.size || 0), 0);
      const processed = items.filter(item => item.output);
      const processedOriginalTotal = processed.reduce((sum, item) => sum + item.file.size, 0);
      const outputTotal = processed.reduce((sum, item) => sum + item.output.blob.size, 0);
      const selectedCount = items.filter(item => item.selected).length;
      const selectedReady = items.filter(item => item.selected && item.output);

      fileCountEl.textContent = `${items.length} / ${MAX_FILES}`;
      originalSizeEl.textContent = formatBytes(originalTotal);
      outputSizeEl.textContent = formatBytes(outputTotal);
      savedSizeEl.textContent = processedOriginalTotal
        ? `${(((processedOriginalTotal - outputTotal) / processedOriginalTotal) * 100).toFixed(1)}%`
        : '0%';
      selectionCountEl.textContent = `${selectedCount} selected`;
      queuePanel?.classList.toggle('hidden', items.length === 0);
      summaryRow?.classList.toggle('hidden', processed.length === 0);
      emptyEl.classList.toggle('hidden', items.length > 0);
      btnSelectAll.disabled = processing || !items.length;
      btnSelectAll.textContent = items.length && selectedCount === items.length ? 'Deselect all' : 'Select all';
      btnDownloadSelected.disabled = processing || zipDownloading || !selectedReady.length;
      btnDownloadAll.disabled = processing || zipDownloading || !processed.length;
      btnProcess.disabled = processing || importing || !items.length;
      btnProcess.textContent = processing
        ? 'Processing...'
        : items.some(item => item.output && item.stale)
          ? 'Reprocess images'
          : 'Process images';
    };

    const setProcessingState = (state) => {
      processing = state;
      for (const control of [upload, compressionModeEl, levelEl, formatEl, resizeModeEl, resizeValueEl, resizeValueHeightEl, lockAspectEl, fineTuneEl, stripMetadataEl, filenameEl, jpegBackgroundEl, qualityEl, targetKbEl, btnClear]) {
        if (control) control.disabled = state;
      }
      btnCancel.classList.toggle('hidden', !state);
      btnCancel.disabled = !state;
      dropZone.classList.toggle('is-disabled', state);
      updateControls();
      for (const item of items) updateItemDOM(item);
      updateSummary();
    };

    const updateControls = () => {
      const explicitPng = formatEl.value === 'image/png';
      const targetOption = compressionModeEl.querySelector('option[value="target"]');
      targetOption.disabled = explicitPng;
      targetOption.textContent = explicitPng ? 'Target file size (not available for PNG)' : 'Target file size';
      const forcedPngQuick = explicitPng && compressionModeEl.value === 'target';
      if (forcedPngQuick) compressionModeEl.value = 'quick';

      const levelActive = compressionModeEl.value !== 'target';
      const qualityActive = levelActive && fineTuneEl.checked && !explicitPng;
      const targetActive = compressionModeEl.value === 'target';
      levelGroup.classList.toggle('hidden', !levelActive);
      levelEl.disabled = processing || !levelActive;
      fineTuneEl.disabled = processing || !levelActive || explicitPng;
      qualityEl.disabled = processing || !qualityActive;
      targetKbEl.disabled = processing || !targetActive;
      levelGroup.classList.toggle('is-disabled', !levelActive);
      qualityEl.closest('.input-group')?.classList.toggle('is-disabled', !qualityActive);
      fineTuneEl.closest('.ic-check')?.classList.toggle('is-disabled', fineTuneEl.disabled);
      targetGroup.classList.toggle('is-disabled', !targetActive);
      targetGroup.classList.toggle('hidden', !targetActive);

      const resizeMode = resizeModeEl.value;
      const customResize = ['width', 'height', 'percent'].includes(resizeMode);
      const unlockedDimensions = ['width', 'height'].includes(resizeMode) && !lockAspectEl.checked;
      resizeValueGroup.classList.toggle('hidden', !customResize);
      resizeValueHeightGroup.classList.toggle('hidden', !unlockedDimensions);
      resizeValueEl.disabled = processing || !customResize;
      resizeValueHeightEl.disabled = processing || !unlockedDimensions;
      lockAspectEl.disabled = processing || !['width', 'height'].includes(resizeMode);
      lockAspectCheck?.classList.toggle('is-disabled', lockAspectEl.disabled);
      resizeValueLabel.textContent = unlockedDimensions
        ? 'Width (px)'
        : resizeMode === 'height'
        ? 'Height (px)'
        : resizeMode === 'percent'
          ? 'Scale (%)'
          : 'Width (px)';
      resizeValueEl.max = resizeMode === 'percent' ? '500' : '';

      if (forcedPngQuick && !suppressForcedControlSync) {
        markOutputsStale();
      }
    };

    const markOutputsStale = () => {
      settingsRevision += 1;
      for (const item of items) {
        item.error = '';
        if (item.output) item.stale = true;
        updateItemDOM(item);
      }
      updateSummary();
      updatePreview();
    };

    const hydrateMetadata = async (item) => {
      item.status = 'reading';
      updateItemDOM(item);
      try {
        const image = await FileHelper.loadImage(item.file);
        item.width = image.width;
        item.height = image.height;
        if (typeof image.close === 'function') image.close();
        item.status = 'waiting';
      } catch (error) {
        item.status = 'error';
        item.error = `${error.message || 'Could not decode image.'} Try another supported browser or convert the source first.`;
      }
      updateItemDOM(item);
      updatePreview();
      await yieldToMain();
    };

    const addFiles = async (incoming, sourceLabel) => {
      if (processing || importing) {
        upload.value = '';
        return;
      }
      const files = Array.from(incoming || []).filter(file => file instanceof File);
      if (!files.length) {
        upload.value = '';
        UI.showError('No image files found. Choose, drop, or paste a supported image.');
        return;
      }

      importing = true;
      updateSummary();
      let totalBytes = items.reduce((sum, item) => sum + item.file.size, 0);
      let added = 0;
      let rejected = 0;
      try {
        for (const file of files) {
          if (items.length >= MAX_FILES) {
            rejected++;
            UI.showError(`Queue limit reached. Remove an image before adding more than ${MAX_FILES}.`);
            break;
          }
          if (totalBytes + file.size > MAX_BATCH_BYTES) {
            rejected++;
            UI.showError(`${file.name}: Adding this file would exceed the 500 MB batch limit. Remove files or use a smaller batch.`);
            continue;
          }

          const inspection = await FileHelper.inspectImage(file, 500);
          if (!active) return;
          if (!inspection.ok) {
            rejected++;
            UI.showError(`${file.name}: ${inspection.error} Choose a valid supported image.`);
            continue;
          }

          const item = {
            id: `ic-${globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`}`,
            file,
            inspection,
            previewUrl: URL.createObjectURL(file),
            width: 0,
            height: 0,
            output: null,
            error: '',
            status: 'waiting',
            stale: false,
            selected: true,
            rowEl: null,
          };
          items.push(item);
          totalBytes += file.size;
          added++;
          if (!previewItem) previewItem = item;
        }

        renderList();
        updatePreview();
        if (added) {
          setStatus(`${added} image${added === 1 ? '' : 's'} added from ${sourceLabel}. Reading dimensions locally…`);
          for (const item of items.filter(candidate => !candidate.width && !candidate.error)) {
            await hydrateMetadata(item);
          }
          setStatus(`${items.length} image${items.length === 1 ? '' : 's'} ready. ${formatBytes(totalBytes)} stays on this device.`);
        } else if (!rejected) {
          setStatus('No images were added.');
        }
      } finally {
        upload.value = '';
        importing = false;
        updateSummary();
      }
    };

    const canvasToBlob = async (mime, quality) => {
      await yieldToMain();
      checkCancelled();
      const blob = await new Promise((resolve, reject) => {
        canvas.toBlob(result => {
          if (!result) {
            reject(new Error('Browser could not create the output. Try a smaller image or another format.'));
            return;
          }
          if (result.type !== mime) {
            reject(new Error(`${MIME_LABELS[mime] || 'Selected format'} export is not supported by this browser. Choose another output format.`));
            return;
          }
          resolve(result);
        }, mime, quality);
      });
      await yieldToMain();
      checkCancelled();
      return blob;
    };

    const blobForTarget = async (mime, targetKb, drawAtSize, initialWidth, initialHeight) => {
      if (mime === 'image/png') {
        throw new Error('Target size compression is unavailable for PNG. Choose JPEG, WebP, or AVIF.');
      }

      const targetBytes = targetKb * 1024;
      let low = 0.08;
      let high = 0.98;
      checkCancelled();
      const highQualityBlob = await canvasToBlob(mime, high);
      if (highQualityBlob.size <= targetBytes) {
        return { blob: highQualityBlob, width: initialWidth, height: initialHeight };
      }

      let smallest = highQualityBlob;
      let bestUnderTarget = null;

      for (let iteration = 0; iteration < 5; iteration++) {
        checkCancelled();
        const quality = (low + high) / 2;
        const blob = await canvasToBlob(mime, quality);
        if (!smallest || blob.size < smallest.size) smallest = blob;
        if (blob.size > targetBytes) high = quality;
        else {
          bestUnderTarget = blob;
          low = quality;
        }
        await yieldToMain();
      }

      if (bestUnderTarget) return { blob: bestUnderTarget, width: initialWidth, height: initialHeight };

      let width = initialWidth;
      let height = initialHeight;
      let scale = 1;
      const minimumScale = Math.max(MIN_TARGET_DIMENSION / initialWidth, MIN_TARGET_DIMENSION / initialHeight);
      let best = smallest || await canvasToBlob(mime, low);

      while (best.size > targetBytes && width > MIN_TARGET_DIMENSION && height > MIN_TARGET_DIMENSION) {
        checkCancelled();
        scale = Math.max(minimumScale, scale * 0.75);
        width = Math.max(1, Math.floor(initialWidth * scale));
        height = Math.max(1, Math.floor(initialHeight * scale));
        drawAtSize(width, height);
        best = await canvasToBlob(mime, 0.65);
        if (scale === minimumScale) break;
      }

      if (best.size > targetBytes) {
        throw new Error(`Could not reach ${targetKb} KB. Lowest possible size is ${formatBytes(best.size)} at minimum dimensions.`);
      }
      return { blob: best, width, height };
    };

    const processItem = async (item, settings) => {
      checkCancelled();
      item.status = 'processing';
      item.error = '';
      updateItemDOM(item);

      const image = await FileHelper.loadImage(item.file);
      try {
        checkCancelled();
        item.width = image.width;
        item.height = image.height;
        const dimensions = resizeDimensions(image.width, image.height, settings);
        const output = resolvedOutput(item, settings.requestedMime, settings);
        if (outputSupport.get(output.mime) === false) {
          throw new Error(`${MIME_LABELS[output.mime]} export is unavailable in this browser. Choose another output format.`);
        }

        const drawAtSize = (width, height) => {
          canvas.width = width;
          canvas.height = height;
          ctx.clearRect(0, 0, width, height);
          if (output.mime === 'image/jpeg') {
            ctx.fillStyle = settings.jpegBackground;
            ctx.fillRect(0, 0, width, height);
          }
          ctx.drawImage(image, 0, 0, width, height);
        };

        drawAtSize(dimensions.width, dimensions.height);
        await yieldToMain();
        checkCancelled();

        let result;
        if (settings.compressionMode === 'target') {
          result = await blobForTarget(output.mime, settings.targetKb, drawAtSize, dimensions.width, dimensions.height);
        } else {
          const quality = settings.fineTune
            ? settings.quality
            : LEVEL_QUALITIES[settings.compressionLevel] || LEVEL_QUALITIES.balanced;
          result = {
            blob: await canvasToBlob(output.mime, quality),
            width: dimensions.width,
            height: dimensions.height,
          };
        }

        if (!settings.stripMetadata && output.mime === 'image/jpeg' && item.inspection.mime === 'image/jpeg') {
          result.blob = await preserveJpegExif(item.file, result.blob);
        }

        // Re-encoding an already optimized file (PNG especially, which canvas
        // cannot compress further) can make it bigger. Keep the original then.
        let keptOriginal = false;
        if (
          settings.compressionMode !== 'target'
          && result.blob.size >= item.file.size
          && output.mime === item.inspection.mime
          && ((result.width === item.width && result.height === item.height) || (dimensions.safetyScaled && settings.resizeMode === 'original'))
          && (output.mime === 'image/png' || !settings.stripMetadata)
        ) {
          result.blob = item.file.slice(0, item.file.size, output.mime);
          keptOriginal = true;
        }

        releaseOutput(item);
        const outputNote = [
          output.note,
          dimensions.safetyScaled && !keptOriginal ? '(Scaled down to safe 16MP limit)' : '',
          keptOriginal ? 'Original kept: it was already smaller than a re-encoded copy.' : '',
        ]
          .filter(Boolean)
          .join(' ');
        item.output = {
          blob: result.blob,
          url: URL.createObjectURL(result.blob),
          width: keptOriginal ? item.width : result.width,
          height: keptOriginal ? item.height : result.height,
          mime: output.mime,
          name: outputName(item.file, output.mime, item.id, settings.customFilename, settings.batchSize),
          note: outputNote,
        };
        item.error = '';
        item.status = 'complete';
        item.stale = settings.revision !== settingsRevision;
      } finally {
        if (typeof image.close === 'function') image.close();
        resetCanvas();
      }
    };

    const settingsSnapshot = () => ({
      compressionMode: compressionModeEl.value,
      compressionLevel: levelEl.value,
      requestedMime: formatEl.value,
      resizeMode: resizeModeEl.value,
      resizeValue: Number(resizeValueEl.value) || 1,
      resizeValueHeight: Number(resizeValueHeightEl.value) || 1,
      lockAspect: lockAspectEl.checked,
      fineTune: fineTuneEl.checked && compressionModeEl.value !== 'target' && formatEl.value !== 'image/png',
      quality: Number(qualityEl.value),
      targetKb: Math.max(1, Number(targetKbEl.value) || 1),
      stripMetadata: stripMetadataEl.checked,
      customFilename: filenameEl.value,
      jpegBackground: normalizeHexColor(jpegBackgroundEl.value),
      batchSize: items.length,
      revision: settingsRevision,
    });

    const runProcessing = async () => {
      if (!items.length || processing) return;
      cancelRequested = false;
      const settings = settingsSnapshot();
      setProcessingState(true);
      let completed = 0;
      let failed = 0;
      setStatus(`Processing 0 of ${items.length} locally…`);

      try {
        for (let index = 0; index < items.length; index++) {
          checkCancelled();
          const item = items[index];
          if (item.output && !item.stale && !item.error) {
            completed++;
            continue;
          }
          setStatus(`Processing ${index + 1} of ${items.length}: ${item.file.name}`);
          try {
            await processItem(item, settings);
            completed++;
          } catch (error) {
            if (error instanceof CancelledError) throw error;
            console.error(error);
            item.error = `${error.message || 'Could not process this image.'}`;
            item.status = 'error';
            item.stale = Boolean(item.output);
            failed++;
          }
          updateItemDOM(item);
          updateSummary();
          updatePreview();
          await yieldToMain();
        }

        setStatus(`${completed} image${completed === 1 ? '' : 's'} processed${failed ? `; ${failed} failed with actions shown in the queue` : ''}.`);
        if (failed) UI.showError(`${failed} image${failed === 1 ? '' : 's'} could not be processed. Check the queue for recommended actions.`);
      } catch (error) {
        if (error instanceof CancelledError) {
          for (const item of items) {
            if (item.status === 'processing') {
              item.status = 'waiting';
              item.error = 'Cancelled by user';
            }
            updateItemDOM(item);
          }
          updateSummary();
          updatePreview();
          setStatus(`Processing cancelled after ${completed} completed image${completed === 1 ? '' : 's'}.`);
          UI.showError('Processing cancelled. Completed results are still available.');
        } else {
          console.error(error);
          setStatus('Processing stopped unexpectedly. Try a smaller batch.');
          UI.showError('Processing stopped unexpectedly. Try a smaller batch.');
        }
      } finally {
        resetCanvas();
        setProcessingState(false);
      }
    };

    const downloadEntries = async (ready, zipName, allowSingle = false) => {
      if (!ready.length) {
        UI.showError('Process the selected images first.');
        return;
      }
      if (allowSingle && ready.length === 1) {
        FileHelper.downloadBlob(ready[0].output.name, ready[0].output.blob);
        return;
      }

      const total = ready.reduce((sum, item) => sum + item.output.blob.size, 0);
      if (total > MAX_ZIP_BYTES) {
        UI.showError('ZIP output exceeds 300 MB. Download files individually to avoid exhausting browser memory.');
        return;
      }

      if (zipDownloading) return;
      zipDownloading = true;
      btnDownloadAll.disabled = true;
      btnDownloadSelected.disabled = true;
      try {
        setStatus(`Creating ${zipName} locally…`);
        await FileHelper.downloadZip(zipName, ready.map(item => ({
          name: item.output.name,
          blob: item.output.blob,
        })));
        setStatus(`${zipName} created locally.`);
      } catch (error) {
        console.error(error);
        UI.showError('Could not create the ZIP. Download fewer files or use individual downloads.');
        setStatus('ZIP creation failed. Try a smaller selection.');
      } finally {
        zipDownloading = false;
        updateSummary();
      }
    };

    const clearItems = () => {
      if (processing) return;
      for (const item of items) releaseItem(item);
      items = [];
      previewItem = null;
      upload.value = '';
      resetCanvas();
      renderList();
      updatePreview();
      setStatus('Queue cleared. Temporary image data was released.');
    };

    on(upload, 'change', event => addFiles(event.target.files, 'file picker'));
    on(dropZone, 'dragenter', event => {
      event.preventDefault();
      if (!processing) dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = processing ? 'none' : 'copy';
    });
    on(dropZone, 'dragleave', event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    });
    on(dropZone, 'drop', event => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      addFiles(event.dataTransfer?.files, 'drag and drop');
    });
    on(document, 'paste', event => {
      const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
      if (files.length && root.isConnected) {
        event.preventDefault();
        addFiles(files, 'clipboard');
      }
    });

    on(btnProcess, 'click', runProcessing);
    on(btnCancel, 'click', () => {
      cancelRequested = true;
      btnCancel.disabled = true;
      setStatus('Cancelling after the current image operation…');
    });
    on(btnClear, 'click', clearItems);
    on(btnSelectAll, 'click', () => {
      const select = !items.length || !items.every(item => item.selected);
      for (const item of items) item.selected = select;
      for (const item of items) updateItemDOM(item);
      updateSummary();
    });
    on(btnDownloadSelected, 'click', () => downloadEntries(items.filter(item => item.selected && item.output), 'selected-images.zip', true));
    on(btnDownloadAll, 'click', () => downloadEntries(items.filter(item => item.output), 'processed-images.zip'));

    on(qualityEl, 'input', () => {
      qualityVal.textContent = `${Math.round(Number(qualityEl.value) * 100)}%`;
    });
    on(resizeModeEl, 'change', () => {
      const nextMode = resizeModeEl.value;
      const previousPixelMode = ['width', 'height'].includes(previousResizeMode);
      const nextPixelMode = ['width', 'height'].includes(nextMode);
      if (previousPixelMode && nextMode === 'percent') {
        resizeValueEl.value = '100';
      } else if (previousResizeMode === 'percent' && nextPixelMode) {
        resizeValueEl.value = '1280';
      }
      previousResizeMode = nextMode;
    });
    on(lockAspectEl, 'change', () => {
      if (!lockAspectEl.checked && resizeModeEl.value === 'height') {
        resizeModeEl.value = 'width';
        previousResizeMode = 'width';
      }
    });
    for (const control of [compressionModeEl, levelEl, formatEl, resizeModeEl, resizeValueEl, resizeValueHeightEl, lockAspectEl, fineTuneEl, stripMetadataEl, filenameEl, jpegBackgroundEl, qualityEl, targetKbEl]) {
      on(control, 'change', () => {
        suppressForcedControlSync = true;
        try {
          updateControls();
        } finally {
          suppressForcedControlSync = false;
        }
        markOutputsStale();
      });
    }

    qualityVal.textContent = `${Math.round(Number(qualityEl.value) * 100)}%`;
    updateControls();
    renderList();
    updatePreview();
    updateFormatSupport();

    cleanupCurrentInstance = () => {
      if (!active) return;
      active = false;
      cancelRequested = true;
      cleanupFns.splice(0).forEach(cleanup => cleanup());
      for (const item of items) releaseItem(item);
      items = [];
      previewItem = null;
      resetCanvas();
      cleanupCurrentInstance = null;
    };
  },

  destroy() {
    cleanupCurrentInstance?.();
  },
};
