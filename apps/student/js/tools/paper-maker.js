import { $, $all, setText, toast } from "../core.js?v=c0e03c4342";
import { downloadBlob } from "../files.js?v=19744a7bb2";
import { readNumber } from "../saved.js?v=2c6fabfb91";

// Sizes in millimeters, upright.
export const SIZES = { a4: [210, 297], letter: [215.9, 279.4], a5: [148, 210], legal: [215.9, 355.6] };
export const INKS = { gray: [0.68, 0.68, 0.68], blue: [0.55, 0.72, 0.9], dark: [0.35, 0.35, 0.35] };
const RED = [0.93, 0.55, 0.55];

// Everything on the page, in millimeters from the top left: lines, dots and small words.
export function drawPage({ kind, size, wide = false, gap = 7, margin = false, header = false, ink = "gray" }) {
  const [w, h] = wide ? [...SIZES[size]].reverse() : SIZES[size];
  const color = INKS[ink];
  const page = { w, h, lines: [], dots: [], words: [] };
  const line = (x1, y1, x2, y2, width = 0.2, tint = color, dash = false) => page.lines.push({ x1, y1, x2, y2, width, tint, dash });
  const edge = 10;
  const top = header ? 24 : edge;
  const [right, bottom] = [w - edge, h - edge];
  if (header) {
    page.words.push({ x: edge, y: 16, text: "Name" }, { x: w * 0.62, y: 16, text: "Date" });
    line(edge + 12, 16.5, w * 0.62 - 6, 16.5);
    line(w * 0.62 + 10, 16.5, right, 16.5);
  }
  const rows = (from, to, left = edge, end = right) => { for (let y = from + gap; y <= to + 0.001; y += gap) line(left, y, end, y); };

  if (kind === "lined") rows(top, bottom);
  if (kind === "grid" || kind === "dotted") {
    const [columns, count] = [Math.floor((right - edge) / gap + 0.001), Math.floor((bottom - top) / gap + 0.001)];
    const x0 = (w - columns * gap) / 2;
    if (kind === "dotted") for (let r = 0; r <= count; r += 1) for (let c = 0; c <= columns; c += 1) page.dots.push({ x: x0 + c * gap, y: top + r * gap });
    else {
      for (let r = 0; r <= count; r += 1) line(x0, top + r * gap, x0 + columns * gap, top + r * gap);
      for (let c = 0; c <= columns; c += 1) line(x0 + c * gap, top, x0 + c * gap, top + count * gap);
    }
  }
  if (kind === "cornell") {
    const cue = edge + (right - edge) * 0.3;
    const summary = bottom - (bottom - top) * 0.2;
    line(edge, top, right, top, 0.4);
    line(cue, top, cue, summary, 0.4);
    line(edge, summary, right, summary, 0.4);
    page.words.push({ x: edge + 1, y: top + 5, text: "Questions" }, { x: cue + 2, y: top + 5, text: "Notes" }, { x: edge + 1, y: summary + 5, text: "Summary" });
    rows(top + 4, summary - 1, cue + 2);
    rows(summary + 4, bottom);
  }
  if (kind === "writing") {
    // Three lines for each row: top, dashed middle and the line letters stand on.
    for (let y = top; y + gap * 2 <= bottom + 0.001; y += gap * 3) {
      line(edge, y, right, y);
      line(edge, y + gap, right, y + gap, 0.2, color, true);
      line(edge, y + gap * 2, right, y + gap * 2, 0.4);
    }
  }
  if (kind === "music") {
    const space = gap / 4;
    for (let y = top; y + gap <= bottom + 0.001; y += gap * 2.5) for (let i = 0; i < 5; i += 1) line(edge, y + i * space, right, y + i * space);
  }
  if (margin && (kind === "lined" || kind === "grid" || kind === "dotted")) line(edge + 20, header ? top : 0, edge + 20, h, 0.3, RED);
  return page;
}

const number = (value) => String(Number(value.toFixed(3)));

// A small PDF with real lines, so it prints sharp at any size. One drawing is shared by all pages.
export function writePdf(page, count = 1) {
  const pt = 72 / 25.4;
  const [w, h] = [page.w * pt, page.h * pt];
  const x = (value) => number(value * pt);
  const y = (value) => number(h - value * pt);
  const parts = [];
  for (const line of page.lines) parts.push(`${line.tint.map(number).join(" ")} RG ${number(line.width * pt)} w ${line.dash ? "[4 4]" : "[]"} 0 d ${x(line.x1)} ${y(line.y1)} m ${x(line.x2)} ${y(line.y2)} l S`);
  if (page.dots.length) {
    parts.push(`${page.tint.map(number).join(" ")} RG 1.3 w 1 J [] 0 d`);
    for (const dot of page.dots) parts.push(`${x(dot.x)} ${y(dot.y)} m ${x(dot.x)} ${y(dot.y)} l S`);
  }
  for (const word of page.words) parts.push(`BT 0.45 0.45 0.45 rg /F1 9 Tf ${x(word.x)} ${y(word.y)} Td (${word.text}) Tj ET`);
  const drawing = parts.join("\n");
  const objects = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    `<< /Type /Pages /Count ${count} /Kids [${Array.from({ length: count }, (_, i) => `${i + 5} 0 R`).join(" ")}] >>`,
    `<< /Length ${drawing.length} >>\nstream\n${drawing}\nendstream`,
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    ...Array.from({ length: count }, () => `<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${number(w)} ${number(h)}] /Contents 3 0 R /Resources << /Font << /F1 4 0 R >> >> >>`),
  ];
  let text = "%PDF-1.4\n";
  const starts = objects.map((object, i) => { const at = text.length; text += `${i + 1} 0 obj\n${object}\nendobj\n`; return at; });
  const table = text.length;
  text += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n${starts.map((at) => `${String(at).padStart(10, "0")} 00000 n \n`).join("")}trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${table}\n%%EOF\n`;
  return new TextEncoder().encode(text);
}

const css = (tint) => `rgb(${tint.map((part) => Math.round(part * 255)).join(",")})`;
export function drawSvg(page) {
  const lines = page.lines.map((line) => `<line x1="${number(line.x1)}" y1="${number(line.y1)}" x2="${number(line.x2)}" y2="${number(line.y2)}" stroke="${css(line.tint)}" stroke-width="${line.width}"${line.dash ? ' stroke-dasharray="1.4 1.4"' : ""}/>`).join("");
  const dots = page.dots.map((dot) => `<circle cx="${number(dot.x)}" cy="${number(dot.y)}" r="0.23" fill="${css(page.tint)}"/>`).join("");
  const text = page.words.map((word) => `<text x="${number(word.x)}" y="${number(word.y)}" font-size="3.2" font-family="Helvetica, Arial, sans-serif" fill="#737373">${word.text}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${page.w} ${page.h}" role="img" aria-label="Preview of the page"><rect width="100%" height="100%" fill="#ffffff"/>${lines}${dots}${text}</svg>`;
}

const GAPS = { lined: 7, grid: 5, dotted: 5, cornell: 7, writing: 6, music: 8 };

const init = (root) => {
  const value = (id) => $(`#pm-${id}`, root).value;
  const settings = () => ({ kind: value("kind"), size: value("size"), wide: value("way") === "wide", gap: Number(value("gap")), margin: $("#pm-margin", root).checked, header: $("#pm-header", root).checked, ink: value("ink") });
  const page = () => { const options = settings(); return { ...drawPage(options), tint: INKS[options.ink] }; };
  const pages = () => { const count = readNumber(value("pages")); return Number.isInteger(count) && count >= 1 && count <= 200 ? count : null; };

  const update = () => {
    const { kind, gap } = settings();
    $("#pm-margin-box", root).hidden = !["lined", "grid", "dotted"].includes(kind);
    setText("#pm-gap-name", `${gap} mm`, root);
    $("#pm-preview", root).innerHTML = drawSvg(page());
    $("#pm-download", root).disabled = pages() === null;
    setText("#pm-note", pages() === null ? "Type a number of pages from 1 to 200." : "", root);
  };
  $("#pm-kind", root).addEventListener("input", () => { $("#pm-gap", root).value = GAPS[value("kind")]; update(); });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#pm-download", root).addEventListener("click", () => {
    downloadBlob(`${value("kind")}-paper-${value("size")}.pdf`, new Blob([writePdf(page(), pages())], { type: "application/pdf" }));
    toast("PDF saved");
  });
  update();
};

export default init;
