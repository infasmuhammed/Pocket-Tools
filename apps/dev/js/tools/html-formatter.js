import {
  $,
  flashAction,
  formatHtml,
  htmlStats,
  minifyHtml,
  output,
  sanitizePreviewHtml,
  HTML_VOID_TAGS,
  setActiveAction,
  setStatus,
  setText,
  statGrid,
} from "../core.js?v=347ad4c8fe";

// Finds the first tag left open or closed without being opened.
function htmlProblem(html) {
  const optional = new Set(["p", "li", "td", "th", "tr", "thead", "tbody", "tfoot", "option", "dt", "dd", "html", "head", "body", "colgroup", "caption"]);
  const text = html.replace(/<!--[\s\S]*?-->/g, "").replace(/<(script|style)\b[\s\S]*?<\/\1>/gi, "");
  const stack = [];
  for (const m of text.matchAll(/<(\/?)([a-zA-Z][\w:-]*)\b[^>]*?(\/?)>/g)) {
    const [, closing, rawName, selfClosing] = m;
    const name = rawName.toLowerCase();
    if (HTML_VOID_TAGS.has(name) || selfClosing) continue;
    if (!closing) { stack.push(name); continue; }
    while (stack.length && stack.at(-1) !== name && optional.has(stack.at(-1))) stack.pop();
    const at = stack.lastIndexOf(name);
    if (at === -1) return `</${name}> has no matching <${name}>.`;
    const unclosed = stack.slice(at + 1).filter((tag) => !optional.has(tag));
    if (unclosed.length) return `<${unclosed.at(-1)}> is not closed.`;
    stack.length = at;
  }
  const open = stack.filter((name) => !optional.has(name));
  return open.length ? `<${open.at(-1)}> is not closed.` : "";
}

const init = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "minify" ? "#hf-minify" : "#hf-format", ["#hf-format", "#hf-minify"]);
    const input = $("#hf-input", root).value;
    const outputValue = mode === "minify" ? minifyHtml(input) : formatHtml(input);
    setText("#hf-output", outputValue, root);
    $("#hf-metrics", root).innerHTML = statGrid(htmlStats(input, outputValue));
    const status = $("#hf-status", root);
    if (!input.trim()) {
      setStatus(status, "error", "Nothing to process", "Paste HTML into the input first.");
    } else {
      const problem = htmlProblem(input);
      if (problem) setStatus(status, "warn", "Check your HTML", `${problem} The browser fixes this automatically, so the output may differ from what you expect.`);
      else setStatus(status, "ok", mode === "minify" ? "Minified" : "Formatted", "Ready to copy.");
    }
  };
  $("#hf-format", root).addEventListener("click", () => run("format"));
  $("#hf-minify", root).addEventListener("click", () => run("minify"));
  $("#hf-preview-btn", root).addEventListener("click", () => {
    flashAction($("#hf-preview-btn", root));
    $("#hf-preview", root).replaceChildren(sanitizePreviewHtml($("#hf-input", root).value));
  });
  run("format");
};

export default init;
