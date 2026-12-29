import { $, $all, copyText, setText, statGrid } from "../core.js?v=5f9741dcef";
import { count, money, percent, readAmount } from "../money.js?v=b48b3501b3";
import { load, save, words } from "../saved.js?v=c435a4ed1f";

const KEY = "pt-shop-margin";
// What each choice asks for, in the words of the two boxes.
export const ASK = {
  price: ["What it costs you", "Price you ask"],
  margin: ["What it costs you", "Margin you want, %"],
  markup: ["What it costs you", "Markup you want, %"],
  cost: ["Price you ask", "Margin you want, %"],
};

// fee is a percent of the price, and fixed is an amount for each sale. Gives null when it cannot be done.
export function work({ know, first, second, fee = 0, fixed = 0 }) {
  const cut = fee / 100;
  let [cost, price] = [first, second];
  if (know === "margin") price = 1 - cut - second / 100 > 0 ? (cost + fixed) / (1 - cut - second / 100) : NaN;
  if (know === "markup") price = 1 - cut > 0 ? (cost * (1 + second / 100) + fixed) / (1 - cut) : NaN;
  if (know === "cost") [price, cost] = [first, first * (1 - cut - second / 100) - fixed];
  if (![cost, price].every(Number.isFinite) || price <= 0 || cost < 0) return null;
  const fees = price * cut + fixed;
  const profit = price - cost - fees;
  return { cost, price, fees, profit, margin: (profit / price) * 100, markup: cost > 0 ? (profit / cost) * 100 : null };
}

const init = (root) => {
  const old = load(KEY) || {};
  const ids = ["first", "second", "fee", "fixed"];
  if (old.know in ASK) $("#mg-know", root).value = old.know;
  for (const id of ids) if (typeof old[id] === "string") $(`#mg-${id}`, root).value = words(old[id], 20);
  let text = "";

  const update = () => {
    const know = $("#mg-know", root).value;
    setText("#mg-first-name", ASK[know][0], root);
    setText("#mg-second-name", ASK[know][1], root);
    const [first, second, fee, fixed] = ids.map((id) => readAmount($(`#mg-${id}`, root).value));
    const empty = (id) => !$(`#mg-${id}`, root).value.trim();
    const ready = first !== null && second !== null && first >= 0 && (fee !== null || empty("fee")) && (fixed !== null || empty("fixed")) && (fee || 0) >= 0 && (fixed || 0) >= 0;
    const result = ready ? work({ know, first, second, fee: fee || 0, fixed: fixed || 0 }) : null;
    $("#mg-stats", root).innerHTML = result ? statGrid([["Price", money(result.price)], ["Cost", money(result.cost)], ["Profit on each", money(result.profit)], ["Margin", percent(result.margin)], ["Markup", result.markup === null ? "–" : percent(result.markup)], ...(result.fees ? [["Fees on each", money(result.fees)]] : [])]) : "";
    setText("#mg-note", !ready ? "Type an amount in both boxes, such as 12.50." : !result ? (know === "cost" ? "At this price, the margin and fees leave nothing for the product itself." : "A margin and fees of 100% or more together are not possible.") : result.profit < -0.004 ? `You lose ${money(-result.profit)} on each one.` : "", root);
    $("#mg-table", root).hidden = !result || result.profit <= 0;
    if (result && result.profit > 0) {
      $("#mg-discounts", root).innerHTML = [5, 10, 20, 30, 50].map((off) => {
        const now = work({ know: "price", first: result.cost, second: result.price * (1 - off / 100), fee: fee || 0, fixed: fixed || 0 });
        const more = now.profit > 0 ? result.profit / now.profit : 0;
        return `<tr><td role="rowheader">${off}% off</td><td>${money(now.price)}</td><td>${money(now.profit)}</td><td>${more ? `${count(Math.ceil(more * 100 - 1e-6))} instead of 100` : "Never"}</td></tr>`;
      }).join("");
    }
    text = result ? `Price: ${money(result.price)}\nCost: ${money(result.cost)}\n${result.fees ? `Fees: ${money(result.fees)}\n` : ""}Profit: ${money(result.profit)}\nMargin: ${percent(result.margin)}\nMarkup: ${result.markup === null ? "-" : percent(result.markup)}` : "";
    $("#mg-copy", root).disabled = !text;
    save(KEY, { know, ...Object.fromEntries(ids.map((id) => [id, $(`#mg-${id}`, root).value])) });
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#mg-copy", root).addEventListener("click", () => copyText(text, $("#mg-stats", root), "Result copied"));
  update();
};

export default init;
