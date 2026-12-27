import { $, $all, escapeHtml, setText, toast } from "../core.js?v=c0e03c4342";
import { editRows, load, readNumber, round, save, words } from "../saved.js?v=2c6fabfb91";

const KEY = "pt-student-gpa";
const MAX_ROWS = 100;
const STEPS = { "A-": 3.7, "B+": 3.3, B: 3, "B-": 2.7, "C+": 2.3, C: 2, "C-": 1.7, "D+": 1.3, D: 1, "D-": 0.7, F: 0 };
export const SCALES = {
  plus: { "A+": 4, A: 4, ...STEPS },
  top: { "A+": 4.3, A: 4, ...STEPS },
  plain: { A: 4, B: 3, C: 2, D: 1, F: 0 },
  own: null,
};
const EXTRA = { regular: 0, honors: 0.5, ap: 1 };

// The points of one course, or null when it has no grade yet.
export function pointsOf(row, scale, weighted = false) {
  if (!SCALES[scale]) { const points = readNumber(row.grade); return points !== null && points >= 0 ? points : null; }
  const points = SCALES[scale][row.grade];
  if (points === undefined) return null;
  return points + (weighted && points > 0 ? EXTRA[row.level] || 0 : 0);
}

// past is { gpa, credits } from earlier terms.
export function addUp(rows, scale, weighted = false, past = null) {
  let [credits, points] = [0, 0];
  for (const row of rows) {
    const [grade, size] = [pointsOf(row, scale, weighted), readNumber(row.credits)];
    if (grade === null || size === null || size <= 0) continue;
    credits += size;
    points += grade * size;
  }
  const before = past && past.credits > 0 && past.gpa !== null ? past : { gpa: 0, credits: 0 };
  const allCredits = credits + before.credits;
  return { credits, term: credits ? points / credits : null, allCredits, all: allCredits ? (points + before.gpa * before.credits) / allCredits : null };
}

export const neededGpa = (goal, gpa, credits, next) => (goal * (credits + next) - gpa * credits) / next;

const init = (root) => {
  const old = load(KEY) || {};
  const blank = () => ({ name: "", grade: "", credits: "3", level: "regular" });
  const rows = Array.isArray(old.rows)
    ? old.rows.filter((row) => row && typeof row === "object").slice(0, MAX_ROWS).map((row) => ({ name: words(row.name, 80), grade: words(row.grade, 10), credits: words(row.credits, 10), level: row.level in EXTRA ? row.level : "regular" }))
    : [{ ...blank(), name: "Biology", grade: "A" }, { ...blank(), name: "History", grade: "B" }, { ...blank(), name: "Math", grade: "A", credits: "4" }];
  if (old.scale in SCALES) $("#gp-scale", root).value = old.scale;
  $("#gp-weighted", root).checked = old.weighted === true;
  for (const id of ["gpa", "credits", "goal", "next"]) $(`#gp-${id}`, root).value = words(old[id], 10);

  const scale = () => $("#gp-scale", root).value;
  const weighted = () => $("#gp-weighted", root).checked && scale() !== "own";
  const option = (value, name, chosen) => `<option value="${value}"${value === chosen ? " selected" : ""}>${name}</option>`;
  const draw = (row, i) => `<div class="st-row"><label class="field st-wide"><span>Course</span><input class="input" data-field="name" maxlength="80" autocomplete="off" value="${escapeHtml(row.name)}"></label>
    ${SCALES[scale()] ? `<label class="field"><span>Grade</span><select class="select" data-field="grade">${option("", "None yet", row.grade)}${Object.keys(SCALES[scale()]).map((grade) => option(grade, grade, row.grade)).join("")}</select></label>` : `<label class="field"><span>Grade points</span><input class="input" data-field="grade" inputmode="decimal" maxlength="6" autocomplete="off" value="${escapeHtml(row.grade)}"></label>`}
    ${weighted() ? `<label class="field"><span>Class type</span><select class="select" data-field="level">${option("regular", "Regular", row.level)}${option("honors", "Honors, +0.5", row.level)}${option("ap", "AP or IB, +1", row.level)}</select></label>` : ""}
    <label class="field"><span>Credits</span><input class="input" data-field="credits" inputmode="decimal" maxlength="6" autocomplete="off" value="${escapeHtml(row.credits)}"></label>
    <button class="btn btn-secondary" type="button" data-remove aria-label="Remove course ${i + 1}">Remove</button></div>`;

  const number = (id) => readNumber($(`#gp-${id}`, root).value);
  const update = () => {
    const past = { gpa: number("gpa"), credits: number("credits") || 0 };
    const sum = addUp(rows, scale(), weighted(), past);
    const hasPast = sum.allCredits > sum.credits;
    setText("#gp-term", sum.term === null ? "–" : round(sum.term), root);
    setText("#gp-term-note", sum.term === null ? "Pick a grade to start." : `${Number(sum.credits.toFixed(2))} credits`, root);
    $("#gp-all-box", root).hidden = !hasPast;
    setText("#gp-all", sum.all === null ? "–" : round(sum.all), root);
    setText("#gp-all-note", `${Number(sum.allCredits.toFixed(2))} credits`, root);
    const [goal, next] = [number("goal"), number("next")];
    const top = SCALES[scale()] ? Math.max(...Object.values(SCALES[scale()])) + (weighted() ? 1 : 0) : null;
    let text = "";
    if (goal !== null && next > 0 && sum.all !== null) {
      const need = neededGpa(goal, sum.all, sum.allCredits, next);
      if (need <= 0) text = `You reach ${round(goal)} whatever you get in the next ${next} credits.`;
      else if (top !== null && need > top + 0.005) text = `You would need ${round(need)} in the next ${next} credits. The most you can get is ${round(top, 1)}, so ${round(goal)} takes more credits.`;
      else text = `You need an average of ${round(need)} in the next ${next} credits to reach ${round(goal)}.`;
    } else if (goal !== null || next !== null) text = "Fill in both boxes, and at least one grade.";
    setText("#gp-need", text, root);
    save(KEY, { rows, scale: scale(), weighted: $("#gp-weighted", root).checked, ...Object.fromEntries(["gpa", "credits", "goal", "next"].map((id) => [id, $(`#gp-${id}`, root).value])) });
  };

  const list = editRows($("#gp-rows", root), rows, draw, update);
  $("#gp-add", root).addEventListener("click", () => {
    if (rows.length >= MAX_ROWS) { toast(`The limit is ${MAX_ROWS} courses.`, "error"); return; }
    list.add(blank());
  });
  const shape = () => { $("#gp-weighted-box", root).hidden = scale() === "own"; list.render(); update(); };
  $("#gp-scale", root).addEventListener("input", shape);
  $("#gp-weighted", root).addEventListener("input", shape);
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  shape();
};

export default init;
