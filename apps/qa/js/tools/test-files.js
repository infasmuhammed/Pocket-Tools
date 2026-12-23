import {
  $,
  $all,
  formatBytes,
  registerToolCleanup,
  setStatus,
} from "../core.js?v=35a46596cb";

export const MAX_BYTES = 500 * 1024 * 1024;
const CHUNK = 1024 * 1024;
const encode = (text) => new TextEncoder().encode(text);

// Repeats one block instead of building the whole file in memory.
function filler(length, block) {
  const parts = [];
  for (let left = length; left > 0; left -= block.length) parts.push(left >= block.length ? block : block.subarray(0, left));
  return parts;
}
function repeatText(text) {
  const unit = encode(text);
  const block = new Uint8Array(Math.floor(CHUNK / unit.length) * unit.length);
  for (let i = 0; i < block.length; i += unit.length) block.set(unit, i);
  return block;
}

let crcTable = null;
export function crc32(parts) {
  if (!crcTable) crcTable = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let crc = 0xffffffff;
  for (const part of parts) for (let i = 0; i < part.length; i += 1) crc = crcTable[(crc ^ part[i]) & 255] ^ (crc >>> 8);
  return (crc ^ 0xffffffff) >>> 0;
}
const size = (parts) => parts.reduce((total, part) => total + part.length, 0);
const tooSmall = (min, type) => { throw new Error(`The smallest working ${type} file here is ${min} bytes.`); };

function textFile(target) { return filler(target, repeatText("Pocket QA test file. This line repeats to fill the size.\n")); }

function csvFile(target) {
  const head = encode("id,name,note\n");
  const row = encode("1,Test row,Filler text for size\n");
  if (target < head.length) tooSmall(head.length, "CSV");
  const space = target - head.length;
  if (space < row.length) return [head, encode("x".repeat(space))];
  // The last row's note is stretched, so every row has three columns.
  const before = (Math.floor(space / row.length) - 1) * row.length;
  const start = "1,Test row,";
  return [head, ...filler(before, repeatText("1,Test row,Filler text for size\n")), encode(`${start}${"x".repeat(space - before - start.length - 1)}\n`)];
}

function jsonFile(target) {
  const [head, tail] = [encode('{"note":"Pocket QA test file","data":"'), encode('"}')];
  if (target < head.length + tail.length) tooSmall(head.length + tail.length, "JSON");
  return [head, ...filler(target - head.length - tail.length, repeatText("x")), tail];
}

// Extra bytes go in a private chunk that image viewers skip.
export function padPng(png, target) {
  const extra = target - png.length;
  if (extra === 0) return [png];
  if (extra < 12) tooSmall(png.length + 12, "PNG");
  const type = encode("ptQa");
  const data = filler(extra - 12, new Uint8Array(CHUNK));
  const head = new Uint8Array(8);
  new DataView(head.buffer).setUint32(0, extra - 12);
  head.set(type, 4);
  const crc = new Uint8Array(4);
  new DataView(crc.buffer).setUint32(0, crc32([type, ...data]));
  const end = png.length - 12; // IEND is always the last 12 bytes
  return [png.subarray(0, end), head, ...data, crc, png.subarray(end)];
}

// Extra bytes go in comment segments after the JFIF header. That header has to come
// first: Firefox's createImageBitmap() and stricter upload checks refuse the file otherwise.
export function padJpg(jpg, target) {
  let extra = target - jpg.length;
  if (extra === 0) return [jpg];
  if (extra < 4) tooSmall(jpg.length + 4, "JPG");
  const block = new Uint8Array(65533);
  const start = jpg[2] === 0xff && jpg[3] === 0xe0 ? 4 + jpg[4] * 256 + jpg[5] : 2;
  const parts = [jpg.subarray(0, start)];
  while (extra > 0) {
    let segment = Math.min(extra, 65537);
    if (extra - segment > 0 && extra - segment < 4) segment -= 4;
    const length = segment - 2;
    parts.push(new Uint8Array([0xff, 0xfe, length >> 8, length & 255]), block.subarray(0, segment - 4));
    extra -= segment;
  }
  parts.push(jpg.subarray(start));
  return parts;
}

export function pdfFile(target) {
  // Fixed-width numbers, so the padding never changes the size of the rest.
  const build = (pad) => {
    const parts = [];
    const offsets = [];
    const add = (text) => parts.push(encode(text));
    const object = (text) => { offsets.push(size(parts)); add(text); };
    const page = "BT /F1 20 Tf 40 720 Td (Pocket QA test file) Tj ET";
    add("%PDF-1.4\n");
    object("1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n");
    object("2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n");
    object("3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 595 842] /Contents 4 0 R /Resources << /Font << /F1 5 0 R >> >> >>\nendobj\n");
    object(`4 0 obj\n<< /Length ${page.length} >>\nstream\n${page}\nendstream\nendobj\n`);
    object("5 0 obj\n<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>\nendobj\n");
    object(`6 0 obj\n<< /Length ${String(pad).padStart(10, "0")} >>\nstream\n`);
    parts.push(...filler(pad, repeatText("0")));
    add("\nendstream\nendobj\n");
    const start = size(parts);
    add(`xref\n0 7\n0000000000 65535 f \n${offsets.map((offset) => `${String(offset).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size 7 /Root 1 0 R >>\nstartxref\n${String(start).padStart(10, "0")}\n%%EOF\n`);
    return parts;
  };
  const base = size(build(0));
  if (target < base) tooSmall(base, "PDF");
  return build(target - base);
}

export function zipFile(target) {
  const name = encode("test.txt");
  const overhead = 30 + name.length + 46 + name.length + 22;
  if (target < overhead) tooSmall(overhead, "ZIP");
  const data = textFile(target - overhead);
  const length = size(data);
  const crc = crc32(data);
  const record = (bytes, fields) => { const view = new DataView(new ArrayBuffer(bytes)); fields.forEach(([at, bits, value]) => bits === 32 ? view.setUint32(at, value, true) : view.setUint16(at, value, true)); return new Uint8Array(view.buffer); };
  const date = 0x5a21; // 1 January 2025
  const local = record(30, [[0, 32, 0x04034b50], [4, 16, 20], [12, 16, date], [14, 32, crc], [18, 32, length], [22, 32, length], [26, 16, name.length]]);
  const central = record(46, [[0, 32, 0x02014b50], [4, 16, 20], [6, 16, 20], [14, 16, date], [16, 32, crc], [20, 32, length], [24, 32, length], [28, 16, name.length]]);
  const end = record(22, [[0, 32, 0x06054b50], [8, 16, 1], [10, 16, 1], [12, 32, 46 + name.length], [16, 32, 30 + name.length + length]]);
  return [local, name, ...data, central, name, end];
}

async function baseImage(type) {
  const canvas = document.createElement("canvas");
  canvas.width = 640;
  canvas.height = 400;
  const g = canvas.getContext("2d");
  g.fillStyle = "#e8e8e8";
  g.fillRect(0, 0, 640, 400);
  g.fillStyle = "#222";
  g.font = "bold 40px sans-serif";
  g.fillText("Pocket QA test image", 90, 210);
  const blob = await new Promise((resolve) => canvas.toBlob(resolve, type, 0.8));
  if (!blob || blob.type !== type) throw new Error("This browser could not make the image.");
  return new Uint8Array(await blob.arrayBuffer());
}

const TYPES = {
  pdf: ["application/pdf", pdfFile],
  jpg: ["image/jpeg", async (target) => { const image = await baseImage("image/jpeg"); if (target < image.length) tooSmall(image.length, "JPG"); return padJpg(image, target); }],
  png: ["image/png", async (target) => { const image = await baseImage("image/png"); if (target < image.length) tooSmall(image.length, "PNG"); return padPng(image, target); }],
  txt: ["text/plain", textFile],
  csv: ["text/csv", csvFile],
  json: ["application/json", jsonFile],
  zip: ["application/zip", zipFile],
  bin: ["application/octet-stream", (target) => filler(target, new Uint8Array(CHUNK))],
};

export async function makeFile(type, target) {
  const [mime, build] = TYPES[type];
  const blob = new Blob(await build(target), { type: mime });
  if (blob.size !== target) throw new Error("The file did not come out at the exact size. Please report this.");
  return blob;
}

const UNITS = { b: 1, kb: 1024, mb: 1024 * 1024, kb10: 1000, mb10: 1000000 };
const OFFSETS = { under: -1, exact: 0, over: 1 };

const init = (root) => {
  let alive = true;
  registerToolCleanup(() => { alive = false; });
  const status = $("#tf-status", root);
  const target = () => {
    const amount = Number($("#tf-size", root).value);
    if ($("#tf-size", root).value === "" || !Number.isFinite(amount) || amount < 0) return NaN;
    return Math.round(amount * UNITS[$("#tf-unit", root).value]);
  };
  const describe = () => {
    const bytes = target();
    setStatus(status, "ok", Number.isFinite(bytes) ? `${bytes.toLocaleString("en-US")} bytes` : "Enter a size.", Number.isFinite(bytes) ? "is your limit. Make a file at it, or one byte either side." : "");
  };
  const make = async (offset, button) => {
    const bytes = target() + OFFSETS[offset];
    if (!Number.isFinite(bytes) || bytes < 0) { setStatus(status, "error", "Enter a size.", "It must be 0 or more."); return; }
    if (bytes > MAX_BYTES) { setStatus(status, "error", "Too large.", `The most is ${formatBytes(MAX_BYTES)}.`); return; }
    const buttons = $all("[data-make]", root);
    buttons.forEach((item) => { item.disabled = true; });
    button.setAttribute("aria-busy", "true");
    setStatus(status, "ok", "Making the file…");
    await new Promise((resolve) => setTimeout(resolve, 30)); // let the message show first
    const type = $("#tf-type", root).value;
    try {
      const blob = await makeFile(type, bytes);
      if (!alive) return;
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `test-${bytes}-bytes.${type}`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      setStatus(status, "ok", "File ready.", `${link.download} is exactly ${bytes.toLocaleString("en-US")} bytes.`);
    } catch (error) {
      if (alive) setStatus(status, "error", "Could not make the file.", error.message);
    } finally {
      buttons.forEach((item) => { item.disabled = false; });
      button.removeAttribute("aria-busy");
    }
  };
  $all("[data-make]", root).forEach((button) => button.addEventListener("click", () => make(button.dataset.make, button)));
  $all("input,select", root).forEach((element) => element.addEventListener("input", describe));
  describe();
};

export default init;
