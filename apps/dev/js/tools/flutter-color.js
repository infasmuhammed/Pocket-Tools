import {
  $,
  $all,
  componentToHex,
  contrastRatio,
  hexToRgb,
  output,
  parseColor,
  resultGrid,
  rgbToHex,
  setText,
} from "../core.js?v=6012d47006";

const init = (root) => {
  const run = () => {
    const parsed = parseColor($("#fc-hex", root).value) || hexToRgb($("#fc-color", root).value);
    const hex = rgbToHex(parsed.r, parsed.g, parsed.b);
    $("#fc-color", root).value = hex;
    // While someone types here, "#ff5" is not yet the colour they mean.
    if (document.activeElement !== $("#fc-hex", root)) $("#fc-hex", root).value = hex;
    const rgb = hexToRgb(hex);
    const alpha = Math.max(0, Math.min(100, Number($("#fc-alpha", root).value) || 0));
    const alphaHex = componentToHex(Math.round(alpha * 2.55)).toUpperCase();
    const name = ($("#fc-name", root).value || "brand").replace(/[^a-z0-9_]/gi, "_").toLowerCase();
    const argb = `${alphaHex}${hex.slice(1)}`;
    // Show alpha on the swatch only (not the text), and pick readable text
    // for the colour as it appears over the page background.
    const preview = $("#fc-preview", root);
    const a = Math.max(0.18, alpha / 100);
    let page = [255, 255, 255];
    for (let el = preview.parentElement; el; el = el.parentElement) {
      const [r, g, b, alphaBg = 1] = (getComputedStyle(el).backgroundColor.match(/[\d.]+/g) || []).map(Number);
      if (alphaBg > 0 && r !== undefined) { page = [r, g, b]; break; }
    }
    const shown = { r: rgb.r * a + page[0] * (1 - a), g: rgb.g * a + page[1] * (1 - a), b: rgb.b * a + page[2] * (1 - a) };
    preview.style.background = `rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${a})`;
    preview.style.opacity = "";
    preview.style.color = contrastRatio(shown, { r: 255, g: 255, b: 255 }) >= contrastRatio(shown, { r: 10, g: 10, b: 10 }) ? "#fff" : "#0a0a0a";
    $("#fc-preview", root).innerHTML = `<strong>${hex}</strong><span>${alpha}% alpha · ${name}</span>`;
    $("#fc-cards", root).innerHTML = resultGrid([
      ["Flutter ARGB", `0x${argb}`],
      ["Android", `#${argb}`],
      ["RGB", `${rgb.r}, ${rgb.g}, ${rgb.b}`],
      ["Alpha", `${alpha}%`]
    ]);
    setText("#fc-output", [
      `Flutter: const Color(0x${argb});`,
      `Dart ARGB int: 0x${argb}`,
      `Android XML: <color name="${name}">#${argb}</color>`,
      `Compose: Color(0x${argb})`,
      `SwiftUI: Color(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, opacity: ${(alpha / 100).toFixed(2)})`,
      `UIKit: UIColor(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, alpha: ${(alpha / 100).toFixed(2)})`,
      `CSS: rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha / 100).toFixed(2)})`
    ].join("\n"), root);
  };
  $("#fc-color", root).addEventListener("input", () => {
    $("#fc-hex", root).value = $("#fc-color", root).value.toUpperCase();
    run();
  });
  $all("#fc-hex,#fc-alpha,#fc-name", root).forEach((element) => element.addEventListener("input", run));
  $("#fc-hex", root).addEventListener("blur", run);
  run();
};

export default init;
