import {
  $,
  $all,
  copyText,
  csvEscape,
  debounce,
  downloadTextFile,
  escapeHtml,
  flashAction,
  formatBytes,
  setText,
  statGrid,
  toast,
} from "../core.js?v=35a46596cb";

const FIRST = ["Amara", "Liam", "Sofia", "Noah", "Mei", "Omar", "Elena", "Lucas", "Aisha", "Hugo", "Nina", "Kenji", "Zoe", "Mateo", "Ingrid", "Tariq", "Chloe", "Ravi", "Freya", "Diego", "Björn", "Renée", "Siobhán", "José"];
const LAST = ["Smith", "Okafor", "García", "Chen", "Müller", "Khan", "Rossi", "O'Brien", "Nguyen", "Silva", "Kowalski", "Haddad", "Larsen", "Tanaka", "Martin", "Smith-Jones", "van der Berg", "Novak", "Dubois", "Patel"];
const STREETS = ["Maple Street", "Station Road", "Harbour Lane", "Park Avenue", "Mill Lane", "Cedar Drive", "King Street", "Sunset Boulevard"];
const PLACES = [["Springfield", "United States", "01101"], ["Leeds", "United Kingdom", "LS1 4AP"], ["Lyon", "France", "69001"], ["Berlin", "Germany", "10115"], ["Toronto", "Canada", "M5H 2N2"], ["Sydney", "Australia", "2000"], ["Osaka", "Japan", "530-0001"], ["Porto", "Portugal", "4000-001"]];
const COMPANIES = ["Northwind Labs", "Blue Kettle", "Paper Lantern", "Quiet Harbor", "Orbit & Co", "Fern Street Studio", "Copperline", "Tiny Atlas"];

// Small seeded generator, so the same seed always gives the same rows.
export function seededRandom(seed) {
  let state = 2166136261;
  for (const char of String(seed)) { state ^= char.codePointAt(0); state = Math.imul(state, 16777619); }
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const plain = (text) => text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z]+/g, "");
const DAY = 86400000;

// Each field gets the row context (one person per row) so related fields agree.
export const FIELDS = {
  id: ["ID", (c) => c.index + 1],
  uuid: ["UUID", (c) => {
    const hex = Array.from({ length: 32 }, () => c.int(0, 15).toString(16));
    hex[12] = "4";
    hex[16] = "89ab"[c.int(0, 3)];
    const s = hex.join("");
    return `${s.slice(0, 8)}-${s.slice(8, 12)}-${s.slice(12, 16)}-${s.slice(16, 20)}-${s.slice(20)}`;
  }],
  first_name: ["First name", (c) => c.first],
  last_name: ["Last name", (c) => c.last],
  full_name: ["Full name", (c) => `${c.first} ${c.last}`],
  // example.com and 555-01xx numbers are reserved, so nobody real is contacted.
  email: ["Email", (c) => `${plain(c.first)}.${plain(c.last)}${c.index + 1}@example.com`],
  phone: ["Phone", (c) => `+1 202-555-01${String(c.int(0, 99)).padStart(2, "0")}`],
  company: ["Company", (c) => c.pick(COMPANIES)],
  street: ["Street", (c) => `${c.int(1, 999)} ${c.pick(STREETS)}`],
  city: ["City", (c) => c.place[0]],
  postcode: ["Postcode", (c) => c.place[2]],
  country: ["Country", (c) => c.place[1]],
  birth_date: ["Birth date", (c) => new Date(Date.UTC(1950, 0, 1) + c.int(0, 20000) * DAY).toISOString().slice(0, 10)],
  created_at: ["Created at", (c) => new Date(Date.UTC(2024, 0, 1) + c.int(0, 730 * 86400) * 1000).toISOString().replace(".000", "")],
  amount: ["Amount", (c) => c.int(100, 99999) / 100],
  quantity: ["Quantity", (c) => c.int(1, 20)],
  is_active: ["Active", (c) => c.random() > 0.3],
  status: ["Status", (c) => c.pick(["new", "active", "paused", "closed"])],
  ip_address: ["IP address", (c) => `${c.pick(["192.0.2", "198.51.100", "203.0.113"])}.${c.int(1, 254)}`],
  website: ["Website", (c) => `https://${plain(c.last)}.example.com`],
};

export function generateRows(count, fields, seed, blankPercent = 0) {
  const random = seededRandom(seed);
  const int = (min, max) => Math.floor(random() * (max - min + 1)) + min;
  const pick = (items) => items[int(0, items.length - 1)];
  return Array.from({ length: count }, (_, index) => {
    const context = { index, random, int, pick, first: pick(FIRST), last: pick(LAST), place: pick(PLACES) };
    return Object.fromEntries(fields.map((name) => {
      const value = FIELDS[name][1](context);
      const blank = blankPercent > 0 && name !== "id" && name !== "uuid" && random() * 100 < blankPercent;
      return [name, blank ? null : value];
    }));
  });
}

export function formatRows(rows, fields, format, table = "users") {
  if (format === "json") return JSON.stringify(rows, null, 2);
  if (format === "jsonl") return rows.map((row) => JSON.stringify(row)).join("\n");
  if (format === "sql") {
    const quote = (value) => value === null ? "NULL" : typeof value === "number" ? String(value) : typeof value === "boolean" ? String(value).toUpperCase() : `'${String(value).replace(/'/g, "''")}'`;
    const name = table.replace(/[^A-Za-z0-9_]/g, "_") || "users";
    return rows.map((row) => `INSERT INTO ${name} (${fields.join(", ")}) VALUES (${fields.map((field) => quote(row[field])).join(", ")});`).join("\n");
  }
  return [fields.join(","), ...rows.map((row) => fields.map((field) => csvEscape(row[field] ?? "")).join(","))].join("\r\n");
}

const DEFAULTS = ["id", "full_name", "email", "phone", "city", "country", "created_at"];

const init = (root) => {
  $("#td-fields", root).innerHTML = Object.entries(FIELDS).map(([id, [label]]) => `<label class="ui-choice"><input type="checkbox" value="${id}"${DEFAULTS.includes(id) ? " checked" : ""}><span>${escapeHtml(label)}</span></label>`).join("");
  const newSeed = () => String(Math.floor(Math.random() * 900000) + 100000);
  $("#td-seed", root).value = newSeed();
  let text = "";
  const run = () => {
    const fields = $all("#td-fields input:checked", root).map((input) => input.value);
    const format = $("#td-format", root).value;
    $("#td-table-field", root).hidden = format !== "sql";
    if (!fields.length) {
      text = "";
      setText("#td-output", "Choose at least one field.", root);
      $("#td-stats", root).innerHTML = "";
      return;
    }
    const count = Math.max(1, Math.min(5000, Math.floor(Number($("#td-count", root).value)) || 1));
    const rows = generateRows(count, fields, $("#td-seed", root).value, Math.max(0, Math.min(100, Number($("#td-blank", root).value) || 0)));
    text = formatRows(rows, fields, format, $("#td-table", root).value.trim());
    const preview = text.length > 60000 ? `${text.slice(0, 60000)}\n… preview cut here. Copy or download to get all ${count} rows.` : text;
    setText("#td-output", preview, root);
    $("#td-stats", root).innerHTML = statGrid([["Rows", String(count)], ["Fields", String(fields.length)], ["Size", formatBytes(new Blob([text]).size)]]);
  };
  $("#td-run", root).addEventListener("click", () => {
    flashAction($("#td-run", root));
    $("#td-seed", root).value = newSeed();
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  $("#td-copy", root).addEventListener("click", () => copyText(text, null, "Test data copied"));
  $("#td-download", root).addEventListener("click", () => {
    if (!text) { toast("Choose at least one field.", "error"); return; }
    const format = $("#td-format", root).value;
    const type = { csv: "text/csv", json: "application/json", jsonl: "application/x-ndjson", sql: "application/sql" }[format];
    downloadTextFile(`test-data.${format}`, `${format === "csv" ? "\ufeff" : ""}${text}`, type);
  });
  run();
};

export default init;
