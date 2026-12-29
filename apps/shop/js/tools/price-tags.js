import { $, $all, setText, toast } from "../core.js?v=5f9741dcef";
import { downloadBlob } from "../files.js?v=ae1e267c38";
import { readTable } from "../money.js?v=b48b3501b3";
import { load, readNumber, save, words } from "../saved.js?v=c435a4ed1f";
import { SHEETS, makePdf, paintLabels, paintPage, placeLabels } from "../sheets.js?v=78a4dcd8b7";

const KEY = "pt-shop-tags";
const MAX = 1000;

export const readTags = (text) => readTable(text, 4).map(([name, price, old, small]) => ({ name, price, old, small }));

// Name on top, the price as big as fits, and the small text at the bottom.
export function drawTag(pen, { item, x, y, w, h }, { color = "#000000", align = "center" } = {}) {
  const pad = Math.min(4, h * 0.09, w * 0.06);
  const max = w - pad * 2;
  const at = align === "center" ? x + w / 2 : x + pad;
  const tall = h - pad * 2;
  const nameSize = Math.min(tall * 0.17, 8);
  const smallSize = Math.min(tall * 0.12, 5);
  const names = item.name ? pen.lines(item.name, nameSize, max, 2, true) : [];
  names.forEach((line, i) => pen.text(line, at, y + pad + nameSize * (0.85 + i * 1.12), { size: nameSize, bold: true, align }));
  const small = item.small ? pen.lines(item.small, smallSize, max, 1) : [];
  if (small.length) pen.text(small[0], at, y + h - pad - smallSize * 0.2, { size: smallSize, align, color: "#333333" });
  const top = y + pad + names.length * nameSize * 1.12;
  const bottom = y + h - pad - (small.length ? smallSize * 1.25 : 0);
  const oldSize = item.old ? (bottom - top) * 0.24 : 0;
  if (item.old) pen.text(item.old, at, top + oldSize * 0.95, { size: pen.fit(item.old, oldSize, max), align, strike: true, color: "#444444" });
  if (item.price) {
    const room = bottom - top - oldSize;
    const size = pen.fit(item.price, room * 1.02, max, true);
    pen.text(item.price, at, top + oldSize + room / 2 + size * 0.36, { size, bold: true, align, color: item.old ? color : "#000000" });
  }
}

const init = (root) => {
  const old = load(KEY) || {};
  $("#pt-sheet", root).replaceChildren(...Object.entries(SHEETS).map(([id, sheet]) => new Option(sheet.name, id)));
  $("#pt-sheet", root).value = old.sheet in SHEETS ? old.sheet : "a4-cut-18";
  if (typeof old.text === "string") $("#pt-text", root).value = words(old.text, 60000);
  let pages = [];

  const update = () => {
    const id = $("#pt-sheet", root).value;
    const sheet = SHEETS[id];
    const [copies, start] = [readNumber($("#pt-copies", root).value), readNumber($("#pt-start", root).value)];
    const single = sheet.cols * sheet.rows === 1;
    $("#pt-start-box", root).hidden = single;
    const good = Number.isInteger(copies) && copies >= 1 && copies <= 200;
    const free = single || (Number.isInteger(start) && start >= 1 && start <= sheet.cols * sheet.rows);
    const tags = readTags($("#pt-text", root).value);
    const items = good ? tags.flatMap((tag) => new Array(copies).fill(tag)) : [];
    pages = free ? placeLabels(items.slice(0, MAX), sheet, single ? 1 : start) : [];
    const look = { color: $("#pt-color", root).value, align: $("#pt-align", root).value };
    pages.draw = pages.map((labels) => (pen) => paintLabels(pen, sheet, labels, (p, label) => drawTag(p, label, look)));
    pages.sheet = sheet;
    const canvas = $("#pt-preview", root);
    canvas.hidden = !pages.length;
    if (pages.length) paintPage(canvas, sheet.w, sheet.h, 1000 / Math.max(sheet.w, sheet.h), pages.draw[0]);
    $("#pt-download", root).disabled = !pages.length;
    setText("#pt-note", !tags.length ? "Type a product to start." : !good ? "Type a number of copies from 1 to 200." : !free ? `Type a label number from 1 to ${sheet.cols * sheet.rows}.` : `${Math.min(items.length, MAX)} tag${items.length === 1 ? "" : "s"} on ${pages.length} page${pages.length === 1 ? "" : "s"}.${items.length > MAX ? ` The limit is ${MAX}, so ${items.length - MAX} are left out.` : ""}`, root);
    save(KEY, { sheet: id, text: $("#pt-text", root).value });
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#pt-download", root).addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      downloadBlob("price-tags.pdf", await makePdf(pages.sheet.w, pages.sheet.h, pages.draw));
      toast("PDF saved");
    } catch (error) { toast(error.message, "error"); }
    button.disabled = !pages.length;
  });
  update();
};

export default init;
