import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const OUTPUTS = {
  'image/jpeg': { label: 'JPEG', extension: 'jpg', quality: 0.92 },
  'image/png': { label: 'PNG', extension: 'png' },
  'image/webp': { label: 'WebP', extension: 'webp', quality: 0.92 },
  'image/avif': { label: 'AVIF', extension: 'avif', quality: 0.9 },
};

const OUTPUT_MIMES = Object.keys(OUTPUTS);
const LOSSY_MIMES = new Set(['image/jpeg', 'image/webp', 'image/avif']);
const MAX_FILES = 100;
const MAX_FILE_MB = 500;
const MAX_BATCH_BYTES = 750 * 1024 * 1024;
const MAX_PIXELS = 80_000_000;
const HEADER_BYTES = 1024 * 1024;
const SAMPLE_SIZE = 768;

function baseName(name) {
  const clean = String(name || 'image').replace(/[\\/:*?"<>|]+/g, '-').trim() || 'image';
  const index = clean.lastIndexOf('.');
  return index > 0 ? clean.slice(0, index) : clean;
}

function convertedName(file, mime) {
  const suffix = OUTPUTS[mime]?.extension || 'png';
  return `${baseName(file.name)}-converted.${suffix}`;
}

function ascii(bytes, start, length) {
  let text = '';
  const end = Math.min(bytes.length, start + length);
  for (let i = start; i < end; i++) text += String.fromCharCode(bytes[i]);
  return text;
}

function readUint32BE(bytes, offset) {
  return ((bytes[offset] << 24) | (bytes[offset + 1] << 16) | (bytes[offset + 2] << 8) | bytes[offset + 3]) >>> 0;
}

function readUint32LE(bytes, offset) {
  return (bytes[offset] | (bytes[offset + 1] << 8) | (bytes[offset + 2] << 16) | (bytes[offset + 3] << 24)) >>> 0;
}

async function readHeader(file) {
  return new Uint8Array(await file.slice(0, HEADER_BYTES).arrayBuffer());
}

function pngInfo(bytes) {
  if (bytes.length < 33) return { hasAlpha: false, animated: false };
  let hasAlpha = bytes[25] === 4 || bytes[25] === 6;
  let animated = false;
  let offset = 8;

  while (offset + 12 <= bytes.length) {
    const length = readUint32BE(bytes, offset);
    const type = ascii(bytes, offset + 4, 4);
    if (type === 'tRNS') hasAlpha = true;
    if (type === 'acTL') animated = true;
    offset += 12 + length;
    if (type === 'IEND' || offset > bytes.length) break;
  }

  return { hasAlpha, animated };
}

function webpInfo(bytes) {
  let hasAlpha = false;
  let animated = false;
  let offset = 12;

  while (offset + 8 <= bytes.length) {
    const type = ascii(bytes, offset, 4);
    const size = readUint32LE(bytes, offset + 4);
    const dataStart = offset + 8;
    if (type === 'VP8X' && dataStart < bytes.length) {
      const flags = bytes[dataStart];
      hasAlpha = hasAlpha || !!(flags & 0x10);
      animated = animated || !!(flags & 0x02);
    }
    if (type === 'ALPH') hasAlpha = true;
    if (type === 'ANIM') animated = true;
    offset = dataStart + size + (size % 2);
  }

  return { hasAlpha, animated };
}

function gifInfo(bytes) {
  let frames = 0;
  let hasAlpha = false;
  for (let i = 0; i < bytes.length - 4; i++) {
    if (bytes[i] === 0x2c) frames++;
    if (bytes[i] === 0x21 && bytes[i + 1] === 0xf9 && bytes[i + 2] === 0x04 && (bytes[i + 3] & 0x01)) {
      hasAlpha = true;
    }
    if (frames > 1 && hasAlpha) break;
  }
  return { hasAlpha, animated: frames > 1 };
}

function avifInfo(bytes) {
  const text = ascii(bytes, 0, Math.min(bytes.length, HEADER_BYTES));
  return {
    hasAlpha: /\b(auxl|alpha|prem)\b/.test(text),
    animated: /(avis|msf1)/.test(text),
  };
}

function headerImageInfo(format, bytes) {
  if (format === 'png') return pngInfo(bytes);
  if (format === 'webp') return webpInfo(bytes);
  if (format === 'gif') return gifInfo(bytes);
  if (format === 'avif') return avifInfo(bytes);
  return { hasAlpha: false, animated: false };
}

function imageSize(image) {
  return {
    width: image.width || image.naturalWidth || 0,
    height: image.height || image.naturalHeight || 0,
  };
}

function closeImage(image) {
  if (image && typeof image.close === 'function') image.close();
}

function isTypingTarget(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
}

function toBlob(canvas, mime) {
  return new Promise((resolve, reject) => {
    const quality = LOSSY_MIMES.has(mime) ? OUTPUTS[mime]?.quality : undefined;
    canvas.toBlob((blob) => {
      if (!blob || (blob.type && blob.type !== mime)) {
        reject(new Error(`${OUTPUTS[mime]?.label || 'Selected format'} export is unavailable in this browser.`));
        return;
      }
      resolve(blob);
    }, mime, quality);
  });
}

let cleanupCurrentInstance = null;

export default {
  async init() {
    if (cleanupCurrentInstance) cleanupCurrentInstance();

    const upload = document.getElementById('fc-upload');
    const dropZone = document.getElementById('fc-drop-zone');
    const formatEl = document.getElementById('fc-format');
    const bgModeEl = document.getElementById('fc-jpeg-bg-mode');
    const bgColorEl = document.getElementById('fc-jpeg-bg-color');
    const jpegBgGroup = document.getElementById('fc-jpeg-bg-group');
    const jpegColorGroup = document.getElementById('fc-jpeg-color-group');
    const transparencyWarningEl = document.getElementById('fc-transparency-warning');
    const animationWarningEl = document.getElementById('fc-animation-warning');
    const btnConvert = document.getElementById('fc-convert');
    const btnClear = document.getElementById('fc-clear');
    const btnDownloadAll = document.getElementById('fc-download-all');
    const fileCountEl = document.getElementById('fc-file-count');
    const statusEl = document.getElementById('fc-status');
    const emptyEl = document.getElementById('fc-empty');
    const listEl = document.getElementById('fc-list');
    const canvas = document.getElementById('fc-canvas');
    const ctx = canvas?.getContext('2d', { willReadFrequently: true });

    if (!upload || !formatEl || !listEl || !canvas || !ctx) return;

    let active = true;
    let items = [];
    let itemSequence = 0;
    let processing = false;
    let importing = false;
    let zipDownloading = false;
    let settingsRevision = 0;
    const outputSupport = new Map();
    const cleanupFns = [];

    const on = (target, event, handler, options) => {
      target?.addEventListener(event, handler, options);
      cleanupFns.push(() => target?.removeEventListener(event, handler, options));
    };

    const setStatus = (message) => {
      if (statusEl) statusEl.textContent = message;
    };

    const resetCanvas = () => {
      canvas.width = 1;
      canvas.height = 1;
      ctx.clearRect(0, 0, 1, 1);
    };

    const releaseOutput = (item) => {
      if (item.output?.url) URL.revokeObjectURL(item.output.url);
      item.output = null;
    };

    const releaseItem = (item) => {
      if (item.previewUrl) URL.revokeObjectURL(item.previewUrl);
      releaseOutput(item);
    };

    const settingsSnapshot = () => ({
      mime: formatEl.value,
      bgMode: bgModeEl?.value || 'white',
      bgColor: bgColorEl?.value || '#ffffff',
      revision: settingsRevision,
    });

    const backgroundForSettings = (settings) => {
      if (settings.bgMode === 'black') return '#000000';
      if (settings.bgMode === 'custom') return settings.bgColor || '#ffffff';
      return '#ffffff';
    };

    const validItems = () => items.filter(item => item.status !== 'error');
    const outputItems = () => items.filter(item => item.output);

    const markOutputsStale = () => {
      settingsRevision++;
      for (const item of items) {
        if (item.output) {
          releaseOutput(item);
          item.status = 'waiting';
        }
      }
      setStatus(items.length ? 'Output format changed. Convert again when ready.' : 'Add images to begin.');
      renderList();
    };

    const updateControls = () => {
      const settings = settingsSnapshot();
      const locked = processing || importing || zipDownloading;
      const targetJpeg = settings.mime === 'image/jpeg';
      const jpegCustomBg = targetJpeg && settings.bgMode === 'custom';
      const unsupportedOutput = outputSupport.get(settings.mime) === false;

      upload.disabled = locked;
      formatEl.disabled = locked;
      if (bgModeEl) bgModeEl.disabled = locked || !targetJpeg;
      if (bgColorEl) bgColorEl.disabled = locked || !jpegCustomBg;
      dropZone?.classList.toggle('is-disabled', locked);
      jpegBgGroup?.classList.toggle('hidden', !targetJpeg);
      jpegColorGroup?.classList.toggle('hidden', !jpegCustomBg);

      if (btnConvert) btnConvert.disabled = locked || unsupportedOutput || !validItems().length;
      if (btnClear) btnClear.disabled = locked || !items.length;
      if (btnDownloadAll) btnDownloadAll.disabled = locked || !outputItems().length;

      const alphaItems = items.filter(item => item.hasAlpha && item.status !== 'error');
      const animatedItems = items.filter(item => item.animated && item.status !== 'error');
      if (transparencyWarningEl) {
        transparencyWarningEl.classList.toggle('hidden', !(targetJpeg && alphaItems.length));
        transparencyWarningEl.textContent = targetJpeg && alphaItems.length
          ? `JPEG has no transparency. ${alphaItems.length} image${alphaItems.length === 1 ? '' : 's'} will use the selected background.`
          : '';
      }
      if (animationWarningEl) {
        animationWarningEl.classList.toggle('hidden', !animatedItems.length);
        animationWarningEl.textContent = animatedItems.length
          ? `Animated images convert as a still image.`
          : '';
      }
    };

    const updateSummary = () => {
      const count = items.length;
      if (fileCountEl) fileCountEl.textContent = `${count} image${count === 1 ? '' : 's'}`;
      emptyEl?.classList.toggle('hidden', count > 0);
      updateControls();
    };

    const makeDetailText = (item) => {
      if (item.error) return item.error;
      if (item.output) return `Converted to ${OUTPUTS[item.output.mime]?.label || 'selected format'}.`;
      if (item.status === 'reading') return 'Checking image...';
      if (item.status === 'processing') return 'Converting...';
      return `Ready to convert to ${OUTPUTS[formatEl.value]?.label || 'selected format'}.`;
    };

    const renderList = () => {
      listEl.replaceChildren();

      items.forEach((item) => {
        const row = document.createElement('article');
        row.className = 'image-row fc-image-row';
        row.classList.toggle('has-error', !!item.error);
        row.setAttribute('aria-label', `${item.file.name}, ${makeDetailText(item)}`);

        const thumb = document.createElement('div');
        thumb.className = 'fc-thumb';
        const img = document.createElement('img');
        img.src = item.previewUrl;
        img.alt = '';
        img.onerror = () => {
          const fallback = document.createElement('span');
          fallback.className = 'file-thumb';
          fallback.textContent = item.sourceLabel;
          img.replaceWith(fallback);
        };
        thumb.appendChild(img);

        const meta = document.createElement('div');
        meta.className = 'image-row-meta fc-row-meta';

        const title = document.createElement('strong');
        title.textContent = item.file.name;

        const detail = document.createElement('span');
        detail.textContent = makeDetailText(item);
        if (item.error) detail.className = 'status-error';

        const chips = document.createElement('div');
        chips.className = 'fc-row-chips';
        const chipTexts = [
          item.sourceLabel,
          item.hasAlpha ? 'Transparent' : '',
          item.output ? OUTPUTS[item.output.mime]?.label : '',
        ].filter(Boolean);
        for (const text of chipTexts) {
          const chip = document.createElement('span');
          chip.textContent = text;
          chips.appendChild(chip);
        }

        meta.append(title, detail, chips);

        const actions = document.createElement('div');
        actions.className = 'image-row-actions fc-row-actions';

        const download = document.createElement('button');
        download.type = 'button';
        download.className = 'btn btn-secondary';
        download.textContent = 'Download';
        download.disabled = !item.output || processing || importing || zipDownloading;
        download.addEventListener('click', () => {
          if (item.output) FileHelper.downloadBlob(item.output.name, item.output.blob);
        });

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-secondary';
        remove.textContent = 'Remove';
        remove.disabled = processing || importing || zipDownloading;
        remove.addEventListener('click', () => {
          releaseItem(item);
          items = items.filter(candidate => candidate.id !== item.id);
          renderList();
          setStatus(items.length ? 'Image removed.' : 'Add images to begin.');
        });

        actions.append(download, remove);
        row.append(thumb, meta, actions);
        listEl.appendChild(row);
      });

      updateSummary();
    };

    const sampleCanvasHasAlpha = (image, width, height) => {
      const scale = Math.min(1, SAMPLE_SIZE / Math.max(width, height));
      const sampleWidth = Math.max(1, Math.round(width * scale));
      const sampleHeight = Math.max(1, Math.round(height * scale));
      const sample = document.createElement('canvas');
      sample.width = sampleWidth;
      sample.height = sampleHeight;
      const sampleCtx = sample.getContext('2d', { willReadFrequently: true });
      if (!sampleCtx) return false;
      sampleCtx.clearRect(0, 0, sampleWidth, sampleHeight);
      sampleCtx.drawImage(image, 0, 0, sampleWidth, sampleHeight);
      const data = sampleCtx.getImageData(0, 0, sampleWidth, sampleHeight).data;
      let hasAlpha = false;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] < 255) {
          hasAlpha = true;
          break;
        }
      }
      sample.width = 1;
      sample.height = 1;
      return hasAlpha;
    };

    const hydrateItem = async (item) => {
      item.status = 'reading';
      renderList();

      let headerInfo = { hasAlpha: false, animated: false };
      let image;
      try {
        const head = await readHeader(item.file);
        headerInfo = headerImageInfo(item.inspection.format, head);
        image = await FileHelper.loadImage(item.file);
        const { width, height } = imageSize(image);
        if (!width || !height) throw new Error('The selected file appears corrupted.');
        const tooMany = FileHelper.tooManyPixels(width, height, MAX_PIXELS);
        if (tooMany) throw new Error(tooMany);
        item.width = width;
        item.height = height;
        item.hasAlpha = headerInfo.hasAlpha || sampleCanvasHasAlpha(image, width, height);
        item.animated = headerInfo.animated;
        item.status = 'waiting';
      } catch (err) {
        item.status = 'error';
        item.error = item.inspection.format === 'heic'
          ? 'This browser cannot open HEIC photos. Try Safari, or share the photo as JPG from your phone.'
          : (err.message || 'The selected file appears corrupted.');
      } finally {
        closeImage(image);
      }
    };

    const appendFiles = async (fileList, source = 'selected') => {
      const raw = Array.from(fileList || []);
      if (!raw.length) return;
      if (items.length >= MAX_FILES) {
        UI.showError('Queue limit reached. Remove images before adding more.');
        return;
      }

      importing = true;
      updateSummary();
      setStatus(`Reading ${raw.length} ${source} image${raw.length === 1 ? '' : 's'}...`);

      const available = MAX_FILES - items.length;
      const selected = raw.slice(0, available);
      if (raw.length > available) UI.showError(`Only ${available} more image${available === 1 ? '' : 's'} can be added.`);

      let added = 0;
      let rejected = 0;
      let queuedBytes = items.reduce((sum, item) => sum + item.file.size, 0);

      for (const file of selected) {
        if (!active) break;
        if (queuedBytes + file.size > MAX_BATCH_BYTES) {
          rejected++;
          UI.showError(`${file.name}: batch is too large for this browser.`);
          continue;
        }

        const inspection = await FileHelper.inspectImage(file, MAX_FILE_MB);
        if (!inspection.ok) {
          rejected++;
          UI.showError(`${file.name}: ${inspection.error}`);
          continue;
        }

        const item = {
          id: `img-${++itemSequence}`,
          file,
          inspection,
          sourceLabel: inspection.format.toUpperCase(),
          previewUrl: URL.createObjectURL(file),
          width: 0,
          height: 0,
          hasAlpha: false,
          animated: false,
          status: 'waiting',
          error: '',
          output: null,
        };

        items.push(item);
        queuedBytes += file.size;
        renderList();
        await hydrateItem(item);
        if (item.status === 'error') {
          rejected++;
          UI.showError(`${file.name}: ${item.error}`);
          releaseItem(item);
          items = items.filter(candidate => candidate.id !== item.id);
          queuedBytes -= file.size;
          renderList();
        } else {
          added++;
        }
      }

      importing = false;
      upload.value = '';
      renderList();
      if (added) UI.showSuccess(`${added} image${added === 1 ? '' : 's'} added.`);
      if (rejected) UI.showError(`${rejected} image${rejected === 1 ? '' : 's'} rejected.`);
      setStatus(added ? 'Images are ready to convert.' : 'No valid images were added.');
    };

    const convertItem = async (item, settings) => {
      if (item.status === 'error') return;
      releaseOutput(item);
      item.error = '';
      item.status = 'processing';
      renderList();

      let image;
      try {
        image = await FileHelper.loadImage(item.file);
        const { width, height } = imageSize(image);
        if (!width || !height) throw new Error('The selected file appears corrupted.');
        const tooMany = FileHelper.tooManyPixels(width, height, MAX_PIXELS);
        if (tooMany) throw new Error(tooMany);

        const fit = FileHelper.fitCanvas(width, height);
        if (fit.note) UI.showToast(`${item.file.name}: ${fit.note}`);
        canvas.width = fit.width;
        canvas.height = fit.height;
        ctx.clearRect(0, 0, fit.width, fit.height);
        if (settings.mime === 'image/jpeg') {
          ctx.fillStyle = backgroundForSettings(settings);
          ctx.fillRect(0, 0, fit.width, fit.height);
        }
        ctx.drawImage(image, 0, 0, fit.width, fit.height);

        const blob = await toBlob(canvas, settings.mime);
        item.output = {
          blob,
          mime: settings.mime,
          url: URL.createObjectURL(blob),
          name: convertedName(item.file, settings.mime),
          revision: settings.revision,
        };
        item.status = 'done';
      } catch (err) {
        console.error(err);
        item.error = err.message || 'Could not convert this image.';
        item.status = 'error';
      } finally {
        closeImage(image);
        resetCanvas();
      }
    };

    const runConversion = async () => {
      const candidates = validItems();
      if (!candidates.length) {
        UI.showError('Select one or more images first.');
        return;
      }

      processing = true;
      UI.setLoading(btnConvert, true, 'Convert');
      updateSummary();
      const settings = settingsSnapshot();
      let success = 0;

      for (let i = 0; i < candidates.length; i++) {
        if (!active) break;
        const item = candidates[i];
        setStatus(`Converting ${i + 1} of ${candidates.length}: ${item.file.name}`);
        await convertItem(item, settings);
        if (item.output) success++;
        await new Promise(resolve => setTimeout(resolve, 0));
      }

      processing = false;
      UI.setLoading(btnConvert, false, 'Convert');
      renderList();

      const failed = candidates.length - success;
      setStatus(`${success} image${success === 1 ? '' : 's'} converted.${failed ? ` ${failed} failed.` : ''}`);
      if (success) UI.showSuccess(`${success} image${success === 1 ? '' : 's'} converted.`);
      if (failed) UI.showError(`${failed} image${failed === 1 ? '' : 's'} could not be converted.`);
    };

    const downloadAll = async () => {
      if (zipDownloading) return;
      const ready = outputItems();
      if (!ready.length) {
        UI.showError('Convert images first.');
        return;
      }

      zipDownloading = true;
      updateSummary();
      setStatus('Building ZIP...');
      try {
        await FileHelper.downloadZip('converted-images.zip', ready.map(item => ({
          name: item.output.name,
          blob: item.output.blob,
        })));
        UI.showSuccess('Download ready.');
        setStatus('ZIP downloaded.');
      } catch (err) {
        console.error(err);
        UI.showError('Could not create ZIP file.');
        setStatus('Could not create ZIP file. Try fewer or smaller images.');
      } finally {
        zipDownloading = false;
        updateSummary();
      }
    };

    const clearItems = () => {
      for (const item of items) releaseItem(item);
      items = [];
      upload.value = '';
      setStatus('Add images to begin.');
      renderList();
    };

    const updateOutputSupport = async () => {
      for (const mime of OUTPUT_MIMES) {
        try {
          const testCanvas = document.createElement('canvas');
          testCanvas.width = 2;
          testCanvas.height = 2;
          const blob = await toBlob(testCanvas, mime);
          outputSupport.set(mime, !!blob);
        } catch {
          outputSupport.set(mime, false);
        }
      }

      for (const option of formatEl.options) {
        const supported = outputSupport.get(option.value);
        option.disabled = supported === false;
        option.textContent = `${OUTPUTS[option.value]?.label || option.value}${supported === false ? ' (unavailable)' : ''}`;
      }

      if (outputSupport.get(formatEl.value) === false) {
        const firstSupported = OUTPUT_MIMES.find(mime => outputSupport.get(mime) !== false);
        if (firstSupported) formatEl.value = firstSupported;
      }
      updateControls();
    };

    on(upload, 'change', event => appendFiles(event.target.files, 'selected'));
    on(dropZone, 'dragenter', event => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', event => {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
      dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragleave', event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    });
    on(dropZone, 'drop', event => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      appendFiles(event.dataTransfer?.files, 'dropped');
    });
    on(document, 'paste', event => {
      if (isTypingTarget(event.target)) return;
      const files = Array.from(event.clipboardData?.files || []).filter(file => file.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i.test(file.name));
      if (files.length) {
        event.preventDefault();
        appendFiles(files, 'pasted');
      }
    });
    on(formatEl, 'change', markOutputsStale);
    on(bgModeEl, 'change', markOutputsStale);
    on(bgColorEl, 'input', markOutputsStale);
    on(btnConvert, 'click', runConversion);
    on(btnClear, 'click', clearItems);
    on(btnDownloadAll, 'click', downloadAll);

    cleanupCurrentInstance = () => {
      active = false;
      for (const fn of cleanupFns.splice(0)) fn();
      for (const item of items) releaseItem(item);
      resetCanvas();
      items = [];
      cleanupCurrentInstance = null;
    };

    updateControls();
    renderList();
    await updateOutputSupport();
  },

  destroy() {
    if (cleanupCurrentInstance) cleanupCurrentInstance();
  },
};
