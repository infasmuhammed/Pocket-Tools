import {
  $,
  apcaContrast,
  apcaLabel,
  blendColor,
  clampAlpha,
  colorCssValue,
  colorInputValue,
  contrastRatio,
  hslToRgb,
  parseColor,
  rgbToHex,
  rgbToHsl,
  SafeSessionStorage,
  statGrid,
} from "../core.js?v=dbac90735c";

const init = (root) => {
  let lastState = null;

  const syncPicker = (selector, color) => {
    const picker = $(selector, root);
    if (picker && color) picker.value = rgbToHex(color.r, color.g, color.b);
  };

  const textSetting = () => {
    const value = $("#co-text-class", root).value;
    if (value === "large") return { label: "Large text", size: 24, weight: 400, aa: 3, aaa: 4.5 };
    if (value === "large-bold") return { label: "Large bold", size: 18.66, weight: 700, aa: 3, aaa: 4.5 };
    return { label: "Standard text", size: 16, weight: 400, aa: 4.5, aaa: 7 };
  };

  const passingSuggestion = (color, anchor, target, mode = "foreground", canvasSolid = { r: 255, g: 255, b: 255, a: 1 }, foregroundSource = null) => {
    const alpha = clampAlpha(color.a ?? 1);
    const base = rgbToHsl(color.r, color.g, color.b);
    let best = null;
    for (let distance = 1; distance <= 100; distance += 1) {
      for (const lightness of [base.l - distance, base.l + distance]) {
        if (lightness < 0 || lightness > 100) continue;
        const candidate = { ...hslToRgb(base.h, base.s, lightness), a: alpha };
        const background = mode === "background" ? blendColor(candidate, canvasSolid) : anchor;
        const foreground = mode === "foreground" ? blendColor(candidate, anchor) : blendColor(foregroundSource || anchor, background);
        const ratio = contrastRatio(foreground, background);
        if (ratio >= target) {
          const next = { color: candidate, ratio, distance };
          if (!best || next.distance < best.distance) best = next;
        }
      }
      if (best) return best;
    }
    return null;
  };

  const heatmap = (fgSolid, bgSolid, targetAa, targetAaa) => {
    const fgHex = rgbToHex(fgSolid.r, fgSolid.g, fgSolid.b);
    const bgHex = rgbToHex(bgSolid.r, bgSolid.g, bgSolid.b);
    const mark = (target) => {
      let best = { index: 50, diff: Number.POSITIVE_INFINITY };
      for (let index = 0; index <= 100; index += 1) {
        const mix = index / 100;
        const candidate = {
          r: Math.round((bgSolid.r * (1 - mix)) + (fgSolid.r * mix)),
          g: Math.round((bgSolid.g * (1 - mix)) + (fgSolid.g * mix)),
          b: Math.round((bgSolid.b * (1 - mix)) + (fgSolid.b * mix))
        };
        const diff = Math.abs(contrastRatio(fgSolid, candidate) - target);
        if (diff < best.diff) best = { index, diff };
      }
      return best.index;
    };
    return `
      <div class="contrast-heatmap" style="background:linear-gradient(90deg,${bgHex},${fgHex});--aa:${mark(targetAa)}%;--aaa:${mark(targetAaa)}%">
        <span class="co-mark co-aa">AA</span>
        <span class="co-mark co-aaa">AAA</span>
      </div>
    `;
  };

  const update = () => {
    const fgRaw = $("#co-fg", root).value;
    const bgRaw = $("#co-bg", root).value;
    const canvasRaw = $("#co-canvas", root).value;
    const fg = parseColor(fgRaw);
    const bg = parseColor(bgRaw);
    const canvas = parseColor(canvasRaw);
    const text = textSetting();
    const preview = $("#co-preview", root);
    const suggestTextButton = $("#co-suggest-text", root);
    const suggestBgButton = $("#co-suggest-bg", root);
    if (!fg || !bg || !canvas) {
      lastState = null;
      suggestTextButton.classList.add("hidden");
      suggestBgButton.classList.add("hidden");
      preview.style.color = "";
      preview.style.background = "";
      preview.innerHTML = "<strong>Enter valid colors</strong><p>Use HEX, RGB, HSL, named colors, or alpha colors to calculate the contrast ratio.</p>";
      $("#co-results", root).innerHTML = '<div class="empty-state">Enter valid colors to see contrast ratio.</div>';
      return;
    }
    syncPicker("#co-fg-picker", fg);
    syncPicker("#co-bg-picker", bg);
    syncPicker("#co-canvas-picker", canvas);
    const canvasSolid = blendColor(canvas, { r: 255, g: 255, b: 255, a: 1 });
    const bgSolid = blendColor(bg, canvasSolid);
    const fgSolid = blendColor(fg, bgSolid);
    const ratio = contrastRatio(fgSolid, bgSolid);
    const apca = apcaContrast(fgSolid, bgSolid);
    const aaTarget = text.aa;
    const aaaTarget = text.aaa;
    const tests = [
      ["AA", ratio >= aaTarget],
      ["AAA", ratio >= aaaTarget],
      ["APCA", Math.abs(apca) >= (text.label === "Standard text" ? 60 : 45)]
    ];
    const fgDisplay = colorInputValue(fg);
    const bgDisplay = colorInputValue(bg);
    const canvasDisplay = colorInputValue(canvas);
    preview.style.color = colorCssValue(fg);
    preview.style.background = `linear-gradient(${colorCssValue(bg)}, ${colorCssValue(bg)}), ${colorCssValue(canvas)}`;
    preview.innerHTML = `<strong style="font-size:${text.size}px;font-weight:${text.weight}">Readable interface text</strong><p>This preview uses your selected color pair, text class and base canvas.</p>`;
    const target = ratio < aaTarget ? aaTarget : (ratio < aaaTarget ? aaaTarget : null);
    const targetLabel = target === aaaTarget ? "AAA" : "AA";
    const textSuggestion = target ? passingSuggestion(fg, bgSolid, target, "foreground") : null;
    const bgSuggestion = target ? passingSuggestion(bg, fgSolid, target, "background", canvasSolid, fg) : null;
    $("#co-results", root).innerHTML = `
      ${statGrid([["WCAG ratio", `${ratio.toFixed(2)}:1`], ["APCA", `Lc ${apca.toFixed(1)} · ${apcaLabel(apca)}`], ["Text class", text.label], ["Foreground", fgDisplay], ["Background", bgDisplay], ["Canvas", canvasDisplay]])}
      <div class="badge-row">${tests.map(([label, pass]) => `<span class="badge ${pass ? "pass" : "fail"}">${label}: ${pass ? "Pass" : "Fail"}</span>`).join("")}</div>
      ${heatmap(fgSolid, bgSolid, aaTarget, aaaTarget)}
    `;
    lastState = { fg, bg, canvas, textSuggestion, bgSuggestion };
    suggestTextButton.textContent = target ? `Fix text for ${targetLabel}` : "Fix text color";
    suggestBgButton.textContent = target ? `Fix background for ${targetLabel}` : "Fix background color";
    suggestTextButton.classList.toggle("hidden", !textSuggestion);
    suggestBgButton.classList.toggle("hidden", !bgSuggestion);
  };
  $("#co-fg-picker", root).addEventListener("input", () => {
    $("#co-fg", root).value = $("#co-fg-picker", root).value;
    update();
  });
  $("#co-bg-picker", root).addEventListener("input", () => {
    $("#co-bg", root).value = $("#co-bg-picker", root).value;
    update();
  });
  $("#co-canvas-picker", root).addEventListener("input", () => {
    $("#co-canvas", root).value = $("#co-canvas-picker", root).value;
    update();
  });
  $("#co-swap", root).addEventListener("click", () => {
    const fg = parseColor($("#co-fg", root).value);
    const bg = parseColor($("#co-bg", root).value);
    if (!fg || !bg) return;
    $("#co-fg", root).value = colorInputValue(bg);
    $("#co-bg", root).value = colorInputValue(fg);
    update();
  });
  $("#co-suggest-text", root).addEventListener("click", () => {
    if (!lastState?.textSuggestion) return;
    $("#co-fg", root).value = colorInputValue(lastState.textSuggestion.color);
    update();
  });
  $("#co-suggest-bg", root).addEventListener("click", () => {
    if (!lastState?.bgSuggestion) return;
    $("#co-bg", root).value = colorInputValue(lastState.bgSuggestion.color);
    update();
  });
	  ["#co-fg", "#co-bg", "#co-canvas", "#co-text-class"].forEach((selector) => {
	    $(selector, root).addEventListener("input", update);
	  });
	  try {
	    const handoff = JSON.parse(SafeSessionStorage.getItem("pt-contrast-handoff") || "null");
	    if (handoff?.fg && handoff?.bg) {
	      $("#co-fg", root).value = handoff.fg;
	      $("#co-bg", root).value = handoff.bg;
	      SafeSessionStorage.removeItem("pt-contrast-handoff");
	    }
	  } catch {
	    SafeSessionStorage.removeItem("pt-contrast-handoff");
	  }
	  update();
};

export default init;
