import { $, $all, copyText, escapeHtml, setText, toast } from "../core.js?v=5f9741dcef";
import { count, readAmount } from "../money.js?v=b48b3501b3";
import { editRows, load, localToday, save, toDay, toText, words } from "../saved.js?v=c435a4ed1f";

const KEY = "pt-shop-restock";
const MAX_ROWS = 300;

// Order when the stock is down to what sells until the delivery comes, plus the spare days.
export function planOrder({ stock, week, delivery, spare, cover }) {
  const daily = week / 7;
  const level = daily * (delivery + spare);
  if (!(daily > 0)) return { level: 0, lasts: Infinity, wait: Infinity, order: 0 };
  const wait = Math.max(0, Math.floor((stock - level) / daily + 1e-9));
  // At the moment of the order, stock is at the level or already below it.
  const left = Math.min(stock, Math.max(level, stock - wait * daily));
  return { level: Math.ceil(level - 1e-9), lasts: stock / daily, wait, order: Math.max(1, Math.ceil(level + daily * cover - left - 1e-9)) };
}

const init = (root) => {
  const old = load(KEY) || {};
  const blank = () => ({ name: "", stock: "", week: "" });
  const rows = Array.isArray(old.rows)
    ? old.rows.filter((row) => row && typeof row === "object").slice(0, MAX_ROWS).map((row) => ({ name: words(row.name, 80), stock: words(row.stock, 12), week: words(row.week, 12) }))
    : [{ name: "Coffee beans, 1 kg", stock: "18", week: "14" }, { name: "Paper cups", stock: "900", week: "350" }];
  for (const id of ["delivery", "spare", "cover"]) if (typeof old[id] === "string") $(`#rs-${id}`, root).value = words(old[id], 5);
  let text = "";

  const draw = (row, i) => `<div class="sh-row"><label class="field sh-wide"><span>Product</span><input class="input" data-field="name" maxlength="80" autocomplete="off" value="${escapeHtml(row.name)}"></label>
    <label class="field"><span>In stock</span><input class="input" data-field="stock" inputmode="decimal" maxlength="12" autocomplete="off" value="${escapeHtml(row.stock)}"></label>
    <label class="field"><span>Sold a week</span><input class="input" data-field="week" inputmode="decimal" maxlength="12" autocomplete="off" value="${escapeHtml(row.week)}"></label>
    <button class="btn btn-secondary" type="button" data-remove aria-label="Remove product ${i + 1}">Remove</button></div>`;

  const update = () => {
    const [delivery, spare, cover] = ["delivery", "spare", "cover"].map((id) => readAmount($(`#rs-${id}`, root).value));
    const good = [delivery, spare, cover].every((value) => value !== null && value >= 0 && value <= 730) && cover > 0;
    const read = rows.map((row, i) => ({ name: row.name.trim() || `Product ${i + 1}`, stock: readAmount(row.stock), week: readAmount(row.week) }));
    const ready = good ? read.filter((row) => row.stock !== null && row.stock >= 0 && row.week !== null && row.week >= 0).map((row) => ({ ...row, ...planOrder({ ...row, delivery, spare, cover }) })).sort((a, b) => a.wait - b.wait) : [];
    const day = (wait) => new Intl.DateTimeFormat(undefined, { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" }).format(new Date(`${toText(toDay(localToday()) + wait)}T00:00Z`));
    const when = (row) => (row.wait === Infinity ? "Not selling" : row.wait === 0 ? "Order now" : row.wait > 730 ? "Not for a long time" : `Order on ${day(row.wait)}`);
    $("#rs-list", root).innerHTML = ready.map((row) => `<li><strong>${escapeHtml(row.name)}: ${when(row)}</strong><span class="muted small">${row.wait === Infinity ? "Type how many you sell in a week." : `Order ${count(row.order)}. Stock lasts about ${count(Math.floor(row.lasts))} day${Math.floor(row.lasts) === 1 ? "" : "s"}. Order again at ${count(row.level)} left.`}</span></li>`).join("");
    const left = rows.length - ready.length;
    setText("#rs-note", !good ? "Type the three numbers of days first." : !rows.length ? "Add a product to start." : left ? `${left} product${left === 1 ? " needs" : "s need"} numbers for stock and sales.` : ready.some((row) => row.lasts < delivery && row.week > 0) ? "Something runs out before a new delivery can arrive." : "", root);
    text = ready.filter((row) => row.wait !== Infinity).map((row) => `${row.name}: ${row.order} (${when(row).toLowerCase()})`).join("\n");
    $("#rs-copy", root).disabled = !text;
    save(KEY, { rows, ...Object.fromEntries(["delivery", "spare", "cover"].map((id) => [id, $(`#rs-${id}`, root).value])) });
  };
  const list = editRows($("#rs-rows", root), rows, draw, update);
  $("#rs-add", root).addEventListener("click", () => {
    if (rows.length >= MAX_ROWS) { toast(`The limit is ${MAX_ROWS} products.`, "error"); return; }
    list.add(blank());
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#rs-copy", root).addEventListener("click", () => copyText(text, $("#rs-list", root), "Order list copied"));
  update();
};

export default init;
