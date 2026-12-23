import {
  $,
  $all,
  copyText,
  createSafeStorage,
  csvEscape,
  debounce,
  downloadTextFile,
  escapeAttr,
  escapeHtml,
  setText,
  statGrid,
} from "../core.js?v=35a46596cb";

const STORE_KEY = "pt-qa-test-cases";
const PRIORITIES = ["High", "Medium", "Low"];
const RESULTS = ["Not run", "Pass", "Fail", "Blocked"];
const MAX_CASES = 300;

const blankCase = () => ({ title: "", before: "", steps: "", expected: "", priority: "Medium", result: "Not run" });
const EXAMPLE = [
  { title: "Sign in with a valid account", before: "An active account exists", steps: "Open the sign-in page\nEnter a valid email and password\nSelect Sign in", expected: "The dashboard opens and shows the user's name", priority: "High", result: "Not run" },
  { title: "Sign in with a wrong password", before: "An active account exists", steps: "Open the sign-in page\nEnter a valid email and a wrong password\nSelect Sign in", expected: "A clear error shows and the user stays signed out", priority: "High", result: "Not run" },
];

const caseId = (prefix, index) => `${prefix}${String(index + 1).padStart(3, "0")}`;
const splitLines = (value) => String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
const HEADERS = ["ID", "Title", "Before you start", "Steps", "Expected result", "Priority", "Result"];

export function exportCases(cases, prefix, format) {
  const rows = cases.map((item, i) => [caseId(prefix, i), item.title.trim(), item.before.trim(), splitLines(item.steps).map((step, n) => `${n + 1}. ${step}`).join("\n"), item.expected.trim(), item.priority, item.result]);
  if (format === "csv") return [HEADERS, ...rows].map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\r\n");
  if (format === "gherkin") {
    return ["Feature: Test cases", ...cases.map((item, i) => {
      const steps = splitLines(item.steps);
      return [
        "",
        `  # ${caseId(prefix, i)} | ${item.priority} | ${item.result}`,
        `  Scenario: ${item.title.trim() || "Untitled"}`,
        ...splitLines(item.before).map((line, n) => `    ${n ? "And" : "Given"} ${line}`),
        ...steps.map((line, n) => `    ${n ? "And" : "When"} ${line}`),
        ...splitLines(item.expected).map((line, n) => `    ${n ? "And" : "Then"} ${line}`),
      ].join("\n");
    })].join("\n");
  }
  const cell = (value) => String(value).replace(/\\/g, "\\\\").replace(/\|/g, "\\|").replace(/\n/g, "<br>") || " ";
  return [HEADERS, HEADERS.map(() => "---"), ...rows.map((row) => row.map(cell))].map((row) => `| ${row.join(" | ")} |`).join("\n");
}

const init = (root) => {
  const storage = createSafeStorage("localStorage");
  let cases = [];
  try {
    const saved = JSON.parse(storage.getItem(STORE_KEY) || "null");
    if (Array.isArray(saved?.cases)) {
      cases = saved.cases.slice(0, MAX_CASES).map((item) => {
        const clean = blankCase();
        Object.keys(clean).forEach((key) => { if (typeof item?.[key] === "string") clean[key] = item[key]; });
        if (!PRIORITIES.includes(clean.priority)) clean.priority = "Medium";
        if (!RESULTS.includes(clean.result)) clean.result = "Not run";
        return clean;
      });
    }
    if (typeof saved?.prefix === "string") $("#tc-prefix", root).value = saved.prefix.slice(0, 20);
  } catch {}
  if (!cases.length) cases = EXAMPLE.map((item) => ({ ...item }));

  const list = $("#tc-list", root);
  const prefix = () => $("#tc-prefix", root).value.trim();
  const save = debounce(() => storage.setItem(STORE_KEY, JSON.stringify({ prefix: prefix(), cases })), 300);
  const options = (items, selected) => items.map((item) => `<option${item === selected ? " selected" : ""}>${item}</option>`).join("");

  const refresh = () => {
    const count = (result) => cases.filter((item) => item.result === result).length;
    $("#tc-stats", root).innerHTML = statGrid([["Cases", String(cases.length)], ["Pass", String(count("Pass"))], ["Fail", String(count("Fail"))], ["Blocked", String(count("Blocked"))], ["Not run", String(count("Not run"))]]);
    setText("#tc-output", exportCases(cases, prefix(), $("#tc-format", root).value), root);
    $all("[data-case-id]", list).forEach((element, i) => { element.textContent = caseId(prefix(), i); });
    save();
  };

  const render = (focusIndex = -1) => {
    list.innerHTML = cases.map((item, i) => {
      const id = escapeHtml(caseId(prefix(), i));
      return `
      <article class="ui-card qa-case" data-index="${i}">
        <div class="qa-case-head"><strong data-case-id>${id}</strong>
          <div class="qa-row">
            <button type="button" class="btn btn-secondary" data-action="copy" aria-label="Duplicate case ${i + 1}">Duplicate</button>
            <button type="button" class="btn btn-secondary" data-action="remove" aria-label="Delete case ${i + 1}">Delete</button>
          </div>
        </div>
        <div class="field"><label for="tc-title-${i}">Title</label><input id="tc-title-${i}" class="input" data-key="title" value="${escapeAttr(item.title)}"></div>
        <div class="qa-columns">
          <div class="field"><label for="tc-before-${i}">Before you start</label><textarea id="tc-before-${i}" class="textarea" rows="3" data-key="before">${escapeHtml(item.before)}</textarea></div>
          <div class="field"><label for="tc-steps-${i}">Steps, one per line</label><textarea id="tc-steps-${i}" class="textarea" rows="3" data-key="steps">${escapeHtml(item.steps)}</textarea></div>
          <div class="field"><label for="tc-expected-${i}">Expected result</label><textarea id="tc-expected-${i}" class="textarea" rows="3" data-key="expected">${escapeHtml(item.expected)}</textarea></div>
        </div>
        <div class="qa-row">
          <div class="field"><label for="tc-priority-${i}">Priority</label><select id="tc-priority-${i}" class="select" data-key="priority">${options(PRIORITIES, item.priority)}</select></div>
          <div class="field"><label for="tc-result-${i}">Result</label><select id="tc-result-${i}" class="select" data-key="result">${options(RESULTS, item.result)}</select></div>
        </div>
      </article>`;
    }).join("") || '<p class="empty-state">No test cases yet. Add one to start.</p>';
    $("#tc-add", root).disabled = cases.length >= MAX_CASES;
    if (focusIndex >= 0) $(`#tc-title-${focusIndex}`, root)?.focus();
    refresh();
  };

  list.addEventListener("input", (event) => {
    const key = event.target.dataset.key;
    const item = cases[Number(event.target.closest("[data-index]")?.dataset.index)];
    if (!key || !item) return;
    item[key] = event.target.value;
    refresh();
  });
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-action]");
    if (!button) return;
    const index = Number(button.closest("[data-index]").dataset.index);
    if (button.dataset.action === "copy") {
      if (cases.length >= MAX_CASES) return;
      cases.splice(index + 1, 0, { ...cases[index], result: "Not run" });
      render(index + 1);
    } else {
      if (cases[index].title.trim() && !window.confirm(`Delete "${cases[index].title.trim()}"?`)) return;
      cases.splice(index, 1);
      render(Math.min(index, cases.length - 1));
    }
  });
  $("#tc-add", root).addEventListener("click", () => { cases.push(blankCase()); render(cases.length - 1); });
  $("#tc-reset", root).addEventListener("click", () => {
    if (!window.confirm("Set every result back to Not run?")) return;
    cases.forEach((item) => { item.result = "Not run"; });
    render();
  });
  $("#tc-clear", root).addEventListener("click", () => {
    if (cases.length && !window.confirm("Delete all test cases? This can't be undone.")) return;
    cases = [];
    render();
  });
  $("#tc-prefix", root).addEventListener("input", refresh);
  $("#tc-format", root).addEventListener("input", refresh);
  $("#tc-copy", root).addEventListener("click", () => copyText($("#tc-output", root).textContent, $("#tc-output", root), "Test cases copied"));
  $("#tc-download", root).addEventListener("click", () => {
    const format = $("#tc-format", root).value;
    const [ext, type] = { csv: ["csv", "text/csv"], markdown: ["md", "text/markdown"], gherkin: ["feature", "text/plain"] }[format];
    // The byte order mark makes Excel read accents and other scripts correctly.
    downloadTextFile(`test-cases.${ext}`, `${format === "csv" ? "\ufeff" : ""}${exportCases(cases, prefix(), format)}`, type);
  });
  render();
};

export default init;
