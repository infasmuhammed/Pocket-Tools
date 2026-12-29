// Shared helpers for the PDF tools.
import { loadPdfJs, loadPdfLib } from './lazy.js';

// Safari limits a canvas to about 16.7 million pixels and 8192 px on one side
// on many devices; stay under both so large pages never fail to draw.
const MAX_CANVAS_PIXELS = 16_000_000;
const MAX_CANVAS_SIDE = 8192;

export const formatBytes = (bytes) => {
  const value = Number(bytes) || 0;
  if (value >= 1024 * 1024) return `${(value / (1024 * 1024)).toFixed(value >= 10 * 1024 * 1024 ? 1 : 2)} MB`;
  if (value >= 1024) return `${Math.round(value / 1024)} KB`;
  return `${value} B`;
};

export const cleanBaseName = (name, fallback = 'PDF') => (
  String(name || fallback)
    .replace(/\.pdf$/i, '')
    .replace(/[\u0000-\u001f\\/:*?"<>|]+/g, '-')
    .trim()
    .slice(0, 120) || fallback
);

export const isPasswordError = (error) => (
  error?.name === 'PasswordException' || /password|encrypt/i.test(String(error?.message || error || ''))
);

// What to tell people when a tool can't change a PDF because it is encrypted.
// Many bank and official PDFs open without a password and only limit changes,
// so "remove the password" would make no sense for those.
export async function lockedMessage(file) {
  try {
    const task = (await loadPdfJs()).getDocument({ data: await file.arrayBuffer() });
    try {
      await task.promise;
      return 'This PDF opens without a password, but whoever made it has blocked changes to it. To use it here, first unlock it in Remove PDF Password with the owner password.';
    } finally {
      task.destroy();
    }
  } catch {
    return 'This PDF is password protected. Remove the password first with Remove PDF Password, then try again.';
  }
}

// Opens a PDF with pdf.js. If it can't read the file, pdf-lib gets a try: it
// can rebuild a PDF whose end is missing, such as a download that stopped early.
export async function openPdf(data) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: data.slice(0) });
  try {
    return { task, doc: await task.promise };
  } catch (error) {
    task.destroy();
    if (isPasswordError(error)) throw error;
    let fixed;
    try { fixed = await (await (await loadPdfLib()).PDFDocument.load(data)).save(); } catch { throw error; }
    const again = pdfjs.getDocument({ data: fixed });
    return { task: again, doc: await again.promise };
  }
}

// "1-3, 5" → zero-based page indices. Empty input → no indices (meaning "all").
export function parsePageList(value, max) {
  const pages = new Set();
  const invalid = [];
  for (const part of String(value || '').split(',').map((p) => p.trim()).filter(Boolean)) {
    const range = part.match(/^(\d+)\s*[-–—]\s*(\d+)$/);
    if (range) {
      const start = Number(range[1]);
      const end = Number(range[2]);
      if (start < 1 || end < start || end > max) { invalid.push(part); continue; }
      for (let p = start; p <= end; p += 1) pages.add(p - 1);
    } else if (/^\d+$/.test(part) && Number(part) >= 1 && Number(part) <= max) {
      pages.add(Number(part) - 1);
    } else {
      invalid.push(part);
    }
  }
  return { indices: [...pages].sort((a, b) => a - b), invalid };
}

// Zero-based indices → "1-3, 5".
export function pageListLabel(indices) {
  const pages = [...new Set(indices)].sort((a, b) => a - b).map((i) => i + 1);
  const parts = [];
  for (let i = 0; i < pages.length; i += 1) {
    let j = i;
    while (j + 1 < pages.length && pages[j + 1] === pages[j] + 1) j += 1;
    parts.push(i === j ? String(pages[i]) : `${pages[i]}-${pages[j]}`);
    i = j;
  }
  return parts.join(', ');
}

// Draws a pdf.js page at `scale` (1 = 72 DPI), shrinking only if the canvas
// would be too big for the browser. Returns the canvas, the scale used and
// whether it had to be reduced. `background` fills the page first (needed for
// JPEG, which has no transparency).
export async function renderPageToCanvas(page, scale, { background = '#ffffff' } = {}) {
  const base = page.getViewport({ scale: 1 });
  let used = scale;
  const fit = Math.min(
    Math.sqrt(MAX_CANVAS_PIXELS / (base.width * base.height * used * used)),
    MAX_CANVAS_SIDE / (base.width * used),
    MAX_CANVAS_SIDE / (base.height * used),
    1,
  );
  const limited = fit < 1;
  used *= fit;
  const viewport = page.getViewport({ scale: used });
  const canvas = document.createElement('canvas');
  canvas.width = Math.max(1, Math.floor(viewport.width));
  canvas.height = Math.max(1, Math.floor(viewport.height));
  const ctx = canvas.getContext('2d', { alpha: !background });
  if (background) {
    ctx.fillStyle = background;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }
  await page.render({ canvasContext: ctx, viewport, background: background || undefined }).promise;
  return { canvas, scale: used, limited, widthPt: base.width, heightPt: base.height };
}
