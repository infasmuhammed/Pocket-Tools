import {
  $,
  $all,
  copyText,
  csvEscape,
  downloadTextFile,
  setText,
  toast,
} from "../core.js?v=d663c2f893";

const SMALL_WORDS = new Set("a an and are as at but by for from in into is it of on or the to was were with".split(" "));
// Letters that do not split into a plain letter and an accent.
const LETTERS = { ß: "ss", æ: "ae", œ: "oe", ø: "o", đ: "d", ð: "d", þ: "th", ł: "l", ı: "i", ŋ: "n", ħ: "h" };

export function slugify(title, { separator = "-", max = 0, dropSmall = false, plain = false } = {}) {
  const text = String(title || "").toLowerCase()
    // Accents come off Latin letters only: in Hindi, Arabic and others the marks are part of the word.
    .normalize("NFD").replace(/(\p{Script=Latin})\p{M}+/gu, "$1").normalize("NFC")
    .replace(/[ßæœøđðþłıŋħ]/g, (letter) => LETTERS[letter])
    .replace(/(?<=\p{L})['’](?=\p{L})/gu, "")
    .replace(/&/g, " and ");
  let words = text.split(plain ? /[^a-z0-9]+/ : /[^\p{L}\p{M}\p{N}]+/u).filter(Boolean);
  if (dropSmall) {
    const kept = words.filter((word) => !SMALL_WORDS.has(word));
    if (kept.length) words = kept;
  }
  if (max > 0) {
    const fits = [];
    let length = 0;
    for (const word of words) {
      const next = length + (fits.length ? 1 : 0) + [...word].length;
      if (next > max) break;
      fits.push(word);
      length = next;
    }
    words = fits.length || !words.length ? fits : [[...words[0]].slice(0, max).join("")];
  }
  return words.join(separator);
}

// One slug per title. Repeats get -2, -3 and so on.
export function makeSlugs(text, options = {}) {
  const separator = options.separator || "-";
  const used = new Set();
  return String(text || "").split(/\r\n|\r|\n/).map((line) => line.trim()).filter(Boolean).map((title) => {
    const first = slugify(title, options);
    let slug = first;
    for (let n = 2; slug && used.has(slug); n += 1) {
      const ending = `${separator}${n}`;
      const room = options.max > 0 ? Math.max(1, options.max - ending.length) : Infinity;
      slug = `${[...first].slice(0, room).join("").replace(/[-_]+$/, "")}${ending}`;
    }
    if (slug) used.add(slug);
    return { title, slug, changed: slug !== first };
  });
}

const init = (root) => {
  let slugs = [];
  const prefix = () => {
    const value = $("#sl-prefix", root).value.trim();
    return value && !/[/=]$/.test(value) ? `${value}/` : value;
  };
  const run = () => {
    slugs = makeSlugs($("#sl-titles", root).value, {
      separator: $("#sl-separator", root).value,
      max: Math.max(0, Math.floor(Number($("#sl-max", root).value) || 0)),
      dropSmall: $("#sl-small", root).checked,
      plain: $("#sl-plain", root).checked,
    });
    const made = slugs.filter((item) => item.slug);
    setText("#sl-output", made.map((item) => prefix() + item.slug).join("\n"), root);
    const empty = slugs.filter((item) => !item.slug);
    const repeated = slugs.filter((item) => item.changed).length;
    setText("#sl-status", slugs.length ? [
      `${made.length} slug${made.length === 1 ? "" : "s"}.`,
      repeated && `${repeated} repeated, so a number was added.`,
      empty.length && `${empty.length} left out because no letters or numbers were left: ${empty.slice(0, 3).map((item) => `"${item.title.slice(0, 40)}"`).join(", ")}.`,
    ].filter(Boolean).join(" ") : "Type a title to see its slug.", root);
  };
  $all("input,select,textarea", root).forEach((element) => element.addEventListener("input", run));
  $("#sl-copy", root).addEventListener("click", () => copyText($("#sl-output", root).textContent, $("#sl-output", root), "Slugs copied"));
  $("#sl-download", root).addEventListener("click", () => {
    if (!slugs.length) { toast("Add at least one title first.", "error"); return; }
    const rows = [["Title", "Slug"], ...slugs.map((item) => [item.title, item.slug && prefix() + item.slug])];
    downloadTextFile("slugs.csv", `\uFEFF${rows.map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\r\n")}\r\n`, "text/csv");
  });
  run();
};

export default init;
