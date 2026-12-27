import { $, $all, copyText, escapeHtml, setText, toast } from "../core.js?v=c0e03c4342";
import { load, save, words } from "../saved.js?v=2c6fabfb91";

const KEY = "pt-student-citations";
const MAX_SAVED = 300;
const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"];
const SHORT = ["Jan.", "Feb.", "Mar.", "Apr.", "May", "June", "July", "Aug.", "Sept.", "Oct.", "Nov.", "Dec."];

// Which boxes each kind of source has. The ones in need are asked for when they are empty.
export const KINDS = {
  book: { fields: ["authors", "title", "year", "edition", "publisher", "place", "link"], need: ["title", "year", "publisher"] },
  chapter: { fields: ["authors", "title", "editors", "book", "year", "edition", "pages", "publisher", "place", "link"], need: ["title", "editors", "book", "year", "pages", "publisher"] },
  article: { fields: ["authors", "title", "journal", "year", "volume", "issue", "pages", "link"], need: ["title", "journal", "year", "volume", "pages"] },
  web: { fields: ["authors", "title", "site", "year", "month", "day", "link", "accessed"], need: ["title", "link"] },
  video: { fields: ["authors", "title", "channel", "site", "year", "month", "day", "link", "accessed"], need: ["title", "channel", "year", "link"] },
};
const FIELDS = [...new Set(Object.values(KINDS).flatMap((kind) => kind.fields))];
const NAMES = { title: "title", editors: "editor", book: "book title", year: "year", pages: "pages", publisher: "publisher", journal: "journal", volume: "volume", link: "link", channel: "channel" };

// "Smith, Jane" is a person. A line without a comma is an organization, and kept as it is.
export function readNames(text) {
  return String(text || "").split(/\r?\n/).map((line) => line.trim().replace(/\s+/g, " ")).filter(Boolean).map((line) => {
    const comma = line.indexOf(",");
    const [last, first] = comma > 0 ? [line.slice(0, comma).trim(), line.slice(comma + 1).trim()] : [line, ""];
    return first ? { last, first } : { org: last };
  });
}

// Mary Ann becomes M. A., and Jean-Paul becomes J.-P.
export function initials(first, gap = " ") {
  return first.replace(/\./g, ". ").split(/\s+/).filter(Boolean).map((part) => part.split("-").filter(Boolean).map((bit) => `${[...bit][0].toLocaleUpperCase("en")}.`).join("-")).join(gap);
}

const join = (list, last, comma) => (list.length < 2 ? list.join("") : `${list.slice(0, -1).join(", ")}${comma || (comma === null && list.length > 2) ? "," : ""} ${last} ${list.at(-1)}`);
const lastOf = (name) => name.org || name.last;
const it = (text) => ({ text, italic: true });
const tx = (text) => ({ text, italic: false });
const stop = (text) => (/[.!?…]$/.test(text) ? text : `${text}.`);
const ordinal = (number) => `${number}${number % 100 > 10 && number % 100 < 14 ? "th" : { 1: "st", 2: "nd", 3: "rd" }[number % 10] || "th"}`;
const pagesWith = (pages, gap = " ") => `${/[-–,]/.test(pages) ? "pp." : "p."}${gap}${pages}`;

function readLink(link) {
  const text = String(link || "").trim();
  const doi = /^(?:https?:\/\/(?:dx\.)?doi\.org\/|doi:\s*)?(10\.\d{4,9}\/\S+)$/i.exec(text);
  return doi ? { url: `https://doi.org/${doi[1]}`, doi: doi[1] } : { url: text, doi: "" };
}

function editionOf(text, word) {
  const clean = String(text || "").trim();
  const number = /^(\d{1,3})(?:st|nd|rd|th)?\.?(?:\s*(?:ed|edn|edition)\.?)?$/i.exec(clean);
  if (number) return Number(number[1]) > 1 ? `${ordinal(Number(number[1]))} ${word}` : "";
  return clean && !/\b(ed|edn)\b\.?$/i.test(clean) ? `${clean.replace(/\s*edition$/i, "")} ${word}` : clean.replace(/\s*(?:ed|edn)\.?$/i, ` ${word}`);
}

const apaNames = (names) => {
  const list = names.map((name) => name.org || `${name.last}, ${initials(name.first)}`);
  if (list.length > 20) return `${list.slice(0, 19).join(", ")}, . . . ${list.at(-1)}`;
  return join(list, "&", true);
};
const apaEditors = (names) => join(names.map((name) => name.org || `${initials(name.first)} ${name.last}`), "&", null);
const mlaNames = (names) => {
  const first = names[0].org || `${names[0].last}, ${names[0].first}`;
  if (names.length > 2) return `${first}, et al.`;
  return names.length === 2 ? `${first}, and ${names[1].org || `${names[1].first} ${names[1].last}`}` : first;
};
const harvardNames = (names) => join(names.map((name) => name.org || `${name.last}, ${initials(name.first, "")}`), "and", false);

// Gives { reference, inText, sentence } as pieces of text, some of them italic, and what is missing.
export function cite(style, kind, input) {
  const data = Object.fromEntries(FIELDS.map((field) => {
    const value = KINDS[kind].fields.includes(field) ? String(input[field] || "").trim() : "";
    return [field, field === "authors" || field === "editors" ? value : value.replace(/\s+/g, " ")];
  }));
  let authors = readNames(data.authors);
  const editors = readNames(data.editors);
  if (kind === "video" && !authors.length && data.channel && style !== "mla") authors = [{ org: data.channel }];
  const { url, doi } = readLink(data.link);
  const missing = KINDS[kind].need.filter((field) => !data[field]).map((field) => NAMES[field]);
  if (!authors.length && kind !== "video") missing.unshift("author");
  const title = data.title || "Title";
  const month = Number(data.month) >= 1 && Number(data.month) <= 12 ? Number(data.month) : 0;
  const day = month && Number(data.day) >= 1 && Number(data.day) <= 31 ? Number(data.day) : 0;
  const whole = kind === "book" || kind === "web" || kind === "video"; // these titles are not part of something bigger
  const same = (a, b) => a.toLowerCase() === b.toLowerCase();
  const site = data.site || (kind === "video" ? "YouTube" : "");
  const range = data.pages.replace(/\s*[-–—]+\s*/g, "–");
  const page = String(input.page || "").trim().replace(/^pp?\.\s*/i, "").replace(/\s*[-–—]+\s*/g, "–");
  const out = [];

  if (style === "apa") {
    const date = tx(`(${data.year || "n.d."}${data.year && month ? `, ${MONTHS[month - 1]}${day ? ` ${day}` : ""}` : ""}).`);
    const edition = editionOf(data.edition, "ed.");
    const heading = whole ? [it(edition || kind === "video" ? title : stop(title)), ...(edition ? [tx(` (${edition}).`)] : kind === "video" ? [tx(" [Video].")] : [])] : [tx(stop(title))];
    if (authors.length) out.push(tx(`${stop(apaNames(authors))} `), date, tx(" "), ...heading); else out.push(...heading, tx(" "), date);
    if (kind === "chapter") {
      const inside = [edition, range && pagesWith(range)].filter(Boolean).join(", ");
      out.push(tx(` In ${editors.length ? `${apaEditors(editors)} (${editors.length > 1 ? "Eds." : "Ed."}), ` : ""}`), it(data.book || "Book title"), tx(inside ? ` (${inside}).` : "."));
    }
    if (kind === "article") {
      out.push(tx(" "), it(data.journal || "Journal"));
      if (data.volume) out.push(tx(", "), it(data.volume));
      out.push(tx(`${data.issue ? `${data.volume ? "" : ", "}(${data.issue})` : ""}${range ? `, ${range}` : ""}.`));
    }
    if ((kind === "book" || kind === "chapter") && data.publisher) out.push(tx(` ${stop(data.publisher)}`));
    if (site && !(authors.length === 1 && authors[0].org && same(authors[0].org, site))) out.push(tx(` ${stop(site)}`));
    if (url) out.push(tx(` ${url}`));
  }

  if (style === "mla") {
    const edition = editionOf(data.edition, "ed.");
    const date = data.year ? [day, month && SHORT[month - 1], data.year].filter(Boolean).join(" ") : "";
    const hyphen = range.replace(/–/g, "-");
    const link = doi ? url : url.replace(/^https?:\/\//i, "");
    if (authors.length) out.push(tx(`${stop(mlaNames(authors))} `));
    if (kind === "book") out.push(it(stop(title))); else out.push(tx(`“${stop(title)}”`));
    const rest = [];
    const add = (...pieces) => { if (rest.length) rest.push(tx(", ")); rest.push(...pieces); };
    if (kind === "chapter") add(it(data.book || "Book title"));
    if (kind === "article") add(it(data.journal || "Journal"));
    if (site) add(it(site));
    if (editors.length) { const list = editors.map((name) => name.org || `${name.first} ${name.last}`); add(tx(`edited by ${list.length > 2 ? `${list[0]} et al.` : list.join(" and ")}`)); }
    if (kind === "video" && data.channel && !(authors.length === 1 && same(lastOf(authors[0]), data.channel))) add(tx(`uploaded by ${data.channel}`));
    if (edition) add(tx(edition));
    if (data.volume) add(tx(`vol. ${data.volume}`));
    if (data.issue) add(tx(`no. ${data.issue}`));
    if (data.publisher) add(tx(data.publisher));
    if (date) add(tx(date));
    if (hyphen) add(tx(pagesWith(hyphen)));
    if (link) add(tx(link));
    if (rest.length) out.push(tx(" "), ...rest, tx(rest.at(-1).text.endsWith(".") ? "" : "."));
    if (!date && data.accessed) { const [y, m, d] = data.accessed.split("-").map(Number); out.push(tx(` Accessed ${d} ${SHORT[m - 1]} ${y}.`)); }
  }

  if (style === "harvard") {
    const date = `(${data.year || "no date"})`;
    const edition = editionOf(data.edition, "edn.");
    const heading = whole ? [it(title)] : [tx(`‘${title}’`)];
    if (authors.length) out.push(tx(`${harvardNames(authors)} ${date} `), ...heading); else out.push(...heading, tx(` ${date}`));
    if (kind === "chapter") out.push(tx(`, in ${editors.length ? `${harvardNames(editors)} (${editors.length > 1 ? "eds" : "ed."}) ` : ""}`), it(data.book || "Book title"));
    if (kind === "article") out.push(tx(", "), it(data.journal || "Journal"), tx(`${data.volume ? `, ${data.volume}` : ""}${data.issue ? `${data.volume ? "" : ", "}(${data.issue})` : ""}`));
    const publisher = data.publisher ? `${data.place ? `${data.place}: ` : ""}${data.publisher}` : "";
    if (kind === "book" || kind === "chapter") out.push(tx(`${/[.!?]$/.test(out.at(-1).text) ? "" : "."}${edition ? ` ${edition}` : ""}${publisher ? ` ${publisher}` : ""}`));
    if (range) out.push(tx(`${kind === "chapter" && !publisher ? " " : ", "}${pagesWith(range)}`));
    const end = out.at(-1).text;
    if (!/[.!?]$/.test(end)) out.push(tx("."));
    if (url) {
      const [y, m, d] = String(data.accessed || "").split("-").map(Number);
      out.push(tx(` Available at: ${url}${!doi && d ? ` (Accessed: ${d} ${MONTHS[m - 1]} ${y})` : ""}.`));
    }
  }

  // In the text
  const last = authors.map(lastOf);
  const year = data.year || (style === "harvard" ? "no date" : "n.d.");
  const many = { apa: 3, mla: 3, harvard: 4 }[style];
  const nameTitle = whole && !(style === "mla" && kind !== "book") ? [it(title)] : [tx(style === "harvard" ? `‘${title}’` : `“${title}”`)];
  const who = (and) => {
    if (!last.length) return nameTitle;
    if (last.length < many) return [tx(join(last, and, false))];
    return style === "harvard" ? [tx(`${last[0]} `), it("et al.")] : [tx(`${last[0]} et al.`)];
  };
  const place = page ? (style === "mla" ? ` ${page.replace(/–/g, "-")}` : `, ${pagesWith(page)}`) : "";
  // APA puts the comma inside the quotation marks.
  const inside = style === "apa" && !last.length && !nameTitle[0].italic;
  const inText = style === "mla" ? [tx("("), ...who("and"), tx(`${place})`)] : inside ? [tx(`(“${title},” ${year}${place})`)] : [tx("("), ...who(style === "apa" ? "&" : "and"), tx(`, ${year}${place})`)];
  const sentence = style === "mla" ? [...who("and"), tx(` …${page ? ` (${page.replace(/–/g, "-")})` : ""}`)] : [...who("and"), tx(` (${year}${place})`)];
  return { reference: out.filter((piece) => piece.text), inText, sentence, missing };
}

export const plain = (pieces) => pieces.map((piece) => piece.text).join("");
export const rich = (pieces) => pieces.map((piece) => (piece.italic ? `<i>${escapeHtml(piece.text)}</i>` : escapeHtml(piece.text))).join("");
// Reference lists are in order of the first letters, without A, An or The at the start.
export const sortKey = (pieces) => plain(pieces).replace(/^[“‘"']+/, "").replace(/^(?:a|an|the)\s+/i, "").toLowerCase();
export const looksTitleCase = (title) => { const list = title.split(/\s+/).slice(1).filter((word) => /^\p{L}{4,}/u.test(word)); return list.length > 2 && list.every((word) => /^\p{Lu}/u.test(word)); };

// Keeps the italics when pasted into Word or Docs, and gives plain text elsewhere.
async function copyRich(html, text, message) {
  try {
    if (window.ClipboardItem && navigator.clipboard?.write) {
      await navigator.clipboard.write([new ClipboardItem({ "text/html": new Blob([html], { type: "text/html" }), "text/plain": new Blob([text], { type: "text/plain" }) })]);
      toast(message);
      return;
    }
  } catch {}
  copyText(text, null, message);
}

const init = (root) => {
  const old = load(KEY) || {};
  const fields = $all("[data-field]", root);
  const kind = () => $("#cm-kind", root).value;
  const style = () => $("#cm-style", root).value;
  const readSaved = (value) => (Array.isArray(value) ? value : []).filter((item) => item && item.kind in KINDS && item.data && typeof item.data === "object").slice(0, MAX_SAVED)
    .map((item) => ({ kind: item.kind, data: Object.fromEntries(KINDS[item.kind].fields.map((field) => [field, words(item.data[field], 3000)])) }));
  const saved = readSaved(old.saved);
  if (["apa", "mla", "harvard"].includes(old.style)) $("#cm-style", root).value = old.style;
  const now = new Date();
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  $("#cm-accessed", root).value = today;
  let current = null;

  const values = () => Object.fromEntries(fields.map((field) => [field.dataset.field, field.value]));
  const keep = () => { if (!save(KEY, { style: style(), saved })) toast("Your browser has no room left, so the list is not saved.", "error"); };
  const sorted = () => saved.map((item, i) => ({ i, pieces: cite(style(), item.kind, item.data).reference })).sort((a, b) => sortKey(a.pieces).localeCompare(sortKey(b.pieces), "en"));

  const list = () => {
    $("#cm-list", root).innerHTML = sorted().map(({ i, pieces }) => `<li><span class="st-hang">${rich(pieces)}</span><div class="st-row"><button class="btn btn-secondary" type="button" data-edit="${i}" aria-label="Edit: ${escapeHtml(plain(pieces).slice(0, 60))}">Edit</button><button class="btn btn-secondary" type="button" data-delete="${i}" aria-label="Remove: ${escapeHtml(plain(pieces).slice(0, 60))}">Remove</button></div></li>`).join("");
    setText("#cm-empty", saved.length ? "" : "No references yet. Add the ones you use, and they are put in order.", root);
    $("#cm-copy-all", root).hidden = !saved.length;
  };

  const update = () => {
    const shown = KINDS[kind()].fields;
    fields.forEach((field) => { if (field.dataset.field !== "page") field.closest(".field").hidden = !shown.includes(field.dataset.field); });
    const data = values();
    current = cite(style(), kind(), data);
    const empty = !data.title.trim();
    $("#cm-reference", root).innerHTML = empty ? "Your reference appears here." : rich(current.reference);
    $("#cm-in-text", root).innerHTML = empty ? "–" : rich(current.inText);
    $("#cm-sentence", root).innerHTML = empty ? "–" : rich(current.sentence);
    ["#cm-copy", "#cm-copy-in", "#cm-add"].forEach((id) => { $(id, root).disabled = empty; });
    const people = [...readNames(data.authors), ...(shown.includes("editors") ? readNames(data.editors) : [])];
    const loose = people.find((name) => name.org && /^\p{Lu}[\p{L}'’.-]*(?: \p{Lu}[\p{L}'’.-]*){1,2}$/u.test(name.org));
    setText("#cm-note", empty ? "" : [
      current.missing.length && `Still empty: ${current.missing.join(", ")}.`,
      loose && `"${loose.org}" is used as an organization. For a person, write the last name first: ${loose.org.split(" ").at(-1)}, ${loose.org.split(" ").slice(0, -1).join(" ")}.`,
      style() !== "mla" && looksTitleCase(data.title) && "This style writes most titles with a capital only for the first word and for names.",
    ].filter(Boolean).join(" "), root);
  };

  fields.forEach((field) => field.addEventListener("input", update));
  $("#cm-kind", root).addEventListener("input", update);
  $("#cm-style", root).addEventListener("input", () => { keep(); update(); list(); });
  $("#cm-copy", root).addEventListener("click", () => copyRich(rich(current.reference), plain(current.reference), "Reference copied"));
  $("#cm-copy-in", root).addEventListener("click", () => copyRich(rich(current.inText), plain(current.inText), "Citation copied"));
  $("#cm-copy-all", root).addEventListener("click", () => {
    const all = sorted();
    copyRich(all.map(({ pieces }) => `<p style="margin-left:0.5in;text-indent:-0.5in">${rich(pieces)}</p>`).join(""), all.map(({ pieces }) => plain(pieces)).join("\n\n"), "List copied");
  });
  $("#cm-add", root).addEventListener("click", () => {
    if (saved.length >= MAX_SAVED) { toast(`The list holds ${MAX_SAVED} references.`, "error"); return; }
    const all = values();
    const data = Object.fromEntries(KINDS[kind()].fields.map((field) => [field, all[field]]));
    if (saved.some((item) => item.kind === kind() && JSON.stringify(item.data) === JSON.stringify(data))) { toast("This one is already in your list."); return; }
    saved.push({ kind: kind(), data });
    keep();
    list();
    toast("Added to your list");
  });
  $("#cm-clear", root).addEventListener("click", () => { fields.forEach((field) => { field.value = field.dataset.field === "accessed" ? today : ""; }); update(); $("#cm-authors", root).focus(); });
  $("#cm-list", root).addEventListener("click", (event) => {
    const { edit, delete: remove } = event.target.closest("button")?.dataset || {};
    if (edit === undefined && remove === undefined) return;
    const [item] = saved.splice(Number(edit ?? remove), 1);
    if (edit !== undefined) {
      $("#cm-kind", root).value = item.kind;
      fields.forEach((field) => { field.value = item.data[field.dataset.field] || ""; });
      update();
      toast("Change it, then add it to your list again");
    }
    keep();
    list();
    $("#cm-authors", root).focus();
  });
  update();
  list();
};

export default init;
