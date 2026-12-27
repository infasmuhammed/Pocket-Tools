import { $, $all, copyText, csvEscape, downloadTextFile, escapeHtml, setText, statGrid } from "../core.js?v=777a4b6121";
import { cents, count, money, readAmount } from "../money.js?v=b3c83f01d4";
import { load, save, words } from "../saved.js?v=955f1cee70";

const KEY = "pt-shop-tax";
const MAX_LINES = 1000;

// "Coffee 4.50", "Coffee ; 4,50" and "4.50" all work. amount is null when the line has none.
export function readLines(text, locale) {
  return String(text || "").split(/\r?\n/).map((line) => line.trim()).filter(Boolean).map((line) => {
    const parts = line.split(/\s*[;\t]\s*/).filter(Boolean);
    if (parts.length > 1) return { name: parts.slice(0, -1).join(" "), amount: readAmount(parts.at(-1), locale) };
    const whole = readAmount(line, locale);
    if (whole !== null) return { name: "", amount: whole };
    const match = /^(.*\S)\s+(\S+)$/.exec(line);
    const amount = match ? readAmount(match[2], locale) : null;
    return amount === null ? { name: line, amount } : { name: match[1], amount };
  });
}

// Both rates are taken from the price without tax. Every line is rounded, as on a receipt.
export function taxOf(amount, rates, included) {
  const all = rates.reduce((sum, rate) => sum + rate, 0);
  if (!included) {
    const net = cents(amount);
    const taxes = rates.map((rate) => cents((net * rate) / 100));
    return { net, taxes, total: cents(net + taxes.reduce((sum, tax) => sum + tax, 0)) };
  }
  const total = cents(amount);
  const tax = cents(total - total / (1 + all / 100));
  const taxes = rates.map((rate, i) => (i < rates.length - 1 ? cents((tax * rate) / all) : 0));
  taxes[taxes.length - 1] = cents(tax - taxes.reduce((sum, part) => sum + part, 0));
  return { net: cents(total - tax), taxes, total };
}

const init = (root) => {
  const old = load(KEY) || {};
  if (["add", "out"].includes(old.way)) $("#tx-way", root).value = old.way;
  for (const id of ["rate", "second"]) if (typeof old[id] === "string") $(`#tx-${id}`, root).value = words(old[id], 10);
  let rows = [];
  let rates = [];

  const update = () => {
    const included = $("#tx-way", root).value === "out";
    const [rate, second] = [readAmount($("#tx-rate", root).value), readAmount($("#tx-second", root).value)];
    const good = (value) => value !== null && value >= 0 && value <= 1000;
    const wrong = !good(rate) || ($("#tx-second", root).value.trim() && !good(second));
    rates = wrong ? [] : second ? [rate, second] : [rate];
    const lines = readLines($("#tx-text", root).value);
    const unread = lines.filter((line) => line.amount === null);
    rows = wrong ? [] : lines.filter((line) => line.amount !== null).slice(0, MAX_LINES).map((line) => ({ name: line.name, ...taxOf(line.amount, rates, included) }));
    const sum = (pick) => cents(rows.reduce((total, row) => total + pick(row), 0));
    $("#tx-stats", root).innerHTML = rows.length ? statGrid([["Without tax", money(sum((row) => row.net))], ...rates.map((value, i) => [`Tax ${count(value)}%`, money(sum((row) => row.taxes[i]))]), ["With tax", money(sum((row) => row.total))]]) : "";
    $("#tx-table", root).hidden = rows.length < 2;
    $("#tx-rows", root).innerHTML = rows.map((row, i) => `<tr><td role="rowheader">${escapeHtml(row.name || String(i + 1))}</td><td>${money(row.net)}</td><td>${money(row.taxes.reduce((a, b) => a + b, 0))}</td><td>${money(row.total)}</td></tr>`).join("");
    setText("#tx-note", [
      wrong && "Type the tax rate as a number, such as 8.25 or 20.",
      unread.length && `No amount found in: ${unread.slice(0, 3).map((line) => `"${line.name.slice(0, 40)}"`).join(", ")}${unread.length > 3 ? ` and ${unread.length - 3} more` : ""}.`,
      lines.length > MAX_LINES && `Only the first ${MAX_LINES} lines are counted.`,
      !lines.length && "Type an amount to start.",
    ].filter(Boolean).join(" "), root);
    $("#tx-copy", root).disabled = $("#tx-csv", root).disabled = !rows.length;
    save(KEY, { way: $("#tx-way", root).value, rate: $("#tx-rate", root).value, second: $("#tx-second", root).value });
  };
  const table = () => [["Name", "Without tax", ...rates.map((rate) => `Tax ${rate}%`), "With tax"], ...rows.map((row) => [row.name, ...[row.net, ...row.taxes, row.total].map((value) => value.toFixed(2))])];
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#tx-copy", root).addEventListener("click", () => copyText(table().map((row) => row.join("\t")).join("\n"), $("#tx-stats", root), "Table copied"));
  $("#tx-csv", root).addEventListener("click", () => downloadTextFile("sales-tax.csv", `\uFEFF${table().map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\r\n")}\r\n`, "text/csv"));
  update();
};

export default init;
