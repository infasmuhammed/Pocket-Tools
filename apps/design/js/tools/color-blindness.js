import {
  $,
  $all,
  colorCssValue,
  encodedToRgb,
  escapeHtml,
  fileToImage,
  fileTooLarge,
  parseColor,
  registerToolCleanup,
  rgbToHex,
  setText,
  srgbToLinear,
  toast,
} from "../core.js?v=8424b6681e";
import { canvasToBlob, downloadBlob } from "../files.js?v=34f7edf2f8";

// How the picture is changed: Viénot 1999 for red and green, Brettel 1997 for
// blue, all on linear RGB. The numbers come from libDaltonLens (public domain,
// https://daltonlens.org), which advises exactly this mix.
const PROTAN = [0.11238, 0.88762, 0, 0.11238, 0.88762, 0, 0.00401, -0.00401, 1];
const DEUTAN = [0.29275, 0.70725, 0, 0.29275, 0.70725, 0, -0.02234, 0.02234, 1];
const TRITAN_1 = [1.01277, 0.13548, -0.14826, -0.01243, 0.86812, 0.14431, 0.07589, 0.805, 0.11911];
const TRITAN_2 = [0.93678, 0.18979, -0.12657, 0.06154, 0.81526, 0.1232, -0.37562, 1.12767, 0.24796];
const GRAY = [0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722, 0.2126, 0.7152, 0.0722];

export const TYPES = [
  { id: "protan", name: "Red-blind (protanopia)", matrix: () => PROTAN },
  { id: "deutan", name: "Green-blind (deuteranopia)", matrix: () => DEUTAN },
  { id: "tritan", name: "Blue-blind (tritanopia)", matrix: (r, g, b) => (r * 0.03901 - g * 0.02788 - b * 0.01113 >= 0 ? TRITAN_1 : TRITAN_2) },
  { id: "gray", name: "No color (achromatopsia)", matrix: () => GRAY },
];

const LINEAR = Float32Array.from({ length: 256 }, (_, value) => srgbToLinear(value));
const ENCODED = Uint8ClampedArray.from({ length: 4097 }, (_, i) => encodedToRgb(i / 4096));
const encode = (value) => ENCODED[Math.round(Math.min(1, Math.max(0, value)) * 4096)];

// Changes RGBA pixels in place.
export function simulate(data, type) {
  for (let i = 0; i < data.length; i += 4) {
    const r = LINEAR[data[i]];
    const g = LINEAR[data[i + 1]];
    const b = LINEAR[data[i + 2]];
    const m = type.matrix(r, g, b);
    data[i] = encode(m[0] * r + m[1] * g + m[2] * b);
    data[i + 1] = encode(m[3] * r + m[4] * g + m[5] * b);
    data[i + 2] = encode(m[6] * r + m[7] * g + m[8] * b);
  }
  return data;
}

export function simulateColor({ r, g, b }, type) {
  const [r2, g2, b2] = simulate([r, g, b, 255], type);
  return { r: r2, g: g2, b: b2 };
}

// Distance in OKLab, times 100: about 2 is just visible side by side.
export function distance(a, b) {
  const lab = ({ r, g, b: blue }) => {
    const [x, y, z] = [srgbToLinear(r), srgbToLinear(g), srgbToLinear(blue)];
    const l = Math.cbrt(0.4122214708 * x + 0.5363325363 * y + 0.0514459929 * z);
    const m = Math.cbrt(0.2119034982 * x + 0.6806995451 * y + 0.1073969566 * z);
    const s = Math.cbrt(0.0883024619 * x + 0.2817188376 * y + 0.6299787005 * z);
    return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
  };
  const [p, q] = [lab(a), lab(b)];
  return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]) * 100;
}

export const CLOSE = 7;

// Pairs that are clearly different to most people but close for one of the types.
export function closePairs(colors) {
  const result = [];
  for (const type of TYPES) {
    const seen = colors.map((color) => simulateColor(color, type));
    for (let i = 0; i < colors.length; i += 1) {
      for (let j = i + 1; j < colors.length; j += 1) {
        if (distance(colors[i], colors[j]) >= CLOSE && distance(seen[i], seen[j]) < CLOSE) result.push({ type, a: colors[i], b: colors[j] });
      }
    }
  }
  return result;
}

export function readColors(text) {
  const colors = [];
  const wrong = [];
  // Split at new lines, semicolons and commas, but not at commas inside rgb(...).
  for (const part of String(text || "").split(/[\n;]|,(?![^(]*\))/).map((item) => item.trim()).filter(Boolean)) {
    const color = parseColor(part);
    if (color) colors.push({ r: Math.round(color.r), g: Math.round(color.g), b: Math.round(color.b), text: part });
    else wrong.push(part);
  }
  return { colors, wrong };
}

const MAX_COLORS = 20;
const MAX_SIDE = 1600;
const hex = (color) => rgbToHex(color.r, color.g, color.b);

const init = (root) => {
  let run = 0;
  let pictureName = "picture";

  const showColors = () => {
    const { colors: all, wrong } = readColors($("#cb-colors", root).value);
    const colors = all.slice(0, MAX_COLORS);
    const swatch = (color, label) => `<div class="dz-swatch" role="img" aria-label="${escapeHtml(`${label}: ${hex(color)}`)}" title="${hex(color)}" style="background-color:${colorCssValue({ ...color, a: 1 })}"></div>`;
    $("#cb-table", root).innerHTML = colors.length ? `
      <div class="dz-swatches dz-heads" aria-hidden="true"><span class="mini-label">You chose</span>${TYPES.map((type) => `<span class="mini-label">${escapeHtml(type.name.split(" (")[0])}</span>`).join("")}</div>
      ${colors.map((color) => `<div class="dz-swatches">${swatch(color, "You chose")}${TYPES.map((type) => swatch(simulateColor(color, type), type.name)).join("")}</div>`).join("")}` : "";
    const pairs = closePairs(colors);
    // Seeing no color at all is very rare, but gray print has the same effect, so it gets its own note.
    const byPair = new Map();
    const inGray = [];
    for (const { type, a, b } of pairs) {
      const key = `${hex(a)} and ${hex(b)}`;
      if (type.id === "gray") inGray.push(key);
      else byPair.set(key, [...(byPair.get(key) || []), type.name.replace(/ \(.*/, "").toLowerCase()]);
    }
    const notes = [
      ...[...byPair].map(([pair, types]) => `${pair} look alike to ${types.join(" and ")} people.`),
      ...(inGray.length ? [`Without any color, as in a gray printout, these look alike: ${inGray.slice(0, 6).join("; ")}${inGray.length > 6 ? `; and ${inGray.length - 6} more` : ""}.`] : []),
      ...(wrong.length ? [`Not read as a color: ${wrong.slice(0, 4).map((item) => `"${item.slice(0, 30)}"`).join(", ")}.`] : []),
      ...(all.length > MAX_COLORS ? [`Only the first ${MAX_COLORS} colors are checked.`] : []),
    ];
    $("#cb-notes", root).innerHTML = notes.map((note) => `<li>${escapeHtml(note)}</li>`).join("");
    setText("#cb-status", colors.length < 2 ? "Add at least two colors to compare them." : byPair.size ? `${byPair.size} pair${byPair.size === 1 ? "" : "s"} may be hard to tell apart.` : "No two colors look alike to red-blind, green-blind or blue-blind people.", root);
  };

  const showPicture = async (file) => {
    run += 1;
    const mine = run;
    const tooBig = fileTooLarge(file, 50);
    if (tooBig) { toast(tooBig, "error"); return; }
    setText("#cb-picture-status", "Working...", root);
    try {
      const image = await fileToImage(file);
      if (mine !== run) return;
      const [w, h] = [image.naturalWidth || 800, image.naturalHeight || 800];
      const scale = Math.min(1, MAX_SIDE / Math.max(w, h));
      const [width, height] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
      const source = document.createElement("canvas");
      [source.width, source.height] = [width, height];
      const context = source.getContext("2d", { willReadFrequently: true });
      context.drawImage(image, 0, 0, width, height);
      const pixels = context.getImageData(0, 0, width, height);
      const list = $("#cb-pictures", root);
      list.replaceChildren();
      for (const type of [null, ...TYPES]) {
        const name = type ? type.name : "Your picture";
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [width, height];
        canvas.setAttribute("role", "img");
        canvas.setAttribute("aria-label", name);
        const copy = new ImageData(new Uint8ClampedArray(pixels.data), width, height);
        canvas.getContext("2d").putImageData(type ? new ImageData(simulate(copy.data, type), width, height) : copy, 0, 0);
        const item = document.createElement("div");
        const label = document.createElement("span");
        label.className = "mini-label";
        label.textContent = name;
        item.append(label, canvas);
        if (type) {
          const button = document.createElement("button");
          button.type = "button";
          button.className = "btn btn-secondary";
          button.textContent = "Download";
          button.setAttribute("aria-label", `Download: ${name}`);
          button.addEventListener("click", async () => {
            try { downloadBlob(`${pictureName}-${type.id}.png`, await canvasToBlob(canvas)); } catch (error) { toast(error.message, "error"); }
          });
          item.append(button);
        }
        list.append(item);
        // Let the page show each picture before working on the next.
        await new Promise((resolve) => { setTimeout(resolve, 0); });
        if (mine !== run) return;
      }
      pictureName = file.name.replace(/\.[^.]+$/, "") || "picture";
      setText("#cb-picture-status", scale < 1 ? `Shown at ${width} x ${height} pixels, smaller than your file.` : "", root);
    } catch {
      if (mine === run) setText("#cb-picture-status", "This file could not be opened as a picture.", root);
    }
  };

  $("#cb-colors", root).addEventListener("input", showColors);
  $("#cb-file", root).addEventListener("change", (event) => {
    const file = event.target.files?.[0];
    if (file) showPicture(file);
  });
  registerToolCleanup(() => { run += 1; });
  $all("[data-colors]", root).forEach((button) => button.addEventListener("click", () => {
    $("#cb-colors", root).value = button.dataset.colors.split(" ").join("\n");
    showColors();
  }));
  showColors();
};

export default init;
