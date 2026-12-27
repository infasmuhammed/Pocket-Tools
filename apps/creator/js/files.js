// Files Pocket Design makes: pictures from a canvas, icon files and ZIPs.

export function canvasToBlob(canvas, type = "image/png", quality = 0.92) {
  return new Promise((resolve, reject) => {
    canvas.toBlob((blob) => (blob ? resolve(blob) : reject(new Error("This browser could not make the picture. Try a smaller size."))), type, quality);
  });
}

export const blobToBytes = async (blob) => new Uint8Array(await blob.arrayBuffer());

export function downloadBlob(filename, blob) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking straight away can cancel the download in Safari and Firefox.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

// An .ico file with a PNG inside for each size: [{ size, bytes }].
export function makeIco(images) {
  const header = 6 + images.length * 16;
  const out = new Uint8Array(header + images.reduce((sum, image) => sum + image.bytes.length, 0));
  const view = new DataView(out.buffer);
  view.setUint16(2, 1, true);
  view.setUint16(4, images.length, true);
  let offset = header;
  images.forEach(({ size, bytes }, i) => {
    const at = 6 + i * 16;
    out[at] = size >= 256 ? 0 : size; // 0 means 256
    out[at + 1] = out[at];
    view.setUint16(at + 4, 1, true);
    view.setUint16(at + 6, 32, true);
    view.setUint32(at + 8, bytes.length, true);
    view.setUint32(at + 12, offset, true);
    out.set(bytes, offset);
    offset += bytes.length;
  });
  return out;
}

const CRC = Uint32Array.from({ length: 256 }, (_, n) => {
  let c = n;
  for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c >>> 0;
});

export function crc32(bytes) {
  let c = 0xffffffff;
  for (const byte of bytes) c = CRC[(c ^ byte) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

// A ZIP without compression, because pictures are already compressed: [{ name, bytes }].
export function makeZip(files, date = new Date()) {
  const encoder = new TextEncoder();
  const time = (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1);
  const day = ((Math.max(1980, date.getFullYear()) - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate();
  const local = [];
  const central = [];
  let offset = 0;
  for (const file of files) {
    const name = encoder.encode(file.name);
    const bytes = typeof file.bytes === "string" ? encoder.encode(file.bytes) : file.bytes;
    const crc = crc32(bytes);
    // The fields both headers share.
    const fields = (view, at) => {
      view.setUint16(at, 20, true);
      view.setUint16(at + 2, 0x0800, true); // names are UTF-8
      view.setUint16(at + 6, time, true);
      view.setUint16(at + 8, day, true);
      view.setUint32(at + 10, crc, true);
      view.setUint32(at + 14, bytes.length, true);
      view.setUint32(at + 18, bytes.length, true);
      view.setUint16(at + 22, name.length, true);
    };
    const head = new Uint8Array(30 + name.length);
    const headView = new DataView(head.buffer);
    headView.setUint32(0, 0x04034b50, true);
    fields(headView, 4);
    head.set(name, 30);
    const entry = new Uint8Array(46 + name.length);
    const entryView = new DataView(entry.buffer);
    entryView.setUint32(0, 0x02014b50, true);
    entryView.setUint16(4, 20, true);
    fields(entryView, 6);
    entryView.setUint32(42, offset, true);
    entry.set(name, 46);
    local.push(head, bytes);
    central.push(entry);
    offset += head.length + bytes.length;
  }
  const size = central.reduce((sum, entry) => sum + entry.length, 0);
  const end = new Uint8Array(22);
  const endView = new DataView(end.buffer);
  endView.setUint32(0, 0x06054b50, true);
  endView.setUint16(8, files.length, true);
  endView.setUint16(10, files.length, true);
  endView.setUint32(12, size, true);
  endView.setUint32(16, offset, true);
  const out = new Uint8Array(offset + size + 22);
  let at = 0;
  for (const part of [...local, ...central, end]) { out.set(part, at); at += part.length; }
  return out;
}

// Two files with the same name in one ZIP would overwrite each other.
export function uniqueName(name, used) {
  const dot = name.lastIndexOf(".");
  const [stem, ending] = dot > 0 ? [name.slice(0, dot), name.slice(dot)] : [name, ""];
  let result = name;
  for (let n = 2; used.has(result.toLowerCase()); n += 1) result = `${stem}-${n}${ending}`;
  used.add(result.toLowerCase());
  return result;
}
