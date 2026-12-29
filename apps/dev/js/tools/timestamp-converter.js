import {
  $,
  $all,
  escapeHtml,
  flashAction,
  output,
  resultGrid,
  setText,
} from "../core.js?v=6012d47006";

const init = (root) => {
  const run = () => {
    const raw = $("#ts-input", root).value.trim();
    const numeric = Number(raw);
    const mode = $("#ts-format", root).value;
    if (!raw) {
      $("#ts-status", root).className = "status-line";
      $("#ts-status", root).textContent = "Type a timestamp or a date.";
      $("#ts-cards", root).innerHTML = "";
      return setText("#ts-output", "", root);
    }
    // Automatic goes by size: seconds have 10 digits today, milliseconds 13,
    // microseconds 16 and nanoseconds 19.
    const size = Math.abs(numeric);
    const millis = mode === "millis" ? numeric
      : mode !== "auto" || size < 1e11 ? numeric * 1000
        : size < 1e14 ? numeric : size < 1e17 ? numeric / 1e3 : numeric / 1e6;
    const date = Number.isFinite(numeric) ? new Date(millis) : new Date(raw);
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
