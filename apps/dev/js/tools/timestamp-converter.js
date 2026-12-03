import {
  $,
  $all,
  escapeHtml,
  flashAction,
  output,
  resultGrid,
  setText,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = () => {
    const raw = $("#ts-input", root).value.trim();
    const numeric = Number(raw);
    const mode = $("#ts-format", root).value;
    const date = Number.isFinite(numeric)
      ? new Date(mode === "millis" || (mode === "auto" && raw.length > 10) ? numeric : numeric * 1000)
      : new Date(raw);
    if (Number.isNaN(date.getTime())) {
      $("#ts-status", root).className = "status-line error";
      $("#ts-status", root).textContent = "Invalid date or timestamp.";
      $("#ts-cards", root).innerHTML = "";
      return setText("#ts-output", "Invalid date or timestamp", root);
    }
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
    $("#ts-status", root).className = "status-line";
    $("#ts-status", root).innerHTML = `<strong>Converted</strong> Local timezone: ${escapeHtml(localZone)}.`;
    $("#ts-cards", root).innerHTML = resultGrid([
      ["Unix seconds", String(Math.floor(date.getTime() / 1000))],
      ["Unix millis", String(date.getTime())],
      ["ISO 8601", date.toISOString()],
      ["UTC", date.toUTCString()]
    ]);
    setText("#ts-output", [
      `Unix seconds: ${Math.floor(date.getTime() / 1000)}`,
      `Unix milliseconds: ${date.getTime()}`,
      `ISO: ${date.toISOString()}`,
      `Local: ${date.toString()}`,
      `UTC: ${date.toUTCString()}`,
      `Timezone: ${localZone}`
    ].join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  $("#ts-now", root).addEventListener("click", () => {
    flashAction($("#ts-now", root));
    $("#ts-input", root).value = String(Math.floor(Date.now() / 1000));
    $("#ts-format", root).value = "seconds";
    run();
  });
  $("#ts-iso", root).addEventListener("click", () => {
    flashAction($("#ts-iso", root));
    $("#ts-input", root).value = new Date().toISOString();
    $("#ts-format", root).value = "auto";
    run();
  });
  run();
};

export default init;
