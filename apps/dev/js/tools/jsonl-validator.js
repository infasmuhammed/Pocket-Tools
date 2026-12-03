import {
  $,
  $all,
  flashAction,
  formatBytes,
  output,
  sample,
  setText,
  statGrid,
  textarea,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = () => {
    const lines = $("#jsonl-input", root).value.split(/\r?\n/).filter((line) => line.trim());
    const errors = [];
    const schema = $("#jsonl-schema", root).value;
    lines.forEach((line, index) => {
      try {
        const parsed = JSON.parse(line);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) errors.push(`Line ${index + 1}: record must be an object.`);
        if (schema === "prompt" && (!("prompt" in parsed) || !("completion" in parsed))) errors.push(`Line ${index + 1}: missing prompt or completion.`);
        if (schema === "messages" && !Array.isArray(parsed.messages)) errors.push(`Line ${index + 1}: missing messages array.`);
      } catch (error) {
        errors.push(`Line ${index + 1}: ${error.message}`);
      }
    });
    $("#jsonl-status", root).className = `status-line${errors.length ? " error" : ""}`;
    $("#jsonl-status", root).innerHTML = errors.length ? `<strong>${errors.length} issues</strong> Fix the listed records.` : `<strong>Valid</strong> ${lines.length} records passed.`;
    $("#jsonl-stats", root).innerHTML = statGrid([["Records", String(lines.length)], ["Issues", String(errors.length)], ["Size", formatBytes(new Blob([$("#jsonl-input", root).value]).size)]]);
    setText("#jsonl-output", errors.length ? errors.join("\n") : `${lines.length} valid JSONL records`, root);
  };
  $("#jsonl-sample", root).addEventListener("click", () => {
    flashAction($("#jsonl-sample", root));
    $("#jsonl-schema", root).value = "messages";
    $("#jsonl-input", root).value = '{"messages":[{"role":"system","content":"You are concise."},{"role":"user","content":"Summarize this."}]}\n{"messages":[{"role":"user","content":"Create test cases."}]}';
    run();
  });
  $all("textarea,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

export default init;
