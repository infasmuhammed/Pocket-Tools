import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_FILES = 100;
const MAX_IMAGE_MB = 50;
const MAX_PREVIEW_AREA = 1_600_000;
const STORAGE_KEY = 'pt-watermark-presets-v1';
const EXTENSIONS = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp' };
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic', 'bmp']);
const FONT_FAMILIES = {
  sans: 'Inter, ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif',
  serif: 'Georgia, Cambria, "Times New Roman", Times, serif',
  mono: '"SFMono-Regular", Consolas, "Liberation Mono", Menlo, monospace',
  display: 'Impact, Haettenschweiler, "Arial Narrow Bold", ui-sans-serif, system-ui, sans-serif',
};

let destroyWatermark = () => {};
let idSequence = 0;

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
}

function waitFrame() {
  return new Promise((resolve) => requestAnimationFrame(resolve));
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

function canvasToBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Unable to generate output image.'));
    }, mime, quality);
  });
}

function formatBytes(bytes) {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  let value = bytes;
  let index = 0;
  while (value >= 1024 && index < units.length - 1) {
    value /= 1024;
    index++;
  }
  return `${value >= 10 || index === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[index]}`;
}

function baseName(name) {
  const leaf = String(name || 'image').replace(/\\/g, '/').split('/').pop() || 'image';
  const clean = leaf.replace(/\.[^.]+$/, '').replace(/[\u0000-\u001f:*?"<>|/]+/g, '-').trim();
  return clean && clean !== '.' && clean !== '..' ? clean : 'image';
}

function outputName(fileName, mime) {
  return `${baseName(fileName)}-watermarked.${EXTENSIONS[mime] || 'jpg'}`;
}

function clone(value) {
  return JSON.parse(JSON.stringify(value));
}

function defaultLayer(overrides = {}) {
  return {
    enabled: true,
    text: '© Pocket Tools',
    font: 'sans',
    weight: '700',
    size: 56,
    responsiveScale: true,
    color: '#ffffff',
    opacity: 72,
    letterSpacing: 0,
    lineHeight: 1.15,
    position: 'bottom-right',
    x: 0.82,
    y: 0.88,
    angle: 0,
    repeat: false,
    repeatSpacing: 260,
    repeatDensity: 1,
    marginX: 48,
    marginY: 48,
    ...overrides,
  };
}

const BUILTIN_PRESETS = {
  copyright: () => defaultLayer({
    text: '© Your Name',
    position: 'bottom-right',
    size: 48,
    opacity: 74,
    color: '#ffffff',
    repeat: false,
    angle: 0,
    weight: '700',
  }),
  social: () => defaultLayer({
    text: '@username',
    position: 'bottom-center',
    size: 52,
    opacity: 82,
    color: '#ffffff',
    repeat: false,
    angle: 0,
    weight: '700',
  }),
  website: () => defaultLayer({
    text: 'example.com',
    position: 'bottom-right',
    size: 46,
    opacity: 82,
    color: '#ffffff',
    repeat: false,
    angle: 0,
    weight: '700',
  }),
  confidential: () => defaultLayer({
    text: 'CONFIDENTIAL',
    position: 'center',
    size: 64,
    opacity: 18,
    color: '#ffffff',
    repeat: true,
    repeatSpacing: 260,
    repeatDensity: 1.35,
    angle: -32,
    weight: '800',
    letterSpacing: 8,
  }),
  draft: () => defaultLayer({
    text: 'DRAFT',
    position: 'center',
    size: 180,
    opacity: 22,
    color: '#ffffff',
    repeat: false,
    angle: -22,
    weight: '800',
    letterSpacing: 10,
  }),
};

function safeStorage() {
  try {
    return window.localStorage || null;
  } catch {
    return null;
  }
}

function sanitizeText(text) {
  return String(text || '').replace(/\u0000/g, '').slice(0, 220);
}

function parseColor(input) {
  const value = String(input || '').trim();
  const hex = value.match(/^#?([0-9a-f]{3}|[0-9a-f]{6})$/i);
  if (hex) {
    let raw = hex[1];
    if (raw.length === 3) raw = raw.split('').map((part) => part + part).join('');
    return { color: `#${raw.toLowerCase()}` };
  }

  const rgba = value.match(/^rgba?\(\s*([\d.]+)\s*,\s*([\d.]+)\s*,\s*([\d.]+)(?:\s*,\s*([\d.]+)\s*)?\)$/i);
  if (!rgba) return null;

  const r = clamp(Number(rgba[1]), 0, 255);
  const g = clamp(Number(rgba[2]), 0, 255);
  const b = clamp(Number(rgba[3]), 0, 255);
  const alpha = rgba[4] === undefined ? 1 : clamp(Number(rgba[4]), 0, 1);
  const color = `#${[r, g, b].map((part) => Math.round(part).toString(16).padStart(2, '0')).join('')}`;
  return { color, opacity: Math.round(alpha * 100) };
}

function hexToRgb(hex) {
  const parsed = parseColor(hex);
  const value = parsed?.color || '#ffffff';
  return {
    r: parseInt(value.slice(1, 3), 16),
    g: parseInt(value.slice(3, 5), 16),
    b: parseInt(value.slice(5, 7), 16),
  };
}

function cssRgba(hex, opacity) {
  const { r, g, b } = hexToRgb(hex);
  return `rgba(${r}, ${g}, ${b}, ${clamp(opacity, 0, 100) / 100})`;
}

function fontSizeForLayer(layer, width, height) {
  const base = clamp(Number(layer.size) || 56, 8, 400);
  if (!layer.responsiveScale) return base;
  const scale = clamp(Math.min(width, height) / 1200, 0.55, 2.6);
  return clamp(base * scale, 8, 400);
}

function fontForLayer(layer, width, height) {
  const size = fontSizeForLayer(layer, width, height);
  return {
    size,
    family: FONT_FAMILIES[layer.font] || FONT_FAMILIES.sans,
    css: `${layer.weight || '700'} ${size}px ${FONT_FAMILIES[layer.font] || FONT_FAMILIES.sans}`,
  };
}

function textLines(layer) {
  return sanitizeText(layer.text).split(/\r?\n/).map((line) => line.trimEnd()).filter(Boolean);
}

function measureLine(ctx, line, letterSpacing) {
  const chars = Array.from(line);
  if (!chars.length) return 0;
  return chars.reduce((sum, char) => sum + ctx.measureText(char).width, 0)
    + Math.max(0, chars.length - 1) * letterSpacing;
}

function measureBlock(ctx, layer, width, height) {
  const font = fontForLayer(layer, width, height);
  const lines = textLines(layer);
  ctx.font = font.css;
  const letterSpacing = Number(layer.letterSpacing) || 0;
  const lineHeightPx = font.size * (Number(layer.lineHeight) || 1.15);
  const textWidth = Math.max(1, ...lines.map((line) => measureLine(ctx, line, letterSpacing)));
  const textHeight = Math.max(font.size, lineHeightPx * lines.length);
  return { lines, font, letterSpacing, lineHeightPx, width: textWidth, height: textHeight };
}

function layerCenter(layer, width, height, block) {
  if (layer.position === 'manual') {
    return {
      x: clamp(Number(layer.x) || 0.5, 0, 1) * width,
      y: clamp(Number(layer.y) || 0.5, 0, 1) * height,
    };
  }

  const marginX = clamp(Number(layer.marginX) || 0, 0, Math.max(0, width / 2));
  const marginY = clamp(Number(layer.marginY) || 0, 0, Math.max(0, height / 2));
  const [vertical, horizontal = 'center'] = layer.position.split('-');

  let x = width / 2;
  let y = height / 2;
  if (horizontal === 'left') x = marginX + block.width / 2;
  if (horizontal === 'right') x = width - marginX - block.width / 2;
  if (vertical === 'top') y = marginY + block.height / 2;
  if (vertical === 'bottom') y = height - marginY - block.height / 2;

  return {
    x: clamp(x, block.width / 2, Math.max(block.width / 2, width - block.width / 2)),
    y: clamp(y, block.height / 2, Math.max(block.height / 2, height - block.height / 2)),
  };
}

function drawTextLine(ctx, line, x, y, letterSpacing) {
  let cursor = x;
  for (const char of Array.from(line)) {
    ctx.fillText(char, cursor, y);
    cursor += ctx.measureText(char).width + letterSpacing;
  }
}

function drawTextBlock(ctx, block) {
  const startY = -block.height / 2 + block.font.size * 0.82;
  block.lines.forEach((line, index) => {
    drawTextLine(ctx, line, -block.width / 2, startY + index * block.lineHeightPx, block.letterSpacing);
  });
}

function drawSingleLayer(ctx, layer, width, height) {
  if (!layer.enabled || !sanitizeText(layer.text).trim()) return;
  const block = measureBlock(ctx, layer, width, height);
  if (!block.lines.length) return;

  ctx.save();
  ctx.font = block.font.css;
  ctx.fillStyle = layer.color || '#ffffff';
  ctx.globalAlpha = clamp(Number(layer.opacity) || 0, 0, 100) / 100;
  ctx.textBaseline = 'alphabetic';
  ctx.textAlign = 'left';

  if (layer.repeat) {
    const diagonal = Math.hypot(width, height);
    const spacing = clamp(Number(layer.repeatSpacing) || 260, 80, 700);
    const density = clamp(Number(layer.repeatDensity) || 1, 0.5, 4);
    const yStep = Math.max(block.height * 1.35, spacing / density);
    const xStep = Math.max(block.width * 1.55, spacing * 1.45 / density);
    ctx.translate(width / 2, height / 2);
    ctx.rotate((Number(layer.angle) || -30) * Math.PI / 180);
    for (let y = -diagonal; y <= diagonal; y += yStep) {
      const offset = Math.round((y + diagonal) / yStep) % 2 ? xStep / 2 : 0;
      for (let x = -diagonal - xStep; x <= diagonal + xStep; x += xStep) {
        ctx.save();
        ctx.translate(x + offset, y);
        drawTextBlock(ctx, block);
        ctx.restore();
      }
    }
    ctx.restore();
    return;
  }

  const center = layerCenter(layer, width, height, block);
  ctx.translate(center.x, center.y);
  ctx.rotate((Number(layer.angle) || 0) * Math.PI / 180);
  drawTextBlock(ctx, block);
  ctx.restore();
}

function drawWatermarks(ctx, layers, width, height, renderScale = 1) {
  ctx.save();
  if (renderScale !== 1) ctx.scale(renderScale, renderScale);
  drawSingleLayer(ctx, layers.primary, width, height);
  drawSingleLayer(ctx, layers.secondary, width, height);
  ctx.restore();
}

function hasAnyWatermarkText(layers) {
  return Object.values(layers).some((layer) => layer.enabled && sanitizeText(layer.text).trim());
}

function selectedItems(items) {
  return items.filter((item) => item.selected);
}

function uniqueId() {
  idSequence += 1;
  return `wm-${Date.now().toString(36)}-${idSequence.toString(36)}`;
}

export default {
  init() {
    destroyWatermark();

    const els = {
      upload: document.getElementById('wm-upload'),
      dropZone: document.getElementById('wm-drop-zone'),
      activeLayer: document.getElementById('wm-active-layer'),
      layerEnabled: document.getElementById('wm-layer-enabled'),
      text: document.getElementById('wm-text'),
      font: document.getElementById('wm-font'),
      weight: document.getElementById('wm-weight'),
      size: document.getElementById('wm-size'),
      sizeVal: document.getElementById('wm-size-val'),
      opacity: document.getElementById('wm-opacity'),
      opacityVal: document.getElementById('wm-opacity-val'),
      letterSpacing: document.getElementById('wm-letter-spacing'),
      letterSpacingVal: document.getElementById('wm-letter-spacing-val'),
      lineHeight: document.getElementById('wm-line-height'),
      lineHeightVal: document.getElementById('wm-line-height-val'),
      color: document.getElementById('wm-color'),
      colorText: document.getElementById('wm-color-text'),
      position: document.getElementById('wm-position'),
      rotation: document.getElementById('wm-rotation'),
      customAngleGroup: document.getElementById('wm-custom-angle-group'),
      customAngle: document.getElementById('wm-custom-angle'),
      marginX: document.getElementById('wm-margin-x'),
      marginY: document.getElementById('wm-margin-y'),
      responsiveScale: document.getElementById('wm-responsive-scale'),
      repeat: document.getElementById('wm-repeat'),
      repeatSpacing: document.getElementById('wm-repeat-spacing'),
      repeatSpacingVal: document.getElementById('wm-repeat-spacing-val'),
      repeatDensity: document.getElementById('wm-repeat-density'),
      repeatDensityVal: document.getElementById('wm-repeat-density-val'),
      format: document.getElementById('wm-format'),
      quality: document.getElementById('wm-quality'),
      qualityVal: document.getElementById('wm-quality-val'),
      zoom: document.getElementById('wm-preview-zoom'),
      zoomVal: document.getElementById('wm-preview-zoom-val'),
      savedPresets: document.getElementById('wm-saved-presets'),
      presetName: document.getElementById('wm-preset-name'),
      savePreset: document.getElementById('wm-save-preset'),
      deletePreset: document.getElementById('wm-delete-preset'),
      exportCurrent: document.getElementById('wm-export-current'),
      exportSelected: document.getElementById('wm-export-selected'),
      exportAll: document.getElementById('wm-export-all'),
      removeSelected: document.getElementById('wm-remove-selected'),
      clear: document.getElementById('wm-clear'),
      count: document.getElementById('wm-count'),
      selectedCount: document.getElementById('wm-selected-count'),
      activeInfo: document.getElementById('wm-active-info'),
      modeInfo: document.getElementById('wm-mode-info'),
      status: document.getElementById('wm-status'),
      empty: document.getElementById('wm-empty'),
      previewStage: document.getElementById('wm-preview-stage'),
      originalCanvas: document.getElementById('wm-original-canvas'),
      previewCanvas: document.getElementById('wm-preview-canvas'),
      exportCanvas: document.getElementById('wm-export-canvas'),
      list: document.getElementById('wm-list'),
      queueNote: document.getElementById('wm-queue-note'),
    };

    if (!els.upload || !els.previewCanvas || !els.exportCanvas) {
      UI.showError('Text Watermark is unavailable in this browser.');
      return;
    }

    const originalCtx = createCanvasContext(els.originalCanvas, true);
    const previewCtx = createCanvasContext(els.previewCanvas, true);
    const exportCtx = createCanvasContext(els.exportCanvas, true);
    const listeners = [];
    const storage = safeStorage();
    const state = {
      items: [],
      activeId: null,
      activeImage: null,
      activeImageId: null,
      activeLayer: 'primary',
      layers: {
        primary: defaultLayer(),
        secondary: defaultLayer({
          enabled: false,
          text: 'example.com',
          size: 34,
          opacity: 70,
          position: 'bottom-left',
          x: 0.18,
          y: 0.88,
        }),
      },
      savedPresets: [],
      exporting: false,
      importing: false,
      dragging: false,
      pointers: new Map(),
      pinchDistance: 0,
      pinchZoom: 1,
      suppressControls: false,
      zoom: 1,
    };

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      listeners.push(() => target.removeEventListener(type, handler, options));
    };

    const activeLayer = () => state.layers[state.activeLayer];
    const activeItem = () => state.items.find((item) => item.id === state.activeId) || state.items[0] || null;

    function setStatus(message) {
      els.status.textContent = message;
    }

    function loadSavedPresets() {
      try {
        state.savedPresets = storage ? JSON.parse(storage.getItem(STORAGE_KEY) || '[]') : [];
        if (!Array.isArray(state.savedPresets)) state.savedPresets = [];
      } catch {
        state.savedPresets = [];
      }
    }

    function persistSavedPresets() {
      if (!storage) return;
      storage.setItem(STORAGE_KEY, JSON.stringify(state.savedPresets.slice(0, 20)));
    }

    function renderSavedPresetSelect() {
      els.savedPresets.replaceChildren();
      const empty = document.createElement('option');
      empty.value = '';
      empty.textContent = state.savedPresets.length ? 'Choose saved preset' : 'No saved presets';
      els.savedPresets.appendChild(empty);
      state.savedPresets.forEach((preset) => {
        const option = document.createElement('option');
        option.value = preset.id;
        option.textContent = preset.name;
        els.savedPresets.appendChild(option);
      });
      els.deletePreset.disabled = !els.savedPresets.value;
    }

    function layerToControls() {
      const layer = activeLayer();
      state.suppressControls = true;
      els.layerEnabled.checked = Boolean(layer.enabled);
      els.text.value = layer.text;
      els.font.value = layer.font;
      els.weight.value = layer.weight;
      els.size.value = layer.size;
      els.opacity.value = layer.opacity;
      els.letterSpacing.value = layer.letterSpacing;
      els.lineHeight.value = layer.lineHeight;
      els.color.value = layer.color;
      els.colorText.value = layer.color;
      els.position.value = layer.position;
      if ([0, 15, 30, 45, 60, 90].includes(Number(layer.angle))) {
        els.rotation.value = String(Number(layer.angle));
      } else {
        els.rotation.value = 'custom';
      }
      els.customAngle.value = layer.angle;
      els.marginX.value = layer.marginX;
      els.marginY.value = layer.marginY;
      els.responsiveScale.checked = Boolean(layer.responsiveScale);
      els.repeat.checked = Boolean(layer.repeat);
      els.repeatSpacing.value = layer.repeatSpacing;
      els.repeatDensity.value = layer.repeatDensity;
      state.suppressControls = false;
      updateControlLabels();
    }

    function updateControlLabels() {
      els.sizeVal.textContent = `${Math.round(Number(els.size.value) || 0)}px`;
      els.opacityVal.textContent = `${Math.round(Number(els.opacity.value) || 0)}%`;
      els.letterSpacingVal.textContent = `${Math.round(Number(els.letterSpacing.value) || 0)}px`;
      els.lineHeightVal.textContent = Number(els.lineHeight.value || 1.15).toFixed(2).replace(/0$/, '');
      els.repeatSpacingVal.textContent = `${Math.round(Number(els.repeatSpacing.value) || 0)}px`;
      els.repeatDensityVal.textContent = `${Number(els.repeatDensity.value || 1).toFixed(1)}×`;
      els.qualityVal.textContent = `${Math.round(Number(els.quality.value) || 92)}%`;
      els.zoomVal.textContent = `${Math.round(state.zoom * 100)}%`;
      els.customAngleGroup.classList.toggle('hidden', els.rotation.value !== 'custom');
    }

    function controlsToLayer(eventTarget = null) {
      if (state.suppressControls) return;
      const layer = activeLayer();
      layer.enabled = els.layerEnabled.checked;
      layer.text = sanitizeText(els.text.value);
      layer.font = els.font.value;
      layer.weight = els.weight.value;
      layer.size = Number(els.size.value);
      layer.opacity = Number(els.opacity.value);
      layer.letterSpacing = Number(els.letterSpacing.value);
      layer.lineHeight = Number(els.lineHeight.value);
      layer.position = els.position.value;
      layer.angle = els.rotation.value === 'custom' ? Number(els.customAngle.value) || 0 : Number(els.rotation.value) || 0;
      layer.marginX = Math.max(0, Number(els.marginX.value) || 0);
      layer.marginY = Math.max(0, Number(els.marginY.value) || 0);
      layer.responsiveScale = els.responsiveScale.checked;
      layer.repeat = els.repeat.checked;
      layer.repeatSpacing = Number(els.repeatSpacing.value);
      layer.repeatDensity = Number(els.repeatDensity.value);

      if (eventTarget === els.color) {
        layer.color = els.color.value;
        els.colorText.value = layer.color;
      } else if (eventTarget === els.colorText) {
        const parsed = parseColor(els.colorText.value);
        if (parsed) {
          layer.color = parsed.color;
          els.color.value = parsed.color;
          if (parsed.opacity !== undefined) {
            layer.opacity = parsed.opacity;
            els.opacity.value = parsed.opacity;
          }
        }
      }

      if (layer.position === 'manual' && !Number.isFinite(layer.x)) {
        layer.x = 0.5;
        layer.y = 0.5;
      }

      updateControlLabels();
      renderPreview();
      updateSummary();
    }

    function currentConfig() {
      return {
        layers: clone(state.layers),
        format: els.format.value,
        quality: Number(els.quality.value),
      };
    }

    function applyConfig(config) {
      if (config?.layers?.primary) state.layers.primary = { ...defaultLayer(), ...config.layers.primary };
      if (config?.layers?.secondary) state.layers.secondary = { ...defaultLayer({ enabled: false }), ...config.layers.secondary };
      if (config?.format) els.format.value = config.format;
      if (config?.quality) els.quality.value = config.quality;
      layerToControls();
      updateControlLabels();
      renderPreview();
      updateSummary();
    }

    function applyBuiltinPreset(name) {
      const preset = BUILTIN_PRESETS[name];
      if (!preset) return;
      state.layers[state.activeLayer] = preset();
      layerToControls();
      renderPreview();
      updateSummary();
      UI.showSuccess('Preset applied.');
    }

    function saveCurrentPreset() {
      const name = els.presetName.value.trim() || `Watermark preset ${state.savedPresets.length + 1}`;
      const existingIndex = state.savedPresets.findIndex((preset) => preset.name.toLowerCase() === name.toLowerCase());
      const preset = {
        id: existingIndex >= 0 ? state.savedPresets[existingIndex].id : uniqueId(),
        name,
        config: currentConfig(),
      };
      if (existingIndex >= 0) state.savedPresets[existingIndex] = preset;
      else state.savedPresets.unshift(preset);
      state.savedPresets = state.savedPresets.slice(0, 20);
      persistSavedPresets();
      renderSavedPresetSelect();
      els.savedPresets.value = preset.id;
      els.deletePreset.disabled = false;
      UI.showSuccess('Preset saved locally.');
    }

    function deleteSelectedPreset() {
      const id = els.savedPresets.value;
      if (!id) return;
      state.savedPresets = state.savedPresets.filter((preset) => preset.id !== id);
      persistSavedPresets();
      renderSavedPresetSelect();
      UI.showSuccess('Preset deleted.');
    }

    function clearActiveImage() {
      if (state.activeImage && typeof state.activeImage.close === 'function') state.activeImage.close();
      state.activeImage = null;
      state.activeImageId = null;
    }

    async function ensureActiveImage() {
      const item = activeItem();
      if (!item) {
        clearActiveImage();
        return null;
      }
      if (state.activeImage && state.activeImageId === item.id) return state.activeImage;
      clearActiveImage();
      state.activeImage = await FileHelper.loadImage(item.file);
      state.activeImageId = item.id;
      return state.activeImage;
    }

    function previewSize(item) {
      const scale = Math.min(1, Math.sqrt(MAX_PREVIEW_AREA / (item.width * item.height)));
      return {
        width: Math.max(1, Math.round(item.width * scale)),
        height: Math.max(1, Math.round(item.height * scale)),
        scale,
      };
    }

    async function renderPreview() {
      const item = activeItem();
      if (!item) {
        els.empty.classList.remove('hidden');
        els.previewStage.classList.add('hidden');
        resetCanvas(els.originalCanvas);
        resetCanvas(els.previewCanvas);
        return;
      }

      try {
        const image = await ensureActiveImage();
        if (!image) return;
        const size = previewSize(item);
        els.empty.classList.add('hidden');
        els.previewStage.classList.remove('hidden');
        els.originalCanvas.width = size.width;
        els.originalCanvas.height = size.height;
        els.previewCanvas.width = size.width;
        els.previewCanvas.height = size.height;
        // 100% zoom fits the card; higher zoom scrolls inside it.
        const cssWidth = `min(${Math.round(size.width * state.zoom)}px, ${Math.round(state.zoom * 100)}%)`;
        els.originalCanvas.style.width = cssWidth;
        els.previewCanvas.style.width = cssWidth;

        originalCtx.clearRect(0, 0, size.width, size.height);
        previewCtx.clearRect(0, 0, size.width, size.height);
        originalCtx.drawImage(image, 0, 0, size.width, size.height);
        previewCtx.drawImage(image, 0, 0, size.width, size.height);
        drawWatermarks(previewCtx, state.layers, item.width, item.height, size.scale);
      } catch (error) {
        console.error('[watermark] preview failed:', error);
        UI.showError('Unable to generate preview.');
      }
    }

    function renderList() {
      els.list.replaceChildren();
      if (!state.items.length) {
        const empty = document.createElement('div');
        empty.className = 'empty-state';
        empty.textContent = 'Select one or more images to build a batch.';
        els.list.appendChild(empty);
        return;
      }

      state.items.forEach((item) => {
        const row = document.createElement('div');
        row.className = 'wm-row';
        row.classList.toggle('is-active', item.id === state.activeId);

        const checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.checked = item.selected;
        checkbox.setAttribute('aria-label', `Select ${item.file.name}`);
        checkbox.addEventListener('change', () => {
          item.selected = checkbox.checked;
          updateSummary();
          renderList();
        });

        const img = document.createElement('img');
        img.src = item.url;
        img.alt = '';

        const meta = document.createElement('div');
        meta.className = 'wm-row-meta';
        const title = document.createElement('strong');
        title.textContent = item.file.name;
        const detail = document.createElement('span');
        detail.textContent = `${item.width} × ${item.height} · ${formatBytes(item.file.size)} · ${item.format.toUpperCase()}${item.status ? ` · ${item.status}` : ''}`;
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'wm-row-actions';
        const preview = document.createElement('button');
        preview.type = 'button';
        preview.className = 'btn btn-secondary';
        preview.textContent = 'Preview';
        preview.addEventListener('click', async () => {
          state.activeId = item.id;
          await renderPreview();
          renderList();
          updateSummary();
        });
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-secondary';
        remove.textContent = 'Remove';
        remove.addEventListener('click', () => removeItem(item.id));
        actions.append(preview, remove);

        row.append(checkbox, img, meta, actions);
        els.list.appendChild(row);
      });
    }

    function updateSummary() {
      const selected = selectedItems(state.items);
      const current = activeItem();
      const hasImages = state.items.length > 0;
      const hasSelected = selected.length > 0;
      const hasText = hasAnyWatermarkText(state.layers);
      const busy = state.exporting || state.importing;

      els.count.textContent = String(state.items.length);
      els.selectedCount.textContent = String(selected.length);
      els.activeInfo.textContent = current ? `${current.width} × ${current.height}` : 'No image';
      els.modeInfo.textContent = Object.values(state.layers).some((layer) => layer.enabled && layer.repeat)
        ? 'Repeating pattern'
        : (state.layers.secondary.enabled && sanitizeText(state.layers.secondary.text).trim() ? 'Dual watermark' : 'Single text');
      els.queueNote.textContent = hasImages ? `${state.items.length} image${state.items.length === 1 ? '' : 's'} in queue` : 'No images selected';
      els.exportCurrent.disabled = busy || !current;
      els.exportSelected.disabled = busy || !hasSelected;
      els.exportAll.disabled = busy || !hasImages;
      els.removeSelected.disabled = busy || !hasSelected;
      els.clear.disabled = busy || !hasImages;
      els.deletePreset.disabled = !els.savedPresets.value;

      if (!hasImages) setStatus('Select one or more images.');
      else if (!hasText) setStatus('Enter watermark text.');
    }

    async function addFiles(fileList) {
      if (state.importing || state.exporting) {
        els.upload.value = '';
        return;
      }

      const incoming = [...fileList].filter(Boolean);
      if (!incoming.length) {
        els.upload.value = '';
        return;
      }

      state.importing = true;
      updateSummary();
      let added = 0;
      try {
        const remaining = MAX_FILES - state.items.length;
        if (remaining <= 0) {
          UI.showError(`The queue already contains the maximum ${MAX_FILES} images.`);
          return;
        }
        const limited = incoming.slice(0, remaining);
        if (incoming.length > remaining) UI.showError(`Only ${remaining} more image${remaining === 1 ? '' : 's'} can be added.`);

        for (const file of limited) {
          setStatus(`Inspecting ${file.name}...`);
          try {
            const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
            if (!inspection.ok) throw new Error(inspection.error);
            if (!SUPPORTED_FORMATS.has(inspection.format)) throw new Error('This image format is not supported.');
            const image = await FileHelper.loadImage(file);
            const width = image.width || image.naturalWidth;
            const height = image.height || image.naturalHeight;
            if (!width || !height) throw new Error('The selected image appears corrupted.');
            if (typeof image.close === 'function') image.close();
            state.items.push({
              id: uniqueId(),
              file,
              format: inspection.format,
              width,
              height,
              selected: true,
              status: 'Ready',
              url: URL.createObjectURL(file),
            });
            added++;
          } catch (error) {
            UI.showError(`${file.name}: ${error.message || 'Unsupported image.'}`);
          }
          await waitFrame();
        }

        if (!state.activeId && state.items.length) state.activeId = state.items[0].id;
        renderList();
        await renderPreview();
        setStatus(added ? `${added} image${added === 1 ? '' : 's'} added. Configure the watermark and export locally.` : 'No valid images were added.');
      } finally {
        state.importing = false;
        els.upload.value = '';
        updateSummary();
      }
    }

    function removeItem(id) {
      const index = state.items.findIndex((item) => item.id === id);
      if (index === -1) return;
      const [item] = state.items.splice(index, 1);
      URL.revokeObjectURL(item.url);
      if (state.activeId === id) {
        clearActiveImage();
        state.activeId = state.items[index]?.id || state.items[index - 1]?.id || state.items[0]?.id || null;
      }
      renderList();
      renderPreview();
      updateSummary();
    }

    function removeSelected() {
      const ids = new Set(selectedItems(state.items).map((item) => item.id));
      state.items.filter((item) => ids.has(item.id)).forEach((item) => URL.revokeObjectURL(item.url));
      state.items = state.items.filter((item) => !ids.has(item.id));
      if (!state.items.some((item) => item.id === state.activeId)) {
        clearActiveImage();
        state.activeId = state.items[0]?.id || null;
      }
      renderList();
      renderPreview();
      updateSummary();
    }

    function clearQueue() {
      state.items.forEach((item) => URL.revokeObjectURL(item.url));
      state.items = [];
      state.activeId = null;
      clearActiveImage();
      renderList();
      renderPreview();
      updateSummary();
    }

    async function renderOutputBlob(item) {
      const image = await FileHelper.loadImage(item.file);
      const { width, height, scale, note } = FileHelper.fitCanvas(image.width || image.naturalWidth, image.height || image.naturalHeight);
      if (note) UI.showToast(`${item.file.name}: ${note}`);
      const mime = els.format.value;
      resetCanvas(els.exportCanvas);
      els.exportCanvas.width = width;
      els.exportCanvas.height = height;
      exportCtx.clearRect(0, 0, width, height);
      if (mime === 'image/jpeg') {
        exportCtx.fillStyle = '#ffffff';
        exportCtx.fillRect(0, 0, width, height);
      }
      exportCtx.drawImage(image, 0, 0, width, height);
      drawWatermarks(exportCtx, state.layers, item.width, item.height, scale);
      if (typeof image.close === 'function') image.close();
      const blob = await canvasToBlob(els.exportCanvas, mime, clamp(Number(els.quality.value) || 92, 40, 100) / 100);
      resetCanvas(els.exportCanvas);
      return blob;
    }

    async function exportItems(items, mode) {
      if (!items.length) {
        UI.showError('Select one or more images.');
        return;
      }
      if (!hasAnyWatermarkText(state.layers)) {
        UI.showError('Enter watermark text.');
        return;
      }
      if (state.exporting) return;

      state.exporting = true;
      updateSummary();
      const entries = [];
      try {
        for (let index = 0; index < items.length; index++) {
          const item = items[index];
          item.status = `Exporting ${index + 1}/${items.length}`;
          renderList();
          setStatus(`Rendering ${item.file.name} (${index + 1}/${items.length})...`);
          const blob = await renderOutputBlob(item);
          // Name by what the browser really made (Safari turns WebP requests into PNG).
          entries.push({ name: outputName(item.file.name, blob.type || els.format.value), blob });
          item.status = 'Exported';
          await waitFrame();
        }

        if (entries.length === 1 && mode === 'current') {
          FileHelper.downloadBlob(entries[0].name, entries[0].blob);
        } else {
          const zip = await FileHelper.createZip(entries);
          FileHelper.downloadBlob(`watermarked-images-${Date.now()}.zip`, zip);
        }
        setStatus(`Export complete: ${entries.length} image${entries.length === 1 ? '' : 's'} rendered locally.`);
        UI.showSuccess('Watermarked export ready.');
      } catch (error) {
        console.error('[watermark] export failed:', error);
        UI.showError(error.message || 'Unable to generate output image.');
        setStatus('Unable to generate output image.');
      } finally {
        state.exporting = false;
        state.items.forEach((item) => {
          if (item.status?.startsWith('Exporting')) item.status = 'Ready';
        });
        renderList();
        updateSummary();
      }
    }

    function setLayerManualFromPoint(point) {
      const item = activeItem();
      if (!item) return;
      const layer = activeLayer();
      layer.position = 'manual';
      layer.x = clamp(point.x / item.width, 0, 1);
      layer.y = clamp(point.y / item.height, 0, 1);
      layerToControls();
      renderPreview();
      updateSummary();
    }

    function previewPointFromEvent(event) {
      const item = activeItem();
      if (!item) return null;
      const rect = els.previewCanvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: clamp((event.clientX - rect.left) * (item.width / rect.width), 0, item.width),
        y: clamp((event.clientY - rect.top) * (item.height / rect.height), 0, item.height),
      };
    }

    function startManualDrag(event) {
      if (!activeItem()) return;
      els.previewCanvas.setPointerCapture?.(event.pointerId);
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });
      if (state.pointers.size === 2) {
        const points = [...state.pointers.values()];
        state.pinchDistance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        state.pinchZoom = state.zoom;
      } else {
        const point = previewPointFromEvent(event);
        if (point) {
          state.dragging = true;
          setLayerManualFromPoint(point);
        }
      }
    }

    function moveManualDrag(event) {
      if (!state.pointers.has(event.pointerId)) return;
      state.pointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

      if (state.pointers.size === 2) {
        const points = [...state.pointers.values()];
        const distance = Math.hypot(points[0].x - points[1].x, points[0].y - points[1].y);
        if (state.pinchDistance > 0) {
          state.zoom = clamp(state.pinchZoom * (distance / state.pinchDistance), 0.5, 2.5);
          els.zoom.value = Math.round(state.zoom * 100);
          updateControlLabels();
          renderPreview();
        }
        return;
      }

      if (!state.dragging) return;
      const point = previewPointFromEvent(event);
      if (point) setLayerManualFromPoint(point);
    }

    function endManualDrag(event) {
      state.pointers.delete(event.pointerId);
      if (!state.pointers.size) state.dragging = false;
    }

    function nudgeActiveLayer(key, shiftKey) {
      const item = activeItem();
      if (!item) return;
      const layer = activeLayer();
      const block = measureBlock(previewCtx, layer, item.width, item.height);
      const center = layer.position === 'manual'
        ? { x: layer.x * item.width, y: layer.y * item.height }
        : layerCenter(layer, item.width, item.height, block);
      const step = shiftKey ? 10 : 2;
      if (key === 'ArrowLeft') center.x -= step;
      if (key === 'ArrowRight') center.x += step;
      if (key === 'ArrowUp') center.y -= step;
      if (key === 'ArrowDown') center.y += step;
      layer.position = 'manual';
      layer.x = clamp(center.x / item.width, 0, 1);
      layer.y = clamp(center.y / item.height, 0, 1);
      layerToControls();
      renderPreview();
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
    on(els.upload, 'change', (event) => addFiles(event.target.files || []));
    on(els.dropZone, 'dragover', (event) => {
      event.preventDefault();
      els.dropZone.classList.add('is-dragover');
    });
    on(els.dropZone, 'dragleave', () => els.dropZone.classList.remove('is-dragover'));
    on(els.dropZone, 'drop', (event) => {
      event.preventDefault();
      els.dropZone.classList.remove('is-dragover');
      addFiles(event.dataTransfer?.files || []);
    });
    on(document, 'paste', (event) => {
      const files = clipboardFiles(event);
      if (files.length) {
        event.preventDefault();
        addFiles(files);
      }
    });

    on(els.activeLayer, 'change', () => {
      state.activeLayer = els.activeLayer.value;
      layerToControls();
    });

    [
      els.layerEnabled,
      els.text,
      els.font,
      els.weight,
      els.size,
      els.opacity,
      els.letterSpacing,
      els.lineHeight,
      els.color,
      els.colorText,
      els.position,
      els.rotation,
      els.customAngle,
      els.marginX,
      els.marginY,
      els.responsiveScale,
      els.repeat,
      els.repeatSpacing,
      els.repeatDensity,
    ].forEach((control) => {
      on(control, 'input', () => controlsToLayer(control));
      on(control, 'change', () => controlsToLayer(control));
    });

    // Some browsers can't encode every format (Safari: no WebP). Mark those
    // options instead of silently saving a different format.
    (async () => {
      const probe = document.createElement('canvas');
      probe.width = probe.height = 2;
      for (const option of els.format.options) {
        const blob = await canvasToBlob(probe, option.value).catch(() => null);
        const supported = Boolean(blob && blob.type === option.value);
        option.disabled = !supported;
        if (!supported) option.textContent += ' (unsupported)';
      }
      if (els.format.selectedOptions[0]?.disabled) {
        els.format.value = 'image/jpeg';
        updateControlLabels();
      }
    })();

    [els.format, els.quality].forEach((control) => {
      on(control, 'input', () => {
        updateControlLabels();
        renderPreview();
      });
      on(control, 'change', () => {
        updateControlLabels();
        renderPreview();
      });
    });

    on(els.zoom, 'input', () => {
      state.zoom = clamp(Number(els.zoom.value) / 100, 0.5, 2.5);
      updateControlLabels();
      renderPreview();
    });

    document.querySelectorAll('[data-wm-preset]').forEach((button) => {
      on(button, 'click', () => applyBuiltinPreset(button.dataset.wmPreset));
    });
    on(els.savePreset, 'click', saveCurrentPreset);
    on(els.deletePreset, 'click', deleteSelectedPreset);
    on(els.savedPresets, 'change', () => {
      els.deletePreset.disabled = !els.savedPresets.value;
      const preset = state.savedPresets.find((item) => item.id === els.savedPresets.value);
      if (preset) applyConfig(preset.config);
    });

    on(els.exportCurrent, 'click', () => {
      const current = activeItem();
      if (current) exportItems([current], 'current');
    });
    on(els.exportSelected, 'click', () => exportItems(selectedItems(state.items), 'selected'));
    on(els.exportAll, 'click', () => exportItems([...state.items], 'all'));
    on(els.removeSelected, 'click', removeSelected);
    on(els.clear, 'click', clearQueue);

    on(els.previewCanvas, 'pointerdown', startManualDrag);
    on(els.previewCanvas, 'pointermove', moveManualDrag);
    on(els.previewCanvas, 'pointerup', endManualDrag);
    on(els.previewCanvas, 'pointercancel', endManualDrag);
    on(els.previewCanvas, 'keydown', (event) => {
      if (!['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown'].includes(event.key)) return;
      event.preventDefault();
      nudgeActiveLayer(event.key, event.shiftKey);
    });

    loadSavedPresets();
    renderSavedPresetSelect();
    layerToControls();
    renderList();
    renderPreview();
    updateSummary();

    destroyWatermark = () => {
      listeners.splice(0).forEach((remove) => remove());
      clearQueue();
      resetCanvas(els.exportCanvas);
    };
  },

  destroy() {
    destroyWatermark();
    destroyWatermark = () => {};
  },
};
