// Reads and removes the hidden data in PDF files, with the qpdf engine.
//
//   scan(bytes)                 -> { type, items, ask, blocked }
//   clean(bytes, keep, choice)  -> { type, bytes }
//
// ask: how many comments and attachments there are, because people are asked
// about those. blocked: why this file can't be cleaned, if so.
//
// qpdf lists every object in the file, this module decides which ones to
// change, and qpdf writes a new file. Only objects that are still in use are
// written, so earlier saved versions of the document are gone too. Page content
// is copied as it is.
import { MetadataError, clean as cleanPicture, collector, decodeText, inOrder, scan as scanPicture, scanC2pa, scanXmp } from "./metadata.js?v=2834444a90";
import { repairedCopies } from "./pdf-repair.js?v=3b3687bf23";

const LOCKED = "This PDF is locked with a password. Remove the password first with Remove PDF Password in Pocket Everyday, then add it again.";
const LIMITED = "This PDF opens without a password, but whoever made it has blocked changes to it, so it was left alone. To clean it, first unlock it with the owner password in Remove PDF Password in Pocket Everyday.";
const DAMAGED = "This PDF is damaged or not valid, so it was left alone.";
const SIGNED = "This PDF has a digital signature. Any change would break the signature, so it was left alone.";
const MAX_PICTURES = 500;

// ---------- qpdf ----------

let enginePromise = null;
let log = "";

function engine() {
  if (!enginePromise) {
    const keep = (code) => { if (code !== null) log += String.fromCharCode(code); };
    enginePromise = import("../lib/qpdf.js").then(({ default: create }) => create({
      locateFile: () => new URL("../lib/qpdf.wasm", import.meta.url).href,
      noInitialRun: true,
      // This build ignores print/printErr, so read its messages here instead.
      preRun: [(module) => module.FS.init(null, keep, keep)],
    })).catch(() => {
      enginePromise = null;
      throw new MetadataError("The PDF engine could not start in this browser. Check your connection, reload the page and try again.");
    });
  }
  return enginePromise;
}

function run(qpdf, args) {
  log = "";
  let code;
  try { code = qpdf.callMain(args); } catch {
    enginePromise = null; // a crashed engine can't be used again
    throw new MetadataError("This PDF needs more memory than the browser allows.");
  }
  if (code === 0 || code === 3) return; // 3: done, with a remark about the file
  throw new MetadataError(/invalid password/i.test(log) ? LOCKED : DAMAGED);
}

const IN = "/in.pdf";
const JSON_FILE = "/list.json";
const readJson = (qpdf) => JSON.parse(new TextDecoder().decode(qpdf.FS.readFile(JSON_FILE)));
const remove = (qpdf, names) => names.forEach((name) => { try { qpdf.FS.unlink(name); } catch {} });

// Every object in the PDF, without the contents of streams.
function list(qpdf, bytes) {
  qpdf.FS.writeFile(IN, bytes);
  run(qpdf, ["--json=2", "--json-key=qpdf", "--json-stream-data=none", "--decode-level=none", IN, JSON_FILE]);
  const [head, objects] = readJson(qpdf).qpdf;
  const doc = { head, objects, trailer: objects.trailer?.value || {} };
  if (doc.trailer["/Encrypt"]) throw new MetadataError(LIMITED); // it could be read, so it needs no password
  doc.root = dictOf(doc, doc.trailer["/Root"]);
  const pages = dictOf(doc, doc.root?.["/Pages"]);
  doc.pages = countPages(doc, doc.root?.["/Pages"]);
  if (!doc.pages || (Number.isInteger(pages?.["/Count"]) && pages["/Count"] !== doc.pages)) throw new MetadataError(DAMAGED);
  return doc;
}

const isRef = (value) => typeof value === "string" && /^\d+ \d+ R$/.test(value);
const entryOf = (doc, value) => doc.objects[`obj:${value}`];
function dictOf(doc, value) {
  const found = isRef(value) ? entryOf(doc, value) : { value };
  const dict = found?.stream ? found.stream.dict : found?.value;
  return dict && typeof dict === "object" ? dict : null;
}
const plain = (doc, value) => (isRef(value) ? entryOf(doc, value)?.value : value);

function countPages(doc, ref, seen = new Set()) {
  if (!isRef(ref) || seen.has(ref)) return 0;
  seen.add(ref);
  const node = dictOf(doc, ref);
  const kids = plain(doc, node?.["/Kids"]);
  if (!Array.isArray(kids)) return node ? 1 : 0;
  return kids.reduce((total, kid) => total + countPages(doc, kid, seen), 0);
}

// The objects that are really part of the document. Leftovers are not written again.
function inUse(doc) {
  const seen = new Set();
  const queue = [doc.trailer["/Root"]];
  while (queue.length) {
    const value = queue.pop();
    if (isRef(value)) {
      const key = `obj:${value}`;
      const entry = doc.objects[key];
      if (!entry || seen.has(key)) continue;
      seen.add(key);
      queue.push(entry.stream ? entry.stream.dict : entry.value);
    } else if (value && typeof value === "object") for (const child of Object.values(value)) if (child && (typeof child === "object" || isRef(child))) queue.push(child);
  }
  return [...seen];
}

// The contents of some streams: Map of reference -> bytes.
function contents(qpdf, refs, decode) {
  const out = new Map();
  if (!refs.length) return out;
  run(qpdf, ["--json=2", "--json-key=qpdf", "--json-stream-data=file", "--json-stream-prefix=/part", `--decode-level=${decode}`, ...refs.map((ref) => `--json-object=${ref.split(" ").slice(0, 2).join(",")}`), IN, JSON_FILE]);
  for (const [name, entry] of Object.entries(readJson(qpdf).qpdf[1])) {
    if (!entry.stream?.datafile) continue;
    out.set(name.slice(4), qpdf.FS.readFile(entry.stream.datafile));
    remove(qpdf, [entry.stream.datafile]);
  }
  return out;
}

// ---------- what a PDF can hide ----------

const INFO = {
  "/Title": ["other", "Title", "title"], "/Author": ["person", "Author", "artist"], "/Subject": ["other", "Subject"], "/Keywords": ["other", "Keywords"],
  "/Creator": ["software", "Software"], "/Producer": ["software", "PDF made with"], "/CreationDate": ["date", "Date created"], "/ModDate": ["date", "Last changed"], "/Trapped": null,
};
const MARKUP = new Set(["/Text", "/FreeText", "/Line", "/Square", "/Circle", "/Polygon", "/PolyLine", "/Highlight", "/Underline", "/Squiggly", "/StrikeOut", "/Stamp", "/Caret", "/Ink", "/Sound"]);
const LOCAL_FILE = /^(?:file:|[a-z]:[\\/]|\\\\|\/(?:Users|home)\/)/i;

function text(doc, value) {
  const found = plain(doc, value);
  if (typeof found !== "string") return typeof found === "number" ? String(found) : "";
  if (found.startsWith("u:")) return found.slice(2);
  if (found.startsWith("b:")) return decodeText(Uint8Array.from(found.slice(2).match(/../g) || [], (pair) => parseInt(pair, 16)));
  return found.replace(/^\//, "");
}

// "D:20261226153000+05'30'" and "2026-12-26T15:30:00+05:30" -> "2026-12-26 15:30"
export function dateText(value) {
  const match = /^(?:D:)?(\d{4})[-:]?(\d\d)?[-:]?(\d\d)?(?:[T ]?(\d\d):?(\d\d))?/.exec(value.trim());
  if (!match) return value;
  const [, year, month, day, hour, minute] = match;
  return [year, month, day].filter(Boolean).join("-") + (hour ? ` ${hour}:${minute}` : "");
}

// Walks through everything in the file. `edit` is null while only looking.
function visit(doc, out, edit) {
  const ask = { comments: 0, attachments: 0 };
  const found = { xmp: new Set(), pictures: [], c2pa: new Set(), signed: false };
  const names = new Set();
  const dates = new Set();
  const isCredentials = (value) => dictOf(doc, value)?.["/AFRelationship"] === "/C2PA_Manifest";

  for (const key of inUse(doc)) {
    const entry = doc.objects[key];
    const top = entry.stream ? entry.stream.dict : entry.value;
    if (!top || typeof top !== "object") continue;
    let changed = false;
    const drop = (dict, name) => { if (edit && name in dict) { delete dict[name]; changed = true; } };

    const walk = (node) => {
      if (Array.isArray(node)) {
        if (edit) {
          // Lists of annotations and attached files lose the entries that go.
          const left = node.filter((item) => !gone(item));
          if (left.length !== node.length) { node.splice(0, node.length, ...left); changed = true; }
        }
        node.forEach((item) => { if (item && typeof item === "object") walk(item); });
        return;
      }
      if (isRef(node["/Metadata"])) found.xmp.add(node["/Metadata"]);
      if (node["/Type"] === "/Metadata" && node === top) found.xmp.add(key.slice(4));
      drop(node, "/Metadata");
      if (node["/PieceInfo"]) {
        out.add("software", "Private app data", Object.keys(dictOf(doc, node["/PieceInfo"]) || {}).map((name) => name.slice(1)).join(", ") || "Yes");
        drop(node, "/PieceInfo");
        drop(node, "/LastModified");
      }
      if (node["/Thumb"]) { found.thumbs = true; drop(node, "/Thumb"); }
      if (node["/SpiderInfo"]) { out.add("other", "Web capture details", "Yes"); drop(node, "/SpiderInfo"); }

      const kind = node["/Subtype"];
      if (node["/Rect"] && typeof kind === "string") {
        const mark = MARKUP.has(kind);
        if (mark) ask.comments += 1;
        if (mark || kind === "/FileAttachment" || kind === "/Popup") {
          const author = text(doc, node["/T"]);
          if (author) names.add(author);
          drop(node, "/T");
        }
        for (const name of ["/M", "/CreationDate"]) {
          if (mark && node[name]) dates.add(dateText(text(doc, node[name])));
          drop(node, name);
        }
        drop(node, "/NM");
      }

      if (node["/EF"]) {
        const file = text(doc, node["/UF"] || node["/F"]) || "Unnamed file";
        const stream = Object.values(dictOf(doc, node["/EF"]) || {}).find(isRef);
        if (isCredentials(node)) { if (stream) found.c2pa.add(stream); drop(node, "/EF"); } else {
          ask.attachments += 1;
          out.add("notes", "Attached file", file, { key: "attachments" });
          const params = dictOf(doc, dictOf(doc, stream)?.["/Params"]);
          for (const name of ["/CreationDate", "/ModDate"]) if (params?.[name]) out.add("date", "Attached file date", dateText(text(doc, params[name])));
        }
      }
      if (node["/Type"] === "/EmbeddedFile" && node["/Params"] && !isRef(node["/Params"])) for (const name of ["/CreationDate", "/ModDate"]) drop(node["/Params"], name);
      if (edit?.attachments === "remove") {
        for (const name of ["/EmbeddedFiles", "/AF", "/Collection", "/EF"]) drop(node, name);
      }

      if (node["/ByteRange"] && node["/Contents"]) {
        found.signed = true;
        out.add("person", "Signed by", text(doc, node["/Name"]) || "Yes (digital signature)");
        out.add("date", "Date signed", dateText(text(doc, node["/M"])));
        out.add("location", "Place of signing", text(doc, node["/Location"]));
        out.add("other", "Reason for signing", text(doc, node["/Reason"]));
        out.add("person", "Signer's contact details", text(doc, node["/ContactInfo"]));
      }
      if (node["/S"] === "/JavaScript") out.add("review", "Script", "This PDF contains JavaScript");
      const target = text(doc, node["/URI"]) || (node["/S"] === "/Launch" || node["/S"] === "/GoToR" ? text(doc, dictOf(doc, node["/F"])?.["/F"] || node["/F"]) : "");
      if (LOCAL_FILE.test(target)) out.add("review", "Link to a file on a computer", target);
      if (node["/OCGs"] && node["/D"]) {
        const off = plain(doc, dictOf(doc, node["/D"])?.["/OFF"]);
        for (const layer of Array.isArray(off) ? off : []) out.add("review", "Hidden layer", text(doc, dictOf(doc, layer)?.["/Name"]) || "Unnamed");
      }
      for (const child of Object.values(node)) if (child && typeof child === "object") walk(child);
    };

    const gone = (item) => {
      if (isCredentials(item)) return true;
      const dict = dictOf(doc, item);
      if (!dict?.["/Rect"]) return false;
      const kind = dict["/Subtype"];
      if (kind === "/FileAttachment") return edit.attachments === "remove";
      return edit.comments === "remove" && (MARKUP.has(kind) || kind === "/Popup");
    };

    // Names of attached files are stored as [name, file, name, file].
    if (edit && Array.isArray(top["/Names"])) {
      const pairs = top["/Names"];
      const left = pairs.filter((_, i) => !isCredentials(pairs[i - (i % 2) + 1]));
      if (left.length !== pairs.length) { top["/Names"] = left; changed = true; }
    }
    if (entry.stream && top["/Subtype"] === "/Image") {
      const filter = plain(doc, top["/Filter"]);
      if (filter === "/DCTDecode" || (Array.isArray(filter) && filter.length === 1 && filter[0] === "/DCTDecode")) found.pictures.push(key.slice(4));
    }
    walk(top);
    // Other parts of the file can still point at a removed comment, so empty it.
    if (edit && !entry.stream && !Array.isArray(top) && gone(top)) { entry.value = null; changed = true; }
    if (changed) edit.changed.add(key);
  }
  if (ask.comments) out.add("notes", "Comments and markup", String(ask.comments), { key: "comments" });
  for (const name of names) out.add("person", "Comment author", name);
  const [first, last] = [[...dates].sort()[0], [...dates].sort().at(-1)];
  if (first) out.add("date", "Comment dates", first === last ? first : `${first} to ${last}`);
  if (found.thumbs) out.add("hidden", "Small page previews", "They can show pages from before they were edited");
  return { ask, found };
}

// Saving a PDF again usually adds to the end, and leaves the old version inside.
function earlierVersions(bytes) {
  let ends = 0;
  let linear = false;
  const decoder = new TextDecoder("latin1");
  for (let at = 0; at < bytes.length; at += 4194304) {
    const part = decoder.decode(bytes.subarray(Math.max(0, at - 40), at + 4194304));
    if (at === 0) linear = /\/Linearized\b/.test(part.slice(0, 1200));
    ends += (part.match(/startxref\s+\d+\s+%%EOF/g) || []).length;
  }
  return Math.max(0, ends - 1 - (linear ? 1 : 0));
}

async function look(qpdf, doc, bytes) {
  const out = collector();
  const add = out.add.bind(out);
  // The same date is written in two ways in one PDF: show it once.
  out.add = (group, label, value, extra) => add(group, label, group === "date" ? dateText(String(value)) : value, extra);
  const info = dictOf(doc, doc.trailer["/Info"]) || {};
  for (const [name, value] of Object.entries(info)) {
    const known = INFO[name];
    if (known === null) continue;
    if (known) out.add(known[0], known[1], text(doc, value), known[2] ? { key: known[2] } : {});
    else out.add("other", name.slice(1), text(doc, value));
  }
  const { ask, found } = visit(doc, out, null);
  const old = earlierVersions(bytes);
  if (old) out.add("hidden", "Earlier saved versions", `${old}. Text and pictures that were deleted or covered can still be inside`);
  for (const data of contents(qpdf, [...found.xmp].filter((ref) => entryOf(doc, ref)?.stream), "generalized").values()) scanXmp(decodeText(data), out);
  for (const data of contents(qpdf, [...found.c2pa], "generalized").values()) scanC2pa(data, out);
  const pictures = [];
  for (const [ref, data] of contents(qpdf, found.pictures.slice(0, MAX_PICTURES), "none")) {
    try {
      const { items } = await scanPicture(data);
      const personal = items.filter((item) => item.group !== "display");
      personal.forEach((item) => out.add(item.group, `Picture: ${item.label}`, item.value));
      if (personal.length) pictures.push([ref, data]);
    } catch {} // a picture this app can't read is left as it is
  }
  if (found.pictures.length > MAX_PICTURES) out.add("review", "Pictures", `Only the first ${MAX_PICTURES} pictures were checked`);
  return { items: inOrder(out.items), ask, signed: found.signed, pictures };
}

async function open(bytes) {
  const qpdf = await engine();
  try { return { qpdf, doc: list(qpdf, bytes) }; } catch (error) {
    if (error.message !== DAMAGED) throw error;
    // Viewers quietly repair small faults, and so should this.
    for (const copy of repairedCopies(bytes)) {
      try { return { qpdf, doc: list(qpdf, copy) }; } catch (again) { if (again.message !== DAMAGED) throw again; }
    }
    throw error;
  }
}

const isPdf = (bytes) => new TextDecoder("latin1").decode(bytes.subarray(0, 1024)).includes("%PDF-");

async function scanNow(bytes) {
  if (!isPdf(bytes)) throw new MetadataError("This is not a PDF file.");
  const { qpdf, doc } = await open(bytes);
  try {
    const { items, ask, signed } = await look(qpdf, doc, bytes);
    return { type: "pdf", items, ask, blocked: signed ? SIGNED : "" };
  } finally { remove(qpdf, [IN, JSON_FILE]); }
}

// The engine works on one file at a time, so jobs wait for each other.
let last = Promise.resolve();
const inTurn = (job) => (...args) => { last = last.then(() => job(...args), () => job(...args)); return last; };
export const scan = inTurn(scanNow);
export const clean = inTurn(cleanNow);

// keep: { title, credit }. choice: { comments: "names" | "remove", attachments: "keep" | "remove" }
async function cleanNow(original, { title = false, credit = false } = {}, choice = {}) {
  if (!isPdf(original)) throw new MetadataError("This is not a PDF file.");
  const { qpdf, doc } = await open(original);
  const extra = [];
  try {
    const { items, signed, pictures } = await look(qpdf, doc, original);
    if (signed) throw new MetadataError(SIGNED);
    const edit = { ...choice, changed: new Set() };
    visit(doc, collector(), edit);
    const update = {};
    for (const key of edit.changed) update[key] = doc.objects[key].stream ? { stream: { dict: doc.objects[key].stream.dict } } : { value: doc.objects[key].value };
    for (const [ref, data] of pictures) {
      const name = `/picture${extra.length}`;
      qpdf.FS.writeFile(name, (await cleanPicture(data)).bytes);
      extra.push(name);
      update[`obj:${ref}`] = { stream: { dict: doc.objects[`obj:${ref}`].stream.dict, datafile: name } };
    }
    // Only the way into the document is kept here: no Info, no old file ID.
    const trailer = { "/Root": doc.trailer["/Root"], "/Size": 1 }; // qpdf fills in the size
    const value = (key) => items.find((item) => item.key === key)?.value;
    const info = {};
    if (title && value("title")) info["/Title"] = `u:${value("title")}`;
    if (credit && value("artist")) info["/Author"] = `u:${value("artist")}`;
    let top = doc.head.maxobjectid;
    if (Object.keys(info).length) { top += 1; update[`obj:${top} 0 R`] = { value: info }; trailer["/Info"] = `${top} 0 R`; }
    update.trailer = { value: trailer };
    // PDF has no "1e-9" way of writing numbers.
    const number = (_, v) => (typeof v === "number" && v && Math.abs(v) < 1e-6 ? 0 : v);
    const json = JSON.stringify({ version: 2, parameters: { decodelevel: "none" }, qpdf: [{ ...doc.head, maxobjectid: top }, update] }, number);
    extra.push("/update.json", "/out.pdf");
    qpdf.FS.writeFile("/update.json", new TextEncoder().encode(json));
    run(qpdf, ["--update-from-json=/update.json", "--stream-data=preserve", "--object-streams=preserve", "--deterministic-id", IN, "/out.pdf"]);
    const out = qpdf.FS.readFile("/out.pdf");
    if (list(qpdf, out).pages !== doc.pages) throw new MetadataError("A page went missing while cleaning, so no cleaned file was made. Please report this.");
    return { type: "pdf", bytes: out };
  } finally { remove(qpdf, [IN, JSON_FILE, ...extra]); }
}
