import {
  $,
  alphaText,
  alphaToHex,
  bindCopy,
  clampAlpha,
  contrastRatio,
  escapeAttr,
  escapeHtml,
  formatColorNumber,
  parseColor,
  registerToolCleanup,
  rgbToDisplayP3,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
} from "../core.js?v=0aa1153c75";

const init = (root) => {
  let alphaState = 1;
  let pickerFrame = 0;
  let announceTimer = 0;
  registerToolCleanup(() => window.cancelAnimationFrame(pickerFrame));

  const announce = (message) => {
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      const status = $("#cc-status", root);
      if (status) status.textContent = message;
    }, 220);
  };

  const copyableResultGrid = (items) => `<div class="result-grid copy-result-grid">${items.map(([label, value]) => `
    <button class="result-card copy-result-card" type="button" data-copy-value="${escapeAttr(value)}">
      <span>${escapeHtml(label)}</span>
      <code>${escapeHtml(value)}</code>
      <small>Copy</small>
    </button>
  `).join("")}</div>`;

  const update = (source = "text") => {
    const textInput = $("#cc-input", root);
    const picker = $("#cc-picker", root);
    const alphaSlider = $("#cc-alpha", root);
    const alphaValueLabel = $("#cc-alpha-value", root);
    const parsed = parseColor(source === "picker" ? picker.value : textInput.value);
    const color = parsed ? {
      ...parsed,
      a: source === "picker" || source === "alpha" ? alphaState : clampAlpha(parsed.a ?? 1)
    } : null;
    const results = $("#cc-results", root);
    if (!color) {
      results.innerHTML = '<div class="empty-state" role="status">Enter a valid HEX, RGB, HSL or CSS named color. Values outside valid ranges are rejected.</div>';
      const preview = $("#cc-preview", root);
      preview.style.background = "var(--bg)";
      preview.style.backgroundImage = "none";
      preview.style.backgroundSize = "";
      preview.style.color = "var(--muted)";
      preview.innerHTML = `
        <strong>Invalid Color</strong>
        <span>Check formatting</span>
      `;
      announce("Invalid color. Check formatting and valid CSS ranges.");
      return;
    }
    const alpha = clampAlpha(color.a ?? 1);
    alphaState = alpha;
    if (source !== "alpha") alphaSlider.value = String(alpha);
    alphaValueLabel.textContent = `${Math.round(alpha * 100)}%`;
    const hasAlpha = alpha < 1;
    const alphaLabel = alphaText(alpha);
    const hex = rgbToHex(color.r, color.g, color.b);
    const displayHex = hasAlpha ? `${hex}${alphaToHex(alpha)}` : hex;
    const hsl = rgbToHsl(color.r, color.g, color.b);
    const oklch = rgbToOklch(color.r, color.g, color.b);
    const p3 = rgbToDisplayP3(color.r, color.g, color.b);
    if (source !== "picker") picker.value = hex;
    if (source === "picker" || source === "alpha") textInput.value = displayHex;
    const preview = $("#cc-preview", root);
    const rgbText = hasAlpha ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaLabel})` : `rgb(${color.r}, ${color.g}, ${color.b})`;
    const hslText = hasAlpha ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaLabel})` : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
    const whiteBlend = {
      r: Math.round((color.r * alpha) + (255 * (1 - alpha))),
      g: Math.round((color.g * alpha) + (255 * (1 - alpha))),
      b: Math.round((color.b * alpha) + (255 * (1 - alpha)))
    };
    const blackBlend = {
      r: Math.round(color.r * alpha),
      g: Math.round(color.g * alpha),
      b: Math.round(color.b * alpha)
    };
    const whiteContrast = contrastRatio(whiteBlend, { r: 255, g: 255, b: 255 });
    const blackContrast = contrastRatio(blackBlend, { r: 0, g: 0, b: 0 });
    const whitePasses = whiteContrast >= 4.5;
    const blackPasses = blackContrast >= 4.5;
    preview.style.backgroundColor = "var(--bg)";
    preview.style.backgroundImage = `linear-gradient(${rgbText}, ${rgbText}), conic-gradient(var(--border) 90deg, var(--bg) 90deg 180deg, var(--border) 180deg 270deg, var(--bg) 270deg)`;
    preview.style.backgroundSize = "100% 100%, 16px 16px";
    preview.style.color = contrastRatio(whiteBlend, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
    const contrastMarkup = hasAlpha
      ? '<span class="contrast-pill">Contrast depends on the page background</span>'
      : `
        <span class="contrast-pill">White: ${whiteContrast.toFixed(2)}:1 ${whitePasses ? "Pass" : "Fail"}</span>
        <span class="contrast-pill">Black: ${blackContrast.toFixed(2)}:1 ${blackPasses ? "Pass" : "Fail"}</span>
      `;
    preview.innerHTML = `
      <strong>${displayHex}</strong>
      <span>${rgbText}</span>
      ${contrastMarkup}
    `;
    const alphaSuffix = hasAlpha ? ` / ${alphaLabel}` : "";
    const formats = [
      ["HEX", displayHex],
      ["RGB", rgbText],
      ["HSL", hslText],
      ["OKLCH", `oklch(${formatColorNumber(oklch.l, 2)}% ${formatColorNumber(oklch.c, 4)} ${formatColorNumber(oklch.h, 2)}${alphaSuffix})`],
      ["Display P3", `color(display-p3 ${formatColorNumber(p3.r, 4)} ${formatColorNumber(p3.g, 4)} ${formatColorNumber(p3.b, 4)}${alphaSuffix})`],
      ["RGB channels", `${color.r} ${color.g} ${color.b}`],
      ["HSL channels", `${hsl.h} ${hsl.s}% ${hsl.l}%`]
    ];
    results.innerHTML = copyableResultGrid(formats);
    bindCopy(results);
    announce(`Color converted to ${displayHex}, ${rgbText}, and ${hslText}.`);
  };
  $("#cc-input", root).addEventListener("input", () => update("text"));
  $("#cc-picker", root).addEventListener("input", () => {
    if (pickerFrame) window.cancelAnimationFrame(pickerFrame);
    pickerFrame = window.requestAnimationFrame(() => {
      pickerFrame = 0;
      update("picker");
    });
  });
  $("#cc-alpha", root).addEventListener("input", () => {
    alphaState = clampAlpha(Number($("#cc-alpha", root).value));
    update("alpha");
  });
  update();
};

export default init;
