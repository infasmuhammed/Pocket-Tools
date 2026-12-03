import {
  $,
  flashAction,
  formatHtml,
  htmlStats,
  minifyHtml,
  output,
  sanitizePreviewHtml,
  setActiveAction,
  setText,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "minify" ? "#hf-minify" : "#hf-format", ["#hf-format", "#hf-minify"]);
    const input = $("#hf-input", root).value;
    const outputValue = mode === "minify" ? minifyHtml(input) : formatHtml(input);
    setText("#hf-output", outputValue, root);
    $("#hf-metrics", root).innerHTML = statGrid(htmlStats(input, outputValue));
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
