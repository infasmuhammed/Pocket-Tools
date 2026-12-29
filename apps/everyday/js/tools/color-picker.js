import { UI } from '../core/ui.js';
import { FileHelper } from '../core/file.js';

const MAX_IMAGE_MB = 50;
const MAX_SOURCE_AREA = 16_000_000; // what every browser and phone can draw
const MAX_ANALYSIS_AREA = 1_200_000;
const SUPPORTED_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic', 'bmp']);
const DEFAULT_FOREGROUND = Object.freeze({ r: 0, g: 0, b: 0, a: 255 });
const DEFAULT_BACKGROUND = Object.freeze({ r: 255, g: 255, b: 255, a: 255 });

let destroyColorPicker = () => {};

function clamp(value, min, max) {
  return Math.min(max, Math.max(min, value));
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

// sRGB on purpose: HEX, RGB, HSL and CMYK are sRGB values. A display-p3 canvas
// would hand back P3 numbers (a #3366CC pixel read as #4065C5).
function createCanvasContext(canvas, alpha = true) {
  return canvas.getContext('2d', { alpha, colorSpace: 'srgb' }) || canvas.getContext('2d', { alpha });
}

function resetCanvas(canvas) {
  if (!canvas) return;
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = 1;
  canvas.height = 1;
}

function componentToHex(value) {
  return clamp(Math.round(value), 0, 255).toString(16).padStart(2, '0').toUpperCase();
}

function rgbToHex(color) {
  return `#${componentToHex(color.r)}${componentToHex(color.g)}${componentToHex(color.b)}`;
}

function rgbToHsl(color) {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const lightness = (max + min) / 2;
  let hue = 0;
  let saturation = 0;

  if (max !== min) {
    const delta = max - min;
    saturation = lightness > 0.5 ? delta / (2 - max - min) : delta / (max + min);
    if (max === r) hue = (g - b) / delta + (g < b ? 6 : 0);
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
  }

  return {
    h: Math.round(hue),
    s: Math.round(saturation * 100),
    l: Math.round(lightness * 100),
  };
}

function hueToRgb(p, q, t) {
  let next = t;
  if (next < 0) next += 1;
  if (next > 1) next -= 1;
  if (next < 1 / 6) return p + (q - p) * 6 * next;
  if (next < 1 / 2) return q;
  if (next < 2 / 3) return p + (q - p) * (2 / 3 - next) * 6;
  return p;
}

function hslToRgb(h, s, l) {
  const hue = (((h % 360) + 360) % 360) / 360;
  const saturation = clamp(s, 0, 100) / 100;
  const lightness = clamp(l, 0, 100) / 100;

  if (saturation === 0) {
    const gray = Math.round(lightness * 255);
    return normalizeColor(gray, gray, gray);
  }

  const q = lightness < 0.5
    ? lightness * (1 + saturation)
    : lightness + saturation - lightness * saturation;
  const p = 2 * lightness - q;
  return normalizeColor(
    Math.round(hueToRgb(p, q, hue + 1 / 3) * 255),
    Math.round(hueToRgb(p, q, hue) * 255),
    Math.round(hueToRgb(p, q, hue - 1 / 3) * 255),
  );
}

function rgbToHsv(color) {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let hue = 0;

  if (delta !== 0) {
    if (max === r) hue = ((g - b) / delta) % 6;
    else if (max === g) hue = (b - r) / delta + 2;
    else hue = (r - g) / delta + 4;
    hue *= 60;
    if (hue < 0) hue += 360;
  }

  return {
    h: Math.round(hue),
    s: Math.round((max === 0 ? 0 : delta / max) * 100),
    v: Math.round(max * 100),
  };
}

function rgbToCmyk(color) {
  const r = color.r / 255;
  const g = color.g / 255;
  const b = color.b / 255;
  const k = 1 - Math.max(r, g, b);

  if (k >= 1) return { c: 0, m: 0, y: 0, k: 100 };

  return {
    c: Math.round(((1 - r - k) / (1 - k)) * 100),
    m: Math.round(((1 - g - k) / (1 - k)) * 100),
    y: Math.round(((1 - b - k) / (1 - k)) * 100),
    k: Math.round(k * 100),
  };
}

function alphaText(color) {
  const alpha = clamp(color.a ?? 255, 0, 255) / 255;
  return Number(alpha.toFixed(3)).toString();
}

function cssRgba(color) {
  return `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaText(color)})`;
}

function hslText(color) {
  const hsl = rgbToHsl(color);
  return `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
}

function hsvText(color) {
  const hsv = rgbToHsv(color);
  return `hsv(${hsv.h}, ${hsv.s}%, ${hsv.v}%)`;
}

function cmykText(color) {
  const cmyk = rgbToCmyk(color);
  return `cmyk(${cmyk.c}%, ${cmyk.m}%, ${cmyk.y}%, ${cmyk.k}%)`;
}

function normalizeColor(r, g, b, a = 255, extra = {}) {
  const color = {
    r: clamp(Math.round(r), 0, 255),
    g: clamp(Math.round(g), 0, 255),
    b: clamp(Math.round(b), 0, 255),
    a: clamp(Math.round(a), 0, 255),
    ...extra,
  };
  color.hex = rgbToHex(color);
  color.name = extra.name || colorName(color);
  return color;
}

function colorDistance(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  return Math.sqrt(dr * dr + dg * dg + db * db);
}

function colorName(color) {
  const { h, s, l } = rgbToHsl(color);
  if (l <= 5) return 'Black';
  if (l >= 96 && s <= 12) return 'White';
  if (s <= 8) {
    if (l < 28) return 'Dark Gray';
    if (l > 78) return 'Light Gray';
    return 'Gray';
  }

  const hueNames = [
    [15, 'Red'],
    [38, 'Orange'],
    [58, 'Amber'],
    [75, 'Yellow'],
    [150, 'Green'],
    [175, 'Teal'],
    [195, 'Cyan'],
    [250, 'Blue'],
    [280, 'Purple'],
    [320, 'Magenta'],
    [345, 'Pink'],
    [360, 'Red'],
  ];
  const base = hueNames.find(([limit]) => h <= limit)?.[1] || 'Red';
  const tone = l < 28 ? 'Deep' : l > 76 ? 'Light' : s < 34 ? 'Muted' : s > 72 ? 'Vivid' : '';
  return tone ? `${tone} ${base}` : base;
}

function relativeLuminance(color) {
  const channel = (value) => {
    const normalized = value / 255;
    return normalized <= 0.03928
      ? normalized / 12.92
      : ((normalized + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * channel(color.r) + 0.7152 * channel(color.g) + 0.0722 * channel(color.b);
}

function blendOver(foreground, background) {
  const alpha = clamp(foreground.a ?? 255, 0, 255) / 255;
  if (alpha >= 1) return foreground;
  return normalizeColor(
    foreground.r * alpha + background.r * (1 - alpha),
    foreground.g * alpha + background.g * (1 - alpha),
    foreground.b * alpha + background.b * (1 - alpha),
    255,
  );
}

function contrastRatio(foreground, background) {
  const fg = blendOver(foreground, background);
  const bg = blendOver(background, DEFAULT_BACKGROUND);
  const l1 = relativeLuminance(fg);
  const l2 = relativeLuminance(bg);
  const lighter = Math.max(l1, l2);
  const darker = Math.min(l1, l2);
  return (lighter + 0.05) / (darker + 0.05);
}

function safeCssVarName(color, index) {
  const base = color.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
  return `--color-${base || index + 1}-${String(index + 1).padStart(2, '0')}`;
}

function colorExportRows(colors) {
  return colors.map((color, index) => ({
    index: index + 1,
    name: color.name,
    hex: color.hex,
    rgb: `rgb(${color.r}, ${color.g}, ${color.b})`,
    rgba: cssRgba(color),
    hsl: hslText(color),
    hsv: hsvText(color),
    cmyk: cmykText(color),
  }));
}

function csvEscape(value) {
  const text = String(value ?? '');
  return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

function makeColorFromData(data, offset, extra = {}) {
  return normalizeColor(data[offset], data[offset + 1], data[offset + 2], data[offset + 3], extra);
}

function drawCheckerboard(ctx, width, height, size = 12) {
  size = Math.max(1, Math.round(size) || 1);
  ctx.fillStyle = '#ffffff';
  ctx.fillRect(0, 0, width, height);
  ctx.fillStyle = '#d8d8d8';
  for (let y = 0; y < height; y += size) {
    for (let x = (y / size) % 2 === 0 ? 0 : size; x < width; x += size * 2) {
      ctx.fillRect(x, y, size, size);
    }
  }
}

function setButtonDisabled(button, disabled) {
  if (button) button.disabled = Boolean(disabled);
}

export default {
  init() {
    destroyColorPicker();

    const els = {
      upload: document.getElementById('cp-upload'),
      dropZone: document.getElementById('cp-drop-zone'),
      empty: document.getElementById('cp-empty'),
      stage: document.getElementById('cp-stage'),
      canvas: document.getElementById('cp-canvas'),
      sourceCanvas: document.getElementById('cp-source-canvas'),
      analysisCanvas: document.getElementById('cp-analysis-canvas'),
      magnifier: document.getElementById('cp-magnifier'),
      magnifierWrap: document.getElementById('cp-magnifier-wrap'),
      swatch: document.getElementById('cp-swatch'),
      name: document.getElementById('cp-name'),
      position: document.getElementById('cp-position'),
      hex: document.getElementById('cp-hex'),
      rgb: document.getElementById('cp-rgb'),
      rgba: document.getElementById('cp-rgba'),
      hsl: document.getElementById('cp-hsl'),
      hsv: document.getElementById('cp-hsv'),
      cmyk: document.getElementById('cp-cmyk'),
      copyHex: document.getElementById('cp-copy-hex'),
      copyRgb: document.getElementById('cp-copy-rgb'),
      copyHsl: document.getElementById('cp-copy-hsl'),
      copyCmyk: document.getElementById('cp-copy-cmyk'),
      saveColor: document.getElementById('cp-save-color'),
      useFg: document.getElementById('cp-use-fg'),
      useBg: document.getElementById('cp-use-bg'),
      paletteCount: document.getElementById('cp-palette-count'),
      exportFormat: document.getElementById('cp-export-format'),
      extract: document.getElementById('cp-extract'),
      export: document.getElementById('cp-export'),
      imageSize: document.getElementById('cp-image-size'),
      selected: document.getElementById('cp-selected'),
      savedCount: document.getElementById('cp-saved-count'),
      paletteSize: document.getElementById('cp-palette-size'),
      status: document.getElementById('cp-status'),
      paletteNote: document.getElementById('cp-palette-note'),
      paletteList: document.getElementById('cp-palette-list'),
      savedList: document.getElementById('cp-saved'),
      historyList: document.getElementById('cp-history'),
      historyNote: document.getElementById('cp-history-note'),
      fgLabel: document.getElementById('cp-fg-label'),
      bgLabel: document.getElementById('cp-bg-label'),
      fgSwatch: document.getElementById('cp-fg-swatch'),
      bgSwatch: document.getElementById('cp-bg-swatch'),
      contrastRatio: document.getElementById('cp-contrast-ratio'),
      aa: document.getElementById('cp-aa'),
      aaa: document.getElementById('cp-aaa'),
      variants: document.getElementById('cp-variants'),
      brandPalette: document.getElementById('cp-brand-palette'),
      uiPalette: document.getElementById('cp-ui-palette'),
    };

    if (!els.upload || !els.canvas || !els.sourceCanvas || !els.analysisCanvas) {
      UI.showError('Image Color Picker is unavailable in this browser.');
      return;
    }

    const displayCtx = createCanvasContext(els.canvas, true);
    const sourceCtx = createCanvasContext(els.sourceCanvas, true);
    const analysisCtx = createCanvasContext(els.analysisCanvas, true);
    const magnifierCtx = createCanvasContext(els.magnifier, true);
    const listeners = [];
    const state = {
      file: null,
      format: '',
      sourceScale: 1,
      originalWidth: 0,
      originalHeight: 0,
      selectedColor: null,
      selectionLabel: '',
      sampleX: 0,
      sampleY: 0,
      hoverX: 0,
      hoverY: 0,
      history: [],
      saved: [],
      palette: [],
      uiPalette: [],
      brandPalette: [],
      foreground: normalizeColor(DEFAULT_FOREGROUND.r, DEFAULT_FOREGROUND.g, DEFAULT_FOREGROUND.b),
      background: normalizeColor(DEFAULT_BACKGROUND.r, DEFAULT_BACKGROUND.g, DEFAULT_BACKGROUND.b),
      loading: false,
    };

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      listeners.push(() => target.removeEventListener(type, handler, options));
    };

    function hasImage() {
      return els.sourceCanvas.width > 1 && els.sourceCanvas.height > 1;
    }

    function setStatus(message) {
      els.status.textContent = message;
    }

    function selectedValue(kind) {
      if (!state.selectedColor) return '';
      if (kind === 'hex') return state.selectedColor.hex;
      if (kind === 'rgb') return `rgb(${state.selectedColor.r}, ${state.selectedColor.g}, ${state.selectedColor.b})`;
      if (kind === 'hsl') return hslText(state.selectedColor);
      if (kind === 'cmyk') return cmykText(state.selectedColor);
      return '';
    }

    function renderCanvas() {
      resetCanvas(els.canvas);
      if (!hasImage()) return;

      els.canvas.width = els.sourceCanvas.width;
      els.canvas.height = els.sourceCanvas.height;
      displayCtx.clearRect(0, 0, els.canvas.width, els.canvas.height);
      displayCtx.drawImage(els.sourceCanvas, 0, 0);

      if (!state.selectedColor) return;

      const marker = Math.max(8, Math.round(Math.min(els.canvas.width, els.canvas.height) * 0.018));
      const lineWidth = Math.max(2, Math.round(Math.min(els.canvas.width, els.canvas.height) * 0.003));
      const x = state.sampleX + 0.5;
      const y = state.sampleY + 0.5;

      displayCtx.save();
      displayCtx.lineWidth = lineWidth + 2;
      displayCtx.strokeStyle = 'rgba(0, 0, 0, 0.76)';
      displayCtx.beginPath();
      displayCtx.arc(x, y, marker, 0, Math.PI * 2);
      displayCtx.moveTo(x - marker * 1.7, y);
      displayCtx.lineTo(x - marker * 0.7, y);
      displayCtx.moveTo(x + marker * 0.7, y);
      displayCtx.lineTo(x + marker * 1.7, y);
      displayCtx.moveTo(x, y - marker * 1.7);
      displayCtx.lineTo(x, y - marker * 0.7);
      displayCtx.moveTo(x, y + marker * 0.7);
      displayCtx.lineTo(x, y + marker * 1.7);
      displayCtx.stroke();

      displayCtx.lineWidth = lineWidth;
      displayCtx.strokeStyle = '#ffffff';
      displayCtx.stroke();
      displayCtx.restore();
    }

    function colorAt(x, y) {
      if (!hasImage()) return null;
      const px = clamp(Math.round(x), 0, els.sourceCanvas.width - 1);
      const py = clamp(Math.round(y), 0, els.sourceCanvas.height - 1);
      const data = sourceCtx.getImageData(px, py, 1, 1).data;
      return makeColorFromData(data, 0);
    }

    function renderMagnifier(x = state.sampleX, y = state.sampleY, event = null) {
      if (!hasImage()) {
        magnifierCtx.clearRect(0, 0, els.magnifier.width, els.magnifier.height);
        return;
      }

      const size = els.magnifier.width;
      const sampleSize = 15;
      const half = Math.floor(sampleSize / 2);
      const sx = clamp(Math.round(x) - half, 0, Math.max(0, els.sourceCanvas.width - sampleSize));
      const sy = clamp(Math.round(y) - half, 0, Math.max(0, els.sourceCanvas.height - sampleSize));

      magnifierCtx.save();
      magnifierCtx.imageSmoothingEnabled = false;
      drawCheckerboard(magnifierCtx, size, size, Math.round(size / sampleSize));
      magnifierCtx.drawImage(els.sourceCanvas, sx, sy, sampleSize, sampleSize, 0, 0, size, size);

      const cell = size / sampleSize;
      magnifierCtx.strokeStyle = 'rgba(255, 255, 255, 0.34)';
      magnifierCtx.lineWidth = 1;
      for (let i = 1; i < sampleSize; i++) {
        const line = i * cell;
        magnifierCtx.beginPath();
        magnifierCtx.moveTo(line, 0);
        magnifierCtx.lineTo(line, size);
        magnifierCtx.moveTo(0, line);
        magnifierCtx.lineTo(size, line);
        magnifierCtx.stroke();
      }

      magnifierCtx.strokeStyle = '#ffffff';
      magnifierCtx.lineWidth = 3;
      magnifierCtx.strokeRect(half * cell + 1.5, half * cell + 1.5, cell - 3, cell - 3);
      magnifierCtx.strokeStyle = '#111111';
      magnifierCtx.lineWidth = 1;
      magnifierCtx.strokeRect(half * cell + 4, half * cell + 4, cell - 8, cell - 8);
      magnifierCtx.restore();

      if (event) {
        const frame = els.stage.getBoundingClientRect();
        const localX = event.clientX - frame.left;
        const localY = event.clientY - frame.top;
        const lens = 176;
        const left = clamp(localX + 18, 10, Math.max(10, frame.width - lens - 10));
        const top = clamp(localY + 18, 10, Math.max(10, frame.height - lens - 10));
        els.magnifierWrap.style.left = `${left}px`;
        els.magnifierWrap.style.top = `${top}px`;
      }
    }

    function renderSelected() {
      const color = state.selectedColor;
      const disabled = !color;
      [els.copyHex, els.copyRgb, els.copyHsl, els.copyCmyk, els.saveColor, els.useFg, els.useBg]
        .forEach((button) => setButtonDisabled(button, disabled));

      if (!color) {
        els.swatch.style.setProperty('--cp-color', '#000000');
        els.name.textContent = 'No color selected';
        els.position.textContent = 'Click or tap the preview';
        els.hex.textContent = '#000000';
        els.rgb.textContent = 'rgb(0, 0, 0)';
        els.rgba.textContent = 'rgba(0, 0, 0, 1)';
        els.hsl.textContent = 'hsl(0, 0%, 0%)';
        els.hsv.textContent = 'hsv(0, 0%, 0%)';
        els.cmyk.textContent = 'cmyk(0%, 0%, 0%, 100%)';
        els.selected.textContent = 'None';
        return;
      }

      els.swatch.style.setProperty('--cp-color', cssRgba(color));
      els.name.textContent = color.name;
      els.position.textContent = state.selectionLabel || `Pixel ${state.sampleX + 1}, ${state.sampleY + 1}`;
      els.hex.textContent = color.hex;
      els.rgb.textContent = `rgb(${color.r}, ${color.g}, ${color.b})`;
      els.rgba.textContent = cssRgba(color);
      els.hsl.textContent = hslText(color);
      els.hsv.textContent = hsvText(color);
      els.cmyk.textContent = cmykText(color);
      els.selected.textContent = color.hex;
    }

    function addHistory(color) {
      const key = `${color.hex}:${color.a}`;
      state.history = state.history.filter((item) => `${item.hex}:${item.a}` !== key);
      state.history.unshift(normalizeColor(color.r, color.g, color.b, color.a));
      state.history = state.history.slice(0, 16);
      renderHistory();
    }

    function saveColor(color = state.selectedColor) {
      if (!color) return;
      const key = `${color.hex}:${color.a}`;
      if (!state.saved.some((item) => `${item.hex}:${item.a}` === key)) {
        state.saved.push(normalizeColor(color.r, color.g, color.b, color.a));
      }
      renderSaved();
      updateSummary();
      UI.showSuccess('Color saved to palette.');
    }

    function selectPixel(x, y, options = {}) {
      if (!hasImage()) return;
      state.sampleX = clamp(Math.round(x), 0, els.sourceCanvas.width - 1);
      state.sampleY = clamp(Math.round(y), 0, els.sourceCanvas.height - 1);
      state.selectedColor = colorAt(state.sampleX, state.sampleY);
      state.selectionLabel = '';
      if (options.addHistory !== false) addHistory(state.selectedColor);
      renderSelected();
      renderCanvas();
      renderMagnifier(state.sampleX, state.sampleY, options.event || null);
      renderVariants();
      renderContrast();
      updateSummary();
    }

    function clientToImagePoint(event) {
      const rect = els.canvas.getBoundingClientRect();
      if (!rect.width || !rect.height) return null;
      return {
        x: clamp(Math.floor((event.clientX - rect.left) * (els.sourceCanvas.width / rect.width)), 0, els.sourceCanvas.width - 1),
        y: clamp(Math.floor((event.clientY - rect.top) * (els.sourceCanvas.height / rect.height)), 0, els.sourceCanvas.height - 1),
      };
    }

    function makeColorCard(color, options = {}) {
      const row = document.createElement('div');
      row.className = 'cp-color-card';

      const chip = document.createElement('button');
      chip.className = 'cp-color-chip';
      chip.type = 'button';
      chip.style.setProperty('--cp-color', cssRgba(color));
      chip.setAttribute('aria-label', `Select ${color.name} ${color.hex}`);
      chip.addEventListener('click', () => {
        state.selectedColor = normalizeColor(color.r, color.g, color.b, color.a);
        state.selectionLabel = options.label || 'Palette color';
        renderSelected();
        renderVariants();
        renderContrast();
        updateSummary();
      });

      const meta = document.createElement('div');
      meta.className = 'cp-color-meta';
      const title = document.createElement('strong');
      title.textContent = options.label || color.name;
      const hex = document.createElement('span');
      hex.textContent = options.detail || color.hex;
      meta.append(title, hex);

      const actions = document.createElement('div');
      actions.className = 'cp-color-actions';
      const copy = document.createElement('button');
      copy.className = 'btn btn-secondary';
      copy.type = 'button';
      copy.textContent = 'Copy';
      copy.addEventListener('click', () => UI.copyText(color.hex, 'HEX copied.'));
      const save = document.createElement('button');
      save.className = 'btn btn-secondary';
      save.type = 'button';
      save.textContent = 'Save';
      save.addEventListener('click', () => saveColor(color));
      actions.append(copy, save);

      if (options.removable) {
        const remove = document.createElement('button');
        remove.className = 'btn btn-secondary';
        remove.type = 'button';
        remove.textContent = 'Remove';
        remove.addEventListener('click', () => {
          state.saved = state.saved.filter((item) => item !== color);
          renderSaved();
          updateSummary();
        });
        actions.append(remove);
      }

      row.append(chip, meta, actions);
      return row;
    }

    function renderColorList(container, colors, emptyText, options = {}) {
      container.replaceChildren();
      if (!colors.length) {
        const empty = document.createElement('p');
        empty.className = 'field-hint cp-empty-list';
        empty.textContent = emptyText;
        container.appendChild(empty);
        return;
      }
      colors.forEach((color, index) => {
        container.appendChild(makeColorCard(color, {
          label: color.role || color.name,
          detail: color.detail || `${color.hex} · ${color.name}`,
          removable: Boolean(options.removable),
          index,
        }));
      });
    }

    function renderHistory() {
      els.historyList.replaceChildren();
      if (!state.history.length) {
        const empty = document.createElement('p');
        empty.className = 'field-hint cp-empty-list';
        empty.textContent = 'Recent picks will appear here.';
        els.historyList.appendChild(empty);
      } else {
        state.history.forEach((color) => {
          const button = document.createElement('button');
          button.type = 'button';
          button.className = 'cp-history-swatch';
          button.style.setProperty('--cp-color', cssRgba(color));
          button.setAttribute('aria-label', `Select recent color ${color.hex}`);
          button.title = color.hex;
        button.addEventListener('click', () => {
          state.selectedColor = normalizeColor(color.r, color.g, color.b, color.a);
          state.selectionLabel = 'Recent pick';
          renderSelected();
            renderVariants();
            renderContrast();
            updateSummary();
          });
          els.historyList.appendChild(button);
        });
      }
      els.historyNote.textContent = `${state.history.length} recent pick${state.history.length === 1 ? '' : 's'}`;
    }

    function renderSaved() {
      renderColorList(els.savedList, state.saved, 'Save colors to build an export palette.', { removable: true });
      updateSummary();
    }

    function renderVariants() {
      if (!state.selectedColor) {
        renderColorList(els.variants, [], 'Pick a color to generate variants.');
        return;
      }
      const hsl = rgbToHsl(state.selectedColor);
      const variants = [
        { ...hslToRgb(hsl.h, hsl.s, clamp(hsl.l + 18, 0, 100)), role: 'Lighter Variant' },
        { ...hslToRgb(hsl.h, hsl.s, clamp(hsl.l - 18, 0, 100)), role: 'Darker Variant' },
        { ...hslToRgb(hsl.h + 180, hsl.s, hsl.l), role: 'Complementary' },
        { ...hslToRgb(hsl.h + 30, hsl.s, hsl.l), role: 'Analogous +' },
        { ...hslToRgb(hsl.h - 30, hsl.s, hsl.l), role: 'Analogous -' },
      ].map((color) => normalizeColor(color.r, color.g, color.b, color.a, { role: color.role }));
      renderColorList(els.variants, variants, 'Pick a color to generate variants.');
    }

    function renderContrast() {
      const ratio = contrastRatio(state.foreground, state.background);
      els.fgLabel.textContent = state.foreground.hex;
      els.bgLabel.textContent = state.background.hex;
      els.fgSwatch.style.setProperty('--cp-color', cssRgba(state.foreground));
      els.bgSwatch.style.setProperty('--cp-color', cssRgba(state.background));
      els.contrastRatio.textContent = `${ratio.toFixed(2)}:1`;
      els.aa.textContent = ratio >= 4.5 ? 'Pass' : 'Fail';
      els.aaa.textContent = ratio >= 7 ? 'Pass' : 'Fail';
      els.aa.classList.toggle('is-fail', ratio < 4.5);
      els.aaa.classList.toggle('is-fail', ratio < 7);
    }

    function updateSummary() {
      setButtonDisabled(els.extract, !hasImage() || state.loading);
      setButtonDisabled(els.export, !exportColorsSource().length);
      els.savedCount.textContent = `${state.saved.length} color${state.saved.length === 1 ? '' : 's'}`;
      els.paletteSize.textContent = `${state.palette.length} color${state.palette.length === 1 ? '' : 's'}`;
    }

    function extractImageData(maxArea = MAX_ANALYSIS_AREA) {
      if (!hasImage()) return null;
      const sourceW = els.sourceCanvas.width;
      const sourceH = els.sourceCanvas.height;
      const scale = Math.min(1, Math.sqrt(maxArea / (sourceW * sourceH)));
      const width = Math.max(1, Math.floor(sourceW * scale));
      const height = Math.max(1, Math.floor(sourceH * scale));
      resetCanvas(els.analysisCanvas);
      els.analysisCanvas.width = width;
      els.analysisCanvas.height = height;
      analysisCtx.clearRect(0, 0, width, height);
      analysisCtx.drawImage(els.sourceCanvas, 0, 0, width, height);
      return analysisCtx.getImageData(0, 0, width, height);
    }

    function extractQuantizedPalette(count, options = {}) {
      const imageData = extractImageData(options.maxArea || MAX_ANALYSIS_AREA);
      if (!imageData) return [];

      const buckets = new Map();
      const data = imageData.data;
      const shift = options.precise ? 3 : 4;
      const minAlpha = options.minAlpha ?? 32;
      const step = Math.max(4, Math.floor(data.length / (options.maxSamples || 120_000) / 4) * 4);

      for (let offset = 0; offset < data.length; offset += step) {
        const a = data[offset + 3];
        if (a < minAlpha) continue;
        const r = data[offset];
        const g = data[offset + 1];
        const b = data[offset + 2];
        if (options.skipWhite && r > 248 && g > 248 && b > 248) continue;
        const key = `${r >> shift},${g >> shift},${b >> shift}`;
        const bucket = buckets.get(key) || { r: 0, g: 0, b: 0, a: 0, count: 0 };
        bucket.r += r;
        bucket.g += g;
        bucket.b += b;
        bucket.a += a;
        bucket.count++;
        buckets.set(key, bucket);
      }

      const candidates = [...buckets.values()]
        .map((bucket) => normalizeColor(
          bucket.r / bucket.count,
          bucket.g / bucket.count,
          bucket.b / bucket.count,
          bucket.a / bucket.count,
          { pixels: bucket.count },
        ))
        .sort((a, b) => b.pixels - a.pixels);

      const result = [];
      for (const color of candidates) {
        if (result.every((picked) => colorDistance(picked, color) > (options.distance || 34))) {
          result.push(color);
        }
        if (result.length >= count) break;
      }

      return result;
    }

    function buildBrandPalette(colors) {
      if (!colors.length) return [];
      const sorted = [...colors].sort((a, b) => (b.pixels || 0) - (a.pixels || 0));
      const scored = sorted.map((color) => ({
        color,
        hsl: rgbToHsl(color),
        score: (color.pixels || 1) * (1 + rgbToHsl(color).s / 65),
      }));
      const pick = (predicate, fallback = null) => {
        const selected = scored
          .filter(({ color }) => !used.has(color.hex))
          .filter(predicate)
          .sort((a, b) => b.score - a.score)[0]?.color || fallback;
        if (selected) used.add(selected.hex);
        return selected;
      };

      const used = new Set();
      const primary = pick(({ hsl }) => hsl.s >= 25, sorted[0]);
      const secondary = pick(({ hsl, color }) => hsl.s >= 18 && (!primary || colorDistance(primary, color) > 42), sorted[1]);
      const accent = pick(({ hsl }) => hsl.s >= 45 && hsl.l >= 35 && hsl.l <= 72, sorted[2]);
      const neutral = pick(({ hsl }) => hsl.s <= 18, sorted[sorted.length - 1]);

      return [
        primary && normalizeColor(primary.r, primary.g, primary.b, primary.a, { role: 'Primary' }),
        secondary && normalizeColor(secondary.r, secondary.g, secondary.b, secondary.a, { role: 'Secondary' }),
        accent && normalizeColor(accent.r, accent.g, accent.b, accent.a, { role: 'Accent' }),
        neutral && normalizeColor(neutral.r, neutral.g, neutral.b, neutral.a, { role: 'Neutral' }),
      ].filter(Boolean);
    }

    function renderPalettes() {
      renderColorList(els.paletteList, state.palette, 'Extract a dominant palette from the selected image.');
      renderColorList(els.brandPalette, state.brandPalette, 'Extract a palette to generate brand roles.');
      renderColorList(els.uiPalette, state.uiPalette, 'Extract a palette to see most-used interface colors.');
      els.paletteNote.textContent = state.palette.length
        ? `${state.palette.length} dominant color${state.palette.length === 1 ? '' : 's'}`
        : 'No palette yet';
      updateSummary();
    }

    function extractPalettes() {
      if (!hasImage()) return;
      try {
        const count = Number(els.paletteCount.value || 5);
        state.palette = extractQuantizedPalette(count, { distance: 34, maxSamples: 140_000 });
        state.uiPalette = extractQuantizedPalette(8, {
          precise: true,
          distance: 24,
          maxSamples: 160_000,
          skipWhite: false,
        }).map((color, index) => normalizeColor(color.r, color.g, color.b, color.a, {
          role: `UI Color ${index + 1}`,
          pixels: color.pixels,
        }));
        state.brandPalette = buildBrandPalette(state.palette.length ? state.palette : state.uiPalette);
        renderPalettes();
        setStatus(`Extracted ${state.palette.length} dominant colors locally.`);
      } catch (error) {
        console.error('[color-picker] palette extraction failed:', error);
        UI.showError('Unable to analyze image colors.');
      }
    }

    function exportColorsSource() {
      if (state.saved.length) return state.saved;
      if (state.palette.length) return state.palette;
      if (state.history.length) return state.history;
      return state.selectedColor ? [state.selectedColor] : [];
    }

    function exportColors() {
      const colors = exportColorsSource();
      if (!colors.length) {
        UI.showError('Select or save at least one color first.');
        return;
      }
      const rows = colorExportRows(colors);
      const format = els.exportFormat.value;
      const base = 'image-colors';

      if (format === 'json') {
        FileHelper.downloadText(`${base}.json`, JSON.stringify(rows, null, 2), 'application/json');
      } else if (format === 'csv') {
        const header = ['index', 'name', 'hex', 'rgb', 'rgba', 'hsl', 'hsv', 'cmyk'];
        const body = rows.map((row) => header.map((key) => csvEscape(row[key])).join(','));
        FileHelper.downloadText(`${base}.csv`, [header.join(','), ...body].join('\n'), 'text/csv');
      } else if (format === 'css') {
        const css = [
          ':root {',
          ...colors.map((color, index) => `  ${safeCssVarName(color, index)}: ${color.hex};`),
          '}',
        ].join('\n');
        FileHelper.downloadText(`${base}.css`, css, 'text/css');
      } else {
        const txt = rows.map((row) => `${row.name}: ${row.hex} | ${row.rgb} | ${row.hsl} | ${row.cmyk}`).join('\n');
        FileHelper.downloadText(`${base}.txt`, txt, 'text/plain');
      }
      UI.showSuccess('Palette exported.');
    }

    async function loadFile(file) {
      if (!file || state.loading) return;
      state.loading = true;
      updateSummary();
      setStatus('Reading image locally...');

      try {
        const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
        if (!inspection.ok) throw new Error(inspection.error);
        if (!SUPPORTED_FORMATS.has(inspection.format)) {
          throw new Error('This image format is not supported.');
        }

        const image = await FileHelper.loadImage(file);
        const sourceW = image.width || image.naturalWidth;
        const sourceH = image.height || image.naturalHeight;
        if (!sourceW || !sourceH) throw new Error('The selected image appears corrupted.');

        const scale = Math.min(1, Math.sqrt(MAX_SOURCE_AREA / (sourceW * sourceH)));
        const width = Math.max(1, Math.floor(sourceW * scale));
        const height = Math.max(1, Math.floor(sourceH * scale));

        resetCanvas(els.sourceCanvas);
        els.sourceCanvas.width = width;
        els.sourceCanvas.height = height;
        sourceCtx.clearRect(0, 0, width, height);
        sourceCtx.drawImage(image, 0, 0, width, height);
        if (typeof image.close === 'function') image.close();

        state.file = file;
        state.format = inspection.format;
        state.originalWidth = sourceW;
        state.originalHeight = sourceH;
        state.sourceScale = scale;
        state.selectedColor = null;
        state.selectionLabel = '';
        state.history = [];
        state.saved = [];
        state.palette = [];
        state.uiPalette = [];
        state.brandPalette = [];

        els.empty.classList.add('hidden');
        els.stage.classList.remove('hidden');
        els.imageSize.textContent = `${sourceW} × ${sourceH}`;
        const downscaleNote = scale < 1
          ? ` Preview scaled to ${width} × ${height} for browser memory safety.`
          : '';

        renderSelected();
        renderHistory();
        renderSaved();
        renderPalettes();
        selectPixel(Math.floor(width / 2), Math.floor(height / 2), { addHistory: true });
        extractPalettes();
        setStatus(`${file.name} loaded (${inspection.format.toUpperCase()}, ${formatBytes(file.size)}).${downscaleNote}`);
      } catch (error) {
        console.warn('[color-picker] load failed:', error);
        UI.showError(error.message || 'The selected image appears corrupted.');
        setStatus('Unable to analyze image colors.');
      } finally {
        state.loading = false;
        els.upload.value = '';
        updateSummary();
      }
    }

    function filesFromClipboard(event) {
      const items = [...(event.clipboardData?.items || [])];
      return items
        .filter((item) => item.kind === 'file')
        .map((item) => item.getAsFile())
        .filter(Boolean);
    }

    function clearAll() {
      resetCanvas(els.sourceCanvas);
      resetCanvas(els.analysisCanvas);
      resetCanvas(els.canvas);
      magnifierCtx.clearRect(0, 0, els.magnifier.width, els.magnifier.height);
      state.file = null;
      state.selectedColor = null;
      state.selectionLabel = '';
      state.history = [];
      state.saved = [];
      state.palette = [];
      state.uiPalette = [];
      state.brandPalette = [];
      els.empty.classList.remove('hidden');
      els.stage.classList.add('hidden');
      els.imageSize.textContent = 'No image';
      setStatus('Select an image to begin.');
      renderSelected();
      renderHistory();
      renderSaved();
      renderPalettes();
      renderVariants();
      renderContrast();
      updateSummary();
    }

    on(els.dropZone, 'click', () => els.upload.click());
    on(els.dropZone, 'keydown', (event) => {
      if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        els.upload.click();
      }
    });
    on(els.upload, 'change', (event) => {
      const file = event.target.files?.[0];
      if (file) loadFile(file);
      else els.upload.value = '';
    });
    on(els.dropZone, 'dragover', (event) => {
      event.preventDefault();
      els.dropZone.classList.add('is-dragover');
    });
    on(els.dropZone, 'dragleave', () => els.dropZone.classList.remove('is-dragover'));
    on(els.dropZone, 'drop', (event) => {
      event.preventDefault();
      els.dropZone.classList.remove('is-dragover');
      const file = [...(event.dataTransfer?.files || [])].find((candidate) => candidate.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif|bmp)$/i.test(candidate.name));
      if (file) loadFile(file);
    });
    on(document, 'paste', (event) => {
      const file = filesFromClipboard(event)[0];
      if (file) {
        event.preventDefault();
        loadFile(file);
      }
    });
    on(els.canvas, 'pointermove', (event) => {
      if (!hasImage()) return;
      const point = clientToImagePoint(event);
      if (!point) return;
      state.hoverX = point.x;
      state.hoverY = point.y;
      renderMagnifier(point.x, point.y, event);
    });
    on(els.canvas, 'pointerdown', (event) => {
      if (!hasImage()) return;
      const point = clientToImagePoint(event);
      if (!point) return;
      event.preventDefault();
      els.canvas.focus();
      selectPixel(point.x, point.y, { event });
    });
    on(els.canvas, 'keydown', (event) => {
      if (!hasImage()) return;
      const step = event.shiftKey ? 10 : 1;
      let x = state.sampleX;
      let y = state.sampleY;
      if (event.key === 'ArrowLeft') x -= step;
      else if (event.key === 'ArrowRight') x += step;
      else if (event.key === 'ArrowUp') y -= step;
      else if (event.key === 'ArrowDown') y += step;
      else if (event.key === 'Enter' || event.key === ' ') {
        event.preventDefault();
        saveColor();
        return;
      } else {
        return;
      }
      event.preventDefault();
      selectPixel(x, y);
    });
    on(els.copyHex, 'click', () => UI.copyText(selectedValue('hex'), 'HEX copied.'));
    on(els.copyRgb, 'click', () => UI.copyText(selectedValue('rgb'), 'RGB copied.'));
    on(els.copyHsl, 'click', () => UI.copyText(selectedValue('hsl'), 'HSL copied.'));
    on(els.copyCmyk, 'click', () => UI.copyText(selectedValue('cmyk'), 'CMYK copied.'));
    on(els.saveColor, 'click', () => saveColor());
    on(els.useFg, 'click', () => {
      if (!state.selectedColor) return;
      state.foreground = normalizeColor(state.selectedColor.r, state.selectedColor.g, state.selectedColor.b, state.selectedColor.a);
      renderContrast();
    });
    on(els.useBg, 'click', () => {
      if (!state.selectedColor) return;
      state.background = normalizeColor(state.selectedColor.r, state.selectedColor.g, state.selectedColor.b, state.selectedColor.a);
      renderContrast();
    });
    on(els.extract, 'click', extractPalettes);
    on(els.paletteCount, 'change', extractPalettes);
    on(els.export, 'click', exportColors);

    clearAll();

    destroyColorPicker = () => {
      listeners.splice(0).forEach((remove) => remove());
      clearAll();
    };
  },

  destroy() {
    destroyColorPicker();
    destroyColorPicker = () => {};
  },
};
