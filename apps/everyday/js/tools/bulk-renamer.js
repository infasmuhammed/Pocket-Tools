import { FileHelper } from '../core/file.js';
import { UI } from '../core/ui.js';

const MAX_FILES = 500;
const MAX_BATCH_BYTES = 750 * 1024 * 1024;
const IMAGE_VALIDATE_MB = 500;
const MAX_FILENAME_LENGTH = 240;
const INVALID_FILENAME_CHARS = /[<>:"/\\|?*\u0000-\u001f]/g;
const RESERVED_WINDOWS_NAMES = /^(con|prn|aux|nul|com[1-9]|lpt[1-9])$/i;
const ALLOWED_TOKENS = new Set(['n', 'name', 'yyyy', 'mm', 'dd']);

let cleanupCurrentInstance = null;

function splitName(name, fallbackExt = 'jpg') {
  const leaf = String(name || 'photo').replace(/\\/g, '/').split('/').pop() || 'photo';
  const index = leaf.lastIndexOf('.');
  if (index <= 0 || index === leaf.length - 1) {
    return { stem: leaf.replace(/^\.+/, '') || 'photo', ext: fallbackExt || 'jpg' };
  }
  return {
    stem: leaf.slice(0, index),
    ext: leaf.slice(index + 1).toLowerCase() || fallbackExt || 'jpg',
  };
}

function clampInteger(value, min, max) {
  const number = Number.parseInt(value, 10);
  if (!Number.isFinite(number)) return min;
  return Math.min(max, Math.max(min, number));
}

function padNumber(value, padding) {
  return padding > 0 ? String(value).padStart(padding, '0') : String(value);
}

function dateParts(file) {
  const date = new Date(file.lastModified || Date.now());
  const safeDate = Number.isNaN(date.getTime()) ? new Date() : date;
  return {
    yyyy: String(safeDate.getFullYear()),
    mm: String(safeDate.getMonth() + 1).padStart(2, '0'),
    dd: String(safeDate.getDate()).padStart(2, '0'),
  };
}

function sanitizeStem(value, fallback = 'photo') {
  const original = String(value || '').trim();
  const sanitized = original
    .replace(INVALID_FILENAME_CHARS, '-')
    .replace(/\s+/g, '-')
    .replace(/\.+$/g, '')
    .replace(/^\.+/g, '')
    .replace(/-+/g, '-')
    .replace(/^-+|-+$/g, '');
  return {
    value: sanitized || fallback,
    changed: Boolean(original) && sanitized !== original,
  };
}

function sanitizeExtension(value) {
  const cleaned = String(value || 'jpg')
    .toLowerCase()
    .replace(/^\.+/, '')
    .replace(INVALID_FILENAME_CHARS, '')
    .replace(/\s+/g, '');
  return cleaned || 'jpg';
}

function unknownPatternTokens(pattern) {
  const matches = String(pattern || '').match(/\{[^}]+\}/g) || [];
  return matches
    .map(token => token.slice(1, -1))
    .filter(token => !ALLOWED_TOKENS.has(token));
}

function validateFilename(name) {
  const issues = [];
  const leaf = String(name || '').replace(/\\/g, '/').split('/').pop() || '';
  const { stem } = splitName(leaf);
  INVALID_FILENAME_CHARS.lastIndex = 0;
  if (!leaf || leaf === '.' || leaf === '..') issues.push('Filename is empty.');
  if (leaf !== name || leaf.includes('/')) issues.push('Path separators are not allowed.');
  if (INVALID_FILENAME_CHARS.test(leaf)) issues.push('Filename has unsupported characters.');
  INVALID_FILENAME_CHARS.lastIndex = 0;
  if (RESERVED_WINDOWS_NAMES.test(stem.split('.')[0])) issues.push('Reserved filename.');
  if (leaf.length > MAX_FILENAME_LENGTH) issues.push(`Filename is longer than ${MAX_FILENAME_LENGTH} characters.`);
  return issues;
}

function isTypingTarget(target) {
  const tag = target?.tagName?.toLowerCase();
  return tag === 'input' || tag === 'textarea' || tag === 'select' || target?.isContentEditable;
}

function uniqueId() {
  return globalThis.crypto?.randomUUID?.() || `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function filesFromClipboard(data) {
  const files = Array.from(data?.files || []);
  if (files.length) return files;
  return Array.from(data?.items || [])
    .filter(item => item.kind === 'file')
    .map(item => item.getAsFile())
    .filter(Boolean);
}

async function readFileBytes(file, start, end = file.size) {
  return new Uint8Array(await file.slice(Math.max(0, start), Math.max(0, end)).arrayBuffer());
}

function ascii(bytes, start = 0, length = bytes.length - start) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

function littleEndianU32(bytes, offset) {
  return (bytes[offset]
    | (bytes[offset + 1] << 8)
    | (bytes[offset + 2] << 16)
    | (bytes[offset + 3] << 24)) >>> 0;
}

async function validateImageStructure(file, inspection) {
  if (!file.size) return { ok: false, error: 'File is empty.' };

  if (inspection.format === 'png') {
    if (file.size < 20) return { ok: false, error: 'PNG file appears incomplete.' };
    const tail = await readFileBytes(file, file.size - 12);
    const hasIend = tail.length === 12
      && tail[0] === 0 && tail[1] === 0 && tail[2] === 0 && tail[3] === 0
      && ascii(tail, 4, 4) === 'IEND'
      && tail[8] === 0xae && tail[9] === 0x42 && tail[10] === 0x60 && tail[11] === 0x82;
    if (!hasIend) return { ok: false, error: 'PNG file appears incomplete.' };
  }

  if (inspection.format === 'jpeg') {
    if (file.size < 4) return { ok: false, error: 'JPEG file appears incomplete.' };
    const tail = await readFileBytes(file, file.size - 2);
    if (tail[0] !== 0xff || tail[1] !== 0xd9) return { ok: false, error: 'JPEG file appears incomplete.' };
  }

  if (inspection.format === 'gif') {
    if (file.size < 8) return { ok: false, error: 'GIF file appears incomplete.' };
    const tail = await readFileBytes(file, file.size - 1);
    if (tail[0] !== 0x3b) return { ok: false, error: 'GIF file appears incomplete.' };
  }

  if (inspection.format === 'webp') {
    if (file.size < 12) return { ok: false, error: 'WebP file appears incomplete.' };
    const head = await readFileBytes(file, 0, 12);
    const declaredSize = littleEndianU32(head, 4) + 8;
    if (declaredSize > file.size || ascii(head, 8, 4) !== 'WEBP') {
      return { ok: false, error: 'WebP file appears incomplete.' };
    }
  }

  return { ok: true };
}

export default {
  init() {
    cleanupCurrentInstance?.();

    const root = document.querySelector('.bulk-renamer-devskin');
    const upload = document.getElementById('br-upload');
    const dropZone = document.getElementById('br-drop-zone');
    const patternEl = document.getElementById('br-pattern');
    const prefixEl = document.getElementById('br-prefix');
    const suffixEl = document.getElementById('br-suffix');
    const findEl = document.getElementById('br-find');
    const replaceEl = document.getElementById('br-replace');
    const startEl = document.getElementById('br-start');
    const paddingEl = document.getElementById('br-padding');
    const stepEl = document.getElementById('br-step');
    const btnDownload = document.getElementById('br-download');
    const btnClear = document.getElementById('br-clear');
    const countEl = document.getElementById('br-count');
    const statusEl = document.getElementById('br-status');
    const issuesEl = document.getElementById('br-issues');
    const collisionDetailsEl = document.getElementById('br-collision-details');
    const emptyEl = document.getElementById('br-empty');
    const listEl = document.getElementById('br-list');

    if (!root || !upload || !dropZone || !patternEl || !listEl) {
      UI.showError('Bulk Photo Renamer is unavailable in this browser.');
      return;
    }

    let active = true;
    let items = [];
    let importing = false;
    let exporting = false;
    let renderQueued = false;
    const cleanupFns = [];

    const on = (target, type, handler, options) => {
      target?.addEventListener(type, handler, options);
      cleanupFns.push(() => target?.removeEventListener(type, handler, options));
    };

    const setStatus = (message) => {
      if (statusEl && active) statusEl.textContent = message;
    };

    const totalBytes = () => items.reduce((sum, item) => sum + item.file.size, 0);

    const readSettings = () => ({
      pattern: patternEl.value.trim() || 'photo-{n}',
      prefix: prefixEl.value,
      suffix: suffixEl.value,
      find: findEl.value,
      replace: replaceEl.value,
      start: clampInteger(startEl.value, 0, 999999999),
      padding: clampInteger(paddingEl.value, 0, 8),
      step: clampInteger(stepEl.value, 1, 999999),
    });

    const makeStem = (item, index, settings) => {
      const { stem } = splitName(item.file.name, item.inspection.extension);
      const number = settings.start + (index * settings.step);
      const n = padNumber(number, settings.padding);
      const parts = dateParts(item.file);
      const safeOriginal = sanitizeStem(stem).value;
      const hasNumberToken = /\{n\}/.test(settings.pattern);
      const pattern = settings.pattern
        .replaceAll('{n}', n)
        .replaceAll('{name}', safeOriginal)
        .replaceAll('{yyyy}', parts.yyyy)
        .replaceAll('{mm}', parts.mm)
        .replaceAll('{dd}', parts.dd);
      const numberedPattern = hasNumberToken ? pattern : `${pattern}-${n}`;
      let value = `${settings.prefix || ''}${numberedPattern}${settings.suffix || ''}`;
      if (settings.find) value = value.split(settings.find).join(settings.replace || '');
      return value;
    };

    const buildPreview = () => {
      const settings = readSettings();
      const tokenIssues = unknownPatternTokens(settings.pattern);
      const rows = items.map((item, index) => {
        const { ext } = splitName(item.file.name, item.inspection.extension);
        const rawStem = makeStem(item, index, settings);
        const sanitized = sanitizeStem(rawStem, `photo-${padNumber(settings.start + (index * settings.step), settings.padding)}`);
        const newName = `${sanitized.value}.${sanitizeExtension(ext)}`;
        const issues = validateFilename(newName);
        const warnings = [];
        if (sanitized.changed) warnings.push('Unsupported characters were replaced.');
        if (tokenIssues.length) issues.push(`Unknown token${tokenIssues.length === 1 ? '' : 's'}: ${tokenIssues.map(token => `{${token}}`).join(', ')}`);
        return {
          item,
          index,
          oldName: item.file.name,
          newName,
          issues,
          warnings,
          duplicate: false,
        };
      });

      const counts = new Map();
      for (const row of rows) {
        const key = row.newName.toLowerCase();
        counts.set(key, (counts.get(key) || 0) + 1);
      }
      for (const row of rows) {
        row.duplicate = (counts.get(row.newName.toLowerCase()) || 0) > 1;
        if (row.duplicate) row.issues.push('Duplicate new filename.');
      }

      return {
        rows,
        duplicateCount: rows.filter(row => row.duplicate).length,
        invalidCount: rows.filter(row => row.issues.length).length,
        warningCount: rows.filter(row => row.warnings.length).length,
      };
    };

    const renderIssues = (preview) => {
      issuesEl.replaceChildren();
      collisionDetailsEl.replaceChildren();
      const messages = [];
      if (preview.duplicateCount) messages.push('Duplicate new names are blocked.');
      if (preview.invalidCount) messages.push('Fix filename issues before downloading.');
      if (totalBytes() > MAX_BATCH_BYTES) messages.push('This batch is too large to ZIP safely in the browser.');

      issuesEl.classList.toggle('hidden', !messages.length);
      for (const message of messages) {
        const li = document.createElement('li');
        li.textContent = message;
        issuesEl.appendChild(li);
      }

      const detailedRows = preview.rows.filter(row => row.issues.length || row.warnings.length).slice(0, 40);
      collisionDetailsEl.classList.toggle('hidden', !detailedRows.length);
      for (const row of detailedRows) {
        const li = document.createElement('li');
        li.textContent = `${row.oldName} -> ${row.newName}: ${[...row.issues, ...row.warnings].join(' ')}`;
        collisionDetailsEl.appendChild(li);
      }
    };

    const renderList = () => {
      renderQueued = false;
      const preview = buildPreview();
      const locked = importing || exporting;
      const tooLarge = totalBytes() > MAX_BATCH_BYTES;
      countEl.textContent = `${items.length} image${items.length === 1 ? '' : 's'}`;
      emptyEl.classList.toggle('hidden', items.length > 0);
      btnDownload.disabled = locked || !items.length || preview.invalidCount > 0 || preview.duplicateCount > 0 || tooLarge;
      btnClear.disabled = locked || !items.length;
      upload.disabled = locked;
      dropZone.classList.toggle('is-disabled', locked);
      renderIssues(preview);

      if (!items.length) {
        setStatus('Add images to begin.');
      } else if (preview.duplicateCount || preview.invalidCount) {
        setStatus('Resolve filename issues before downloading.');
      } else {
        setStatus(`${items.length} image${items.length === 1 ? '' : 's'} ready to rename.`);
      }

      const fragment = document.createDocumentFragment();
      for (const rowData of preview.rows) {
        const row = document.createElement('article');
        row.className = 'image-row br-row';
        row.classList.toggle('is-invalid', rowData.issues.length > 0);
        row.classList.toggle('is-warning', rowData.warnings.length > 0 && !rowData.issues.length);

        const index = document.createElement('span');
        index.className = 'br-index';
        index.textContent = String(rowData.index + 1);

        const names = document.createElement('div');
        names.className = 'br-names';

        const oldName = document.createElement('span');
        oldName.className = 'br-old-name';
        oldName.textContent = rowData.oldName;

        const arrow = document.createElement('span');
        arrow.className = 'br-arrow';
        arrow.textContent = '->';

        const newName = document.createElement('strong');
        newName.className = 'br-new-name';
        newName.textContent = rowData.newName;

        names.append(oldName, arrow, newName);
        if (rowData.issues.length || rowData.warnings.length) {
          const note = document.createElement('span');
          note.className = rowData.issues.length ? 'br-row-issue' : 'br-row-warning';
          note.textContent = [...rowData.issues, ...rowData.warnings].join(' ');
          names.appendChild(note);
        }

        const remove = document.createElement('button');
        remove.type = 'button';
        remove.className = 'btn btn-secondary br-remove';
        remove.textContent = 'Remove';
        remove.disabled = locked;
        remove.addEventListener('click', () => {
          items = items.filter(candidate => candidate !== rowData.item);
          renderList();
        });

        row.append(index, names, remove);
        fragment.appendChild(row);
      }

      listEl.replaceChildren(fragment);
    };

    function scheduleRender() {
      if (renderQueued) return;
      renderQueued = true;
      requestAnimationFrame(renderList);
    }

    const addFiles = async (incoming, sourceLabel) => {
      if (importing || exporting) {
        upload.value = '';
        return;
      }

      const files = Array.from(incoming || []).filter(file => file instanceof File);
      if (!files.length) {
        upload.value = '';
        UI.showError('Add images to begin.');
        return;
      }

      importing = true;
      btnDownload.disabled = true;
      setStatus(`Reading ${files.length} image${files.length === 1 ? '' : 's'}...`);
      let added = 0;
      let rejected = 0;
      let bytes = totalBytes();
      const nextItems = [];

      try {
        for (const file of files) {
          if (items.length + nextItems.length >= MAX_FILES) {
            rejected++;
            UI.showError(`Only ${MAX_FILES} images can be added at once.`);
            break;
          }
          if (bytes + file.size > MAX_BATCH_BYTES) {
            rejected++;
            UI.showError(`${file.name}: batch is too large for this browser.`);
            continue;
          }

          const inspection = await FileHelper.inspectImage(file, IMAGE_VALIDATE_MB);
          if (!active) return;
          if (!inspection.ok) {
            rejected++;
            UI.showError(`${file.name}: ${inspection.error}`);
            continue;
          }
          const structure = await validateImageStructure(file, inspection);
          if (!active) return;
          if (!structure.ok) {
            rejected++;
            UI.showError(`${file.name}: ${structure.error}`);
            continue;
          }

          nextItems.push({
            id: uniqueId(),
            file,
            inspection,
          });
          bytes += file.size;
          added++;
        }

        items.push(...nextItems);
        if (added) UI.showSuccess(`${added} image${added === 1 ? '' : 's'} added.`);
        if (rejected) UI.showError(`${rejected} image${rejected === 1 ? '' : 's'} rejected.`);
        setStatus(added ? `${added} image${added === 1 ? '' : 's'} added from ${sourceLabel}.` : 'No valid images were added.');
      } finally {
        importing = false;
        upload.value = '';
        if (active) renderList();
      }
    };

    const clear = () => {
      if (exporting || importing) return;
      items = [];
      upload.value = '';
      renderList();
    };

    const exportZip = async () => {
      if (!items.length) {
        UI.showError('Add images first.');
        return;
      }
      const preview = buildPreview();
      if (preview.duplicateCount || preview.invalidCount) {
        UI.showError('Fix filename issues before downloading.');
        return;
      }
      if (totalBytes() > MAX_BATCH_BYTES) {
        UI.showError('This batch is too large to ZIP safely in the browser.');
        return;
      }

      exporting = true;
      renderList();
      UI.setLoading(btnDownload, true, 'Download ZIP');
      setStatus(`Creating ZIP for ${items.length} renamed image${items.length === 1 ? '' : 's'}...`);

      const zipBase = sanitizeStem(readSettings().prefix || 'photos').value || 'photos';
      const entries = preview.rows.map(row => ({
        name: row.newName,
        blob: row.item.file,
      }));

      try {
        await FileHelper.downloadZip(`${zipBase}-renamed.zip`, entries);
        UI.showSuccess('Renamed ZIP created.');
        setStatus('Renamed ZIP downloaded. Original files were not modified.');
      } catch (error) {
        console.error(error);
        UI.showError('Unable to generate ZIP archive.');
        setStatus('Unable to generate ZIP archive.');
      } finally {
        exporting = false;
        UI.setLoading(btnDownload, false, 'Download ZIP');
        renderList();
      }
    };

    on(upload, 'change', event => addFiles(event.target.files, 'file picker'));
    on(dropZone, 'dragenter', event => {
      event.preventDefault();
      if (!exporting && !importing) dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragover', event => {
      event.preventDefault();
      if (event.dataTransfer) event.dataTransfer.dropEffect = exporting || importing ? 'none' : 'copy';
      if (!exporting && !importing) dropZone.classList.add('is-dragging');
    });
    on(dropZone, 'dragleave', event => {
      if (!dropZone.contains(event.relatedTarget)) dropZone.classList.remove('is-dragging');
    });
    on(dropZone, 'drop', event => {
      event.preventDefault();
      dropZone.classList.remove('is-dragging');
      addFiles(event.dataTransfer?.files, 'drag and drop');
    });
    on(document, 'paste', event => {
      if (isTypingTarget(event.target)) return;
      const files = filesFromClipboard(event.clipboardData).filter(file => file.type?.startsWith('image/') || /\.(jpe?g|png|webp|gif|bmp|avif|hei[cf])$/i.test(file.name));
      if (files.length && root.isConnected) {
        event.preventDefault();
        addFiles(files, 'clipboard');
      }
    });

    for (const control of [patternEl, prefixEl, suffixEl, findEl, replaceEl, startEl, paddingEl, stepEl]) {
      on(control, 'input', scheduleRender);
      on(control, 'change', scheduleRender);
    }
    on(btnDownload, 'click', exportZip);
    on(btnClear, 'click', clear);

    renderList();

    cleanupCurrentInstance = () => {
      if (!active) return;
      active = false;
      cleanupFns.splice(0).forEach(cleanup => cleanup());
      items = [];
      cleanupCurrentInstance = null;
    };
  },

  destroy() {
    cleanupCurrentInstance?.();
  },
};
