import {
  $,
  csvEscape,
  formatBytes,
  normalizeCsvHeaders,
  output,
  parseCsv,
  setActiveAction,
  setStatus,
  setText,
  statGrid,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  $("#cj-to-json", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-json", ["#cj-to-json", "#cj-to-csv"]);
    const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
    const status = $("#cj-status", root);
    if (!$("#cj-input", root).value.trim()) {
      setText("#cj-output", "", root);
      $("#cj-metrics", root).innerHTML = "";
      setStatus(status, "error", "Nothing to convert", "Paste CSV into the input first.");
      return;
    }
    const rows = parseCsv($("#cj-input", root).value, delimiter);
    const rawHeaders = rows.shift() || [];
    const headers = normalizeCsvHeaders(rawHeaders, rows);
    const data = rows.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
    const outputValue = JSON.stringify(data, null, $("#cj-pretty", root).value === "pretty" ? 2 : 0);
    setText("#cj-output", outputValue, root);
    $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([outputValue]).size)]]);
    const ragged = rows.filter((row) => row.length !== rawHeaders.length).length;
    if (ragged) setStatus(status, "warn", "Converted", `${ragged} row${ragged === 1 ? " has" : "s have"} a different number of columns than the header. Check the delimiter.`);
    else setStatus(status, "ok", "Converted", `${data.length} row${data.length === 1 ? "" : "s"} to JSON.`);
  });
  $("#cj-to-csv", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-csv", ["#cj-to-json", "#cj-to-csv"]);
    const status = $("#cj-status", root);
    if (!$("#cj-input", root).value.trim()) {
      setText("#cj-output", "", root);
      $("#cj-metrics", root).innerHTML = "";
      setStatus(status, "error", "Nothing to convert", "Paste a JSON array into the input first.");
      return;
    }
    try {
      let data;
      try {
        data = JSON.parse($("#cj-input", root).value);
      } catch (error) {
        throw new Error(`Invalid JSON: ${error.message}`);
      }
      if (!Array.isArray(data)) throw new Error('Input must be a JSON array, like [{"name": "Asha"}].');
      const headers = [...new Set(data.flatMap((item) => Object.keys(item || {})))];
      const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
      const csv = [
        headers.map((header) => csvEscape(header, delimiter)).join(delimiter),
        ...data.map((item) => headers.map((header) => csvEscape(item?.[header], delimiter)).join(delimiter))
      ].join("\n");
      setText("#cj-output", csv, root);
      $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([csv]).size)]]);
      setStatus(status, "ok", "Converted", `${data.length} item${data.length === 1 ? "" : "s"} to CSV.`);
    } catch (error) {
      setText("#cj-output", "", root);
      $("#cj-metrics", root).innerHTML = "";
      setStatus(status, "error", "Can't convert", error.message);
    }
  });
};

export default init;
