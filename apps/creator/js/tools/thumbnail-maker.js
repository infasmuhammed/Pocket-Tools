import {
  $,
  $all,
  debounce,
  formatBytes,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=5fb92f2546";
import { canvasToBlob, downloadBlob } from "../files.js?v=fa766c9f4f";
import { baseName, coverPart, drawPart, makeCanvas, openPicture } from "../pictures.js?v=d94c7ec2af";

const FONTS = {
  heavy: { weight: 900, family: 'system-ui, -apple-system, "Segoe UI", Roboto, sans-serif' },
  narrow: { weight: 700, family: 'Impact, "Arial Narrow", "Roboto Condensed", "Noto Sans", sans-serif' },
  round: { weight: 700, family: '"Arial Rounded MT Bold", ui-rounded, "Nunito", system-ui, sans-serif' },
  serif: { weight: 700, family: 'Georgia, "Times New Roman", serif' },
};

export const linesOf = (text) => text.replace(/\r/g, "").split("\n").map((line) => line.trim()).filter(Boolean).slice(0, 5);

// The biggest letters that fit the frame, but never bigger than asked for.
export function fitLetters(asked, widest, lines, width, height) {
  const byWidth = widest ? width / widest : Infinity; // widest: line width when letters are 1 px
  const byHeight = height / (lines * 1.12);
  return Math.max(1, Math.min(asked, byWidth, byHeight));
}

// Where the text block goes. place is two letters: t/m/b and l/c/r.
export function placeText(place, w, h, blockHeight, edge) {
  const x = { l: edge, c: w / 2, r: w - edge }[place[1]];
  const y = { t: edge, m: (h - blockHeight) / 2, b: h - edge - blockHeight }[place[0]];
  return { x, y, align: { l: "left", c: "center", r: "right" }[place[1]] };
}

const init = (root) => {
  let picture = null;
  let name = "thumbnail";
  let loading = 0;
  let covers = false;

  const number = (id, min, max) => Math.min(max, Math.max(min, Number($(id, root).value) || 0));
  const size = () => $("#tm-size", root).value.split("x").map(Number);

  const paint = (w, h) => {
    const canvas = makeCanvas(w, h);
    const context = canvas.getContext("2d");
    context.fillStyle = $("#tm-back", root).value;
    context.fillRect(0, 0, w, h);
    if (picture) drawPart(context, picture, coverPart(picture.width, picture.height, w, h, number("#tm-x", 0, 100) / 100, number("#tm-y", 0, 100) / 100, number("#tm-zoom", 100, 300) / 100), 0, 0, w, h);
    const dark = number("#tm-dark", 0, 90) / 100;
    if (dark) { context.fillStyle = `rgba(0, 0, 0, ${dark})`; context.fillRect(0, 0, w, h); }
    covers = false;
    const raw = $("#tm-text", root).value;
    const lines = linesOf($("#tm-caps", root).checked ? raw.toLocaleUpperCase() : raw);
    if (!lines.length) return canvas;
    const { weight, family } = FONTS[$("#tm-font", root).value];
    const edge = Math.min(w, h) * 0.06;
    const outline = number("#tm-outline", 0, 20) / 100;
    context.font = `${weight} 100px ${family}`;
    const widest = Math.max(...lines.map((line) => context.measureText(line).width)) / 100 + outline;
    const letters = fitLetters((Math.min(w, h) * number("#tm-letters", 5, 60)) / 100, widest, lines.length, w - edge * 2, h - edge * 2);
    const block = letters * 1.12 * lines.length;
    const place = $("#tm-place", root).value;
    const at = placeText(place, w, h, block, edge);
    context.font = `${weight} ${letters}px ${family}`;
    context.textAlign = at.align;
    context.textBaseline = "alphabetic";
    context.lineJoin = "round";
    const inset = { left: 1, center: 0, right: -1 }[at.align] * (letters * outline) / 2;
    lines.forEach((line, i) => {
      const y = at.y + letters * (1.12 * i + 0.93);
      if (outline) { context.strokeStyle = $("#tm-outline-color", root).value; context.lineWidth = letters * outline; context.strokeText(line, at.x + inset, y); }
      context.fillStyle = $("#tm-ink", root).value;
      context.fillText(line, at.x + inset, y);
    });
    // YouTube puts the video's length in the bottom right corner.
    covers = w > h && place === "br";
    return canvas;
  };

  const update = () => {
    const [w, h] = size();
    const scale = 1280 / Math.max(w, h);
    const canvas = paint(Math.round(w * scale), Math.round(h * scale));
    canvas.setAttribute("role", "img");
    canvas.setAttribute("aria-label", "Your thumbnail");
    $("#tm-preview", root).replaceChildren(canvas);
    const small = makeCanvas(Math.round((w > h ? 336 : 190) * 1), Math.round((w > h ? 189 : 338) * 1));
    drawPart(small.getContext("2d"), { source: canvas }, { x: 0, y: 0, w: canvas.width, h: canvas.height }, 0, 0, small.width, small.height);
    small.style.width = `${small.width / 2}px`;
    small.setAttribute("role", "img");
    small.setAttribute("aria-label", "Your thumbnail at the size of a small list");
    $("#tm-small", root).replaceChildren(small);
    const part = picture && coverPart(picture.width, picture.height, w, h, 0, 0, number("#tm-zoom", 100, 300) / 100);
    setText("#tm-note", [
      covers && "The video's length covers the bottom right corner on YouTube. Try another place for the text.",
      part && !picture.vector && part.w < w * 0.6 && `The picture is small for this size, so it will look soft. Its visible part is ${Math.round(part.w)} pixels wide.`,
    ].filter(Boolean).join(" "), root);
    $all("[data-picture]", root).forEach((element) => { element.disabled = !picture; });
  };
  const later = debounce(update, 40);

  const save = async (event, type, ending) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const blob = await canvasToBlob(paint(...size()), type, 0.92);
      downloadBlob(`${name}.${ending}`, blob);
      toast(`Saved, ${formatBytes(blob.size)}`);
    } catch (error) { toast(error.message || "The picture could not be made.", "error"); }
    button.disabled = false;
  };

  $("#tm-file", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    loading += 1;
    const mine = loading;
    try {
      const opened = await openPicture(file);
      if (mine !== loading) return;
      picture = opened;
      name = `${baseName(file.name)}-thumbnail`;
    } catch (error) {
      if (mine !== loading) return;
      toast(error.message, "error");
      return;
    }
    update();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", later));
  $("#tm-jpg", root).addEventListener("click", (event) => save(event, "image/jpeg", "jpg"));
  $("#tm-png", root).addEventListener("click", (event) => save(event, "image/png", "png"));
  registerToolCleanup(() => { loading += 1; picture = null; });
  update();
};

export default init;
