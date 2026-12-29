import { $, $all, setText, toast } from "../core.js?v=5f9741dcef";
import { KINDS, encode } from "../barcode.js?v=8ab618f751";
import { canvasToBlob, downloadBlob } from "../files.js?v=ae1e267c38";
import { readTable } from "../money.js?v=b48b3501b3";
import { load, readNumber, save, words } from "../saved.js?v=c435a4ed1f";
import { SHEETS, drawBars, makePdf, paintLabels, paintPage, placeLabels } from "../sheets.js?v=78a4dcd8b7";

const KEY = "pt-shop-barcodes";
const MAX = 1000;

export function readCodes(text, kind) {
  const good = [];
  const bad = [];
  for (const [code, name, price] of readTable(text, 3)) {
    try { good.push({ ...encode(kind, code), name, price }); } catch (error) { bad.push(`${code || name}: ${error.message}`); }
  }
  return { good, bad };
}

// 1 on usual labels, up to 2 on a big one. GS1 allows EAN and UPC at up to twice the usual size.
const growth = (h) => Math.min(2, Math.max(1, h / 50));

// The width of a thin bar in millimeters: 0.33 is the usual size for shops, less on a small label.
export const thinBar = (item, kind, w, h = 0) => Math.min(0.33 * growth(h), (w - 1) / (item.modules.length + KINDS[kind].quiet[0] + KINDS[kind].quiet[1]));

// Name and price in one line, the bars, and the code. All three stay together in the middle.
export function drawCode(pen, { item, x, y, w, h }, kind) {
  const grow = growth(h);
  const pad = Math.min(2.5 * grow, h * 0.07);
  const textSize = Math.min(3.4 * grow, h * 0.12);
  const thin = thinBar(item, kind, w, h);
  const [left, right] = KINDS[kind].quiet;
  const wide = item.modules.length * thin;
  const from = x + (w - wide - (left + right) * thin) / 2 + left * thin;
  const size = textSize * 1.05;
  const head = item.name || item.price ? size * 1.35 : 0;
  const foot = textSize * 1.1;
  const height = Math.min((kind === "code128" ? 25 : 22.85) * grow, h - pad * 2 - head - foot);
  const top = y + (h - head - height - foot) / 2;
  if (item.price) pen.text(item.price, item.name ? x + w - pad : x + w / 2, top + size * 0.8, { size: pen.fit(item.price, size, w - pad * 2, true), bold: true, align: item.name ? "right" : "center" });
  if (item.name) {
    const priceWide = item.price ? pen.width(item.price, size, true) + 2 : 0;
    pen.text(pen.lines(item.name, size, Math.max(5, w - pad * 2 - priceWide), 1)[0], item.price ? x + pad : x + w / 2, top + size * 0.8, { size, align: item.price ? "left" : "center" });
  }
  drawBars(pen, item.modules, from, top + head, thin, height);
  pen.text(item.text, from + wide / 2, top + head + height + textSize * 0.95, { size: pen.fit(item.text, textSize, w - pad * 2), align: "center" });
}

const init = (root) => {
  const old = load(KEY) || {};
  $("#bc-sheet", root).replaceChildren(...Object.entries(SHEETS).map(([id, sheet]) => new Option(sheet.name, id)));
  $("#bc-sheet", root).value = old.sheet in SHEETS ? old.sheet : "a4-21";
  if (old.kind in KINDS) $("#bc-kind", root).value = old.kind;
  if (typeof old.text === "string") $("#bc-text", root).value = words(old.text, 60000);
  let pages = [];
  let first = null;

  const update = () => {
    const kind = $("#bc-kind", root).value;
    const id = $("#bc-sheet", root).value;
    const sheet = SHEETS[id];
    const [copies, start] = [readNumber($("#bc-copies", root).value), readNumber($("#bc-start", root).value)];
    const single = sheet.cols * sheet.rows === 1;
    $("#bc-start-box", root).hidden = single;
    const enough = Number.isInteger(copies) && copies >= 1 && copies <= 500;
    const free = single || (Number.isInteger(start) && start >= 1 && start <= sheet.cols * sheet.rows);
    const { good, bad } = readCodes($("#bc-text", root).value, kind);
    const items = enough ? good.flatMap((item) => new Array(copies).fill(item)) : [];
    pages = free ? placeLabels(items.slice(0, MAX), sheet, single ? 1 : start) : [];
    pages.draw = pages.map((labels) => (pen) => paintLabels(pen, sheet, labels, (p, label) => drawCode(p, label, kind)));
    pages.sheet = sheet;
    first = good.length ? { item: good[0], kind } : null;
    const canvas = $("#bc-preview", root);
    canvas.hidden = !pages.length;
    if (pages.length) paintPage(canvas, sheet.w, sheet.h, 1400 / Math.max(sheet.w, sheet.h), pages.draw[0]);
    $("#bc-download", root).disabled = !pages.length;
    $("#bc-png", root).disabled = !first;
    const thin = good.some((item) => thinBar(item, kind, sheet.cw, sheet.ch) < KINDS[kind].thinnest);
    setText("#bc-note", [
      !good.length && !bad.length && "Type a code to start.",
      bad.length && `Left out: ${bad.slice(0, 3).join(" ")}${bad.length > 3 ? ` And ${bad.length - 3} more.` : ""}`,
      !enough && "Type a number of copies from 1 to 500.",
      !free && `Type a label number from 1 to ${sheet.cols * sheet.rows}.`,
      pages.length > 0 && `${Math.min(items.length, MAX)} label${items.length === 1 ? "" : "s"} on ${pages.length} page${pages.length === 1 ? "" : "s"}.`,
      items.length > MAX && `The limit is ${MAX}, so ${items.length - MAX} are left out.`,
      thin && "The bars are very thin on this label, so a scanner may not read them. Choose a wider label or a shorter code.",
    ].filter(Boolean).join(" "), root);
    save(KEY, { sheet: id, kind, text: $("#bc-text", root).value });
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#bc-download", root).addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      downloadBlob("barcode-labels.pdf", await makePdf(pages.sheet.w, pages.sheet.h, pages.draw));
      toast("PDF saved");
    } catch (error) { toast(error.message, "error"); }
    button.disabled = !pages.length;
  });
  $("#bc-png", root).addEventListener("click", async () => {
    const { item, kind } = first;
    const [w, h] = [(item.modules.length + KINDS[kind].quiet[0] + KINDS[kind].quiet[1]) * 0.33 + 1, 34];
    const canvas = document.createElement("canvas");
    // 4 whole dots for each thin bar, so no bar has a soft edge.
    paintPage(canvas, w, h, 4 / 0.33, (pen) => drawCode(pen, { item, x: 0, y: 0, w, h }, kind));
    downloadBlob(`barcode-${item.code.replace(/[^\w-]+/g, "-")}.png`, await canvasToBlob(canvas));
    toast("Picture saved");
  });
  update();
};

export default init;
