import {
  $,
  $all,
  copyText,
  fileToImage,
  fileTooLarge,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=dbac90735c";
import { blobToBytes, canvasToBlob, downloadBlob, makeIco, makeZip } from "../files.js?v=34f7edf2f8";

export const ICO_SIZES = [16, 32, 48];
// solid: phones do not show see-through parts, so these always get a background and square corners.
export const PICTURES = [
  { name: "favicon-96x96.png", size: 96 },
  { name: "apple-touch-icon.png", size: 180, solid: true },
  { name: "icon-192.png", size: 192 },
  { name: "icon-512.png", size: 512 },
  { name: "icon-maskable-512.png", size: 512, solid: true, safe: true },
];

// Where a w x h picture goes on a square icon. With `safe`, all of it stays in
// the middle circle (80% of the width) that Android never cuts off.
export function placeIn(w, h, size, padding = 0, safe = false) {
  const room = size * (1 - (2 * padding) / 100);
  const scale = Math.min(room / Math.max(w, h), safe ? (size * 0.8) / Math.hypot(w, h) : Infinity);
  return { x: (size - w * scale) / 2, y: (size - h * scale) / 2, w: w * scale, h: h * scale };
}

export function makeManifest(name, color) {
  const title = name.trim();
  return `${JSON.stringify({
    ...(title ? { name: title, short_name: title } : {}),
    icons: [
      { src: "/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    theme_color: color,
    background_color: color,
    display: "browser",
  }, null, 2)}\n`;
}

export const HEAD_TAGS = `<link rel="icon" href="/favicon.ico" sizes="16x16 32x32 48x48">
<link rel="icon" href="/favicon-96x96.png" type="image/png" sizes="96x96">
<link rel="apple-touch-icon" href="/apple-touch-icon.png">
<link rel="manifest" href="/site.webmanifest">`;

const init = (root) => {
  let image = null;
  let loading = 0;

  const options = () => ({
    kind: $("#fm-kind", root).value,
    text: [...new Intl.Segmenter().segment($("#fm-text", root).value.trim())].slice(0, 3).map((part) => part.segment).join(""),
    ink: $("#fm-ink", root).value,
    back: $("#fm-back", root).value,
    clear: $("#fm-clear", root).checked,
    corners: { square: 0, rounded: 0.22, circle: 0.5 }[$("#fm-shape", root).value],
    padding: Math.min(40, Math.max(0, Number($("#fm-padding", root).value) || 0)),
  });

  const paint = (size, { solid = false, safe = false } = {}) => {
    const o = options();
    const canvas = document.createElement("canvas");
    canvas.width = size;
    canvas.height = size;
    const context = canvas.getContext("2d");
    context.imageSmoothingQuality = "high";
    if (!solid && o.corners) {
      context.beginPath();
      context.roundRect(0, 0, size, size, size * o.corners);
      context.clip();
    }
    if (solid || !o.clear) { context.fillStyle = o.back; context.fillRect(0, 0, size, size); }
    if (o.kind === "picture") {
      if (!image) return canvas;
      const at = placeIn(image.width, image.height, size, o.padding, safe);
      // Shrinking a big picture in one step makes it jagged, so halve it until it is close.
      let from = image.canvas;
      let [w, h] = [image.width, image.height];
      while (w > at.w * 2 && w > 2 && h > 2) {
        const half = document.createElement("canvas");
        [half.width, half.height] = [Math.ceil(w / 2), Math.ceil(h / 2)];
        half.getContext("2d").drawImage(from, 0, 0, w, h, 0, 0, half.width, half.height);
        [from, w, h] = [half, half.width, half.height];
      }
      context.drawImage(from, 0, 0, w, h, at.x, at.y, at.w, at.h);
      return canvas;
    }
    if (!o.text) return canvas;
    // Measure the letters big, then draw them to fill the space.
    const font = (px) => `700 ${px}px system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`;
    context.font = font(100);
    const m = context.measureText(o.text);
    const [w, h] = [Math.max(1, m.actualBoundingBoxLeft + m.actualBoundingBoxRight), Math.max(1, m.actualBoundingBoxAscent + m.actualBoundingBoxDescent)];
    const at = placeIn(w, h, size, o.padding, safe);
    const scale = at.w / w;
    context.font = font(100 * scale);
    context.fillStyle = o.ink;
    context.fillText(o.text, at.x + m.actualBoundingBoxLeft * scale, at.y + m.actualBoundingBoxAscent * scale);
    return canvas;
  };

  const ready = () => (options().kind === "picture" ? Boolean(image) : Boolean(options().text));

  const update = () => {
    const o = options();
    $("#fm-picture-field", root).hidden = o.kind !== "picture";
    $("#fm-letters-field", root).hidden = o.kind !== "letters";
    const list = $("#fm-preview", root);
    list.replaceChildren(...[["Browser tab", 16, {}], ["Bookmarks", 32, {}], ["Google", 48, {}], ["iPhone", 180, { solid: true }], ["Android", 180, { solid: true, safe: true }]].map(([label, size, how]) => {
      const figure = document.createElement("figure");
      const canvas = paint(size * 2, how);
      canvas.style.width = `${Math.min(size, 96)}px`;
      canvas.style.height = canvas.style.width;
      if (how.solid) canvas.style.borderRadius = how.safe ? "50%" : "22%";
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `${label} icon`);
      const caption = document.createElement("figcaption");
      caption.className = "muted small";
      caption.textContent = label;
      figure.append(canvas, caption);
      return figure;
    }));
    const notes = [];
    if (o.kind === "picture" && image) {
      if (Math.max(image.width, image.height) < 512 && !image.vector) notes.push(`Your picture is ${image.width} x ${image.height} pixels. The big icons will look soft; 512 x 512 or more is better.`);
      if (Math.abs(image.width / image.height - 1) > 0.02) notes.push("Your picture is not square, so there is empty space around it.");
    }
    setText("#fm-note", !ready() ? (o.kind === "picture" ? "Choose a picture first." : "Type one to three letters or an emoji.") : notes.join(" "), root);
    $("#fm-download", root).disabled = !ready();
    $("#fm-ico", root).disabled = !ready();
  };

  const pngBytes = async (size, how) => blobToBytes(await canvasToBlob(paint(size, how)));
  const ico = async () => makeIco(await Promise.all(ICO_SIZES.map(async (size) => ({ size, bytes: await pngBytes(size) }))));
  const save = async (button, make) => {
    button.disabled = true;
    try { await make(); } catch (error) { toast(error.message || "The icons could not be made.", "error"); }
    button.disabled = !ready();
  };

  $("#fm-file", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    loading += 1;
    const mine = loading;
    const tooBig = fileTooLarge(file, 50);
    if (tooBig) { toast(tooBig, "error"); return; }
    try {
      const loaded = await fileToImage(file);
      const vector = /svg/.test(file.type) || /\.svg$/i.test(file.name);
      let [w, h] = [loaded.naturalWidth, loaded.naturalHeight];
      if (vector && !(w && h)) [w, h] = [512, 512]; // Firefox: an SVG without a size
      // Draw it once at a useful size. SVG files stay sharp at any size.
      const scale = vector ? 1024 / Math.max(w, h) : Math.min(1, 2048 / Math.max(w, h));
      const canvas = document.createElement("canvas");
      [canvas.width, canvas.height] = [Math.max(1, Math.round(w * scale)), Math.max(1, Math.round(h * scale))];
      canvas.getContext("2d").drawImage(loaded, 0, 0, canvas.width, canvas.height);
      if (mine !== loading) return;
      image = { canvas, width: canvas.width, height: canvas.height, vector };
    } catch {
      if (mine !== loading) return;
      image = null;
      toast("This file could not be opened as a picture.", "error");
    }
    update();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#fm-ico", root).addEventListener("click", (event) => save(event.currentTarget, async () => {
    downloadBlob("favicon.ico", new Blob([await ico()], { type: "image/x-icon" }));
  }));
  $("#fm-download", root).addEventListener("click", (event) => save(event.currentTarget, async () => {
    const files = [{ name: "favicon.ico", bytes: await ico() }];
    for (const picture of PICTURES) files.push({ name: picture.name, bytes: await pngBytes(picture.size, picture) });
    files.push({ name: "site.webmanifest", bytes: makeManifest($("#fm-name", root).value, $("#fm-back", root).value) });
    files.push({ name: "head-tags.txt", bytes: `${HEAD_TAGS}\n` });
    downloadBlob("favicons.zip", new Blob([makeZip(files)], { type: "application/zip" }));
  }));
  $("#fm-copy", root).addEventListener("click", () => copyText(HEAD_TAGS, $("#fm-tags", root), "Tags copied"));
  setText("#fm-tags", HEAD_TAGS, root);
  registerToolCleanup(() => { loading += 1; image = null; });
  update();
};

export default init;
