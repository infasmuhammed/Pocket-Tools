// Reads and removes the hidden data in image files, without decoding the picture:
// the compressed image bytes are copied as they are, so quality never changes.
//
//   scan(bytes)          -> { type, items }   what the file says about you
//   clean(bytes, keep)   -> { type, bytes }   the same picture without it
//
// Cleaning keeps a short list of parts a viewer needs and drops everything else,
// so data this file has never heard of is removed too.
// Runs in browsers and in Node (tests/clean-tools.test.mjs).

export const GROUPS = [
  { id: "location", label: "Location" },
  { id: "ai", label: "AI labels" },
  { id: "person", label: "People and copyright" },
  { id: "device", label: "Camera and device" },
  { id: "date", label: "Dates" },
  { id: "software", label: "Software and editing" },
  { id: "notes", label: "Comments, changes and attachments" },
  { id: "hidden", label: "Hidden files and previews" },
  { id: "other", label: "Other details" },
  { id: "display", label: "Needed to show the file" },
  { id: "review", label: "Not removed: check these yourself" },
];

export const TYPES = {
  jpg: { label: "JPG", mime: "image/jpeg", ext: "jpg" },
  png: { label: "PNG", mime: "image/png", ext: "png" },
  webp: { label: "WebP", mime: "image/webp", ext: "webp" },
  gif: { label: "GIF", mime: "image/gif", ext: "gif" },
  heic: { label: "HEIC", mime: "image/heic", ext: "heic" },
  avif: { label: "AVIF", mime: "image/avif", ext: "avif" },
  tiff: { label: "TIFF", mime: "image/tiff", ext: "tif" },
  pdf: { label: "PDF", mime: "application/pdf", ext: "pdf" },
  docx: { label: "Word", mime: "application/vnd.openxmlformats-officedocument.wordprocessingml.document", ext: "docx" },
  xlsx: { label: "Excel", mime: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", ext: "xlsx" },
  pptx: { label: "PowerPoint", mime: "application/vnd.openxmlformats-officedocument.presentationml.presentation", ext: "pptx" },
  mp4: { label: "MP4", mime: "video/mp4", ext: "mp4" },
  mov: { label: "MOV", mime: "video/quicktime", ext: "mov" },
  m4a: { label: "M4A", mime: "audio/mp4", ext: "m4a" },
  mp3: { label: "MP3", mime: "audio/mpeg", ext: "mp3" },
};

export class MetadataError extends Error {}
const unreadable = (what) => new MetadataError(`This ${what} file is damaged or not valid, so it was left alone.`);

// ---------- bytes ----------

export const u16 = (b, o, le = false) => (le ? b[o] | (b[o + 1] << 8) : (b[o] << 8) | b[o + 1]);
export const u32 = (b, o, le = false) => (le ? (b[o] | (b[o + 1] << 8) | (b[o + 2] << 16) | (b[o + 3] << 24)) : ((b[o] << 24) | (b[o + 1] << 16) | (b[o + 2] << 8) | b[o + 3])) >>> 0;
export const put16 = (b, o, v, le = false) => { b[le ? o : o + 1] = v & 255; b[le ? o + 1 : o] = (v >>> 8) & 255; };
export const put32 = (b, o, v, le = false) => { for (let i = 0; i < 4; i += 1) b[le ? o + i : o + 3 - i] = (v >>> (8 * i)) & 255; };
const latin1 = (b, from = 0, to = b.length) => { let s = ""; for (let i = from; i < to; i += 8192) s += String.fromCharCode(...b.subarray(i, Math.min(to, i + 8192))); return s; };
const ascii = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const starts = (b, o, text) => { for (let i = 0; i < text.length; i += 1) if (b[o + i] !== text.charCodeAt(i)) return false; return true; };

export function concat(parts) {
  const out = new Uint8Array(parts.reduce((total, part) => total + part.length, 0));
  let at = 0;
  for (const part of parts) { out.set(part, at); at += part.length; }
  return out;
}

export function decodeText(b) {
  let text;
  try { text = new TextDecoder("utf-8", { fatal: true }).decode(b); } catch { text = latin1(b); }
  return text.replace(/\0+$/, "").trim();
}

export function sizeLabel(bytes) {
  if (bytes < 1024) return `${bytes} bytes`;
  return bytes < 1048576 ? `${Math.round(bytes / 1024)} KB` : `${(bytes / 1048576).toFixed(1)} MB`;
}

async function inflate(b, limit = 4 * 1048576) {
  const reader = new Blob([b]).stream().pipeThrough(new DecompressionStream("deflate")).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value);
    total += value.length;
    if (total > limit) { reader.cancel().catch(() => {}); break; }
  }
  return concat(parts);
}

let crcTable = null;
function crcOf(part, start) {
  if (!crcTable) crcTable = Uint32Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k += 1) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
  let crc = start;
  for (let i = 0; i < part.length; i += 1) crc = crcTable[(crc ^ part[i]) & 255] ^ (crc >>> 8);
  return crc;
}
export const crc32 = (...parts) => (parts.reduce((crc, part) => crcOf(part, crc), 0xffffffff) ^ 0xffffffff) >>> 0;

export function detectType(b) {
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "jpg";
  if (starts(b, 0, "\x89PNG\r\n\x1a\n")) return "png";
  if (starts(b, 0, "RIFF") && starts(b, 8, "WEBP")) return "webp";
  if (starts(b, 0, "GIF87a") || starts(b, 0, "GIF89a")) return "gif";
  if (starts(b, 0, "II*\0") || starts(b, 0, "MM\0*")) return "tiff";
  if (starts(b, 4, "ftyp")) {
    const brands = latin1(b, 8, Math.min(u32(b, 0), 256, b.length));
    if (/avi[fs]/.test(brands)) return "avif";
    if (/hei[cxms]|hev[cx]|mif1|msf1/.test(brands)) return "heic";
  }
  return null;
}

// ---------- collecting what was found ----------

const AI_SOURCE = {
  trainedalgorithmicmedia: "Made with AI",
  compositewithtrainedalgorithmicmedia: "Edited with AI",
  compositesynthetic: "Includes AI-made parts",
  algorithmicmedia: "Made by software",
};
const AI_NAMES = /\b(openai|chatgpt|gpt-?\d|dall[\s·.-]?e|midjourney|stable[\s-]?diffusion|sdxl|comfyui|automatic1111|invokeai|novelai|firefly|gemini|google ai|imagen|ideogram|leonardo\.?ai|microsoft designer|bing image creator|meta ai|grok|black forest labs|flux\.?1|recraft|adobe sensei|sora|veo ?\d|runway(?:ml)?|kling|luma ai|elevenlabs|suno|udio)\b/i;
const AI_KEYS = /^(parameters|prompt|workflow|negative[ _]prompt|sd-metadata|invokeai_metadata|invokeai_graph|dream|generation_data|aigc)$/i;
// Text that Stable Diffusion tools and Midjourney leave in comments and descriptions.
const AI_SETTINGS = /\bSteps: \d+, Sampler: |\bJob ID: [0-9a-f]{8}-/;

export function collector() {
  const items = [];
  return {
    items,
    add(group, label, value, extra = {}) {
      let text = String(value ?? "").replace(/[\0-\x08\x0b-\x1f]+/g, " ").trim();
      if (!text) return;
      let into = group;
      if (group !== "display" && group !== "location" && (AI_KEYS.test(extra.key || label) || AI_SETTINGS.test(text) || (["software", "person", "device"].includes(group) && AI_NAMES.test(text)))) into = "ai";
      const source = /digitalsourcetype\/(\w+)/i.exec(text) || (/source ?type/i.test(label) && /^(\w+)$/.exec(text));
      if (source) {
        const made = AI_SOURCE[source[1].toLowerCase()];
        into = made ? "ai" : "other"; // a camera photo can carry this field too
        text = made || (source[1] === "digitalCapture" ? "Taken with a camera" : source[1]);
      }
      if (text.length > 4000) text = `${text.slice(0, 4000)}…`;
      if (!items.some((item) => item.group === into && item.label === label && item.value === text)) items.push({ group: into, label, value: text, ...extra });
    },
  };
}

// ---------- EXIF (TIFF structure) ----------

const TYPE_SIZE = [0, 1, 1, 2, 4, 8, 1, 1, 2, 4, 8, 4, 8, 4];
const TAGS = {
  269: ["other", "Document name"], 270: ["other", "Description"], 271: ["device", "Camera maker"], 272: ["device", "Camera model"],
  285: ["other", "Page name"], 305: ["software", "Software"], 306: ["date", "Last changed"], 315: ["person", "Author", "artist"], 316: ["device", "Computer"],
  700: null, 33432: ["person", "Copyright", "copyright"], 33434: ["device", "Exposure time"], 33437: ["device", "Aperture"], 34850: ["device", "Exposure program"],
  34855: ["device", "ISO"], 36864: null, 36867: ["date", "Date taken", "taken"], 36868: ["date", "Date digitised"], 36880: ["date", "Time zone"], 36881: ["date", "Time zone"], 36882: ["date", "Time zone"],
  37121: null, 37122: null, 37377: ["device", "Shutter speed value"], 37378: ["device", "Aperture value"], 37379: ["device", "Brightness value"], 37380: ["device", "Exposure bias"],
  37381: ["device", "Max aperture"], 37382: ["device", "Subject distance"], 37383: ["device", "Metering mode"], 37384: ["device", "Light source"], 37385: ["device", "Flash"], 37386: ["device", "Focal length"], 37396: ["device", "Subject area"],
  37500: ["device", "Maker notes"], 37510: ["other", "Comment"], 37520: ["date", "Fraction of a second"], 37521: ["date", "Fraction of a second"], 37522: ["date", "Fraction of a second"],
  40091: ["other", "Title"], 40092: ["other", "Comment"], 40093: ["person", "Author", "artist"], 40094: ["other", "Keywords"], 40095: ["other", "Subject"],
  40960: null, 40961: null, 40962: null, 40963: null, 40965: null, 41486: ["device", "Focal plane X resolution"], 41487: ["device", "Focal plane Y resolution"], 41488: null,
  41495: ["device", "Sensor type"], 41728: ["other", "File source"], 41729: ["other", "Scene type"], 41985: ["other", "Custom processing"], 41986: ["device", "Exposure mode"], 41987: ["device", "White balance"], 41988: ["device", "Digital zoom"], 41989: ["device", "Focal length (35 mm)"], 41990: ["other", "Scene capture type"],
  42016: ["other", "Unique image ID"], 42032: ["person", "Camera owner"], 42033: ["device", "Camera serial number"], 42034: ["device", "Lens details"], 42035: ["device", "Lens maker"], 42036: ["device", "Lens model"], 42037: ["device", "Lens serial number"],
  42080: null, 50341: null,
};
const GPS_TAGS = { 5: null, 6: null, 7: "GPS time (UTC)", 12: null, 13: "Speed", 14: null, 15: "Direction of travel", 16: null, 17: "Direction the camera faced", 18: "Map datum", 27: "Location method", 28: "Area", 29: "GPS date", 31: "Location accuracy (m)" };
// What a TIFF image needs to be drawn. Everything else can go.
const TIFF_KEEP = new Set([254, 255, 256, 257, 258, 259, 262, 263, 264, 265, 266, 273, 274, 277, 278, 279, 280, 281, 282, 283, 284, 286, 287, 288, 289, 290, 291, 292, 293, 296, 297, 301, 317, 318, 319, 320, 321, 322, 323, 324, 325, 326, 327, 328, 330, 332, 334, 336, 338, 339, 340, 341, 342, 343, 344, 345, 346, 347, 351, 512, 513, 514, 515, 517, 518, 519, 520, 521, 529, 530, 531, 532, 34675, 50674]);

// Lists every entry in every IFD. Offsets are relative to `base`.
function readTiff(b, base = 0, end = b.length) {
  const le = b[base] === 0x49;
  if (!(starts(b, base, "II*\0") || starts(b, base, "MM\0*"))) return null;
  const entries = [];
  const ifds = [];
  const seen = new Set();
  const walk = (offset, name) => {
    let next = offset;
    let index = 0;
    while (next && !seen.has(next) && ifds.length < 512) {
      seen.add(next);
      const at = base + next;
      if (at + 2 > end) return;
      const count = u16(b, at, le);
      if (at + 2 + count * 12 > end) return;
      const ifd = { name: name === "main" && index > 0 ? "next" : name, at, count };
      ifds.push(ifd);
      const children = [];
      for (let i = 0; i < count; i += 1) {
        const entryAt = at + 2 + i * 12;
        const tag = u16(b, entryAt, le);
        const type = u16(b, entryAt + 2, le);
        const n = u32(b, entryAt + 4, le);
        const size = (TYPE_SIZE[type] || 0) * n;
        const valueAt = size <= 4 ? entryAt + 8 : base + u32(b, entryAt + 8, le);
        const entry = { ifd, tag, type, count: n, size, at: entryAt, valueAt, ok: size > 0 && valueAt + size <= end };
        entries.push(entry);
        if (tag === 34665 && entry.ok) children.push([u32(b, valueAt, le), "exif"]);
        if (tag === 34853 && entry.ok) children.push([u32(b, valueAt, le), "gps"]);
        if (tag === 40965 && entry.ok) children.push([u32(b, valueAt, le), "interop"]);
        if (tag === 330 && entry.ok) for (let k = 0; k < Math.min(n, 32); k += 1) children.push([u32(b, valueAt + k * 4, le), "sub"]);
      }
      const nextAt = at + 2 + count * 12;
      next = nextAt + 4 <= end && (name === "main" || name === "sub") ? u32(b, nextAt, le) : 0;
      index += 1;
      for (const [child, childName] of children) walk(child, childName);
    }
  };
  walk(u32(b, base + 4, le), "main");
  return { le, base, entries, ifds };
}

function numbers(b, entry, le) {
  const out = [];
  for (let i = 0; i < Math.min(entry.count, 16); i += 1) {
    const at = entry.valueAt + i * TYPE_SIZE[entry.type];
    if (entry.type === 5 || entry.type === 10) {
      const signed = entry.type === 10;
      const [x, y] = [u32(b, at, le), u32(b, at + 4, le)].map((v) => (signed ? v | 0 : v));
      out.push(y ? x / y : NaN);
    } else if (entry.type === 3) out.push(u16(b, at, le));
    else if (entry.type === 8) out.push((u16(b, at, le) << 16) >> 16);
    else if (entry.type === 4 || entry.type === 13) out.push(u32(b, at, le));
    else if (entry.type === 9) out.push(u32(b, at, le) | 0);
    else out.push(b[at]);
  }
  return out;
}

const short = (n) => (Number.isFinite(n) ? String(Math.round(n * 10000) / 10000) : "");

function entryText(b, entry, le) {
  const raw = b.subarray(entry.valueAt, entry.valueAt + entry.size);
  if (entry.type === 2) return decodeText(raw);
  if (entry.tag >= 40091 && entry.tag <= 40095) return new TextDecoder("utf-16le").decode(raw).replace(/\0+$/, "");
  if (entry.tag === 37510 || entry.tag === 27 || entry.tag === 28) {
    const code = latin1(raw, 0, 8);
    const body = raw.subarray(8);
    if (code.startsWith("UNICODE")) {
      // Usually the file's byte order, but writers disagree: pick the order that reads as text.
      const big = body.filter((v, i) => i % 2 === 0 && v === 0).length > body.length / 4;
      return new TextDecoder(big ? "utf-16be" : "utf-16le").decode(body).replace(/\0+$/, "");
    }
    return decodeText(/^(ASCII|JIS|\0{8})/.test(code) ? body : raw);
  }
  if (entry.type === 7 || entry.type === 1 || entry.type === 6) {
    return entry.count <= 8 && entry.type !== 7 ? [...raw].join(" ") : `${sizeLabel(entry.size)} of data`;
  }
  const list = numbers(b, entry, le);
  if (entry.tag === 33434 && list[0] > 0 && list[0] < 1) return `1/${Math.round(1 / list[0])} s`;
  if (entry.tag === 33437) return `f/${short(list[0])}`;
  if (entry.tag === 37386 || entry.tag === 41989) return `${short(list[0])} mm`;
  return list.map(short).filter(Boolean).join(", ");
}

function scanExif(b, base, end, out, { tiffFile = false } = {}) {
  const tiff = readTiff(b, base, end);
  if (!tiff) return;
  const { le } = tiff;
  const gps = {};
  for (const entry of tiff.entries) {
    if (!entry.ok) continue;
    const { ifd, tag } = entry;
    if (ifd.name === "gps") { gps[tag] = entry; continue; }
    if (ifd.name === "interop" || tag === 34665 || tag === 34853 || tag === 330) continue;
    if (tag === 274) {
      const turn = numbers(b, entry, le)[0];
      if (ifd.name === "main" && turn > 1 && turn <= 8) out.add("display", "Rotation", { 2: "Mirrored", 3: "Turned 180°", 4: "Flipped upside down", 5: "Mirrored and turned", 6: "Turned 90° right", 7: "Mirrored and turned", 8: "Turned 90° left" }[turn], { key: "orientation", raw: turn });
      continue;
    }
    if (tag === 700) { scanXmp(latin1Utf8(b.subarray(entry.valueAt, entry.valueAt + entry.size)), out); continue; }
    if (tag === 33723) { scanIptc(b.subarray(entry.valueAt, entry.valueAt + entry.size), out); continue; }
    if (tag === 34377) { scanPhotoshop(b.subarray(entry.valueAt, entry.valueAt + entry.size), out); continue; }
    if (tag === 52545) { scanC2pa(b.subarray(entry.valueAt, entry.valueAt + entry.size), out); continue; }
    if (tag === 34675) { scanIcc(b.subarray(entry.valueAt, entry.valueAt + entry.size), out); continue; }
    if (tag === 33922 || tag === 33550 || tag === 34264) { out.add("location", "Map position (GeoTIFF)", entryText(b, entry, le)); continue; }
    if (!tiffFile && ifd.name === "next") { if (tag === 514) out.add("hidden", "Small preview image", `${sizeLabel(numbers(b, entry, le)[0])}. It can show the picture from before it was edited`); continue; }
    if (TIFF_KEEP.has(tag) || TAGS[tag] === null) continue;
    const known = TAGS[tag];
    const value = entryText(b, entry, le);
    if (tag === 37500) out.add("device", "Maker notes", `${sizeLabel(entry.size)}. Private camera data, often with serial numbers`);
    else if (known) out.add(known[0], known[1], value, known[2] ? { key: known[2] } : {});
    else out.add("other", `Tag ${tag}`, value);
  }
  const degrees = (tag, refTag, negative) => {
    if (!gps[tag] || gps[tag].count < 3) return NaN;
    const [d, m, s] = numbers(b, gps[tag], le);
    const ref = gps[refTag] ? entryText(b, gps[refTag], le) : "";
    return (d + (m || 0) / 60 + (s || 0) / 3600) * (ref.toUpperCase() === negative ? -1 : 1);
  };
  const [lat, lon] = [degrees(2, 1, "S"), degrees(4, 3, "W")];
  if (Number.isFinite(lat) && Number.isFinite(lon)) out.add("location", "GPS position", `${lat.toFixed(6)}, ${lon.toFixed(6)}`, { key: "gps" });
  if (gps[6]) out.add("location", "Altitude", `${short(numbers(b, gps[6], le)[0])} m${gps[5] && b[gps[5].valueAt] === 1 ? " below sea level" : ""}`);
  for (const [tag, entry] of Object.entries(gps)) {
    if (tag <= 6 || GPS_TAGS[tag] === null) continue;
    const value = tag === "7" ? numbers(b, entry, le).map((n) => String(Math.floor(n)).padStart(2, "0")).join(":") : entryText(b, entry, le);
    out.add("location", GPS_TAGS[tag] || `GPS tag ${tag}`, value);
  }
}

// A new, tiny EXIF block with only what the user chose to keep.
function buildExif({ orientation, artist, copyright, taken }) {
  const text = (value) => { const body = new TextEncoder().encode(value); return concat([body, new Uint8Array(body.length < 4 ? 4 - body.length : 1)]); };
  const main = [];
  if (orientation > 1) main.push([274, 3, 1, orientation]);
  if (artist) main.push([315, 2, 0, text(artist)]);
  if (copyright) main.push([33432, 2, 0, text(copyright)]);
  if (taken) main.push([34665, 4, 1, "exif"]);
  if (!main.length) return null;
  const parts = [];
  const mainSize = 2 + main.length * 12 + 4;
  const exifAt = 8 + mainSize;
  let dataAt = exifAt + (taken ? 2 + 12 + 4 : 0);
  const block = (list) => {
    const out = new Uint8Array(2 + list.length * 12 + 4);
    put16(out, 0, list.length, true);
    list.forEach(([tag, type, count, value], i) => {
      const at = 2 + i * 12;
      put16(out, at, tag, true); put16(out, at + 2, type, true);
      if (value instanceof Uint8Array) {
        put32(out, at + 4, value.length, true);
        if (value.length <= 4) out.set(value, at + 8);
        else { put32(out, at + 8, dataAt, true); parts.push(value); dataAt += value.length; if (dataAt % 2) { parts.push(new Uint8Array(1)); dataAt += 1; } }
      } else {
        put32(out, at + 4, count, true);
        if (type === 3) put16(out, at + 8, value, true); else put32(out, at + 8, value === "exif" ? exifAt : value, true);
      }
    });
    return out;
  };
  const head = new Uint8Array([0x49, 0x49, 0x2a, 0, 8, 0, 0, 0]);
  const first = block(main);
  const second = taken ? block([[36867, 2, 0, text(taken)]]) : new Uint8Array(0);
  return concat([head, first, second, ...parts]);
}

// ---------- XMP, IPTC, Photoshop, C2PA, colour profile ----------

const latin1Utf8 = (b) => decodeText(b);
const XMP_NAMES = {
  "dc:creator": ["person", "Author", "artist"], "dc:rights": ["person", "Copyright", "copyright"], "dc:title": ["other", "Title"], "dc:description": ["other", "Description"], "dc:subject": ["other", "Keywords"],
  "xmp:CreatorTool": ["software", "Software"], "xmp:CreateDate": ["date", "Date created"], "xmp:ModifyDate": ["date", "Last changed"], "xmp:MetadataDate": ["date", "Details last changed"], "photoshop:DateCreated": ["date", "Date created"],
  "photoshop:Credit": ["person", "Credit"], "photoshop:Source": ["person", "Source"], "photoshop:City": ["location", "City"], "photoshop:State": ["location", "State"], "photoshop:Country": ["location", "Country"], "photoshop:History": ["software", "Editing history"],
  "Iptc4xmpExt:DigitalSourceType": ["ai", "Digital source type"], "Iptc4xmpCore:Location": ["location", "Place"], "Iptc4xmpCore:CountryCode": ["location", "Country code"],
  "tiff:Make": ["device", "Camera maker"], "tiff:Model": ["device", "Camera model"], "aux:SerialNumber": ["device", "Camera serial number"], "exifEX:BodySerialNumber": ["device", "Camera serial number"], "aux:Lens": ["device", "Lens model"], "aux:OwnerName": ["person", "Camera owner"], "exifEX:CameraOwnerName": ["person", "Camera owner"],
  "exif:GPSLatitude": ["location", "GPS latitude"], "exif:GPSLongitude": ["location", "GPS longitude"], "exif:DateTimeOriginal": ["date", "Date taken"], "mwg-rs:Name": ["person", "Named person"], "MPReg:PersonDisplayName": ["person", "Named person"],
  "pdf:Producer": ["software", "PDF made with"], "pdf:Creator": ["software", "Software"], "pdf:CreationDate": ["date", "Date created"], "pdf:ModDate": ["date", "Last changed"], "dc:format": ["other", "File type"], "pdf:Keywords": ["other", "Keywords"], "pdf:Trapped": ["other", "Trapped"], "pdfaid:part": ["other", "PDF/A level"],
  "xmpMM:DocumentID": ["software", "Document ID"], "xmpMM:InstanceID": ["software", "Version ID"], "xmpMM:OriginalDocumentID": ["software", "Original document ID"],
};
export const unxml = (s) => s.replace(/&#x([0-9a-f]+);/gi, (_, n) => String.fromCodePoint(Math.min(parseInt(n, 16), 0x10ffff))).replace(/&#(\d+);/g, (_, n) => String.fromCodePoint(Math.min(Number(n), 0x10ffff))).replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, "&");

export function scanXmp(text, out) {
  const before = out.items.length;
  const found = (raw, value) => {
    const name = raw.replace(/^xap/, "xmp"); // the name old Adobe apps used
    const clean = unxml(value).trim();
    if (!clean || /^(xmlns|xml|rdf|x):/.test(name)) return;
    const known = XMP_NAMES[name];
    if (known) out.add(known[0], known[1], clean, known[2] ? { key: known[2] } : {});
    else {
      const [space, field = ""] = name.split(":");
      const group = /gps/i.test(field) ? "location" : /date|when/i.test(field) ? "date" : /^(xmpMM|stEvt|stRef|crs|photoshop)$/.test(space) ? "software" : /^(tiff|exif|aux|exifEX)$/.test(space) ? "device" : "other";
      // Photoshop's history also has "parameters", which are not AI settings.
      out.add(group, name, clean, space === "stEvt" ? {} : { key: field });
    }
  };
  const stack = [];
  const re = /<(\/?)([\w.-]+:[\w.-]+|[\w.-]+)((?:\s+[\w:.-]+\s*=\s*(?:"[^"]*"|'[^']*'))*)\s*(\/?)>([^<]*)/g;
  let match;
  let steps = 0;
  while ((match = re.exec(text)) && steps < 20000) {
    steps += 1;
    const [, close, name, attributes, selfClose, body] = match;
    if (close) { stack.pop(); continue; }
    for (const [, key, a, c] of attributes.matchAll(/([\w:.-]+)\s*=\s*(?:"([^"]*)"|'([^']*)')/g)) if (key.includes(":")) found(key, a ?? c ?? "");
    const owner = /^rdf:/.test(name) ? [...stack].reverse().find((n) => !/^(rdf|x):/.test(n)) : name;
    if (body.trim() && owner) found(owner, body);
    if (!selfClose) stack.push(name);
  }
  if (out.items.length === before && text.length) out.add("other", "XMP details", sizeLabel(text.length));
}

const IPTC = { 5: ["other", "Title"], 25: ["other", "Keywords"], 40: ["other", "Instructions"], 55: ["date", "Date created"], 60: ["date", "Time created"], 62: ["date", "Date digitised"], 65: ["software", "Software"], 80: ["person", "Author", "artist"], 85: ["person", "Author's job"], 90: ["location", "City"], 92: ["location", "Place"], 95: ["location", "State"], 100: ["location", "Country code"], 101: ["location", "Country"], 105: ["other", "Headline"], 110: ["person", "Credit"], 115: ["person", "Source"], 116: ["person", "Copyright", "copyright"], 118: ["person", "Contact"], 120: ["other", "Description"], 122: ["person", "Caption writer"] };

function scanIptc(b, out) {
  let at = 0;
  while (at + 5 <= b.length && b[at] === 0x1c) {
    const size = u16(b, at + 3);
    if (size & 0x8000 || at + 5 + size > b.length) break;
    const value = b.subarray(at + 5, at + 5 + size);
    if (b[at + 1] === 2 && b[at + 2] !== 0) {
      const known = IPTC[b[at + 2]];
      out.add(known ? known[0] : "other", known ? known[1] : `IPTC field ${b[at + 2]}`, decodeText(value), known?.[2] ? { key: known[2] } : {});
    }
    at += 5 + size;
  }
}

function scanPhotoshop(b, out) {
  let at = 0;
  let other = 0;
  while (at + 12 <= b.length && starts(b, at, "8BIM")) {
    const id = u16(b, at + 4);
    const nameSize = b[at + 6] + 1;
    const sizeAt = at + 6 + nameSize + (nameSize % 2);
    const size = u32(b, sizeAt);
    const data = b.subarray(sizeAt + 4, sizeAt + 4 + size);
    if (id === 0x0404) scanIptc(data, out);
    else if (id === 0x0424) scanXmp(latin1Utf8(data), out);
    else if (id === 0x040c || id === 0x0409) out.add("hidden", "Small preview image", `${sizeLabel(size)}. It can show the picture from before it was edited`);
    else other += size;
    at = sizeAt + 4 + size + (size % 2);
  }
  if (other) out.add("software", "Photoshop data", sizeLabel(other));
}

// Content Credentials. The signed record is not decoded, only searched for the parts people care about.
export function scanC2pa(b, out) {
  const text = latin1(b.subarray(0, Math.min(b.length, 2 * 1048576)));
  out.add("ai", "Content Credentials (C2PA)", `${sizeLabel(b.length)}. A signed record of how it was made`);
  for (const [, source] of text.matchAll(/digitalsourcetype\/(\w+)/gi)) {
    const name = Object.keys(AI_SOURCE).find((key) => source.toLowerCase().startsWith(key));
    if (name) out.add("ai", "Digital source type", AI_SOURCE[name]);
  }
  const names = new Map();
  for (const [name] of text.matchAll(new RegExp(AI_NAMES.source, "gi"))) if (!names.has(name.toLowerCase()) || /[A-Z]/.test(name)) names.set(name.toLowerCase(), name);
  if (names.size) out.add("ai", "Names in the record", [...names.values()].slice(0, 6).join(", "));
}

function scanIcc(b, out) {
  let name = "";
  try {
    const count = Math.min(u32(b, 128), 100);
    for (let i = 0; i < count; i += 1) {
      const at = 132 + i * 12;
      if (!starts(b, at, "desc")) continue;
      const from = u32(b, at + 4);
      if (starts(b, from, "desc")) name = latin1(b, from + 12, from + 12 + Math.min(u32(b, from + 8), 100));
      else if (starts(b, from, "mluc")) name = new TextDecoder("utf-16be").decode(b.subarray(from + u32(b, from + 24), from + u32(b, from + 24) + Math.min(u32(b, from + 20), 200)));
    }
  } catch {}
  out.add("display", "Colour profile", name.replace(/\0/g, "").trim() || sizeLabel(b.length), { key: "icc" });
}

// ---------- JPG ----------

// Splits a JPG into segments. Scan data stays attached to its SOS segment.
function jpgSegments(b) {
  const segments = [];
  let at = 2;
  while (at < b.length) {
    if (b[at] !== 0xff) throw unreadable("JPG");
    let markerAt = at + 1;
    while (b[markerAt] === 0xff) markerAt += 1;
    const marker = b[markerAt];
    if (marker === undefined) break;
    if (marker === 0xd9) return { segments, end: markerAt + 1, complete: true };
    if ((marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) { segments.push({ marker, from: markerAt - 1, data: markerAt + 1, to: markerAt + 1 }); at = markerAt + 1; continue; }
    const size = u16(b, markerAt + 1);
    let to = markerAt + 1 + size;
    if (!(size >= 2) || to > b.length) throw unreadable("JPG");
    const data = markerAt + 3;
    const dataEnd = to;
    if (marker === 0xda) {
      while (to < b.length && !(b[to] === 0xff && b[to + 1] !== 0 && b[to + 1] !== undefined && !(b[to + 1] >= 0xd0 && b[to + 1] <= 0xd7))) to += 1;
    }
    segments.push({ marker, from: markerAt - 1, data, dataEnd, to });
    at = to;
  }
  // No end marker: browsers still show the picture, so keep what is there.
  if (!segments.some((s) => s.marker === 0xda)) throw unreadable("JPG");
  return { segments, end: b.length, complete: false };
}

const isIcc = (b, s) => s.marker === 0xe2 && starts(b, s.data, "ICC_PROFILE\0");

function scanJpg(b, out) {
  const { segments, end } = jpgSegments(b);
  const icc = [];
  const c2pa = [];
  const longXmp = [];
  for (const s of segments) {
    const body = b.subarray(s.data, s.dataEnd);
    if (s.marker === 0xe1 && starts(body, 0, "Exif\0")) scanExif(b, s.data + 6, s.dataEnd, out);
    else if (s.marker === 0xe1 && starts(body, 0, "http://ns.adobe.com/xap/1.0/\0")) scanXmp(latin1Utf8(body.subarray(29)), out);
    else if (s.marker === 0xe1 && starts(body, 0, "http://ns.adobe.com/xmp/extension/\0")) longXmp.push(body.subarray(75));
    else if (s.marker === 0xed && starts(body, 0, "Photoshop 3.0\0")) scanPhotoshop(body.subarray(14), out);
    else if (s.marker === 0xeb) c2pa.push(body.subarray(8));
    else if (isIcc(b, s)) icc.push(body.subarray(14));
    else if (s.marker === 0xe2 && starts(body, 0, "MPF\0")) out.add("hidden", "Extra pictures list", sizeLabel(body.length));
    else if (s.marker === 0xe0 && starts(body, 0, "JFIF\0")) { if (body[12] && body[13]) out.add("hidden", "Small preview image", `${body[12]} × ${body[13]} pixels`); }
    else if (s.marker === 0xe0 && starts(body, 0, "JFXX\0")) out.add("hidden", "Small preview image", sizeLabel(body.length));
    else if (s.marker === 0xee && starts(body, 0, "Adobe")) continue; // says how the colours are stored
    else if (s.marker === 0xfe) out.add("other", "Comment", decodeText(body));
    else if (s.marker >= 0xe0 && s.marker <= 0xef) out.add("other", `App data ${s.marker - 0xe0}`, `${latin1(body, 0, Math.min(24, body.length)).replace(/[^\x20-\x7e][\s\S]*/, "") || "Unknown"} (${sizeLabel(body.length)})`);
  }
  if (longXmp.length) scanXmp(latin1Utf8(concat(longXmp)), out);
  if (c2pa.length) scanC2pa(concat(c2pa), out);
  if (icc.length) scanIcc(concat(icc), out);
  if (end < b.length) scanExtra(b.subarray(end), out);
}

function scanExtra(extra, out) {
  if (extra.every((v) => v === 0)) { out.add("hidden", "Empty space after the picture", sizeLabel(extra.length)); return; }
  const text = latin1(extra.subarray(0, Math.min(extra.length, 65536)));
  const kind = /ftyp(mp4|isom|qt|avc)/.test(text) || /MotionPhoto/.test(text) ? "A short video (motion photo)" : /^\xff\xd8/.test(text) ? "Another picture, such as HDR brightness or a preview" : "Extra data";
  out.add("hidden", "After the picture", `${kind}, ${sizeLabel(extra.length)}`);
}

function cleanJpg(b, keep, exif) {
  const { segments, end, complete } = jpgSegments(b);
  const parts = [new Uint8Array([0xff, 0xd8])];
  const app1 = () => { const size = new Uint8Array([0xff, 0xe1, 0, 0]); put16(size, 2, exif.length + 8); return [size, ascii("Exif\0\0"), exif]; };
  let placed = !exif;
  for (const s of segments) {
    const jfif = s.marker === 0xe0 && starts(b, s.data, "JFIF\0");
    if (jfif) {
      if (s.dataEnd - s.data < 14) continue;
      const head = new Uint8Array(18);
      head.set([0xff, 0xe0, 0, 16]);
      head.set(b.subarray(s.data, s.data + 12), 4); // without its preview image
      parts.push(head);
      continue;
    }
    const app = s.marker >= 0xe0 && s.marker <= 0xef;
    const needed = (isIcc(b, s) && keep.color) || (s.marker === 0xee && starts(b, s.data, "Adobe"));
    if ((app && !needed) || s.marker === 0xfe) continue;
    if (!placed) { parts.push(...app1()); placed = true; }
    parts.push(b.subarray(s.from, s.to));
  }
  if (complete) parts.push(b.subarray(end - 2, end));
  return concat(parts);
}

// ---------- PNG ----------

// Capital first letter = the picture itself. The rest here only affect how it looks.
const PNG_KEEP = new Set(["tRNS", "gAMA", "cHRM", "sRGB", "iCCP", "sBIT", "bKGD", "hIST", "pHYs", "sPLT", "cICP", "mDCV", "cLLI", "mDCv", "cLLi", "acTL", "fcTL", "fdAT"]);

function pngChunks(b) {
  const chunks = [];
  let at = 8;
  while (at + 12 <= b.length) {
    const size = u32(b, at);
    const type = latin1(b, at + 4, at + 8);
    if (!/^[A-Za-z]{4}$/.test(type) || at + 12 + size > b.length) throw unreadable("PNG");
    chunks.push({ type, from: at, data: b.subarray(at + 8, at + 8 + size), to: at + 12 + size });
    at += 12 + size;
    if (type === "IEND") return { chunks, end: at };
  }
  throw unreadable("PNG");
}

const PNG_TEXT = { software: ["software", "Software"], author: ["person", "Author", "artist"], copyright: ["person", "Copyright", "copyright"], title: ["other", "Title"], description: ["other", "Description"], comment: ["other", "Comment"], "creation time": ["date", "Date created"], source: ["device", "Device"], artist: ["person", "Author", "artist"] };

async function scanPng(b, out) {
  const { chunks, end } = pngChunks(b);
  for (const { type, data } of chunks) {
    if (type === "eXIf") scanExif(data, starts(data, 0, "Exif\0\0") ? 6 : 0, data.length, out);
    else if (type === "caBX") scanC2pa(data, out);
    else if (type === "tIME") out.add("date", "Last changed", `${u16(data, 0)}-${[data[2], data[3]].map((n) => String(n).padStart(2, "0")).join("-")} ${[data[4], data[5], data[6]].map((n) => String(n).padStart(2, "0")).join(":")}`);
    else if (type === "iCCP") {
      const from = data.indexOf(0) + 2;
      try { scanIcc(await inflate(data.subarray(from)), out); } catch { out.add("display", "Colour profile", decodeText(data.subarray(0, from - 2)), { key: "icc" }); }
    } else if (["tEXt", "zTXt", "iTXt"].includes(type)) {
      const zero = data.indexOf(0);
      const key = decodeText(data.subarray(0, zero < 0 ? data.length : zero));
      let value = "";
      try {
        if (type === "tEXt") value = decodeText(data.subarray(zero + 1));
        else if (type === "zTXt") value = decodeText(await inflate(data.subarray(zero + 2)));
        else {
          const language = data.indexOf(0, zero + 3);
          const body = data.subarray(data.indexOf(0, language + 1) + 1);
          value = decodeText(data[zero + 1] ? await inflate(body) : body);
        }
      } catch { value = `${sizeLabel(data.length)} that could not be read`; }
      if (/^XML:com\.adobe\.xmp$/i.test(key)) { scanXmp(value, out); continue; }
      const known = PNG_TEXT[key.toLowerCase()];
      if (known) out.add(known[0], known[1], value, known[2] ? { key: known[2] } : {});
      else out.add("other", key || "Text", value || "(empty)", { key });
    } else if (type[0] >= "a" && !PNG_KEEP.has(type)) out.add("other", `Data block ${type}`, sizeLabel(data.length));
  }
  if (end < b.length) scanExtra(b.subarray(end), out);
}

export function pngChunk(type, data) {
  const head = new Uint8Array(8);
  put32(head, 0, data.length);
  head.set(ascii(type), 4);
  const crc = new Uint8Array(4);
  put32(crc, 0, crc32(head.subarray(4), data));
  return concat([head, data, crc]);
}

function cleanPng(b, keep, exif) {
  const { chunks } = pngChunks(b);
  const parts = [b.subarray(0, 8)];
  let placed = !exif;
  for (const chunk of chunks) {
    const needed = chunk.type[0] <= "Z" || PNG_KEEP.has(chunk.type);
    if (!needed || (chunk.type === "iCCP" && !keep.color)) continue;
    if (!placed && chunk.type === "IDAT") { parts.push(pngChunk("eXIf", exif)); placed = true; }
    parts.push(b.subarray(chunk.from, chunk.to));
  }
  return concat(parts);
}

// ---------- WebP ----------

const WEBP_KEEP = new Set(["VP8 ", "VP8L", "VP8X", "ALPH", "ANIM", "ANMF"]);

function riffChunks(b, from, to) {
  const chunks = [];
  let at = from;
  while (at + 8 <= to) {
    const size = u32(b, at + 4, true);
    if (at + 8 + size > to) throw unreadable("WebP");
    const next = Math.min(to, at + 8 + size + (size % 2));
    chunks.push({ type: latin1(b, at, at + 4), from: at, data: b.subarray(at + 8, at + 8 + size), to: next });
    at = next;
  }
  return chunks;
}

function webpChunks(b) {
  const end = 8 + u32(b, 4, true);
  if (end > b.length + 1 || end < 20) throw unreadable("WebP");
  const chunks = riffChunks(b, 12, Math.min(end, b.length));
  if (!chunks.some((c) => ["VP8 ", "VP8L", "ANMF"].includes(c.type))) throw unreadable("WebP");
  return { chunks, end: Math.min(end, b.length) };
}

function scanWebp(b, out) {
  const { chunks, end } = webpChunks(b);
  for (const { type, data } of chunks) {
    if (type === "EXIF") scanExif(data, starts(data, 0, "Exif\0\0") ? 6 : 0, data.length, out);
    else if (type === "XMP ") scanXmp(latin1Utf8(data), out);
    else if (type === "C2PA") scanC2pa(data, out);
    else if (type === "ICCP") scanIcc(data, out);
    else if (!WEBP_KEEP.has(type)) out.add("other", `Data block ${type.trim()}`, sizeLabel(data.length));
  }
  if (end < b.length) scanExtra(b.subarray(end), out);
}

function riffChunk(type, data) {
  const head = new Uint8Array(8);
  head.set(ascii(type));
  put32(head, 4, data.length, true);
  return concat([head, data, new Uint8Array(data.length % 2)]);
}

function cleanWebp(b, keep, exif) {
  const { chunks } = webpChunks(b);
  const canHoldExif = exif && chunks.some((c) => c.type === "VP8X");
  const parts = [];
  for (const chunk of chunks) {
    if (!(WEBP_KEEP.has(chunk.type) || (chunk.type === "ICCP" && keep.color))) continue;
    let { data } = chunk;
    if (chunk.type === "VP8X") {
      data = data.slice();
      data[0] &= ~(0x08 | 0x04 | (keep.color ? 0 : 0x20)); // the "has EXIF / XMP / profile" flags
      if (canHoldExif) data[0] |= 0x08;
    }
    if (chunk.type === "ANMF") {
      data = concat([data.subarray(0, 16), ...riffChunks(data, 16, data.length).filter((c) => ["ALPH", "VP8 ", "VP8L"].includes(c.type)).map((c) => riffChunk(c.type, c.data))]);
    }
    parts.push(riffChunk(chunk.type, data));
  }
  if (canHoldExif) parts.push(riffChunk("EXIF", exif));
  const body = concat(parts);
  const head = concat([ascii("RIFF"), new Uint8Array(4), ascii("WEBP")]);
  put32(head, 4, body.length + 4, true);
  return concat([head, body]);
}

// ---------- GIF ----------

function gifBlocks(b) {
  const table = (flags) => (flags & 0x80 ? 3 * 2 ** ((flags & 7) + 1) : 0);
  const skip = (from) => { let at = from; while (b[at]) at += b[at] + 1; if (at >= b.length) throw unreadable("GIF"); return at + 1; };
  const start = 13 + table(b[10]);
  const blocks = [];
  let at = start;
  while (at < b.length) {
    if (b[at] === 0x3b) return { start, blocks, end: at + 1 };
    let to;
    let kind = "image";
    if (b[at] === 0x2c) to = skip(at + 10 + table(b[at + 9]) + 1);
    else if (b[at] === 0x21) {
      to = skip(at + 2);
      kind = { 0xf9: "control", 0xfe: "comment", 0x01: "text", 0xff: latin1(b, at + 3, at + 3 + b[at + 2]) }[b[at + 1]] || "unknown";
    } else throw unreadable("GIF");
    blocks.push({ kind, from: at, to });
    at = to;
  }
  if (!blocks.some((block) => block.kind === "image")) throw unreadable("GIF");
  return { start, blocks, end: b.length };
}
const gifNeeded = (kind, keep) => ["image", "control", "text", "NETSCAPE2.0", "ANIMEXTS1.0"].includes(kind) || (kind === "ICCRGBG1012" && keep.color);

function scanGif(b, out) {
  const { blocks, end } = gifBlocks(b);
  for (const { kind, from, to } of blocks) {
    const subBlocks = (at) => { const parts = []; let p = at; while (b[p]) { parts.push(b.subarray(p + 1, p + 1 + b[p])); p += b[p] + 1; } return concat(parts); };
    if (kind === "comment") out.add("other", "Comment", decodeText(subBlocks(from + 2)));
    else if (kind === "XMP DataXMP") scanXmp(latin1Utf8(b.subarray(from + 14, Math.max(from + 14, to - 258))), out);
    else if (kind === "ICCRGBG1012") scanIcc(subBlocks(from + 14), out);
    else if (/^C2PA/.test(kind)) scanC2pa(subBlocks(from + 14), out);
    else if (!gifNeeded(kind, {})) out.add("other", `App data ${kind.replace(/[^\x20-\x7e]/g, "")}`, sizeLabel(to - from));
  }
  if (end < b.length) scanExtra(b.subarray(end), out);
}

function cleanGif(b, keep) {
  const { start, blocks } = gifBlocks(b);
  return concat([b.subarray(0, start), ...blocks.filter((block) => gifNeeded(block.kind, keep)).map((block) => b.subarray(block.from, block.to)), new Uint8Array([0x3b])]);
}

// ---------- HEIC and AVIF ----------
// These files point at their picture data by position, so nothing before it may
// move. Hidden parts are overwritten where they are instead of being cut out.

function boxes(b, from, to) {
  const list = [];
  let at = from;
  while (at + 8 <= to) {
    let size = u32(b, at);
    let head = 8;
    if (size === 1) { size = u32(b, at + 8) * 4294967296 + u32(b, at + 12); head = 16; } else if (size === 0) size = to - at;
    if (size < head || at + size > to) return { list, end: at };
    list.push({ type: latin1(b, at + 4, at + 8), from: at, data: at + head, to: at + size });
    at += size;
  }
  return { list, end: at };
}

function heifParts(b, type) {
  const { label } = TYPES[type];
  const { list, end } = boxes(b, 0, b.length);
  const meta = list.find((box) => box.type === "meta");
  if (list.some((box) => box.type === "moov")) throw new MetadataError(`Moving ${label} files are not supported yet, so it was left alone.`);
  if (!meta || !list.some((box) => box.type === "mdat" || box.type === "idat") && !boxes(b, meta.data + 4, meta.to).list.some((box) => box.type === "idat")) throw unreadable(label);
  const inner = boxes(b, meta.data + 4, meta.to).list;
  const get = (name) => inner.find((box) => box.type === name);
  const [iinf, iloc, idat] = [get("iinf"), get("iloc"), get("idat")];
  if (!iinf || !iloc) throw unreadable(label);

  const kinds = new Map();
  const infoFrom = iinf.data + (b[iinf.data] === 0 ? 6 : 8);
  for (const infe of boxes(b, infoFrom, iinf.to).list) {
    const version = b[infe.data];
    if (infe.type !== "infe" || version < 2) continue;
    const wide = version === 3;
    const id = wide ? u32(b, infe.data + 4) : u16(b, infe.data + 4);
    const typeAt = infe.data + 4 + (wide ? 4 : 2) + 2;
    const kind = latin1(b, typeAt, typeAt + 4);
    const nameEnd = b.indexOf(0, typeAt + 4);
    kinds.set(id, { kind, mime: kind === "mime" ? latin1(b, nameEnd + 1, b.indexOf(0, nameEnd + 1)) : "" });
  }

  const items = [];
  const version = b[iloc.data];
  let at = iloc.data + 4;
  const [offsetSize, lengthSize] = [b[at] >> 4, b[at] & 15];
  const [baseSize, indexSize] = [b[at + 1] >> 4, version > 0 ? b[at + 1] & 15 : 0];
  at += 2;
  const number = (size) => { let v = 0; for (let i = 0; i < size; i += 1) v = v * 256 + b[at + i]; at += size; return v; };
  const count = number(version < 2 ? 2 : 4);
  for (let i = 0; i < count && at < iloc.to; i += 1) {
    const id = number(version < 2 ? 2 : 4);
    const method = version > 0 ? number(2) & 15 : 0;
    number(2);
    const base = number(baseSize);
    const ranges = [];
    const extents = number(2);
    for (let k = 0; k < extents; k += 1) {
      number(indexSize);
      const offset = number(offsetSize);
      const length = number(lengthSize);
      const from = base + offset + (method === 1 && idat ? idat.data : 0);
      if (method > 1 || from + length > b.length) throw unreadable(label);
      ranges.push([from, from + length]);
    }
    items.push({ id, ranges, ...(kinds.get(id) || { kind: "", mime: "" }) });
  }
  // Pictures are coded items or describe how to combine them; anything else is about the picture.
  const hidden = items.filter((item) => ["Exif", "mime", "uri "].includes(item.kind));
  const top = list.filter((box) => !["ftyp", "meta", "mdat", "idat", "free", "skip"].includes(box.type));
  return { list, end, hidden, top, inner };
}

const itemBytes = (b, item) => concat(item.ranges.map(([from, to]) => b.subarray(from, to)));
const C2PA_BOX = "\xd8\xfe\xc3\xd6\x1b\x0e\x48\x3c\x92\x97\x58\x28\x87\x7e\xc4\x81";
const blank = (data) => data.every((v) => v === 0 || v === 0x20);
const emptyExif = new Uint8Array([0, 0, 0, 0, 0x49, 0x49, 0x2a, 0, 8, 0, 0, 0, 0, 0, 0, 0, 0, 0]);

function scanHeif(b, type, out) {
  const { hidden, top, end, inner } = heifParts(b, type);
  for (const item of hidden) {
    const data = itemBytes(b, item);
    if (blank(data)) continue;
    if (item.kind === "Exif") {
      const from = 4 + u32(data, 0);
      const before = out.items.length;
      scanExif(data, from, data.length, out);
      // These formats store rotation separately, so this copy is only a note.
      out.items.splice(before, Infinity, ...out.items.slice(before).filter((entry) => entry.key !== "orientation"));
    } else if (/rdf|xmp/.test(item.mime)) scanXmp(latin1Utf8(data), out);
    else out.add("other", item.mime || "Extra data", sizeLabel(data.length));
  }
  for (const box of top) {
    if (box.type === "uuid" && starts(b, box.data, C2PA_BOX)) scanC2pa(b.subarray(box.data + 16, box.to), out);
    else out.add("hidden", box.type === "mpvd" ? "Motion photo" : `Data block ${box.type.replace(/[^\x20-\x7e]/g, "?")}`, `${box.type === "mpvd" ? "A short video, " : ""}${sizeLabel(box.to - box.from)}`);
  }
  if (end < b.length) scanExtra(b.subarray(end), out);
  const iprp = inner.find((box) => box.type === "iprp");
  const ipco = iprp && boxes(b, iprp.data, iprp.to).list.find((box) => box.type === "ipco");
  const colr = ipco && boxes(b, ipco.data, ipco.to).list.find((box) => box.type === "colr" && /^(prof|rICC)$/.test(latin1(b, box.data, box.data + 4)));
  if (colr) scanIcc(b.subarray(colr.data + 4, colr.to), out);
}

function cleanHeif(b, type, exif) {
  const { list, end, hidden, top } = heifParts(b, type);
  const out = b.slice(0, end);
  for (const item of hidden) {
    const size = item.ranges.reduce((total, [from, to]) => total + to - from, 0);
    const fill = new Uint8Array(size).fill(item.kind === "Exif" ? 0 : 0x20);
    if (item.kind === "Exif") {
      const kept = exif && concat([new Uint8Array(4), exif]);
      if (kept && kept.length <= size) fill.set(kept); else if (emptyExif.length <= size) fill.set(emptyExif);
    }
    let at = 0;
    for (const [from, to] of item.ranges) { out.set(fill.subarray(at, at + to - from), from); at += to - from; }
  }
  let cut = end;
  for (const box of [...list].reverse()) {
    if (!top.includes(box)) break;
    cut = box.from; // nothing after it, so it can really go
  }
  for (const box of top) if (box.from < cut) { out.set(ascii("free"), box.from + 4); out.fill(0, box.data, box.to); }
  return out.subarray(0, cut);
}

// ---------- TIFF ----------

function checkTiff(b) {
  const tiff = readTiff(b);
  if (!tiff || !tiff.ifds.length) throw unreadable("TIFF");
  const raw = starts(b, 8, "CR") || tiff.entries.some((e) => e.tag === 50706 || (e.tag === 259 && u16(b, e.valueAt, tiff.le) === 34713) || (e.tag === 262 && [32803, 34892].includes(u16(b, e.valueAt, tiff.le))));
  if (raw) throw new MetadataError("Camera RAW files are not supported, so it was left alone.");
  if (!tiff.entries.some((e) => (e.tag === 273 || e.tag === 324) && e.ok)) throw unreadable("TIFF");
  return tiff;
}

// Same idea as HEIC: entries are taken out of each list and their values wiped in place.
function cleanTiff(b, keep) {
  const { le, ifds, entries } = checkTiff(b);
  const out = b.slice();
  const stays = (e) => ["main", "next", "sub"].includes(e.ifd.name) && ((TIFF_KEEP.has(e.tag) && (e.tag !== 34675 || keep.color)) || (keep.credit && (e.tag === 315 || e.tag === 33432)));
  for (const e of entries) if (!stays(e) && e.ok && e.size > 4) out.fill(0, e.valueAt, e.valueAt + e.size);
  for (const ifd of ifds) {
    const mine = entries.filter((e) => e.ifd === ifd);
    const kept = mine.filter(stays).map((e) => b.slice(e.at, e.at + 12));
    const listEnd = ifd.at + 2 + ifd.count * 12;
    const next = ["main", "next", "sub"].includes(ifd.name) ? b.slice(listEnd, listEnd + 4) : new Uint8Array(4);
    out.fill(0, ifd.at, Math.min(out.length, listEnd + 4));
    if (!["main", "next", "sub"].includes(ifd.name)) continue;
    put16(out, ifd.at, kept.length, le);
    kept.forEach((entry, i) => out.set(entry, ifd.at + 2 + i * 12));
    out.set(next, ifd.at + 2 + kept.length * 12);
  }
  // A wiped value must never overlap something the picture needs.
  for (const e of entries) if (stays(e) && e.ok && e.size > 4) out.set(b.subarray(e.valueAt, e.valueAt + e.size), e.valueAt);
  return out;
}

// ---------- the two things tools call ----------

const guard = async (type, work) => {
  try { return await work(); } catch (error) {
    if (error instanceof MetadataError) throw error;
    throw unreadable(TYPES[type].label);
  }
};

function typeOf(bytes) {
  const type = detectType(bytes);
  if (!type) throw new MetadataError("This file type is not supported here. Use JPG, PNG, WebP, GIF, HEIC, AVIF or TIFF. For other files, try PDF Cleaner, Office Cleaner or Video & Audio Cleaner.");
  return type;
}

const order = GROUPS.map((group) => group.id);
export const inOrder = (items) => items.sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group));

export async function scan(bytes) {
  const type = typeOf(bytes);
  const out = collector();
  await guard(type, async () => {
    if (type === "jpg") scanJpg(bytes, out);
    else if (type === "png") await scanPng(bytes, out);
    else if (type === "webp") scanWebp(bytes, out);
    else if (type === "gif") scanGif(bytes, out);
    else if (type === "tiff") { checkTiff(bytes); scanExif(bytes, 0, bytes.length, out, { tiffFile: true }); } else scanHeif(bytes, type, out);
  });
  return { type, items: inOrder(out.items) };
}

export async function clean(bytes, { color = true, credit = false, taken = false } = {}) {
  const { type, items } = await scan(bytes);
  const value = (key) => items.find((item) => item.key === key)?.value;
  const exif = buildExif({
    orientation: items.find((item) => item.key === "orientation")?.raw || 0,
    artist: credit && value("artist"), copyright: credit && value("copyright"), taken: taken && value("taken"),
  });
  const keep = { color, credit };
  const out = await guard(type, async () => {
    if (type === "jpg") return cleanJpg(bytes, keep, exif);
    if (type === "png") return cleanPng(bytes, keep, exif);
    if (type === "webp") return cleanWebp(bytes, keep, exif);
    if (type === "gif") return cleanGif(bytes, keep);
    if (type === "tiff") return cleanTiff(bytes, keep);
    return cleanHeif(bytes, type, exif);
  });
  return { type, bytes: out };
}

// A plain (uncompressed) ZIP: photos and videos don't get smaller by zipping them
// again. The files are read in pieces, so they don't have to fit in memory.
export async function makeZip(files) {
  if (files.reduce((total, { blob }) => total + blob.size + 1024, 0) > 0xffffffff) throw new MetadataError("Together these files are larger than 4 GB, which is too much for one ZIP. Download them one at a time.");
  const parts = [];
  const central = [];
  let at = 0;
  for (const { name, blob } of files) {
    const title = new TextEncoder().encode(name);
    let crc = 0xffffffff;
    for (let from = 0; from < blob.size; from += 8388608) crc = crcOf(new Uint8Array(await blob.slice(from, from + 8388608).arrayBuffer()), crc);
    crc = (crc ^ 0xffffffff) >>> 0;
    const local = new Uint8Array(30);
    put32(local, 0, 0x04034b50, true); put16(local, 4, 20, true); put16(local, 6, 0x0800, true); put16(local, 12, 0x21, true);
    put32(local, 14, crc, true); put32(local, 18, blob.size, true); put32(local, 22, blob.size, true); put16(local, 26, title.length, true);
    const entry = new Uint8Array(46);
    put32(entry, 0, 0x02014b50, true); put16(entry, 4, 20, true);
    entry.set(local.subarray(4, 30), 6);
    put32(entry, 42, at, true);
    parts.push(local, title, blob);
    central.push(entry, title);
    at += 30 + title.length + blob.size;
  }
  const end = new Uint8Array(22);
  put32(end, 0, 0x06054b50, true); put16(end, 8, files.length, true); put16(end, 10, files.length, true);
  put32(end, 12, central.reduce((total, part) => total + part.length, 0), true); put32(end, 16, at, true);
  return new Blob([...parts, ...central, end], { type: "application/zip" });
}
