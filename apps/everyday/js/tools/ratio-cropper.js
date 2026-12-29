import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_IMAGE_MB = 50;
const MAX_SOURCE_AREA = 80_000_000;
const MIN_CROP_SIZE = 12;
const PREVIEW_MAX_WIDTH = 960;
const PREVIEW_MIN_HEIGHT = 360;
const PREVIEW_MAX_HEIGHT = 620;
const HANDLE_SIZE = 12;
const HISTORY_LIMIT = 40;
const SUPPORTED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic', 'bmp']);

const OUTPUT_FORMATS = {
  'image/jpeg': { ext: 'jpg', label: 'JPEG' },
  'image/png': { ext: 'png', label: 'PNG' },
  'image/webp': { ext: 'webp', label: 'WebP' },
};

const QUALITY_PRESETS = {
  high: { value: 0.94, label: 'High' },
  balanced: { value: 0.86, label: 'Balanced' },
  small: { value: 0.72, label: 'Small Size' },
};

const RATIO_PRESETS = [
  { id: 'freeform', group: 'Common', name: 'Freeform', ratio: null, label: 'Freeform', filename: 'freeform-crop' },
  { id: 'custom', group: 'Common', name: 'Custom Ratio', ratio: 7 / 5, label: 'Custom', filename: 'custom-ratio' },
  { id: '1-1', group: 'Common', name: '1:1', ratio: 1, label: '1:1', filename: 'square-crop' },
  { id: '4-3', group: 'Common', name: '4:3', ratio: 4 / 3, label: '4:3', filename: '4x3-crop' },
  { id: '3-2', group: 'Common', name: '3:2', ratio: 3 / 2, label: '3:2', filename: '3x2-crop' },
  { id: '16-9', group: 'Common', name: '16:9', ratio: 16 / 9, label: '16:9', filename: '16x9-crop' },
  { id: '9-16', group: 'Common', name: '9:16', ratio: 9 / 16, label: '9:16', filename: '9x16-crop' },
  { id: '21-9', group: 'Common', name: '21:9', ratio: 21 / 9, label: '21:9', filename: '21x9-crop' },
  { id: 'instagram-post', group: 'Social', name: 'Instagram Post', ratio: 1, label: '1:1', width: 1080, height: 1080, filename: 'instagram-post' },
  { id: 'instagram-portrait', group: 'Social', name: 'Instagram Portrait', ratio: 4 / 5, label: '4:5', width: 1080, height: 1350, filename: 'instagram-portrait' },
  { id: 'instagram-story', group: 'Social', name: 'Instagram Story', ratio: 9 / 16, label: '9:16', width: 1080, height: 1920, filename: 'instagram-story' },
  { id: 'facebook-cover', group: 'Social', name: 'Facebook Cover', ratio: 851 / 315, label: '851:315', width: 851, height: 315, filename: 'facebook-cover' },
  { id: 'linkedin-banner', group: 'Social', name: 'LinkedIn Banner', ratio: 1584 / 396, label: '4:1', width: 1584, height: 396, filename: 'linkedin-banner' },
  { id: 'youtube-thumbnail', group: 'Social', name: 'YouTube Thumbnail', ratio: 16 / 9, label: '16:9', width: 1280, height: 720, filename: 'youtube-thumbnail' },
  { id: 'whatsapp-status', group: 'Social', name: 'WhatsApp Status', ratio: 9 / 16, label: '9:16', width: 1080, height: 1920, filename: 'whatsapp-status' },
  { id: 'a4-landscape', group: 'Print', name: 'A4 Landscape', ratio: 297 / 210, label: '297:210', filename: 'a4-landscape' },
  { id: 'a4-portrait', group: 'Print', name: 'A4 Portrait', ratio: 210 / 297, label: '210:297', filename: 'a4-portrait' },
  { id: 'photo-4x6', group: 'Print', name: 'Photo 4x6', ratio: 3 / 2, label: '3:2', filename: 'photo-4x6' },
  { id: 'photo-5x7', group: 'Print', name: 'Photo 5x7', ratio: 5 / 7, label: '5:7', filename: 'photo-5x7' },
  { id: 'photo-8x10', group: 'Print', name: 'Photo 8x10', ratio: 4 / 5, label: '4:5', filename: 'photo-8x10' },
];

let destroyRatioCropper = () => {};

function clamp(value, min, max) {
  if (max < min) return min;
  return Math.min(max, Math.max(min, value));
}

function safeBaseName(name) {
  return String(name || 'image')
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'image';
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

function presetById(id) {
  return RATIO_PRESETS.find(preset => preset.id === id) || RATIO_PRESETS[1];
}

function ratioLabelFor(preset, customW, customH) {
  if (preset.id === 'custom') return `${customW}:${customH}`;
  return preset.label || preset.name;
}

function createCanvasContext(canvas) {
  try {
    return canvas.getContext('2d', { alpha: true, colorSpace: 'display-p3' }) || canvas.getContext('2d', { alpha: true });
  } catch {
    return canvas.getContext('2d', { alpha: true });
  }
}

function resetCanvas(canvas, ctx) {
  canvas.width = 0;
  canvas.height = 0;
  canvas.width = 1;
  canvas.height = 1;
  ctx?.clearRect(0, 0, 1, 1);
}

function toBlob(canvas, mime, quality) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => {
      if (blob) resolve(blob);
      else reject(new Error('Unable to generate cropped image.'));
    }, mime, quality);
  });
}

function makeId() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2)}`;
}

export default {
  init() {
    destroyRatioCropper();

    const root = document.querySelector('.ratio-cropper-tool');
    const upload = document.getElementById('rc-upload');
    const dropZone = document.getElementById('rc-drop-zone');
    const searchEl = document.getElementById('rc-preset-search');
    const presetListEl = document.getElementById('rc-preset-list');
    const customWEl = document.getElementById('rc-custom-w');
    const customHEl = document.getElementById('rc-custom-h');
    const btnApplyCustom = document.getElementById('rc-apply-custom');
    const lockRatioEl = document.getElementById('rc-lock-ratio');
    const interactionModeEl = document.getElementById('rc-interaction-mode');
    const viewZoomEl = document.getElementById('rc-view-zoom');
    const viewZoomVal = document.getElementById('rc-view-zoom-val');
    const overlayThirdsEl = document.getElementById('rc-overlay-thirds');
    const overlayCenterEl = document.getElementById('rc-overlay-center');
    const overlayGoldenEl = document.getElementById('rc-overlay-golden');
    const overlaySafeEl = document.getElementById('rc-overlay-safe');
    const formatEl = document.getElementById('rc-format');
    const qualityEl = document.getElementById('rc-quality');
    const resolutionModeEl = document.getElementById('rc-resolution-mode');
    const exactWEl = document.getElementById('rc-exact-w');
    const exactHEl = document.getElementById('rc-exact-h');
    const btnRotate90 = document.getElementById('rc-rotate-90');
    const btnRotate180 = document.getElementById('rc-rotate-180');
    const btnRotate270 = document.getElementById('rc-rotate-270');
    const btnFlipH = document.getElementById('rc-flip-h');
    const btnFlipV = document.getElementById('rc-flip-v');
    const btnReset = document.getElementById('rc-reset');
    const btnUndo = document.getElementById('rc-undo');
    const btnRedo = document.getElementById('rc-redo');
    const btnSaveCrop = document.getElementById('rc-save-crop');
    const btnExportCurrent = document.getElementById('rc-export-current');
    const btnExportSession = document.getElementById('rc-export-session');
    const selectedEl = document.getElementById('rc-selected');
    const originalSizeEl = document.getElementById('rc-original-size');
    const cropSizeEl = document.getElementById('rc-crop-size');
    const outputSizeEl = document.getElementById('rc-output-size');
    const ratioLabelEl = document.getElementById('rc-ratio-label');
    const sessionCountEl = document.getElementById('rc-session-count');
    const statusEl = document.getElementById('rc-status');
    const warningEl = document.getElementById('rc-warning');
    const emptyEl = document.getElementById('rc-empty');
    const stageEl = document.getElementById('rc-stage');
    const stageCanvas = document.getElementById('rc-preview');
    const stageCtx = createCanvasContext(stageCanvas);
    const sessionListEl = document.getElementById('rc-session-list');
    const exportCanvas = document.getElementById('rc-canvas');
    const exportCtx = createCanvasContext(exportCanvas);

    if (!root || !stageCtx || !exportCtx) {
      UI.showError('Aspect Ratio Cropper is unavailable in this browser.');
      return;
    }

    let active = true;
    let sourceImage = null;
    let sourceFile = null;
    let sourceName = 'image';
    let sourceFormat = '';
    let renderQueued = false;
    let exporting = false;
    let interaction = null;
    let lastView = null;
    let history = [];
    let historyIndex = -1;
    let savedCrops = [];
    const cleanupFns = [];
    const formatSupport = new Map();

    const state = {
      presetId: '1-1',
      ratio: 1,
      lockRatio: true,
      customW: 7,
      customH: 5,
      crop: { x: 0, y: 0, width: 1, height: 1 },
      rotation: 0,
      flipH: false,
      flipV: false,
      viewZoom: 1,
      viewPanX: 0,
      viewPanY: 0,
      interactionMode: 'crop',
      overlays: {
        thirds: true,
        center: false,
        golden: false,
        safe: true,
      },
      format: 'image/jpeg',
      qualityMode: 'high',
      resolutionMode: 'original',
      exactW: 1080,
      exactH: 1080,
    };

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      cleanupFns.push(() => target.removeEventListener(type, handler, options));
    };

    const announce = (message) => {
      if (active) statusEl.textContent = message;
    };

    const transformedSizeFor = (snapshot = state) => {
      if (!sourceImage) return { width: 1, height: 1 };
      const quarterTurn = snapshot.rotation % 180 !== 0;
      return {
        width: quarterTurn ? sourceImage.height : sourceImage.width,
        height: quarterTurn ? sourceImage.width : sourceImage.height,
      };
    };

    const currentPreset = () => presetById(state.presetId);

    const currentRatio = () => (state.lockRatio ? state.ratio : null);

    const cloneCrop = crop => ({
      x: Math.round(crop.x * 1000) / 1000,
      y: Math.round(crop.y * 1000) / 1000,
      width: Math.round(crop.width * 1000) / 1000,
      height: Math.round(crop.height * 1000) / 1000,
    });

    const snapshot = () => ({
      presetId: state.presetId,
      ratio: state.ratio,
      lockRatio: state.lockRatio,
      customW: state.customW,
      customH: state.customH,
      crop: cloneCrop(state.crop),
      rotation: state.rotation,
      flipH: state.flipH,
      flipV: state.flipV,
      format: state.format,
      qualityMode: state.qualityMode,
      resolutionMode: state.resolutionMode,
      exactW: state.exactW,
      exactH: state.exactH,
    });

    const applySnapshot = (snap, push = false) => {
      state.presetId = snap.presetId;
      state.ratio = snap.ratio;
      state.lockRatio = snap.lockRatio;
      state.customW = snap.customW;
      state.customH = snap.customH;
      state.crop = cloneCrop(snap.crop);
      state.rotation = snap.rotation;
      state.flipH = snap.flipH;
      state.flipV = snap.flipV;
      state.format = snap.format || state.format;
      state.qualityMode = snap.qualityMode || state.qualityMode;
      state.resolutionMode = snap.resolutionMode || state.resolutionMode;
      state.exactW = snap.exactW || state.exactW;
      state.exactH = snap.exactH || state.exactH;
      constrainCrop();
      syncControlsFromState();
      if (push) pushHistory();
      render();
    };

    const pushHistory = () => {
      if (!sourceImage) return;
      const next = snapshot();
      const current = history[historyIndex];
      if (current && JSON.stringify(current) === JSON.stringify(next)) return;
      history = history.slice(0, historyIndex + 1);
      history.push(next);
      if (history.length > HISTORY_LIMIT) history.shift();
      historyIndex = history.length - 1;
      updateHistoryButtons();
    };

    const updateHistoryButtons = () => {
      btnUndo.disabled = exporting || historyIndex <= 0;
      btnRedo.disabled = exporting || historyIndex >= history.length - 1;
    };

    const transformedToSourceRect = (crop, snap = state) => {
      const size = transformedSizeFor(snap);
      const sx = crop.x / size.width;
      const sy = crop.y / size.height;
      const sw = crop.width / size.width;
      const sh = crop.height / size.height;
      return { sx, sy, sw, sh };
    };

    const outputDimensionsFor = (snap = state) => {
      if (snap.resolutionMode === 'exact') {
        return {
          width: Math.max(1, Math.round(Number(snap.exactW) || 1)),
          height: Math.max(1, Math.round(Number(snap.exactH) || 1)),
        };
      }
      return FileHelper.fitCanvas(Math.max(1, Math.round(snap.crop.width)), Math.max(1, Math.round(snap.crop.height)));
    };
    const tooBigToExport = (output) => FileHelper.fitCanvas(output.width, output.height).scale < 1;

    const syncControlsFromState = () => {
      customWEl.value = String(state.customW);
      customHEl.value = String(state.customH);
      lockRatioEl.checked = state.lockRatio;
      interactionModeEl.value = state.interactionMode;
      viewZoomEl.value = String(state.viewZoom);
      overlayThirdsEl.checked = state.overlays.thirds;
      overlayCenterEl.checked = state.overlays.center;
      overlayGoldenEl.checked = state.overlays.golden;
      overlaySafeEl.checked = state.overlays.safe;
      formatEl.value = state.format;
      qualityEl.value = state.qualityMode;
      resolutionModeEl.value = state.resolutionMode;
      exactWEl.value = String(state.exactW);
      exactHEl.value = String(state.exactH);
    };

    const applyControlsToState = () => {
      state.customW = Math.max(1, Number(customWEl.value) || 1);
      state.customH = Math.max(1, Number(customHEl.value) || 1);
      state.lockRatio = lockRatioEl.checked;
      state.interactionMode = interactionModeEl.value;
      state.viewZoom = Number(viewZoomEl.value) || 1;
      state.overlays.thirds = overlayThirdsEl.checked;
      state.overlays.center = overlayCenterEl.checked;
      state.overlays.golden = overlayGoldenEl.checked;
      state.overlays.safe = overlaySafeEl.checked;
      state.format = formatEl.value;
      state.qualityMode = qualityEl.value;
      state.resolutionMode = resolutionModeEl.value;
      state.exactW = Math.max(1, Math.round(Number(exactWEl.value) || 1));
      state.exactH = Math.max(1, Math.round(Number(exactHEl.value) || 1));
    };

    const setControlsEnabled = () => {
      const hasImage = Boolean(sourceImage);
      const canExport = hasImage && !exporting;
      btnSaveCrop.disabled = !canExport;
      btnExportCurrent.disabled = !canExport;
      btnExportSession.disabled = !canExport || !savedCrops.length;
      btnReset.disabled = !canExport;
      btnRotate90.disabled = !canExport;
      btnRotate180.disabled = !canExport;
      btnRotate270.disabled = !canExport;
      btnFlipH.disabled = !canExport;
      btnFlipV.disabled = !canExport;
      interactionModeEl.disabled = exporting;
      viewZoomEl.disabled = exporting || !hasImage;
      resolutionModeEl.disabled = exporting;
      exactWEl.disabled = exporting || state.resolutionMode !== 'exact';
      exactHEl.disabled = exporting || state.resolutionMode !== 'exact';
      formatEl.disabled = exporting;
      qualityEl.disabled = exporting || state.format === 'image/png';
      lockRatioEl.disabled = exporting || state.presetId === 'freeform';
      btnApplyCustom.disabled = exporting;
      updateHistoryButtons();
    };

    const constrainCrop = (crop = state.crop) => {
      if (!sourceImage) return crop;
      const size = transformedSizeFor();
      const ratio = currentRatio();
      let width = Math.max(MIN_CROP_SIZE, crop.width);
      let height = Math.max(MIN_CROP_SIZE, crop.height);

      if (ratio) {
        const maxW = Math.min(size.width, size.height * ratio);
        const maxH = maxW / ratio;
        if (width / height > ratio) height = width / ratio;
        else width = height * ratio;
        if (width > maxW || height > maxH) {
          width = maxW;
          height = maxH;
        }
      } else {
        width = Math.min(width, size.width);
        height = Math.min(height, size.height);
      }

      crop.width = width;
      crop.height = height;
      crop.x = clamp(crop.x, 0, size.width - crop.width);
      crop.y = clamp(crop.y, 0, size.height - crop.height);
      return crop;
    };

    const fitCropToRatio = (ratio, keepCenter = false) => {
      if (!sourceImage) return;
      const size = transformedSizeFor();
      const centerX = keepCenter ? state.crop.x + (state.crop.width / 2) : size.width / 2;
      const centerY = keepCenter ? state.crop.y + (state.crop.height / 2) : size.height / 2;
      const maxW = size.width * 0.82;
      const maxH = size.height * 0.82;
      let width = maxW;
      let height = maxH;
      if (ratio) {
        if (maxW / maxH > ratio) {
          height = maxH;
          width = height * ratio;
        } else {
          width = maxW;
          height = width / ratio;
        }
      }
      state.crop = {
        x: centerX - (width / 2),
        y: centerY - (height / 2),
        width,
        height,
      };
      constrainCrop();
    };

    const resetView = () => {
      state.viewZoom = 1;
      state.viewPanX = 0;
      state.viewPanY = 0;
      viewZoomEl.value = '1';
    };

    const drawTransformedImage = (ctx, x, y, width, height, snap = state) => {
      if (!sourceImage) return;
      const quarterTurn = snap.rotation % 180 !== 0;
      ctx.save();
      ctx.translate(x + (width / 2), y + (height / 2));
      ctx.scale(snap.flipH ? -1 : 1, snap.flipV ? -1 : 1);
      ctx.rotate((snap.rotation * Math.PI) / 180);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      if (quarterTurn) {
        ctx.drawImage(sourceImage, -height / 2, -width / 2, height, width);
      } else {
        ctx.drawImage(sourceImage, -width / 2, -height / 2, width, height);
      }
      ctx.restore();
    };

    const drawCheckerboard = (ctx, width, height) => {
      ctx.fillStyle = '#151512';
      ctx.fillRect(0, 0, width, height);
      const size = 18;
      for (let y = 0; y < height; y += size) {
        for (let x = 0; x < width; x += size) {
          ctx.fillStyle = ((x / size) + (y / size)) % 2 ? 'rgba(255,255,255,0.035)' : 'rgba(255,255,255,0.075)';
          ctx.fillRect(x, y, size, size);
        }
      }
    };

    const drawOverlays = (ctx, rect) => {
      ctx.save();
      ctx.lineWidth = 1;
      ctx.strokeStyle = 'rgba(255, 242, 223, 0.72)';
      ctx.setLineDash([5, 5]);
      if (state.overlays.thirds) {
        for (const ratio of [1 / 3, 2 / 3]) {
          const x = rect.x + (rect.width * ratio);
          const y = rect.y + (rect.height * ratio);
          ctx.beginPath();
          ctx.moveTo(x, rect.y);
          ctx.lineTo(x, rect.y + rect.height);
          ctx.moveTo(rect.x, y);
          ctx.lineTo(rect.x + rect.width, y);
          ctx.stroke();
        }
      }
      if (state.overlays.center) {
        ctx.strokeStyle = 'rgba(137, 204, 255, 0.8)';
        ctx.setLineDash([]);
        ctx.beginPath();
        ctx.moveTo(rect.x + rect.width / 2, rect.y);
        ctx.lineTo(rect.x + rect.width / 2, rect.y + rect.height);
        ctx.moveTo(rect.x, rect.y + rect.height / 2);
        ctx.lineTo(rect.x + rect.width, rect.y + rect.height / 2);
        ctx.stroke();
      }
      if (state.overlays.golden) {
        const g = 0.61803398875;
        ctx.strokeStyle = 'rgba(255, 203, 116, 0.8)';
        ctx.setLineDash([7, 6]);
        const gx1 = rect.x + rect.width * (1 - g);
        const gx2 = rect.x + rect.width * g;
        const gy1 = rect.y + rect.height * (1 - g);
        const gy2 = rect.y + rect.height * g;
        ctx.beginPath();
        ctx.moveTo(gx1, rect.y);
        ctx.lineTo(gx1, rect.y + rect.height);
        ctx.moveTo(gx2, rect.y);
        ctx.lineTo(gx2, rect.y + rect.height);
        ctx.moveTo(rect.x, gy1);
        ctx.lineTo(rect.x + rect.width, gy1);
        ctx.moveTo(rect.x, gy2);
        ctx.lineTo(rect.x + rect.width, gy2);
        ctx.stroke();
      }
      if (state.overlays.safe) {
        ctx.strokeStyle = 'rgba(162, 255, 206, 0.75)';
        ctx.setLineDash([10, 6]);
        const padX = rect.width * 0.08;
        const padY = rect.height * 0.08;
        ctx.strokeRect(rect.x + padX, rect.y + padY, rect.width - padX * 2, rect.height - padY * 2);
      }
      ctx.restore();
    };

    const updateCanvasSize = () => {
      const containerWidth = stageEl.clientWidth || root.clientWidth || PREVIEW_MAX_WIDTH;
      const width = Math.max(320, Math.min(PREVIEW_MAX_WIDTH, containerWidth - 28));
      const height = Math.max(PREVIEW_MIN_HEIGHT, Math.min(PREVIEW_MAX_HEIGHT, Math.round(width * 0.64)));
      stageCanvas.width = width;
      stageCanvas.height = height;
    };

    const viewForCanvas = () => {
      const size = transformedSizeFor();
      const pad = 34;
      const base = Math.min(
        (stageCanvas.width - pad * 2) / size.width,
        (stageCanvas.height - pad * 2) / size.height,
      );
      const scale = Math.max(0.02, base * state.viewZoom);
      const imageWidth = size.width * scale;
      const imageHeight = size.height * scale;
      return {
        scale,
        imageX: (stageCanvas.width - imageWidth) / 2 + state.viewPanX,
        imageY: (stageCanvas.height - imageHeight) / 2 + state.viewPanY,
        imageWidth,
        imageHeight,
      };
    };

    const cropRectToCanvas = (crop = state.crop) => ({
      x: lastView.imageX + crop.x * lastView.scale,
      y: lastView.imageY + crop.y * lastView.scale,
      width: crop.width * lastView.scale,
      height: crop.height * lastView.scale,
    });

    const canvasToCropSpace = (event) => {
      const rect = stageCanvas.getBoundingClientRect();
      const point = event.touches ? event.touches[0] : event;
      return {
        x: ((point.clientX - rect.left) * (stageCanvas.width / rect.width) - lastView.imageX) / lastView.scale,
        y: ((point.clientY - rect.top) * (stageCanvas.height / rect.height) - lastView.imageY) / lastView.scale,
      };
    };

    const canvasPoint = (event) => {
      const rect = stageCanvas.getBoundingClientRect();
      const point = event.touches ? event.touches[0] : event;
      return {
        x: (point.clientX - rect.left) * (stageCanvas.width / rect.width),
        y: (point.clientY - rect.top) * (stageCanvas.height / rect.height),
      };
    };

    const hitTest = (point) => {
      if (!sourceImage || !lastView) return null;
      const rect = cropRectToCanvas();
      const handles = {
        nw: [rect.x, rect.y],
        n: [rect.x + rect.width / 2, rect.y],
        ne: [rect.x + rect.width, rect.y],
        e: [rect.x + rect.width, rect.y + rect.height / 2],
        se: [rect.x + rect.width, rect.y + rect.height],
        s: [rect.x + rect.width / 2, rect.y + rect.height],
        sw: [rect.x, rect.y + rect.height],
        w: [rect.x, rect.y + rect.height / 2],
      };
      for (const [handle, [x, y]] of Object.entries(handles)) {
        if (Math.abs(point.x - x) <= HANDLE_SIZE && Math.abs(point.y - y) <= HANDLE_SIZE) return handle;
      }
      if (point.x >= rect.x && point.x <= rect.x + rect.width && point.y >= rect.y && point.y <= rect.y + rect.height) return 'move';
      return null;
    };

    const drawStage = () => {
      updateCanvasSize();
      drawCheckerboard(stageCtx, stageCanvas.width, stageCanvas.height);
      if (!sourceImage) return;

      lastView = viewForCanvas();
      drawTransformedImage(stageCtx, lastView.imageX, lastView.imageY, lastView.imageWidth, lastView.imageHeight);

      const rect = cropRectToCanvas();
      stageCtx.save();
      stageCtx.fillStyle = 'rgba(0, 0, 0, 0.58)';
      stageCtx.beginPath();
      stageCtx.rect(0, 0, stageCanvas.width, stageCanvas.height);
      stageCtx.rect(rect.x, rect.y, rect.width, rect.height);
      stageCtx.fill('evenodd');
      stageCtx.strokeStyle = '#ffffff';
      stageCtx.lineWidth = 2;
      stageCtx.setLineDash([]);
      stageCtx.strokeRect(rect.x, rect.y, rect.width, rect.height);
      drawOverlays(stageCtx, rect);
      stageCtx.fillStyle = '#ffffff';
      const handlePoints = [
        [rect.x, rect.y], [rect.x + rect.width / 2, rect.y], [rect.x + rect.width, rect.y],
        [rect.x + rect.width, rect.y + rect.height / 2], [rect.x + rect.width, rect.y + rect.height],
        [rect.x + rect.width / 2, rect.y + rect.height], [rect.x, rect.y + rect.height],
        [rect.x, rect.y + rect.height / 2],
      ];
      for (const [x, y] of handlePoints) {
        stageCtx.fillRect(x - HANDLE_SIZE / 2, y - HANDLE_SIZE / 2, HANDLE_SIZE, HANDLE_SIZE);
      }
      stageCtx.fillStyle = 'rgba(0, 0, 0, 0.66)';
      stageCtx.fillRect(rect.x + 10, rect.y + 10, Math.min(220, rect.width - 20), 28);
      stageCtx.fillStyle = '#ffffff';
      stageCtx.font = '13px sans-serif';
      stageCtx.fillText(`${Math.round(state.crop.width)} x ${Math.round(state.crop.height)}`, rect.x + 18, rect.y + 29);
      stageCtx.restore();
    };

    const renderPresetList = () => {
      const query = searchEl.value.trim().toLowerCase();
      const fragment = document.createDocumentFragment();
      const filtered = RATIO_PRESETS.filter((preset) => {
        const haystack = `${preset.group} ${preset.name} ${preset.label} ${preset.width || ''} ${preset.height || ''}`.toLowerCase();
        return !query || haystack.includes(query);
      });

      for (const preset of filtered) {
        const button = document.createElement('button');
        button.type = 'button';
        button.className = 'rc-preset-card';
        button.classList.toggle('is-active', preset.id === state.presetId);
        const top = document.createElement('span');
        top.className = 'rc-preset-top';
        const group = document.createElement('strong');
        group.textContent = preset.group;
        const label = document.createElement('span');
        label.textContent = preset.label;
        top.append(group, label);
        const name = document.createElement('span');
        name.className = 'rc-preset-name';
        name.textContent = preset.name;
        const dims = document.createElement('span');
        dims.className = 'rc-preset-dims';
        dims.textContent = preset.width && preset.height ? `${preset.width} x ${preset.height}` : 'Ratio crop';
        button.append(top, name, dims);
        button.addEventListener('click', () => {
          applyPreset(preset.id);
        });
        fragment.appendChild(button);
      }

      presetListEl.replaceChildren(fragment);
    };

    const renderSessionList = () => {
      sessionListEl.replaceChildren();
      if (!savedCrops.length) {
        const empty = document.createElement('p');
        empty.className = 'muted small';
        empty.textContent = 'No saved crops yet. Save the current crop to build a multi-export session.';
        sessionListEl.appendChild(empty);
        return;
      }

      const fragment = document.createDocumentFragment();
      for (const item of savedCrops) {
        const row = document.createElement('div');
        row.className = 'rc-session-row';
        const meta = document.createElement('div');
        const title = document.createElement('strong');
        title.textContent = item.name;
        const detail = document.createElement('span');
        const dims = outputDimensionsFor(item.snapshot);
        detail.textContent = `${Math.round(item.snapshot.crop.width)} x ${Math.round(item.snapshot.crop.height)} crop -> ${dims.width} x ${dims.height} ${OUTPUT_FORMATS[item.snapshot.format]?.label || 'JPEG'}`;
        meta.append(title, detail);

        const actions = document.createElement('div');
        actions.className = 'rc-session-actions';
        const load = document.createElement('button');
        load.type = 'button';
        load.className = 'btn btn-secondary';
        load.textContent = 'Load';
        load.disabled = exporting;
        load.addEventListener('click', () => applySnapshot(item.snapshot, true));
        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-secondary';
        remove.textContent = 'Remove';
        remove.disabled = exporting;
        remove.addEventListener('click', () => {
          savedCrops = savedCrops.filter(candidate => candidate.id !== item.id);
          render();
        });
        actions.append(load, remove);
        row.append(meta, actions);
        fragment.appendChild(row);
      }
      sessionListEl.appendChild(fragment);
    };

    const updateSummary = () => {
      const preset = currentPreset();
      const output = outputDimensionsFor();
      const crop = state.crop;
      selectedEl.textContent = sourceFile?.name || 'None';
      originalSizeEl.textContent = sourceImage ? `${sourceImage.width} x ${sourceImage.height} · ${formatBytes(sourceFile.size)}` : 'No image';
      cropSizeEl.textContent = sourceImage ? `${Math.round(crop.width)} x ${Math.round(crop.height)}` : '-';
      outputSizeEl.textContent = sourceImage ? `${output.width} x ${output.height}` : '-';
      ratioLabelEl.textContent = state.lockRatio ? ratioLabelFor(preset, state.customW, state.customH) : 'Freeform';
      sessionCountEl.textContent = String(savedCrops.length);
      viewZoomVal.textContent = `${Math.round(state.viewZoom * 100)}%`;
    };

    const updateWarning = () => {
      const messages = [];
      const output = outputDimensionsFor();
      if (output.note) messages.push(output.note);
      if (tooBigToExport(output)) {
        messages.push('This size is more than this browser can make. Choose smaller exact dimensions.');
      }
      if (state.resolutionMode === 'exact' && sourceImage) {
        const cropRatio = state.crop.width / state.crop.height;
        const outputRatio = output.width / output.height;
        if (Math.abs(Math.log(cropRatio / outputRatio)) > 0.02) {
          messages.push('Exact dimensions do not match the crop ratio, so the export will be resized to that exact shape.');
        }
      }
      warningEl.textContent = messages.join(' ');
      warningEl.classList.toggle('hidden', !messages.length);
    };

    const render = () => {
      renderQueued = false;
      applyControlsToState();
      syncControlsFromState();
      constrainCrop();
      emptyEl.classList.toggle('hidden', Boolean(sourceImage));
      stageEl.classList.toggle('hidden', !sourceImage);
      renderPresetList();
      renderSessionList();
      updateSummary();
      updateWarning();
      setControlsEnabled();
      drawStage();
      if (!sourceImage) announce('Select an image to begin. Files stay on this device.');
    };

    const scheduleRender = () => {
      if (renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(render);
    };

    const applyPreset = (id, push = true) => {
      const preset = presetById(id);
      state.presetId = preset.id;
      if (preset.ratio) {
        state.ratio = preset.ratio;
        state.lockRatio = true;
        lockRatioEl.checked = true;
      } else {
        state.ratio = null;
        state.lockRatio = false;
        lockRatioEl.checked = false;
      }
      if (preset.width && preset.height) {
        state.exactW = preset.width;
        state.exactH = preset.height;
        exactWEl.value = String(state.exactW);
        exactHEl.value = String(state.exactH);
      }
      if (sourceImage) {
        fitCropToRatio(currentRatio(), true);
        if (push) pushHistory();
      }
      render();
    };

    const applyCustomRatio = () => {
      const width = Number(customWEl.value);
      const height = Number(customHEl.value);
      if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) {
        UI.showError('Aspect ratio must contain positive values.');
        announce('Aspect ratio must contain positive values.');
        return;
      }
      state.customW = width;
      state.customH = height;
      state.presetId = 'custom';
      state.ratio = width / height;
      state.lockRatio = true;
      lockRatioEl.checked = true;
      if (sourceImage) fitCropToRatio(state.ratio, true);
      pushHistory();
      render();
    };

    const rotateBy = (degrees) => {
      if (!sourceImage) return;
      const oldSize = transformedSizeFor();
      const centerX = (state.crop.x + state.crop.width / 2) / oldSize.width;
      const centerY = (state.crop.y + state.crop.height / 2) / oldSize.height;
      state.rotation = (state.rotation + degrees + 360) % 360;
      const newSize = transformedSizeFor();
      state.crop.x = (centerX * newSize.width) - (state.crop.width / 2);
      state.crop.y = (centerY * newSize.height) - (state.crop.height / 2);
      constrainCrop();
      resetView();
      pushHistory();
      render();
    };

    const resetCrop = () => {
      if (!sourceImage) return;
      fitCropToRatio(currentRatio(), false);
      resetView();
      pushHistory();
      render();
    };

    const resizeCrop = (handle, pointer) => {
      const start = interaction.startCrop;
      const ratio = currentRatio();
      const right = start.x + start.width;
      const bottom = start.y + start.height;
      let next = { ...start };

      if (!ratio) {
        if (handle.includes('w')) {
          next.x = pointer.x;
          next.width = right - pointer.x;
        }
        if (handle.includes('e')) next.width = pointer.x - start.x;
        if (handle.includes('n')) {
          next.y = pointer.y;
          next.height = bottom - pointer.y;
        }
        if (handle.includes('s')) next.height = pointer.y - start.y;
      } else if (['n', 's'].includes(handle)) {
        const anchorY = handle === 'n' ? bottom : start.y;
        const height = Math.max(MIN_CROP_SIZE, Math.abs(pointer.y - anchorY));
        const width = height * ratio;
        next = {
          x: start.x + (start.width - width) / 2,
          y: handle === 'n' ? anchorY - height : anchorY,
          width,
          height,
        };
      } else if (['e', 'w'].includes(handle)) {
        const anchorX = handle === 'w' ? right : start.x;
        const width = Math.max(MIN_CROP_SIZE, Math.abs(pointer.x - anchorX));
        const height = width / ratio;
        next = {
          x: handle === 'w' ? anchorX - width : anchorX,
          y: start.y + (start.height - height) / 2,
          width,
          height,
        };
      } else {
        const anchorX = handle.includes('w') ? right : start.x;
        const anchorY = handle.includes('n') ? bottom : start.y;
        let width = Math.max(MIN_CROP_SIZE, Math.abs(pointer.x - anchorX));
        let height = Math.max(MIN_CROP_SIZE, Math.abs(pointer.y - anchorY));
        if (width / height > ratio) height = width / ratio;
        else width = height * ratio;
        next = {
          x: handle.includes('w') ? anchorX - width : anchorX,
          y: handle.includes('n') ? anchorY - height : anchorY,
          width,
          height,
        };
      }

      if (next.width < MIN_CROP_SIZE) {
        next.x = start.x;
        next.width = MIN_CROP_SIZE;
      }
      if (next.height < MIN_CROP_SIZE) {
        next.y = start.y;
        next.height = MIN_CROP_SIZE;
      }
      state.crop = next;
      constrainCrop();
    };

    const beginPointer = (event) => {
      if (!sourceImage) return;
      if (event.touches?.length === 2) {
        const a = event.touches[0];
        const b = event.touches[1];
        interaction = {
          type: 'pinch',
          distance: Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY),
          zoom: state.viewZoom,
        };
        return;
      }

      const canvasPt = canvasPoint(event);
      const cropPt = canvasToCropSpace(event);
      const hit = hitTest(canvasPt);
      const shouldPan = state.interactionMode === 'pan' || (!hit && event.altKey);
      interaction = {
        type: shouldPan ? 'pan' : (hit === 'move' ? 'move' : hit ? 'resize' : 'pan'),
        handle: hit,
        startPoint: cropPt,
        startCanvasPoint: canvasPt,
        startCrop: { ...state.crop },
        startPanX: state.viewPanX,
        startPanY: state.viewPanY,
        startSnapshot: JSON.stringify(snapshot()),
      };
    };

    const movePointer = (event) => {
      if (!interaction || !sourceImage) return;
      if (interaction.type === 'pinch' && event.touches?.length === 2) {
        event.preventDefault();
        const a = event.touches[0];
        const b = event.touches[1];
        const distance = Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
        state.viewZoom = clamp(interaction.zoom * (distance / interaction.distance), 0.5, 4);
        viewZoomEl.value = String(state.viewZoom);
        scheduleRender();
        return;
      }
      event.preventDefault();
      const cropPt = canvasToCropSpace(event);
      const canvasPt = canvasPoint(event);

      if (interaction.type === 'move') {
        state.crop.x = interaction.startCrop.x + cropPt.x - interaction.startPoint.x;
        state.crop.y = interaction.startCrop.y + cropPt.y - interaction.startPoint.y;
        constrainCrop();
      } else if (interaction.type === 'resize') {
        resizeCrop(interaction.handle, cropPt);
      } else if (interaction.type === 'pan') {
        state.viewPanX = interaction.startPanX + canvasPt.x - interaction.startCanvasPoint.x;
        state.viewPanY = interaction.startPanY + canvasPt.y - interaction.startCanvasPoint.y;
      }
      scheduleRender();
    };

    const endPointer = () => {
      if (!interaction) return;
      const before = interaction.startSnapshot;
      interaction = null;
      if (before !== JSON.stringify(snapshot())) pushHistory();
    };

    const keyControl = (event) => {
      if (!sourceImage) return;
      const step = event.altKey ? 1 : 8;
      let handled = true;
      if (event.key === 'ArrowLeft') {
        if (event.shiftKey) state.crop.width = Math.max(MIN_CROP_SIZE, state.crop.width - step);
        else state.crop.x -= step;
      } else if (event.key === 'ArrowRight') {
        if (event.shiftKey) state.crop.width += step;
        else state.crop.x += step;
      } else if (event.key === 'ArrowUp') {
        if (event.shiftKey) state.crop.height = Math.max(MIN_CROP_SIZE, state.crop.height - step);
        else state.crop.y -= step;
      } else if (event.key === 'ArrowDown') {
        if (event.shiftKey) state.crop.height += step;
        else state.crop.y += step;
      } else if (event.key === '+' || event.key === '=') {
        state.viewZoom = clamp(state.viewZoom + 0.05, 0.5, 4);
      } else if (event.key === '-') {
        state.viewZoom = clamp(state.viewZoom - 0.05, 0.5, 4);
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'z') {
        event.preventDefault();
        undo();
        return;
      } else if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'y') {
        event.preventDefault();
        redo();
        return;
      } else {
        handled = false;
      }
      if (!handled) return;
      event.preventDefault();
      constrainCrop();
      viewZoomEl.value = String(state.viewZoom);
      pushHistory();
      render();
    };

    const undo = () => {
      if (historyIndex <= 0) return;
      historyIndex--;
      applySnapshot(history[historyIndex], false);
    };

    const redo = () => {
      if (historyIndex >= history.length - 1) return;
      historyIndex++;
      applySnapshot(history[historyIndex], false);
    };

    const loadSource = async (file) => {
      const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
      if (!inspection.ok) throw new Error(inspection.error);
      if (!SUPPORTED_INPUT_FORMATS.has(inspection.format)) {
        throw new Error('This image format is not supported.');
      }
      const loaded = await FileHelper.loadImage(file);
      if (!loaded.width || !loaded.height) {
        if (typeof loaded.close === 'function') loaded.close();
        throw new Error('The selected image appears corrupted.');
      }
      const tooMany = FileHelper.tooManyPixels(loaded.width, loaded.height, MAX_SOURCE_AREA);
      if (tooMany) {
        if (typeof loaded.close === 'function') loaded.close();
        throw new Error(tooMany);
      }
      if (typeof sourceImage?.close === 'function') sourceImage.close();
      sourceImage = loaded;
      sourceFile = file;
      sourceName = safeBaseName(file.name);
      sourceFormat = inspection.format;
      savedCrops = [];
      history = [];
      historyIndex = -1;
      state.rotation = 0;
      state.flipH = false;
      state.flipV = false;
      resetView();
      if (state.presetId === 'custom') {
        fitCropToRatio(state.ratio, false);
      } else {
        applyPreset(state.presetId, false);
      }
      pushHistory();
      announce(`${file.name} loaded locally. Drag or resize the crop frame.`);
    };

    const handleFiles = async (files) => {
      const file = Array.from(files || [])[0];
      upload.value = '';
      if (!file) return;
      try {
        await loadSource(file);
        render();
      } catch (error) {
        console.warn(error);
        UI.showError(error.message || 'The selected image appears corrupted.');
        announce(error.message || 'The selected image appears corrupted.');
      }
    };

    const renderExport = async (snap) => {
      const output = outputDimensionsFor(snap);
      if (tooBigToExport(output)) {
        throw new Error('This size is more than this browser can make. Choose smaller exact dimensions.');
      }
      exportCanvas.width = output.width;
      exportCanvas.height = output.height;
      exportCtx.clearRect(0, 0, output.width, output.height);
      if (snap.format === 'image/jpeg') {
        exportCtx.fillStyle = '#ffffff';
        exportCtx.fillRect(0, 0, output.width, output.height);
      }

      const size = transformedSizeFor(snap);
      const scaleX = output.width / snap.crop.width;
      const scaleY = output.height / snap.crop.height;
      drawTransformedImage(
        exportCtx,
        -snap.crop.x * scaleX,
        -snap.crop.y * scaleY,
        size.width * scaleX,
        size.height * scaleY,
        snap,
      );

      const quality = QUALITY_PRESETS[snap.qualityMode]?.value || QUALITY_PRESETS.high.value;
      return toBlob(exportCanvas, snap.format, quality);
    };

    const exportCurrent = async () => {
      if (!sourceImage) {
        UI.showError('Select an image first.');
        return;
      }
      try {
        exporting = true;
        UI.setLoading(btnExportCurrent, true, 'Export Current');
        render();
        const snap = snapshot();
        const blob = await renderExport(snap);
        const preset = presetById(snap.presetId);
        const ext = OUTPUT_FORMATS[snap.format]?.ext || 'jpg';
        FileHelper.downloadBlob(`${sourceName}-${preset.filename || 'crop'}.${ext}`, blob);
        announce('Cropped image exported locally.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to generate cropped image.');
        announce(error.message || 'Unable to generate cropped image.');
      } finally {
        exporting = false;
        UI.setLoading(btnExportCurrent, false, 'Export Current');
        resetCanvas(exportCanvas, exportCtx);
        render();
      }
    };

    const saveCrop = () => {
      if (!sourceImage) return;
      const snap = snapshot();
      const preset = presetById(snap.presetId);
      const count = savedCrops.length + 1;
      savedCrops.push({
        id: makeId(),
        name: `${preset.name} ${count}`,
        snapshot: snap,
      });
      announce(`${preset.name} saved to this session.`);
      render();
    };

    const exportSession = async () => {
      if (!sourceImage) {
        UI.showError('Select an image first.');
        return;
      }
      if (!savedCrops.length) {
        UI.showError('Save at least one crop first.');
        return;
      }
      try {
        exporting = true;
        UI.setLoading(btnExportSession, true, 'Export Session ZIP');
        render();
        const entries = [];
        for (const [index, item] of savedCrops.entries()) {
          const blob = await renderExport(item.snapshot);
          const ext = OUTPUT_FORMATS[item.snapshot.format]?.ext || 'jpg';
          const name = `${sourceName}-${safeBaseName(item.name)}-${String(index + 1).padStart(2, '0')}.${ext}`;
          entries.push({ name, blob });
          await new Promise(resolve => setTimeout(resolve, 0));
        }
        await FileHelper.downloadZip(`${sourceName}-crops.zip`, entries);
        announce(`${entries.length} crops exported as a local ZIP.`);
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to generate cropped image.');
        announce(error.message || 'Unable to generate cropped image.');
      } finally {
        exporting = false;
        UI.setLoading(btnExportSession, false, 'Export Session ZIP');
        resetCanvas(exportCanvas, exportCtx);
        render();
      }
    };

    const checkFormatSupport = async (mime) => {
      try {
        const test = document.createElement('canvas');
        test.width = 2;
        test.height = 2;
        const blob = await toBlob(test, mime, 0.86);
        return blob.type === mime;
      } catch {
        return false;
      }
    };

    const updateFormatSupport = async () => {
      const results = await Promise.all(Object.keys(OUTPUT_FORMATS).map(async mime => [mime, await checkFormatSupport(mime)]));
      if (!active) return;
      for (const [mime, supported] of results) formatSupport.set(mime, supported);
      for (const option of formatEl.options) {
        const supported = formatSupport.get(option.value) !== false;
        option.disabled = !supported;
        option.textContent = `${OUTPUT_FORMATS[option.value]?.label || option.value}${supported ? '' : ' (unsupported)'}`;
      }
      if (formatEl.selectedOptions[0]?.disabled) {
        formatEl.value = 'image/jpeg';
        state.format = 'image/jpeg';
      }
      render();
    };

    on(upload, 'change', event => handleFiles(event.target.files));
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
      handleFiles(event.dataTransfer?.files);
    });
    on(document, 'paste', (event) => {
      const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
      if (files.length && root.isConnected) {
        event.preventDefault();
        handleFiles(files);
      }
    });
    on(searchEl, 'input', renderPresetList);
    on(btnApplyCustom, 'click', applyCustomRatio);
    on(lockRatioEl, 'change', () => {
      if (state.presetId === 'freeform') return;
      applyControlsToState();
      if (state.lockRatio && sourceImage) fitCropToRatio(state.ratio, true);
      pushHistory();
      render();
    });
    for (const control of [
      interactionModeEl,
      viewZoomEl,
      overlayThirdsEl,
      overlayCenterEl,
      overlayGoldenEl,
      overlaySafeEl,
      formatEl,
      qualityEl,
      resolutionModeEl,
      exactWEl,
      exactHEl,
    ]) {
      on(control, 'input', scheduleRender);
      on(control, 'change', scheduleRender);
    }
    on(btnRotate90, 'click', () => rotateBy(90));
    on(btnRotate180, 'click', () => rotateBy(180));
    on(btnRotate270, 'click', () => rotateBy(270));
    on(btnFlipH, 'click', () => {
      state.flipH = !state.flipH;
      pushHistory();
      render();
    });
    on(btnFlipV, 'click', () => {
      state.flipV = !state.flipV;
      pushHistory();
      render();
    });
    on(btnReset, 'click', resetCrop);
    on(btnUndo, 'click', undo);
    on(btnRedo, 'click', redo);
    on(btnSaveCrop, 'click', saveCrop);
    on(btnExportCurrent, 'click', exportCurrent);
    on(btnExportSession, 'click', exportSession);
    on(stageCanvas, 'mousedown', (event) => {
      event.preventDefault();
      beginPointer(event);
    });
    on(window, 'mousemove', movePointer);
    on(window, 'mouseup', endPointer);
    on(stageCanvas, 'touchstart', (event) => {
      if (!sourceImage) return;
      event.preventDefault();
      beginPointer(event);
    }, { passive: false });
    on(stageCanvas, 'touchmove', movePointer, { passive: false });
    on(window, 'touchend', endPointer);
    on(window, 'touchcancel', endPointer);
    on(stageCanvas, 'keydown', keyControl);
    on(window, 'resize', scheduleRender);

    syncControlsFromState();
    updateFormatSupport();
    render();

    destroyRatioCropper = () => {
      if (!active) return;
      active = false;
      cleanupFns.splice(0).forEach(cleanup => cleanup());
      if (typeof sourceImage?.close === 'function') sourceImage.close();
      sourceImage = null;
      resetCanvas(exportCanvas, exportCtx);
      resetCanvas(stageCanvas, stageCtx);
    };
  },

  destroy() {
    destroyRatioCropper();
    destroyRatioCropper = () => {};
  },
};
