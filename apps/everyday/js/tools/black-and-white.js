import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_IMAGE_MB = 50;
const MAX_PREVIEW_AREA = 2_000_000;
const MAX_EXPORT_AREA = 36_000_000;
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic']);
const EXTENSIONS = { 'image/png': 'png', 'image/jpeg': 'jpg' };

const PRESETS = {
  photo: {
    label: 'Photo',
    description: 'Natural grayscale for photos.',
    output: 'grayscale',
    brightness: 0,
    contrast: 8,
    threshold: 150,
    sharpness: 0,
  },
  document: {
    label: 'Document',
    description: 'Clean black-and-white document output.',
    output: 'binary',
    brightness: 10,
    contrast: 42,
    threshold: 164,
    sharpness: 8,
  },
  receipt: {
    label: 'Receipt',
    description: 'Receipt text enhanced with background cleanup.',
    output: 'binary',
    brightness: 18,
    contrast: 55,
    threshold: 184,
    sharpness: 12,
  },
};

let destroyBlackWhite = () => {};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function createCanvasContext(canvas, alpha = true) {
  try {
    return canvas.getContext('2d', { alpha, colorSpace: 'display-p3' }) || canvas.getContext('2d', { alpha });
  } catch {
    return canvas.getContext('2d', { alpha });
  }
}

function resetCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = 1;
  canvas.height = 1;
}

function safeBaseName(name) {
  const leaf = String(name || 'black-white').replace(/\\/g, '/').split('/').pop() || 'black-white';
  const clean = leaf.replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f:*?"<>|/]+/g, '-').trim();
  return clean && clean !== '.' && clean !== '..' ? clean : 'black-white';
}

function canvasToBlob(canvas, mime, quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Export failed. Try a smaller image or a different format.'));
    }, mime, quality);
  });
}

function contrastAdjust(value, contrast) {
  const factor = (259 * (contrast + 255)) / (255 * (259 - contrast));
  return factor * (value - 128) + 128;
}

function getGrayValues(imageData, settings) {
  const data = imageData.data;
  const gray = new Float32Array(imageData.width * imageData.height);
  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    const luma = data[i] * 0.299 + data[i + 1] * 0.587 + data[i + 2] * 0.114;
    gray[p] = clamp(contrastAdjust(luma, settings.contrast) + settings.brightness, 0, 255);
  }
  return gray;
}

function applySharpness(gray, width, height, amount) {
  if (!amount) return gray;
  const strength = clamp(amount, 0, 60) / 100;
  const sharpened = new Float32Array(gray.length);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const index = y * width + x;
      const center = gray[index];
      const left = gray[y * width + Math.max(0, x - 1)];
      const right = gray[y * width + Math.min(width - 1, x + 1)];
      const up = gray[Math.max(0, y - 1) * width + x];
      const down = gray[Math.min(height - 1, y + 1) * width + x];
      const edge = center * 4 - left - right - up - down;
      sharpened[index] = clamp(center + edge * strength, 0, 255);
    }
  }

  return sharpened;
}

function processImageData(source, settings) {
  const output = new ImageData(new Uint8ClampedArray(source.data), source.width, source.height);
  const data = output.data;
  const gray = applySharpness(getGrayValues(source, settings), source.width, source.height, settings.sharpness);
  const threshold = clamp(settings.threshold, 80, 230);

  for (let i = 0, p = 0; i < data.length; i += 4, p++) {
    let value = gray[p];

    if (settings.output === 'grayscale') {
      value = clamp(value, 0, 255);
    } else {
      if (settings.preset === 'receipt' && value > threshold - 18) value = 255;
      value = value < threshold ? 0 : 255;
    }

    data[i] = value;
    data[i + 1] = value;
    data[i + 2] = value;
  }

  return output;
}

function previewDimensions(width, height) {
  const scale = Math.min(1, Math.sqrt(MAX_PREVIEW_AREA / (width * height)));
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
  };
}

export default {
  init() {
    destroyBlackWhite();

    const els = {
      upload: document.getElementById('bw-upload'),
      dropZone: document.getElementById('bw-drop-zone'),
      presetButtons: Array.from(document.querySelectorAll('.bw-preset-card')),
      format: document.getElementById('bw-format'),
      download: document.getElementById('bw-download'),
      advanced: document.getElementById('bw-advanced'),
      brightness: document.getElementById('bw-brightness'),
      contrast: document.getElementById('bw-contrast'),
      threshold: document.getElementById('bw-threshold'),
      sharpness: document.getElementById('bw-sharpness'),
      brightnessVal: document.getElementById('bw-brightness-val'),
      contrastVal: document.getElementById('bw-contrast-val'),
      thresholdVal: document.getElementById('bw-threshold-val'),
      sharpnessVal: document.getElementById('bw-sharpness-val'),
      resetAdvanced: document.getElementById('bw-reset-advanced'),
      fileStatus: document.getElementById('bw-file-status'),
      resolution: document.getElementById('bw-resolution'),
      presetStatus: document.getElementById('bw-preset-status'),
      formatStatus: document.getElementById('bw-format-status'),
      status: document.getElementById('bw-status'),
      previewStatus: document.getElementById('bw-preview-status'),
      empty: document.getElementById('bw-empty'),
      previewWrap: document.getElementById('bw-preview-wrap'),
      sliderView: document.getElementById('bw-slider-view'),
      sideView: document.getElementById('bw-side-view'),
      sliderFrame: document.querySelector('.bw-slider-frame'),
      compareSlider: document.getElementById('bw-compare-slider'),
      viewSlider: document.getElementById('bw-view-slider'),
      viewSide: document.getElementById('bw-view-side'),
      originalCanvas: document.getElementById('bw-original-canvas'),
      outputCanvas: document.getElementById('bw-output-canvas'),
      sideOriginalCanvas: document.getElementById('bw-side-original-canvas'),
      sideOutputCanvas: document.getElementById('bw-side-output-canvas'),
      workCanvas: document.getElementById('bw-work-canvas'),
      exportCanvas: document.getElementById('bw-export-canvas'),
    };

    if (!els.upload || !els.outputCanvas || !els.exportCanvas) {
      UI.showError('Black & White Converter is unavailable in this browser.');
      return;
    }

    const originalCtx = createCanvasContext(els.originalCanvas, true);
    const outputCtx = createCanvasContext(els.outputCanvas, true);
    const sideOriginalCtx = createCanvasContext(els.sideOriginalCanvas, true);
    const sideOutputCtx = createCanvasContext(els.sideOutputCanvas, true);
    const workCtx = createCanvasContext(els.workCanvas, true);
    const exportCtx = createCanvasContext(els.exportCanvas, true);
    const listeners = [];

    const state = {
      file: null,
      image: null,
      sourceWidth: 0,
      sourceHeight: 0,
      previewImageData: null,
      preset: 'photo',
      view: 'slider',
      rendering: false,
      renderToken: 0,
    };

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      listeners.push(() => target.removeEventListener(type, handler, options));
    };

    function setStatus(message) {
      els.status.textContent = message;
    }

    function setPreviewStatus(message) {
      els.previewStatus.textContent = message;
    }

    function settingsFromControls() {
      const base = PRESETS[state.preset] || PRESETS.photo;
      return {
        ...base,
        preset: state.preset,
        brightness: Number(els.brightness.value),
        contrast: Number(els.contrast.value),
        threshold: Number(els.threshold.value),
        sharpness: Number(els.sharpness.value),
      };
    }

    function setAdvancedControls(settings) {
      els.brightness.value = settings.brightness;
      els.contrast.value = settings.contrast;
      els.threshold.value = settings.threshold;
      els.sharpness.value = settings.sharpness;
      updateAdvancedLabels();
    }

    function updateAdvancedLabels() {
      els.brightnessVal.textContent = String(els.brightness.value);
      els.contrastVal.textContent = String(els.contrast.value);
      els.thresholdVal.textContent = String(els.threshold.value);
      els.sharpnessVal.textContent = String(els.sharpness.value);
    }

    function updatePresetUI() {
      els.presetButtons.forEach((button) => {
        const active = button.dataset.preset === state.preset;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-checked', active ? 'true' : 'false');
      });
      els.presetStatus.textContent = PRESETS[state.preset]?.label || 'Photo';
    }

    function updateFormatUI() {
      els.formatStatus.textContent = els.format.value === 'image/jpeg' ? 'JPEG' : 'PNG';
    }

    function updateViewUI() {
      const slider = state.view === 'slider';
      els.previewWrap.dataset.view = state.view;
      els.sliderView.classList.toggle('hidden', !slider);
      els.sideView.classList.toggle('hidden', slider);
      els.viewSlider.classList.toggle('is-active', slider);
      els.viewSide.classList.toggle('is-active', !slider);
    }

    function updateSummary() {
      const hasImage = Boolean(state.previewImageData);
      els.download.disabled = !hasImage || state.rendering;
      els.fileStatus.textContent = state.file ? state.file.name : 'No image selected';
      els.resolution.textContent = state.sourceWidth && state.sourceHeight ? `${state.sourceWidth} × ${state.sourceHeight}` : '-';
      updatePresetUI();
      updateFormatUI();
    }

    function resetImageState() {
      state.renderToken++;
      state.rendering = false;
      if (state.image && typeof state.image.close === 'function') state.image.close();
      state.file = null;
      state.image = null;
      state.sourceWidth = 0;
      state.sourceHeight = 0;
      state.previewImageData = null;
      [els.originalCanvas, els.outputCanvas, els.sideOriginalCanvas, els.sideOutputCanvas, els.workCanvas, els.exportCanvas]
        .forEach(resetCanvas);
      els.empty.classList.remove('hidden');
      els.previewWrap.classList.add('hidden');
      els.upload.value = '';
      setStatus('Select an image to begin.');
      setPreviewStatus('Waiting for image');
      updateSummary();
    }

    function drawCanvasPair(originalCanvas, originalContext, outputCanvas, outputContext, sourceData, processedData) {
      originalCanvas.width = sourceData.width;
      originalCanvas.height = sourceData.height;
      outputCanvas.width = sourceData.width;
      outputCanvas.height = sourceData.height;
      originalContext.putImageData(sourceData, 0, 0);
      outputContext.putImageData(processedData, 0, 0);
    }

    function renderPreview() {
      updateAdvancedLabels();
      updateSummary();
      if (!state.previewImageData) return;
      const token = ++state.renderToken;
      state.rendering = true;
      els.download.disabled = true;
      setPreviewStatus('Updating preview...');

      requestAnimationFrame(() => {
        if (token !== state.renderToken || !state.previewImageData) {
          if (token === state.renderToken) {
            state.rendering = false;
            updateSummary();
          }
          return;
        }
        try {
          const processed = processImageData(state.previewImageData, settingsFromControls());
          drawCanvasPair(els.originalCanvas, originalCtx, els.outputCanvas, outputCtx, state.previewImageData, processed);
          drawCanvasPair(els.sideOriginalCanvas, sideOriginalCtx, els.sideOutputCanvas, sideOutputCtx, state.previewImageData, processed);
          els.empty.classList.add('hidden');
          els.previewWrap.classList.remove('hidden');
          setPreviewStatus('Preview ready');
          setStatus(`${PRESETS[state.preset].label} result ready. Download when it looks right.`);
        } catch (error) {
          console.error('[black-and-white] preview failed:', error);
          UI.showError('Unable to process preview. Try a smaller image.');
          setPreviewStatus('Preview failed');
        } finally {
          state.rendering = false;
          updateSummary();
        }
      });
    }

    async function loadFile(file) {
      if (!file) return;
      setStatus('Reading image locally...');
      try {
        const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
        if (!inspection.ok) throw new Error(inspection.error);
        if (!SUPPORTED_FORMATS.has(inspection.format)) {
          throw new Error('Unsupported format. Use JPEG, PNG, WebP, AVIF, HEIC, or HEIF.');
        }

        if (state.image && typeof state.image.close === 'function') state.image.close();
        const image = await FileHelper.loadImage(file);
        const width = image.width || image.naturalWidth;
        const height = image.height || image.naturalHeight;
        if (!width || !height) throw new Error('The selected image appears corrupted.');

        const preview = previewDimensions(width, height);
        els.workCanvas.width = preview.width;
        els.workCanvas.height = preview.height;
        workCtx.clearRect(0, 0, preview.width, preview.height);
        workCtx.drawImage(image, 0, 0, preview.width, preview.height);

        state.file = file;
        state.image = image;
        state.sourceWidth = width;
        state.sourceHeight = height;
        state.previewImageData = workCtx.getImageData(0, 0, preview.width, preview.height);
        els.upload.value = '';

        renderPreview();
      } catch (error) {
        els.upload.value = '';
        UI.showError(error.message || 'Could not load image.');
        setStatus('Could not load image. Try another file.');
      }
    }

    async function exportImage() {
      if (!state.file) {
        UI.showError('Select an image first.');
        return;
      }
      if (state.sourceWidth * state.sourceHeight > MAX_EXPORT_AREA) {
        UI.showError('Image exceeds available browser memory. Try a smaller image.');
        return;
      }

      try {
        els.download.disabled = true;
        setStatus('Preparing download locally...');
        const image = await FileHelper.loadImage(state.file);
        const width = image.width || image.naturalWidth;
        const height = image.height || image.naturalHeight;
        const mime = els.format.value;

        els.exportCanvas.width = width;
        els.exportCanvas.height = height;
        exportCtx.clearRect(0, 0, width, height);
        if (mime === 'image/jpeg') {
          exportCtx.fillStyle = '#ffffff';
          exportCtx.fillRect(0, 0, width, height);
        }
        exportCtx.drawImage(image, 0, 0, width, height);
        const source = exportCtx.getImageData(0, 0, width, height);
        exportCtx.putImageData(processImageData(source, settingsFromControls()), 0, 0);
        const blob = await canvasToBlob(els.exportCanvas, mime, 0.92);
        FileHelper.downloadBlob(`${safeBaseName(state.file.name)}-${state.preset}-black-white.${EXTENSIONS[mime] || 'png'}`, blob);
        if (typeof image.close === 'function') image.close();
        resetCanvas(els.exportCanvas);
        setStatus('Download ready.');
        UI.showSuccess('Black and white image downloaded.');
      } catch (error) {
        console.error('[black-and-white] export failed:', error);
        UI.showError(error.message || 'Export failed. Try another format or a smaller image.');
        setStatus('Export failed. Try another format or a smaller image.');
      } finally {
        updateSummary();
      }
    }

    function clipboardFiles(event) {
      return [...(event.clipboardData?.items || [])]
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .filter(Boolean);
    }

    on(els.dropZone, 'click', () => els.upload.click());
    on(els.dropZone, 'keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        els.upload.click();
      }
    });
    on(els.upload, 'change', (event) => loadFile(event.target.files?.[0]));
    on(els.dropZone, 'dragover', (event) => {
      event.preventDefault();
      els.dropZone.classList.add('is-dragover', 'dragging');
    });
    on(els.dropZone, 'dragleave', () => els.dropZone.classList.remove('is-dragover', 'dragging'));
    on(els.dropZone, 'drop', (event) => {
      event.preventDefault();
      els.dropZone.classList.remove('is-dragover', 'dragging');
      const file = [...(event.dataTransfer?.files || [])].find((item) => item.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(item.name));
      if (file) loadFile(file);
      else UI.showError('Drop a supported image: JPEG, PNG, WebP, AVIF, HEIC, or HEIF.');
    });
    on(document, 'paste', (event) => {
      const file = clipboardFiles(event)[0];
      if (file) {
        event.preventDefault();
        loadFile(file);
      }
    });

    els.presetButtons.forEach((button) => {
      on(button, 'click', () => {
        state.preset = button.dataset.preset || 'photo';
        setAdvancedControls(PRESETS[state.preset] || PRESETS.photo);
        renderPreview();
      });
    });

    [els.brightness, els.contrast, els.threshold, els.sharpness].forEach((input) => {
      on(input, 'input', renderPreview);
    });
    on(els.resetAdvanced, 'click', () => {
      setAdvancedControls(PRESETS[state.preset] || PRESETS.photo);
      renderPreview();
    });
    on(els.format, 'change', updateSummary);
    on(els.download, 'click', exportImage);
    on(els.compareSlider, 'input', () => {
      els.sliderFrame.style.setProperty('--bw-split', `${els.compareSlider.value}%`);
    });
    on(els.viewSlider, 'click', () => {
      state.view = 'slider';
      updateViewUI();
    });
    on(els.viewSide, 'click', () => {
      state.view = 'side';
      updateViewUI();
    });

    setAdvancedControls(PRESETS.photo);
    updateViewUI();
    resetImageState();

    destroyBlackWhite = () => {
      listeners.splice(0).forEach((remove) => remove());
      resetImageState();
    };
  },

  destroy() {
    destroyBlackWhite();
    destroyBlackWhite = () => {};
  },
};
