import {
  $,
  csvEscape,
  formatBytes,
  normalizeCsvHeaders,
  output,
  parseCsv,
  setActiveAction,
  setText,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  $("#cj-to-json", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-json", ["#cj-to-json", "#cj-to-csv"]);
    const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
    const rows = parseCsv($("#cj-input", root).value, delimiter);
    const rawHeaders = rows.shift() || [];
    const headers = normalizeCsvHeaders(rawHeaders, rows);
    const data = rows.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
    const outputValue = JSON.stringify(data, null, $("#cj-pretty", root).value === "pretty" ? 2 : 0);
    setText("#cj-output", outputValue, root);
    $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([outputValue]).size)]]);
  });
  $("#cj-to-csv", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-csv", ["#cj-to-json", "#cj-to-csv"]);
    try {
      const data = JSON.parse($("#cj-input", root).value);
      if (!Array.isArray(data)) throw new Error("Input must be a JSON array.");
      const headers = [...new Set(data.flatMap((item) => Object.keys(item || {})))];
      const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
      const csv = [
        headers.map((header) => csvEscape(header, delimiter)).join(delimiter),
        ...data.map((item) => headers.map((header) => csvEscape(item?.[header], delimiter)).join(delimiter))
      ].join("\n");
      setText("#cj-output", csv, root);
      $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([csv]).size)]]);
    } catch (error) {
      setText("#cj-output", error.message, root);
      $("#cj-metrics", root).innerHTML = "";
    }
  });
};

export default init;
