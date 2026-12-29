import {
  $,
  $all,
  copyText,
  downloadTextFile,
  setStatus,
} from "../core.js?v=d663c2f893";

const MAX_BYTES = 500 * 1024; // Google reads no more than this
const lines = (text) => String(text || "").split(/\r\n|\r|\n/).map((line) => line.trim()).filter(Boolean);
// "https://example.com/a?b" and "a?b" → "/a?b"
const toPath = (value) => {
  const path = /^https?:\/\//i.test(value) ? value.replace(/^https?:\/\/[^/?#]*/i, "") : value;
  return /^[/*]/.test(path) ? path : `/${path}`;
};

export function buildRobots({ access = "all", block = "", allow = "", bots = [], sitemaps = "" }) {
  const rules = access === "none" ? ["Disallow: /"] : [
    ...lines(block).map((path) => `Disallow: ${toPath(path)}`),
    ...lines(allow).map((path) => `Allow: ${toPath(path)}`),
  ];
  const groups = [["User-agent: *", ...(rules.length ? rules : ["Disallow:"])].join("\n")];
  if (access !== "none" && bots.length) groups.push([...bots.map((bot) => `User-agent: ${bot}`), "Disallow: /"].join("\n"));
  const maps = lines(sitemaps).map((url) => `Sitemap: ${url}`);
  if (maps.length) groups.push(maps.join("\n"));
  return `${groups.join("\n\n")}\n`;
}

const agentName = (value) => value.trim().split(/[\s/]/)[0].toLowerCase();

// Reads the file the way RFC 9309 and Google describe it, and notes what
// crawlers will skip.
export function parseRobots(text) {
  const groups = [];
  const sitemaps = [];
  const issues = [];
  let group = null;
  let open = false; // still listing user agents for the current group
  const issue = (line, message) => issues.push({ line, message });
  String(text || "").replace(/^\uFEFF/, "").split(/\r\n|\r|\n/).forEach((raw, index) => {
    const number = index + 1;
    const line = raw.replace(/#.*/, "").trim();
    if (!line) return;
    const colon = line.indexOf(":");
    if (colon < 0) { issue(number, `"${line.slice(0, 60)}" has no colon, so crawlers may skip it.`); return; }
    const key = line.slice(0, colon).trim().toLowerCase();
    const value = line.slice(colon + 1).trim();
    if (key === "user-agent") {
      if (!open) { group = { agents: [], rules: [] }; groups.push(group); open = true; }
      if (value) group.agents.push(agentName(value));
      else issue(number, "User-agent has no crawler name.");
    } else if (key === "allow" || key === "disallow") {
      if (!group) { issue(number, "This rule comes before any User-agent line, so it is ignored."); return; }
      open = false;
      if (!value) return; // an empty rule means "no limit"
      if (!/^[/*]/.test(value)) { issue(number, `"${value.slice(0, 60)}" should start with /, so it matches nothing now.`); return; }
      group.rules.push({ allow: key === "allow", path: value, line: number });
    } else if (key === "sitemap") {
      if (/^https?:\/\/[^/\s]+/i.test(value)) sitemaps.push(value);
      else issue(number, "A sitemap needs its full address, starting with https://.");
    } else if (key === "crawl-delay") issue(number, "Google ignores Crawl-delay. Some other crawlers use it.");
    else if (key === "noindex") issue(number, "Google does not support Noindex here. Use a robots meta tag on the page instead.");
    else issue(number, `"${key.slice(0, 40)}" is not a standard line, so most crawlers skip it.`);
  });
  if (new TextEncoder().encode(String(text || "")).length > MAX_BYTES) issue(0, "The file is over 500 KB. Google ignores everything after that.");
  if (groups.some((g) => g.agents.includes("*") && g.rules.some((r) => !r.allow && /^\/\*?$/.test(r.path)) && !g.rules.some((r) => r.allow))) {
    issue(0, "The whole site is blocked for every crawler without its own rules, search engines included.");
  }
  return { groups, sitemaps, issues };
}

// One spelling for addresses and rules: %7E → ~, %c3 → %C3, é → %C3%A9.
const normalize = (path) => path
  .replace(/[^\x21-\x7e]+/gu, (part) => { try { return encodeURIComponent(part); } catch { return part; } })
  .replace(/%[0-9a-f]{2}/gi, (code) => {
    const char = String.fromCharCode(parseInt(code.slice(1), 16));
    return /[A-Za-z0-9\-._~]/.test(char) ? char : code.toUpperCase();
  });

// * matches anything and a final $ means "ends here".
export function pathMatches(path, rule) {
  const end = rule.endsWith("$");
  const parts = (end ? rule.slice(0, -1) : rule).split("*");
  if (!path.startsWith(parts[0])) return false;
  let at = parts[0].length;
  if (parts.length === 1) return !end || at === path.length;
  const last = parts.pop();
  for (const part of parts.slice(1)) {
    const found = path.indexOf(part, at);
    if (found < 0) return false;
    at = found + part.length;
  }
  return end ? path.length - last.length >= at && path.endsWith(last) : path.indexOf(last, at) >= 0;
}

export function checkAddress(robots, bot, address) {
  let url;
  try { url = new URL(address.trim(), "https://example.com/"); } catch { return { error: "This is not a valid address." }; }
  if (!/^https?:$/.test(url.protocol)) return { error: "Only web addresses can be checked." };
  const path = normalize(url.pathname + url.search);
  if (path === "/robots.txt") return { allowed: true, reason: "Crawlers may always read robots.txt." };
  const name = agentName(bot || "*");
  // Googlebot-Image and similar use the Googlebot rules when they have none of their own.
  const names = [name, ...(/^googlebot-(image|news|video)$/.test(name) ? ["googlebot"] : []), "*"];
  const used = names.find((agent) => robots.groups.some((group) => group.agents.includes(agent)));
  const rules = robots.groups.filter((group) => group.agents.includes(used)).flatMap((group) => group.rules);
  const best = rules
    .map((rule) => ({ ...rule, length: normalize(rule.path).length }))
    .filter((rule) => pathMatches(path, normalize(rule.path)))
    .sort((a, b) => b.length - a.length || Number(b.allow) - Number(a.allow))[0];
  if (!best) return { allowed: true, reason: used ? "No rule matches it." : "No rules for this crawler." };
  return { allowed: best.allow, reason: `Line ${best.line}: ${best.allow ? "Allow" : "Disallow"}: ${best.path}` };
}

const init = (root) => {
  const file = $("#rt-file", root);
  let made = "";

  const options = () => ({
    access: $("#rt-access", root).value,
    block: $("#rt-block", root).value,
    allow: $("#rt-allow", root).value,
    bots: $all("[data-bot]", root).filter((box) => box.checked).map((box) => box.dataset.bot),
    sitemaps: $("#rt-sitemaps", root).value,
  });

  const check = () => {
    const robots = parseRobots(file.value);
    const list = $("#rt-issues", root);
    list.replaceChildren(...robots.issues.slice(0, 50).map(({ line, message }) => {
      const item = document.createElement("li");
      item.textContent = line ? `Line ${line}: ${message}` : message;
      return item;
    }));
    if (!file.value.trim()) setStatus($("#rt-status", root), "ok", "The file is empty.", "Crawlers may open every page.");
    else if (robots.issues.length) setStatus($("#rt-status", root), "warn", `${robots.issues.length} thing${robots.issues.length === 1 ? "" : "s"} to check.`);
    else setStatus($("#rt-status", root), "ok", "No problems found.");

    const results = lines($("#rt-urls", root).value).slice(0, 500).map((address) => {
      const result = checkAddress(robots, $("#rt-bot", root).value, address);
      const item = document.createElement("li");
      const name = document.createElement("strong");
      name.textContent = `${result.error ? "Not checked" : result.allowed ? "Allowed" : "Blocked"}: ${address}`;
      const why = document.createElement("span");
      why.textContent = result.error || result.reason;
      item.append(name, why);
      return item;
    });
    $("#rt-results", root).replaceChildren(...results);
  };

  const make = () => {
    if (file.value.trim() && file.value !== made && !window.confirm("Replace the file you typed or pasted?")) return;
    made = buildRobots(options());
    file.value = made;
    check();
  };

  // The file follows the options until someone edits it by hand.
  const follow = () => { if (file.value === made) make(); };
  $("#rt-options", root).addEventListener("input", follow);
  $("#rt-make", root).addEventListener("click", make);
  [file, $("#rt-bot", root), $("#rt-urls", root)].forEach((element) => element.addEventListener("input", check));
  $("#rt-copy", root).addEventListener("click", () => copyText(file.value, file, "robots.txt copied"));
  $("#rt-download", root).addEventListener("click", () => downloadTextFile("robots.txt", file.value));
  make();
};

export default init;
