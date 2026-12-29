import {
  $,
  $all,
  debounce,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=5fb92f2546";
import { blobToBytes, canvasToBlob, downloadBlob, makeZip } from "../files.js?v=fa766c9f4f";
import { baseName, coverPart, drawPart, makeCanvas, openPicture } from "../pictures.js?v=d94c7ec2af";

export const SHAPES = { "3:4": [1080, 1440], "4:5": [1080, 1350], "1:1": [1080, 1080] };

// How many swipe posts keep most of the picture.
export function bestCount(w, h, shape) {
  const [width, height] = SHAPES[shape];
  return Math.min(20, Math.max(2, Math.round((w / h) / (width / height))));
}

// The pieces, from left to right and top to bottom. part is the piece of the
// picture and at is its place on the post; with "show all" they can be smaller
// than the post. order is when to post it: a profile shows the newest first.
export function splitPicture(w, h, { columns, rows, shape, fit = "fill", x = 0.5, y = 0.5 }) {
  const [width, height] = SHAPES[shape];
  const [W, H] = [width * columns, height * rows];
  const cover = fit === "fill" ? coverPart(w, h, W, H, x, y) : { x: 0, y: 0, w, h };
  const scale = fit === "fill" ? W / cover.w : Math.min(W / w, H / h);
  const [left, top] = fit === "fill" ? [0, 0] : [(W - w * scale) / 2, (H - h * scale) / 2];
  const pieces = [];
  for (let row = 0; row < rows; row += 1) {
    for (let column = 0; column < columns; column += 1) {
      const [x0, y0] = [Math.max(column * width, left), Math.max(row * height, top)];
      const [x1, y1] = [Math.min((column + 1) * width, left + cover.w * scale), Math.min((row + 1) * height, top + cover.h * scale)];
      const shown = x1 - x0 >= 1 && y1 - y0 >= 1;
      pieces.push({
        width,
        height,
        order: rows > 1 || columns === 3 ? columns * rows - (row * columns + column) : 0,
        part: shown ? { x: cover.x + (x0 - left) / scale, y: cover.y + (y0 - top) / scale, w: (x1 - x0) / scale, h: (y1 - y0) / scale } : null,
        at: shown ? { x: x0 - column * width, y: y0 - row * height, w: x1 - x0, h: y1 - y0 } : null,
      });
    }
  }
  return { pieces, scale };
}

const init = (root) => {
  let picture = null;
  let name = "picture";
  let loading = 0;

  const isGrid = () => $("#ps-kind", root).value === "grid";
  const options = () => ({
    columns: isGrid() ? 3 : Math.min(20, Math.max(2, Math.round(Number($("#ps-count", root).value) || 2))),
    rows: isGrid() ? Number($("#ps-rows", root).value) : 1,
    shape: $("#ps-shape", root).value,
    fit: $("#ps-fit", root).value,
    x: Number($("#ps-x", root).value) / 100,
    y: Number($("#ps-y", root).value) / 100,
  });

  const paint = (piece, scale = 1) => {
    const canvas = makeCanvas(Math.round(piece.width * scale), Math.round(piece.height * scale));
    const context = canvas.getContext("2d");
    context.fillStyle = $("#ps-back", root).value;
    context.fillRect(0, 0, canvas.width, canvas.height);
    if (piece.part) drawPart(context, picture, piece.part, piece.at.x * scale, piece.at.y * scale, piece.at.w * scale, piece.at.h * scale);
    return canvas;
  };

  const update = () => {
    const grid = isGrid();
    $("#ps-count-field", root).hidden = grid;
    $("#ps-rows-field", root).hidden = !grid;
    const o = options();
    $("#ps-back-field", root).hidden = o.fit === "fill";
    $all("[data-move]", root).forEach((element) => { element.hidden = o.fit !== "fill"; });
    $("#ps-download", root).disabled = !picture;
    const box = $("#ps-preview", root);
    if (!picture) { box.replaceChildren(); setText("#ps-note", "Choose a picture first.", root); return; }
    const { pieces, scale } = splitPicture(picture.width, picture.height, o);
    box.style.gridTemplateColumns = `repeat(${grid ? 3 : Math.min(o.columns, 5)}, minmax(0, 1fr))`;
    box.replaceChildren(...pieces.map((piece, i) => {
      const figure = document.createElement("figure");
      const canvas = paint(piece, 0.25);
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", `Part ${i + 1}`);
      figure.append(canvas, Object.assign(document.createElement("figcaption"), { className: "muted small", textContent: grid ? `Post ${piece.order}` : String(i + 1) }));
      return figure;
    }));
    setText("#ps-note", [
      `${pieces.length} pictures of ${pieces[0].width} x ${pieces[0].height} pixels.`,
      grid && "Post number 1 first. It ends up at the bottom right, because a profile shows new posts first.",
      scale > 1.3 && !picture.vector && "Your picture is small for this, so it will look soft.",
      pieces.some((piece) => !piece.part) && "Some posts are empty. Use fewer, or fill the posts.",
    ].filter(Boolean).join(" "), root);
  };
  const later = debounce(update, 60);

  $("#ps-file", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    loading += 1;
    const mine = loading;
    let opened;
    try { opened = await openPicture(file); } catch (error) { if (mine === loading) toast(error.message, "error"); return; }
    if (mine !== loading) return;
    picture = opened;
    name = baseName(file.name);
    $("#ps-count", root).value = bestCount(picture.width, picture.height, options().shape);
    update();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", later));
  $("#ps-download", root).addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      const jpg = $("#ps-type", root).value === "jpg";
      const grid = isGrid();
      const { pieces } = splitPicture(picture.width, picture.height, options());
      const files = [];
      for (const [i, piece] of pieces.entries()) {
        const canvas = paint(piece);
        const blob = await canvasToBlob(canvas, jpg ? "image/jpeg" : "image/png", 0.95);
        canvas.width = 0;
        files.push({ name: `${name}-${String(grid ? piece.order : i + 1).padStart(2, "0")}.${jpg ? "jpg" : "png"}`, bytes: await blobToBytes(blob) });
      }
      files.sort((a, b) => (a.name < b.name ? -1 : 1));
      downloadBlob(`${name}-${grid ? "grid" : "carousel"}.zip`, new Blob([makeZip(files)], { type: "application/zip" }));
    } catch (error) { toast(error.message || "The pictures could not be made.", "error"); }
    button.disabled = !picture;
  });
  registerToolCleanup(() => { loading += 1; picture = null; });
  update();
};

export default init;
