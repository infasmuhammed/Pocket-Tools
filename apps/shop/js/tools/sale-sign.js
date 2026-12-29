import { $, $all, setText, toast } from "../core.js?v=5f9741dcef";
import { canvasToBlob, downloadBlob } from "../files.js?v=ae1e267c38";
import { makeQr } from "../qr.js?v=537f0b03be";
import { drawQr, makePdf, paintPage } from "../sheets.js?v=78a4dcd8b7";

export const SIZES = { a4: [210, 297], letter: [215.9, 279.4], a5: [148, 210], square: [200, 200] };
export const LOOKS = { white: ["#ffffff", "#000000", "#c81e1e"], red: ["#c81e1e", "#ffffff", "#ffffff"], yellow: ["#ffd400", "#000000", "#000000"], black: ["#111111", "#ffffff", "#ffd400"], green: ["#0f6b3a", "#ffffff", "#ffffff"] };

export function drawSign(pen, w, h, { title, price, old, small, look, qr }) {
  const [paper, ink, strong] = LOOKS[look];
  const pad = Math.min(w, h) * 0.07;
  const max = w - pad * 2;
  pen.rect(0, 0, w, h, paper);
  // A sideways sign has the QR code beside the words, and an upright one has it below them.
  const beside = Boolean(qr) && w > h;
  const side = qr ? Math.min(w, h) * (beside ? 0.4 : 0.27) : 0;
  const column = beside ? max - side - pad : max;
  const middle = pad + column / 2;
  const smallSize = Math.min(w, h) * 0.05;
  const smalls = small ? pen.lines(small, smallSize, qr && !beside ? max - side - pad / 2 : column, 4) : [];
  const foot = Math.max(beside ? 0 : side, smalls.length * smallSize * 1.25);
  if (qr) drawQr(pen, qr, w - pad - side, beside ? (h - side) / 2 : h - pad - side, side);
  const left = qr && !beside;
  smalls.forEach((line, i) => pen.text(line, left ? pad : middle, h - pad - (smalls.length - 1 - i) * smallSize * 1.25 - smallSize * 0.2, { size: smallSize, color: ink, align: left ? "left" : "center" }));
  const bottom = h - pad - (foot ? foot + pad * 0.5 : 0);
  const room = bottom - pad;
  let top = pad;
  if (title) {
    const share = price ? 0.4 : 1;
    let size = Math.min(room * share, w * 0.3);
    let lines = pen.lines(title, size, column, 9, true);
    const longest = () => Math.max(...title.split(/\s+/).map((word) => pen.width(word, size, true)));
    while (size > 3 && (lines.length * size * 1.08 > room * share || longest() > column || lines.length > 5)) { size *= 0.94; lines = pen.lines(title, size, column, 9, true); }
    const from = price ? top : top + (room - lines.length * size * 1.08) / 2;
    lines.forEach((line, i) => pen.text(line, middle, from + size * (0.88 + i * 1.08), { size, bold: true, color: ink, align: "center" }));
    top = from + lines.length * size * 1.08;
  }
  if (price) {
    const space = bottom - top;
    const oldSize = old ? pen.fit(old, space * 0.2, column) : 0;
    const size = pen.fit(price, (space - oldSize * 1.3) * 0.95, column, true);
    const from = top + (space - oldSize * 1.3 - size) / 2;
    if (old) pen.text(old, middle, from + oldSize, { size: oldSize, color: ink, align: "center", strike: true });
    pen.text(price, middle, from + oldSize * 1.3 + size * 0.86, { size, bold: true, color: strong, align: "center" });
  }
}

const init = (root) => {
  let sign = null;
  const update = () => {
    const value = (id) => $(`#sg-${id}`, root).value.trim();
    const [a, b] = SIZES[value("size")];
    const [w, h] = value("way") === "wide" ? [b, a] : [a, b];
    let qr = null;
    let problem = "";
    if (value("link")) try { qr = makeQr(value("link")); } catch (error) { problem = error.message; }
    const options = { title: value("title"), price: value("price"), old: value("old"), small: value("small"), look: value("look"), qr };
    const empty = !options.title && !options.price;
    sign = empty ? null : { w, h, draw: (pen) => drawSign(pen, w, h, options) };
    const canvas = $("#sg-preview", root);
    canvas.hidden = empty;
    if (sign) paintPage(canvas, w, h, 900 / Math.max(w, h), sign.draw);
    $("#sg-pdf", root).disabled = $("#sg-png", root).disabled = empty;
    setText("#sg-note", empty ? "Type a title or a price to start." : problem || (qr && !/^(https?:|tel:|mailto:|sms:)/i.test(value("link")) ? "The QR code holds only this text. For a web page, start with https://." : ""), root);
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#sg-pdf", root).addEventListener("click", async () => {
    try { downloadBlob("sale-sign.pdf", await makePdf(sign.w, sign.h, [sign.draw])); toast("PDF saved"); } catch (error) { toast(error.message, "error"); }
  });
  $("#sg-png", root).addEventListener("click", async () => {
    const canvas = document.createElement("canvas");
    paintPage(canvas, sign.w, sign.h, 2160 / Math.max(sign.w, sign.h), sign.draw);
    try { downloadBlob("sale-sign.png", await canvasToBlob(canvas)); toast("Picture saved"); } catch (error) { toast(error.message, "error"); }
  });
  update();
};

export default init;
