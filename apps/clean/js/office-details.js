// Reads and removes the hidden data in Word, Excel and PowerPoint files
// (.docx, .xlsx, .pptx and their macro and template versions).
//
//   scan(bytes)                 -> { type, items, ask, blocked }
//   clean(bytes, keep, choice)  -> { type, bytes }
//
// ask: how many comments, tracked changes and speaker notes there are, because
// people are asked about those. blocked: why this file can't be cleaned, if so.
//
// These files are ZIPs of small XML files ("parts") that point at each other.
// Parts that only hold details about people are left out of the new file, and
// so is anything the document no longer uses. The rest is copied as it is,
// with single tags or attributes taken out where a detail sits inside the text.
import { MetadataError, clean as cleanPicture, collector, concat, crc32, detectType, inOrder, put16, put32, scan as scanPicture, u16, u32, unxml } from "./metadata.js?v=2834444a90";

const DAMAGED = "This file is damaged or not valid, so it was left alone.";
const SIGNED = "This file has a digital signature. Any change would break the signature, so it was left alone.";
const WRONG_TYPE = "This file type is not supported. Use DOCX, XLSX or PPTX.";
const MAX_PART = 400 * 1048576;
const NOBODY = "Author"; // what Office itself writes when it removes names
const NO_DATE = "2000-01-01T00:00:00Z"; // where the format does not allow leaving a date out

// ---------- ZIP ----------

async function pipe(bytes, stream) {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const parts = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) return concat(parts);
    total += value.length;
    if (total > MAX_PART) { reader.cancel().catch(() => {}); throw new MetadataError("This file needs more memory than the browser allows."); }
    parts.push(value);
  }
}

function readZip(b) {
  let end = b.length - 22;
  while (end >= 0 && end > b.length - 65558 && u32(b, end, true) !== 0x06054b50) end -= 1;
  if (end < 0 || u32(b, end, true) !== 0x06054b50) throw new MetadataError(DAMAGED);
  const count = u16(b, end + 10, true);
  let at = u32(b, end + 16, true);
  const parts = new Map();
  for (let i = 0; i < count; i += 1) {
    if (at + 46 > b.length || u32(b, at, true) !== 0x02014b50) throw new MetadataError(DAMAGED);
    const [flags, method, crc, packed, size] = [u16(b, at + 8, true), u16(b, at + 10, true), u32(b, at + 16, true), u32(b, at + 20, true), u32(b, at + 24, true)];
    const [nameSize, extraSize, noteSize, local] = [u16(b, at + 28, true), u16(b, at + 30, true), u16(b, at + 32, true), u32(b, at + 42, true)];
    const name = new TextDecoder().decode(b.subarray(at + 46, at + 46 + nameSize)).replaceAll("\\", "/").replace(/^\//, "");
    const from = local + 30 + u16(b, local + 26, true) + u16(b, local + 28, true);
    if (flags & 1 || ![0, 8].includes(method) || packed === 0xffffffff || !(from + packed <= b.length)) throw new MetadataError(DAMAGED);
    if (!name.endsWith("/")) parts.set(name, { method, crc, size, raw: b.subarray(from, from + packed) });
    at += 46 + nameSize + extraSize + noteSize;
  }
  return parts;
}

async function writeZip(parts) {
  const out = [];
  const central = [];
  let at = 0;
  for (const [name, part] of parts) {
    if (part.data && part.changed) {
      const packed = await pipe(part.data, new CompressionStream("deflate-raw"));
      const smaller = packed.length < part.data.length;
      Object.assign(part, { method: smaller ? 8 : 0, raw: smaller ? packed : part.data, size: part.data.length, crc: crc32(part.data) });
    }
    const title = new TextEncoder().encode(name);
    const local = new Uint8Array(30);
    put32(local, 0, 0x04034b50, true); put16(local, 4, 20, true); put16(local, 6, 0x0800, true); put16(local, 8, part.method, true); put16(local, 12, 0x21, true);
    put32(local, 14, part.crc, true); put32(local, 18, part.raw.length, true); put32(local, 22, part.size, true); put16(local, 26, title.length, true);
    const entry = new Uint8Array(46);
    put32(entry, 0, 0x02014b50, true); put16(entry, 4, 20, true);
    entry.set(local.subarray(4, 30), 6);
    put32(entry, 42, at, true);
    out.push(local, title, part.raw);
    central.push(entry, title);
    at += 30 + title.length + part.raw.length;
  }
  const tail = new Uint8Array(22);
  put32(tail, 0, 0x06054b50, true); put16(tail, 8, parts.size, true); put16(tail, 10, parts.size, true);
  put32(tail, 12, central.reduce((total, part) => total + part.length, 0), true); put32(tail, 16, at, true);
  return concat([...out, ...central, tail]);
}

// ---------- XML ----------

const TAG = /<[^>"']*(?:"[^"]*"[^>"']*|'[^']*'[^>"']*)*>/g;
const attr = (tag, name) => { const m = new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`).exec(tag); return m ? unxml(m[1] ?? m[2]) : ""; };
const dropAttr = (tag, name) => tag.replace(new RegExp(`\\s${name}\\s*=\\s*(?:"[^"]*"|'[^']*')`, "g"), "");
const setAttr = (tag, name, value) => tag.replace(new RegExp(`(\\s${name}\\s*=\\s*)(?:"[^"]*"|'[^']*')`, "g"), `$1"${value}"`);
const tags = (text, name) => text.match(new RegExp(`<(?:[\\w.-]+:)?(?:${name})(?=[\\s/>])[^>"']*(?:"[^"]*"[^>"']*|'[^']*'[^>"']*)*>`, "g")) || [];
const element = (name) => new RegExp(`<((?:[\\w.-]+:)?(?:${name}))(?=[\\s/>])[^>"']*(?:"[^"]*"[^>"']*|'[^']*'[^>"']*)*?(?:/>|>(?:[\\s\\S]*?</\\1\\s*>)?)`, "g");
const escapeXml = (text) => text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

// A tree that writes back exactly what it read. Text and comments stay strings.
function parse(text) {
  const root = { name: "", kids: [] };
  const stack = [root];
  const token = /<!--[\s\S]*?-->|<\?[\s\S]*?\?>|<!\[CDATA\[[\s\S]*?\]\]>|<(\/?)([^\s/>!?]+)[^>"']*(?:"[^"]*"[^>"']*|'[^']*'[^>"']*)*>|[^<]+/g;
  let read = 0;
  for (const match of text.matchAll(token)) {
    if (match.index !== read) throw new MetadataError(DAMAGED);
    const [raw, close, name] = match;
    read += raw.length;
    const top = stack.at(-1);
    if (!name) top.kids.push(raw);
    else if (close) {
      if (top.name !== name) throw new MetadataError(DAMAGED);
      top.close = raw;
      stack.pop();
    } else {
      const node = { name, open: raw, close: "", kids: [] };
      top.kids.push(node);
      if (!raw.endsWith("/>")) stack.push(node);
    }
  }
  if (stack.length !== 1 || read !== text.length) throw new MetadataError(DAMAGED);
  return root;
}
const print = (node) => (typeof node === "string" ? node : `${node.open || ""}${node.kids.map(print).join("")}${node.close || ""}`);

// ---------- the package: parts, and what points at what ----------

const relsPath = (name) => { const cut = name.lastIndexOf("/") + 1; return `${name.slice(0, cut)}_rels/${name.slice(cut)}.rels`; };
const KIND = { extendedProperties: "extended-properties", customProperties: "custom-properties" }; // "Strict" files spell these differently
const LOCAL_FILE = /^(?:file:|[a-z]:[\\/]|\\\\|\/(?:Users|home)\/)/i;

function resolve(from, target) {
  const path = target.startsWith("/") ? [] : from.split("/").slice(0, -1);
  for (const step of target.split("#")[0].split("/")) { if (step === "..") path.pop(); else if (step && step !== ".") path.push(step); }
  let name = path.join("/");
  try { name = decodeURIComponent(name); } catch {}
  return name;
}

class Package {
  constructor(bytes) { this.parts = readZip(bytes); this.links = new Map(); }

  async data(name) {
    const part = this.parts.get(name);
    if (!part) return null;
    if (!part.data) part.data = part.method === 8 ? await pipe(part.raw, new DecompressionStream("deflate-raw")) : part.raw;
    return part.data;
  }

  async text(name) {
    const b = await this.data(name);
    if (!b) return "";
    if (b[0] === 0xff && b[1] === 0xfe) return new TextDecoder("utf-16le").decode(b).replace(/encoding=(["'])utf-16\1/i, 'encoding="UTF-8"');
    return new TextDecoder().decode(b);
  }

  put(name, value) {
    const data = typeof value === "string" ? new TextEncoder().encode(value) : value;
    this.parts.set(name, { ...this.parts.get(name), data, changed: true });
  }

  // Changes a part's text, and only marks it as changed when it really is.
  async edit(name, change) {
    const before = await this.text(name);
    const after = change(before);
    if (after !== before) this.put(name, after);
  }

  // [{ id, type, target, outside }] for a part ("" is the whole file).
  async rels(name) {
    if (!this.links.has(name)) {
      const text = await this.text(name ? relsPath(name) : "_rels/.rels");
      this.links.set(name, tags(text, "Relationship").map((tag) => {
        const outside = /^external$/i.test(attr(tag, "TargetMode"));
        const target = attr(tag, "Target");
        return { id: attr(tag, "Id"), type: KIND[attr(tag, "Type").split("/").pop()] || attr(tag, "Type").split("/").pop(), target: outside ? target : resolve(name, target), outside };
      }));
    }
    return this.links.get(name);
  }

  // Every part the document uses, found by following links from the start.
  async used() {
    const seen = new Set();
    const queue = [""];
    while (queue.length) {
      const from = queue.pop();
      for (const link of await this.rels(from)) if (!link.outside && this.parts.has(link.target) && !seen.has(link.target)) { seen.add(link.target); queue.push(link.target); }
    }
    return seen;
  }

  async drop(name, id) {
    this.links.set(name, (await this.rels(name)).filter((link) => link.id !== id));
    await this.edit(name ? relsPath(name) : "_rels/.rels", (text) => text.replace(element("Relationship"), (tag) => (attr(tag, "Id") === id ? "" : tag)));
  }
}

async function open(bytes) {
  if (bytes[0] === 0xd0 && bytes[1] === 0xcf) {
    const locked = "EncryptedPackage".split("").join("\0");
    throw new MetadataError(new TextDecoder("latin1").decode(bytes).includes(locked)
      ? "This file is locked with a password. Open it in Office, remove the password, save it and add it again."
      : "This is an old Office file (DOC, XLS or PPT). Open it, save it as DOCX, XLSX or PPTX, and add that file.");
  }
  if (!(bytes[0] === 0x50 && bytes[1] === 0x4b)) throw new MetadataError(WRONG_TYPE);
  const pack = new Package(bytes);
  const main = (await pack.rels("")).find((link) => link.type === "officeDocument")?.target;
  if (!main || !pack.parts.has(main)) throw new MetadataError(pack.parts.has("[Content_Types].xml") ? DAMAGED : WRONG_TYPE);
  const kinds = await pack.text("[Content_Types].xml");
  const kind = tags(kinds, "Override").find((tag) => attr(tag, "PartName").replace(/^\//, "") === main);
  const [, family] = /(wordprocessingml|ms-word|spreadsheetml|ms-excel|presentationml|ms-powerpoint)/.exec(kind ? attr(kind, "ContentType") : "") || [];
  const type = { wordprocessingml: "docx", "ms-word": "docx", spreadsheetml: "xlsx", "ms-excel": "xlsx", presentationml: "pptx", "ms-powerpoint": "pptx" }[family] || { word: "docx", xl: "xlsx", ppt: "pptx" }[main.split("/")[0]];
  if (!type || main.endsWith(".bin")) throw new MetadataError(WRONG_TYPE);
  // The tags are looked up as "w:...", which is what every known app writes.
  if (type === "docx" && !/<w:document[\s>]/.test(await pack.text(main))) throw new MetadataError(DAMAGED);
  return { pack, main, type };
}

// ---------- what an Office file can hide ----------

const CORE = {
  title: ["other", "Title", "title"], creator: ["person", "Author", "artist"], lastModifiedBy: ["person", "Last changed by"], subject: ["other", "Subject"], description: ["other", "Notes about the file"], keywords: ["other", "Keywords"], category: ["other", "Category"],
  created: ["date", "Date created"], modified: ["date", "Last changed"], lastPrinted: ["date", "Last printed"], revision: ["software", "Times saved"], contentStatus: ["other", "Status"], identifier: ["other", "Identifier"], version: ["other", "Version"], language: ["other", "Language"], contentType: ["other", "Content type"],
};
const APP = { Company: ["person", "Company"], Manager: ["person", "Manager"], Application: ["software", "Software"], AppVersion: ["software", "Software version"], TotalTime: ["software", "Minutes spent editing"], Template: ["software", "Template"], HyperlinkBase: ["other", "Base address for links"] };
const CHANGES = "ins|del|moveFrom|moveTo|rPrChange|pPrChange|sectPrChange|tblPrChange|tblPrExChange|tcPrChange|trPrChange|numberingChange|cellIns|cellDel|cellMerge";
const COMMENT_PARTS = /^(comments|commentsExtended|commentsIds|commentsExtensible|threadedComment|person|people|commentAuthors|authors)$/;
const ALWAYS_OUT = /^(core-properties|extended-properties|custom-properties|thumbnail|classificationlabels|printerSettings|changesInfo|revisionInfo)$/;

const leaves = (text) => [...text.matchAll(/<(?:[\w.-]+:)?([\w.-]+)(?:\s[^<>]*)?>([^<]+)<\//g)].map(([, name, value]) => [name, unxml(value).trim()]);
const when = (value) => value.replace(/^(\d{4}-\d\d-\d\d)T(\d\d:\d\d).*$/, "$1 $2");
const wordText = (name) => /^word\/(?:.*\/)?[^/]+\.xml$/.test(name) && !/\/(theme|fontTable|webSettings)/.test(name);
const drawsPictures = (name) => /^(word\/|xl\/drawings\/|ppt\/)/.test(name) && /\.(xml|vml)$/.test(name);
// Queries, data models and citation lists are part of the document, not notes about it.
const working = (text) => (/DataMashup|gemini\//.test(text) ? "Queries and data model" : /<(?:\w+:)?Source>/.test(text) ? "Citation sources" : "");
const emptySources = (text) => /<(?:\w+:)?Sources\b/.test(text) && !working(text);

async function look({ pack, main, type }, depth = 0) {
  const out = collector();
  const ask = { comments: 0, changes: 0, notes: 0 };
  const people = new Set();
  const dates = new Set();
  const used = await pack.used();
  const person = (name) => { const clean = name.trim(); if (clean && clean !== NOBODY && !/^tc=\{/.test(clean)) people.add(clean); };
  const date = (value) => { if (value && value !== NO_DATE) dates.add(when(value)); };
  let signed = false;
  let sessions = new Set();
  let hiddenText = 0;

  for (const from of ["", ...used]) {
    for (const link of await pack.rels(from)) {
      if (link.outside) {
        if (link.type === "attachedTemplate") out.add("software", "Template", link.target);
        else if (link.type !== "mailMergeSource" && LOCAL_FILE.test(link.target)) out.add("review", "Link to a file on a computer", unxml(link.target));
        continue;
      }
      if (!pack.parts.has(link.target)) continue;
      const size = pack.parts.get(link.target).size;
      if (link.type === "origin") signed = true;
      else if (link.type === "core-properties") for (const [name, value] of leaves(await pack.text(link.target))) { const [group, label, key] = CORE[name] || ["other", name]; out.add(group, label, group === "date" ? when(value) : value, key ? { key } : {}); }
      else if (link.type === "extended-properties") { for (const [name, value] of leaves(await pack.text(link.target))) if (APP[name] && value !== "0") out.add(...APP[name], value); }
      else if (link.type === "custom-properties") {
        for (const [tag] of (await pack.text(link.target)).matchAll(element("property"))) out.add("other", attr(tag, "name") || "Custom property", leaves(tag).map(([, value]) => value).join(", ") || "Empty");
      } else if (link.type === "thumbnail") out.add("hidden", "Small preview image", "It can show the first page from before it was edited");
      else if (link.type === "classificationlabels") out.add("other", "Sensitivity label", "Set by an organisation");
      else if (link.type === "printerSettings") out.add("device", "Printer settings", "Often with the printer's name");
      else if (link.type === "changesInfo") out.add("software", "Editing history", "Who changed what, kept for working together");
      else if (link.type === "customXml") {
        const text = await pack.text(link.target);
        if (working(text)) out.add("display", working(text), "Kept, because the document uses it");
        else if (!emptySources(text)) out.add("hidden", "Custom data", (/<(?![?!])(?:[\w.-]+:)?([\w.-]+)/.exec(text)?.[1] || "Unknown"));
      } else if (link.type === "vbaProject") out.add("review", "Macros", "The file contains program code, which is not checked");
      else if (/^(video|audio|media)$/.test(link.type)) out.add("review", "Video or sound", "Its own hidden details are not checked");
      else if (link.type === "oleObject") out.add("review", "Embedded object", "Its own hidden details are not checked");
      else if (link.type === "connections") out.add("review", "Data connections", "They can name servers and files");
      else if (link.type === "revisionHeaders") {
        const text = await pack.text(link.target);
        const list = tags(text, "header");
        ask.changes += list.length;
        list.forEach((tag) => { person(attr(tag, "userName")); if (attr(tag, "userName") !== NOBODY) date(attr(tag, "dateTime")); });
      } else if (link.type === "package" && depth < 2) {
        try {
          const inner = await look(await open(await pack.data(link.target)), depth + 1);
          if (inner.signed) { out.add("review", "Embedded file", "Left as it is, because it has a digital signature"); continue; }
          inner.items.forEach((item) => out.add(item.group, `Embedded file: ${item.label}`, item.value, item.key ? { key: `inner-${item.key}` } : {}));
          for (const key of Object.keys(ask)) ask[key] += inner.ask[key];
        } catch { out.add("review", "Embedded file", "Its own hidden details could not be checked"); }
      } else if (link.type === "image" && size < MAX_PART) {
        const data = await pack.data(link.target);
        if (!detectType(data)) continue;
        try { (await scanPicture(data)).items.forEach((item) => { if (item.group !== "display") out.add(item.group, `Picture: ${item.label}`, item.value); }); } catch {}
      } else if (link.type === "notesSlide") {
        const text = await pack.text(link.target);
        // The slide number on a notes page is not a note.
        if (leaves(text.replace(element("fld"), "")).some(([name]) => name === "t")) ask.notes += 1;
      }
    }
  }

  for (const name of used) {
    if (/^xl\/(worksheets|sharedStrings|styles|theme)/.test(name) || !/\.(xml|vml)$/.test(name)) continue;
    const text = await pack.text(name);
    if (type === "docx" && wordText(name)) {
      for (const tag of tags(text, "comment")) { ask.comments += 1; person(attr(tag, "[\\w]+:author")); date(attr(tag, "[\\w]+:date")); }
      for (const tag of tags(text, CHANGES)) { ask.changes += 1; person(attr(tag, "[\\w]+:author")); date(attr(tag, "[\\w]+:date")); }
      for (const tag of tags(text, "person")) person(attr(tag, "[\\w]+:author"));
      for (const [, id] of text.matchAll(/\sw:rsid\w*="(\w+)"/g)) sessions.add(id);
      for (const tag of tags(text, "rsid|rsidRoot")) sessions.add(attr(tag, "w:val"));
      for (const tag of tags(text, "docVar")) out.add("other", `Document variable ${attr(tag, "w:name")}`, attr(tag, "w:val"));
      if (tags(text, "mailMerge").length) out.add("software", "Mail merge source", tags(text, "query").map((tag) => attr(tag, "w:val")).join(", ") || "Yes");
      if (!/\/(styles|numbering)\.xml$/.test(name)) hiddenText += tags(text, "vanish").filter((tag) => !/^(0|false|off)$/.test(attr(tag, "w:val"))).length;
    }
    if (type === "xlsx") {
      if (name === main) {
        for (const tag of tags(text, "absPath")) out.add("software", "Folder it was saved in", attr(tag, "url"));
        for (const tag of tags(text, "fileSharing")) if (attr(tag, "userName")) out.add("person", "Reserved by", attr(tag, "userName"));
        for (const tag of tags(text, "revisionPtr")) out.add("software", "Version ID", attr(tag, "documentId"));
        for (const tag of tags(text, "sheet")) if (/hidden/i.test(attr(tag, "state"))) out.add("review", "Hidden sheet", attr(tag, "name"));
      }
      if (/\/comments[^/]*\.xml$/.test(name)) { ask.comments += tags(text, "comment").length; leaves(text).forEach(([key, value]) => { if (key === "author") person(value); }); }
      for (const tag of tags(text, "threadedComment")) date(attr(tag, "dT"));
      if (/\/persons\//.test(name)) for (const tag of tags(text, "person")) { person(attr(tag, "displayName")); person(attr(tag, "userId")); }
      for (const tag of tags(text, "pivotCacheDefinition")) if (attr(tag, "refreshedBy")) out.add("person", "Pivot table refreshed by", attr(tag, "refreshedBy"));
    }
    if (type === "pptx") {
      if (/\/comments\//.test(name)) for (const tag of tags(text, "cm|reply")) { ask.comments += 1; date(attr(tag, "dt") || attr(tag, "created")); }
      for (const tag of tags(text, "cmAuthor|author")) { person(attr(tag, "name")); if (attr(tag, "userId") !== NOBODY) person(attr(tag, "userId")); }
      if (/^ppt\/slides\/[^/]+$/.test(name)) for (const tag of tags(text, "sld")) if (/^(0|false)$/.test(attr(tag, "show"))) out.add("review", "Hidden slide", name.replace(/\D+/g, ""));
    }
    if (drawsPictures(name)) for (const tag of tags(text, "docPr|cNvPr")) for (const key of ["descr", "title", "name"]) if (LOCAL_FILE.test(attr(tag, key))) out.add("other", "File path in a picture description", attr(tag, key));
  }

  sessions.delete("00000000");
  if (sessions.size) out.add("software", "Editing session IDs", `${sessions.size}. They can show that two documents came from the same place`);
  if (hiddenText) out.add("review", "Hidden text", `${hiddenText} ${hiddenText === 1 ? "place" : "places"}`);
  if (ask.comments) out.add("notes", "Comments", String(ask.comments), { key: "comments" });
  if (ask.changes) out.add("notes", "Tracked changes", String(ask.changes), { key: "changes" });
  if (ask.notes) out.add("notes", "Slides with speaker notes", String(ask.notes), { key: "notes" });
  for (const name of people) out.add("person", "Name in comments or changes", name);
  const order = [...dates].sort();
  if (order.length) out.add("date", "Comment and change dates", order.length === 1 ? order[0] : `${order[0]} to ${order.at(-1)}`);
  const left = [...pack.parts.keys()].filter((name) => !used.has(name) && name !== "[Content_Types].xml" && !/(^|\/)_rels\//.test(name));
  if (left.length) out.add("hidden", "Leftover files", left.slice(0, 20).join(", "));
  return { items: inOrder(out.items), ask, signed };
}

// ---------- Word: accept changes, take out comments ----------

const local = (node) => (typeof node === "string" ? "" : node.name.replace(/^.*:/, ""));
const child = (node, name) => node?.kids.find((kid) => local(kid) === name);
const RANGES = /^(moveFrom|moveTo)Range(Start|End)$|^customXml(Ins|Del|MoveFrom|MoveTo)Range(Start|End)$/;
const GONE = /^(del|moveFrom)$/;

function rewriteWord(text, { accept, comments }) {
  const root = parse(text);
  const isWord = (node) => typeof node !== "string" && /^w:/.test(node.name);
  const walk = (node) => {
    const kids = [];
    for (const kid of node.kids) {
      if (typeof kid === "string" || !isWord(kid)) { if (typeof kid !== "string") walk(kid); kids.push(kid); continue; }
      const name = local(kid);
      if (comments && /^comment(RangeStart|RangeEnd|Reference)$/.test(name)) continue;
      if (accept) {
        if (GONE.test(name) || RANGES.test(name) || /Change$/.test(name) || /^cell(Ins|Merge)$/.test(name)) continue;
        if (name === "tr" && (child(child(kid, "trPr"), "del"))) continue;
        if (name === "tc" && child(child(kid, "tcPr"), "cellDel")) continue;
        if (/^(ins|moveTo)$/.test(name)) { walk(kid); kids.push(...kid.kids); continue; }
      }
      const joins = accept && name === "p" && child(child(kid, "pPr"), "rPr")?.kids.some((mark) => GONE.test(local(mark))) && !child(child(kid, "pPr"), "sectPr");
      const hadReference = comments && name === "r" && child(kid, "commentReference");
      walk(kid);
      if (hadReference && kid.kids.every((part) => local(part) === "rPr" || (typeof part === "string" && !part.trim()))) continue;
      if (accept && ((name === "tbl" && !child(kid, "tr")) || (name === "tr" && !child(kid, "tc") && !child(kid, "sdt") && !child(kid, "customXml")))) continue;
      if (joins) kid.joins = true;
      kids.push(kid);
    }
    // A paragraph whose end was deleted runs on into the next one.
    for (let i = 0; i < kids.length; i += 1) {
      if (!kids[i].joins) continue;
      const next = kids.findIndex((kid, at) => at > i && typeof kid !== "string");
      if (next === -1 || local(kids[next]) !== "p") continue;
      const moved = kids[i].kids.filter((kid) => local(kid) !== "pPr");
      if (moved.length && !kids[next].close) continue;
      const at = kids[next].kids.findIndex((kid) => local(kid) === "pPr") + 1;
      kids[next].kids.splice(at, 0, ...moved);
      kids.splice(i, 1);
      i -= 1;
    }
    node.kids = kids;
  };
  walk(root);
  return print(root);
}

// ---------- cleaning ----------

async function strip({ pack, main, type }, keep, choice, depth = 0) {
  const { items, signed } = await look({ pack, main, type }, 2);
  if (signed) throw new MetadataError(SIGNED);
  const value = (key) => items.find((item) => item.key === key)?.value;
  const noComments = choice.comments === "remove";
  const accept = choice.changes === "remove";

  // 1. Unlink the parts that go.
  for (const from of ["", ...await pack.used()]) {
    for (const link of [...await pack.rels(from)]) {
      const kind = link.type;
      let out = ALWAYS_OUT.test(kind) || kind === "attachedTemplate" || kind === "mailMergeSource" || kind === "mailMergeHeaderSource" || kind === "recipientData" || kind === "people" || kind === "usernames";
      if (kind === "customXml") { const text = await pack.text(link.target); out = !working(text) && !emptySources(text); }
      if (noComments && COMMENT_PARTS.test(kind)) out = true;
      if (accept && kind === "revisionHeaders") out = true;
      if (choice.notes === "remove" && kind === "notesSlide") out = true;
      if (kind === "vmlDrawing" && noComments && type === "xlsx") {
        await pack.edit(link.target, (text) => text.replace(element("shape"), (shape) => (/ObjectType\s*=\s*["']Note["']/.test(shape) ? "" : shape)));
        out = !tags(await pack.text(link.target), "shape").length;
      }
      if (!out) continue;
      await pack.drop(from, link.id);
      if (!from) continue;
      // The place in the text that used the link.
      const user = new RegExp(`\\s[\\w]+:id\\s*=\\s*["']${link.id}["']`);
      if (kind === "vmlDrawing") await pack.edit(from, (text) => text.replace(element("legacyDrawing"), (tag) => (user.test(tag) ? "" : tag)));
      if (kind === "printerSettings") await pack.edit(from, (text) => text.replace(element("printerSettings"), "").replace(TAG, (tag) => (/^<(\w+:)?pageSetup\b/.test(tag) && user.test(tag) ? tag.replace(user, "") : tag)));
      if (kind === "attachedTemplate") await pack.edit(from, (text) => text.replace(element("attachedTemplate"), ""));
      if (/^mailMerge|^recipientData$/.test(kind)) await pack.edit(from, (text) => text.replace(element("mailMerge"), ""));
    }
  }

  // 2. Take single details out of the parts that stay.
  const used = await pack.used();
  for (const name of used) {
    if (/^xl\/(worksheets|sharedStrings|styles|theme)/.test(name) || !/\.(xml|vml)$/.test(name)) continue;
    if (type === "docx" && wordText(name)) {
      await pack.edit(name, (before) => {
        let text = before.replace(element("rsids"), "").replace(element("docVars"), "").replace(element("mailMerge"), "").replace(element("dataBinding"), "");
        text = text.replace(TAG, (tag) => {
          let next = tag.includes("w:rsid") ? dropAttr(tag, "w:rsid\\w*") : tag;
          if (/\sw:author\s*=/.test(next)) next = setAttr(setAttr(dropAttr(/RangeStart\b/.test(next) ? setAttr(next, "w:date", NO_DATE) : dropAttr(next, "w:date"), "\\w+:dateUtc"), "w:author", NOBODY), "w:initials", "A");
          else if (/:dateUtc\s*=/.test(next)) next = dropAttr(next, "\\w+:dateUtc");
          return next;
        });
        const changes = accept && (tags(text, CHANGES).length || /RangeStart/.test(text));
        const marks = noComments && /comment(Range|Reference)/.test(text);
        return changes || marks ? rewriteWord(text, { accept, comments: noComments }) : text;
      });
    }
    if (type === "xlsx") {
      if (name === main) {
        await pack.edit(name, (text) => text
          .replace(element("AlternateContent"), (block) => (/absPath/.test(block) ? "" : block)).replace(element("absPath"), "").replace(element("revisionPtr"), "")
          .replace(TAG, (tag) => (/^<(\w+:)?fileSharing\b/.test(tag) ? dropAttr(tag, "userName") : tag)));
      }
      if (/\/comments[^/]*\.xml$/.test(name)) {
        await pack.edit(name, (text) => {
          const names = leaves(text).filter(([key, author]) => key === "author" && !/^tc=\{/.test(author)).map(([, author]) => author);
          const next = text.replace(/(<(?:\w+:)?author>)(?!tc=\{)[^<]*/g, `$1${NOBODY}`);
          // Excel starts a note with the writer's name in bold.
          return names.reduce((all, author) => (author ? all.replaceAll(`>${escapeXml(author).replaceAll("&quot;", '"')}:<`, `>${NOBODY}:<`) : all), next);
        });
      }
      await pack.edit(name, (text) => (/threadedComment|<(\w+:)?person\b|refreshedBy|<(\w+:)?headers?\b/.test(text) ? text.replace(TAG, (tag) => {
        if (/^<(\w+:)?threadedComment\b/.test(tag)) return dropAttr(tag, "dT");
        if (/^<(\w+:)?person\b/.test(tag)) return setAttr(dropAttr(dropAttr(tag, "userId"), "providerId"), "displayName", NOBODY);
        if (/^<(\w+:)?pivotCacheDefinition\b/.test(tag)) return dropAttr(dropAttr(dropAttr(tag, "refreshedBy"), "refreshedDateIso"), "refreshedDate");
        if (/^<(\w+:)?header\b/.test(tag)) return setAttr(setAttr(tag, "userName", NOBODY), "dateTime", NO_DATE);
        return tag;
      }) : text));
    }
    if (type === "pptx" && /comment|authors/i.test(name)) {
      await pack.edit(name, (text) => text.replace(TAG, (tag) => {
        if (/^<(\w+:)?(cmAuthor|author)\b/.test(tag)) return setAttr(setAttr(setAttr(setAttr(tag, "name", NOBODY), "initials", "A"), "userId", NOBODY), "providerId", "None");
        if (/^<(\w+:)?(cm|reply)\b/.test(tag)) return setAttr(dropAttr(tag, "dt"), "created", NO_DATE);
        return tag;
      }));
    }
    if (drawsPictures(name)) {
      await pack.edit(name, (text) => text.replace(TAG, (tag) => (/^<(\w+:)?(docPr|cNvPr)\b/.test(tag)
        ? ["descr", "title", "name"].reduce((next, key) => (LOCAL_FILE.test(attr(next, key)) ? setAttr(next, key, key === "name" ? "Picture" : "") : next), tag) : tag)));
    }
  }

  // 3. Pictures and files inside the file have details of their own.
  for (const from of used) {
    for (const link of await pack.rels(from)) {
      if (link.outside || !pack.parts.has(link.target) || pack.parts.get(link.target).done) continue;
      if (link.type === "image") {
        const data = await pack.data(link.target);
        if (!detectType(data)) continue;
        try { const { bytes } = await cleanPicture(data); if (bytes.length !== data.length || bytes.some((v, i) => v !== data[i])) pack.put(link.target, bytes); } catch {}
      } else if (link.type === "package" && depth < 2) {
        try { pack.put(link.target, await strip(await open(await pack.data(link.target)), {}, choice, depth + 1)); } catch (error) { if (!(error instanceof MetadataError)) throw error; }
      }
      pack.parts.get(link.target).done = true;
    }
  }

  // 4. A new properties part, only with what the user chose to keep.
  const title = keep.title && value("title");
  const author = keep.credit && value("artist");
  if (title || author) {
    pack.put("docProps/core.xml", `<?xml version="1.0" encoding="UTF-8" standalone="yes"?>\n<cp:coreProperties xmlns:cp="http://schemas.openxmlformats.org/package/2006/metadata/core-properties" xmlns:dc="http://purl.org/dc/elements/1.1/">${title ? `<dc:title>${escapeXml(title)}</dc:title>` : ""}${author ? `<dc:creator>${escapeXml(author)}</dc:creator>` : ""}</cp:coreProperties>`);
    const ids = new Set((await pack.rels("")).map((link) => link.id));
    let id = 1;
    while (ids.has(`rId${id}`)) id += 1;
    await pack.edit("_rels/.rels", (text) => text.replace(/<\/((?:\w+:)?)Relationships>\s*$/, `<$1Relationship Id="rId${id}" Type="http://schemas.openxmlformats.org/package/2006/relationships/metadata/core-properties" Target="docProps/core.xml"/></$1Relationships>`));
    pack.links.delete("");
    await pack.edit("[Content_Types].xml", (text) => (tags(text, "Override").some((tag) => /^\/docProps\/core\.xml$/i.test(attr(tag, "PartName"))) ? text : text.replace(/<\/((?:\w+:)?)Types>\s*$/, '<$1Override PartName="/docProps/core.xml" ContentType="application/vnd.openxmlformats-package.core-properties+xml"/></$1Types>')));
  }

  // 5. Leave out everything the document no longer uses.
  const left = await pack.used();
  for (const name of [...pack.parts.keys()]) {
    const owner = /^(.*?)_rels\/([^/]*)\.rels$/.exec(name);
    const stays = name === "[Content_Types].xml" || name === "_rels/.rels" || left.has(name) || (owner && left.has(owner[1] + owner[2]));
    if (!stays) pack.parts.delete(name);
  }
  await pack.edit("[Content_Types].xml", (text) => text.replace(element("Override"), (tag) => (pack.parts.has(attr(tag, "PartName").replace(/^\//, "")) ? tag : "")));
  // Every changed part must still be well formed.
  for (const [name, part] of pack.parts) if (part.changed && /\.(xml|rels|vml)$/.test(name)) parse(new TextDecoder().decode(part.data));
  return writeZip(pack.parts);
}

export async function scan(bytes) {
  const file = await open(bytes);
  const { items, ask, signed } = await look(file);
  return { type: file.type, items, ask, blocked: signed ? SIGNED : "" };
}

// keep: { title, credit }. choice: comments and changes "names" | "remove", notes "keep" | "remove"
export async function clean(bytes, keep = {}, choice = {}) {
  const file = await open(bytes);
  return { type: file.type, bytes: await strip(file, keep, choice) };
}
