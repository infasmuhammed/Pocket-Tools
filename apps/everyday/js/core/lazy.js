// Lazy loaders for heavy libs. Each returns a cached Promise that resolves to the global.
// Tools call these on first user action so the libs aren't downloaded until needed.

let pdfLibPromise = null;
let pdfJsPromise = null;
let qrPromise = null;

function loadScript(src) {
  return new Promise((resolve, reject) => {
    const s = document.createElement('script');
    s.src = src;
    s.async = true;
    s.onload = () => resolve();
    s.onerror = () => reject(new Error(`Failed to load ${src}`));
    document.head.appendChild(s);
  });
}

// pdf-lib (writing PDFs) → global PDFLib
export function loadPdfLib() {
  if (window.PDFLib) return Promise.resolve(window.PDFLib);
  if (!pdfLibPromise) {
    pdfLibPromise = loadScript('lib/pdf-lib.min.js').then(() => {
      if (!window.PDFLib) throw new Error('pdf-lib failed to register.');
      return window.PDFLib;
    }).catch(err => { pdfLibPromise = null; throw err; });
  }
  return pdfLibPromise;
}

// pdf.js (reading PDFs, rendering page previews). An ES module since PDF.js 4,
// loaded with import() so it's only downloaded when a tool needs it.
// Paths are relative to this file; ?v= tokens come from scripts/stamp-versions.mjs.
const PDFJS_URL = new URL('../../lib/pdf.min.mjs?v=b81367e3dc', import.meta.url).href;
const PDFJS_WORKER_URL = new URL('../../lib/pdf.worker.min.mjs?v=2de140386d', import.meta.url).href;

// Character maps (needed to draw many Chinese, Japanese and Korean fonts) and
// the standard 14 fonts (for PDFs that use Helvetica, Times etc. without
// embedding them). pdf.js fetches a file from these folders only when a PDF
// needs it. Copied unchanged from pdfjs-dist at the same version as pdf.min.mjs.
const PDFJS_ASSETS = {
  cMapUrl: new URL('../../lib/pdfjs/cmaps/', import.meta.url).href,
  cMapPacked: true,
  standardFontDataUrl: new URL('../../lib/pdfjs/standard_fonts/', import.meta.url).href,
};

export function loadPdfJs() {
  if (!pdfJsPromise) {
    pdfJsPromise = import(PDFJS_URL).then((lib) => {
      if (!lib?.getDocument) throw new Error('pdf.js failed to load.');
      lib.GlobalWorkerOptions.workerSrc = PDFJS_WORKER_URL;
      // Tools call getDocument({ data }); add the font folders to every call.
      return { ...lib, getDocument: (src) => lib.getDocument({ ...PDFJS_ASSETS, ...src }) };
    }).catch(err => { pdfJsPromise = null; throw err; });
  }
  return pdfJsPromise;
}

// qrcode.js → global QRCode
export function loadQRCode() {
  if (window.QRCode) return Promise.resolve(window.QRCode);
  if (!qrPromise) {
    qrPromise = loadScript('lib/qrcode.min.js').then(() => {
      if (!window.QRCode) throw new Error('qrcode failed to register.');
      return window.QRCode;
    }).catch(err => { qrPromise = null; throw err; });
  }
  return qrPromise;
}
