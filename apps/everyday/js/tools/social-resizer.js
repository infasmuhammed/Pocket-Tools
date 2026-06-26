import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_IMAGE_MB = 500;
const MAX_CANVAS_AREA = 20_000_000;
const PREVIEW_WIDTH = 280;
const OUTPUT_FORMATS = {
  'image/jpeg': { ext: 'jpg', label: 'JPEG' },
  'image/png': { ext: 'png', label: 'PNG' },
  'image/webp': { ext: 'webp', label: 'WebP' },
};
const SUPPORTED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic']);

const PRESETS = [
  { id: 'instagram-post', platform: 'Instagram', name: 'Post Square', width: 1080, height: 1080, filename: 'instagram-post', safe: { x: 86, y: 86, width: 908, height: 908, label: 'Center-safe area' } },
  { id: 'instagram-portrait-post', platform: 'Instagram', name: 'Portrait Post', width: 1080, height: 1350, filename: 'instagram-portrait-post', safe: { x: 86, y: 120, width: 908, height: 1110, label: 'Feed text-safe area' } },
  { id: 'instagram-story', platform: 'Instagram', name: 'Story', width: 1080, height: 1920, filename: 'instagram-story', safe: { x: 86, y: 250, width: 908, height: 1420, label: 'Story UI-safe area' } },
  { id: 'instagram-reel-cover', platform: 'Instagram', name: 'Reel Cover', width: 1080, height: 1920, filename: 'instagram-reel-cover', safe: { x: 86, y: 250, width: 908, height: 1420, label: 'Reel cover-safe area' } },
  { id: 'instagram-profile-picture', platform: 'Instagram', name: 'Profile Picture', width: 320, height: 320, filename: 'instagram-profile-picture', safe: { x: 32, y: 32, width: 256, height: 256, label: 'Circle crop-safe area' } },
  { id: 'facebook-cover-photo', platform: 'Facebook', name: 'Cover Photo', width: 851, height: 315, filename: 'facebook-cover', safe: { x: 90, y: 0, width: 671, height: 315, label: 'Mobile-visible area' } },
  { id: 'facebook-post-image', platform: 'Facebook', name: 'Post Image', width: 1200, height: 630, filename: 'facebook-post', safe: { x: 96, y: 50, width: 1008, height: 530, label: 'Feed-safe area' } },
  { id: 'facebook-profile-picture', platform: 'Facebook', name: 'Profile Picture', width: 320, height: 320, filename: 'facebook-profile-picture', safe: { x: 32, y: 32, width: 256, height: 256, label: 'Circle crop-safe area' } },
  { id: 'linkedin-profile-banner', platform: 'LinkedIn', name: 'Profile Banner', width: 1584, height: 396, filename: 'linkedin-banner', safe: { x: 260, y: 40, width: 1100, height: 316, label: 'Text-safe banner area' } },
  { id: 'linkedin-company-banner', platform: 'LinkedIn', name: 'Company Banner', width: 1128, height: 191, filename: 'linkedin-company-banner', safe: { x: 170, y: 24, width: 788, height: 143, label: 'Center-safe area' } },
  { id: 'linkedin-post-image', platform: 'LinkedIn', name: 'Post Image', width: 1200, height: 627, filename: 'linkedin-post', safe: { x: 96, y: 50, width: 1008, height: 527, label: 'Feed-safe area' } },
  { id: 'x-header', platform: 'X / Twitter', name: 'Header', width: 1500, height: 500, filename: 'x-header', safe: { x: 320, y: 90, width: 860, height: 320, label: 'Profile-overlay-safe area' } },
  { id: 'x-post-image', platform: 'X / Twitter', name: 'Post Image', width: 1600, height: 900, filename: 'x-post', safe: { x: 128, y: 72, width: 1344, height: 756, label: 'Timeline-safe area' } },
  { id: 'youtube-thumbnail', platform: 'YouTube', name: 'Thumbnail', width: 1280, height: 720, filename: 'youtube-thumbnail', safe: { x: 102, y: 58, width: 1076, height: 604, label: 'Thumbnail text-safe area' } },
  { id: 'youtube-channel-banner', platform: 'YouTube', name: 'Channel Banner', width: 2560, height: 1440, filename: 'youtube-channel-banner', safe: { x: 507, y: 508, width: 1546, height: 423, label: 'All-devices safe area' } },
  { id: 'whatsapp-profile', platform: 'WhatsApp', name: 'Profile', width: 640, height: 640, filename: 'whatsapp-profile', safe: { x: 64, y: 64, width: 512, height: 512, label: 'Circle crop-safe area' } },
  { id: 'whatsapp-status', platform: 'WhatsApp', name: 'Status', width: 1080, height: 1920, filename: 'whatsapp-status', safe: { x: 86, y: 220, width: 908, height: 1480, label: 'Status UI-safe area' } },
];

const DEFAULT_SELECTED = new Set(['instagram-post', 'instagram-story', 'youtube-thumbnail']);

let cleanupCurrentInstance = null;

function clamp(value, min, max) {
  if (max < min) return (min + max) / 2;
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
  return PRESETS.find(preset => preset.id === id) || PRESETS[0];
}

function aspectDifference(width, height, preset) {
  const sourceRatio = width / height;
  const presetRatio = preset.width / preset.height;
  return Math.abs(Math.log(sourceRatio / presetRatio));
}

function outputName(preset, mime) {
  return `${preset.filename}.${OUTPUT_FORMATS[mime]?.ext || 'jpg'}`;
}

export default {
  init() {
    cleanupCurrentInstance?.();

    const root = document.querySelector('.social-resizer-devskin');
    const upload = document.getElementById('sr-upload');
    const dropZone = document.getElementById('sr-drop-zone');
    const searchEl = document.getElementById('sr-search');
    const platformEl = document.getElementById('sr-platform');
    const presetListEl = document.getElementById('sr-preset-list');
    const activePresetEl = document.getElementById('sr-active-preset');
    const modeEl = document.getElementById('sr-mode');
    const formatEl = document.getElementById('sr-format');
    const qualityEl = document.getElementById('sr-quality');
    const qualityVal = document.getElementById('sr-quality-val');
    const zoomEl = document.getElementById('sr-zoom');
    const zoomVal = document.getElementById('sr-zoom-val');
    const backgroundEl = document.getElementById('sr-background');
    const guidesEl = document.getElementById('sr-guides');
    const btnExport = document.getElementById('sr-export');
    const btnReset = document.getElementById('sr-reset');
    const btnRecommended = document.getElementById('sr-select-recommended');
    const selectedEl = document.getElementById('sr-selected');
    const sourceSizeEl = document.getElementById('sr-source-size');
    const outputCountEl = document.getElementById('sr-output-count');
    const formatLabelEl = document.getElementById('sr-format-label');
    const recommendationsEl = document.getElementById('sr-recommendations');
    const statusEl = document.getElementById('sr-status');
    const warningEl = document.getElementById('sr-warning');
    const emptyEl = document.getElementById('sr-empty');
    const stageEl = document.getElementById('sr-stage');
    const activeCanvas = document.getElementById('sr-active-preview');
    const activeCtx = activeCanvas?.getContext('2d');
    const previewGrid = document.getElementById('sr-preview-grid');
    const exportCanvas = document.getElementById('sr-canvas');
    const exportCtx = exportCanvas?.getContext('2d', { alpha: true });

    if (!root || !activeCtx || !exportCtx) {
      UI.showError('Social Media Resizer is unavailable in this browser.');
      return;
    }

    let active = true;
    let image = null;
    let sourceFile = null;
    let sourceName = 'image';
    let selectedPresets = new Set(DEFAULT_SELECTED);
    let activePresetId = 'instagram-post';
    let exporting = false;
    let dragging = false;
    let dragStart = null;
    let pinchStart = null;
    let renderQueued = false;
    const cleanupFns = [];
    const formatSupport = new Map();
    const state = {
      mode: 'smart',
      format: 'image/jpeg',
      quality: 0.9,
      zoom: 1,
      focalX: 0.5,
      focalY: 0.5,
      background: '#ffffff',
      guides: true,
    };

    const on = (target, type, handler, options) => {
      target.addEventListener(type, handler, options);
      cleanupFns.push(() => target.removeEventListener(type, handler, options));
    };

    const setStatus = (message) => {
      if (active) statusEl.textContent = message;
    };

    const resetExportCanvas = () => {
      exportCanvas.width = 0;
      exportCanvas.height = 0;
      exportCanvas.width = 1;
      exportCanvas.height = 1;
      exportCtx.clearRect(0, 0, 1, 1);
    };

    const releaseImage = () => {
      if (typeof image?.close === 'function') image.close();
      image = null;
      sourceFile = null;
    };

    const selectedPresetObjects = () => PRESETS.filter(preset => selectedPresets.has(preset.id));

    const activePreset = () => {
      if (!selectedPresets.has(activePresetId)) {
        activePresetId = selectedPresetObjects()[0]?.id || PRESETS[0].id;
      }
      return presetById(activePresetId);
    };

    const setControlsEnabled = () => {
      const hasImage = Boolean(image);
      const selectedCount = selectedPresets.size;
      btnExport.disabled = exporting || !hasImage || !selectedCount;
      btnReset.disabled = exporting || !hasImage;
      btnRecommended.disabled = exporting || !hasImage;
      activePresetEl.disabled = exporting || !hasImage || !selectedCount;
      modeEl.disabled = exporting;
      formatEl.disabled = exporting;
      qualityEl.disabled = exporting || state.format === 'image/png';
      zoomEl.disabled = exporting || ['smart', 'stretch'].includes(state.mode);
      backgroundEl.disabled = exporting || state.mode === 'fill';
      guidesEl.disabled = exporting;
    };

    const layoutFor = (preset) => {
      if (!image) return null;
      const sourceW = image.width;
      const sourceH = image.height;
      if (state.mode === 'stretch') {
        return {
          x: 0,
          y: 0,
          drawW: preset.width,
          drawH: preset.height,
          croppedRatio: 0,
          paddingRatio: 0,
          visibilityScore: 100,
          stretch: true,
        };
      }

      if (state.mode === 'smart') {
        const scale = Math.min(preset.width / sourceW, preset.height / sourceH);
        const drawW = sourceW * scale;
        const drawH = sourceH * scale;
        const paddingRatio = 1 - ((drawW * drawH) / (preset.width * preset.height));
        return {
          x: (preset.width - drawW) / 2,
          y: (preset.height - drawH) / 2,
          drawW,
          drawH,
          croppedRatio: 0,
          paddingRatio,
          visibilityScore: 100,
          stretch: false,
        };
      }

      const scale = Math.max(preset.width / sourceW, preset.height / sourceH) * state.zoom;
      const drawW = sourceW * scale;
      const drawH = sourceH * scale;
      const minX = Math.min(0, preset.width - drawW);
      const minY = Math.min(0, preset.height - drawH);
      const x = drawW <= preset.width
        ? (preset.width - drawW) / 2
        : clamp((preset.width / 2) - (state.focalX * drawW), minX, 0);
      const y = drawH <= preset.height
        ? (preset.height - drawH) / 2
        : clamp((preset.height / 2) - (state.focalY * drawH), minY, 0);
      const visibleW = Math.min(sourceW, preset.width / scale);
      const visibleH = Math.min(sourceH, preset.height / scale);
      const visibleRatio = (visibleW * visibleH) / (sourceW * sourceH);
      const croppedRatio = clamp(1 - visibleRatio, 0, 1);
      return {
        x,
        y,
        drawW,
        drawH,
        croppedRatio,
        paddingRatio: 0,
        visibilityScore: Math.round((1 - croppedRatio) * 100),
        stretch: false,
      };
    };

    const drawSafeGuide = (ctx, preset, scaleX, scaleY) => {
      if (!state.guides || !preset.safe) return;
      const safe = preset.safe;
      const x = safe.x * scaleX;
      const y = safe.y * scaleY;
      const width = safe.width * scaleX;
      const height = safe.height * scaleY;
      ctx.save();
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.strokeStyle = 'rgba(255, 230, 190, 0.92)';
      ctx.lineWidth = Math.max(1, 2 * Math.min(scaleX, scaleY));
      ctx.setLineDash([8 * scaleX, 6 * scaleX]);
      ctx.fillRect(x, y, width, height);
      ctx.strokeRect(x, y, width, height);
      ctx.setLineDash([]);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.62)';
      ctx.fillRect(x + 8, y + 8, Math.min(width - 16, 220), 24);
      ctx.fillStyle = '#fff2df';
      ctx.font = `${Math.max(11, 13 * Math.min(scaleX, scaleY))}px sans-serif`;
      ctx.fillText(safe.label, x + 14, y + 25);
      ctx.restore();
    };

    const drawOutput = (ctx, preset, width, height, guides = false) => {
      const layout = layoutFor(preset);
      if (!layout || !image) return;
      const scaleX = width / preset.width;
      const scaleY = height / preset.height;
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = state.background || '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(
        image,
        layout.x * scaleX,
        layout.y * scaleY,
        layout.drawW * scaleX,
        layout.drawH * scaleY,
      );
      if (guides) drawSafeGuide(ctx, preset, scaleX, scaleY);
      ctx.restore();
    };

    const renderActivePreview = () => {
      if (!image) return;
      const preset = activePreset();
      const previewW = Math.min(PREVIEW_WIDTH * 1.8, preset.width);
      const previewH = Math.max(1, Math.round(previewW * (preset.height / preset.width)));
      activeCanvas.width = Math.round(previewW);
      activeCanvas.height = previewH;
      activeCanvas.style.aspectRatio = `${preset.width} / ${preset.height}`;
      drawOutput(activeCtx, preset, activeCanvas.width, activeCanvas.height, true);
    };

    const renderPreviewGrid = () => {
      previewGrid.replaceChildren();
      if (!image) return;

      const fragment = document.createDocumentFragment();
      for (const preset of selectedPresetObjects()) {
        const card = document.createElement('button');
        card.type = 'button';
        card.className = 'sr-preview-card';
        card.classList.toggle('is-active', preset.id === activePresetId);
        card.setAttribute('aria-label', `Edit ${preset.platform} ${preset.name}`);

        const canvas = document.createElement('canvas');
        const canvasW = Math.min(PREVIEW_WIDTH, preset.width);
        const canvasH = Math.max(1, Math.round(canvasW * (preset.height / preset.width)));
        canvas.width = canvasW;
        canvas.height = canvasH;
        canvas.style.aspectRatio = `${preset.width} / ${preset.height}`;
        drawOutput(canvas.getContext('2d'), preset, canvasW, canvasH, true);

        const meta = document.createElement('span');
        meta.className = 'sr-preview-meta';
        const layout = layoutFor(preset);
        const warning = layout && layout.visibilityScore < 82 ? ` · ${layout.visibilityScore}% visible` : '';
        meta.textContent = `${preset.platform} ${preset.name} · ${preset.width} x ${preset.height}${warning}`;

        card.append(canvas, meta);
        card.addEventListener('click', () => {
          activePresetId = preset.id;
          render();
        });
        fragment.appendChild(card);
      }
      previewGrid.appendChild(fragment);
    };

    const renderPresetList = () => {
      const query = searchEl.value.trim().toLowerCase();
      const platform = platformEl.value;
      const fragment = document.createDocumentFragment();
      const filtered = PRESETS.filter((preset) => {
        const haystack = `${preset.platform} ${preset.name} ${preset.width} ${preset.height}`.toLowerCase();
        return (!platform || preset.platform === platform) && (!query || haystack.includes(query));
      });

      for (const preset of filtered) {
        const label = document.createElement('label');
        label.className = 'sr-preset-option';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.checked = selectedPresets.has(preset.id);
        input.disabled = exporting;
        input.addEventListener('change', () => {
          if (input.checked) selectedPresets.add(preset.id);
          else selectedPresets.delete(preset.id);
          if (!selectedPresets.size) selectedPresets.add(preset.id);
          activePresetId = selectedPresets.has(activePresetId) ? activePresetId : selectedPresetObjects()[0].id;
          render();
        });
        const text = document.createElement('span');
        text.innerHTML = `<strong>${preset.platform}</strong> ${preset.name}<small>${preset.width} x ${preset.height}</small>`;
        label.append(input, text);
        fragment.appendChild(label);
      }

      presetListEl.replaceChildren(fragment);
    };

    const renderActiveSelect = () => {
      const selected = selectedPresetObjects();
      activePresetEl.replaceChildren();
      for (const preset of selected) {
        const option = document.createElement('option');
        option.value = preset.id;
        option.textContent = `${preset.platform} ${preset.name} - ${preset.width} x ${preset.height}`;
        activePresetEl.appendChild(option);
      }
      activePresetEl.value = activePreset().id;
    };

    const renderRecommendations = () => {
      recommendationsEl.replaceChildren();
      if (!image) {
        recommendationsEl.textContent = 'Choose an image to see local platform recommendations.';
        return;
      }

      const ranked = [...PRESETS]
        .map(preset => ({ preset, diff: aspectDifference(image.width, image.height, preset) }))
        .sort((a, b) => a.diff - b.diff)
        .slice(0, 4);
      for (const item of ranked) {
        const chip = document.createElement('button');
        chip.type = 'button';
        chip.className = 'btn btn-secondary sr-recommendation';
        chip.textContent = `${item.preset.platform} ${item.preset.name}`;
        chip.disabled = exporting;
        chip.addEventListener('click', () => {
          selectedPresets.add(item.preset.id);
          activePresetId = item.preset.id;
          render();
        });
        recommendationsEl.appendChild(chip);
      }
    };

    const updateWarning = () => {
      const messages = [];
      if (state.mode === 'stretch') messages.push('Stretch mode changes the original aspect ratio and may distort the image.');
      if (image) {
        const risky = selectedPresetObjects()
          .map(preset => ({ preset, layout: layoutFor(preset) }))
          .filter(item => item.layout && item.layout.visibilityScore < 82);
        if (risky.length) {
          messages.push(`${risky.length} selected output${risky.length === 1 ? '' : 's'} may crop important image regions. Use Smart Fit or adjust Manual Crop.`);
        }
      }
      warningEl.textContent = messages.join(' ');
      warningEl.classList.toggle('hidden', !messages.length);
    };

    const render = () => {
      renderQueued = false;
      state.mode = modeEl.value;
      state.format = formatEl.value;
      state.quality = Number(qualityEl.value);
      state.background = backgroundEl.value || '#ffffff';
      state.guides = guidesEl.checked;
      if (['smart', 'stretch'].includes(state.mode)) {
        state.zoom = 1;
        zoomEl.value = '1';
      } else {
        state.zoom = Number(zoomEl.value);
      }
      qualityVal.textContent = `${Math.round(state.quality * 100)}%`;
      zoomVal.textContent = `${Math.round(state.zoom * 100)}%`;

      const selected = selectedPresetObjects();
      selectedEl.textContent = sourceFile?.name || 'None';
      sourceSizeEl.textContent = image ? `${image.width} x ${image.height} · ${formatBytes(sourceFile.size)}` : 'No image';
      outputCountEl.textContent = String(selected.length);
      formatLabelEl.textContent = OUTPUT_FORMATS[state.format]?.label || 'JPEG';
      emptyEl.classList.toggle('hidden', Boolean(image));
      stageEl.classList.toggle('hidden', !image);

      renderPresetList();
      renderActiveSelect();
      setControlsEnabled();
      renderRecommendations();
      updateWarning();

      if (image) {
        renderActivePreview();
        renderPreviewGrid();
        setStatus(`${selected.length} output${selected.length === 1 ? '' : 's'} selected. Guides are preview-only and excluded from export.`);
      } else {
        previewGrid.replaceChildren();
        setStatus('Choose an image to begin. Everything runs locally.');
      }
    };

    const scheduleRender = () => {
      if (renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(render);
    };

    const checkFormatSupport = async (mime) => {
      try {
        const test = document.createElement('canvas');
        test.width = 2;
        test.height = 2;
        const blob = await new Promise(resolve => test.toBlob(resolve, mime, 0.88));
        return Boolean(blob && blob.type === mime);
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
      if (formatEl.selectedOptions[0]?.disabled) formatEl.value = 'image/jpeg';
      render();
    };

    const centerCrop = () => {
      state.focalX = 0.5;
      state.focalY = 0.5;
      if (['smart', 'stretch'].includes(modeEl.value)) zoomEl.value = '1';
      else zoomEl.value = '1';
      render();
    };

    const selectRecommended = () => {
      if (!image) return;
      selectedPresets = new Set([...PRESETS]
        .map(preset => ({ preset, diff: aspectDifference(image.width, image.height, preset) }))
        .sort((a, b) => a.diff - b.diff)
        .slice(0, 3)
        .map(item => item.preset.id));
      activePresetId = selectedPresetObjects()[0].id;
      render();
    };

    const loadSource = async (file) => {
      const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
      if (!inspection.ok) {
        UI.showError('This image format is not supported.');
        return;
      }
      if (!SUPPORTED_INPUT_FORMATS.has(inspection.format)) {
        UI.showError('This image format is not supported.');
        return;
      }

      try {
        const loaded = await FileHelper.loadImage(file);
        if (loaded.width * loaded.height > MAX_CANVAS_AREA) {
          if (typeof loaded.close === 'function') loaded.close();
          UI.showError('Image exceeds available browser memory.');
          return;
        }
        releaseImage();
        image = loaded;
        sourceFile = file;
        sourceName = safeBaseName(file.name);
        state.focalX = 0.5;
        state.focalY = 0.5;
        zoomEl.value = '1';
        activePresetId = selectedPresetObjects()[0]?.id || 'instagram-post';
        render();
        setStatus(`${file.name} loaded locally. Recommended presets are ready.`);
      } catch (error) {
        console.error(error);
        UI.showError('The selected image appears corrupted.');
      } finally {
        upload.value = '';
      }
    };

    const fileFromInput = (files) => Array.from(files || []).find(file => file instanceof File) || null;

    const handleFiles = (files) => {
      const file = fileFromInput(files);
      if (!file) {
        upload.value = '';
        UI.showError('Select an image to begin.');
        return;
      }
      loadSource(file);
    };

    const canvasPoint = (event) => {
      const rect = activeCanvas.getBoundingClientRect();
      const source = event.touches ? event.touches[0] : event;
      const preset = activePreset();
      return {
        x: (source.clientX - rect.left) * (preset.width / rect.width),
        y: (source.clientY - rect.top) * (preset.height / rect.height),
      };
    };

    const moveFocalBy = (dx, dy) => {
      const preset = activePreset();
      const layout = layoutFor(preset);
      if (!layout || ['smart', 'stretch'].includes(state.mode)) return;
      const minX = Math.min(0, preset.width - layout.drawW);
      const minY = Math.min(0, preset.height - layout.drawH);
      const nextX = clamp(layout.x + dx, minX, 0);
      const nextY = clamp(layout.y + dy, minY, 0);
      state.focalX = clamp((preset.width / 2 - nextX) / layout.drawW, 0, 1);
      state.focalY = clamp((preset.height / 2 - nextY) / layout.drawH, 0, 1);
      render();
    };

    const startDrag = (event) => {
      if (!image || ['smart', 'stretch'].includes(state.mode)) return;
      event.preventDefault();
      dragging = true;
      dragStart = canvasPoint(event);
    };

    const moveDrag = (event) => {
      if (!dragging || !image) return;
      event.preventDefault();
      const point = canvasPoint(event);
      moveFocalBy(point.x - dragStart.x, point.y - dragStart.y);
      dragStart = point;
    };

    const stopDrag = () => {
      dragging = false;
      dragStart = null;
      pinchStart = null;
    };

    const distance = (touches) => {
      const [a, b] = touches;
      return Math.hypot(a.clientX - b.clientX, a.clientY - b.clientY);
    };

    const touchStart = (event) => {
      if (!image) return;
      if (event.touches.length === 2 && !['smart', 'stretch'].includes(state.mode)) {
        event.preventDefault();
        pinchStart = { distance: distance(event.touches), zoom: Number(zoomEl.value) };
        return;
      }
      startDrag(event);
    };

    const touchMove = (event) => {
      if (!image) return;
      if (event.touches.length === 2 && pinchStart) {
        event.preventDefault();
        const nextZoom = clamp(pinchStart.zoom * (distance(event.touches) / pinchStart.distance), 1, 3);
        zoomEl.value = String(nextZoom);
        render();
        return;
      }
      moveDrag(event);
    };

    const canvasToBlob = (mime) => new Promise((resolve, reject) => {
      exportCanvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Unable to generate export.'));
          return;
        }
        if (blob.type !== mime) {
          reject(new Error(`${OUTPUT_FORMATS[mime]?.label || 'Selected format'} export is unavailable in this browser.`));
          return;
        }
        resolve(blob);
      }, mime, state.format === 'image/png' ? undefined : state.quality);
    });

    const exportSelected = async () => {
      if (!image) {
        UI.showError('Select an image to begin.');
        return;
      }
      const presets = selectedPresetObjects();
      if (!presets.length) {
        UI.showError('Select at least one platform output.');
        return;
      }
      if (formatSupport.get(state.format) === false) {
        UI.showError(`${OUTPUT_FORMATS[state.format]?.label || 'Selected format'} export is unavailable in this browser.`);
        return;
      }

      exporting = true;
      render();
      UI.setLoading(btnExport, true, 'Creating ZIP');
      setStatus(`Generating ${presets.length} export${presets.length === 1 ? '' : 's'} locally...`);
      const entries = [];
      let finalStatus = '';
      try {
        for (const preset of presets) {
          exportCanvas.width = preset.width;
          exportCanvas.height = preset.height;
          drawOutput(exportCtx, preset, preset.width, preset.height, false);
          const blob = await canvasToBlob(state.format);
          entries.push({
            name: outputName(preset, state.format),
            blob,
          });
          await new Promise(resolve => setTimeout(resolve, 0));
        }

        if (entries.length === 1) {
          FileHelper.downloadBlob(entries[0].name, entries[0].blob);
        } else {
          await FileHelper.downloadZip(`${sourceName}-social-exports.zip`, entries);
        }
        UI.showSuccess('Social media exports created locally.');
        finalStatus = 'Exports complete. Safe-area guides were not included in the files.';
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to generate export.');
        finalStatus = 'Unable to generate export.';
      } finally {
        entries.length = 0;
        resetExportCanvas();
        exporting = false;
        UI.setLoading(btnExport, false, 'Export selected');
        render();
        if (finalStatus) setStatus(finalStatus);
      }
    };

    on(upload, 'change', event => handleFiles(event.target.files));
    on(dropZone, 'dragenter', event => {
      event.preventDefault();
      dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = 'copy';
    });
    on(dropZone, 'dragleave', event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    });
    on(dropZone, 'drop', event => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      handleFiles(event.dataTransfer?.files);
    });
    on(document, 'paste', event => {
      const files = Array.from(event.clipboardData?.files || []).filter(file => file.type.startsWith('image/'));
      if (files.length && root.isConnected) {
        event.preventDefault();
        handleFiles(files);
      }
    });
    on(searchEl, 'input', renderPresetList);
    on(platformEl, 'change', renderPresetList);
    on(activePresetEl, 'change', () => {
      activePresetId = activePresetEl.value;
      render();
    });
    for (const control of [modeEl, formatEl, qualityEl, zoomEl, backgroundEl, guidesEl]) {
      on(control, 'input', scheduleRender);
      on(control, 'change', scheduleRender);
    }
    on(btnReset, 'click', centerCrop);
    on(btnRecommended, 'click', selectRecommended);
    on(btnExport, 'click', exportSelected);
    on(activeCanvas, 'mousedown', startDrag);
    on(window, 'mousemove', moveDrag);
    on(window, 'mouseup', stopDrag);
    on(activeCanvas, 'touchstart', touchStart, { passive: false });
    on(activeCanvas, 'touchmove', touchMove, { passive: false });
    on(window, 'touchend', stopDrag);
    on(window, 'touchcancel', stopDrag);

    updateFormatSupport();
    render();

    cleanupCurrentInstance = () => {
      if (!active) return;
      active = false;
      cleanupFns.splice(0).forEach(cleanup => cleanup());
      releaseImage();
      resetExportCanvas();
      cleanupCurrentInstance = null;
    };
  },

  destroy() {
    cleanupCurrentInstance?.();
  },
};
