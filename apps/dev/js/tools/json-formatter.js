import {
  $,
  debounce,
  escapeHtml,
  flashAction,
  formatBytes,
  jsonDepth,
  jsonKeyCount,
  output,
  sample,
  setActiveAction,
  setText,
  sortObject,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const input = $("#jf-input", root);
  const format = (mode) => {
    try {
      const active = mode === "sort" ? "#jf-sort" : mode === "minify" ? "#jf-minify" : "#jf-format";
      setActiveAction(root, active, ["#jf-format", "#jf-minify", "#jf-sort"]);
      let value = JSON.parse(input.value);
      if (mode === "sort") value = sortObject(value);
      const outputValue = JSON.stringify(value, null, mode === "minify" ? 0 : 2);
      setText("#jf-output", outputValue, root);
      $("#jf-status", root).className = "status-line";
      const unsafeNumbers = (input.value.replace(/"(?:[^"\\]|\\.)*"/g, '""').match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) || [])
        .filter((token) => /^-?\d+$/.test(token) && !Number.isSafeInteger(Number(token)));
      $("#jf-status", root).innerHTML = unsafeNumbers.length
        ? `<strong>Valid JSON</strong> Warning: ${unsafeNumbers.length} large integer${unsafeNumbers.length === 1 ? "" : "s"} (for example ${escapeHtml(unsafeNumbers[0])}) cannot be represented exactly in JavaScript and ${unsafeNumbers.length === 1 ? "was" : "were"} rounded in the output.`
        : "<strong>Valid JSON</strong> Ready to copy or keep editing.";
      $("#jf-metrics", root).innerHTML = statGrid([
        ["Type", Array.isArray(value) ? "Array" : typeof value],
        ["Keys", String(jsonKeyCount(value))],
        ["Depth", String(jsonDepth(value))],
        ["Output", formatBytes(new Blob([outputValue]).size)]
      ]);
    } catch (error) {
      $("#jf-status", root).className = "status-line error";
      $("#jf-status", root).textContent = `Invalid JSON: ${error.message}`;
      $("#jf-metrics", root).innerHTML = "";
      setText("#jf-output", "", root);
    }
  };
  $("#jf-format", root).addEventListener("click", () => format("format"));
  $("#jf-minify", root).addEventListener("click", () => format("minify"));
  $("#jf-sort", root).addEventListener("click", () => format("sort"));
  $("#jf-sample", root).addEventListener("click", () => {
    flashAction($("#jf-sample", root));
    input.value = JSON.stringify({ app: "Pocket Dev", offline: true, tools: ["json", "regex", "colors"], meta: { version: 1, private: true } }, null, 2);
    format("format");
  });
  input.addEventListener("input", debounce(() => format("format")));
  format("format");
};

export default init;
