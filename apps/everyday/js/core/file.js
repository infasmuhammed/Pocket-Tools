// File helpers — validation, downloads, magic-byte checks. All processing local.

const MB = 1024 * 1024;

export const LIMITS = {
  IMAGE_MB: 10,
  PDF_MB: 20,
};

const IMAGE_EXTS = ['jpg','jpeg','png','webp','gif','bmp','heic','heif','avif'];
const IMAGE_MIMES = [
  'image/jpeg',
  'image/jpg',
  'image/png',
  'image/x-png',
  'image/webp',
  'image/gif',
  'image/bmp',
  'image/x-bmp',
  'image/x-ms-bmp',
  'image/heic',
  'image/heif',
  'image/heic-sequence',
  'image/heif-sequence',
  'image/avif',
  'image/avif-sequence',
];
const IMAGE_MIMES_PREFIX = 'image/';
const IMAGE_FORMATS = {
  jpeg: {
    extensions: ['jpg', 'jpeg'],
    mimes: ['image/jpeg', 'image/jpg'],
  },
  png: {
    extensions: ['png'],
    mimes: ['image/png', 'image/x-png'],
  },
  webp: {
    extensions: ['webp'],
    mimes: ['image/webp'],
  },
  gif: {
    extensions: ['gif'],
    mimes: ['image/gif'],
  },
  bmp: {
    extensions: ['bmp'],
    mimes: ['image/bmp', 'image/x-bmp', 'image/x-ms-bmp'],
  },
  avif: {
    extensions: ['avif'],
    mimes: ['image/avif', 'image/avif-sequence'],
  },
  heic: {
    extensions: ['heic', 'heif'],
    mimes: ['image/heic', 'image/heif', 'image/heic-sequence', 'image/heif-sequence'],
  },
};

function ext(name) {
  const i = name.lastIndexOf('.');
  return i === -1 ? '' : name.slice(i + 1).toLowerCase();
}

function ascii(bytes, start, length) {
  return String.fromCharCode(...bytes.slice(start, start + length));
}

function detectImageFormat(bytes) {
  if (bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff) return 'jpeg';
  if (bytes.length >= 8
    && bytes[0] === 0x89 && ascii(bytes, 1, 3) === 'PNG'
    && bytes[4] === 0x0d && bytes[5] === 0x0a && bytes[6] === 0x1a && bytes[7] === 0x0a) return 'png';
  if (bytes.length >= 12 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') return 'webp';
  if (bytes.length >= 6 && ['GIF87a', 'GIF89a'].includes(ascii(bytes, 0, 6))) return 'gif';
  if (bytes.length >= 2 && ascii(bytes, 0, 2) === 'BM') return 'bmp';

  if (bytes.length >= 16 && ascii(bytes, 4, 4) === 'ftyp') {
    const brands = ascii(bytes, 8, Math.min(bytes.length - 8, 56));
    if (/(avif|avis)/.test(brands)) return 'avif';
    if (/(heic|heix|hevc|hevx|heim|heis|mif1|msf1)/.test(brands)) return 'heic';
  }

  return '';
}

function safeArchiveName(name) {
  const parts = String(name || 'file').replace(/\\/g, '/').split('/');
  const leaf = parts[parts.length - 1];
  const sanitized = String(leaf || 'file').replace(/[\u0000-\u001f:*?"<>|/]+/g, '-').trim();
  return sanitized && sanitized !== '.' && sanitized !== '..' ? sanitized : 'file';
}

const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(bytes) {
  let crc = 0xffffffff;
  for (const byte of bytes) crc = CRC_TABLE[(crc ^ byte) & 0xff] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}

function dosTime(date) {
  return (date.getHours() << 11) | (date.getMinutes() << 5) | Math.floor(date.getSeconds() / 2);
}

function dosDate(date) {
  return ((date.getFullYear() - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
}

function writeU16(view, offset, value) {
  view.setUint16(offset, value, true);
}

function writeU32(view, offset, value) {
  view.setUint32(offset, value, true);
}

// The largest canvas this browser really draws, in pixels. Some phones stop at
// about 16.7 million and then save an empty picture without an error, while a
// normal iPhone photo has 24 million. So a big canvas is tried before it is used.
const CANVAS_SIZES = [80e6, 64e6, 50e6, 36e6, 25e6];
const SAFE_CANVAS = 16e6;
const canvasTried = new Map();

function canvasWorks(pixels) {
  if (!canvasTried.has(pixels)) {
    let works = false;
    try {
      const canvas = document.createElement('canvas');
      canvas.width = Math.ceil(Math.sqrt(pixels));
      canvas.height = canvas.width;
      const ctx = canvas.getContext('2d');
      ctx.fillRect(canvas.width - 1, canvas.height - 1, 1, 1);
      works = ctx.getImageData(canvas.width - 1, canvas.height - 1, 1, 1).data[3] === 255;
      canvas.width = 0;
      canvas.height = 0;
    } catch {}
    canvasTried.set(pixels, works);
  }
  return canvasTried.get(pixels);
}

function canvasLimit(pixels) {
  if (pixels <= SAFE_CANVAS) return SAFE_CANVAS;
  const next = [...CANVAS_SIZES].reverse().find((size) => size >= pixels);
  if (next && canvasWorks(next)) return next;
  return CANVAS_SIZES.find((size) => size < pixels && canvasWorks(size)) || SAFE_CANVAS;
}

export const FileHelper = {
  // The size a picture can be drawn at here: its own, or the largest that works.
  fitCanvas(width, height) {
    const scale = Math.min(1, Math.sqrt(canvasLimit(width * height) / (width * height)));
    if (scale === 1) return { width, height, scale, note: '' };
    const fit = { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)), scale };
    return { ...fit, note: `Saved at ${fit.width} x ${fit.height}, the largest this browser can make.` };
  },

  // ---- Validators (return { ok: true } or { ok: false, error: '...' }) ----
  validateImage(file, maxMB = LIMITS.IMAGE_MB) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (file.size > maxMB * MB) return { ok: false, error: `Image too large. Max ${maxMB} MB.` };
    const fileExt = ext(file.name);
    const hasKnownMime = IMAGE_MIMES.includes(String(file.type || '').toLowerCase());
    const hasKnownExt = IMAGE_EXTS.includes(fileExt);
    if (file.type && (!file.type.startsWith(IMAGE_MIMES_PREFIX) || !hasKnownMime) && !hasKnownExt) {
      return { ok: false, error: 'That doesn\'t look like an image.' };
    }
    if (!hasKnownExt && !hasKnownMime) {
      return { ok: false, error: 'Unsupported image format. Use JPG, PNG, WebP, GIF, BMP, AVIF, HEIC, or HEIF.' };
    }
    return { ok: true };
  },

  // Goes by what is in the file, not by its name: chat apps, Windows (.jfif)
  // and web pages often save a picture under another ending or none at all, and
  // browsers open those without a problem.
  async inspectImage(file, maxMB = LIMITS.IMAGE_MB) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (file.size > maxMB * MB) return { ok: false, error: `Image too large. Max ${maxMB} MB.` };
    if (!file.size) return { ok: false, error: 'This file is empty.' };
    try {
      const format = detectImageFormat(new Uint8Array(await file.slice(0, 80).arrayBuffer()));
      if (!format) return { ok: false, error: 'This is not a supported picture. Use JPG, PNG, WebP, GIF, BMP, AVIF, HEIC, or HEIF.' };
      const definition = IMAGE_FORMATS[format];
      return { ok: true, format, mime: definition.mimes[0], extension: definition.extensions[0] };
    } catch {
      return { ok: false, error: 'Could not read file contents.' };
    }
  },

  // What to say when a picture has more pixels than a tool can handle, or ''.
  tooManyPixels(width, height, max) {
    const mega = (pixels) => Math.round(pixels / 1e6);
    return width * height > max ? `This picture has ${mega(width * height)} megapixels, and the most this tool can open is ${mega(max)}. Make it smaller first with Image Compressor.` : '';
  },

  async validatePdf(file, maxMB = LIMITS.PDF_MB) {
    if (!file) return { ok: false, error: 'No file selected.' };
    if (file.size > maxMB * MB) return { ok: false, error: `PDF too large. Max ${maxMB} MB.` };
    // Go by the content only: phones often hand over a real PDF with another
    // file type or without ".pdf". "%PDF" may come a little after the start.
    try {
      const bytes = new Uint8Array(await file.slice(0, 1024).arrayBuffer());
      if (!String.fromCharCode(...bytes).includes('%PDF')) return { ok: false, error: 'File is not a valid PDF.' };
    } catch {
      return { ok: false, error: 'Could not read file.' };
    }
    return { ok: true };
  },

  // ---- Downloads ----
  downloadBlob(filename, blob) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.style.display = 'none';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  },

  downloadText(filename, content, mime = 'text/plain') {
    this.downloadBlob(filename, new Blob([content], { type: mime + ';charset=utf-8' }));
  },

  async createZip(entries) {
    const encoder = new TextEncoder();
    const chunks = [];
    const central = [];
    const now = new Date();
    const time = dosTime(now);
    const date = dosDate(now);
    const usedNames = new Set();
    let offset = 0;

    for (const entry of entries) {
      const data = new Uint8Array(await entry.blob.arrayBuffer());
      const originalName = safeArchiveName(entry.name);
      const index = originalName.lastIndexOf('.');
      const stem = index === -1 ? originalName : originalName.slice(0, index);
      const suffix = index === -1 ? '' : originalName.slice(index);
      let safeName = originalName;
      let counter = 2;
      while (usedNames.has(safeName.toLowerCase())) {
        safeName = `${stem}-${counter}${suffix}`;
        counter++;
      }
      usedNames.add(safeName.toLowerCase());
      const nameBytes = encoder.encode(safeName);
      const crc = crc32(data);

      const local = new ArrayBuffer(30 + nameBytes.length);
      const localView = new DataView(local);
      writeU32(localView, 0, 0x04034b50);
      writeU16(localView, 4, 20);
      writeU16(localView, 6, 0x0800); // general purpose flag: file name is UTF-8
      writeU16(localView, 8, 0);
      writeU16(localView, 10, time);
      writeU16(localView, 12, date);
      writeU32(localView, 14, crc);
      writeU32(localView, 18, data.length);
      writeU32(localView, 22, data.length);
      writeU16(localView, 26, nameBytes.length);
      writeU16(localView, 28, 0);
      new Uint8Array(local, 30).set(nameBytes);

      const centralHeader = new ArrayBuffer(46 + nameBytes.length);
      const centralView = new DataView(centralHeader);
      writeU32(centralView, 0, 0x02014b50);
      writeU16(centralView, 4, 20);
      writeU16(centralView, 6, 20);
      writeU16(centralView, 8, 0x0800); // general purpose flag: file name is UTF-8
      writeU16(centralView, 10, 0);
      writeU16(centralView, 12, time);
      writeU16(centralView, 14, date);
      writeU32(centralView, 16, crc);
      writeU32(centralView, 20, data.length);
      writeU32(centralView, 24, data.length);
      writeU16(centralView, 28, nameBytes.length);
      writeU16(centralView, 30, 0);
      writeU16(centralView, 32, 0);
      writeU16(centralView, 34, 0);
      writeU16(centralView, 36, 0);
      writeU32(centralView, 38, 0);
      writeU32(centralView, 42, offset);
      new Uint8Array(centralHeader, 46).set(nameBytes);

      chunks.push(local, data);
      central.push(centralHeader);
      offset += local.byteLength + data.length;
    }

    const centralOffset = offset;
    const centralSize = central.reduce((sum, part) => sum + part.byteLength, 0);
    chunks.push(...central);

    const end = new ArrayBuffer(22);
    const endView = new DataView(end);
    writeU32(endView, 0, 0x06054b50);
    writeU16(endView, 4, 0);
    writeU16(endView, 6, 0);
    writeU16(endView, 8, entries.length);
    writeU16(endView, 10, entries.length);
    writeU32(endView, 12, centralSize);
    writeU32(endView, 16, centralOffset);
    writeU16(endView, 20, 0);
    chunks.push(end);

    return new Blob(chunks, { type: 'application/zip' });
  },

  async downloadZip(filename, entries) {
    const zip = await this.createZip(entries);
    this.downloadBlob(filename, zip);
  },

  // ---- Reading helpers ----
  readAsDataURL(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('Read failed'));
      r.readAsDataURL(file);
    });
  },

  readAsArrayBuffer(file) {
    return new Promise((resolve, reject) => {
      const r = new FileReader();
      r.onload = () => resolve(r.result);
      r.onerror = () => reject(r.error || new Error('Read failed'));
      r.readAsArrayBuffer(file);
    });
  },

  loadImage(file) {
    return new Promise(async (resolve, reject) => {
      try {
        if ('createImageBitmap' in window) {
          try {
            const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
            resolve(bitmap);
            return;
          } catch {
            // Fall back to object URLs below. Some browsers do not expose HEIC through createImageBitmap.
          }
        }

        const url = URL.createObjectURL(file);
        const img = new Image();
        img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
        img.onerror = async () => {
          URL.revokeObjectURL(url);
          const start = new Uint8Array(await file.slice(0, 80).arrayBuffer().catch(() => new ArrayBuffer(0)));
          const message = detectImageFormat(start) === 'heic'
            ? 'This browser cannot decode HEIC/HEIF images. Try opening the tool in Safari or convert the file to JPG/PNG first.'
            : 'Could not load image.';
          reject(new Error(message));
        };
        img.src = url;
      } catch (e) { reject(e); }
    });
  },
};
