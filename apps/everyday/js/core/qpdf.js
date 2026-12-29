// The qpdf engine (lib/qpdf.wasm), shared by Protect, Unlock and Compress PDF.
import { loadPdfJs, loadPdfLib } from './lazy.js';
import { repairedCopies } from './pdf-repair.js';

let enginePromise = null;
let log = '';

function loadEngine() {
  if (!enginePromise) {
    const keep = (code) => { if (code !== null) log += String.fromCharCode(code); };
    enginePromise = import('../../lib/qpdf.js').then(({ default: createModule }) => createModule({
      locateFile: () => new URL('../../lib/qpdf.wasm', import.meta.url).href,
      noInitialRun: true,
      // This build ignores print/printErr, so read its messages here instead.
      preRun: [(module) => module.FS.init(null, keep, keep)],
    })).catch((error) => {
      enginePromise = null;
      throw new QpdfError('engine', `Could not load the PDF engine: ${error?.message || error}`);
    });
  }
  return enginePromise;
}

// kind: 'engine' (it didn't load), 'password', 'open' (needs no password, but
// has limits), 'none' (not locked at all), 'unsupported' (locked in a way qpdf can't read) or 'damaged'.
export class QpdfError extends Error {
  constructor(kind, message) {
    super(message);
    this.name = 'QpdfError';
    this.kind = kind;
  }
}

function errorKind(text) {
  if (/invalid password/i.test(text)) return 'password';
  if (/unsupported encryption|unsupported security|encryption (filter|dictionary)/i.test(text)) return 'unsupported';
  return 'damaged';
}

// Runs qpdf on one file. `options` are the arguments before the file names.
// Exit code 3 means "done, with warnings": the file was made, and qpdf noticed
// something slightly wrong in the original. Many payroll, bank and report
// programs write such PDFs, so 3 must never be treated as a failure.
export async function runQpdf(bytes, options) {
  const engine = await loadEngine();
  const input = '/input.pdf';
  const output = '/output.pdf';
  log = '';
  try {
    engine.FS.writeFile(input, bytes);
    let code;
    try {
      code = engine.callMain([...options, input, output]);
    } catch (error) {
      enginePromise = null; // a crashed engine can't be used again
      throw new QpdfError('damaged', `qpdf stopped: ${error?.message || error}`);
    }
    if (code !== 0 && code !== 3) {
      throw new QpdfError(errorKind(log), log.trim() || `qpdf exited with ${code}`);
    }
    return { bytes: engine.FS.readFile(output), warnings: code === 3 };
  } finally {
    try { engine.FS.unlink(input); } catch {}
    try { engine.FS.unlink(output); } catch {}
  }
}

// The word that starts the locking details is never packed or hidden, so a PDF
// without it is not locked.
function isLocked(bytes) {
  const word = [...'/Encrypt'].map((c) => c.charCodeAt(0));
  for (let at = bytes.indexOf(word[0]); at !== -1; at = bytes.indexOf(word[0], at + 1)) {
    if (word.every((code, i) => bytes[at + i] === code)) return true;
  }
  return false;
}

// Like runQpdf, for PDFs that aren't locked. If qpdf can't read the file, a
// repaired copy is used, but only if every page is still there.
export async function runQpdfRepaired(bytes, options) {
  try {
    return await runQpdf(bytes, options);
  } catch (error) {
    if (error?.kind !== 'damaged' || isLocked(bytes)) throw error;
    const pages = await countPages(bytes);
    for (const copy of repairedCopies(bytes)) {
      try {
        const whole = (await runQpdf(copy, [])).bytes;
        if (pages > 0 && await countPages(whole) === pages) return { bytes: (await runQpdf(whole, options)).bytes, warnings: true };
      } catch (again) {
        if (!(again instanceof QpdfError) || again.kind === 'engine') throw again;
      }
    }
    // pdf-lib reads some files that qpdf can't, such as a download that stopped early.
    let rebuilt;
    try { rebuilt = await (await (await loadPdfLib()).PDFDocument.load(bytes)).save(); } catch { throw error; }
    return { bytes: (await runQpdf(rebuilt, options)).bytes, warnings: true };
  }
}

// ---- Unlocking ----

// The same password, written the ways it may have been typed or stored: as
// typed, without spaces picked up by copy and paste, and with accented letters
// in the older one-byte form.
function passwordForms(password) {
  const forms = [];
  for (const text of new Set([password, password.trim(), password.trim().normalize('NFC')])) {
    if (!text) continue;
    forms.push({ text, options: [`--password=${text}`] });
    const codes = [...text].map((c) => c.codePointAt(0));
    if (codes.some((c) => c > 127) && codes.every((c) => c < 256)) {
      forms.push({ text, options: ['--password-mode=hex-bytes', `--password=${codes.map((c) => c.toString(16).padStart(2, '0')).join('')}`] });
    }
  }
  return forms;
}

// Number of pages pdf.js sees, 'password' if it wants another one, or 0.
async function countPages(bytes, password) {
  const pdfjs = await loadPdfJs();
  const task = pdfjs.getDocument({ data: bytes.slice(), ...(password ? { password } : {}) });
  try {
    return (await task.promise).numPages;
  } catch (error) {
    return error?.name === 'PasswordException' ? 'password' : 0;
  } finally {
    task.destroy();
  }
}

// Returns { bytes, warnings }, or throws a QpdfError that says what is wrong.
export async function unlockPdf(bytes, password) {
  if (!isLocked(bytes)) throw new QpdfError('none', 'This PDF is not locked.');
  const forms = passwordForms(password);
  let failure = null;
  for (const form of forms) {
    try {
      return await runQpdf(bytes, [...form.options, '--decrypt']);
    } catch (error) {
      if (!(error instanceof QpdfError)) throw error;
      failure = error;
      if (error.kind !== 'password') break;
    }
  }

  if (failure.kind === 'password') {
    if (await countPages(bytes) > 0) throw new QpdfError('open', 'This PDF opens without a password.');
    throw failure;
  }
  if (failure.kind !== 'damaged') throw failure;

  // qpdf can't read the file, but PDF viewers quietly repair small faults.
  // Repair a copy, and only use it if every page is still there.
  let pages = 0;
  for (const form of forms) {
    pages = await countPages(bytes, form.text);
    if (pages !== 'password') break;
  }
  if (pages === 'password') throw new QpdfError('password', 'invalid password');
  if (!pages) throw failure;
  for (const copy of repairedCopies(bytes)) {
    for (const form of forms) {
      try {
        const result = await runQpdf(copy, [...form.options, '--decrypt']);
        if (await countPages(result.bytes) === pages) return { bytes: result.bytes, warnings: true };
      } catch (error) {
        if (!(error instanceof QpdfError) || error.kind === 'engine') throw error;
      }
    }
  }
  throw failure;
}
