import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_MB = 50;
const MAX_CANVAS_AREA = 14_000_000;
const MAX_CANVAS_SIDE = 5000;
const HISTORY_LIMIT = 28;
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic', 'bmp']);

let destroySignatureTool = () => {};

const clamp = (value, min, max) => Math.min(max, Math.max(min, value));

const rgbaToLuma = (r, g, b) => (r * 0.299) + (g * 0.587) + (b * 0.114);

const createCanvas = (width, height) => {
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
  return canvas;
};

const resetCanvas = (canvas) => {
  canvas.width = 0;
  canvas.height = 0;
};

const canvasToBlob = (canvas) => new Promise((resolve, reject) => {
  canvas.toBlob((blob) => {
    if (blob) resolve(blob);
    else reject(new Error('Export failed. Try a smaller or clearer signature.'));
  }, 'image/png');
});

const closeImage = (image) => {
  if (image && typeof image.close === 'function') image.close();
};

function isImageCandidate(file) {
  if (!file) return false;
  const type = String(file.type || '').toLowerCase();
  if (type.startsWith('image/') || !/\.\w{2,5}$/.test(file.name || '')) return true;
  return /\.(jpe?g|jfif|png|webp|avif|heic|heif|bmp)$/i.test(file.name || '');
}

function safeCanvasSize(width, height) {
  const maxSideScale = Math.min(1, MAX_CANVAS_SIDE / Math.max(width, height));
  const areaScale = Math.min(1, Math.sqrt(MAX_CANVAS_AREA / Math.max(1, width * height)));
  const scale = Math.min(maxSideScale, areaScale);
  return {
    width: Math.max(1, Math.round(width * scale)),
    height: Math.max(1, Math.round(height * scale)),
    scaled: scale < 0.999,
  };
}

function setCanvasSize(canvas, width, height) {
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = Math.max(1, Math.round(width));
  canvas.height = Math.max(1, Math.round(height));
}

function colorDistance(r1, g1, b1, r2, g2, b2) {
  const dr = r1 - r2;
  const dg = g1 - g2;
  const db = b1 - b2;
  return Math.sqrt((dr * dr) + (dg * dg) + (db * db));
}

function sampleBackground(imageData) {
  const { data, width, height } = imageData;
  const step = Math.max(1, Math.floor(Math.min(width, height) / 80));
  let r = 0;
  let g = 0;
  let b = 0;
  let count = 0;

  const addSample = (x, y) => {
    const index = (y * width + x) * 4;
    const alpha = data[index + 3] / 255;
    if (alpha < 0.1) return;
    r += data[index] * alpha;
    g += data[index + 1] * alpha;
    b += data[index + 2] * alpha;
    count += alpha;
  };

  for (let x = 0; x < width; x += step) {
    addSample(x, 0);
    addSample(x, height - 1);
  }
  for (let y = 0; y < height; y += step) {
    addSample(0, y);
    addSample(width - 1, y);
  }

  if (count < 1) return { r: 255, g: 255, b: 255, luma: 255 };
  const background = {
    r: r / count,
    g: g / count,
    b: b / count,
  };
  background.luma = rgbaToLuma(background.r, background.g, background.b);
  return background;
}

function getBoundingBox(mask, width, height, minAlpha = 12) {
  let left = width;
  let top = height;
  let right = -1;
  let bottom = -1;

  for (let y = 0; y < height; y += 1) {
    for (let x = 0; x < width; x += 1) {
      if (mask[(y * width) + x] <= minAlpha) continue;
      left = Math.min(left, x);
      top = Math.min(top, y);
      right = Math.max(right, x);
      bottom = Math.max(bottom, y);
    }
  }

  return right < left || bottom < top ? null : { left, top, right, bottom };
}

function cleanNoise(mask, width, height) {
  const next = new Uint8ClampedArray(mask);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = (y * width) + x;
      if (mask[index] < 22) {
        next[index] = 0;
        continue;
      }
      let neighbors = 0;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          if (!ox && !oy) continue;
          if (mask[((y + oy) * width) + (x + ox)] > 18) neighbors += 1;
        }
      }
      if (neighbors <= 1 && mask[index] < 128) next[index] = 0;
    }
  }
  return next;
}

function smoothMask(mask, width, height) {
  const next = new Uint8ClampedArray(mask);
  for (let y = 1; y < height - 1; y += 1) {
    for (let x = 1; x < width - 1; x += 1) {
      const index = (y * width) + x;
      let weighted = mask[index] * 4;
      let total = 4;
      for (let oy = -1; oy <= 1; oy += 1) {
        for (let ox = -1; ox <= 1; ox += 1) {
          if (!ox && !oy) continue;
          weighted += mask[((y + oy) * width) + (x + ox)];
          total += 1;
        }
      }
      next[index] = Math.round(weighted / total);
    }
  }
  return next;
}

function applyThickness(mask, width, height, amount) {
  const steps = Math.abs(Number(amount) || 0);
  if (!steps) return mask;
  let current = new Uint8ClampedArray(mask);

  for (let step = 0; step < steps; step += 1) {
    const next = new Uint8ClampedArray(current.length);
    for (let y = 0; y < height; y += 1) {
      for (let x = 0; x < width; x += 1) {
        let value = amount > 0 ? 0 : 255;
        for (let oy = -1; oy <= 1; oy += 1) {
          const py = y + oy;
          if (py < 0 || py >= height) continue;
          for (let ox = -1; ox <= 1; ox += 1) {
            const px = x + ox;
            if (px < 0 || px >= width) continue;
            const sample = current[(py * width) + px];
            value = amount > 0 ? Math.max(value, sample) : Math.min(value, sample);
          }
        }
        next[(y * width) + x] = value;
      }
    }
    current = next;
  }

  return current;
}

function weightedInkColor(data, mask, darkness) {
  let r = 0;
  let g = 0;
  let b = 0;
  let weight = 0;

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const alpha = mask[p];
    if (alpha < 28) continue;
    const w = alpha / 255;
    r += data[i] * w;
    g += data[i + 1] * w;
    b += data[i + 2] * w;
    weight += w;
  }

  if (weight < 1) return { r: 17, g: 17, b: 17 };
  const darken = clamp(1 - (darkness / 140), 0.42, 1.2);
  return {
    r: clamp(Math.round((r / weight) * darken), 0, 255),
    g: clamp(Math.round((g / weight) * darken), 0, 255),
    b: clamp(Math.round((b / weight) * darken), 0, 255),
  };
}

function extractSignature(sourceCanvas, options = {}) {
  if (!sourceCanvas?.width || !sourceCanvas?.height) return null;

  const width = sourceCanvas.width;
  const height = sourceCanvas.height;
  const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
  const sourceData = sourceCtx.getImageData(0, 0, width, height);
  const data = sourceData.data;
  const background = sampleBackground(sourceData);
  const backgroundIsLight = background.luma > 160;
  const darkness = Number(options.darkness) || 0;
  const thresholdShift = darkness * 0.28;
  const mask = new Uint8ClampedArray(width * height);

  for (let i = 0, p = 0; i < data.length; i += 4, p += 1) {
    const sourceAlpha = data[i + 3];
    if (sourceAlpha < 6) {
      mask[p] = 0;
      continue;
    }

    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    const luma = rgbaToLuma(r, g, b);
    const saturation = Math.max(r, g, b) - Math.min(r, g, b);
    const backgroundDistance = colorDistance(r, g, b, background.r, background.g, background.b);
    const darkerThanBackground = Math.max(0, background.luma - luma);
    const transparentSourceSignal = sourceAlpha < 248 ? sourceAlpha : 0;
    const inkSignal = Math.max(
      darkerThanBackground * 1.55,
      backgroundDistance * 1.22,
      (255 - luma) * (backgroundIsLight ? 0.78 : 0.54),
      saturation * 0.9,
      transparentSourceSignal,
    );
    const nearWhiteBackground = backgroundIsLight && luma > 232 && backgroundDistance < 28 && sourceAlpha > 240;
    const threshold = clamp(24 - thresholdShift, 7, 42);

    if (nearWhiteBackground) {
      mask[p] = 0;
      continue;
    }

    let alpha = clamp((inkSignal - threshold) * 3.1, 0, 255);
    if (sourceAlpha < 255) alpha = Math.max(alpha, sourceAlpha > 20 ? sourceAlpha : 0);
    if (luma < 92 && backgroundIsLight) alpha = Math.max(alpha, 220);
    mask[p] = alpha;
  }

  let filtered = cleanNoise(mask, width, height);
  filtered = smoothMask(filtered, width, height);
  filtered = applyThickness(filtered, width, height, Number(options.thickness) || 0);

  const bounds = getBoundingBox(filtered, width, height, 12);
  if (!bounds) return null;

  const padding = clamp(Number(options.padding) || 18, 0, 96);
  const crop = {
    left: clamp(bounds.left - padding, 0, width - 1),
    top: clamp(bounds.top - padding, 0, height - 1),
    right: clamp(bounds.right + padding, 0, width - 1),
    bottom: clamp(bounds.bottom + padding, 0, height - 1),
  };
  const cropWidth = Math.max(1, crop.right - crop.left + 1);
  const cropHeight = Math.max(1, crop.bottom - crop.top + 1);
  const output = createCanvas(cropWidth, cropHeight);
  const outputCtx = output.getContext('2d');
  const outputData = outputCtx.createImageData(output.width, output.height);
  const ink = weightedInkColor(data, filtered, darkness);

  for (let y = 0; y < cropHeight; y += 1) {
    for (let x = 0; x < cropWidth; x += 1) {
      const sourceX = crop.left + x;
      const sourceY = crop.top + y;
      const alpha = filtered[(sourceY * width) + sourceX];
      const index = ((y * cropWidth) + x) * 4;

      if (options.whiteBackground) {
        const opacity = alpha / 255;
        outputData.data[index] = Math.round((ink.r * opacity) + (255 * (1 - opacity)));
        outputData.data[index + 1] = Math.round((ink.g * opacity) + (255 * (1 - opacity)));
        outputData.data[index + 2] = Math.round((ink.b * opacity) + (255 * (1 - opacity)));
        outputData.data[index + 3] = 255;
      } else {
        outputData.data[index] = ink.r;
        outputData.data[index + 1] = ink.g;
        outputData.data[index + 2] = ink.b;
        outputData.data[index + 3] = alpha;
      }
    }
  }

  outputCtx.putImageData(outputData, 0, 0);
  return output;
}

function renderPreview(targetCanvas, sourceCanvas, transparent = false) {
  const ctx = targetCanvas.getContext('2d');
  ctx.clearRect(0, 0, targetCanvas.width, targetCanvas.height);
  if (!transparent) {
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, targetCanvas.width, targetCanvas.height);
  }
  if (!sourceCanvas?.width || !sourceCanvas?.height) return;

  const scale = Math.min(targetCanvas.width / sourceCanvas.width, targetCanvas.height / sourceCanvas.height);
  const drawWidth = sourceCanvas.width * scale;
  const drawHeight = sourceCanvas.height * scale;
  const x = (targetCanvas.width - drawWidth) / 2;
  const y = (targetCanvas.height - drawHeight) / 2;
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(sourceCanvas, x, y, drawWidth, drawHeight);
}

export default {
  init() {
    destroySignatureTool();

    const els = {
      sourceStatus: document.getElementById('sig-source-status'),
      previewStatus: document.getElementById('sig-preview-status'),
      modeButtons: Array.from(document.querySelectorAll('[data-sig-mode]')),
      modePanels: Array.from(document.querySelectorAll('[data-sig-panel]')),
      drawCanvas: document.getElementById('sig-draw-canvas'),
      undo: document.getElementById('sig-undo'),
      redo: document.getElementById('sig-redo'),
      clear: document.getElementById('sig-clear'),
      fileInput: document.getElementById('sig-file-input'),
      dropZone: document.getElementById('sig-drop-zone'),
      browse: document.getElementById('sig-browse'),
      removeUpload: document.getElementById('sig-remove-upload'),
      originalPreview: document.getElementById('sig-original-preview'),
      processedPreview: document.getElementById('sig-processed-preview'),
      status: document.getElementById('sig-status'),
      darkness: document.getElementById('sig-darkness'),
      thickness: document.getElementById('sig-thickness'),
      padding: document.getElementById('sig-padding'),
      darknessVal: document.getElementById('sig-darkness-val'),
      thicknessVal: document.getElementById('sig-thickness-val'),
      paddingVal: document.getElementById('sig-padding-val'),
      resetAdvanced: document.getElementById('sig-reset-advanced'),
      download: document.getElementById('sig-download'),
      downloadWhite: document.getElementById('sig-download-white'),
    };

    const drawCtx = els.drawCanvas.getContext('2d');
    const cleanups = [];
    const on = (target, event, handler, options) => {
      target.addEventListener(event, handler, options);
      cleanups.push(() => target.removeEventListener(event, handler, options));
    };

    let mode = 'draw';
    let drawing = false;
    let activePointerId = null;
    let uploadedCanvas = null;
    let uploadedName = '';
    let history = [];
    let historyIndex = -1;
    let processedCanvas = null;
    let previewQueued = false;
    let exporting = false;

    const advancedOptions = (whiteBackground = false) => ({
      darkness: Number(els.darkness.value),
      thickness: Number(els.thickness.value),
      padding: Number(els.padding.value),
      whiteBackground,
    });

    const setStatus = (message) => {
      els.status.textContent = message;
    };

    const updateAdvancedLabels = () => {
      els.darknessVal.textContent = els.darkness.value;
      els.thicknessVal.textContent = els.thickness.value;
      els.paddingVal.textContent = els.padding.value;
    };

    const setButtonsReady = (ready) => {
      els.download.disabled = exporting || !ready;
      els.downloadWhite.disabled = exporting || !ready;
    };

    const currentSourceCanvas = () => (mode === 'upload' ? uploadedCanvas : els.drawCanvas);

    const hasDrawContent = () => {
      if (!els.drawCanvas.width || !els.drawCanvas.height) return false; // the tool was closed
      const data = drawCtx.getImageData(0, 0, els.drawCanvas.width, els.drawCanvas.height).data;
      for (let i = 3; i < data.length; i += 4) {
        if (data[i] > 8) return true;
      }
      return false;
    };

    const updateUndoRedo = () => {
      els.undo.disabled = historyIndex <= 0;
      els.redo.disabled = historyIndex < 0 || historyIndex >= history.length - 1;
    };

    const pushHistory = () => {
      if (!els.drawCanvas.width || !els.drawCanvas.height) return;
      const snapshot = drawCtx.getImageData(0, 0, els.drawCanvas.width, els.drawCanvas.height);
      history = history.slice(0, historyIndex + 1);
      history.push(snapshot);
      if (history.length > HISTORY_LIMIT) history.shift();
      historyIndex = history.length - 1;
      updateUndoRedo();
    };

    const restoreHistory = (index) => {
      const snapshot = history[index];
      if (!snapshot) return;
      drawCtx.clearRect(0, 0, els.drawCanvas.width, els.drawCanvas.height);
      drawCtx.putImageData(snapshot, 0, 0);
      historyIndex = index;
      updateUndoRedo();
      updatePreview();
    };

    const configureDrawStyle = () => {
      const ratio = window.devicePixelRatio || 1;
      drawCtx.lineCap = 'round';
      drawCtx.lineJoin = 'round';
      drawCtx.strokeStyle = '#111111';
      drawCtx.lineWidth = Math.max(3, Math.round(4 * ratio));
    };

    const resizeDrawCanvas = () => {
      const holder = els.drawCanvas.parentElement;
      const rect = holder.getBoundingClientRect();
      const ratio = window.devicePixelRatio || 1;
      const cssWidth = Math.max(320, Math.floor(rect.width || 720));
      const cssHeight = Math.max(220, Math.min(320, Math.round(cssWidth * 0.34)));
      const previous = els.drawCanvas.width && els.drawCanvas.height ? createCanvas(els.drawCanvas.width, els.drawCanvas.height) : null;
      if (previous) previous.getContext('2d').drawImage(els.drawCanvas, 0, 0);

      setCanvasSize(els.drawCanvas, cssWidth * ratio, cssHeight * ratio);
      els.drawCanvas.style.width = `${cssWidth}px`;
      els.drawCanvas.style.height = `${cssHeight}px`;
      configureDrawStyle();

      if (previous) {
        drawCtx.drawImage(previous, 0, 0, els.drawCanvas.width, els.drawCanvas.height);
        resetCanvas(previous);
      }
      history = [];
      historyIndex = -1;
      pushHistory();
    };

    const setMode = (nextMode) => {
      mode = nextMode;
      els.modeButtons.forEach((button) => {
        const active = button.dataset.sigMode === mode;
        button.classList.toggle('is-active', active);
        button.setAttribute('aria-selected', String(active));
      });
      els.modePanels.forEach((panel) => panel.classList.toggle('hidden', panel.dataset.sigPanel !== mode));
      els.sourceStatus.textContent = mode === 'draw'
        ? 'Draw with mouse, touch, stylus, or trackpad.'
        : uploadedName || 'Upload a signature photo, scan, or transparent source image.';
      updatePreview();
    };

    const sourceExists = () => {
      if (mode === 'upload') return Boolean(uploadedCanvas);
      return hasDrawContent();
    };

    function updatePreview() {
      updateAdvancedLabels();
      if (previewQueued) return;
      previewQueued = true;
      requestAnimationFrame(() => {
        previewQueued = false;
        const source = currentSourceCanvas();
        renderPreview(els.originalPreview, source, false);

        if (!sourceExists()) {
          processedCanvas = null;
          els.processedPreview.getContext('2d').clearRect(0, 0, els.processedPreview.width, els.processedPreview.height);
          setButtonsReady(false);
          els.previewStatus.textContent = 'Automatic cleanup runs as soon as a signature exists.';
          setStatus(mode === 'draw'
            ? 'Draw a signature to generate a transparent PNG preview.'
            : 'Upload a signature image to generate a transparent PNG preview.');
          return;
        }

        processedCanvas = extractSignature(source, advancedOptions(false));
        if (!processedCanvas) {
          els.processedPreview.getContext('2d').clearRect(0, 0, els.processedPreview.width, els.processedPreview.height);
          setButtonsReady(false);
          els.previewStatus.textContent = 'No clear signature strokes were detected.';
          setStatus('Signature is empty or too faint. Use a clearer image or increase Darkness in Advanced options.');
          return;
        }

        renderPreview(els.processedPreview, processedCanvas, true);
        setButtonsReady(true);
        els.previewStatus.textContent = 'Transparent PNG preview ready.';
        setStatus('Automatic cleanup complete. Download the transparent PNG when it looks right.');
      });
    }

    const pointFromEvent = (event) => {
      const rect = els.drawCanvas.getBoundingClientRect();
      const scaleX = els.drawCanvas.width / Math.max(1, rect.width);
      const scaleY = els.drawCanvas.height / Math.max(1, rect.height);
      return {
        x: (event.clientX - rect.left) * scaleX,
        y: (event.clientY - rect.top) * scaleY,
      };
    };

    const startDraw = (event) => {
      if (mode !== 'draw') return;
      event.preventDefault();
      activePointerId = event.pointerId;
      els.drawCanvas.setPointerCapture?.(event.pointerId);
      drawing = true;
      const point = pointFromEvent(event);
      configureDrawStyle();
      drawCtx.beginPath();
      drawCtx.moveTo(point.x, point.y);
    };

    const moveDraw = (event) => {
      if (!drawing || event.pointerId !== activePointerId || mode !== 'draw') return;
      event.preventDefault();
      const point = pointFromEvent(event);
      drawCtx.lineTo(point.x, point.y);
      drawCtx.stroke();
    };

    const stopDraw = (event) => {
      if (!drawing || event.pointerId !== activePointerId) return;
      drawing = false;
      activePointerId = null;
      drawCtx.closePath();
      pushHistory();
      updatePreview();
    };

    const clearDrawing = () => {
      drawCtx.clearRect(0, 0, els.drawCanvas.width, els.drawCanvas.height);
      pushHistory();
      updatePreview();
    };

    const validateUpload = async (file) => {
      const inspection = await FileHelper.inspectImage(file, MAX_MB);
      if (!inspection.ok) return inspection;
      if (!SUPPORTED_FORMATS.has(inspection.format)) {
        return { ok: false, error: 'Unsupported format. Use JPG, PNG, WebP, AVIF, HEIC, HEIF, or BMP.' };
      }
      return inspection;
    };

    const loadUpload = async (file) => {
      if (!isImageCandidate(file)) {
        UI.showError('Choose a supported signature image.');
        return;
      }

      const validation = await validateUpload(file);
      if (!validation.ok) {
        UI.showError(validation.error);
        els.fileInput.value = '';
        return;
      }

      let image = null;
      try {
        image = await FileHelper.loadImage(file);
        if (!image.width || !image.height) throw new Error('The selected image appears corrupted.');
        const safe = safeCanvasSize(image.width, image.height);
        const canvas = createCanvas(safe.width, safe.height);
        const ctx = canvas.getContext('2d', { willReadFrequently: true });
        ctx.clearRect(0, 0, canvas.width, canvas.height);
        ctx.imageSmoothingEnabled = true;
        ctx.imageSmoothingQuality = 'high';
        ctx.drawImage(image, 0, 0, canvas.width, canvas.height);
        if (uploadedCanvas) resetCanvas(uploadedCanvas);
        uploadedCanvas = canvas;
        uploadedName = file.name;
        els.sourceStatus.textContent = safe.scaled
          ? `${file.name} loaded. Large image scaled safely for browser memory.`
          : `${file.name} loaded.`;
        setMode('upload');
        UI.showSuccess('Signature image loaded.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Could not load signature image.');
      } finally {
        closeImage(image);
        els.fileInput.value = '';
      }
    };

    const removeUpload = () => {
      if (uploadedCanvas) resetCanvas(uploadedCanvas);
      uploadedCanvas = null;
      uploadedName = '';
      els.fileInput.value = '';
      els.sourceStatus.textContent = 'Upload a signature photo, scan, or transparent source image.';
      updatePreview();
    };

    const resetAdvanced = () => {
      els.darkness.value = '15';
      els.thickness.value = '0';
      els.padding.value = '18';
      updatePreview();
    };

    const download = async (whiteBackground = false) => {
      if (exporting) return;
      const source = currentSourceCanvas();
      if (!sourceExists() || !source) {
        UI.showError(mode === 'draw' ? 'Draw a signature first.' : 'Upload a signature image first.');
        return;
      }

      const exportCanvas = extractSignature(source, advancedOptions(whiteBackground));
      if (!exportCanvas) {
        UI.showError('Could not detect signature strokes. Try a clearer source or increase Darkness in Advanced options.');
        return;
      }

      exporting = true;
      setButtonsReady(false);
      UI.setLoading(whiteBackground ? els.downloadWhite : els.download, true);
      try {
        const blob = await canvasToBlob(exportCanvas);
        FileHelper.downloadBlob(whiteBackground ? 'signature-white.png' : 'signature-transparent.png', blob);
        UI.showSuccess(whiteBackground ? 'White PNG downloaded.' : 'Transparent PNG downloaded.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Could not export signature.');
      } finally {
        UI.setLoading(whiteBackground ? els.downloadWhite : els.download, false, whiteBackground ? 'Download White PNG' : 'Download Transparent PNG');
        exporting = false;
        setButtonsReady(Boolean(processedCanvas));
        resetCanvas(exportCanvas);
      }
    };

    on(els.drawCanvas, 'pointerdown', startDraw);
    on(els.drawCanvas, 'pointermove', moveDraw);
    on(els.drawCanvas, 'pointerup', stopDraw);
    on(els.drawCanvas, 'pointercancel', stopDraw);
    on(els.drawCanvas, 'lostpointercapture', () => {
      if (!drawing) return;
      drawing = false;
      activePointerId = null;
      pushHistory();
      updatePreview();
    });

    on(els.undo, 'click', () => {
      if (historyIndex > 0) restoreHistory(historyIndex - 1);
    });
    on(els.redo, 'click', () => {
      if (historyIndex < history.length - 1) restoreHistory(historyIndex + 1);
    });
    on(els.clear, 'click', clearDrawing);

    els.modeButtons.forEach((button) => {
      on(button, 'click', () => setMode(button.dataset.sigMode || 'draw'));
    });

    on(els.browse, 'click', () => els.fileInput.click());
    on(els.removeUpload, 'click', removeUpload);
    on(els.fileInput, 'change', async (event) => {
      const file = event.target.files?.[0];
      if (file) await loadUpload(file);
    });

    on(els.dropZone, 'click', () => els.fileInput.click());
    on(els.dropZone, 'keydown', (event) => {
      if (event.key !== 'Enter' && event.key !== ' ') return;
      event.preventDefault();
      els.fileInput.click();
    });
    on(els.dropZone, 'dragover', (event) => {
      event.preventDefault();
      els.dropZone.classList.add('dragging');
    });
    on(els.dropZone, 'dragleave', () => els.dropZone.classList.remove('dragging'));
    on(els.dropZone, 'drop', async (event) => {
      event.preventDefault();
      els.dropZone.classList.remove('dragging');
      const file = Array.from(event.dataTransfer?.files || []).find(isImageCandidate);
      if (file) await loadUpload(file);
      else UI.showError('Drop a supported signature image.');
    });
    on(window, 'paste', async (event) => {
      const item = Array.from(event.clipboardData?.items || []).find((entry) => entry.type.startsWith('image/'));
      if (!item) return;
      const file = item.getAsFile();
      if (!file) return;
      event.preventDefault();
      await loadUpload(new File([file], 'pasted-signature.png', { type: file.type || 'image/png' }));
    });

    [els.darkness, els.thickness, els.padding].forEach((input) => {
      on(input, 'input', updatePreview);
    });
    on(els.resetAdvanced, 'click', resetAdvanced);
    on(els.download, 'click', () => download(false));
    on(els.downloadWhite, 'click', () => download(true));
    on(window, 'resize', () => {
      resizeDrawCanvas();
      updatePreview();
    });

    destroySignatureTool = () => {
      cleanups.splice(0).forEach((cleanup) => cleanup());
      resetCanvas(uploadedCanvas || createCanvas(1, 1));
      uploadedCanvas = null;
      processedCanvas = null;
      history = [];
      resetCanvas(els.drawCanvas);
      resetCanvas(els.originalPreview);
      resetCanvas(els.processedPreview);
    };

    resizeDrawCanvas();
    resetAdvanced();
    setMode('draw');
    updateUndoRedo();
    updatePreview();
  },

  destroy() {
    destroySignatureTool();
    destroySignatureTool = () => {};
  },
};
