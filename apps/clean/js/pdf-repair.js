// Repairs the index of a PDF (used by core/qpdf.js here, and by Pocket Clean,
// which gets a copy of this file from scripts/sync-qa-tools.mjs).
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
  // Not possible when objects are packed inside streams.
  const rebuilt = /\/ObjStm\b/.test(text) ? null : newIndex(text);
  if (rebuilt) yield withTail(bytes, rebuilt);

  // 4. The file also gives a wrong size for some of its contents.
  const sized = /\/ObjStm\b/.test(text) ? text : withTrueLengths(text);
  const index = sized === text ? null : newIndex(sized);
  if (index) yield withTail(toBytes(sized), index);
}

// Corrects the /Length of every stream that says how long it is itself.
function withTrueLengths(text) {
  let out = '';
  let done = 0;
  const start = /\bstream(\r\n|\n)/g;
  for (let m = start.exec(text); m; m = start.exec(text)) {
    if (text.slice(m.index - 3, m.index) === 'end') continue;
    const from = m.index + m[0].length;
    const close = text.indexOf('endstream', from);
    if (close === -1) break;
    start.lastIndex = close + 9;
    const open = text.lastIndexOf(' obj', m.index);
    const said = open < done ? null : /\/Length\s+(\d+)(?!\d|\s+\d+\s+R)/.exec(text.slice(open, m.index));
    if (!said) continue;
    if (/^\s*endstream/.test(text.slice(from + Number(said[1]), from + Number(said[1]) + 12))) continue; // already right
    const at = open + said.index + said[0].length - said[1].length;
    out += text.slice(done, at) + text.slice(from, close).replace(/\r?\n$|\r$/, '').length;
    done = at + said[1].length;
  }
  return out + text.slice(done);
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
  const locked = /\/Encrypt\s+\d+ \d+ R|\/Encrypt\s*<</.test(text);
  let trailer = '';
  for (let at = text.lastIndexOf('trailer'); at !== -1; at = at ? text.lastIndexOf('trailer', at - 1) : -1) {
    const dict = readDictionary(text, at + 7);
    if (/\/Root\b/.test(dict) && (!locked || /\/Encrypt\b/.test(dict))) { trailer = dict; break; }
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
