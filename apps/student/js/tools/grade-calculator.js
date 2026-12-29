import { $, $all, escapeHtml, setText, toast } from "../core.js?v=142961e2c5";
import { editRows, load, readNumber, round, save, words } from "../saved.js?v=21eaa1b4fd";

const KEY = "pt-student-grade";
const MAX_ROWS = 60;

// 85, 85% and 17/20 all work. Empty means not graded yet, and undefined that it cannot be read.
export function readScore(text) {
  const clean = String(text ?? "").trim().replace(/\s*%$/, "");
  if (!clean) return null;
  const [got, of, extra] = clean.split("/").map(readNumber);
  if (extra !== undefined || got === null || got < 0 || of === null || (of !== undefined && of <= 0)) return undefined;
  return of === undefined ? got : (got / of) * 100;
}

export function readRows(rows) {
  return rows.map((row) => ({ score: readScore(row.score), weight: readNumber(row.weight) })).filter((row) => row.weight > 0);
}

export function addUp(rows) {
  let [done, left, points] = [0, 0, 0];
  for (const { score, weight } of readRows(rows)) {
    if (typeof score === "number") { done += weight; points += score * weight; } else left += weight;
  }
  const total = done + left;
  return { done, left, total, now: done ? points / done : null, low: total ? points / total : null, high: total ? (points + 100 * left) / total : null, points };
}

// What the average of everything that is left has to be.
export const neededScore = (sum, goal) => (sum.left ? (goal * sum.total - sum.points) / sum.left : null);

const init = (root) => {
  const old = load(KEY) || {};
  const rows = Array.isArray(old.rows)
    ? old.rows.filter((row) => row && typeof row === "object").slice(0, MAX_ROWS).map((row) => ({ name: words(row.name, 80), score: words(row.score, 15), weight: words(row.weight, 10) }))
    : [{ name: "Homework", score: "92", weight: "20" }, { name: "Midterm", score: "39/50", weight: "35" }, { name: "Final exam", score: "", weight: "45" }];
  $("#gr-goal", root).value = words(old.goal, 6) || "85";

  const draw = (row, i) => `<div class="st-row"><label class="field st-wide"><span>Part</span><input class="input" data-field="name" maxlength="80" autocomplete="off" value="${escapeHtml(row.name)}"></label>
    <label class="field"><span>Score</span><input class="input" data-field="score" maxlength="15" autocomplete="off" placeholder="Not yet" value="${escapeHtml(row.score)}"></label>
    <label class="field"><span>Weight, %</span><input class="input" data-field="weight" inputmode="decimal" maxlength="6" autocomplete="off" value="${escapeHtml(row.weight)}"></label>
    <button class="btn btn-secondary" type="button" data-remove aria-label="Remove part ${i + 1}">Remove</button></div>`;

  const update = () => {
    const sum = addUp(rows);
    const size = (value) => Number(value.toFixed(2));
    const goal = readNumber($("#gr-goal", root).value);
    setText("#gr-now", sum.now === null ? "–" : `${round(sum.now, 1)}%`, root);
    setText("#gr-now-note", sum.now === null ? "Type a score to start." : `From ${size(sum.done)} of ${size(sum.total)}%`, root);
    setText("#gr-range", sum.left && sum.now !== null ? `${round(sum.low, 1)} to ${round(sum.high, 1)}%` : sum.now === null ? "–" : `${round(sum.now, 1)}%`, root);
    const open = readRows(rows).filter((row) => typeof row.score !== "number").length;
    const what = open === 1 ? `on ${rows.find((row) => readNumber(row.weight) > 0 && typeof readScore(row.score) !== "number").name.trim() || "the part that is left"}` : "on average on the parts that are left";
    const answer = (need) => (need <= 0 ? "You already have it, even with 0." : need > 100 ? `Not possible without extra credit. It would take ${round(need, 1)}%.` : `${round(need, 1)}% ${what}`);
    const goals = [...new Set([...(goal !== null && goal > 0 ? [goal] : []), 90, 80, 70, 60, 50])];
    $("#gr-goals", root).replaceChildren(...(sum.left && sum.total ? goals.map((value) => {
      const item = document.createElement("li");
      item.append(Object.assign(document.createElement("strong"), { textContent: `To finish with ${size(value)}%${value === goal ? ", your goal" : ""}` }), Object.assign(document.createElement("span"), { textContent: answer(neededScore(sum, value)) }));
      return item;
    }) : []));
    const wrong = rows.findIndex((row) => readScore(row.score) === undefined);
    setText("#gr-note", [
      wrong >= 0 && `The score in part ${wrong + 1} cannot be read. Write it like 85, 85% or 17/20.`,
      sum.total && Math.abs(sum.total - 100) > 0.01 && `Your weights add up to ${size(sum.total)}%, not 100%. The result counts them as if they were the whole grade.`,
      sum.total && !sum.left && "Everything has a score, so this is your final grade. Clear a score to see what you need there.",
    ].filter(Boolean).join(" "), root);
    save(KEY, { rows, goal: $("#gr-goal", root).value });
  };

  const list = editRows($("#gr-rows", root), rows, draw, update);
  $("#gr-add", root).addEventListener("click", () => {
    if (rows.length >= MAX_ROWS) { toast(`The limit is ${MAX_ROWS} parts.`, "error"); return; }
    list.add({ name: "", score: "", weight: "" });
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  update();
};

export default init;
