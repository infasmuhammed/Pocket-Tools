// Reads and removes the hidden data in video and sound files: MP4, MOV, M4V,
// M4A (one family, built from "boxes") and MP3.
//
//   scan(file)         -> { type, items }
//   clean(file, keep)  -> { type, blob }     keep: { title, credit }
//
// Videos can be larger than the memory a browser gets, so `file` is a Blob and
// only its index and notes are read. In MP4 and MOV files the index says at
// which byte every picture and sound starts. So nothing is moved: hidden parts
// are overwritten with zeros where they are, and marked as free space.
import { MetadataError, collector, concat, decodeText, detectType, inOrder, put16, put32, scan as scanPicture, scanC2pa, scanXmp, sizeLabel, u16, u32 } from "./metadata.js?v=2834444a90";

const DAMAGED = "This file is damaged or incomplete, so it was left alone.";
const WRONG_TYPE = "This file type is not supported. Use MP4, MOV, M4V, M4A or MP3.";
const PROTECTED = "This file is copy-protected, so it was left alone.";
const EXTERNAL = "This video keeps its pictures or sound in another file, so it was left alone.";
const STREAMING = "This video is saved in short pieces for streaming and has an extra data track, which this tool cannot remove yet. It was left alone.";
const MAX_INDEX = 400 * 1048576;
const MAX_MP3 = 500 * 1048576;

const read = async (file, from, to) => new Uint8Array(await file.slice(from, to).arrayBuffer());
const latin1 = (b) => { let s = ""; for (let i = 0; i < b.length; i += 8192) s += String.fromCharCode(...b.subarray(i, i + 8192)); return s; };
const ascii = (text) => Uint8Array.from(text, (c) => c.charCodeAt(0));
const u64 = (b, at) => u32(b, at) * 4294967296 + u32(b, at + 4);
const hex = (b) => [...b].map((v) => v.toString(16).padStart(2, "0")).join("");
const filled = (b) => b.some((v) => v !== 0);

// ---------- values ----------

// "+48.8584+002.2945+035/" -> "48.8584, 2.2945"
function place(text) {
  const match = /([+-]\d+(?:\.\d+)?)([+-]\d+(?:\.\d+)?)/.exec(text);
  return match ? `${Number(match[1])}, ${Number(match[2])}` : text;
}
const when = (text) => text.replace(/^(\d{4}-\d\d-\d\d)[T ](\d\d:\d\d).*$/, "$1 $2");

const NAMES = {
  title: ["other", "Title", "title"], artist: ["person", "Artist", "artist"], albumArtist: ["person", "Album artist"], author: ["person", "Author", "artist"], composer: ["person", "Composer"], copyright: ["person", "Copyright", "copyright"], publisher: ["person", "Publisher"], director: ["person", "Director"], producer: ["person", "Producer"], performers: ["person", "Performers"], owner: ["person", "Owner"],
  album: ["other", "Album"], genre: ["other", "Genre"], comment: ["other", "Comment"], description: ["other", "Description"], information: ["other", "Information"], keywords: ["other", "Keywords"], lyrics: ["other", "Lyrics"], track: ["other", "Track number"], disc: ["other", "Disc number"], rating: ["other", "Rating"],
  date: ["date", "Date"], creationdate: ["date", "Date created"], purchased: ["date", "Date bought"],
  make: ["device", "Camera maker"], model: ["device", "Camera model"], firmware: ["device", "Camera software"], lens: ["device", "Lens"],
  software: ["software", "Software"], encoder: ["software", "Software"], encodedBy: ["person", "Encoded by"],
  location: ["location", "GPS position"], placeName: ["location", "Place"],
};
const TAGS = {
  nam: "title", ART: "artist", aut: "author", art: "artist", wrt: "composer", com: "composer", cpy: "copyright", pub: "publisher", dir: "director", prd: "producer", prf: "performers", alb: "album", gen: "genre", cmt: "comment", des: "description", inf: "information", key: "keywords", lyr: "lyrics", trk: "track", day: "date", mak: "make", mod: "model", swr: "software", too: "encoder", enc: "encodedBy", xyz: "location", fmt: "software", req: "information", src: "information", wrn: "information",
};
const ITEMS = { aART: "albumArtist", cprt: "copyright", desc: "description", ldes: "description", gnre: "genre", trkn: "track", disk: "disc", keyw: "keywords", purd: "purchased", ownr: "owner", auth: "author", titl: "title", dscp: "description", perf: "performers", albm: "album", yrrc: "date", rtng: "rating", name: "title" };
const QUICKTIME = { "location.iso6709": "location", "location.name": "placeName", creationdate: "creationdate", displayname: "title", "camera.lens_model": "lens", "camera.identifier": "model" };

function add(out, kind, value) {
  const [group, label, key] = NAMES[kind];
  const text = String(value).trim();
  out.add(group, label, kind === "location" ? place(text) : group === "date" ? when(text) : text, key ? { key } : {});
}

// A name nobody has listed here: guess the group from the words in it.
function addNamed(out, name, value) {
  const short = name.replace(/^com\.(apple\.quicktime|android|apple)\./i, "");
  const kind = QUICKTIME[short.toLowerCase()] || (Object.hasOwn(NAMES, short) ? short : /manufacturer$/i.test(short) ? "make" : /\bmodel$/i.test(short) ? "model" : "");
  if (kind) { add(out, kind, value); return; }
  const group = /gps|location|latitude|longitude/i.test(short) ? "location" : /date|time$/i.test(short) ? "date" : /camera|lens|device|make/i.test(short) ? "device" : /user|owner|author|account|person/i.test(short) ? "person" : "software";
  out.add(group, short, value);
}

// iTunes notes how much silence to skip at both ends of a sound. It is only a row
// of numbers, and without it players add a short gap, so it stays.
const GAPLESS = "iTunSMPB";
function addGapless(out, value) {
  const text = value.trim();
  if (/^[0-9a-f]{8}( [0-9a-f]{8,16}){3,12}$/i.test(text)) out.add("display", "Silence to skip", "Kept, so players do not add a gap", { key: "gapless", raw: ` ${text}` });
  else out.add("other", GAPLESS, text);
}

async function addPicture(out, data, label = "Cover picture") {
  out.add("hidden", label, sizeLabel(data.length));
  if (detectType(data)) try { (await scanPicture(data)).items.forEach((item) => { if (item.group !== "display") out.add(item.group, `${label}: ${item.label}`, item.value); }); } catch {}
}

// ---------- boxes ----------

function boxes(b, from = 0, to = b.length) {
  const list = [];
  let at = from;
  while (at + 8 <= to) {
    let size = u32(b, at);
    let head = 8;
    if (size === 1 && at + 16 <= to) { size = u64(b, at + 8); head = 16; } else if (size === 0) {
      if (!filled(b.subarray(at, at + 8))) break; // QuickTime ends some lists with zeros
      size = to - at;
    }
    if (size < head || at + size > to) throw new MetadataError(DAMAGED);
    list.push({ type: latin1(b.subarray(at + 4, at + 8)), at, body: at + head, end: at + size });
    at += size;
  }
  return list;
}
const child = (b, box, ...path) => path.reduce((found, type) => found && boxes(b, found.body, found.end).find((item) => item.type === type), box);

// Turns a box into empty free space of the same size.
function blank(b, box) {
  b.set(ascii("free"), box.at + 4);
  b.fill(0, box.body, box.end);
}

async function topLevel(file) {
  const list = [];
  let at = 0;
  while (at + 8 <= file.size) {
    const h = await read(file, at, at + 16);
    let size = u32(h, 0);
    let head = 8;
    if (size === 1) { size = u64(h, 8); head = 16; } else if (size === 0) size = file.size - at;
    const type = latin1(h.subarray(4, 8));
    const valid = size >= head && /^[\w\s\xa9-]{4}$/.test(type);
    if (!valid || at + size > file.size) {
      // Leftovers after a complete file are cut off. Anything else is damage.
      if (valid && ["mdat", "moov", "moof"].includes(type)) throw new MetadataError(DAMAGED);
      if (!list.some((box) => box.type === "moov") || !list.some((box) => box.type === "mdat")) throw new MetadataError(DAMAGED);
      break;
    }
    list.push({ type, at, body: at + head, end: at + size });
    at += size;
  }
  return { list, end: list.length ? list.at(-1).end : 0 };
}

// Boxes that a player needs. Everything else is hidden data, also if it is
// something this file has never heard of.
const KEEP = {
  file: new Set(["ftyp", "styp", "moov", "mdat", "moof", "mfra", "sidx", "ssix", "pdin"]),
  moov: new Set(["mvhd", "trak", "mvex", "iods"]),
  trak: new Set(["tkhd", "tapt", "edts", "tref", "mdia", "load", "clip", "matt"]),
  mdia: new Set(["mdhd", "hdlr", "minf", "elng"]),
  minf: new Set(["vmhd", "smhd", "hmhd", "nmhd", "sthd", "gmhd", "hdlr", "dinf", "stbl"]),
};
const TRACKS = new Set(["vide", "soun", "text", "sbtl", "subt", "subp", "clcp", "auxv", "pict", "sdsm", "odsm"]);
const FREE = new Set(["free", "skip", "wide"]);
const SPHERICAL = "ffcc8263f8554a938814587a02521fdd";
const XMP = "be7acfcb97a942e89c71999491e3afac";
const C2PA = "d8fec3d61b0e483c92975828877ec481";

// ---------- reading what the hidden boxes say ----------

const itemText = (b) => {
  if (b[0] === 0xfe && b[1] === 0xff) return new TextDecoder("utf-16be").decode(b.subarray(2));
  if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b.subarray(2));
  return decodeText(b);
};

async function readItems(b, box, keys, out) {
  for (const item of boxes(b, box.body, box.end)) {
    const parts = boxes(b, item.body, item.end);
    const text = (type) => { const part = parts.find((p) => p.type === type); return part ? decodeText(b.subarray(part.body + 4, part.end)) : ""; };
    const name = keys ? keys[u32(b, item.at + 4) - 1] : item.type === "----" ? text("name") : item.type;
    for (const data of parts.filter((part) => part.type === "data")) {
      const kind = u32(b, data.body) & 0xffffff;
      const value = b.subarray(data.body + 8, data.end);
      if (!value.length || !name) continue;
      if (kind === 13 || kind === 14 || kind === 27 || name === "covr") { await addPicture(out, value); continue; }
      let shown;
      if (kind === 1) shown = itemText(value);
      else if (kind === 2) shown = new TextDecoder("utf-16be").decode(value);
      else if (["trkn", "disk"].includes(name) && value.length >= 4) shown = u16(value, 2) ? String(u16(value, 2)) : "";
      else if (value.length <= 8 && kind !== 0) shown = [21, 22, 65, 66, 67, 74, 75, 76, 77, 78].includes(kind) ? String(value.reduce((total, v) => total * 256 + v, 0)) : (kind === 23 && value.length === 4 ? String(new DataView(value.buffer, value.byteOffset).getFloat32(0)) : hex(value));
      else shown = value.length <= 8 ? (filled(value) ? String(value.reduce((total, v) => total * 256 + v, 0)) : "") : sizeLabel(value.length);
      if (name === GAPLESS) { addGapless(out, shown); continue; }
      const known = TAGS[name.replace(/^\xa9/, "")] && name.startsWith("\xa9") ? TAGS[name.slice(1)] : ITEMS[name];
      if (known) add(out, known, shown);
      else if (keys || item.type === "----") addNamed(out, name, shown);
      else if (name === "apID") out.add("person", "Store account", shown);
      else if (shown !== "0") out.add("other", `Tag ${name.trim()}`, shown);
    }
  }
}

async function readMeta(b, box, out) {
  // QuickTime leaves out the four version bytes that MP4 has.
  const from = latin1(b.subarray(box.body + 4, box.body + 8)) === "hdlr" ? box.body : box.body + 4;
  const list = boxes(b, from, box.end);
  const before = out.items.length;
  let keys = null;
  const keyBox = list.find((item) => item.type === "keys");
  if (keyBox) {
    keys = [];
    for (let at = keyBox.body + 8; at + 8 <= keyBox.end;) { const size = u32(b, at); if (size < 8) break; keys.push(decodeText(b.subarray(at + 8, at + size))); at += size; }
  }
  for (const item of list) {
    if (item.type === "ilst") await readItems(b, item, keys, out);
    else if (item.type === "ID32") await readId3(b.subarray(item.body + 6, item.end), out);
    else if (item.type === "xml ") { const text = decodeText(b.subarray(item.body + 4, item.end)); if (/<rdf:/.test(text)) scanXmp(text, out); else out.add("hidden", "Camera notes", sizeLabel(item.end - item.body)); }
  }
  if (out.items.length === before && filled(b.subarray(box.body + 40, box.end))) out.add("hidden", "Details list", sizeLabel(box.end - box.body));
}

async function readUserData(b, box, out) {
  const before = out.items.length;
  let list = [];
  try { list = boxes(b, box.body, box.end); } catch {}
  for (const item of list) {
    const data = b.subarray(item.body, item.end);
    if (!data.length || !filled(data)) continue;
    if (item.type === "meta") await readMeta(b, item, out);
    else if (item.type.startsWith("\xa9")) {
      // One or more texts, each with its length and language in front.
      for (let at = 0; at + 4 <= data.length;) {
        const size = u16(data, at);
        const text = at + 4 + size <= data.length ? itemText(data.subarray(at + 4, at + 4 + size)) : itemText(data.subarray(at));
        const kind = TAGS[item.type.slice(1)];
        if (kind) add(out, kind, text); else out.add("other", `Tag ${item.type.slice(1)}`, text);
        if (!size) break;
        at += 4 + size;
      }
    } else if (item.type === "XMP_") scanXmp(decodeText(data), out);
    else if (item.type === "loci") {
      const end = data.indexOf(0, 6);
      if (end > 0 && end + 10 <= data.length) {
        const degrees = (at) => (u32(data, at) | 0) / 65536;
        out.add("location", "GPS position", `${+degrees(end + 6).toFixed(6)}, ${+degrees(end + 2).toFixed(6)}`);
        out.add("location", "Place", decodeText(data.subarray(6, end)));
      }
    } else if (item.type === "name") add(out, "title", decodeText(data));
    else if (ITEMS[item.type] && data.length > 6 && !["trkn", "disk", "gnre", "rtng"].includes(item.type)) add(out, ITEMS[item.type], item.type === "yrrc" ? u16(data, 4) : itemText(data.subarray(6)));
    else if (item.type === "chpl") out.add("other", "Chapter list", sizeLabel(data.length));
    else if (item.type === "uuid") readUuid(b, item, out);
    else if (FREE.has(item.type)) readFree(data, out);
    else {
      const printable = /^[\x20-\x7e]{3,200}\0*$/.exec(latin1(data.subarray(0, 220)))?.[0];
      out.add(/^(CAME|FIRM|LENS|CNTH|CNCV|manu|modl)$/.test(item.type) ? "device" : "hidden", `Camera or app data ${item.type.trim()}`, printable || sizeLabel(data.length));
      const jpg = latin1(data.subarray(0, 4096)).indexOf("\xff\xd8\xff");
      if (jpg >= 0) await addPicture(out, data.subarray(jpg), "Small preview image");
    }
  }
  if (out.items.length === before && !list.length && filled(b.subarray(box.body, box.end))) out.add("hidden", "Camera or app data", sizeLabel(box.end - box.body));
}

function readUuid(b, box, out) {
  const id = hex(b.subarray(box.body, box.body + 16));
  const data = b.subarray(box.body + 16, box.end);
  if (id === XMP) scanXmp(decodeText(data), out);
  else if (id === C2PA) scanC2pa(data, out);
  else if (id !== SPHERICAL) out.add("hidden", "Camera or app data", sizeLabel(data.length));
}

// The note that makes a 360 degree video turn. Only the values players need are
// written again, padded to the old length.
const VIEW = /<GSpherical:(Spherical|Stitched|ProjectionType|StereoMode|SourceCount|Initial\w+|Cropped\w+|FullPano\w+)>\s*([a-z0-9.-]{1,24})\s*<\/GSpherical:\1>/gi;
const plain = (text) => text.replace(/[\s\0]+/g, "");
function viewNote(xml) {
  const values = [...xml.matchAll(VIEW)].map(([, name, value]) => `<GSpherical:${name}>${value}</GSpherical:${name}>`);
  return values.length ? `<?xml version="1.0"?><rdf:SphericalVideo xmlns:rdf="http://www.w3.org/1999/02/22-rdf-syntax-ns#" xmlns:GSpherical="http://ns.google.com/videos/1.0/spherical/">${values.join("")}</rdf:SphericalVideo>` : "";
}

function readFree(data, out) {
  if (!filled(data)) return;
  const text = /[\x20-\x7e]{6,300}/.exec(latin1(data.subarray(0, 4096)))?.[0];
  out.add(text ? "software" : "hidden", text ? "Note in unused space" : "Unused data", text || sizeLabel(data.length));
}

// ---------- tracks ----------

const YEAR_1904 = Date.UTC(1904, 0, 1);
function readDates(b, box, out) {
  const long = b[box.body] === 1;
  const [created, changed] = long ? [u64(b, box.body + 4), u64(b, box.body + 12)] : [u32(b, box.body + 4), u32(b, box.body + 8)];
  const show = (value) => { const date = new Date(YEAR_1904 + value * 1000); return Number.isNaN(date.getTime()) ? "Yes" : date.toISOString().slice(0, 16).replace("T", " "); };
  if (created) out.add("date", "Date created", show(created));
  if (changed) out.add("date", "Last changed", show(changed));
}
const blankDates = (b, box) => b.fill(0, box.body + 4, box.body + (b[box.body] === 1 ? 20 : 12));

function handlerName(b, box) {
  let name = b.subarray(Math.min(box.body + 24, box.end), box.end);
  if (name.length > 1 && name[0] === name.length - 1) name = name.subarray(1); // QuickTime puts the length first
  return decodeText(name);
}
// Players use these two names to recognise very old formats.
const NEEDED_NAME = /^\W?(Planar Y'CbCr|Sorenson)/;

// Where the pieces of a track are in the file.
function chunks(b, stbl) {
  const table = Object.fromEntries(boxes(b, stbl.body, stbl.end).map((box) => [box.type, box]));
  const { stsc, stsz, stz2 } = table;
  const offsets = table.stco || table.co64;
  if (!stsc || !offsets || !(stsz || stz2)) throw new MetadataError(DAMAGED);
  const wide = Boolean(table.co64);
  const count = u32(b, offsets.body + 4);
  const samples = u32(b, (stsz || stz2).body + 8);
  const same = stsz ? u32(b, stsz.body + 4) : 0;
  const bits = stz2 ? b[stz2.body + 7] : 32;
  const from = (stsz || stz2).body + 12;
  if (offsets.body + 8 + count * (wide ? 8 : 4) > offsets.end || (!same && from + (samples * bits) / 8 > (stsz || stz2).end + 1)) throw new MetadataError(DAMAGED);
  const size = (i) => {
    if (same) return same;
    if (bits === 32) return u32(b, from + i * 4);
    if (bits === 16) return u16(b, from + i * 2);
    if (bits === 8) return b[from + i];
    return i % 2 ? b[from + (i >> 1)] & 15 : b[from + (i >> 1)] >> 4;
  };
  const runs = u32(b, stsc.body + 4);
  const list = [];
  let sample = 0;
  let run = 0;
  for (let i = 0; i < count; i += 1) {
    while (run + 1 < runs && u32(b, stsc.body + 8 + (run + 1) * 12) <= i + 1) run += 1;
    const per = u32(b, stsc.body + 8 + run * 12 + 4);
    const at = wide ? u64(b, offsets.body + 8 + i * 8) : u32(b, offsets.body + 8 + i * 4);
    let length = 0;
    if (same) { const n = Math.min(per, samples - sample); length = n * same; sample += n; } else for (let n = 0; n < per && sample < samples; n += 1) { length += size(sample); sample += 1; }
    if (length > 0) list.push([at, at + length]);
  }
  return { list, first: samples ? size(0) : 0, same: Boolean(same) };
}

function readTrack(b, trak) {
  const mdia = child(b, trak, "mdia");
  const hdlr = mdia && child(b, mdia, "hdlr");
  const stbl = mdia && child(b, mdia, "minf", "stbl");
  const tkhd = child(b, trak, "tkhd");
  const stsd = stbl && child(b, stbl, "stsd");
  if (!tkhd || !hdlr || !stsd) throw new MetadataError(DAMAGED);
  const handler = latin1(b.subarray(hdlr.body + 8, hdlr.body + 12));
  const entries = boxes(b, stsd.body + 8, stsd.end);
  if (entries.some((entry) => /^(drm[is]|enc[avst]|p608)$/.test(entry.type))) throw new MetadataError(PROTECTED);
  const dref = child(b, mdia, "minf", "dinf", "dref");
  // The last flag says "the data is in this file".
  const outside = dref && boxes(b, dref.body + 8, dref.end).some((box) => !(b[box.body + 3] & 1));
  return { trak, handler, stbl, entries, outside, id: u32(b, tkhd.body + (b[tkhd.body] === 1 ? 20 : 12)), keep: TRACKS.has(handler), hdlr };
}

// Joins ranges that touch, so a long video gives a short list.
function join(ranges) {
  const out = [];
  for (const [from, to] of ranges.sort((x, y) => x[0] - y[0])) {
    if (out.length && from <= out.at(-1)[1]) out.at(-1)[1] = Math.max(out.at(-1)[1], to);
    else out.push([from, to]);
  }
  return out;
}
// What is left of `ranges` after taking out `minus` (both joined).
function subtract(ranges, minus) {
  const out = [];
  let i = 0;
  for (let [from, to] of ranges) {
    while (i < minus.length && minus[i][1] <= from) i += 1;
    for (let n = i; n < minus.length && minus[n][0] < to; n += 1) {
      if (minus[n][0] > from) out.push([from, minus[n][0]]);
      from = Math.max(from, minus[n][1]);
    }
    if (from < to) out.push([from, to]);
  }
  return out;
}

async function openMovie(file) {
  const { list, end } = await topLevel(file);
  const moovBox = list.find((box) => box.type === "moov");
  if (!moovBox) throw new MetadataError(list.some((box) => box.type === "mdat") ? "This video has no index, usually because the recording was cut off. It was left alone." : WRONG_TYPE);
  if (moovBox.end - moovBox.at > MAX_INDEX) throw new MetadataError("This file needs more memory than the browser allows.");
  const b = await read(file, moovBox.at, moovBox.end);
  const moov = { at: 0, body: moovBox.body - moovBox.at, end: b.length };
  const inside = boxes(b, moov.body, moov.end);
  if (!inside.some((box) => box.type === "mvhd")) throw new MetadataError(inside.some((box) => box.type === "cmov") ? "This old kind of MOV file is not supported." : DAMAGED);
  const tracks = inside.filter((box) => box.type === "trak").map((trak) => readTrack(b, trak));
  if (tracks.some((track) => track.outside)) throw new MetadataError(EXTERNAL);
  const pieces = list.some((box) => box.type === "moof");
  if (pieces && tracks.some((track) => !track.keep)) throw new MetadataError(STREAMING);

  // Bytes in the media part that no player will ever show or play.
  const media = list.filter((box) => box.type === "mdat").map((box) => [box.body, box.end]);
  for (const track of tracks) track.chunks = chunks(b, track.stbl);
  const kept = join(tracks.filter((track) => track.keep).flatMap((track) => track.chunks.list));
  // Uncompressed sound counts in a way that can't be measured here. Then only
  // take out what surely belongs to a data track.
  const measured = tracks.every((track) => !(track.keep && track.handler === "soun" && track.chunks.same));
  const loose = pieces ? [] : subtract(measured ? media : join(tracks.filter((track) => !track.keep).flatMap((track) => track.chunks.list)), kept);
  const ftyp = list[0].type === "ftyp" ? latin1(await read(file, list[0].body, Math.min(list[0].end, list[0].body + 256))) : "qt  ";
  const video = tracks.some((track) => track.handler === "vide");
  const type = ftyp.startsWith("qt  ") ? "mov" : /^M4[ABP] /.test(ftyp) || !video ? "m4a" : "mp4";
  return { file, list, end, moovBox, b, moov, inside, tracks, kept, loose, type };
}

// The first picture of a video often starts with the encoder's full settings.
async function encoderNote(movie, track) {
  const start = track.chunks.list[0]?.[0];
  if (track.handler !== "vide" || start === undefined) return null;
  const text = latin1(await read(movie.file, start, start + Math.min(track.chunks.first, 65536)));
  const match = /x26[45] [\x20-\x7e]{10,}/.exec(text);
  // Players work around faults of old encoder versions by reading this note.
  return match ? { at: start + match.index, text: match[0], needed: /^x264 - core (\d+)/.test(match[0]) && Number(/core (\d+)/.exec(match[0])[1]) < 152 } : null;
}

async function anyFilled(file, ranges) {
  for (const [from, to] of ranges) for (let at = from; at < to; at += 4194304) if (filled(await read(file, at, Math.min(to, at + 4194304)))) return true;
  return false;
}

const DATA_TRACKS = { tmcd: ["date", "Timecode track", "It can show the time of recording"], gpmd: ["location", "GoPro sensor track", "It can hold GPS positions"], camm: ["location", "Camera motion track", "It can hold GPS positions"] };
const generic = /^(VideoHandler|SoundHandler|SubtitleHandler|DataHandler)$/;

async function lookMovie(movie) {
  const { file, list, end, b, inside, tracks, loose } = movie;
  const out = collector();
  for (const box of list) {
    if (KEEP.file.has(box.type) || box.end - box.body === 0) continue;
    const data = await read(file, box.at, Math.min(box.end, box.at + 16777216));
    const local = { ...box, at: 0, body: box.body - box.at, end: data.length };
    try {
      if (FREE.has(box.type)) readFree(data.subarray(local.body), out);
      else if (box.type === "uuid") readUuid(data, local, out);
      else if (box.type === "meta") await readMeta(data, local, out);
      else if (box.type === "udta") await readUserData(data, local, out);
      else out.add("hidden", "Camera or app data", `${box.type.trim()}, ${sizeLabel(box.end - box.at)}`);
    } catch { out.add("hidden", "Camera or app data", `${box.type.trim()}, ${sizeLabel(box.end - box.at)}`); }
  }
  if (end < file.size) out.add("hidden", "Extra data after the end", sizeLabel(file.size - end));

  const hidden = async (box) => {
    if (FREE.has(box.type)) readFree(b.subarray(box.body, box.end), out);
    else if (box.type === "udta") await readUserData(b, box, out);
    else if (box.type === "meta") { try { await readMeta(b, box, out); } catch { out.add("hidden", "Details list", sizeLabel(box.end - box.at)); } } else if (box.type === "uuid") readUuid(b, box, out);
    else out.add("hidden", "Camera or app data", `${box.type.trim()}, ${sizeLabel(box.end - box.at)}`);
  };
  for (const box of inside) {
    if (box.type === "mvhd") readDates(b, box, out);
    else if (!KEEP.moov.has(box.type)) await hidden(box);
  }
  for (const track of tracks) {
    const words = latin1(b.subarray(track.stbl.body, track.stbl.end)).match(/com\.[\w.-]{6,80}/g);
    if (!track.keep) {
      const format = track.entries[0]?.type || track.handler;
      const known = DATA_TRACKS[format] || DATA_TRACKS[track.handler];
      if (known) out.add(...known);
      else out.add(/location/i.test(words?.join() || "") ? "location" : "hidden", "Data track", [...new Set(words || [])].map((word) => word.replace(/^com\.apple\.quicktime\./, "")).join(", ") || `${format.trim()}, not shown by players`);
    }
    for (const box of boxes(b, track.trak.body, track.trak.end)) {
      if (box.type === "tkhd") readDates(b, box, out);
      else if (!KEEP.trak.has(box.type)) await hidden(box);
      if (box.type === "uuid" && hex(b.subarray(box.body, box.body + 16)) === SPHERICAL) {
        const xml = latin1(b.subarray(box.body + 16, box.end));
        const note = viewNote(xml);
        const maker = /StitchingSoftware>\s*([^<\s][^<]*)</.exec(xml)?.[1];
        if (maker) out.add("software", "Software", maker);
        else if (plain(xml) !== plain(note)) out.add("hidden", "Notes about the 360° view", sizeLabel(xml.length));
        if (note) out.add("display", "360° view", "Kept, so the video can be turned around");
      }
      if (box.type !== "mdia") continue;
      for (const part of boxes(b, box.body, box.end)) {
        if (part.type === "mdhd") readDates(b, part, out);
        else if (!KEEP.mdia.has(part.type)) await hidden(part);
        else if (part.type === "minf") for (const item of boxes(b, part.body, part.end)) if (!KEEP.minf.has(item.type)) await hidden(item);
      }
    }
    const name = handlerName(b, track.hdlr);
    if (name && !generic.test(name)) out.add("software", "Track label", name);
    if (track.handler === "vide") {
      for (const entry of track.entries) {
        const size = Math.min(b[entry.at + 50], 31);
        const coder = entry.end >= entry.at + 82 ? decodeText(b.subarray(entry.at + 51, entry.at + 51 + size)) : "";
        if (coder) out.add(NEEDED_NAME.test(coder) ? "display" : "software", "Video encoder", coder);
      }
      const note = track.keep && await encoderNote(movie, track);
      if (note) out.add(note.needed ? "review" : "software", "Video encoder settings", note.text.trim());
    }
    const matrix = child(b, track.trak, "tkhd");
    const at = matrix.body + (b[matrix.body] === 1 ? 52 : 40);
    const turn = { "0,1": "Turned 90° right", "-1,0": "Turned upside down", "0,-1": "Turned 90° left" }[[u32(b, at) | 0, u32(b, at + 4) | 0].map((v) => Math.round(v / 65536)).join()];
    if (track.handler === "vide" && turn) out.add("display", "Rotation", turn);
  }
  if (tracks.every((track) => track.keep) && await anyFilled(file, loose)) out.add("hidden", "Leftover data", `Up to ${sizeLabel(loose.reduce((total, [from, to]) => total + to - from, 0))} that no player shows`);
  return inOrder(out.items);
}

// A small new list for what the user chose to keep.
// `pad` adds zeros inside, to fill a gap too small to be marked as free space.
function details(type, { title, artist, copyright, gapless }, pad = 0) {
  const make = (name, ...parts) => { const body = concat(parts); const head = new Uint8Array(8); put32(head, 0, body.length + 8); head.set(ascii(name), 4); return concat([head, body]); };
  const values = [["\xa9nam", title], ["\xa9ART", artist], [type === "mov" ? "\xa9cpy" : "cprt", copyright]].filter(([, value]) => value);
  if (!values.length && !gapless) return null;
  const utf8 = (value) => new TextEncoder().encode(value);
  if (type === "mov") {
    return make("udta", ...values.map(([name, value], i) => { const text = utf8(value); const head = new Uint8Array(4); put16(head, 0, text.length); put16(head, 2, 0x55c4); return make(name, head, text, new Uint8Array(i === values.length - 1 ? pad : 0)); }));
  }
  const hdlr = new Uint8Array(25 + pad);
  hdlr.set(ascii("mdirappl"), 8);
  const items = values.map(([name, value]) => make(name, make("data", new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]), utf8(value))));
  if (gapless) items.push(make("----", make("mean", new Uint8Array(4), ascii("com.apple.iTunes")), make("name", new Uint8Array(4), ascii(GAPLESS)), make("data", new Uint8Array([0, 0, 0, 1, 0, 0, 0, 0]), ascii(gapless))));
  return make("udta", make("meta", new Uint8Array(4), make("hdlr", hdlr), make("ilst", ...items)));
}

const ZEROS = new Uint8Array(1048576);
async function cleanMovie(movie, keep) {
  const { file, list, end, moovBox, inside, tracks, kept, loose, type } = movie;
  const items = await lookMovie(movie);
  const value = (key) => items.find((item) => item.key === key)?.value;
  const b = movie.b.slice();
  const edits = []; // [from, to, new bytes or null for zeros]
  for (const box of list) {
    if (KEEP.file.has(box.type)) continue;
    edits.push([box.at + 4, box.at + 8, ascii("free")]);
    if (box.end > box.body) edits.push([box.body, box.end, null]);
  }

  const gone = new Set(tracks.filter((track) => !track.keep).map((track) => track.id));
  const space = [];
  const strip = (from, to, allowed) => { for (const box of boxes(b, from, to)) if (!allowed.has(box.type)) blank(b, box); };
  for (const box of inside) {
    if (box.type === "mvhd") blankDates(b, box);
    if (!KEEP.moov.has(box.type) || tracks.some((track) => track.trak === box && !track.keep)) { blank(b, box); space.push(box); }
  }
  for (const track of tracks.filter((item) => item.keep)) {
    for (const box of boxes(b, track.trak.body, track.trak.end)) {
      if (box.type === "uuid" && hex(b.subarray(box.body, box.body + 16)) === SPHERICAL) {
        const note = viewNote(latin1(b.subarray(box.body + 16, box.end)));
        if (!note || note.length > box.end - box.body - 16) blank(b, box); else b.set(ascii(note.padEnd(box.end - box.body - 16)), box.body + 16);
      } else if (!KEEP.trak.has(box.type)) blank(b, box);
      else if (box.type === "tkhd") blankDates(b, box);
      else if (box.type === "tref") {
        // Links to a track that is no longer there.
        const links = boxes(b, box.body, box.end);
        const dead = links.filter((link) => { for (let at = link.body; at + 4 <= link.end; at += 4) if (gone.has(u32(b, at))) return true; return false; });
        if (dead.length === links.length) blank(b, box); else dead.forEach((link) => blank(b, link));
      } else if (box.type === "mdia") {
        strip(box.body, box.end, KEEP.mdia);
        for (const part of boxes(b, box.body, box.end)) {
          if (part.type === "mdhd") blankDates(b, part);
          if (part.type === "hdlr") { b.fill(0, part.body + 12, part.end); }
          if (part.type === "minf") {
            strip(part.body, part.end, KEEP.minf);
            for (const item of boxes(b, part.body, part.end)) if (item.type === "hdlr") b.fill(0, item.body + 12, item.end);
          }
        }
      }
    }
    if (track.handler === "vide") {
      for (const entry of track.entries) if (entry.end >= entry.at + 82 && !NEEDED_NAME.test(latin1(b.subarray(entry.at + 50, entry.at + 82)))) b.fill(0, entry.at + 50, entry.at + 82);
      const note = await encoderNote(movie, track);
      if (note && !note.needed) edits.push([note.at, note.at + note.text.length, ascii(" ".repeat(note.text.length)), "note"]);
    }
  }
  const wanted = { title: keep.title && value("title"), artist: keep.credit && value("artist"), copyright: keep.credit && value("copyright") };
  const gapless = type !== "mov" && items.find((item) => item.key === "gapless")?.raw;
  const rooms = join(space.map((box) => [box.at, box.end])).sort((x, y) => (y[1] - y[0]) - (x[1] - x[0]));
  // The note about silence is only nice to have, so it goes first if there is little room.
  for (const extra of gapless ? [gapless, ""] : [""]) {
    const own = details(type, { ...wanted, gapless: extra });
    if (!own) continue;
    const [from, to] = rooms[0] || [0, 0];
    const left = to - from - own.length;
    if (left < 0) {
      if (extra) continue;
      throw new MetadataError("There is no room in this file to keep the title or artist. Choose not to keep them and try again.");
    }
    b.fill(0, from, to);
    b.set(left < 8 ? details(type, { ...wanted, gapless: extra }, left) : own, from);
    if (left >= 8) { put32(b, from + own.length, left); b.set(ascii("free"), from + own.length + 4); }
    break;
  }
  edits.push([moovBox.at, moovBox.end, b], ...loose.map(([from, to]) => [from, to, null]));

  // Safety check: apart from the encoder's note, no edit may touch a single
  // byte of the picture or sound.
  edits.sort((x, y) => x[0] - y[0]);
  const touched = subtract(kept, subtract(kept, join(edits.filter((edit) => edit[3] !== "note").map(([from, to]) => [from, to]))));
  if (touched.length) throw new MetadataError("The parts of this file overlap in a way this tool does not understand, so it was left alone.");

  const zeros = new Blob([ZEROS]);
  const parts = [];
  let at = 0;
  for (const [from, to, data] of edits) {
    if (from < at) throw new MetadataError(DAMAGED);
    if (from > at) parts.push(file.slice(at, from));
    if (data) parts.push(data);
    else for (let left = to - from; left > 0; left -= ZEROS.length) parts.push(left >= ZEROS.length ? zeros : zeros.slice(0, left));
    at = to;
  }
  if (at < end) parts.push(file.slice(at, end));
  return new Blob(parts);
}

// ---------- MP3 ----------

const ID3 = {
  TIT2: "title", TT2: "title", TPE1: "artist", TP1: "artist", TPE2: "albumArtist", TP2: "albumArtist", TCOM: "composer", TCM: "composer", TCOP: "copyright", TCR: "copyright", TPUB: "publisher", TPB: "publisher", TOWN: "owner", TALB: "album", TAL: "album", TCON: "genre", TCO: "genre", TRCK: "track", TRK: "track", TPOS: "disc", TPA: "disc", TYER: "date", TYE: "date", TDRC: "date", TDAT: "date", TDTG: "date", TDRL: "date", TDOR: "date", TENC: "encodedBy", TEN: "encodedBy", TSSE: "software", TSS: "software", TEXT: "author", TXT: "author",
};
const sync = (b, at) => (b[at] << 21) | (b[at + 1] << 14) | (b[at + 2] << 7) | b[at + 3];
const id3Size = (b, at) => (latin1(b.subarray(at, at + 3)) === "ID3" && at + 10 <= b.length && b[at + 3] < 5 && !((b[at + 6] | b[at + 7] | b[at + 8] | b[at + 9]) & 128) ? 10 + sync(b, at + 6) + (b[at + 5] & 16 ? 10 : 0) : 0);
const joined = (b) => { const out = []; for (let i = 0; i < b.length; i += 1) { out.push(b[i]); if (b[i] === 255 && b[i + 1] === 0) i += 1; } return Uint8Array.from(out); };

// A text that starts with a byte for its encoding. Returns the parts between zeros.
function id3Texts(b) {
  const [code, data] = [b[0], b.subarray(1)];
  if (code === 1 || code === 2) {
    let order = code === 2 ? "utf-16be" : "utf-16le";
    if (data[0] === 0xfe && data[1] === 0xff) order = "utf-16be";
    return new TextDecoder(order).decode(data).split("\0").map((text) => text.replace(/^[\ufeff\ufffe]/, ""));
  }
  return (code === 3 ? new TextDecoder().decode(data) : decodeText(data)).split("\0");
}

async function readId3(tag, out) {
  if (!id3Size(tag, 0)) return;
  const version = tag[3];
  const flags = tag[5];
  let b = tag.subarray(10, 10 + sync(tag, 6));
  if (flags & 128 && version < 4) b = joined(b);
  let at = 0;
  if (flags & 64 && version > 2) at = version === 4 ? sync(b, 0) : u32(b, 0) + 4;
  const head = version === 2 ? 6 : 10;
  while (at + head <= b.length && b[at]) {
    const id = latin1(b.subarray(at, at + (version === 2 ? 3 : 4)));
    const size = version === 2 ? (b[at + 3] << 16) | (b[at + 4] << 8) | b[at + 5] : version === 4 ? sync(b, at + 4) : u32(b, at + 4);
    if (!/^[A-Z0-9 ]+$/.test(id) || size < 0 || at + head + size > b.length) break;
    let data = b.subarray(at + head, at + head + size);
    if (version === 4 && b[at + 9] & 1) data = data.subarray(4);
    if (version === 4 && b[at + 9] & 2) data = joined(data);
    at += head + size;
    if (!data.length) continue;
    const words = () => id3Texts(data).filter((text) => text.trim());
    if (ID3[id]) add(out, ID3[id], words().join(", "));
    else if (/^(COMM?|USLT|ULT)$/.test(id)) {
      const [label, ...text] = id3Texts(concat([data.subarray(0, 1), data.subarray(4)]));
      if (label === GAPLESS) { addGapless(out, text.join(" ")); continue; }
      out.add("other", id[0] === "C" ? "Comment" : "Lyrics", `${label ? `${label}: ` : ""}${text.join(" ")}`);
    } else if (/^TXXX?$/.test(id)) { const [name, ...text] = id3Texts(data); addNamed(out, name || "Text", text.join(" ")); } else if (/^(APIC|PIC)$/.test(id)) {
      const start = latin1(data.subarray(0, 600)).search(/\xff\xd8\xff|\x89PNG|GIF8|RIFF/);
      await addPicture(out, start < 0 ? data : data.subarray(start));
    } else if (/^GEOB?$/.test(id)) {
      const c2pa = latin1(data.subarray(0, 200)).includes("c2pa");
      if (c2pa) scanC2pa(data, out); else out.add("hidden", "File inside the sound file", sizeLabel(data.length));
    } else if (id === "PRIV") {
      const zero = data.indexOf(0);
      const owner = latin1(data.subarray(0, zero));
      if (owner === "XMP") scanXmp(decodeText(data.subarray(zero + 1)), out); else out.add("software", "Private app data", owner || sizeLabel(data.length));
    } else if (/^(POPM|POP)$/.test(id)) out.add("person", "Rated by", latin1(data.subarray(0, Math.max(0, data.indexOf(0)))));
    else if (/^W/.test(id)) out.add("other", "Web address", decodeText(data.subarray(id.startsWith("WXX") ? 1 : 0)).replace(/\0/g, " "));
    else if (id[0] === "T") out.add("other", `Tag ${id}`, words().join(", "));
    else out.add("hidden", `Tag ${id}`, sizeLabel(data.length));
  }
}

const RATES = { 11: [32, 64, 96, 128, 160, 192, 224, 256, 288, 320, 352, 384, 416, 448], 12: [32, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320, 384], 13: [32, 40, 48, 56, 64, 80, 96, 112, 128, 160, 192, 224, 256, 320], 21: [32, 48, 56, 64, 80, 96, 112, 128, 144, 160, 176, 192, 224, 256], 22: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160], 23: [8, 16, 24, 32, 40, 48, 56, 64, 80, 96, 112, 128, 144, 160] };
// The length of the piece of sound that starts here, or 0. `like` is a piece it must match.
function frameSize(b, at, like = -1) {
  if (at + 4 > b.length || b[at] !== 0xff || (b[at + 1] & 0xe0) !== 0xe0) return 0;
  const [version, layer, rate, hz] = [(b[at + 1] >> 3) & 3, 4 - ((b[at + 1] >> 1) & 3), b[at + 2] >> 4, (b[at + 2] >> 2) & 3];
  if (version === 1 || layer === 4 || !rate || rate === 15 || hz === 3) return 0;
  if (like >= 0 && ((b[at + 1] ^ b[like + 1]) & 0xfe || (b[at + 2] ^ b[like + 2]) & 0x0c)) return 0;
  const one = version === 3;
  const kbps = RATES[(one ? 10 : 20) + layer][rate - 1];
  const sampling = [44100, 48000, 32000][hz] / (one ? 1 : version === 2 ? 2 : 4);
  const extra = (b[at + 2] >> 1) & 1;
  if (layer === 1) return (Math.floor((12000 * kbps) / sampling) + extra) * 4;
  return Math.floor(((layer === 3 && !one ? 72000 : 144000) * kbps) / sampling) + extra;
}

function openMp3(b) {
  // Tags at the end, from the outside in.
  let end = b.length;
  const tags = [];
  for (let found = true; found;) {
    found = false;
    const tail = latin1(b.subarray(Math.max(0, end - 160), end));
    const cut = (name, size) => { if (size > 0 && size <= end) { tags.push({ name, at: end - size, end }); end -= size; found = true; } };
    if (tail.slice(-128, -125) === "TAG") cut("ID3v1", 128);
    else if (tail.slice(-32, -24) === "APETAGEX") cut("APE", u32(b, end - 20, true) + (u32(b, end - 12, true) & 0x80000000 ? 32 : 0));
    else if (tail.endsWith("LYRICS200")) cut("Lyrics3", Number(tail.slice(-15, -9)) + 15);
    else if (tail.slice(-10, -7) === "3DI") cut("ID3", sync(b, end - 4) + 20);
  }
  // Then every piece of sound, one after the other. What lies between is not sound.
  const sound = [];
  let like = -1;
  let at = 0;
  while (at < end) {
    const tag = id3Size(b, at);
    if (tag) { tags.push({ name: "ID3", at, end: Math.min(end, at + tag) }); at += tag; continue; }
    if (latin1(b.subarray(at, at + 8)) === "APETAGEX" && at + 32 < end) { const size = u32(b, at + 12, true) + 32; tags.push({ name: "APE", at, end: Math.min(end, at + size) }); at += size; continue; }
    const size = frameSize(b, at, like);
    const next = at + size;
    const last = sound.at(-1);
    // A real piece is followed by another one, by a tag, or by the end.
    if (size && (last?.[1] === at || next >= end || frameSize(b, next, at) || id3Size(b, next))) {
      if (like < 0) like = at;
      if (last?.[1] === at) last[1] = Math.min(end, next); else sound.push([at, Math.min(end, next)]);
      at = next;
    } else at += 1;
  }
  const total = sound.reduce((sum, [from, to]) => sum + to - from, 0);
  const tagged = tags.reduce((sum, tag) => sum + tag.end - tag.at, 0);
  const rank = { ID3: 0, APE: 1, Lyrics3: 2, ID3v1: 3 };
  tags.sort((x, y) => rank[x.name] - rank[y.name] || x.at - y.at);
  if (like < 0 || total < (b.length - tagged) * 0.5) throw new MetadataError(DAMAGED);
  return { sound, tags, junk: b.length - total - tagged, like };
}

async function lookMp3(b, { tags, junk, like, sound }) {
  const out = collector();
  for (const tag of tags) {
    const data = b.subarray(tag.at, tag.end);
    if (tag.name === "ID3") { const before = out.items.length; await readId3(data, out); if (out.items.length === before) out.add("hidden", "Empty details list", sizeLabel(data.length)); } else if (tag.name === "ID3v1") {
      const field = (from, to) => decodeText(data.subarray(from, to)).replace(/\0.*$/s, "").trim();
      [["title", 3, 33], ["artist", 33, 63], ["album", 63, 93], ["date", 93, 97], ["comment", 97, 127]].forEach(([kind, from, to]) => { const text = field(from, to); const [group, label] = NAMES[kind]; if (text && !out.items.some((item) => item.label === label && item.value.startsWith(text))) add(out, kind, text); });
      if (tags.length === 1 && !out.items.length) out.add("hidden", "Empty details list", "128 bytes");
    } else if (tag.name === "APE") {
      let at = latin1(data.subarray(0, 8)) === "APETAGEX" ? 32 : 0;
      while (at + 9 < data.length) {
        const size = u32(data, at, true);
        const zero = data.indexOf(0, at + 8);
        const name = latin1(data.subarray(at + 8, zero));
        if (zero < 0 || !/^[\x20-\x7e]{2,255}$/.test(name) || zero + 1 + size > data.length) break;
        const kind = name.toLowerCase();
        const text = u32(data, at + 4, true) & 2 ? sizeLabel(size) : decodeText(data.subarray(zero + 1, zero + 1 + size));
        if (Object.hasOwn(NAMES, kind)) add(out, kind, text); else out.add("other", name, text);
        at = zero + 1 + size;
      }
    } else out.add("other", "Lyrics", sizeLabel(data.length));
  }
  if (junk) out.add("hidden", "Unused data", sizeLabel(junk));
  const first = latin1(b.subarray(like, Math.min(sound[0][1], like + 400)));
  const info = /(?:LAME|Lavf|Lavc|GOGO|L3\.99)[\w. ()-]{0,12}/.exec(first);
  if (info) out.add("display", "Encoder", `${info[0].trim()}. Kept, because players use this part to find the length`);
  return inOrder(out.items);
}

function newId3({ title, artist, copyright, gapless }) {
  const frames = [["TIT2", title], ["TPE1", artist], ["TCOP", copyright]].filter(([, value]) => value).map(([id, value]) => {
    const text = new Uint8Array(value.length * 2);
    for (let i = 0; i < value.length; i += 1) put16(text, i * 2, value.charCodeAt(i), true);
    const head = new Uint8Array(13);
    head.set(ascii(id));
    put32(head, 4, text.length + 3);
    head.set([1, 0xff, 0xfe], 10);
    return concat([head, text]);
  });
  if (gapless) {
    const text = ascii(`\0eng${GAPLESS}\0${gapless}`);
    const head = new Uint8Array(10);
    head.set(ascii("COMM"));
    put32(head, 4, text.length);
    frames.push(concat([head, text]));
  }
  if (!frames.length) return [];
  const body = concat(frames);
  const head = ascii("ID3\x03\0\0\0\0\0\0");
  for (let i = 0; i < 4; i += 1) head[9 - i] = (body.length >> (7 * i)) & 127;
  return [head, body];
}

// ---------- both ----------

async function open(file) {
  const b = await read(file, 0, 65536);
  const type = latin1(b.subarray(4, 8));
  if (type === "ftyp" && detectType(b)) throw new MetadataError("This is a picture. Use Image Cleaner for it.");
  if (/^(ftyp|moov|mdat|wide|free|skip|pnot|uuid)$/.test(type)) return { movie: await openMovie(file) };
  let at = 0;
  for (let size = id3Size(b, 0); size; size = id3Size(b, at)) at += size;
  const start = at < b.length - 4 ? b.subarray(at) : await read(file, at, at + 65536);
  // An MP3 has a piece of sound near the start, followed by another one.
  let found = at > 0 || latin1(b.subarray(0, 8)) === "APETAGEX";
  for (let i = 0; i < Math.min(start.length, 8192) && !found; i += 1) { const size = frameSize(start, i); found = Boolean(size && frameSize(start, i + size, i)); }
  if (!found || latin1(start.subarray(0, 4)) === "fLaC") throw new MetadataError(WRONG_TYPE);
  if (file.size > MAX_MP3) throw new MetadataError(`This MP3 is ${sizeLabel(file.size)}. The limit is ${MAX_MP3 / 1048576} MB.`);
  const bytes = await read(file, 0, file.size);
  return { bytes, mp3: openMp3(bytes) };
}

export async function scan(file) {
  const { movie, bytes, mp3 } = await open(file);
  return movie ? { type: movie.type, items: await lookMovie(movie) } : { type: "mp3", items: await lookMp3(bytes, mp3) };
}

export async function clean(file, { title = false, credit = false } = {}) {
  const { movie, bytes, mp3 } = await open(file);
  if (movie) return { type: movie.type, blob: await cleanMovie(movie, { title, credit }) };
  const items = await lookMp3(bytes, mp3);
  const value = (key) => items.find((item) => item.key === key)?.value;
  const own = newId3({ title: title && value("title"), artist: credit && value("artist"), copyright: credit && value("copyright"), gapless: items.find((item) => item.key === "gapless")?.raw });
  return { type: "mp3", blob: new Blob([...own, ...mp3.sound.map(([from, to]) => bytes.subarray(from, to))]) };
}
