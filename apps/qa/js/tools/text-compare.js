import {
  $,
  $all,
  copyText,
  debounce,
  escapeHtml,
  setStatus,
  statGrid,
} from "../core.js?v=2c1b3a4886";

const MAX_CELLS = 16000000;

// Longest common subsequence, after the matching start and end are set aside.
export function diffLines(before, after, same = (a, b) => a === b) {
  let start = 0;
  while (start < before.length && start < after.length && same(before[start], after[start])) start += 1;
  let end = 0;
  while (end < before.length - start && end < after.length - start && same(before[before.length - 1 - end], after[after.length - 1 - end])) end += 1;
  const a = before.slice(start, before.length - end);
  const b = after.slice(start, after.length - end);
  const out = before.slice(0, start).map((text, i) => ({ type: "same", text: after[i], old: text }));
  if (a.length * b.length > MAX_CELLS) {
    // Too different to line up quickly: show it as one replaced block.
    out.push(...a.map((text) => ({ type: "removed", text })), ...b.map((text) => ({ type: "added", text })));
  } else {
    const width = b.length + 1;
    const table = new Uint16Array((a.length + 1) * width);
    for (let i = a.length - 1; i >= 0; i -= 1) for (let j = b.length - 1; j >= 0; j -= 1) table[i * width + j] = same(a[i], b[j]) ? table[(i + 1) * width + j + 1] + 1 : Math.max(table[(i + 1) * width + j], table[i * width + j + 1]);
    let i = 0;
    let j = 0;
    while (i < a.length || j < b.length) {
      if (i < a.length && j < b.length && same(a[i], b[j])) { out.push({ type: "same", text: b[j] }); i += 1; j += 1; }
      else if (i < a.length && (j >= b.length || table[(i + 1) * width + j] >= table[i * width + j + 1])) { out.push({ type: "removed", text: a[i] }); i += 1; }
      else { out.push({ type: "added", text: b[j] }); j += 1; }
    }
  }
  for (let k = after.length - end; k < after.length; k += 1) out.push({ type: "same", text: after[k] });
  return out;
}

const kind = (value) => value === null ? "null" : Array.isArray(value) ? "array" : typeof value;
const pathKey = (key) => /^[A-Za-z_$][\w$]*$/.test(key) ? `.${key}` : `[${JSON.stringify(key)}]`;

export function diffJson(expected, actual, path = "$", out = []) {
  if (kind(expected) !== kind(actual)) {
    out.push({ path, type: "changed", expected, actual });
  } else if (Array.isArray(expected)) {
    for (let i = 0; i < Math.max(expected.length, actual.length); i += 1) {
      if (i >= actual.length) out.push({ path: `${path}[${i}]`, type: "missing", expected: expected[i] });
      else if (i >= expected.length) out.push({ path: `${path}[${i}]`, type: "extra", actual: actual[i] });
      else diffJson(expected[i], actual[i], `${path}[${i}]`, out);
    }
  } else if (kind(expected) === "object") {
    for (const key of new Set([...Object.keys(expected), ...Object.keys(actual)])) {
      if (!Object.hasOwn(actual, key)) out.push({ path: path + pathKey(key), type: "missing", expected: expected[key] });
      else if (!Object.hasOwn(expected, key)) out.push({ path: path + pathKey(key), type: "extra", actual: actual[key] });
      else diffJson(expected[key], actual[key], path + pathKey(key), out);
    }
  } else if (expected !== actual) {
    out.push({ path, type: "changed", expected, actual });
  }
  return out;
}

const short = (value) => { const text = JSON.stringify(value); return text.length > 200 ? `${text.slice(0, 200)}…` : text; };
const jsonLine = (item) => item.type === "missing" ? `- ${item.path}: missing, expected ${short(item.expected)}`
  : item.type === "extra" ? `+ ${item.path}: not expected, got ${short(item.actual)}`
    : `~ ${item.path}: expected ${short(item.expected)}, got ${short(item.actual)}`;

const init = (root) => {
  let text = "";
  const parse = (value, label) => {
    try { return JSON.parse(value); } catch (error) { throw new Error(`${label} is not valid JSON. ${error.message}`); }
  };
  const run = () => {
    const [expected, actual] = [$("#tx-expected", root).value, $("#tx-actual", root).value];
    const json = $("#tx-mode", root).value === "json";
    $all("[data-text-only]", root).forEach((element) => { element.hidden = json; });
    const status = $("#tx-status", root);
    const output = $("#tx-output", root);
    try {
      if (json) {
        const changes = diffJson(parse(expected, "Expected"), parse(actual, "Actual"));
        const count = (type) => String(changes.filter((item) => item.type === type).length);
        text = changes.map(jsonLine).join("\n");
        output.innerHTML = changes.slice(0, 2000).map((item) => `<mark>${escapeHtml(jsonLine(item))}</mark>`).join("\n") || "No differences. Key order is ignored.";
        $("#tx-stats", root).innerHTML = statGrid([["Changed", count("changed")], ["Missing", count("missing")], ["Not expected", count("extra")]]);
        setStatus(status, changes.length ? "warn" : "ok", changes.length ? `${changes.length} ${changes.length === 1 ? "difference" : "differences"}` : "They match.");
        return;
      }
      const ignoreSpace = $("#tx-space", root).checked;
      const ignoreCase = $("#tx-case", root).checked;
      const clean = (line) => { const value = ignoreSpace ? line.replace(/\s+/g, " ").trim() : line; return ignoreCase ? value.toLowerCase() : value; };
      const split = (value) => value === "" ? [] : value.replace(/\r\n?/g, "\n").split("\n");
      const [a, b] = [split(expected), split(actual)];
      const cache = new Map();
      const key = (line) => { if (!cache.has(line)) cache.set(line, clean(line)); return cache.get(line); };
      const rows = diffLines(a, b, (x, y) => x === y || key(x) === key(y));
      const count = (type) => rows.filter((row) => row.type === type).length;
      const signs = { same: " ", removed: "-", added: "+" };
      text = rows.map((row) => `${signs[row.type]} ${row.text}`).join("\n");
      const shown = rows.slice(0, 5000);
      output.innerHTML = shown.map((row) => row.type === "same" ? escapeHtml(`  ${row.text}`) : `<mark>${escapeHtml(`${signs[row.type]} ${row.text}`)}</mark>`).join("\n") + (rows.length > shown.length ? "\n… cut here. Copy to get everything." : "");
      const changed = count("removed") + count("added");
      $("#tx-stats", root).innerHTML = statGrid([["Only in expected", String(count("removed"))], ["Only in actual", String(count("added"))], ["Same", String(count("same"))]]);
      setStatus(status, changed ? "warn" : "ok", changed ? "They differ." : "They match.", changed ? "Lines with - are only in expected. Lines with + are only in actual." : "");
    } catch (error) {
      text = "";
      output.textContent = "";
      $("#tx-stats", root).innerHTML = "";
      setStatus(status, "error", "Could not compare.", error.message);
    }
  };
  $all("textarea", root).forEach((element) => element.addEventListener("input", debounce(run, 200)));
  $all("select,input", root).forEach((element) => element.addEventListener("input", run));
  $("#tx-swap", root).addEventListener("click", () => {
    const [a, b] = [$("#tx-expected", root), $("#tx-actual", root)];
    [a.value, b.value] = [b.value, a.value];
    run();
  });
  $("#tx-copy", root).addEventListener("click", () => copyText(text, null, "Differences copied"));
  run();
};

export default init;
