import {
  $,
  copyText,
  downloadTextFile,
  fileTooLarge,
  setStatus,
  toast,
} from "../core.js?v=d663c2f893";

const NAMESPACE = "http://www.sitemaps.org/schemas/sitemap/0.9";
const MAX_URLS = 50000;
const MAX_BYTES = 50 * 1024 * 1024;
const MAX_LOC = 2048;
const XML = '<?xml version="1.0" encoding="UTF-8"?>\n';
const escapeXml = (value) => value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&apos;");
const bytes = (text) => new TextEncoder().encode(text).length;

// The date forms a sitemap may use: 2026, 2026-12, 2026-12-27 or with a time and time zone.
export function validDate(value) {
  const m = /^(\d{4})(?:-(\d\d)(?:-(\d\d)(?:T(\d\d):(\d\d)(?::(\d\d)(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d))?)?)?$/.exec(value);
  if (!m) return false;
  const [, year, month = "01", day = "01", hour = "00", minute = "00", second = "00"] = m;
  const date = new Date(Date.UTC(+year, +month - 1, +day));
  return date.getUTCMonth() === +month - 1 && date.getUTCDate() === +day && +hour < 24 && +minute < 60 && +second < 60;
}

// One address per line, with an optional date after a space.
export function readAddresses(text, site = "") {
  const pages = new Map();
  const skipped = [];
  let repeated = 0;
  let base;
  try { base = site.trim() ? new URL(/^https?:\/\//i.test(site.trim()) ? site.trim() : `https://${site.trim()}`) : undefined; } catch {}
  String(text || "").split(/\r\n|\r|\n/).forEach((raw, index) => {
    const line = raw.trim();
    if (!line) return;
    const [address, date = "", ...rest] = line.split(/\s+/);
    const skip = (reason) => skipped.push({ line: index + 1, reason });
    if (rest.length) { skip("has spaces in it"); return; }
    if (date && !validDate(date)) { skip(`"${date.slice(0, 30)}" is not a date like 2026-12-27`); return; }
    let url;
    try {
      // "example.com/about" is a full address too when the site is example.com.
      if (base && address.toLowerCase().split(/[/?#]/)[0] === base.host) url = new URL(`${base.protocol}//${address}`);
      else url = /^https?:\/\//i.test(address) ? new URL(address) : base && !/^[a-z][a-z0-9+.-]*:/i.test(address) ? new URL(address, base) : null;
    } catch {}
    if (!url) { skip(base ? "is not a web address" : "is not a full address: add your site address above, or start it with https://"); return; }
    url.hash = "";
    if (url.href.length >= MAX_LOC) { skip(`is longer than ${MAX_LOC} characters`); return; }
    if (pages.has(url.href)) { repeated += 1; if (date) pages.set(url.href, date); return; }
    pages.set(url.href, date);
  });
  const list = [...pages].map(([loc, lastmod]) => ({ loc, lastmod }));
  const origins = [...new Set(list.map((page) => new URL(page.loc).origin))];
  return { pages: list, skipped, repeated, origins };
}

// Over 50,000 pages or 50 MB, the list is split and a sitemap index is added.
export function buildSitemaps(pages, { maxUrls = MAX_URLS, maxBytes = MAX_BYTES } = {}) {
  if (!pages.length) return [];
  const open = `${XML}<urlset xmlns="${NAMESPACE}">\n`;
  const close = "</urlset>\n";
  const parts = [];
  let current = [];
  let size = 0;
  for (const { loc, lastmod } of pages) {
    const entry = `  <url>\n    <loc>${escapeXml(loc)}</loc>\n${lastmod ? `    <lastmod>${lastmod}</lastmod>\n` : ""}  </url>\n`;
    const length = bytes(entry);
    if (current.length && (current.length >= maxUrls || size + length + 200 > maxBytes)) { parts.push(current); current = []; size = 0; }
    current.push(entry);
    size += length;
  }
  parts.push(current);
  if (parts.length === 1) return [{ name: "sitemap.xml", text: `${open}${parts[0].join("")}${close}` }];
  const origin = new URL(pages[0].loc).origin;
  const files = parts.map((part, i) => ({ name: `sitemap-${i + 1}.xml`, text: `${open}${part.join("")}${close}` }));
  const index = `${XML}<sitemapindex xmlns="${NAMESPACE}">\n${files.map((file) => `  <sitemap>\n    <loc>${escapeXml(`${origin}/${file.name}`)}</loc>\n  </sitemap>\n`).join("")}</sitemapindex>\n`;
  return [{ name: "sitemap.xml", text: index }, ...files];
}

// sitemap: { root, namespace, size, entries: [{ loc, lastmod, extra }] }, as readSitemap returns it.
export function checkSitemap(sitemap, now = Date.now()) {
  const found = new Map();
  const add = (level, message, example) => {
    const entry = found.get(message) || { level, message, count: 0, examples: [] };
    entry.count += 1;
    if (example && entry.examples.length < 3) entry.examples.push(example);
    found.set(message, entry);
  };
  const { root, namespace, entries, size = 0 } = sitemap;
  if (root !== "urlset" && root !== "sitemapindex") {
    add("error", `The file starts with <${root}>. A sitemap starts with <urlset> or <sitemapindex>.`);
    return { index: false, count: 0, problems: [...found.values()] };
  }
  if (namespace !== NAMESPACE) add("error", `The first tag needs xmlns="${NAMESPACE}".`);
  if (!entries.length) add("error", "There are no addresses in it.");
  if (entries.length > MAX_URLS) add("error", "It has more than 50,000 addresses. Split it into several sitemaps.");
  if (size > MAX_BYTES) add("error", "It is bigger than 50 MB. Split it into several sitemaps.");
  const seen = new Set();
  let origin = "";
  entries.forEach(({ loc, lastmod, extra }, i) => {
    const at = loc || `entry ${i + 1}`;
    let url = null;
    if (!loc) add("error", "An entry has no address (<loc>).", `entry ${i + 1}`);
    else {
      try { url = /^https?:\/\//i.test(loc) ? new URL(loc) : null; } catch {}
      if (!url || /\s/.test(loc)) add("error", "Not a full web address.", at);
      else {
        origin ||= url.origin;
        if (url.origin !== origin) add("warn", `Not on ${origin}, like the first address. Search engines may skip it.`, at);
        if (url.hash) add("warn", "The part after # is ignored by search engines.", at);
      }
      if (loc.length >= MAX_LOC) add("error", `An address is longer than ${MAX_LOC} characters.`, at.slice(0, 80));
      if (seen.has(loc)) add("warn", "The same address is listed more than once.", at);
      seen.add(loc);
    }
    if (lastmod) {
      if (!validDate(lastmod)) add("error", "The date is not in a form search engines read, such as 2026-12-27.", `${lastmod.slice(0, 40)} (${at})`);
      else if (Date.parse(lastmod) > now + 864e5) add("warn", "The date is in the future.", `${lastmod} (${at})`);
    }
    if (extra) add("note", "Google ignores <priority> and <changefreq>. They do no harm.");
  });
  const order = { error: 0, warn: 1, note: 2 };
  return { index: root === "sitemapindex", count: entries.length, problems: [...found.values()].sort((a, b) => order[a.level] - order[b.level]) };
}

export function readSitemap(text) {
  const doc = new DOMParser().parseFromString(text, "application/xml");
  if (doc.querySelector("parsererror")) {
    const start = text.replace(/^\uFEFF/, "");
    return { error: !/^\s*</.test(start) ? "This is not a valid sitemap file: it is not XML."
      : /^\s+<\?xml/.test(start) ? "There is a space or an empty line before <?xml. Remove it."
      : /&(?!(?:amp|lt|gt|quot|apos|#\d+|#x[0-9a-f]+);)/i.test(start) ? "An & must be written as &amp; in a sitemap."
        : "The XML is broken: a tag is probably not closed." };
  }
  const element = doc.documentElement;
  const child = (node, name) => [...node.children].find((c) => c.localName === name && c.namespaceURI === node.namespaceURI)?.textContent.trim() || "";
  const entries = [...element.children].filter((node) => node.localName === "url" || node.localName === "sitemap").map((node) => ({
    loc: child(node, "loc"), lastmod: child(node, "lastmod"), extra: Boolean(child(node, "priority") || child(node, "changefreq")),
  }));
  return { root: element.localName, namespace: element.namespaceURI, size: bytes(text), entries };
}

const plural = (n, word) => `${n.toLocaleString("en")} ${word}${n === 1 ? "" : word.endsWith("s") ? "es" : "s"}`;
const PREVIEW = 20000; // characters: more would make the page slow

const init = (root) => {
  let files = [];
  const make = () => {
    const { pages, skipped, repeated, origins } = readAddresses($("#sm-urls", root).value, $("#sm-site", root).value);
    files = buildSitemaps(pages);
    const notes = [
      repeated && `${plural(repeated, "repeat")} left out.`,
      origins.length > 1 && `They are on ${origins.length} different sites: a sitemap should list one.`,
      files.length > 1 && `Split into ${files.length - 1} files and an index. Put them all in your site's main folder.`,
      skipped.length && `${plural(skipped.length, "line")} left out. ${skipped.slice(0, 3).map((s) => `Line ${s.line} ${s.reason}.`).join(" ")}`,
    ].filter(Boolean).join(" ");
    if (!pages.length && !skipped.length) setStatus($("#sm-status", root), "ok", "Paste your addresses to start.");
    else setStatus($("#sm-status", root), !pages.length ? "error" : skipped.length || origins.length > 1 ? "warn" : "ok", `${plural(pages.length, "address")} in the sitemap.`, notes);
    const text = files[0]?.text || "";
    $("#sm-output", root).textContent = text.length > PREVIEW ? `${text.slice(0, PREVIEW)}\n… Download the file to see the rest.` : text;
    $("#sm-files", root).replaceChildren(...files.slice(1).map((file, i) => {
      const button = document.createElement("button");
      button.type = "button";
      button.className = "btn btn-secondary";
      button.textContent = `Download ${file.name}`;
      button.addEventListener("click", () => downloadTextFile(file.name, files[i + 1].text, "application/xml"));
      return button;
    }));
  };

  const show = (level, title, problems = []) => {
    setStatus($("#sm-check-status", root), level, title);
    $("#sm-problems", root).replaceChildren(...problems.map((problem) => {
      const item = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = `${problem.message}${problem.count > 1 ? ` (${problem.count.toLocaleString("en")} times)` : ""}`;
      item.append(name);
      problem.examples.forEach((example) => { const line = document.createElement("span"); line.textContent = example; item.append(line); });
      return item;
    }));
  };
  const check = (text) => {
    if (!text.trim()) { show("ok", "Paste or open a sitemap to check it."); return; }
    const sitemap = readSitemap(text);
    if (sitemap.error) { show("error", sitemap.error); return; }
    const { index, count, problems } = checkSitemap(sitemap);
    const real = problems.filter((problem) => problem.level !== "note").length;
    const what = index ? `a sitemap index with ${plural(count, "sitemap")}` : `a sitemap with ${plural(count, "address")}`;
    show(problems.some((p) => p.level === "error") ? "error" : real ? "warn" : "ok", real ? `${plural(real, "problem")} found in ${what}.` : `No problems found in ${what}.`, problems);
  };

  ["#sm-urls", "#sm-site"].forEach((id) => $(id, root).addEventListener("input", make));
  $("#sm-copy", root).addEventListener("click", () => copyText(files[0]?.text, $("#sm-output", root), "Sitemap copied"));
  $("#sm-download", root).addEventListener("click", () => {
    if (files.length) downloadTextFile(files[0].name, files[0].text, "application/xml");
    else toast("Add at least one address first.", "error");
  });
  $("#sm-xml", root).addEventListener("input", (event) => check(event.target.value));
  $("#sm-open", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const tooLarge = fileTooLarge(file, 60);
    if (tooLarge) { show("error", tooLarge); return; }
    const text = await file.text();
    // A very long text would freeze the box, so only short files are shown in it.
    $("#sm-xml", root).value = text.length < 500000 ? text : "";
    check(text);
  });
  make();
  check("");
};

export default init;
