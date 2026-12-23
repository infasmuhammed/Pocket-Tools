import {
  $,
  copyText,
  csvEscape,
  debounce,
  downloadTextFile,
  escapeHtml,
  setStatus,
  statGrid,
} from "../core.js?v=2c1b3a4886";

export const LIMITS = { parameters: 12, values: 20 };

export function parseParameters(text) {
  const parameters = [];
  const seen = new Set();
  String(text).split("\n").forEach((line, i) => {
    if (!line.trim()) return;
    const at = line.indexOf(":");
    if (at < 1) throw new Error(`Line ${i + 1}: write it as Name: option, option.`);
    const name = line.slice(0, at).trim();
    const values = [...new Set(line.slice(at + 1).split(",").map((value) => value.trim()).filter(Boolean))];
    if (!name) throw new Error(`Line ${i + 1}: the name is missing.`);
    if (seen.has(name.toLowerCase())) throw new Error(`Line ${i + 1}: "${name}" is listed twice.`);
    if (!values.length) throw new Error(`Line ${i + 1}: "${name}" has no options.`);
    if (values.length > LIMITS.values) throw new Error(`"${name}" has ${values.length} options. The most is ${LIMITS.values}.`);
    seen.add(name.toLowerCase());
    parameters.push({ name, values });
  });
  if (parameters.length < 2) throw new Error("Add at least two lines.");
  if (parameters.length > LIMITS.parameters) throw new Error(`The most is ${LIMITS.parameters} lines.`);
  return parameters;
}

// Greedy all-pairs: each test starts from a pair that is still missing and is
// filled in with the options that cover the most other missing pairs. Several
// fill orders are tried per test and the best is kept. Same input, same result.
export function pairwise(sizes) {
  const count = sizes.length;
  const missing = new Set();
  const key = (a, x, b, y) => a < b ? ((a * 32 + x) * 32 + b) * 32 + y : ((b * 32 + y) * 32 + a) * 32 + x;
  for (let a = 0; a < count; a += 1) for (let b = a + 1; b < count; b += 1) for (let x = 0; x < sizes[a]; x += 1) for (let y = 0; y < sizes[b]; y += 1) missing.add(key(a, x, b, y));
  let state = 1;
  const next = (n) => { state = (Math.imul(state, 1103515245) + 12345) & 0x7fffffff; return (state >> 8) % n; };
  const tests = [];
  while (missing.size) {
    const first = missing.values().next().value;
    const seed = [[(first >> 15) & 31, (first >> 10) & 31], [(first >> 5) & 31, first & 31]];
    let best = null;
    let bestGain = -1;
    for (let attempt = 0; attempt < 12; attempt += 1) {
      const row = new Array(count).fill(-1);
      seed.forEach(([parameter, value]) => { row[parameter] = value; });
      const order = [...row.keys()].filter((p) => row[p] < 0);
      for (let i = order.length - 1; i > 0; i -= 1) { const j = next(i + 1); [order[i], order[j]] = [order[j], order[i]]; }
      let gain = 1;
      for (const p of order) {
        let pick = 0;
        let most = -1;
        const offset = next(sizes[p]);
        for (let k = 0; k < sizes[p]; k += 1) {
          const value = (k + offset) % sizes[p];
          let covers = 0;
          for (let q = 0; q < count; q += 1) if (row[q] >= 0 && missing.has(key(p, value, q, row[q]))) covers += 1;
          if (covers > most) { most = covers; pick = value; }
        }
        row[p] = pick;
        gain += most;
      }
      if (gain > bestGain) { bestGain = gain; best = row; }
    }
    for (let a = 0; a < count; a += 1) for (let b = a + 1; b < count; b += 1) missing.delete(key(a, best[a], b, best[b]));
    tests.push(best);
  }
  return tests;
}

const init = (root) => {
  let table = [];
  const text = (format) => {
    if (format === "markdown") {
      const row = (cells) => `| ${cells.map((cell) => String(cell).replace(/\|/g, "\\|")).join(" | ")} |`;
      return [row(table[0]), row(table[0].map(() => "---")), ...table.slice(1).map(row)].join("\n");
    }
    return table.map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\r\n");
  };
  const run = () => {
    const status = $("#pw-status", root);
    try {
      const parameters = parseParameters($("#pw-input", root).value);
      const tests = pairwise(parameters.map((parameter) => parameter.values.length));
      const all = parameters.reduce((product, parameter) => product * parameter.values.length, 1);
      table = [["Test", ...parameters.map((parameter) => parameter.name)], ...tests.map((row, i) => [i + 1, ...row.map((value, p) => parameters[p].values[value])])];
      setStatus(status, "ok", `${tests.length} tests`, `cover every pair of options. Every full combination would take ${all.toLocaleString("en-US")}.`);
      $("#pw-stats", root).innerHTML = statGrid([["Tests", String(tests.length)], ["All combinations", all.toLocaleString("en-US")], ["Fewer tests", `${Math.max(0, Math.floor((1 - tests.length / all) * 100))}%`]]);
      $("#pw-table", root).innerHTML = `<table class="qa-table"><thead><tr>${table[0].map((cell) => `<th scope="col">${escapeHtml(cell)}</th>`).join("")}</tr></thead><tbody>${table.slice(1).map((row) => `<tr>${row.map((cell) => `<td>${escapeHtml(cell)}</td>`).join("")}</tr>`).join("")}</tbody></table>`;
    } catch (error) {
      table = [];
      setStatus(status, "error", "Check the list.", error.message);
      $("#pw-stats", root).innerHTML = "";
      $("#pw-table", root).innerHTML = '<p class="empty-state">Your tests will show here.</p>';
    }
    ["#pw-copy", "#pw-copy-md", "#pw-download"].forEach((selector) => { $(selector, root).disabled = !table.length; });
  };
  $("#pw-input", root).addEventListener("input", debounce(run, 250));
  $("#pw-copy", root).addEventListener("click", () => copyText(text("csv"), null, "Copied as CSV"));
  $("#pw-copy-md", root).addEventListener("click", () => copyText(text("markdown"), null, "Copied as Markdown"));
  $("#pw-download", root).addEventListener("click", () => downloadTextFile("pairwise-tests.csv", `\ufeff${text("csv")}`, "text/csv"));
  run();
};

export default init;
