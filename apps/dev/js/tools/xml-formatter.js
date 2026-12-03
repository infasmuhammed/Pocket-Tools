import {
  $,
  formatXml,
  minifyXml,
  output,
  setActiveAction,
  setText,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "minify" ? "#xf-minify" : "#xf-format", ["#xf-format", "#xf-minify"]);
    const input = $("#xf-input", root).value;
    const parsed = new DOMParser().parseFromString(input, "application/xml");
    const error = parsed.querySelector("parsererror");
    if (error) {
      $("#xf-status", root).className = "status-line error";
      $("#xf-status", root).textContent = "XML parser found an error. Output is best-effort formatting.";
    } else {
      $("#xf-status", root).className = "status-line";
      $("#xf-status", root).innerHTML = "<strong>Valid XML</strong> Parsed successfully.";
    }
    setText("#xf-output", mode === "minify" ? minifyXml(input) : formatXml(input).join("\n"), root);
  };
  $("#xf-format", root).addEventListener("click", () => run("format"));
  $("#xf-minify", root).addEventListener("click", () => run("minify"));
  run("format");
};

export default init;
