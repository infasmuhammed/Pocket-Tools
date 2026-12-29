import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_IMAGE_MB = 500;
const MAX_SOURCE_AREA = 80_000_000; // above the 50 megapixel mode of many phones
const MAX_OUTPUT_AREA = 24_000_000;
const PREVIEW_MAX_WIDTH = 640;
const PREVIEW_MAX_HEIGHT = 430;
const SUPPORTED_INPUT_FORMATS = new Set(['jpeg', 'png', 'webp', 'avif', 'heic']);
const OUTPUT_FORMATS = {
  'image/jpeg': { ext: 'jpg', label: 'JPEG' },
  'image/png': { ext: 'png', label: 'PNG' },
  'image/webp': { ext: 'webp', label: 'WebP' },
};

const PRESETS = [
  { id: 'instagram-post', platform: 'Instagram', name: 'Post Square', width: 1080, height: 1080, filename: 'instagram-post', safe: { x: 86, y: 86, width: 908, height: 908 } },
  { id: 'instagram-portrait', platform: 'Instagram', name: 'Portrait Post', width: 1080, height: 1350, filename: 'instagram-portrait', safe: { x: 86, y: 120, width: 908, height: 1110 } },
  { id: 'instagram-story', platform: 'Instagram', name: 'Story / Reel', width: 1080, height: 1920, filename: 'instagram-story', safe: { x: 86, y: 250, width: 908, height: 1420 } },
  { id: 'instagram-profile', platform: 'Instagram', name: 'Profile Picture', width: 320, height: 320, filename: 'instagram-profile', safe: { x: 32, y: 32, width: 256, height: 256 } },
  { id: 'facebook-post', platform: 'Facebook', name: 'Post Image', width: 1200, height: 630, filename: 'facebook-post', safe: { x: 96, y: 50, width: 1008, height: 530 } },
  { id: 'facebook-cover', platform: 'Facebook', name: 'Cover Photo', width: 851, height: 315, filename: 'facebook-cover', safe: { x: 90, y: 0, width: 671, height: 315 } },
  { id: 'facebook-story', platform: 'Facebook', name: 'Story', width: 1080, height: 1920, filename: 'facebook-story', safe: { x: 86, y: 220, width: 908, height: 1480 } },
  { id: 'x-post', platform: 'X', name: 'Post Image', width: 1600, height: 900, filename: 'x-post', safe: { x: 128, y: 72, width: 1344, height: 756 } },
  { id: 'x-header', platform: 'X', name: 'Header', width: 1500, height: 500, filename: 'x-header', safe: { x: 320, y: 90, width: 860, height: 320 } },
  { id: 'linkedin-post', platform: 'LinkedIn', name: 'Post Image', width: 1200, height: 627, filename: 'linkedin-post', safe: { x: 96, y: 50, width: 1008, height: 527 } },
  { id: 'linkedin-banner', platform: 'LinkedIn', name: 'Profile Banner', width: 1584, height: 396, filename: 'linkedin-banner', safe: { x: 260, y: 40, width: 1100, height: 316 } },
  { id: 'youtube-thumbnail', platform: 'YouTube', name: 'Thumbnail', width: 1280, height: 720, filename: 'youtube-thumbnail', safe: { x: 102, y: 58, width: 1076, height: 604 } },
  { id: 'youtube-banner', platform: 'YouTube', name: 'Channel Banner', width: 2560, height: 1440, filename: 'youtube-banner', safe: { x: 507, y: 508, width: 1546, height: 423 } },
  { id: 'tiktok-video', platform: 'TikTok', name: 'Video / Cover', width: 1080, height: 1920, filename: 'tiktok-video', safe: { x: 86, y: 220, width: 908, height: 1480 } },
  { id: 'tiktok-profile', platform: 'TikTok', name: 'Profile Picture', width: 200, height: 200, filename: 'tiktok-profile', safe: { x: 20, y: 20, width: 160, height: 160 } },
  { id: 'pinterest-pin', platform: 'Pinterest', name: 'Pin', width: 1000, height: 1500, filename: 'pinterest-pin', safe: { x: 80, y: 120, width: 840, height: 1260 } },
  { id: 'whatsapp-status', platform: 'WhatsApp', name: 'Status', width: 1080, height: 1920, filename: 'whatsapp-status', safe: { x: 86, y: 220, width: 908, height: 1480 } },
];

let cleanupCurrentInstance = null;

function clamp(value, min, max) {
  const number = Number(value);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

function safeBaseName(name) {
  return String(name || 'image')
    .replace(/\.[^/.]+$/, '')
    .replace(/[<>:"/\\|?*\u0000-\u001f]+/g, '-')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '') || 'image';
}

function presetById(id) {
  return PRESETS.find(preset => preset.id === id) || PRESETS[0];
}

function isTypingTarget(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
}

function filesFromClipboard(data) {
  const files = Array.from(data?.files || []);
  if (files.length) return files;
  return Array.from(data?.items || [])
    .filter(item => item.kind === 'file')
    .map(item => item.getAsFile())
    .filter(Boolean);
}

function optionLabel(preset) {
  return `${preset.platform} ${preset.name} - ${preset.width} x ${preset.height}`;
}

function outputName(sourceName, preset, mime) {
  return `${sourceName}-${preset.filename}.${OUTPUT_FORMATS[mime]?.ext || 'jpg'}`;
}

export default {
  init() {
    cleanupCurrentInstance?.();

    const root = document.querySelector('.social-resizer-tool');
    const upload = document.getElementById('sr-upload');
    const dropZone = document.getElementById('sr-drop-zone');
    const presetEl = document.getElementById('sr-preset');
    const modeInputs = Array.from(document.querySelectorAll('input[name="sr-mode"]'));
    const advancedEl = document.querySelector('.sr-advanced');
    const multiEnabledEl = document.getElementById('sr-multi-enabled');
    const multiListEl = document.getElementById('sr-multi-list');
    const guidesEl = document.getElementById('sr-guides');
    const customEnabledEl = document.getElementById('sr-custom-enabled');
    const customWidthEl = document.getElementById('sr-custom-width');
    const customHeightEl = document.getElementById('sr-custom-height');
    const backgroundEl = document.getElementById('sr-background');
    const formatEl = document.getElementById('sr-format');
    const qualityEl = document.getElementById('sr-quality');
    const qualityValueEl = document.getElementById('sr-quality-value');
    const downloadBtn = document.getElementById('sr-download');
    const clearBtn = document.getElementById('sr-clear');
    const statusEl = document.getElementById('sr-status');
    const sizeLabelEl = document.getElementById('sr-size-label');
    const emptyEl = document.getElementById('sr-empty');
    const previewWrap = document.getElementById('sr-preview-wrap');
    const previewCanvas = document.getElementById('sr-preview');
    const previewCtx = previewCanvas?.getContext('2d', { alpha: true });
    const exportCanvas = document.getElementById('sr-canvas');
    const exportCtx = exportCanvas?.getContext('2d', { alpha: true });

    if (!root || !upload || !dropZone || !presetEl || !previewCtx || !exportCtx) {
      UI.showError('Social Media Resizer is unavailable in this browser.');
      return;
    }

    let active = true;
    let image = null;
    let sourceFile = null;
    let sourceName = 'image';
    let loading = false;
    let exporting = false;
    let renderQueued = false;
    const multiSelected = new Set();
    const formatSupport = new Map();
    const cleanupFns = [];

    const on = (target, type, handler, options) => {
      target?.addEventListener(type, handler, options);
      cleanupFns.push(() => target?.removeEventListener(type, handler, options));
    };

    const setStatus = (message) => {
      if (active && statusEl) statusEl.textContent = message;
    };

    const mode = () => modeInputs.find(input => input.checked)?.value || 'fit';

    const currentPreset = () => {
      if (customEnabledEl.checked) {
        const width = Math.round(clamp(customWidthEl.value, 16, 8192));
        const height = Math.round(clamp(customHeightEl.value, 16, 8192));
        return {
          id: 'custom',
          platform: 'Custom',
          name: 'Size',
          width,
          height,
          filename: `custom-${width}x${height}`,
        };
      }
      return presetById(presetEl.value);
    };

    const outputTooLarge = (preset) => preset.width * preset.height > MAX_OUTPUT_AREA;

    const getExportPresets = () => {
      if (customEnabledEl.checked || !multiEnabledEl.checked) return [currentPreset()];
      const selected = PRESETS.filter(preset => multiSelected.has(preset.id));
      return selected.length ? selected : [presetById(presetEl.value)];
    };

    const layoutFor = (preset, targetWidth = preset.width, targetHeight = preset.height) => {
      if (!image) return null;
      const sourceW = image.width;
      const sourceH = image.height;
      const scale = mode() === 'fill'
        ? Math.max(targetWidth / sourceW, targetHeight / sourceH)
        : Math.min(targetWidth / sourceW, targetHeight / sourceH);
      const drawW = sourceW * scale;
      const drawH = sourceH * scale;
      return {
        x: (targetWidth - drawW) / 2,
        y: (targetHeight - drawH) / 2,
        drawW,
        drawH,
      };
    };

    const drawSafeGuide = (ctx, preset, scaleX, scaleY) => {
      if (!guidesEl.checked || !preset.safe) return;
      const safe = preset.safe;
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 235, 190, 0.94)';
      ctx.fillStyle = 'rgba(255, 255, 255, 0.08)';
      ctx.lineWidth = Math.max(1, Math.min(scaleX, scaleY) * 2);
      ctx.setLineDash([Math.max(4, 8 * scaleX), Math.max(3, 6 * scaleX)]);
      ctx.fillRect(safe.x * scaleX, safe.y * scaleY, safe.width * scaleX, safe.height * scaleY);
      ctx.strokeRect(safe.x * scaleX, safe.y * scaleY, safe.width * scaleX, safe.height * scaleY);
      ctx.restore();
    };

    const drawResized = (ctx, preset, width, height, withGuides = false) => {
      if (!image) return;
      const layout = layoutFor(preset, width, height);
      if (!layout) return;
      ctx.save();
      ctx.clearRect(0, 0, width, height);
      ctx.fillStyle = backgroundEl.value || '#ffffff';
      ctx.fillRect(0, 0, width, height);
      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(image, layout.x, layout.y, layout.drawW, layout.drawH);
      if (withGuides) drawSafeGuide(ctx, preset, width / preset.width, height / preset.height);
      ctx.restore();
    };

    const renderPreview = () => {
      const preset = currentPreset();
      sizeLabelEl.textContent = `${preset.platform} ${preset.name} - ${preset.width} x ${preset.height}`;
      if (!image) {
        emptyEl.classList.remove('hidden');
        previewWrap.classList.add('hidden');
        return;
      }

      const scale = Math.min(PREVIEW_MAX_WIDTH / preset.width, PREVIEW_MAX_HEIGHT / preset.height, 1);
      const previewW = Math.max(1, Math.round(preset.width * scale));
      const previewH = Math.max(1, Math.round(preset.height * scale));
      previewCanvas.width = previewW;
      previewCanvas.height = previewH;
      previewCanvas.style.aspectRatio = `${preset.width} / ${preset.height}`;
      drawResized(previewCtx, preset, previewW, previewH, true);
      emptyEl.classList.add('hidden');
      previewWrap.classList.remove('hidden');
    };

    const setControlsEnabled = () => {
      const hasImage = Boolean(image);
      const locked = loading || exporting;
      const preset = currentPreset();
      const invalidOutput = outputTooLarge(preset);
      upload.disabled = locked;
      presetEl.disabled = locked || customEnabledEl.checked;
      downloadBtn.disabled = locked || !hasImage || invalidOutput;
      clearBtn.disabled = locked || !hasImage;
      multiEnabledEl.disabled = locked || customEnabledEl.checked;
      guidesEl.disabled = locked || customEnabledEl.checked;
      customWidthEl.disabled = locked || !customEnabledEl.checked;
      customHeightEl.disabled = locked || !customEnabledEl.checked;
      backgroundEl.disabled = locked;
      formatEl.disabled = locked;
      qualityEl.disabled = locked || formatEl.value === 'image/png';
      dropZone.classList.toggle('is-disabled', locked);
      for (const input of modeInputs) input.disabled = locked;
      for (const checkbox of multiListEl.querySelectorAll('input')) {
        checkbox.disabled = locked || !multiEnabledEl.checked || customEnabledEl.checked;
      }
      if (invalidOutput) setStatus('Custom output is too large for safe browser export.');
    };

    const renderMultiList = () => {
      const fragment = document.createDocumentFragment();
      for (const preset of PRESETS) {
        const label = document.createElement('label');
        label.className = 'sr-multi-option';
        const input = document.createElement('input');
        input.type = 'checkbox';
        input.value = preset.id;
        input.checked = multiSelected.has(preset.id);
        input.addEventListener('change', () => {
          if (input.checked) multiSelected.add(preset.id);
          else multiSelected.delete(preset.id);
          render();
        });
        const span = document.createElement('span');
        span.textContent = optionLabel(preset);
        label.append(input, span);
        fragment.appendChild(label);
      }
      multiListEl.replaceChildren(fragment);
    };

    const render = () => {
      renderQueued = false;
      qualityValueEl.textContent = `${Math.round(Number(qualityEl.value) * 100)}%`;
      renderPreview();
      setControlsEnabled();
      multiListEl.classList.toggle('hidden', !multiEnabledEl.checked || customEnabledEl.checked);
      if (!image) {
        setStatus('Upload an image to begin.');
      } else if (!outputTooLarge(currentPreset())) {
        const count = getExportPresets().length;
        setStatus(`${count} ${count === 1 ? 'size' : 'sizes'} ready. Processing stays local.`);
      }
    };

    const scheduleRender = () => {
      if (renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(render);
    };

    const populatePresetSelect = () => {
      presetEl.replaceChildren();
      for (const preset of PRESETS) {
        const option = document.createElement('option');
        option.value = preset.id;
        option.textContent = optionLabel(preset);
        presetEl.appendChild(option);
      }
      presetEl.value = PRESETS[0].id;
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
      const entries = await Promise.all(Object.keys(OUTPUT_FORMATS).map(async mime => [mime, await checkFormatSupport(mime)]));
      if (!active) return;
      for (const [mime, supported] of entries) formatSupport.set(mime, supported);
      for (const option of formatEl.options) {
        const supported = formatSupport.get(option.value) !== false;
        option.disabled = !supported;
        option.textContent = `${OUTPUT_FORMATS[option.value]?.label || option.value}${supported ? '' : ' (unsupported)'}`;
      }
      if (formatEl.selectedOptions[0]?.disabled) formatEl.value = 'image/jpeg';
      render();
    };

    const releaseImage = () => {
      if (typeof image?.close === 'function') image.close();
      image = null;
      sourceFile = null;
    };

    const loadSource = async (file) => {
      if (!file) return;
      loading = true;
      releaseImage();
      render();
      setControlsEnabled();
      setStatus('Reading image...');
      try {
        const inspection = await FileHelper.inspectImage(file, MAX_IMAGE_MB);
        if (!inspection.ok) {
          UI.showError(`${file.name}: ${inspection.error}`);
          setStatus('Choose a valid image file.');
          return;
        }
        if (!SUPPORTED_INPUT_FORMATS.has(inspection.format)) {
          UI.showError(`${file.name}: unsupported image format.`);
          setStatus('Choose a supported image format.');
          return;
        }

        const loaded = await FileHelper.loadImage(file);
        if (!active) {
          if (typeof loaded.close === 'function') loaded.close();
          return;
        }
        const tooMany = FileHelper.tooManyPixels(loaded.width, loaded.height, MAX_SOURCE_AREA);
        if (tooMany) {
          if (typeof loaded.close === 'function') loaded.close();
          UI.showError(tooMany);
          setStatus('Try a smaller image.');
          return;
        }

        image = loaded;
        sourceFile = file;
        sourceName = safeBaseName(file.name);
        UI.showSuccess('Image loaded.');
        setStatus(`${file.name} loaded. Choose a platform and download.`);
      } catch (error) {
        UI.showError(error.message || 'The selected image appears corrupted or unsupported.');
        setStatus('Choose a valid image file.');
      } finally {
        loading = false;
        upload.value = '';
        render();
      }
    };

    const firstFile = (files) => Array.from(files || []).find(file => file instanceof File) || null;

    const handleFiles = (files) => {
      const file = firstFile(files);
      if (!file) {
        UI.showError('Select an image to begin.');
        return;
      }
      loadSource(file);
    };

    const canvasToBlob = (mime) => new Promise((resolve, reject) => {
      exportCanvas.toBlob((blob) => {
        if (!blob) {
          reject(new Error('Could not create the resized image.'));
          return;
        }
        if (blob.type !== mime) {
          reject(new Error(`${OUTPUT_FORMATS[mime]?.label || 'Selected format'} export is unavailable in this browser.`));
          return;
        }
        resolve(blob);
      }, mime, mime === 'image/png' ? undefined : Number(qualityEl.value));
    });

    const makeExport = async (preset) => {
      if (outputTooLarge(preset)) throw new Error(`${preset.platform} ${preset.name} is too large for browser export.`);
      exportCanvas.width = preset.width;
      exportCanvas.height = preset.height;
      drawResized(exportCtx, preset, preset.width, preset.height, false);
      return canvasToBlob(formatEl.value);
    };

    const resetExportCanvas = () => {
      exportCanvas.width = 1;
      exportCanvas.height = 1;
      exportCtx.clearRect(0, 0, 1, 1);
    };

    const download = async () => {
      if (!image) {
        UI.showError('Upload an image first.');
        return;
      }
      if (formatSupport.get(formatEl.value) === false) {
        UI.showError(`${OUTPUT_FORMATS[formatEl.value]?.label || 'Selected format'} export is unavailable in this browser.`);
        return;
      }

      const presets = getExportPresets();
      exporting = true;
      UI.setLoading(downloadBtn, true, 'Download');
      render();
      setStatus(`Creating ${presets.length} resized ${presets.length === 1 ? 'image' : 'images'}...`);
      try {
        if (presets.length === 1) {
          const blob = await makeExport(presets[0]);
          FileHelper.downloadBlob(outputName(sourceName, presets[0], formatEl.value), blob);
        } else {
          const entries = [];
          for (const preset of presets) {
            entries.push({
              name: outputName(sourceName, preset, formatEl.value),
              blob: await makeExport(preset),
            });
            await new Promise(resolve => setTimeout(resolve, 0));
          }
          await FileHelper.downloadZip(`${sourceName}-social-sizes.zip`, entries);
        }
        UI.showSuccess('Download created.');
        setStatus('Download ready. Safe-area guides were preview only.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Unable to create the resized image.');
        setStatus('Unable to create the resized image.');
      } finally {
        resetExportCanvas();
        exporting = false;
        UI.setLoading(downloadBtn, false, 'Download');
        render();
      }
    };

    const clear = () => {
      if (loading || exporting) return;
      releaseImage();
      upload.value = '';
      previewCtx.clearRect(0, 0, previewCanvas.width || 1, previewCanvas.height || 1);
      render();
    };

    populatePresetSelect();
    renderMultiList();

    on(upload, 'change', event => handleFiles(event.target.files));
    on(dropZone, 'dragenter', event => {
      event.preventDefault();
      if (!loading && !exporting) dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = loading || exporting ? 'none' : 'copy';
      if (!loading && !exporting) dropZone.classList.add('is-dragging');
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
      if (isTypingTarget(event.target)) return;
      const files = filesFromClipboard(event.clipboardData).filter(file => file.type?.startsWith('image/') || /\.(jpe?g|png|webp|avif|hei[cf])$/i.test(file.name));
      if (files.length && root.isConnected) {
        event.preventDefault();
        handleFiles(files);
      }
    });

    on(presetEl, 'change', () => {
      if (!multiSelected.size) multiSelected.add(presetEl.value);
      scheduleRender();
    });
    for (const input of modeInputs) on(input, 'change', scheduleRender);
    for (const control of [multiEnabledEl, guidesEl, customEnabledEl, customWidthEl, customHeightEl, backgroundEl, formatEl, qualityEl]) {
      on(control, 'input', scheduleRender);
      on(control, 'change', scheduleRender);
    }
    on(downloadBtn, 'click', download);
    on(clearBtn, 'click', clear);
    on(advancedEl, 'toggle', scheduleRender);

    multiSelected.add(PRESETS[0].id);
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
