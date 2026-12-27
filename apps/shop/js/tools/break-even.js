import { $, $all, setText, statGrid } from "../core.js?v=777a4b6121";
import { count, money, percent, readAmount } from "../money.js?v=b3c83f01d4";
import { load, save, words } from "../saved.js?v=955f1cee70";

const KEY = "pt-shop-break-even";
// Whole sales: 12.2 sales are not enough, so it takes 13. null when each sale loses money.
export const salesNeeded = (fixed, price, cost, goal = 0) => (price - cost > 1e-9 ? Math.max(0, Math.ceil((fixed + goal) / (price - cost) - 1e-9)) : null);

const init = (root) => {
  const old = load(KEY) || {};
  const ids = ["fixed", "price", "cost", "days", "goal"];
  for (const id of ids) if (typeof old[id] === "string") $(`#be-${id}`, root).value = words(old[id], 20);
  const update = () => {
    const [fixed, price, cost, days, goal] = ids.map((id) => readAmount($(`#be-${id}`, root).value));
    const ready = [fixed, price, cost].every((value) => value !== null && value >= 0) && price > 0;
    const need = ready ? salesNeeded(fixed, price, cost) : null;
    $("#be-stats", root).innerHTML = need !== null ? statGrid([["Sales each month", count(need)], ["Money coming in", money(need * price)], ["Left from each sale", money(price - cost)], ...(days > 0 ? [["Sales each day", count(Math.ceil((need / days) * 10 - 1e-9) / 10)]] : [])]) : "";
    setText("#be-note", !ready ? "Fill in the first three boxes with amounts." : need === null ? "Each sale costs you as much as it brings in, or more. A higher price or lower cost has to come first." : "", root);
    const more = need !== null && goal > 0 ? salesNeeded(fixed, price, cost, goal) : null;
    setText("#be-goal-text", more !== null ? `To earn ${money(goal)} on top, you need ${count(more)} sales a month${days > 0 ? `, about ${count(Math.ceil((more / days) * 10 - 1e-9) / 10)} a day` : ""}.` : "", root);
    $("#be-table", root).hidden = need === null;
    if (need !== null) $("#be-prices", root).innerHTML = [-20, -10, 0, 10, 20].map((change) => {
      const now = price * (1 + change / 100);
      const sales = salesNeeded(fixed, now, cost);
      return `<tr><td role="rowheader">${change ? `${change > 0 ? "+" : "−"}${percent(Math.abs(change))}` : "Your price"}</td><td>${money(now)}</td><td>${sales === null ? "Never" : count(sales)}</td></tr>`;
    }).join("");
    save(KEY, Object.fromEntries(ids.map((id) => [id, $(`#be-${id}`, root).value])));
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  update();
};

export default init;
