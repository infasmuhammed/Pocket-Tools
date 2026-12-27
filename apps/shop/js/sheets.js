// Pages with labels, drawn once for the preview and once for a PDF. Sizes are in millimeters.
import { blobToBytes, canvasToBlob } from "./files.js?v=ae1e267c38";

const A4 = [210, 297];
const LETTER = [215.9, 279.4];
const grid = (name, [w, h], cols, rows, cw, ch, gapX = 0, gapY = 0, cut = false) => ({
  name, w, h, cols, rows, cw, ch, gapX, gapY, cut,
  left: (w - cols * cw - (cols - 1) * gapX) / 2,
  top: (h - rows * ch - (rows - 1) * gapY) / 2,
});
export const SHEETS = {
  "a4-cut-8": grid("A4 paper to cut, 8 on a page", A4, 2, 4, 95, 68, 0, 0, true),
  "a4-cut-18": grid("A4 paper to cut, 18 on a page", A4, 3, 6, 63, 45, 0, 0, true),
  "letter-cut-8": grid("US Letter paper to cut, 8 on a page", LETTER, 2, 4, 97, 64, 0, 0, true),
  "letter-cut-18": grid("US Letter paper to cut, 18 on a page", LETTER, 3, 6, 65, 43, 0, 0, true),
  "a4-21": grid("A4 label sheet, 21 labels of 63.5 x 38.1 mm", A4, 3, 7, 63.5, 38.1, 2.54),
  "a4-24": grid("A4 label sheet, 24 labels of 70 x 37 mm", A4, 3, 8, 70, 37),
  "a4-65": grid("A4 label sheet, 65 labels of 38.1 x 21.2 mm", A4, 5, 13, 38.1, 21.2, 2.5),
  "letter-10": grid("US Letter label sheet, 10 labels of 4 x 2 in", LETTER, 2, 5, 101.6, 50.8, 4.7625),
  "letter-30": grid("US Letter label sheet, 30 labels of 2 5/8 x 1 in", LETTER, 3, 10, 66.675, 25.4, 3.175),
  "roll-50": grid("Label printer, 50 x 25 mm", [50, 25], 1, 1, 50, 25),
  "roll-57": grid("Label printer, 57 x 32 mm (2 1/4 x 1 1/4 in)", [57, 32], 1, 1, 57, 32),
  "roll-100": grid("Label printer, 100 x 150 mm (4 x 6 in)", [100, 150], 1, 1, 100, 150),
};

// Where each label goes. start is the first label that is still free on the first sheet.
export function placeLabels(items, sheet, start = 1) {
  const pages = [];
  const perPage = sheet.cols * sheet.rows;
  items.forEach((item, i) => {
    const at = i + start - 1;
    const page = Math.floor(at / perPage);
    const [row, col] = [Math.floor((at % perPage) / sheet.cols), at % sheet.cols];
    (pages[page] ||= []).push({ item, x: sheet.left + col * (sheet.cw + sheet.gapX), y: sheet.top + row * (sheet.ch + sheet.gapY), w: sheet.cw, h: sheet.ch });
  });
  return pages;
}

const FONT = '"Helvetica Neue", Arial, "Noto Sans", system-ui, sans-serif';

// Draws in millimeters on a canvas. Bars are kept apart, so a PDF can have them as sharp shapes.
export function makePen(context, scale) {
  const bars = [];
  const font = (size, bold) => { context.font = `${bold ? "700 " : ""}${size * scale}px ${FONT}`; };
  const width = (text, size, bold) => { font(size, bold); return context.measureText(text).width / scale; };
  return {
    bars,
    width,
    // The biggest size, up to size, at which the text is no wider than max.
    fit(text, size, max, bold = false) { const wide = width(text, size, bold); return wide > max ? (size * max) / wide : size; },
    text(text, x, y, { size, bold = false, color = "#000000", align = "left", strike = false }) {
      font(size, bold);
      context.fillStyle = color;
      context.textAlign = align;
      context.textBaseline = "alphabetic";
      context.fillText(text, x * scale, y * scale);
      if (strike) {
        const wide = context.measureText(text).width / scale;
        const from = x - (align === "center" ? wide / 2 : align === "right" ? wide : 0);
        context.fillRect((from - size * 0.05) * scale, (y - size * 0.36) * scale, (wide + size * 0.1) * scale, Math.max(1, size * 0.08 * scale));
      }
    },
    // Lines of text that fit in the width. A text that needs more lines ends in three dots.
    lines(text, size, max, most, bold = false) {
      const out = [];
      let line = "";
      const add = (piece) => { if (line && width(`${line} ${piece}`, size, bold) > max) { out.push(line); line = piece; } else line = line ? `${line} ${piece}` : piece; };
      for (const word of String(text).split(/\s+/).filter(Boolean)) {
        let rest = word;
        while (width(rest, size, bold) > max && [...rest].length > 1) {
          const chars = [...rest];
          let n = chars.length - 1;
          while (n > 1 && width(chars.slice(0, n).join(""), size, bold) > max) n -= 1;
          if (line) { out.push(line); line = ""; }
          out.push(chars.slice(0, n).join(""));
          rest = chars.slice(n).join("");
        }
        add(rest);
      }
      if (line) out.push(line);
      if (out.length <= most) return out;
      const kept = out.slice(0, most);
      let last = [...kept[most - 1]];
      while (last.length && width(`${last.join("")}…`, size, bold) > max) last = last.slice(0, -1);
      kept[most - 1] = `${last.join("").trimEnd()}…`;
      return kept;
    },
    rect(x, y, w, h, color) { context.fillStyle = color; context.fillRect(x * scale, y * scale, w * scale, h * scale); },
    bar(x, y, w, h) { bars.push([x, y, w, h]); },
  };
}

// modules is a text of 1 and 0; each one is thin wide.
export function drawBars(pen, modules, x, y, thin, height) {
  for (const match of modules.matchAll(/1+/g)) pen.bar(x + match.index * thin, y, match[0].length * thin, height);
}

export function drawQr(pen, rows, x, y, size) {
  const cell = size / (rows.length + 8);
  pen.rect(x, y, size, size, "#ffffff");
  rows.forEach((row, r) => { for (const match of row.map((dark) => (dark ? 1 : 0)).join("").matchAll(/1+/g)) pen.bar(x + (match.index + 4) * cell, y + (r + 4) * cell, match[0].length * cell, cell * 1.002); });
}

// draw(pen) paints one page of w x h millimeters. With bars false they are only returned.
export function paintPage(canvas, w, h, scale, draw, bars = true) {
  canvas.width = Math.round(w * scale);
  canvas.height = Math.round(h * scale);
  const context = canvas.getContext("2d", { alpha: false });
  context.fillStyle = "#ffffff";
  context.fillRect(0, 0, canvas.width, canvas.height);
  const pen = makePen(context, scale);
  draw(pen);
  if (bars) { context.fillStyle = "#000000"; for (const [x, y, bw, bh] of pen.bars) context.fillRect(x * scale, y * scale, bw * scale, bh * scale); }
  return pen.bars;
}

export function paintLabels(pen, sheet, labels, drawLabel) {
  if (sheet.cut) for (const { x, y, w, h } of labels) for (const box of [[x, y, w, 0.1], [x, y + h, w, 0.1], [x, y, 0.1, h], [x + w, y, 0.1, h]]) pen.rect(...box, "#bbbbbb");
  labels.forEach((label) => drawLabel(pen, label));
}

const number = (value) => String(Number(value.toFixed(3)));

// pages: [{ w, h, jpeg, width, height, bars }]. The picture holds the words in any language,
// and the bars are drawn on top as shapes, so they print sharp.
export function writePdf(pages) {
  const encoder = new TextEncoder();
  const pt = 72 / 25.4;
  const chunks = [];
  const starts = [];
  let length = 0;
  const add = (part) => { const bytes = typeof part === "string" ? encoder.encode(part) : part; chunks.push(bytes); length += bytes.length; };
  const object = (id, ...parts) => { starts[id] = length; add(`${id} 0 obj\n`); parts.forEach(add); add("\nendobj\n"); };
  add("%PDF-1.4\n%\u00e2\u00e3\n");
  object(1, "<< /Type /Catalog /Pages 2 0 R /ViewerPreferences << /PrintScaling /None >> >>");
  object(2, `<< /Type /Pages /Count ${pages.length} /Kids [${pages.map((_, i) => `${3 + i * 3} 0 R`).join(" ")}] >>`);
  pages.forEach((page, i) => {
    const id = 3 + i * 3;
    const [w, h] = [page.w * pt, page.h * pt];
    const content = `q ${number(w)} 0 0 ${number(h)} 0 0 cm /P Do Q\n0 g\n${page.bars.map(([x, y, bw, bh]) => `${number(x * pt)} ${number(h - (y + bh) * pt)} ${number(bw * pt)} ${number(bh * pt)} re`).join("\n")}${page.bars.length ? "\nf" : ""}`;
    object(id, `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(w)} ${number(h)}] /Contents ${id + 1} 0 R /Resources << /XObject << /P ${id + 2} 0 R >> >> >>`);
    object(id + 1, `<< /Length ${content.length} >>\nstream\n${content}\nendstream`);
    object(id + 2, `<< /Type /XObject /Subtype /Image /Width ${page.width} /Height ${page.height} /ColorSpace /DeviceRGB /BitsPerComponent 8 /Filter /DCTDecode /Length ${page.jpeg.length} >>\nstream\n`, page.jpeg, "\nendstream");
  });
  const table = length;
  add(`xref\n0 ${starts.length}\n0000000000 65535 f \n${starts.slice(1).map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${starts.length} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`);
  const out = new Uint8Array(length);
  let at = 0;
  for (const chunk of chunks) { out.set(chunk, at); at += chunk.length; }
  return out;
}

// 300 dots per inch. draws is one function for each page.
export async function makePdf(w, h, draws, dots = 300) {
  const canvas = document.createElement("canvas");
  const pages = [];
  for (const draw of draws) {
    const bars = paintPage(canvas, w, h, dots / 25.4, draw, false);
    pages.push({ w, h, bars, width: canvas.width, height: canvas.height, jpeg: await blobToBytes(await canvasToBlob(canvas, "image/jpeg", 0.92)) });
  }
  canvas.width = canvas.height = 0;
  return new Blob([writePdf(pages)], { type: "application/pdf" });
}
