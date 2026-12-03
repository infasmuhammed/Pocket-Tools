import {
  $,
  $all,
  escapeHtml,
  output,
  setText,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const run = () => {
    const value = Number($("#md-value", root).value) || 0;
    const density = Number($("#md-density", root).value) || 1;
    const viewport = Number($("#md-css", root).value) || 390;
    const rounding = $("#md-round", root).value;
    const format = (next) => {
      if (rounding === "ceil") return `${Math.ceil(next)}px`;
      if (rounding === "floor") return `${Math.floor(next)}px`;
      if (rounding === "none") return `${Number(next.toFixed(2))}px`;
      return `${Math.round(next)}px`;
    };
    const rows = [
      ["Android mdpi", "1x", format(value)],
      ["Android hdpi", "1.5x", format(value * 1.5)],
      ["Android xhdpi", "2x", format(value * 2)],
      ["Android xxhdpi", "3x", format(value * 3)],
      ["Android xxxhdpi", "4x", format(value * 4)],
      ["iOS @2x", "2x", format(value * 2)],
      ["iOS @3x", "3x", format(value * 3)],
      ["Custom", `${density}x`, format(value * density)]
    ];
    $("#md-stats", root).innerHTML = statGrid([
      ["Base", `${value} dp/pt`],
      ["Viewport @custom", `${format(viewport * density)}`],
      ["Custom density", `${density}x`]
    ]);
    $("#md-table", root).innerHTML = rows.map(([name, scale, pixels]) => `<div class="mini-table-row"><span>${escapeHtml(name)} ${escapeHtml(scale)}</span><code>${escapeHtml(pixels)}</code></div>`).join("");
    setText("#md-output", rows.map(([name, scale, pixels]) => `${name} (${scale}): ${pixels}`).join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

export default init;
