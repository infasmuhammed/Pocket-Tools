import {
  $,
  formatBytes,
  formatCss,
  minifyCss,
  output,
  setActiveAction,
  setText,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "format" ? "#cm-format" : "#cm-minify", ["#cm-minify", "#cm-format"]);
    const input = $("#cm-input", root).value;
    const outputValue = mode === "format" ? formatCss(input) : minifyCss(input);
    setText("#cm-output", outputValue, root);
    const saved = input.length ? Math.max(0, Math.round((1 - outputValue.length / input.length) * 100)) : 0;
    $("#cm-metrics", root).innerHTML = statGrid([["Input", formatBytes(new Blob([input]).size)], ["Output", formatBytes(new Blob([outputValue]).size)], ["Saved", `${saved}%`]]);
  };
  $("#cm-minify", root).addEventListener("click", () => run("minify"));
  $("#cm-format", root).addEventListener("click", () => run("format"));
  run("minify");
};

export default init;
