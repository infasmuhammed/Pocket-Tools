import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';
import { loadPdfLib } from '../core/lazy.js';

const MAX_FILES = 500;
const MAX_IMAGE_MB = 50;
const MAX_SOURCE_AREA = 90_000_000;
const MAX_CANVAS_AREA = 16_000_000; // what every browser and phone can draw
const SUPPORTED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic', 'bmp']);

const PAGE_SIZES = {
  auto: { label: 'Auto', width: 0, height: 0 },
  a4p: { label: 'A4 Portrait', width: 595.28, height: 841.89 },
  a4l: { label: 'A4 Landscape', width: 841.89, height: 595.28 },
  letterp: { label: 'Letter Portrait', width: 612, height: 792 },
  letterl: { label: 'Letter Landscape', width: 792, height: 612 },
  legal: { label: 'Legal', width: 612, height: 1008 },
  custom: { label: 'Custom', width: 612, height: 792 },
};

const MARGINS = {
  none: 0,
  small: 18,
  medium: 36,
  large: 54,
};

const COMPRESSION = {
  max: { label: 'Maximum Quality', quality: 0.96, renderScale: 1, estimateFactor: 0.92 },
  balanced: { label: 'Balanced', quality: 0.84, renderScale: 0.92, estimateFactor: 0.55 },
  small: { label: 'Small File Size', quality: 0.68, renderScale: 0.74, estimateFactor: 0.32 },
};

const PAGE_NUMBER_POSITIONS = {
  none: 'None',
  bottomCenter: 'Bottom Center',
  bottomRight: 'Bottom Right',
  topRight: 'Top Right',
};

let destroyPhotoPdf = () => {};

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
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

function safeBaseName(name) {
  return String(name || 'images')
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'images';
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Unable to generate PDF.'));
    }, mime, quality);
  });
}

function resetCanvas(canvas, ctx) {
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = 1;
  canvas.height = 1;
  ctx?.clearRect(0, 0, 1, 1);
}

function createCanvasContext(canvas) {
  try {
    return canvas.getContext('2d', { alpha: false, colorSpace: 'display-p3' }) || canvas.getContext('2d', { alpha: false });
  } catch {
    return canvas.getContext('2d', { alpha: false });
  }
}

function rotatedSize(item) {
  const quarterTurn = Math.abs(item.rotation % 180) === 90;
  return {
    width: quarterTurn ? item.height : item.width,
    height: quarterTurn ? item.width : item.height,
  };
}

function pageSizeFor(item, settings) {
  if (settings.pageSize === 'auto') return rotatedSize(item);
  if (settings.pageSize === 'custom') {
    return {
      width: Math.max(1, Number(settings.customWidth) || PAGE_SIZES.custom.width),
      height: Math.max(1, Number(settings.customHeight) || PAGE_SIZES.custom.height),
    };
  }
  const page = PAGE_SIZES[settings.pageSize] || PAGE_SIZES.a4p;
  return { width: page.width, height: page.height };
}

function marginFor(settings) {
  if (settings.margin === 'custom') return Math.max(0, Number(settings.customMargin) || 0);
  return MARGINS[settings.margin] ?? MARGINS.medium;
}

function colorFor(settings) {
  if (settings.background === 'custom') return settings.customBackground || '#ffffff';
  if (settings.background === 'black') return '#000000';
  if (settings.background === 'gray') return '#f2f2f2';
  return '#ffffff';
}

function fitRect(imageW, imageH, boxW, boxH, mode) {
  if (mode === 'stretch') return { x: 0, y: 0, width: boxW, height: boxH };
  const scale = mode === 'fill'
    ? Math.max(boxW / imageW, boxH / imageH)
    : Math.min(boxW / imageW, boxH / imageH);
  const width = imageW * scale;
  const height = imageH * scale;
  return {
    x: (boxW - width) / 2,
    y: (boxH - height) / 2,
    width,
    height,
  };
}

function estimatePdfSize(items, settings) {
  if (!items.length) return 0;
  const compression = COMPRESSION[settings.compression] || COMPRESSION.balanced;
  const raw = items.reduce((sum, item) => sum + item.file.size, 0);
  const scannerCost = settings.scanner ? 1.08 : 1;
  const pageOverhead = items.length * 1800;
  return Math.max(pageOverhead, Math.round(raw * compression.estimateFactor * scannerCost) + pageOverhead);
}

function drawImageRotated(ctx, image, item, x, y, width, height) {
  ctx.save();
  ctx.translate(x + width / 2, y + height / 2);
  ctx.rotate((item.rotation * Math.PI) / 180);
  const quarterTurn = Math.abs(item.rotation % 180) === 90;
  const drawW = quarterTurn ? height : width;
  const drawH = quarterTurn ? width : height;
  ctx.drawImage(image, -drawW / 2, -drawH / 2, drawW, drawH);
  ctx.restore();
}

function averageCornerColor(data, width, height) {
  const points = [
    [2, 2],
    [Math.max(0, width - 3), 2],
    [2, Math.max(0, height - 3)],
    [Math.max(0, width - 3), Math.max(0, height - 3)],
  ];
  let r = 0;
  let g = 0;
  let b = 0;
  for (const [x, y] of points) {
    const i = (y * width + x) * 4;
    r += data[i];
    g += data[i + 1];
    b += data[i + 2];
  }
  return [r / points.length, g / points.length, b / points.length];
}

function detectDocumentBounds(source) {
  const sampleMax = 360;
  const scale = Math.min(1, sampleMax / Math.max(source.width, source.height));
  const sample = document.createElement('canvas');
  const width = Math.max(1, Math.round(source.width * scale));
  const height = Math.max(1, Math.round(source.height * scale));
  sample.width = width;
  sample.height = height;
  const ctx = sample.getContext('2d', { willReadFrequently: true });
  ctx.drawImage(source, 0, 0, width, height);
  const { data } = ctx.getImageData(0, 0, width, height);
  const [br, bg, bb] = averageCornerColor(data, width, height);
  let minX = width;
  let minY = height;
  let maxX = 0;
  let maxY = 0;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4;
      const r = data[i];
      const g = data[i + 1];
      const b = data[i + 2];
      const delta = Math.abs(r - br) + Math.abs(g - bg) + Math.abs(b - bb);
      const luminance = (r * 0.299) + (g * 0.587) + (b * 0.114);
      if (delta > 60 || luminance < 228) {
        minX = Math.min(minX, x);
        minY = Math.min(minY, y);
        maxX = Math.max(maxX, x);
        maxY = Math.max(maxY, y);
      }
    }
  }
  resetCanvas(sample, ctx);
  if (minX >= maxX || minY >= maxY) return { x: 0, y: 0, width: source.width, height: source.height };
  const pad = Math.round(10 / scale);
  return {
    x: clamp(Math.floor(minX / scale) - pad, 0, source.width - 1),
    y: clamp(Math.floor(minY / scale) - pad, 0, source.height - 1),
    width: clamp(Math.ceil((maxX - minX + 1) / scale) + pad * 2, 1, source.width),
    height: clamp(Math.ceil((maxY - minY + 1) / scale) + pad * 2, 1, source.height),
  };
}

export default {
  async init() {
    destroyPhotoPdf();

    const root = document.querySelector('.photo-pdf-tool');
    const upload = document.getElementById('pp-upload');
    const dropZone = document.getElementById('pp-drop-zone');
    const countEl = document.getElementById('pp-count');
    const estimateEl = document.getElementById('pp-estimate');
    const btnGen = document.getElementById('pp-generate');
    const btnClear = document.getElementById('pp-clear');
    const btnRemoveSelected = document.getElementById('pp-remove-selected');
    const btnRotateSelected = document.getElementById('pp-rotate-selected');
    const emptyEl = document.getElementById('pp-empty');
    const listEl = document.getElementById('pp-list');
    const noteEl = document.getElementById('pp-note');
    const statusEl = document.getElementById('pp-status');
    const warningEl = document.getElementById('pp-warning');
    const pageSizeEl = document.getElementById('pp-page-size');
    const customSizeGroup = document.getElementById('pp-custom-size-group');
    const customWidthEl = document.getElementById('pp-custom-width');
    const customHeightEl = document.getElementById('pp-custom-height');
    const fitModeEl = document.getElementById('pp-fit-mode');
    const marginEl = document.getElementById('pp-margin');
    const customMarginGroup = document.getElementById('pp-custom-margin-group');
    const customMarginEl = document.getElementById('pp-custom-margin');
    const backgroundEl = document.getElementById('pp-background');
    const customBackgroundGroup = document.getElementById('pp-custom-bg-group');
    const customBackgroundEl = document.getElementById('pp-custom-bg');
    const compressionEl = document.getElementById('pp-compression');
    const scannerEl = document.getElementById('pp-scanner');
    const numberingEl = document.getElementById('pp-numbering');
    const numberingFormatEl = document.getElementById('pp-number-format');
    const titleEl = document.getElementById('pp-title');
    const authorEl = document.getElementById('pp-author');
    const subjectEl = document.getElementById('pp-subject');
    const keywordsEl = document.getElementById('pp-keywords');
    const outputNameEl = document.getElementById('pp-output-name');
    const canvas = document.getElementById('pp-canvas');
    const ctx = createCanvasContext(canvas);

    if (!root || !ctx) {
      UI.showError('Required PDF features are unavailable in this browser.');
      return;
    }

    let items = [];
    let importing = false;
    let exporting = false;
    let dragId = null;
    let active = true;
    const cleanupFns = [];

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      cleanupFns.push(() => target.removeEventListener(type, handler, options));
    };

    const settings = () => ({
      pageSize: pageSizeEl.value,
      customWidth: Number(customWidthEl.value) || PAGE_SIZES.custom.width,
      customHeight: Number(customHeightEl.value) || PAGE_SIZES.custom.height,
      fitMode: fitModeEl.value,
      margin: marginEl.value,
      customMargin: Number(customMarginEl.value) || 0,
      background: backgroundEl.value,
      customBackground: customBackgroundEl.value || '#ffffff',
      compression: compressionEl.value,
      scanner: scannerEl.checked,
      numbering: numberingEl.value,
      numberingFormat: numberingFormatEl.value || 'Page {n}',
      title: titleEl.value.trim(),
      author: authorEl.value.trim(),
      subject: subjectEl.value.trim(),
      keywords: keywordsEl.value.trim(),
      outputName: safeBaseName(outputNameEl.value || 'photos.pdf').replace(/\.pdf$/i, ''),
    });

    const setStatus = (message) => {
      if (active) statusEl.textContent = message;
    };

    const releaseItem = (item) => {
      URL.revokeObjectURL(item.previewUrl);
    };

    const selectedItems = () => items.filter(item => item.selected);

    const updateControls = () => {
      const current = settings();
      const selectedCount = selectedItems().length;
      const hasItems = items.length > 0;
      countEl.textContent = String(items.length);
      estimateEl.textContent = hasItems ? formatBytes(estimatePdfSize(items, current)) : '-';
      btnGen.disabled = importing || exporting || !hasItems;
      btnClear.disabled = importing || exporting || !hasItems;
      btnRemoveSelected.disabled = importing || exporting || !selectedCount;
      btnRotateSelected.disabled = importing || exporting || !selectedCount;
      pageSizeEl.disabled = exporting;
      customWidthEl.disabled = exporting || current.pageSize !== 'custom';
      customHeightEl.disabled = exporting || current.pageSize !== 'custom';
      fitModeEl.disabled = exporting;
      marginEl.disabled = exporting;
      customMarginEl.disabled = exporting || current.margin !== 'custom';
      backgroundEl.disabled = exporting;
      customBackgroundEl.disabled = exporting || current.background !== 'custom';
      compressionEl.disabled = exporting;
      scannerEl.disabled = exporting;
      numberingEl.disabled = exporting;
      numberingFormatEl.disabled = exporting || current.numbering === 'none';
      customSizeGroup.classList.toggle('hidden', current.pageSize !== 'custom');
      customMarginGroup.classList.toggle('hidden', current.margin !== 'custom');
      customBackgroundGroup.classList.toggle('hidden', current.background !== 'custom');
      emptyEl.classList.toggle('hidden', hasItems);
      noteEl.textContent = hasItems
        ? `${items.length} page${items.length === 1 ? '' : 's'} · ${selectedCount} selected`
        : 'No photos selected';
      warningEl.classList.toggle('hidden', current.fitMode !== 'stretch');
      warningEl.textContent = current.fitMode === 'stretch'
        ? 'Stretch mode changes the image aspect ratio and may distort photos.'
        : '';
    };

    const moveItem = (fromIndex, toIndex) => {
      if (fromIndex === toIndex || fromIndex < 0 || toIndex < 0 || fromIndex >= items.length || toIndex >= items.length) return;
      const [item] = items.splice(fromIndex, 1);
      items.splice(toIndex, 0, item);
      renderList();
    };

    const rotateItem = (item, degrees) => {
      item.rotation = (item.rotation + degrees + 360) % 360;
      renderList();
    };

    const duplicateItem = (item) => {
      const index = items.findIndex(candidate => candidate.id === item.id);
      const copy = {
        ...item,
        id: makeId(),
        selected: false,
        previewUrl: URL.createObjectURL(item.file),
        duplicateOf: item.id,
      };
      items.splice(index + 1, 0, copy);
      renderList();
    };

    const removeItem = (id) => {
      const index = items.findIndex(item => item.id === id);
      if (index === -1) return;
      releaseItem(items[index]);
      items.splice(index, 1);
      renderList();
    };

    const renderList = () => {
      const current = settings();
      listEl.replaceChildren();
      const fragment = document.createDocumentFragment();

      items.forEach((item, index) => {
        const pageSize = pageSizeFor(item, current);
        const pageRatio = pageSize.width / pageSize.height;
        const rotated = rotatedSize(item);
        const row = document.createElement('article');
        row.className = 'pp-page-row';
        row.draggable = !exporting;
        row.dataset.id = item.id;
        row.classList.toggle('is-selected', item.selected);

        const select = document.createElement('input');
        select.type = 'checkbox';
        select.checked = item.selected;
        select.setAttribute('aria-label', `Select page ${index + 1}`);
        select.addEventListener('change', () => {
          item.selected = select.checked;
          renderList();
        });

        const preview = document.createElement('div');
        preview.className = 'pp-page-preview';
        preview.style.aspectRatio = String(pageRatio);
        preview.style.background = colorFor(current);
        const margin = marginFor(current);
        const marginPercent = clamp((margin / Math.min(pageSize.width, pageSize.height)) * 100, 0, 28);
        preview.style.setProperty('--pp-margin', `${marginPercent}%`);
        preview.classList.toggle('is-fill', current.fitMode === 'fill');
        preview.classList.toggle('is-stretch', current.fitMode === 'stretch');

        const img = document.createElement('img');
        img.src = item.previewUrl;
        img.alt = '';
        img.loading = 'lazy';
        img.style.transform = `rotate(${item.rotation}deg)`;
        const normalizedRotation = Math.abs(item.rotation % 180);
        img.style.aspectRatio = normalizedRotation === 90 ? `${item.height} / ${item.width}` : `${item.width} / ${item.height}`;
        preview.appendChild(img);

        const meta = document.createElement('div');
        meta.className = 'pp-page-meta';
        const title = document.createElement('strong');
        title.textContent = `Page ${index + 1}: ${item.file.name}`;
        const detail = document.createElement('span');
        detail.textContent = `${rotated.width} x ${rotated.height} · ${formatBytes(item.file.size)} · ${item.format.toUpperCase()}${item.rotation ? ` · rotated ${item.rotation}°` : ''}`;
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'pp-page-actions';
        const actionDefs = [
          ['Up', () => moveItem(index, index - 1), index === 0],
          ['Down', () => moveItem(index, index + 1), index === items.length - 1],
          ['Left', () => rotateItem(item, -90), false],
          ['Right', () => rotateItem(item, 90), false],
          ['180°', () => rotateItem(item, 180), false],
          ['Duplicate', () => duplicateItem(item), items.length >= MAX_FILES],
          ['Remove', () => removeItem(item.id), false],
        ];
        for (const [label, handler, disabled] of actionDefs) {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'btn btn-secondary';
          button.textContent = label;
          button.disabled = exporting || disabled;
          button.addEventListener('click', handler);
          actions.appendChild(button);
        }

        row.addEventListener('dragstart', (event) => {
          dragId = item.id;
          event.dataTransfer.effectAllowed = 'move';
          event.dataTransfer.setData('text/plain', item.id);
          row.classList.add('is-dragging');
        });
        row.addEventListener('dragend', () => {
          dragId = null;
          row.classList.remove('is-dragging');
        });
        row.addEventListener('dragover', (event) => {
          if (!dragId || dragId === item.id) return;
          event.preventDefault();
          event.dataTransfer.dropEffect = 'move';
        });
        row.addEventListener('drop', (event) => {
          event.preventDefault();
          const from = items.findIndex(candidate => candidate.id === (event.dataTransfer.getData('text/plain') || dragId));
          moveItem(from, index);
        });

        row.append(select, preview, meta, actions);
        fragment.appendChild(row);
      });

      listEl.appendChild(fragment);
      updateControls();
    };

    const addFiles = async (files) => {
      const incoming = Array.from(files || []);
      upload.value = '';
      if (!incoming.length || importing) return;
      importing = true;
      setStatus('Reading images locally...');
      updateControls();
      const remaining = MAX_FILES - items.length;
      if (remaining <= 0) {
        UI.showError(`The queue already contains the maximum ${MAX_FILES} images.`);
        importing = false;
        updateControls();
        return;
      }
      if (incoming.length > remaining) UI.showError(`Only ${remaining} more image${remaining === 1 ? '' : 's'} can be added.`);

      let added = 0;
      for (const file of incoming.slice(0, remaining)) {
        try {
          const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
          if (!inspection.ok) throw new Error(inspection.error);
          if (!SUPPORTED_INPUT_FORMATS.has(inspection.format)) throw new Error('This image format is not supported.');
          const image = await FileHelper.loadImage(file);
          try {
            if (!image.width || !image.height) throw new Error('One or more images appear corrupted.');
            const tooMany = FileHelper.tooManyPixels(image.width, image.height, MAX_SOURCE_AREA);
            if (tooMany) throw new Error(tooMany);
            const item = {
              id: makeId(),
              file,
              format: inspection.format,
              width: image.width,
              height: image.height,
              size: file.size,
              rotation: 0,
              selected: false,
              previewUrl: URL.createObjectURL(file),
            };
            items.push(item);
          } finally {
            if (typeof image.close === 'function') image.close();
          }
          added++;
          setStatus(`Added ${added} image${added === 1 ? '' : 's'}...`);
          await new Promise(resolve => setTimeout(resolve, 0));
        } catch (error) {
          console.warn(error);
          UI.showError(`${file.name}: ${error.message || 'Unsupported image.'}`);
        }
      }
      importing = false;
      renderList();
      setStatus(items.length ? `${items.length} image${items.length === 1 ? '' : 's'} ready for PDF export.` : 'Select one or more images.');
    };

    const clear = () => {
      items.forEach(releaseItem);
      items = [];
      upload.value = '';
      renderList();
      setStatus('Select one or more images.');
    };

    const removeSelected = () => {
      const selected = new Set(selectedItems().map(item => item.id));
      items.forEach(item => {
        if (selected.has(item.id)) releaseItem(item);
      });
      items = items.filter(item => !selected.has(item.id));
      renderList();
    };

    const rotateSelected = () => {
      for (const item of selectedItems()) item.rotation = (item.rotation + 90) % 360;
      renderList();
    };

    const prepareSourceCanvas = (source, item, current) => {
      const crop = current.scanner ? detectDocumentBounds(source) : { x: 0, y: 0, width: source.width, height: source.height };
      const quarterTurn = Math.abs(item.rotation % 180) === 90;
      const prepared = document.createElement('canvas');
      const preparedCtx = createCanvasContext(prepared);
      const fit = FileHelper.fitCanvas(quarterTurn ? crop.height : crop.width, quarterTurn ? crop.width : crop.height);
      prepared.width = fit.width;
      prepared.height = fit.height;
      preparedCtx.fillStyle = '#ffffff';
      preparedCtx.fillRect(0, 0, prepared.width, prepared.height);
      preparedCtx.save();
      preparedCtx.translate(prepared.width / 2, prepared.height / 2);
      preparedCtx.rotate((item.rotation * Math.PI) / 180);
      preparedCtx.filter = current.scanner ? 'contrast(1.13) brightness(1.04) saturate(0.9)' : 'none';
      const drawW = quarterTurn ? prepared.height : prepared.width;
      const drawH = quarterTurn ? prepared.width : prepared.height;
      preparedCtx.drawImage(source, crop.x, crop.y, crop.width, crop.height, -drawW / 2, -drawH / 2, drawW, drawH);
      preparedCtx.restore();
      return { canvas: prepared, ctx: preparedCtx };
    };

    const drawPageCanvas = (sourceCanvas, pageSize, current) => {
      const compression = COMPRESSION[current.compression] || COMPRESSION.balanced;
      const areaScale = Math.min(1, Math.sqrt(MAX_CANVAS_AREA / (pageSize.width * pageSize.height)));
      const renderScale = Math.max(0.1, areaScale * compression.renderScale);
      const canvasWidth = Math.max(1, Math.round(pageSize.width * renderScale));
      const canvasHeight = Math.max(1, Math.round(pageSize.height * renderScale));
      canvas.width = canvasWidth;
      canvas.height = canvasHeight;
      ctx.fillStyle = colorFor(current);
      ctx.fillRect(0, 0, canvasWidth, canvasHeight);

      const margin = Math.min(marginFor(current), Math.floor(Math.min(pageSize.width, pageSize.height) / 2) - 1);
      const box = {
        x: margin * renderScale,
        y: margin * renderScale,
        width: Math.max(1, (pageSize.width - margin * 2) * renderScale),
        height: Math.max(1, (pageSize.height - margin * 2) * renderScale),
      };
      const rect = fitRect(sourceCanvas.width, sourceCanvas.height, box.width, box.height, current.fitMode);
      ctx.save();
      ctx.beginPath();
      ctx.rect(box.x, box.y, box.width, box.height);
      ctx.clip();
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = current.compression === 'small' ? 'medium' : 'high';
      ctx.drawImage(sourceCanvas, box.x + rect.x, box.y + rect.y, rect.width, rect.height);
      ctx.restore();
    };

    const addMetadata = (pdfDoc, current) => {
      try {
        if (current.title) pdfDoc.setTitle(current.title);
        if (current.author) pdfDoc.setAuthor(current.author);
        if (current.subject) pdfDoc.setSubject(current.subject);
        if (current.keywords) {
          pdfDoc.setKeywords(current.keywords.split(',').map(word => word.trim()).filter(Boolean));
        }
        pdfDoc.setCreator('Pocket Tools Photo to PDF');
        pdfDoc.setProducer('Pocket Tools');
        pdfDoc.setCreationDate(new Date());
        pdfDoc.setModificationDate(new Date());
      } catch {
        // Older pdf-lib builds may omit optional metadata helpers.
      }
    };

    const drawPageNumber = (page, font, pageIndex, total, current, pdfLib) => {
      if (current.numbering === 'none') return;
      const { rgb } = pdfLib;
      const size = 10;
      const text = current.numberingFormat
        .replaceAll('{n}', String(pageIndex + 1))
        .replaceAll('{total}', String(total));
      const width = font.widthOfTextAtSize(text, size);
      const pageWidth = page.getWidth();
      const pageHeight = page.getHeight();
      let x = (pageWidth - width) / 2;
      let y = 18;
      if (current.numbering === 'bottomRight') x = pageWidth - width - 24;
      if (current.numbering === 'topRight') {
        x = pageWidth - width - 24;
        y = pageHeight - 24;
      }
      page.drawText(text, {
        x,
        y,
        size,
        font,
        color: rgb(0.18, 0.18, 0.18),
      });
    };

    const generatePdf = async () => {
      if (!items.length) {
        UI.showError('Select one or more images.');
        setStatus('Select one or more images.');
        return;
      }
      exporting = true;
      UI.setLoading(btnGen, true, 'Generate PDF');
      updateControls();
      try {
        const pdfLib = await loadPdfLib();
        const { PDFDocument, StandardFonts } = pdfLib;
        if (!PDFDocument) throw new Error('Required PDF features are unavailable in this browser.');
        const pdfDoc = await PDFDocument.create();
        const current = settings();
        addMetadata(pdfDoc, current);
        const numberingFont = current.numbering === 'none' ? null : await pdfDoc.embedFont(StandardFonts.Helvetica);
        const compression = COMPRESSION[current.compression] || COMPRESSION.balanced;

        for (let i = 0; i < items.length; i++) {
          const item = items[i];
          btnGen.textContent = `Processing ${i + 1}/${items.length}`;
          setStatus(`Rendering page ${i + 1} of ${items.length}...`);
          let source = null;
          let prepared = null;
          try {
            source = await FileHelper.loadImage(item.file);
            if (!source.width || !source.height) throw new Error('One or more images appear corrupted.');
            const pageSize = pageSizeFor(item, current);
            prepared = prepareSourceCanvas(source, item, current);
            drawPageCanvas(prepared.canvas, pageSize, current);
            const blob = await canvasToBlob(canvas, 'image/jpeg', compression.quality);
            const image = await pdfDoc.embedJpg(await blob.arrayBuffer());
            const page = pdfDoc.addPage([pageSize.width, pageSize.height]);
            page.drawImage(image, { x: 0, y: 0, width: pageSize.width, height: pageSize.height });
            if (numberingFont) drawPageNumber(page, numberingFont, i, items.length, current, pdfLib);
          } finally {
            if (typeof source?.close === 'function') source.close();
            if (prepared) resetCanvas(prepared.canvas, prepared.ctx);
            resetCanvas(canvas, ctx);
          }
          await new Promise(resolve => setTimeout(resolve, 0));
        }

        setStatus('Finalizing PDF...');
        const pdfBytes = await pdfDoc.save();
        const blob = new Blob([pdfBytes], { type: 'application/pdf' });
        FileHelper.downloadBlob(`${current.outputName || 'photos'}.pdf`, blob);
        UI.showSuccess('PDF downloaded.');
        setStatus(`PDF exported: ${formatBytes(blob.size)}.`);
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to generate PDF.');
        setStatus(error.message || 'Unable to generate PDF.');
      } finally {
        exporting = false;
        UI.setLoading(btnGen, false, 'Generate PDF');
        resetCanvas(canvas, ctx);
        updateControls();
      }
    };

    on(upload, 'change', event => addFiles(event.target.files));
    on(dropZone, 'click', (event) => {
      if (event.target !== upload) upload.click();
    });
    on(dropZone, 'keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        upload.click();
      }
    });
    on(dropZone, 'dragenter', (event) => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', (event) => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    });
    on(dropZone, 'dragleave', (event) => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    });
    on(dropZone, 'drop', (event) => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      addFiles(event.dataTransfer?.files);
    });
    on(document, 'paste', (event) => {
      const files = Array.from(event.clipboardData?.files || []).filter(file => file.type?.startsWith('image/'));
      if (files.length && root.isConnected) {
        event.preventDefault();
        addFiles(files);
      }
    });

    for (const control of [
      pageSizeEl,
      customWidthEl,
      customHeightEl,
      fitModeEl,
      marginEl,
      customMarginEl,
      backgroundEl,
      customBackgroundEl,
      compressionEl,
      scannerEl,
      numberingEl,
      numberingFormatEl,
      titleEl,
      authorEl,
      subjectEl,
      keywordsEl,
      outputNameEl,
    ]) {
      on(control, 'input', () => {
        updateControls();
        renderList();
      });
      on(control, 'change', () => {
        updateControls();
        renderList();
      });
    }

    on(btnGen, 'click', generatePdf);
    on(btnClear, 'click', clear);
    on(btnRemoveSelected, 'click', removeSelected);
    on(btnRotateSelected, 'click', rotateSelected);

    renderList();
    setStatus('Select one or more images.');

    destroyPhotoPdf = () => {
      if (!active) return;
      active = false;
      cleanupFns.splice(0).forEach(cleanup => cleanup());
      items.forEach(releaseItem);
      items = [];
      resetCanvas(canvas, ctx);
    };
  },

  destroy() {
    destroyPhotoPdf();
    destroyPhotoPdf = () => {};
  },
};
