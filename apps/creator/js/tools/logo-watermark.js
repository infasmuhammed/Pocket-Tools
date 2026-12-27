import {
  $,
  $all,
  debounce,
  escapeHtml,
  formatBytes,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=c9e0eee19f";
import { blobToBytes, canvasToBlob, downloadBlob, makeZip, uniqueName } from "../files.js?v=fa766c9f4f";
import { baseName, drawPart, makeCanvas, openPicture, safeSize, wholePicture } from "../pictures.js?v=867b592237";

const MAX_FILES = 50;
const TYPES = { "image/png": "png", "image/webp": "webp" };

// Where the logo goes on a W x H photo. Sizes are parts of the photo's shorter
// side, so the logo looks alike on tall and wide photos. place "tile" repeats it.
export function placeLogo(w, h, W, H, place, size, edge) {
  const base = Math.min(W, H);
  const scale = Math.min((base * size) / Math.max(w, h), W / w, H / h);
  const [lw, lh] = [w * scale, h * scale];
  if (place === "tile") {
    const [stepX, stepY] = [lw * 2, lh + lw];
    const spots = [];
    for (let row = 0, y = -lh / 2; y < H; row += 1, y += stepY) {
      for (let x = row % 2 ? -lw / 2 - stepX / 2 : -lw / 2; x < W; x += stepX) spots.push({ x, y, w: lw, h: lh });
    }
    return spots;
  }
  const gap = base * edge;
  const inside = (value, room) => Math.min(Math.max(0, value), Math.max(0, room));
  return [{
    x: inside({ l: gap, c: (W - lw) / 2, r: W - lw - gap }[place[1]], W - lw),
    y: inside({ t: gap, m: (H - lh) / 2, b: H - lh - gap }[place[0]], H - lh),
    w: lw,
    h: lh,
  }];
}

const init = (root) => {
  let photos = [];
  let first = null;
  let logo = null;
  let run = 0;
  let busy = false;

  const stamp = (photo, width, height) => {
    const canvas = makeCanvas(width, height);
    const context = canvas.getContext("2d");
    drawPart(context, photo, wholePicture(photo), 0, 0, width, height);
    if (!logo) return canvas;
    const spots = placeLogo(logo.width, logo.height, width, height, $("#lw-place", root).value, Number($("#lw-size", root).value) / 100, Number($("#lw-edge", root).value) / 100);
    // Shrink the logo once, then draw it at every spot.
    const small = makeCanvas(Math.max(1, Math.round(spots[0].w)), Math.max(1, Math.round(spots[0].h)));
    drawPart(small.getContext("2d"), logo, wholePicture(logo), 0, 0, small.width, small.height);
    context.globalAlpha = Number($("#lw-strength", root).value) / 100;
    for (const spot of spots) context.drawImage(small, spot.x, spot.y, spot.w, spot.h);
    context.globalAlpha = 1;
    return canvas;
  };

  const update = () => {
    const box = $("#lw-preview", root);
    if (first) {
      const scale = Math.min(1, 1200 / Math.max(first.width, first.height));
      const canvas = stamp(first, Math.max(1, Math.round(first.width * scale)), Math.max(1, Math.round(first.height * scale)));
      canvas.setAttribute("role", "img");
      canvas.setAttribute("aria-label", logo ? "The first photo with your logo" : "The first photo");
      box.replaceChildren(canvas);
    } else box.replaceChildren();
    const ready = Boolean(first && logo);
    $("#lw-download", root).disabled = busy || !ready;
    setText("#lw-download", photos.length > 1 ? "Download all as ZIP" : "Download", root);
    if (!busy) setText("#lw-status", ready ? `${photos.length} photo${photos.length === 1 ? "" : "s"} ready.` : first ? "Now choose your logo." : logo ? "Now choose your photos." : "Choose your photos and your logo.", root);
  };
  const later = debounce(update, 40);

  $("#lw-photos", root).addEventListener("change", async (event) => {
    const chosen = [...(event.target.files || [])];
    if (!chosen.length) return;
    if (chosen.length > MAX_FILES) toast(`Only the first ${MAX_FILES} photos are used.`, "error");
    run += 1;
    const mine = run;
    $("#lw-skipped", root).replaceChildren();
    const files = chosen.slice(0, MAX_FILES);
    let opened = null;
    let error = null;
    while (files.length && !opened) {
      try { opened = await openPicture(files[0]); } catch (problem) { error ||= problem; files.shift(); }
      if (mine !== run) return;
    }
    [photos, first] = [files, opened];
    if (error) toast(error.message, "error");
    update();
  });
  $("#lw-logo", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    try { logo = await openPicture(file); } catch (error) { toast(error.message, "error"); return; }
    if (root.isConnected) update();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", later));

  $("#lw-download", root).addEventListener("click", async () => {
    if (busy || !first || !logo) return;
    busy = true;
    $("#lw-download", root).disabled = true;
    const controls = $all("input, select", root);
    controls.forEach((element) => { element.disabled = true; });
    const mine = run;
    const made = [];
    const problems = [];
    const used = new Set();
    for (const [i, file] of photos.entries()) {
      setText("#lw-status", `Working on ${i + 1} of ${photos.length}...`, root);
      try {
        const photo = await openPicture(file);
        if (mine !== run) return;
        const size = safeSize(photo.width, photo.height);
        const type = TYPES[file.type] ? file.type : photo.vector ? "image/png" : "image/jpeg";
        const canvas = stamp(photo, size.width, size.height);
        const blob = await canvasToBlob(canvas, type, 0.92);
        canvas.width = 0;
        // Safari cannot make WebP and gives a PNG instead.
        const ending = blob.type === "image/jpeg" ? "jpg" : TYPES[blob.type] || "png";
        made.push({ name: uniqueName(`${baseName(file.name)}-logo.${ending}`, used), blob });
        if (size.limited) problems.push(`${file.name} was made smaller (${size.width} x ${size.height}), because browsers cannot make bigger pictures.`);
      } catch (error) { problems.push(error.message || `${file.name} could not be made.`); }
      if (mine !== run) return;
    }
    try {
      if (made.length === 1) downloadBlob(made[0].name, made[0].blob);
      else if (made.length) {
        const zip = new Blob([makeZip(await Promise.all(made.map(async ({ name, blob }) => ({ name, bytes: await blobToBytes(blob) }))))], { type: "application/zip" });
        downloadBlob("photos-with-logo.zip", zip);
        toast(`Saved, ${formatBytes(zip.size)}`);
      }
    } catch { problems.push("There is not enough memory for all photos at once. Try fewer."); }
    controls.forEach((element) => { element.disabled = false; });
    busy = false;
    $("#lw-skipped", root).innerHTML = problems.map((problem) => `<li>${escapeHtml(problem)}</li>`).join("");
    update();
    setText("#lw-status", `${made.length} photo${made.length === 1 ? "" : "s"} saved.`, root);
  });
  registerToolCleanup(() => { run += 1; photos = []; first = null; logo = null; });
  update();
};

export default init;
