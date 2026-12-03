import {
  $,
  formatBytes,
  formatCss,
  minifyCss,
  output,
  setActiveAction,
  setStatus,
  setText,
  statGrid,
} from "../core.js?v=347ad4c8fe";

// Cheap sanity check: unbalanced braces or an unclosed comment/string.
function cssProblem(css) {
  const text = css.replace(/\/\*[\s\S]*?\*\//g, "");
  if (/\/\*/.test(text)) return "A comment is not closed with */.";
  const stripped = text.replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, "");
  if (/["']/.test(stripped)) return "A quoted string is not closed.";
  let depth = 0;
  for (const ch of stripped) {
    if (ch === "{") depth += 1;
    if (ch === "}") depth -= 1;
    if (depth < 0) return "There is a } without a matching {.";
  }
  return depth > 0 ? `${depth} { ${depth === 1 ? "is" : "are"} not closed with }.` : "";
}

const init = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "format" ? "#cm-format" : "#cm-minify", ["#cm-minify", "#cm-format"]);
    const input = $("#cm-input", root).value;
    const outputValue = mode === "format" ? formatCss(input) : minifyCss(input);
    setText("#cm-output", outputValue, root);
    const status = $("#cm-status", root);
    if (!input.trim()) {
      setStatus(status, "error", "Nothing to process", "Paste CSS into the input first.");
    } else {
      const problem = cssProblem(input);
      if (problem) setStatus(status, "warn", "Check your CSS", problem);
      else setStatus(status, "ok", mode === "format" ? "Formatted" : "Minified", "Ready to copy.");
    }
    const saved = input.length ? Math.max(0, Math.round((1 - outputValue.length / input.length) * 100)) : 0;
    $("#cm-metrics", root).innerHTML = statGrid([["Input", formatBytes(new Blob([input]).size)], ["Output", formatBytes(new Blob([outputValue]).size)], ["Saved", `${saved}%`]]);
  };
  $("#cm-minify", root).addEventListener("click", () => run("minify"));
  $("#cm-format", root).addEventListener("click", () => run("format"));
  run("minify");
};

export default init;
