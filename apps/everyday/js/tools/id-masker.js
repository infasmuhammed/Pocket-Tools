import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_MB = 25;
const MAX_SIDE = 2400;
const MIN_MASK_SIZE = 12;
const MAX_HISTORY = 60;
const DEFAULT_NAME = 'Masked-Document';
const STYLE_LABELS = {
  black: 'Black Box',
  white: 'White Box',
  blur: 'Blur',
  pixelate: 'Pixelate',
};

let destroyMasker = () => {};

function cleanName(name, fallbackBase, mime) {
  const fallback = fallbackBase || DEFAULT_NAME;
  const ext = mime === 'image/jpeg' ? '.jpg' : '.png';
  const sanitized = String(name || fallback)
    .replace(/[\\/:*?"<>|]+/g, '-')
    .replace(/\.(png|jpg|jpeg)$/i, '')
    .trim() || fallback;
  return `${sanitized}${ext}`;
}

function maskedBaseName(name = '') {
  const stem = String(name).replace(/\.[^.]+$/, '').trim() || DEFAULT_NAME;
  return `${stem}-Masked`;
}

const cloneMasks = (masks) => masks.map((mask) => ({ ...mask }));

export default {
  init() {
    destroyMasker();

    const upload = document.getElementById('idm-upload');
    const dropZone = document.getElementById('idm-drop-zone');
    const styleEl = document.getElementById('idm-style');
    const formatEl = document.getElementById('idm-format');
    const qualityEl = document.getElementById('idm-quality');
    const outputNameEl = document.getElementById('idm-output-name');
    const btnUndo = document.getElementById('idm-undo');
    const btnRedo = document.getElementById('idm-redo');
    const btnClear = document.getElementById('idm-clear');
    const btnDownload = document.getElementById('idm-download');
    const statusEl = document.getElementById('idm-status');
    const hintEl = document.getElementById('idm-active-hint');
    const fileLabelEl = document.getElementById('idm-file-label');
    const previewGrid = document.getElementById('idm-preview-grid');
    const emptyEl = document.getElementById('idm-empty');
    const originalCanvas = document.getElementById('idm-original-canvas');
    const editorCanvas = document.getElementById('idm-editor-canvas');
    const originalCtx = originalCanvas.getContext('2d');
    const editorCtx = editorCanvas.getContext('2d', { willReadFrequently: true });

    const sourceCanvas = document.createElement('canvas');
    const sourceCtx = sourceCanvas.getContext('2d', { willReadFrequently: true });
    sourceCanvas.width = 0;
    sourceCanvas.height = 0;
    originalCanvas.width = 0;
    originalCanvas.height = 0;
    editorCanvas.width = 0;
    editorCanvas.height = 0;

    let currentFile = null;
    let masks = [];
    let selectedMaskId = null;
    let draftMask = null;
    let interaction = null;
    let sourceWidth = 0;
    let sourceHeight = 0;
    let sourceScale = 1;
    let history = [];
    let redoStack = [];

    const hasSource = () => sourceCanvas.width > 0 && sourceCanvas.height > 0;

    const maskById = (id) => masks.find((mask) => mask.id === id) || null;

    const setStatus = (message, tone = '') => {
      statusEl.textContent = message;
      statusEl.dataset.tone = tone;
    };

    const snapshot = () => ({
      masks: cloneMasks(masks),
      selectedMaskId,
    });

    const restoreSnapshot = (state) => {
      masks = cloneMasks(state.masks || []);
      selectedMaskId = state.selectedMaskId || null;
      if (selectedMaskId && !maskById(selectedMaskId)) selectedMaskId = null;
      render();
      updateUi();
    };

    const pushHistory = () => {
      history.push(snapshot());
      if (history.length > MAX_HISTORY) history.shift();
      redoStack = [];
    };

    const undo = () => {
      if (!history.length) return;
      redoStack.push(snapshot());
      restoreSnapshot(history.pop());
      setStatus('Undo applied.');
    };

    const redo = () => {
      if (!redoStack.length) return;
      history.push(snapshot());
      restoreSnapshot(redoStack.pop());
      setStatus('Redo applied.');
    };

    const clearSelection = () => {
      selectedMaskId = null;
      render();
      updateUi();
    };

    const selectedMask = () => maskById(selectedMaskId);

    const updateUi = () => {
      const ready = hasSource();
      const hasMasks = masks.length > 0;
      const selected = selectedMask();
      btnDownload.disabled = !ready || !hasMasks;
      btnUndo.disabled = !history.length;
      btnRedo.disabled = !redoStack.length;
      btnClear.disabled = !hasMasks;
      fileLabelEl.textContent = currentFile ? currentFile.name : 'No document selected';
      hintEl.textContent = ready
        ? selected
          ? 'Selected mask: drag inside to move, drag a corner to resize, or press Delete to remove it.'
          : 'Drag on the masked preview to cover sensitive information.'
        : 'The masking canvas appears after upload.';
    };

    const resetState = () => {
      currentFile = null;
      masks = [];
      selectedMaskId = null;
      draftMask = null;
      interaction = null;
      history = [];
      redoStack = [];
      sourceWidth = 0;
      sourceHeight = 0;
      sourceScale = 1;
      sourceCanvas.width = 0;
      sourceCanvas.height = 0;
      originalCanvas.width = 0;
      originalCanvas.height = 0;
      editorCanvas.width = 0;
      editorCanvas.height = 0;
      upload.value = '';
      outputNameEl.value = 'Masked-Document.png';
      emptyEl.classList.remove('hidden');
      previewGrid.classList.add('hidden');
      setStatus('Upload or paste a document image to begin.');
      updateUi();
    };

    const fitCanvas = (width, height) => {
      sourceScale = Math.min(1, MAX_SIDE / Math.max(width, height));
      const targetWidth = Math.max(1, Math.round(width * sourceScale));
      const targetHeight = Math.max(1, Math.round(height * sourceScale));
      sourceCanvas.width = targetWidth;
      sourceCanvas.height = targetHeight;
      originalCanvas.width = targetWidth;
      originalCanvas.height = targetHeight;
      editorCanvas.width = targetWidth;
      editorCanvas.height = targetHeight;
    };

    const applyPixelate = (ctx, mask) => {
      const x = Math.round(mask.x);
      const y = Math.round(mask.y);
      const w = Math.max(1, Math.round(mask.w));
      const h = Math.max(1, Math.round(mask.h));
      const pixelSize = Math.max(8, Math.round(Math.min(w, h) / 8));
      const smallW = Math.max(1, Math.ceil(w / pixelSize));
      const smallH = Math.max(1, Math.ceil(h / pixelSize));
      const temp = document.createElement('canvas');
      temp.width = smallW;
      temp.height = smallH;
      const tempCtx = temp.getContext('2d');
      tempCtx.imageSmoothingEnabled = false;
      tempCtx.drawImage(ctx.canvas, x, y, w, h, 0, 0, smallW, smallH);
      ctx.save();
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(temp, 0, 0, smallW, smallH, x, y, w, h);
      ctx.restore();
    };

    const applyBlur = (ctx, mask) => {
      const x = Math.round(mask.x);
      const y = Math.round(mask.y);
      const w = Math.max(1, Math.round(mask.w));
      const h = Math.max(1, Math.round(mask.h));
      const blur = Math.max(10, Math.min(28, Math.round(Math.min(w, h) / 5)));
      const temp = document.createElement('canvas');
      temp.width = w;
      temp.height = h;
      temp.getContext('2d').drawImage(ctx.canvas, x, y, w, h, 0, 0, w, h);
      ctx.save();
      ctx.beginPath();
      ctx.rect(x, y, w, h);
      ctx.clip();
      ctx.filter = `blur(${blur}px)`;
      ctx.drawImage(temp, 0, 0, w, h, x, y, w, h);
      ctx.filter = 'none';
      ctx.restore();
    };

    const applyMask = (ctx, mask) => {
      const x = Math.round(mask.x);
      const y = Math.round(mask.y);
      const w = Math.max(1, Math.round(mask.w));
      const h = Math.max(1, Math.round(mask.h));
      if (mask.style === 'blur') {
        applyBlur(ctx, mask);
        return;
      }
      if (mask.style === 'pixelate') {
        applyPixelate(ctx, mask);
        return;
      }
      ctx.fillStyle = mask.style === 'white' ? '#ffffff' : '#000000';
      ctx.fillRect(x, y, w, h);
    };

    const handleRadius = () => {
      const rect = editorCanvas.getBoundingClientRect();
      if (!rect.width) return 16;
      return Math.max(10, 14 * (editorCanvas.width / rect.width));
    };

    const drawOverlay = () => {
      const radius = handleRadius();
      editorCtx.save();
      masks.forEach((mask) => {
        editorCtx.lineWidth = Math.max(2, radius * 0.14);
        editorCtx.strokeStyle = mask.id === selectedMaskId ? '#f0a078' : 'rgba(255,255,255,0.62)';
        editorCtx.setLineDash(mask.id === selectedMaskId ? [] : [10, 6]);
        editorCtx.strokeRect(mask.x, mask.y, mask.w, mask.h);
        if (mask.id === selectedMaskId) {
          [
            [mask.x, mask.y],
            [mask.x + mask.w, mask.y],
            [mask.x, mask.y + mask.h],
            [mask.x + mask.w, mask.y + mask.h],
          ].forEach(([hx, hy]) => {
            editorCtx.fillStyle = '#f0a078';
            editorCtx.strokeStyle = '#121211';
            editorCtx.lineWidth = Math.max(2, radius * 0.16);
            editorCtx.beginPath();
            editorCtx.arc(hx, hy, radius * 0.4, 0, Math.PI * 2);
            editorCtx.fill();
            editorCtx.stroke();
          });
        }
      });
      if (draftMask) {
        editorCtx.lineWidth = Math.max(2, radius * 0.14);
        editorCtx.strokeStyle = '#f0a078';
        editorCtx.setLineDash([10, 6]);
        editorCtx.strokeRect(draftMask.x, draftMask.y, draftMask.w, draftMask.h);
      }
      editorCtx.restore();
    };

    function render() {
      originalCtx.clearRect(0, 0, originalCanvas.width, originalCanvas.height);
      editorCtx.clearRect(0, 0, editorCanvas.width, editorCanvas.height);
      if (!hasSource()) return;
      originalCtx.drawImage(sourceCanvas, 0, 0);
      editorCtx.drawImage(sourceCanvas, 0, 0);
      masks.forEach((mask) => applyMask(editorCtx, mask));
      drawOverlay();
    }

    const toCanvasPoint = (event) => {
      const rect = editorCanvas.getBoundingClientRect();
      return {
        x: Math.max(0, Math.min(editorCanvas.width, ((event.clientX - rect.left) / rect.width) * editorCanvas.width)),
        y: Math.max(0, Math.min(editorCanvas.height, ((event.clientY - rect.top) / rect.height) * editorCanvas.height)),
      };
    };

    const normalizeRect = (x1, y1, x2, y2) => {
      const left = Math.max(0, Math.min(x1, x2));
      const top = Math.max(0, Math.min(y1, y2));
      const right = Math.min(editorCanvas.width, Math.max(x1, x2));
      const bottom = Math.min(editorCanvas.height, Math.max(y1, y2));
      return {
        x: left,
        y: top,
        w: Math.max(0, right - left),
        h: Math.max(0, bottom - top),
      };
    };

    const hitTestHandle = (mask, point) => {
      const threshold = handleRadius();
      const handles = [
        { id: 'nw', x: mask.x, y: mask.y },
        { id: 'ne', x: mask.x + mask.w, y: mask.y },
        { id: 'sw', x: mask.x, y: mask.y + mask.h },
        { id: 'se', x: mask.x + mask.w, y: mask.y + mask.h },
      ];
      return handles.find((handle) => Math.abs(point.x - handle.x) <= threshold && Math.abs(point.y - handle.y) <= threshold) || null;
    };

    const hitTestMask = (point) => {
      for (let i = masks.length - 1; i >= 0; i -= 1) {
        const mask = masks[i];
        if (point.x >= mask.x && point.x <= mask.x + mask.w && point.y >= mask.y && point.y <= mask.y + mask.h) {
          return mask;
        }
      }
      return null;
    };

    const clampMask = (mask) => {
      mask.x = Math.max(0, Math.min(mask.x, editorCanvas.width - mask.w));
      mask.y = Math.max(0, Math.min(mask.y, editorCanvas.height - mask.h));
      mask.w = Math.max(MIN_MASK_SIZE, Math.min(mask.w, editorCanvas.width - mask.x));
      mask.h = Math.max(MIN_MASK_SIZE, Math.min(mask.h, editorCanvas.height - mask.y));
      return mask;
    };

    const addMaskFromDraft = () => {
      if (!draftMask || draftMask.w < MIN_MASK_SIZE || draftMask.h < MIN_MASK_SIZE) {
        draftMask = null;
        render();
        return;
      }
      pushHistory();
      const mask = {
        id: `mask-${Date.now()}-${Math.random().toString(16).slice(2, 7)}`,
        label: STYLE_LABELS[styleEl.value] || 'Mask',
        style: styleEl.value,
        ...draftMask,
      };
      masks.push(mask);
      selectedMaskId = mask.id;
      draftMask = null;
      setStatus('Mask added. Review the before/after preview before downloading.', 'ready');
      render();
      updateUi();
    };

    const ensureInteractionHistory = () => {
      if (!interaction || interaction.historySaved) return;
      pushHistory();
      interaction.historySaved = true;
    };

    const onPointerDown = (event) => {
      if (!hasSource()) return;
      event.preventDefault();
      const point = toCanvasPoint(event);
      const selected = selectedMask();
      const handle = selected ? hitTestHandle(selected, point) : null;
      if (handle && selected) {
        interaction = {
          type: 'resize',
          pointerId: event.pointerId,
          handle: handle.id,
          maskId: selected.id,
          origin: { ...selected },
          historySaved: false,
        };
        editorCanvas.setPointerCapture(event.pointerId);
        return;
      }

      const targetMask = hitTestMask(point);
      if (targetMask) {
        selectedMaskId = targetMask.id;
        styleEl.value = targetMask.style;
        interaction = {
          type: 'move',
          pointerId: event.pointerId,
          maskId: targetMask.id,
          offsetX: point.x - targetMask.x,
          offsetY: point.y - targetMask.y,
          historySaved: false,
        };
        render();
        updateUi();
        editorCanvas.setPointerCapture(event.pointerId);
        return;
      }

      selectedMaskId = null;
      draftMask = { x: point.x, y: point.y, w: 0, h: 0 };
      interaction = {
        type: 'draw',
        pointerId: event.pointerId,
        start: point,
      };
      render();
      updateUi();
      editorCanvas.setPointerCapture(event.pointerId);
    };

    const onPointerMove = (event) => {
      if (!interaction || interaction.pointerId !== event.pointerId) return;
      event.preventDefault();
      const point = toCanvasPoint(event);
      if (interaction.type === 'draw') {
        draftMask = normalizeRect(interaction.start.x, interaction.start.y, point.x, point.y);
        render();
        return;
      }

      const mask = maskById(interaction.maskId);
      if (!mask) return;
      ensureInteractionHistory();
      if (interaction.type === 'move') {
        mask.x = Math.max(0, Math.min(point.x - interaction.offsetX, editorCanvas.width - mask.w));
        mask.y = Math.max(0, Math.min(point.y - interaction.offsetY, editorCanvas.height - mask.h));
        render();
        return;
      }

      const origin = interaction.origin;
      let x1 = origin.x;
      let y1 = origin.y;
      let x2 = origin.x + origin.w;
      let y2 = origin.y + origin.h;
      if (interaction.handle.includes('n')) y1 = point.y;
      if (interaction.handle.includes('s')) y2 = point.y;
      if (interaction.handle.includes('w')) x1 = point.x;
      if (interaction.handle.includes('e')) x2 = point.x;

      const rect = normalizeRect(x1, y1, x2, y2);
      mask.x = rect.x;
      mask.y = rect.y;
      mask.w = Math.max(MIN_MASK_SIZE, rect.w);
      mask.h = Math.max(MIN_MASK_SIZE, rect.h);
      clampMask(mask);
      render();
    };

    const onPointerUp = (event) => {
      if (!interaction || interaction.pointerId !== event.pointerId) return;
      event.preventDefault();
      if (interaction.type === 'draw') addMaskFromDraft();
      interaction = null;
      try {
        editorCanvas.releasePointerCapture(event.pointerId);
      } catch {}
      updateUi();
      render();
    };

    const syncOutputName = () => {
      const base = currentFile ? maskedBaseName(currentFile.name) : DEFAULT_NAME;
      outputNameEl.value = cleanName(outputNameEl.value || base, base, formatEl.value);
    };

    const exportBlob = () => new Promise((resolve) => {
      if (!hasSource()) {
        resolve(null);
        return;
      }
      const out = document.createElement('canvas');
      out.width = sourceCanvas.width;
      out.height = sourceCanvas.height;
      const outCtx = out.getContext('2d', { willReadFrequently: true });
      if (formatEl.value === 'image/jpeg') {
        outCtx.fillStyle = '#ffffff';
        outCtx.fillRect(0, 0, out.width, out.height);
      }
      outCtx.drawImage(sourceCanvas, 0, 0);
      masks.forEach((mask) => applyMask(outCtx, mask));
      out.toBlob(resolve, formatEl.value, Number(qualityEl.value) || 0.9);
    });

    const loadFile = async (file) => {
      const validation = await FileHelper.inspectImage(file, MAX_MB);
      if (!validation.ok) {
        UI.showError(validation.error);
        return;
      }
      try {
        const image = await FileHelper.loadImage(file);
        currentFile = file;
        sourceWidth = image.width;
        sourceHeight = image.height;
        fitCanvas(image.width, image.height);
        sourceCtx.clearRect(0, 0, sourceCanvas.width, sourceCanvas.height);
        sourceCtx.drawImage(image, 0, 0, sourceCanvas.width, sourceCanvas.height);
        image.close?.();
        masks = [];
        selectedMaskId = null;
        draftMask = null;
        interaction = null;
        history = [];
        redoStack = [];
        previewGrid.classList.remove('hidden');
        emptyEl.classList.add('hidden');
        outputNameEl.value = cleanName(maskedBaseName(file.name), maskedBaseName(file.name), formatEl.value);
        setStatus('Draw boxes over sensitive information. Black Box is strongest for privacy.', 'ready');
        render();
        updateUi();
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Could not load image.');
      }
    };

    const onPaste = async (event) => {
      const target = event.target;
      if (target && ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)) return;
      const item = Array.from(event.clipboardData?.items || []).find((entry) => entry.type.startsWith('image/'));
      if (!item) return;
      const blob = item.getAsFile();
      if (!blob) return;
      event.preventDefault();
      const ext = blob.type === 'image/png' ? 'png' : blob.type === 'image/webp' ? 'webp' : blob.type === 'image/avif' ? 'avif' : 'jpg';
      const file = new File([blob], `Pasted-Document.${ext}`, { type: blob.type });
      await loadFile(file);
      UI.showSuccess('Pasted document loaded.');
    };

    const onDrop = async (event) => {
      event.preventDefault();
      dropZone.classList.remove('dragging');
      const file = Array.from(event.dataTransfer?.files || []).find((entry) => (
        entry.type.startsWith('image/') || /\.(jpe?g|png|webp|avif|heic|heif)$/i.test(entry.name)
      ));
      if (!file) {
        UI.showError('Drop one document image.');
        return;
      }
      await loadFile(file);
    };

    const deleteSelected = () => {
      if (!selectedMaskId || !maskById(selectedMaskId)) return;
      pushHistory();
      masks = masks.filter((mask) => mask.id !== selectedMaskId);
      selectedMaskId = null;
      setStatus('Selected mask removed.');
      render();
      updateUi();
    };

    upload.addEventListener('change', async (event) => {
      const file = event.target.files?.[0];
      if (file) await loadFile(file);
      upload.value = '';
    });

    dropZone.addEventListener('dragover', (event) => {
      event.preventDefault();
      dropZone.classList.add('dragging');
    });
    dropZone.addEventListener('dragleave', () => dropZone.classList.remove('dragging'));
    dropZone.addEventListener('drop', onDrop);
    window.addEventListener('paste', onPaste);

    styleEl.addEventListener('change', () => {
      const selected = selectedMask();
      if (selected) {
        pushHistory();
        selected.style = styleEl.value;
        selected.label = STYLE_LABELS[styleEl.value] || 'Mask';
        render();
      }
      setStatus(styleEl.value === 'black'
        ? 'Black boxes provide the strongest privacy for redaction.'
        : 'For maximum privacy, use Black Box. Blur and pixelate are visual masking styles.');
      updateUi();
    });

    formatEl.addEventListener('change', syncOutputName);
    outputNameEl.addEventListener('blur', syncOutputName);

    btnUndo.addEventListener('click', undo);
    btnRedo.addEventListener('click', redo);
    btnClear.addEventListener('click', () => {
      if (!masks.length) return;
      if (!window.confirm('Remove all masks from this document?')) return;
      pushHistory();
      masks = [];
      selectedMaskId = null;
      setStatus('All masks cleared.');
      render();
      updateUi();
    });

    btnDownload.addEventListener('click', async () => {
      if (!hasSource()) {
        UI.showError('Select a document first.');
        return;
      }
      if (!masks.length) {
        UI.showError('Add at least one mask before downloading.');
        return;
      }
      UI.setLoading(btnDownload, true, 'Download Masked Image');
      try {
        const blob = await exportBlob();
        if (!blob) throw new Error('Could not create masked image.');
        const name = cleanName(outputNameEl.value, maskedBaseName(currentFile?.name), formatEl.value);
        FileHelper.downloadBlob(name, blob);
        setStatus('Masked image downloaded. Review it before sharing.', 'ready');
        UI.showSuccess('Masked image downloaded.');
      } catch (error) {
        console.error(error);
        UI.showError(error.message || 'Could not download image.');
      } finally {
        UI.setLoading(btnDownload, false, 'Download Masked Image');
      }
    });

    editorCanvas.addEventListener('pointerdown', onPointerDown);
    editorCanvas.addEventListener('pointermove', onPointerMove);
    editorCanvas.addEventListener('pointerup', onPointerUp);
    editorCanvas.addEventListener('pointercancel', onPointerUp);
    editorCanvas.addEventListener('keydown', (event) => {
      const key = event.key.toLowerCase();
      if ((event.metaKey || event.ctrlKey) && key === 'z' && event.shiftKey) {
        event.preventDefault();
        redo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && key === 'z') {
        event.preventDefault();
        undo();
        return;
      }
      if ((event.metaKey || event.ctrlKey) && key === 'y') {
        event.preventDefault();
        redo();
        return;
      }
      if (event.key === 'Delete' || event.key === 'Backspace') {
        event.preventDefault();
        deleteSelected();
        return;
      }
      if (event.key === 'Escape') {
        event.preventDefault();
        clearSelection();
      }
    });

    destroyMasker = () => {
      window.removeEventListener('paste', onPaste);
    };

    resetState();
  },

  destroy() {
    destroyMasker();
    destroyMasker = () => {};
  },
};
