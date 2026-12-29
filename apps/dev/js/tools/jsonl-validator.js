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
} from "../core.js?v=6012d47006";

const init = (root) => {
  const run = () => {
    const lines = $("#jsonl-input", root).value.split(/\r?\n/).map((line, index) => ({ line, number: index + 1 })).filter(({ line }) => line.trim());
    const errors = [];
    const schema = $("#jsonl-schema", root).value;
    lines.forEach(({ line, number }) => {
      try {
        const parsed = JSON.parse(line);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) { errors.push(`Line ${number}: record must be an object.`); return; }
        if (schema === "prompt" && (!("prompt" in parsed) || !("completion" in parsed))) errors.push(`Line ${number}: missing prompt or completion.`);
        if (schema === "messages" && !Array.isArray(parsed.messages)) errors.push(`Line ${number}: missing messages array.`);
      } catch (error) {
        errors.push(`Line ${number}: ${error.message}`);
      }
    });
    $("#jsonl-status", root).className = `status-line${errors.length ? " error" : ""}`;
    $("#jsonl-status", root).innerHTML = errors.length ? `<strong>${errors.length} issue${errors.length === 1 ? "" : "s"}</strong> Fix the listed records.` : `<strong>Valid</strong> ${lines.length} record${lines.length === 1 ? "" : "s"} passed.`;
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
