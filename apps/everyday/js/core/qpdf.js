// The qpdf engine (lib/qpdf.wasm), shared by Protect, Unlock and Compress PDF.
import { loadPdfJs } from './lazy.js';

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

// kind: 'engine' (it didn't load), 'password', 'open' (needs no password),
// 'unsupported' (locked in a way qpdf can't read) or 'damaged'.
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

// ---- Repairing the index of a PDF ----
// A PDF ends with an index (xref) of where each object starts. This build of
// qpdf stops if that index is wrong or hard to find.

const toText = (bytes) => {
  let text = '';
  for (let i = 0; i < bytes.length; i += 32768) text += String.fromCharCode(...bytes.subarray(i, i + 32768));
  return text;
};

const toBytes = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));

function withTail(bytes, tail) {
  const extra = toBytes(tail);
  const out = new Uint8Array(bytes.length + extra.length);
  out.set(bytes);
  out.set(extra, bytes.length);
  return out;
}

export function* repairedCopies(original) {
  const whole = toText(original);
  const start = Math.max(0, whole.indexOf('%PDF-'));
  const lastEnd = whole.lastIndexOf('%%EOF');
  const end = lastEnd === -1 ? whole.length : lastEnd + 5;
  const text = whole.slice(start, end);
  const bytes = original.subarray(start, end);

  // 1. Only extra data around the PDF.
  if (start > 0 || end < whole.length) yield withTail(bytes, '\n');

  // 2. A good index, but the pointer to it is wrong or missing.
  const places = [...text.matchAll(/(?:^|[\r\n])xref\s+\d+\s+\d+/g)].map((m) => m.index + m[0].indexOf('xref'));
  for (const m of text.matchAll(/(?:^|[\r\n])(\d+ \d+ obj)\s*<<[^>]{0,2000}\/Type\s*\/XRef\b/g)) places.push(m.index + m[0].indexOf(m[1]));
  for (const place of places.sort((a, b) => b - a).slice(0, 4)) yield withTail(bytes, `\nstartxref\n${place}\n%%EOF\n`);

  // 3. A wrong index: write a new one from where the objects really are.
  // Not possible when objects are packed inside streams (they are encrypted).
  const rebuilt = /\/ObjStm\b/.test(text) ? null : newIndex(text);
  if (rebuilt) yield withTail(bytes, rebuilt);
}

function newIndex(text) {
  const objects = new Map();
  const token = /(?:^|[\s>])(\d{1,8})[ \t\r\n]+(\d{1,5})[ \t\r\n]+obj\b|\bstream\r?\n/g;
  for (let m = token.exec(text); m; m = token.exec(text)) {
    if (m[1] === undefined) {
      const close = text.indexOf('endstream', token.lastIndex);
      if (close === -1) break;
      token.lastIndex = close + 9;
    } else {
      objects.set(Number(m[1]), { at: m.index + m[0].indexOf(m[1]), generation: Number(m[2]) });
    }
  }
  let trailer = '';
  for (let at = text.lastIndexOf('trailer'); at !== -1; at = at ? text.lastIndexOf('trailer', at - 1) : -1) {
    const dict = readDictionary(text, at + 7);
    if (/\/Root\b/.test(dict) && /\/Encrypt\b/.test(dict)) { trailer = dict; break; }
  }
  if (!objects.size || !trailer) return null;
  const ids = [...objects.keys()].sort((a, b) => a - b);
  const kept = trailer.replace(/\/(Prev|XRefStm|Size)\s+\d+/g, '').replace(/^<</, `<< /Size ${ids.at(-1) + 1} `);
  const rows = ids.map((id) => {
    const { at, generation } = objects.get(id);
    return `${id} 1\n${String(at).padStart(10, '0')} ${String(generation).padStart(5, '0')} n \n`;
  });
  const head = '\nxref\n0 1\n0000000000 65535 f \n';
  return `${head}${rows.join('')}trailer\n${kept}\nstartxref\n${text.length + 1}\n%%EOF\n`;
}

// The << ... >> that starts after `from`, skipping over (strings) and <hex>.
function readDictionary(text, from) {
  const open = text.indexOf('<<', from);
  if (open === -1) return '';
  let depth = 0;
  for (let i = open; i < text.length; i += 1) {
    if (text[i] === '(') {
      let level = 1;
      while (level && i < text.length) {
        i += 1;
        if (text[i] === '\\') i += 1;
        else if (text[i] === '(') level += 1;
        else if (text[i] === ')') level -= 1;
      }
    } else if (text.startsWith('<<', i)) { depth += 1; i += 1; }
    else if (text.startsWith('>>', i)) {
      depth -= 1; i += 1;
      if (!depth) return text.slice(open, i + 1);
    } else if (text[i] === '<') {
      i = text.indexOf('>', i);
      if (i === -1) return '';
    }
  }
  return '';
}
