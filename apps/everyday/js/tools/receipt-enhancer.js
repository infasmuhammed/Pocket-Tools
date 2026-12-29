import { FileHelper } from '../core/file.js';
import { loadPdfLib } from '../core/lazy.js';
import { UI } from '../core/ui.js';

const MAX_FILES = 20;
const MAX_MB = 50;
const PREVIEW_AREA = 1_600_000;
const ANALYSIS_AREA = 360_000;
const EXPORT_AREA = 24_000_000;
const MB = 1024 * 1024;
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic']);
const EXPORT_EXTENSIONS = {
  'image/png': 'png',
  'image/jpeg': 'jpg',
  'application/pdf': 'pdf',
};

let destroyReceiptEnhancer = () => {};

const MODE_DEFAULTS = {
  auto: { brightness: 4, contrast: 34, shadow: 36, noise: 18 },
  receipt: { brightness: 8, contrast: 48, shadow: 44, noise: 20 },
  document: { brightness: 6, contrast: 38, shadow: 24, noise: 12 },
  bw: { brightness: 2, contrast: 58, shadow: 28, noise: 16 },
};

const MODE_COPY = {
  auto: 'Auto Enhance chooses cleanup automatically.',
  receipt: 'Receipt mode is tuned for thermal-paper text.',
  document: 'Document mode keeps forms and invoices crisp.',
  bw: 'Black & White creates clean monochrome output.',
};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const yieldToMain = () => new Promise((resolve) => setTimeout(resolve, 0));

const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= MB) return `${(value / MB).toFixed(value >= 10 * MB ? 1 : 2)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
};

const safeBaseName = (name) => {
  const base = String(name || 'receipt').replace(/\.[^/.]+$/, '').trim();
  return base.replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-').replace(/\s+/g, '-') || 'receipt';
};

const closeImage = (image) => {
  if (image && typeof image.close === 'function') image.close();
};

const resetCanvas = (canvas) => {
  canvas.width = 0;
  canvas.height = 0;
};

const setCanvasSize = (canvas, width, height) => {
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
};

const rgbaToLuma = (r, g, b) => (r * 0.299) + (g * 0.587) + (b * 0.114);

const canvasToBlob = (canvas, mime, quality = 0.92) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Unable to generate output image.'));
  }, mime, quality);
});

function extensionForMime(mime) {
  return EXPORT_EXTENSIONS[mime] || 'png';
}

function outputName(item, mime, suffix = 'enhanced') {
  const ext = extensionForMime(mime);
  return `${safeBaseName(item?.file?.name)}-${suffix}.${ext}`;
}

// Up to EXPORT_AREA pixels, or fewer where the browser can't draw that many.
function exportArea(item) {
  const fit = FileHelper.fitCanvas(item.width, item.height);
  return Math.min(EXPORT_AREA, fit.width * fit.height);
}

function isImageCandidate(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type.startsWith('image/') || !/\.\w{2,5}$/.test(file.name || '')) return true;
  return /\.(jpe?g|jfif|png|webp|avif|heic|heif)$/i.test(file.name || '');
}

function copyCanvas(source, target) {
  setCanvasSize(target, source.width, source.height);
  const ctx = target.getContext('2d');
  ctx.clearRect(0, 0, target.width, target.height);
  ctx.drawImage(source, 0, 0);
}

function drawFullImageToCanvas(canvas, image, maxArea) {
  const imageArea = Math.max(1, image.width * image.height);
  const scale = Math.min(1, Math.sqrt(maxArea / imageArea));
  const width = Math.max(1, Math.round(image.width * scale));
  const height = Math.max(1, Math.round(image.height * scale));
  setCanvasSize(canvas, width, height);
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);
  ctx.drawImage(image, 0, 0, width, height);
  return ctx.getImageData(0, 0, width, height);
}

function getCropRect(item, useCrop) {
  if (useCrop && item?.cropAccepted && item.cropRect) return item.cropRect;
  return { x: 0, y: 0, width: item.width, height: item.height };
}

function drawSourceToCanvas(canvas, image, item, maxArea, options) {
  const crop = getCropRect(item, options.useCrop);
  const area = Math.max(1, crop.width * crop.height);
  const scale = Math.min(1, Math.sqrt(maxArea / area));
  const width = Math.max(1, Math.round(crop.width * scale));
  const height = Math.max(1, Math.round(crop.height * scale));
  const angle = options.useDeskew ? (item.skewAngle || 0) : 0;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });

  setCanvasSize(canvas, width, height);
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = maxArea === PREVIEW_AREA ? 'medium' : 'high';
  ctx.fillStyle = '#fff';
  ctx.fillRect(0, 0, width, height);

  if (Math.abs(angle) >= 0.3) {
    ctx.save();
    ctx.translate(width / 2, height / 2);
    ctx.rotate((angle * Math.PI) / 180);
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, -width / 2, -height / 2, width, height);
    ctx.restore();
  } else {
    ctx.drawImage(image, crop.x, crop.y, crop.width, crop.height, 0, 0, width, height);
  }

  return ctx.getImageData(0, 0, width, height);
}

function analyzeImageData(imageData) {
  const { data, width, height } = imageData;
  let sum = 0;
  let sumSq = 0;
  let dark = 0;
  let light = 0;
  let count = 0;
  const quadrants = [
    { sum: 0, count: 0 },
    { sum: 0, count: 0 },
    { sum: 0, count: 0 },
    { sum: 0, count: 0 },
  ];

  for (let y = 0; y < height; y += 2) {
    for (let x = 0; x < width; x += 2) {
      const index = (y * width + x) * 4;
      const luma = rgbaToLuma(data[index], data[index + 1], data[index + 2]);
      sum += luma;
      sumSq += luma * luma;
      if (luma < 72) dark += 1;
      if (luma > 210) light += 1;
      const q = (y < height / 2 ? 0 : 2) + (x < width / 2 ? 0 : 1);
      quadrants[q].sum += luma;
      quadrants[q].count += 1;
      count += 1;
    }
  }

  const safeCount = Math.max(1, count);
  const mean = sum / safeCount;
  const contrast = Math.sqrt(Math.max(0, (sumSq / safeCount) - (mean * mean)));
  const quadrantMeans = quadrants.map((q) => q.count ? q.sum / q.count : mean);
  const unevenLighting = Math.max(...quadrantMeans) - Math.min(...quadrantMeans);

  return {
    mean,
    contrast,
    darkRatio: dark / safeCount,
    lightRatio: light / safeCount,
    unevenLighting,
    lowContrast: contrast < 42,
    shadowed: unevenLighting > 34 || mean < 132,
    faded: contrast < 38 && mean > 150,
  };
}

function detectionLabel(analysis) {
  if (!analysis) return 'Waiting';
  const parts = [];
  if (analysis.lowContrast) parts.push('low contrast');
  if (analysis.shadowed) parts.push('shadows');
  if (analysis.faded) parts.push('faded text');
  return parts.length ? parts.join(', ') : 'Clean source';
}

function cropFromPreview(imageData, sourceWidth, sourceHeight) {
  const { data, width, height } = imageData;
  const borderSamples = [];
  const step = Math.max(1, Math.floor(Math.min(width, height) / 80));

  for (let x = 0; x < width; x += step) {
    for (const y of [0, height - 1]) {
      const index = (y * width + x) * 4;
      borderSamples.push(rgbaToLuma(data[index], data[index + 1], data[index + 2]));
    }
  }
  for (let y = 0; y < height; y += step) {
    for (const x of [0, width - 1]) {
      const index = (y * width + x) * 4;
      borderSamples.push(rgbaToLuma(data[index], data[index + 1], data[index + 2]));
    }
  }

  const borderMean = borderSamples.reduce((sum, value) => sum + value, 0) / Math.max(1, borderSamples.length);
  const threshold = Math.max(24, borderMean > 150 ? 18 : 32);
  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * 4;
      const luma = rgbaToLuma(data[index], data[index + 1], data[index + 2]);
      const looksLikeReceipt = Math.abs(luma - borderMean) > threshold || luma > 224 || luma < 80;
      if (!looksLikeReceipt) continue;
      minX = Math.min(minX, x);
      minY = Math.min(minY, y);
      maxX = Math.max(maxX, x);
      maxY = Math.max(maxY, y);
    }
  }

  if (maxX < minX || maxY < minY) return null;

  const pad = Math.max(6, Math.round(Math.min(width, height) * 0.018));
  minX = clamp(minX - pad, 0, width - 1);
  minY = clamp(minY - pad, 0, height - 1);
  maxX = clamp(maxX + pad, 0, width - 1);
  maxY = clamp(maxY + pad, 0, height - 1);

  const cropWidth = maxX - minX + 1;
  const cropHeight = maxY - minY + 1;
  const cropArea = cropWidth * cropHeight;
  const fullArea = width * height;
  if (cropArea > fullArea * 0.94 || cropArea < fullArea * 0.18) return null;

  const x = Math.max(0, Math.floor((minX / width) * sourceWidth));
  const y = Math.max(0, Math.floor((minY / height) * sourceHeight));
  const mappedWidth = Math.ceil((cropWidth / width) * sourceWidth);
  const mappedHeight = Math.ceil((cropHeight / height) * sourceHeight);

  return {
    x,
    y,
    width: Math.max(1, Math.min(sourceWidth - x, mappedWidth)),
    height: Math.max(1, Math.min(sourceHeight - y, mappedHeight)),
  };
}

function estimateSkew(imageData) {
  const { data, width, height } = imageData;
  let sumX = 0;
  let sumY = 0;
  let count = 0;
  const step = Math.max(1, Math.floor(Math.min(width, height) / 140));

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * 4;
      const luma = rgbaToLuma(data[index], data[index + 1], data[index + 2]);
      if (luma > 120) continue;
      sumX += x;
      sumY += y;
      count += 1;
    }
  }

  if (count < 30) return 0;
  const meanX = sumX / count;
  const meanY = sumY / count;
  let covXX = 0;
  let covYY = 0;
  let covXY = 0;

  for (let y = 0; y < height; y += step) {
    for (let x = 0; x < width; x += step) {
      const index = (y * width + x) * 4;
      const luma = rgbaToLuma(data[index], data[index + 1], data[index + 2]);
      if (luma > 120) continue;
      const dx = x - meanX;
      const dy = y - meanY;
      covXX += dx * dx;
      covYY += dy * dy;
      covXY += dx * dy;
    }
  }

  const angle = (0.5 * Math.atan2(2 * covXY, covXX - covYY) * 180) / Math.PI;
  const normalized = Math.abs(angle) > 45 ? angle - Math.sign(angle) * 90 : angle;
  if (Math.abs(normalized) < 0.4 || Math.abs(normalized) > 7) return 0;
  return clamp(-normalized, -6, 6);
}

function noiseReductionPass(imageData, amount) {
  if (amount <= 0) return imageData;
  const { data, width, height } = imageData;
  const source = new Uint8ClampedArray(data);
  const blend = clamp(amount / 70, 0, 0.72);

  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = (y * width + x) * 4;
      let sum = 0;
      for (let ky = -1; ky <= 1; ky += 1) {
        for (let kx = -1; kx <= 1; kx += 1) {
          const sample = ((y + ky) * width + (x + kx)) * 4;
          sum += source[sample];
        }
      }
      const average = sum / 9;
      const value = source[index] * (1 - blend) + average * blend;
      data[index] = value;
      data[index + 1] = value;
      data[index + 2] = value;
    }
  }

  return imageData;
}

function autoSettings(base, analysis) {
  if (!analysis) return { ...base, processMode: 'receipt' };
  return {
    brightness: clamp(base.brightness + (analysis.mean < 130 ? 8 : 0) + (analysis.faded ? 6 : 0), -60, 60),
    contrast: clamp(base.contrast + (analysis.lowContrast ? 18 : 4) + (analysis.faded ? 12 : 0), 0, 80),
    shadow: clamp(base.shadow + (analysis.shadowed ? 16 : 0), 0, 80),
    noise: clamp(base.noise + (analysis.darkRatio > 0.22 ? 8 : 0), 0, 50),
    processMode: analysis.faded || analysis.lowContrast ? 'receipt' : 'document',
  };
}

function effectiveSettings(mode, sliders, analysis, archiveOutput) {
  if (archiveOutput) {
    return {
      brightness: clamp(sliders.brightness + 4, -60, 60),
      contrast: clamp(Math.max(sliders.contrast, 62), 0, 80),
      shadow: clamp(Math.max(sliders.shadow, 36), 0, 80),
      noise: sliders.noise,
      processMode: 'bw',
    };
  }
  if (mode === 'auto') return autoSettings(sliders, analysis);
  return { ...sliders, processMode: mode };
}

function applyEnhancement(imageData, settings, analysis) {
  const { data } = imageData;
  const contrastFactor = (259 * (settings.contrast + 255)) / (255 * (259 - settings.contrast));
  const brightnessShift = settings.brightness * 1.35;
  const shadowLift = settings.shadow / 100;
  const threshold = clamp((analysis?.mean || 150) - 8 + (settings.contrast * 0.18), 112, 182);

  for (let i = 0; i < data.length; i += 4) {
    let gray = rgbaToLuma(data[i], data[i + 1], data[i + 2]);
    gray = contrastFactor * (gray - 128) + 128 + brightnessShift;

    const backgroundLift = Math.max(0, gray - 160) * shadowLift * 0.74;
    const textDrop = Math.max(0, 112 - gray) * (settings.contrast / 80) * 0.58;
    gray += backgroundLift;
    gray -= textDrop;

    if (settings.processMode === 'receipt') {
      if (gray > 218) gray = 255;
      if (gray < 48) gray = 0;
      gray = clamp(((gray - 38) / 205) * 255, 0, 255);
    } else if (settings.processMode === 'document') {
      if (gray > 190) gray += (255 - gray) * 0.7;
      if (gray < 88) gray *= 0.78;
      gray = clamp(gray, 0, 255);
    } else if (settings.processMode === 'bw') {
      gray = gray < threshold ? 0 : 255;
    } else {
      gray = clamp(gray, 0, 255);
    }

    data[i] = gray;
    data[i + 1] = gray;
    data[i + 2] = gray;
    data[i + 3] = 255;
  }

  return settings.processMode === 'bw' ? imageData : noiseReductionPass(imageData, settings.noise);
}

export default {
  async init() {
    destroyReceiptEnhancer();

    const upload = document.getElementById('re-upload');
    const dropZone = document.getElementById('re-drop-zone');
    const uploadStatusEl = document.getElementById('re-upload-status');
    const statusEl = document.getElementById('re-status');
    const modeButtons = Array.from(document.querySelectorAll('.receipt-mode-card'));
    const previewButtons = Array.from(document.querySelectorAll('.receipt-preview-toggle button'));
    const brightnessEl = document.getElementById('re-brightness');
    const contrastEl = document.getElementById('re-contrast');
    const shadowEl = document.getElementById('re-shadow');
    const noiseEl = document.getElementById('re-noise');
    const brightnessVal = document.getElementById('re-brightness-val');
    const contrastVal = document.getElementById('re-contrast-val');
    const shadowVal = document.getElementById('re-shadow-val');
    const noiseVal = document.getElementById('re-noise-val');
    const resetAdvancedBtn = document.getElementById('re-reset-advanced');
    const autoCropEl = document.getElementById('re-auto-crop');
    const deskewEl = document.getElementById('re-deskew');
    const archiveEl = document.getElementById('re-archive');
    const formatEl = document.getElementById('re-format');
    const btnDownloadCurrent = document.getElementById('re-download-current');
    const btnDownloadPdf = document.getElementById('re-download-pdf');
    const cropActions = document.getElementById('re-crop-actions');
    const cropStatusEl = document.getElementById('re-crop-status');
    const btnAcceptCrop = document.getElementById('re-accept-crop');
    const btnIgnoreCrop = document.getElementById('re-ignore-crop');
    const countEl = document.getElementById('re-count');
    const activeInfoEl = document.getElementById('re-active-info');
    const detectionStatusEl = document.getElementById('re-detection-status');
    const formatStatusEl = document.getElementById('re-format-status');
    const previewStatusEl = document.getElementById('re-preview-status');
    const emptyEl = document.getElementById('re-empty');
    const previewWrap = document.getElementById('re-preview-wrap');
    const sliderView = document.getElementById('re-slider-view');
    const sideView = document.getElementById('re-side-view');
    const sliderFrame = document.getElementById('re-slider-frame');
    const compareSlider = document.getElementById('re-compare-slider');
    const originalCanvas = document.getElementById('re-original-canvas');
    const outputCanvas = document.getElementById('re-output-canvas');
    const sideOriginalCanvas = document.getElementById('re-side-original-canvas');
    const sideOutputCanvas = document.getElementById('re-side-output-canvas');
    const workCanvas = document.getElementById('re-work-canvas');
    const exportCanvas = document.getElementById('re-export-canvas');
    const listEl = document.getElementById('re-list');
    const queueNoteEl = document.getElementById('re-queue-note');
    const clearBtn = document.getElementById('re-clear');

    const cleanups = [];
    const on = (target, event, handler, options) => {
      target.addEventListener(event, handler, options);
      cleanups.push(() => target.removeEventListener(event, handler, options));
    };

    let items = [];
    let mode = 'auto';
    let activeItem = null;
    let activeImage = null;
    let activeImageItem = null;
    let previewView = 'slider';
    let renderToken = 0;
    let processing = false;

    const setStatus = (message) => {
      statusEl.textContent = message;
    };

    const sliderSettings = () => ({
      brightness: Number(brightnessEl.value),
      contrast: Number(contrastEl.value),
      shadow: Number(shadowEl.value),
      noise: Number(noiseEl.value),
    });

    const updateSliderLabels = () => {
      brightnessVal.textContent = brightnessEl.value;
      contrastVal.textContent = contrastEl.value;
      shadowVal.textContent = shadowEl.value;
      noiseVal.textContent = noiseEl.value;
    };

    const setSliders = (values) => {
      brightnessEl.value = String(values.brightness);
      contrastEl.value = String(values.contrast);
      shadowEl.value = String(values.shadow);
      noiseEl.value = String(values.noise);
      updateSliderLabels();
    };

    const setMode = (nextMode, resetControls = true) => {
      mode = nextMode;
      if (resetControls) setSliders(MODE_DEFAULTS[mode]);
      modeButtons.forEach((button) => {
        const isActive = button.dataset.mode === mode;
        button.classList.toggle('is-active', isActive);
        button.setAttribute('aria-checked', String(isActive));
      });
      document.getElementById('re-mode-status').textContent = MODE_COPY[mode] || MODE_COPY.auto;
    };

    const setPreviewView = (nextView) => {
      previewView = nextView;
      sliderView.classList.toggle('hidden', previewView !== 'slider');
      sideView.classList.toggle('hidden', previewView !== 'side');
      previewButtons.forEach((button) => button.classList.toggle('active', button.dataset.view === previewView));
    };

    const selectedPdfItems = () => {
      const selected = items.filter((item) => item.selected);
      return selected.length ? selected : items;
    };

    const updateCropActions = () => {
      if (!activeItem || !autoCropEl.checked || !activeItem.cropRect || activeItem.cropIgnored || activeItem.cropAccepted) {
        cropActions.classList.add('hidden');
        return;
      }
      cropStatusEl.textContent = 'A receipt boundary was detected. You can use the crop or keep the full image.';
      cropActions.classList.remove('hidden');
    };

    const updateSummary = () => {
      const count = items.length;
      const selectedCount = items.filter((item) => item.selected).length;
      countEl.textContent = `${count} selected`;
      uploadStatusEl.textContent = count ? `${count} receipt${count === 1 ? '' : 's'} in queue.` : 'Select, drop, paste, or capture receipts.';
      activeInfoEl.textContent = activeItem ? `${activeItem.file.name} (${activeItem.width} × ${activeItem.height})` : 'None';
      detectionStatusEl.textContent = activeItem ? detectionLabel(activeItem.analysis) : 'Waiting';
      formatStatusEl.textContent = formatEl.options[formatEl.selectedIndex]?.textContent || 'PNG';
      btnDownloadCurrent.disabled = processing || !activeItem;
      btnDownloadPdf.disabled = processing || !items.length;
      clearBtn.disabled = processing || !items.length;
      queueNoteEl.textContent = items.length
        ? `${selectedCount || count} receipt${(selectedCount || count) === 1 ? '' : 's'} will be used for PDF export.`
        : 'PDF export follows this order.';
      updateCropActions();
    };

    const renderQueue = () => {
      listEl.replaceChildren();
      if (!items.length) {
        const empty = document.createElement('div');
        empty.className = 'preview-empty receipt-list-empty';
        empty.textContent = 'Selected receipts will appear here.';
        listEl.append(empty);
        updateSummary();
        return;
      }

      items.forEach((item, index) => {
        const row = document.createElement('article');
        row.className = 'receipt-row';
        row.classList.toggle('is-active', item === activeItem);

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = item.selected;
        checkbox.setAttribute('aria-label', `Include ${item.file.name} in PDF export`);
        checkbox.disabled = processing;
        checkbox.addEventListener('change', () => {
          item.selected = checkbox.checked;
          updateSummary();
        });

        const thumb = document.createElement('img');
        thumb.src = item.thumbUrl;
        thumb.alt = '';
        thumb.loading = 'lazy';

        const meta = document.createElement('div');
        meta.className = 'receipt-row-meta';
        const name = document.createElement('strong');
        name.textContent = item.file.name;
        const details = document.createElement('span');
        const cropText = item.cropAccepted ? 'crop applied' : item.cropRect ? 'crop suggested' : 'full image';
        details.textContent = `${item.width} × ${item.height} • ${formatBytes(item.file.size)} • ${cropText}`;
        meta.append(name, details);

        const actions = document.createElement('div');
        actions.className = 'receipt-row-actions';
        const previewButton = document.createElement('button');
        previewButton.type = 'button';
        previewButton.className = 'btn btn-secondary';
        previewButton.textContent = 'Preview';
        previewButton.disabled = processing;
        previewButton.addEventListener('click', () => setActiveItem(item));

        const upButton = document.createElement('button');
        upButton.type = 'button';
        upButton.className = 'btn btn-secondary';
        upButton.textContent = 'Up';
        upButton.disabled = processing || index === 0;
        upButton.addEventListener('click', () => {
          [items[index - 1], items[index]] = [items[index], items[index - 1]];
          renderQueue();
        });

        const downButton = document.createElement('button');
        downButton.type = 'button';
        downButton.className = 'btn btn-secondary';
        downButton.textContent = 'Down';
        downButton.disabled = processing || index === items.length - 1;
        downButton.addEventListener('click', () => {
          [items[index], items[index + 1]] = [items[index + 1], items[index]];
          renderQueue();
        });

        const removeButton = document.createElement('button');
        removeButton.type = 'button';
        removeButton.className = 'btn btn-secondary';
        removeButton.textContent = 'Remove';
        removeButton.disabled = processing;
        removeButton.addEventListener('click', () => removeItem(item));

        actions.append(previewButton, upButton, downButton, removeButton);
        row.append(checkbox, thumb, meta, actions);
        listEl.append(row);
      });
      updateSummary();
    };

    const clearActiveImage = () => {
      closeImage(activeImage);
      activeImage = null;
      activeImageItem = null;
    };

    const ensureActiveImage = async () => {
      if (!activeItem) return null;
      if (activeImage && activeImageItem === activeItem) return activeImage;
      clearActiveImage();
      activeImage = await FileHelper.loadImage(activeItem.file);
      activeImageItem = activeItem;
      return activeImage;
    };

    const renderPreview = async () => {
      updateSliderLabels();
      renderToken += 1;
      const token = renderToken;
      if (!activeItem) {
        emptyEl.classList.remove('hidden');
        previewWrap.classList.add('hidden');
        previewStatusEl.textContent = 'Upload a receipt to see the enhanced result.';
        updateSummary();
        return;
      }

      previewStatusEl.textContent = 'Enhancing preview...';
      try {
        const image = await ensureActiveImage();
        if (!image || token !== renderToken) return;
        const sourceData = drawSourceToCanvas(originalCanvas, image, activeItem, PREVIEW_AREA, {
          useCrop: autoCropEl.checked,
          useDeskew: deskewEl.checked,
        });
        const snapshot = new ImageData(
          new Uint8ClampedArray(sourceData.data),
          sourceData.width,
          sourceData.height,
        );
        const settings = effectiveSettings(mode, sliderSettings(), activeItem.analysis, archiveEl.checked);
        const enhanced = applyEnhancement(snapshot, settings, activeItem.analysis);
        setCanvasSize(outputCanvas, sourceData.width, sourceData.height);
        outputCanvas.getContext('2d', { willReadFrequently: true }).putImageData(enhanced, 0, 0);
        copyCanvas(originalCanvas, sideOriginalCanvas);
        copyCanvas(outputCanvas, sideOutputCanvas);
        if (token !== renderToken) return;
        emptyEl.classList.add('hidden');
        previewWrap.classList.remove('hidden');
        previewStatusEl.textContent = `Preview ready. Detection: ${detectionLabel(activeItem.analysis)}.`;
        updateSummary();
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to preview receipt.');
        previewStatusEl.textContent = 'Preview failed. Try a smaller or different image.';
      }
    };

    const setActiveItem = async (item) => {
      activeItem = item || null;
      clearActiveImage();
      renderQueue();
      await renderPreview();
    };

    const removeItem = async (item) => {
      const wasActive = item === activeItem;
      URL.revokeObjectURL(item.thumbUrl);
      items = items.filter((candidate) => candidate !== item);
      if (wasActive) {
        clearActiveImage();
        activeItem = items[0] || null;
      }
      renderQueue();
      await renderPreview();
    };

    const validateFile = async (file) => {
      const inspection = await FileHelper.inspectImage(file, MAX_MB);
      if (!inspection.ok) return inspection;
      if (!SUPPORTED_FORMATS.has(inspection.format)) {
        return { ok: false, error: 'Unsupported format. Use JPG, PNG, WebP, AVIF, HEIC, or HEIF.' };
      }
      return inspection;
    };

    const makeItem = async (file) => {
      const validation = await validateFile(file);
      if (!validation.ok) throw new Error(validation.error);
      const image = await FileHelper.loadImage(file);
      try {
        if (!image.width || !image.height) throw new Error('The selected image appears corrupted.');
        const scanData = drawFullImageToCanvas(workCanvas, image, ANALYSIS_AREA);
        const analysis = analyzeImageData(scanData);
        const cropRect = cropFromPreview(scanData, image.width, image.height);
        const skewAngle = estimateSkew(scanData);
        return {
          id: globalThis.crypto?.randomUUID ? globalThis.crypto.randomUUID() : `${Date.now()}-${Math.random()}`,
          file,
          width: image.width,
          height: image.height,
          format: validation.format,
          selected: true,
          analysis,
          cropRect,
          cropAccepted: false,
          cropIgnored: false,
          skewAngle,
          thumbUrl: URL.createObjectURL(file),
        };
      } finally {
        closeImage(image);
        resetCanvas(workCanvas);
      }
    };

    const addFiles = async (fileList) => {
      const all = Array.from(fileList || []);
      const incoming = all.filter(isImageCandidate);
      if (!incoming.length) {
        upload.value = '';
        if (all.length) UI.showError(all.length === 1 ? `${all[0].name} isn't an image. Choose a photo of a receipt.` : "None of those files are images. Choose photos of receipts.");
        return;
      }
      if (incoming.length < all.length) {
        const skipped = all.length - incoming.length;
        UI.showError(`${skipped} file${skipped === 1 ? " isn't an image and was" : "s aren't images and were"} skipped.`);
      }

      const available = Math.max(0, MAX_FILES - items.length);
      const accepted = incoming.slice(0, available);
      if (incoming.length > available) {
        UI.showError(`Receipt Enhancer supports up to ${MAX_FILES} receipts per PDF batch.`);
      }

      setStatus('Loading receipts locally...');
      try {
        for (const file of accepted) {
          try {
            const item = await makeItem(file);
            items.push(item);
            setStatus(`Loaded ${items.length} receipt${items.length === 1 ? '' : 's'}.`);
            await yieldToMain();
          } catch (error) {
            console.warn(error);
            UI.showError(`${file.name}: ${error.message || 'Could not load receipt.'}`);
          }
        }
        if (!activeItem && items.length) activeItem = items[0];
        renderQueue();
        await renderPreview();
        setStatus(items.length
          ? 'Receipts ready. Choose a mode and review the result.'
          : 'No valid receipt images were loaded.');
      } finally {
        upload.value = '';
      }
    };

    const renderItemToBlob = async (item, mime) => {
      let image = null;
      let shouldClose = false;
      if (item === activeItem && activeImage) {
        image = activeImage;
      } else {
        image = await FileHelper.loadImage(item.file);
        shouldClose = true;
      }

      try {
        const sourceData = drawSourceToCanvas(exportCanvas, image, item, exportArea(item), {
          useCrop: autoCropEl.checked,
          useDeskew: deskewEl.checked,
        });
        const snapshot = new ImageData(
          new Uint8ClampedArray(sourceData.data),
          sourceData.width,
          sourceData.height,
        );
        const settings = effectiveSettings(mode, sliderSettings(), item.analysis, archiveEl.checked);
        const enhanced = applyEnhancement(snapshot, settings, item.analysis);
        exportCanvas.getContext('2d', { willReadFrequently: true }).putImageData(enhanced, 0, 0);
        const outputMime = mime === 'application/pdf' ? 'image/jpeg' : mime;
        const blob = await canvasToBlob(exportCanvas, outputMime, 0.92);
        return { blob, width: exportCanvas.width, height: exportCanvas.height };
      } finally {
        if (shouldClose) closeImage(image);
        resetCanvas(exportCanvas);
      }
    };

    const makePdfBlob = async (pdfItems) => {
      const PDFLib = await loadPdfLib();
      const pdf = await PDFLib.PDFDocument.create();
      for (const item of pdfItems) {
        const rendered = await renderItemToBlob(item, 'image/jpeg');
        const bytes = await rendered.blob.arrayBuffer();
        const embedded = await pdf.embedJpg(bytes);
        const page = pdf.addPage([rendered.width, rendered.height]);
        page.drawImage(embedded, {
          x: 0,
          y: 0,
          width: rendered.width,
          height: rendered.height,
        });
        await yieldToMain();
      }
      const bytes = await pdf.save();
      return new Blob([bytes], { type: 'application/pdf' });
    };

    const setProcessing = (nextValue) => {
      processing = nextValue;
      renderQueue();
      updateSummary();
    };

    const downloadCurrent = async () => {
      if (!activeItem) {
        UI.showError('Select a receipt first.');
        return;
      }
      setProcessing(true);
      UI.setLoading(btnDownloadCurrent, true, 'Download Current');
      try {
        const mime = formatEl.value;
        const blob = mime === 'application/pdf'
          ? await makePdfBlob([activeItem])
          : (await renderItemToBlob(activeItem, mime)).blob;
        FileHelper.downloadBlob(outputName(activeItem, mime), blob);
        UI.showSuccess('Enhanced receipt downloaded.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to export receipt.');
      } finally {
        UI.setLoading(btnDownloadCurrent, false, 'Download Current');
        setProcessing(false);
      }
    };

    const downloadPdf = async () => {
      if (!items.length) {
        UI.showError('Select one or more receipts first.');
        return;
      }
      const targets = selectedPdfItems();
      setProcessing(true);
      UI.setLoading(btnDownloadPdf, true, 'Download PDF');
      try {
        const blob = await makePdfBlob(targets);
        const first = targets[0] || activeItem || items[0];
        FileHelper.downloadBlob(`${safeBaseName(first.file.name)}-receipts.pdf`, blob);
        UI.showSuccess('Receipt PDF downloaded.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to generate PDF.');
      } finally {
        UI.setLoading(btnDownloadPdf, false, 'Download PDF');
        setProcessing(false);
      }
    };

    on(upload, 'change', async (event) => {
      await addFiles(event.target.files);
    });

    on(dropZone, 'dragover', (event) => {
      event.preventDefault();
      dropZone.classList.add('dragging');
    });
    on(dropZone, 'dragleave', () => dropZone.classList.remove('dragging'));
    on(dropZone, 'drop', async (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      await addFiles(event.dataTransfer?.files || []);
    });

    on(window, 'paste', async (event) => {
      const files = Array.from(event.clipboardData?.items || [])
        .filter((entry) => entry.type.startsWith('image/'))
        .map((entry, index) => {
          const file = entry.getAsFile();
          if (!file) return null;
          const ext = file.type === 'image/png' ? 'png' : file.type === 'image/webp' ? 'webp' : 'jpg';
          return new File([file], `Pasted-Receipt-${index + 1}.${ext}`, { type: file.type });
        })
        .filter(Boolean);
      if (!files.length) return;
      event.preventDefault();
      await addFiles(files);
    });

    modeButtons.forEach((button) => {
      on(button, 'click', async () => {
        setMode(button.dataset.mode);
        await renderPreview();
      });
    });

    [brightnessEl, contrastEl, shadowEl, noiseEl].forEach((input) => {
      on(input, 'input', () => {
        updateSliderLabels();
        renderPreview();
      });
    });

    on(resetAdvancedBtn, 'click', async () => {
      setSliders(MODE_DEFAULTS[mode]);
      await renderPreview();
    });

    [autoCropEl, deskewEl, archiveEl, formatEl].forEach((input) => {
      on(input, 'change', async () => {
        updateSummary();
        await renderPreview();
      });
    });

    on(btnAcceptCrop, 'click', async () => {
      if (!activeItem?.cropRect) return;
      activeItem.cropAccepted = true;
      activeItem.cropIgnored = false;
      renderQueue();
      await renderPreview();
    });

    on(btnIgnoreCrop, 'click', async () => {
      if (!activeItem) return;
      activeItem.cropAccepted = false;
      activeItem.cropIgnored = true;
      renderQueue();
      await renderPreview();
    });

    previewButtons.forEach((button) => {
      on(button, 'click', () => setPreviewView(button.dataset.view));
    });

    on(compareSlider, 'input', () => {
      sliderFrame.style.setProperty('--re-split', `${compareSlider.value}%`);
    });

    on(btnDownloadCurrent, 'click', downloadCurrent);
    on(btnDownloadPdf, 'click', downloadPdf);
    on(clearBtn, 'click', async () => {
      items.forEach((item) => URL.revokeObjectURL(item.thumbUrl));
      items = [];
      activeItem = null;
      clearActiveImage();
      renderQueue();
      await renderPreview();
      setStatus('Queue cleared.');
    });

    destroyReceiptEnhancer = () => {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      items.forEach((item) => URL.revokeObjectURL(item.thumbUrl));
      items = [];
      activeItem = null;
      clearActiveImage();
      [originalCanvas, outputCanvas, sideOriginalCanvas, sideOutputCanvas, workCanvas, exportCanvas].forEach(resetCanvas);
    };

    setMode('auto');
    setPreviewView('slider');
    renderQueue();
    await renderPreview();
  },

  destroy() {
    destroyReceiptEnhancer();
    destroyReceiptEnhancer = () => {};
  },
};
