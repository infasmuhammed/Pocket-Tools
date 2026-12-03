import {
  $,
  $all,
  bindCopy,
  clampPercent,
  colorBlock,
  copyText,
  hslToRgb,
  oklchToRgb,
  parseColor,
  randomHexColor,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  let lastCss = "";
  let lastTailwind = "";
  const shadeWeights = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const shadeLightness = [96, 92, 86, 78, 70, 62, 54, 45, 36, 27, 18];
  const harmonyNames = ["primary", "secondary", "accent", "support", "neutral"];
  const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(value)));
  const clampLightness = (value) => Math.max(7, Math.min(98, value));
  const harmonyOffsets = (mode, count) => {
    const bases = {
      mono: [0],
      analogous: [0, -30, 30, -55, 55],
      triadic: [0, 120, 240, 150, 210],
      complement: [0, 180, 150, 210, 30],
      split: [0, 150, 210, -30, 30]
    };
    return (bases[mode] || bases.analogous).slice(0, count);
  };
  const withHue = (hue, offset) => (hue + offset + 360) % 360;
  const adjustedChroma = (chroma, modifier, index, preserveSeed = false) => {
    if (preserveSeed) return chroma;
    const next = chroma * (1 + modifier / 100);
    const edgeDamp = index <= 1 ? 0.45 : index >= shadeWeights.length - 2 ? 0.62 : 1;
    return Math.max(0, Math.min(0.34, next * edgeDamp));
  };
  const shadeScale = (seed, spread, saturationAdjust, seedWeight) => {
    const seedHex = rgbToHex(seed.r, seed.g, seed.b);
    const seedOklch = rgbToOklch(seed.r, seed.g, seed.b);
    const anchor = Math.max(0, shadeWeights.indexOf(Number(seedWeight)));
    const anchorLightness = shadeLightness[anchor];
    const spreadScale = spread / 7;
    const upwardRoom = Math.max(0.08, (96 - seedOklch.l) / Math.max(1, shadeLightness[0] - anchorLightness));
    const downwardRoom = Math.max(0.08, (seedOklch.l - 12) / Math.max(1, anchorLightness - shadeLightness[shadeLightness.length - 1]));
    return shadeWeights.map((weight, index) => {
      if (index === anchor) return { hex: seedHex, label: `Primary ${weight}`, token: `primary-${weight}`, weight };
      const targetDistance = shadeLightness[index] - anchorLightness;
      const roomScale = targetDistance > 0 ? upwardRoom : downwardRoom;
      const lightness = clampLightness(seedOklch.l + (targetDistance * Math.min(spreadScale, roomScale)));
      const rgb = oklchToRgb(
        lightness,
        adjustedChroma(seedOklch.c, saturationAdjust, index),
        seedOklch.h
      );
      return { hex: rgbToHex(rgb.r, rgb.g, rgb.b), label: `Primary ${weight}`, token: `primary-${weight}`, weight };
    });
  };
  const harmonyPalette = (seed, mode, count, saturationAdjust) => {
    const seedHex = rgbToHex(seed.r, seed.g, seed.b);
    const hsl = rgbToHsl(seed.r, seed.g, seed.b);
    return harmonyOffsets(mode, count).map((offset, index) => {
      const rgb = index === 0
        ? seed
        : hslToRgb(withHue(hsl.h, offset), clampPercent(hsl.s + saturationAdjust), hsl.l);
      return {
        hex: index === 0 ? seedHex : rgbToHex(rgb.r, rgb.g, rgb.b),
        label: harmonyNames[index] ? `${harmonyNames[index][0].toUpperCase()}${harmonyNames[index].slice(1)}` : `Accent ${index}`,
        token: harmonyNames[index] || `accent-${index}`,
        offset
      };
    });
  };
  const cssOutput = (colors) => colors.map((entry) => `  --${entry.token}: ${entry.hex};`).join("\n");
  const tailwindOutput = (colors, generator) => {
    if (generator === "shade") {
      const values = colors.map((entry) => `          ${entry.weight}: "${entry.hex}",`).join("\n");
      return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        primary: {\n${values}\n        }\n      }\n    }\n  }\n};`;
    }
    const values = colors.map((entry) => `        "${entry.token}": "${entry.hex}",`).join("\n");
    return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${values}\n      }\n    }\n  }\n};`;
  };

  const update = () => {
    const seedInput = $("#pg-color", root);
    const seed = parseColor(seedInput.value);
    const swatches = $("#pg-swatches", root);
    const copyButton = $("#pg-copy-css", root);
    const tailwindButton = $("#pg-copy-tailwind", root);
    if (!seed) {
      lastCss = "";
      lastTailwind = "";
      copyButton.disabled = true;
      tailwindButton.disabled = true;
      swatches.classList.add("is-empty");
      swatches.innerHTML = '<div class="empty-state">Enter a valid seed color to generate a palette.</div>';
      return;
    }
    $("#pg-color-picker", root).value = rgbToHex(seed.r, seed.g, seed.b);
    swatches.classList.remove("is-empty");
    copyButton.disabled = false;
    tailwindButton.disabled = false;
    const generator = $("#pg-generator", root).value;
    const mode = $("#pg-mode", root).value;
    const count = Math.max(2, Math.min(5, Number($("#pg-count", root).value) || 3));
    const saturationAdjust = Number($("#pg-saturation", root).value) || 0;
    const spread = Number($("#pg-spread", root).value) || 8;
    const seedWeight = $("#pg-seed-weight", root).value;
    $all("[data-pg-field='mode'], [data-pg-field='count']", root).forEach((field) => field.classList.toggle("hidden", generator === "shade"));
    $all("[data-pg-field='seed-weight'], [data-pg-field='spread']", root).forEach((field) => field.classList.toggle("hidden", generator === "harmony"));
    const colors = generator === "shade"
      ? shadeScale(seed, spread, saturationAdjust, seedWeight)
      : harmonyPalette(seed, mode, count, saturationAdjust);
    swatches.innerHTML = colors.map((entry) => colorBlock(entry.hex, entry.label)).join("");
    lastCss = cssOutput(colors);
    lastTailwind = tailwindOutput(colors, generator);
    bindCopy(swatches);
  };
  ["#pg-generator", "#pg-color", "#pg-mode", "#pg-count", "#pg-seed-weight", "#pg-saturation", "#pg-spread"].forEach((selector) => {
    $(selector, root).addEventListener("input", update);
  });
  $("#pg-color-picker", root).addEventListener("input", () => {
    $("#pg-color", root).value = $("#pg-color-picker", root).value;
    update();
  });
  $("#pg-random", root).addEventListener("click", () => {
    $("#pg-color", root).value = randomHexColor();
    update();
  });
  $("#pg-copy-css", root).addEventListener("click", () => {
    if (!lastCss) return;
    copyText(`:root {\n${lastCss}\n}`, null, "CSS variables copied");
  });
  $("#pg-copy-tailwind", root).addEventListener("click", () => {
    if (!lastTailwind) return;
    copyText(lastTailwind, null, "Tailwind config copied");
  });
  update();
};

export default init;
