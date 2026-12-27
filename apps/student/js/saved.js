// What Pocket Student keeps on the device, and lists of rows people can edit.
import { createSafeStorage } from "./core.js?v=c0e03c4342";

const storage = createSafeStorage("localStorage");

export function load(key) {
  try { return JSON.parse(storage.getItem(key) || "null"); } catch { return null; }
}

// False when the browser has no room left, so a tool can say that it is not saved.
export function save(key, value) {
  const text = JSON.stringify(value);
  storage.setItem(key, text);
  return storage.getItem(key) === text;
}

export const words = (value, most = 200) => (typeof value === "string" ? value.slice(0, most) : "");

// 1,5 and 1.5 are both used around the world. An empty box is null, not zero.
export function readNumber(value) {
  const text = String(value ?? "").trim().replace(",", ".");
  return /^-?(\d+\.?\d*|\.\d+)$/.test(text) ? Number(text) : null;
}

export const round = (value, digits = 2) => (Math.round((value + Number.EPSILON * Math.sign(value) * 8) * 10 ** digits) / 10 ** digits).toFixed(digits);

// draw gives the HTML of one row. Boxes with data-field write into the row, and data-remove removes it.
export function editRows(list, rows, draw, changed) {
  const render = () => { list.innerHTML = rows.map((row, i) => `<li data-row="${i}">${draw(row, i)}</li>`).join(""); };
  list.addEventListener("input", (event) => {
    const row = event.target.closest("[data-row]");
    if (!row || !event.target.dataset.field) return;
    rows[Number(row.dataset.row)][event.target.dataset.field] = event.target.value;
    changed();
  });
  list.addEventListener("click", (event) => {
    if (!event.target.closest("[data-remove]")) return;
    const at = Number(event.target.closest("[data-row]").dataset.row);
    rows.splice(at, 1);
    render();
    changed();
    (list.querySelector(`[data-row="${Math.min(at, rows.length - 1)}"] [data-remove]`) || list.parentElement.querySelector("[data-add-row]"))?.focus();
  });
  render();
  return {
    render,
    add(row) {
      rows.push(row);
      render();
      changed();
      list.lastElementChild.querySelector("input, select")?.focus();
    },
  };
}

export const DAY = 86400000;
// Days are counted in UTC, so a change to summer time cannot move or drop one.
export const toDay = (text) => (/^\d{4}-\d{2}-\d{2}$/.test(text || "") && !Number.isNaN(Date.parse(`${text}T00:00Z`)) ? Date.parse(`${text}T00:00Z`) / DAY : null);
export const toText = (day) => new Date(day * DAY).toISOString().slice(0, 10);
export const localToday = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
