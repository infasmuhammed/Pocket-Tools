import {
  $,
  $all,
  escapeHtml,
  output,
  setText,
  statGrid,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const sizes = [
    ["pwa", "PWA icon", "192x192, 512x512"],
    ["pwa", "PWA maskable", "512x512 with safe zone"],
    ["ios", "Apple touch", "180x180"],
    ["ios", "App Store", "1024x1024"],
    ["android", "Android launcher", "48, 72, 96, 144, 192"],
    ["android", "Play Store", "512x512"],
    ["all", "Favicons", "16x16, 32x32, 48x48"],
    ["all", "Safari pinned tab", "Monochrome SVG"]
  ];
  const run = () => {
    const platform = $("#ais-platform", root).value;
    const visible = sizes.filter(([group]) => platform === "all" || group === platform || group === "all");
    const base = Number($("#ais-base", root).value) || 1024;
    $("#ais-stats", root).innerHTML = statGrid([["Master", `${base}x${base}`], ["Exports", String(visible.length)], ["Safe zone", "80% center"]]);
    $("#ais-table", root).innerHTML = visible.map(([, label, value]) => `<div class="mini-table-row"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>`).join("");
    setText("#ais-output", visible.map(([, label, value]) => `${label}: ${value}`).join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

export default init;
