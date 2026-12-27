import { $, copyText, escapeHtml, setText, statGrid } from "../core.js?v=777a4b6121";
import { cents, money, readAmount } from "../money.js?v=b3c83f01d4";
import { load, save, words } from "../saved.js?v=955f1cee70";

const KEY = "pt-shop-cash";
export const CASH = {
  USD: ["US dollar", [100, 50, 20, 10, 5, 2, 1], [0.5, 0.25, 0.1, 0.05, 0.01]],
  EUR: ["Euro", [500, 200, 100, 50, 20, 10, 5], [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01]],
  GBP: ["British pound", [50, 20, 10, 5], [2, 1, 0.5, 0.2, 0.1, 0.05, 0.02, 0.01]],
  CAD: ["Canadian dollar", [100, 50, 20, 10, 5], [2, 1, 0.25, 0.1, 0.05]],
  AUD: ["Australian dollar", [100, 50, 20, 10, 5], [2, 1, 0.5, 0.2, 0.1, 0.05]],
  JPY: ["Japanese yen", [10000, 5000, 2000, 1000], [500, 100, 50, 10, 5, 1]],
};

// Your own notes and coins: "100, 50, 0.5" or one on each line.
export function readPieces(text, locale) {
  const list = String(text || "").split(/[\n;]+|,\s+|\s+/).map((part) => readAmount(part, locale)).filter((value) => value > 0);
  return [...new Set(list)].sort((a, b) => b - a).slice(0, 30);
}

// float is what was in the drawer at the start, and sales the cash sales. Both can be empty.
export function countCash(pieces, amounts, float = null, sales = null) {
  const total = cents(pieces.reduce((sum, piece, i) => sum + piece * (amounts[i] || 0), 0));
  const expected = sales === null ? null : cents((float || 0) + sales);
  return { total, expected, difference: expected === null ? null : cents(total - expected), out: float === null ? null : cents(total - float) };
}

const init = (root) => {
  const old = load(KEY) || {};
  $("#ca-kind", root).append(...Object.entries(CASH).map(([id, [name]]) => new Option(name, id)), new Option("My own notes and coins", "own"));
  $("#ca-kind", root).value = old.kind in CASH || old.kind === "own" ? old.kind : "USD";
  for (const id of ["own", "float", "sales"]) if (typeof old[id] === "string") $(`#ca-${id}`, root).value = words(old[id], 300);
  const amounts = old.amounts && typeof old.amounts === "object" && !Array.isArray(old.amounts) ? { ...old.amounts } : {};
  let pieces = [];
  let text = "";

  const kind = () => $("#ca-kind", root).value;
  const label = (piece) => {
    if (kind() === "own") return new Intl.NumberFormat(undefined, { maximumFractionDigits: 3 }).format(piece);
    return new Intl.NumberFormat(undefined, { style: "currency", currency: kind(), currencyDisplay: "narrowSymbol", minimumFractionDigits: piece % 1 ? 2 : 0 }).format(piece);
  };
  const quantity = (piece) => { const value = String(amounts[`${kind()} ${piece}`] ?? "").trim(); return /^\d{1,6}$/.test(value) ? Number(value) : value ? null : 0; };

  const draw = () => {
    pieces = kind() === "own" ? readPieces($("#ca-own", root).value) : CASH[kind()].slice(1).flat();
    $("#ca-own-box", root).hidden = kind() !== "own";
    $("#ca-rows", root).innerHTML = pieces.map((piece) => `<tr><td role="rowheader">${escapeHtml(label(piece))}</td><td><input class="input" inputmode="numeric" maxlength="6" autocomplete="off" aria-label="How many of ${escapeHtml(label(piece))}" data-piece="${piece}" value="${escapeHtml(String(amounts[`${kind()} ${piece}`] ?? ""))}"></td><td data-sum="${piece}"></td></tr>`).join("");
    update();
  };
  const update = () => {
    const many = pieces.map(quantity);
    pieces.forEach((piece, i) => setText(`[data-sum="${piece}"]`, many[i] ? money(many[i] * piece) : many[i] === null ? "?" : "–", root));
    const [float, sales] = ["float", "sales"].map((id) => readAmount($(`#ca-${id}`, root).value));
    const result = countCash(pieces, many, float, sales);
    const state = result.difference === null ? "" : result.difference === 0 ? "Correct" : `${money(Math.abs(result.difference))} ${result.difference > 0 ? "over" : "short"}`;
    const stats = [["Counted", money(result.total)], ...(result.expected === null ? [] : [["Should be", money(result.expected)], ["Difference", state]]), ...(result.out === null ? [] : [["Take out", money(Math.max(0, result.out))]])];
    $("#ca-stats", root).innerHTML = statGrid(stats);
    setText("#ca-note", [
      many.includes(null) && "Type whole numbers for how many you have.",
      ["float", "sales"].some((id, i) => $(`#ca-${id}`, root).value.trim() && [float, sales][i] === null) && "One of the amounts cannot be read.",
      result.out !== null && result.out < 0 && "There is less in the drawer than you started with.",
      kind() === "own" && !pieces.length && "Type the notes and coins you use, such as 100, 50, 20, 0.5.",
    ].filter(Boolean).join(" "), root);
    text = [`Cash count, ${new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" }).format(new Date())}`, ...pieces.map((piece, i) => many[i] && `${label(piece)} x ${many[i]} = ${money(many[i] * piece)}`), ...stats.map(([name, value]) => `${name}: ${value}`)].filter(Boolean).join("\n");
    save(KEY, { kind: kind(), amounts, own: $("#ca-own", root).value, float: $("#ca-float", root).value, sales: $("#ca-sales", root).value });
  };

  $("#ca-kind", root).addEventListener("input", draw);
  $("#ca-own", root).addEventListener("input", draw);
  for (const id of ["float", "sales"]) $(`#ca-${id}`, root).addEventListener("input", update);
  $("#ca-rows", root).addEventListener("input", (event) => { amounts[`${kind()} ${event.target.dataset.piece}`] = event.target.value; update(); });
  $("#ca-rows", root).addEventListener("keydown", (event) => {
    if (event.key !== "Enter") return;
    const boxes = [...$("#ca-rows", root).querySelectorAll("input")];
    boxes[boxes.indexOf(event.target) + 1]?.focus();
  });
  $("#ca-copy", root).addEventListener("click", () => copyText(text, $("#ca-stats", root), "Count copied"));
  $("#ca-clear", root).addEventListener("click", () => {
    pieces.forEach((piece) => { delete amounts[`${kind()} ${piece}`]; });
    $("#ca-sales", root).value = "";
    draw();
    $("#ca-rows input", root)?.focus();
  });
  draw();
};

export default init;
