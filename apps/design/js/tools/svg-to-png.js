import {
  $,
  $all,
  escapeHtml,
  fileTooLarge,
  formatBytes,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=8424b6681e";
import { blobToBytes, canvasToBlob, downloadBlob, makeZip, uniqueName } from "../files.js?v=34f7edf2f8";

const MAX_SIDE = 8192;
const MAX_PIXELS = 16777216; // Safari's limit
const MAX_FILES = 50;
const UNITS = { "": 1, px: 1, pt: 4 / 3, pc: 16, in: 96, cm: 96 / 2.54, mm: 96 / 25.4, q: 96 / 101.6, em: 16, rem: 16 };

export function lengthToPx(value) {
  const match = /^\s*(\d*\.?\d+(?:e[+-]?\d+)?)\s*([a-z%]*)\s*$/i.exec(value || "");
  const unit = match && UNITS[match[2].toLowerCase()];
  const px = unit ? Number(match[1]) * unit : 0;
  return px > 0 && Number.isFinite(px) ? px : 0;
}

// The size an SVG asks for, from its width, height and viewBox.
export function naturalSize({ width, height, viewBox }) {
  const box = String(viewBox || "").trim().split(/[\s,]+/).map(Number);
  const [bw, bh] = box.length === 4 && box[2] > 0 && box[3] > 0 ? [box[2], box[3]] : [0, 0];
  let [w, h] = [lengthToPx(width), lengthToPx(height)];
  if (w && !h) h = bw ? (w * bh) / bw : 150;
  else if (h && !w) w = bh ? (h * bw) / bh : 300;
  else if (!w && !h) [w, h] = bw ? [bw, bh] : [300, 150];
  return { width: w, height: h };
}

// mode: "1", "2", "3", "4" (times), "width" or "height" with a number of pixels.
export function outputSize(natural, mode, pixels) {
  let scale = mode === "width" ? pixels / natural.width : mode === "height" ? pixels / natural.height : Number(mode) || 1;
  const wanted = scale;
  scale = Math.min(scale, MAX_SIDE / natural.width, MAX_SIDE / natural.height, Math.sqrt(MAX_PIXELS / (natural.width * natural.height)));
  return {
    width: Math.max(1, Math.floor(natural.width * scale + 1e-6)),
    height: Math.max(1, Math.floor(natural.height * scale + 1e-6)),
    limited: scale < wanted,
  };
}

// Reads the code, and gives back code that draws at the size asked for.
export function readSvg(text) {
  const start = String(text || "").replace(/^\uFEFF/, "").trim();
  let doc = new DOMParser().parseFromString(start, "image/svg+xml");
  let svg = doc.documentElement;
  if (doc.querySelector("parsererror")) {
    // Code copied from a web page is often not valid XML. The browser's HTML reader is more forgiving.
    svg = /<svg[\s>]/i.test(start) ? new DOMParser().parseFromString(start, "text/html").querySelector("svg") : null;
    if (!svg) throw new Error("This is not SVG code.");
    doc = null;
  } else if (svg.localName !== "svg") throw new Error("This is not SVG code.");
  // Without this name, the picture stays empty.
  if (doc && svg.namespaceURI !== "http://www.w3.org/2000/svg") {
    svg = new DOMParser().parseFromString(start, "text/html").querySelector("svg");
    if (!svg) throw new Error("This is not SVG code.");
  }
  const natural = naturalSize({ width: svg.getAttribute("width"), height: svg.getAttribute("height"), viewBox: svg.getAttribute("viewBox") });
  const outside = [...svg.querySelectorAll("image,use,feImage")].some((element) => /^(https?:)?\/\//i.test((element.getAttribute("href") || element.getAttribute("xlink:href") || "").trim()))
    || /@import|url\(\s*["']?(https?:)?\/\//i.test([...svg.querySelectorAll("style")].map((style) => style.textContent).join(" "));
  const hasText = Boolean(svg.querySelector("text"));
  const code = ({ width, height }) => {
    const copy = svg.cloneNode(true);
    if (!copy.getAttribute("viewBox")) copy.setAttribute("viewBox", `0 0 ${natural.width} ${natural.height}`);
    copy.setAttribute("width", width);
    copy.setAttribute("height", height);
    copy.style?.removeProperty("width");
    copy.style?.removeProperty("height");
    return new XMLSerializer().serializeToString(copy);
  };
  return { natural, outside, hasText, code };
}

// A picture drawn from SVG cannot run scripts or load anything from the internet.
function loadImage(code) {
  return new Promise((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error("The browser could not draw this SVG."));
    image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(code)}`;
  });
}

const init = (root) => {
  let files = []; // { name, svg } or { name, error }
  let made = [];
  let run = 0;
  let timer = 0;
  let urls = [];

  const forget = () => { urls.forEach((url) => URL.revokeObjectURL(url)); urls = []; };

  const draw = async () => {
    run += 1;
    const mine = run;
    const mode = $("#sv-size", root).value;
    const exact = mode === "width" || mode === "height";
    $("#sv-pixels-field", root).hidden = !exact;
    const jpg = $("#sv-type", root).value === "jpg";
    const clear = $("#sv-clear", root);
    clear.disabled = jpg;
    $("#sv-back", root).disabled = !jpg && clear.checked;
    const pixels = Math.min(MAX_SIDE, Math.max(1, Math.round(Number($("#sv-pixels", root).value) || 512)));
    const back = jpg || !clear.checked ? $("#sv-back", root).value : "";
    made = [];
    $("#sv-download", root).disabled = true;
    if (!files.length) { forget(); $("#sv-list", root).replaceChildren(); setText("#sv-status", "Choose SVG files or paste SVG code.", root); return; }
    setText("#sv-status", "Working...", root);
    const items = [];
    const results = [];
    const fresh = [];
    const used = new Set();
    for (const file of files) {
      let html;
      try {
        if (file.error) throw new Error(file.error);
        const size = outputSize(file.svg.natural, mode, pixels);
        const image = await loadImage(file.svg.code(size));
        const canvas = document.createElement("canvas");
        [canvas.width, canvas.height] = [size.width, size.height];
        const context = canvas.getContext("2d");
        if (back) { context.fillStyle = back; context.fillRect(0, 0, size.width, size.height); }
        context.drawImage(image, 0, 0, size.width, size.height);
        const blob = await canvasToBlob(canvas, jpg ? "image/jpeg" : "image/png");
        canvas.width = 0;
        if (mine !== run) { fresh.forEach((url) => URL.revokeObjectURL(url)); return; }
        const url = URL.createObjectURL(blob);
        fresh.push(url);
        const name = uniqueName(`${file.name.replace(/\.svg$/i, "") || "picture"}.${jpg ? "jpg" : "png"}`, used);
        results.push({ name, blob });
        const notes = [
          size.limited && "Made smaller, because browsers cannot make bigger pictures.",
          file.svg.outside && "It uses files from the internet, which are left out.",
          file.svg.hasText && "It has text. A font that is not on this device looks different.",
        ].filter(Boolean);
        html = `<img src="${url}" alt="${escapeHtml(name)}"><strong>${escapeHtml(name)}</strong><span>${size.width} x ${size.height} pixels, ${formatBytes(blob.size)}</span>${notes.map((note) => `<span class="muted small">${escapeHtml(note)}</span>`).join("")}`;
      } catch (error) {
        const reason = error.name === "SecurityError" ? "This browser does not allow this SVG to be saved, because it has web page parts inside." : error.message;
        html = `<strong>${escapeHtml(file.name)}</strong><span>${escapeHtml(reason)}</span>`;
      }
      if (mine !== run) { fresh.forEach((url) => URL.revokeObjectURL(url)); return; }
      items.push(`<li>${html}</li>`);
    }
    forget();
    urls = fresh;
    made = results;
    $("#sv-list", root).innerHTML = items.join("");
    $("#sv-download", root).disabled = !made.length;
    setText("#sv-download", made.length > 1 ? "Download all as ZIP" : "Download", root);
    const failed = files.length - made.length;
    setText("#sv-status", [made.length && `${made.length} picture${made.length === 1 ? "" : "s"} ready.`, failed && `${failed} could not be made.`].filter(Boolean).join(" "), root);
  };
  const later = () => { clearTimeout(timer); timer = setTimeout(draw, 200); };

  const read = (name, text) => {
    try { return { name, svg: readSvg(text) }; } catch (error) { return { name, error: error.message }; }
  };

  $("#sv-file", root).addEventListener("change", async (event) => {
    const chosen = [...(event.target.files || [])];
    if (!chosen.length) return;
    if (chosen.length > MAX_FILES) toast(`Only the first ${MAX_FILES} files are used.`, "error");
    const next = [];
    for (const file of chosen.slice(0, MAX_FILES)) {
      const tooBig = fileTooLarge(file, 20);
      next.push(tooBig ? { name: file.name, error: tooBig } : read(file.name, await file.text()));
    }
    if (!root.isConnected) return;
    files = next;
    $("#sv-code", root).value = "";
    draw();
  });
  $("#sv-code", root).addEventListener("input", (event) => {
    const text = event.target.value.trim();
    $("#sv-file", root).value = "";
    files = text ? [read("picture.svg", text)] : [];
    later();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", later));
  $("#sv-download", root).addEventListener("click", async () => {
    if (!made.length) return;
    if (made.length === 1) { downloadBlob(made[0].name, made[0].blob); return; }
    const zip = makeZip(await Promise.all(made.map(async ({ name, blob }) => ({ name, bytes: await blobToBytes(blob) }))));
    downloadBlob("pictures.zip", new Blob([zip], { type: "application/zip" }));
  });
  registerToolCleanup(() => { run += 1; clearTimeout(timer); forget(); });
  draw();
};

export default init;
