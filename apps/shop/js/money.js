// Reading and writing amounts and lists the way people type them in different countries.
import { parseCsv } from "./core.js?v=5f9741dcef";

const decimalSign = (locale) => {
  try { return new Intl.NumberFormat(locale).formatToParts(1.5).find((part) => part.type === "decimal").value; } catch { return "."; }
};

// 1,234.50 and 1.234,50 and 1 234,50 are the same amount. In 1,500 or 1.500 the sign
// can mean two things, so the number style of the browser decides. null when it is no number.
export function readAmount(value, locale) {
  const text = String(value ?? "").replace(/[\s'’\u00a0\u202f]/g, "").replace(/^\p{Sc}|\p{Sc}$/gu, "");
  if (!/^-?\d*[\d.,]*\d$|^-?\d+[.,]$/.test(text)) return null;
  const marks = [...new Set(text.match(/[.,]/g) || [])];
  let point = "";
  if (marks.length === 2) point = text.lastIndexOf(",") > text.lastIndexOf(".") ? "," : ".";
  else if (marks.length === 1) {
    const [head, ...rest] = text.replace("-", "").split(marks[0]);
    const groups = rest.every((part) => part.length === 3) && head.length <= 3 && head !== "" && !/^0/.test(head);
    if (rest.length > 1) { if (!groups) return null; } else if (!groups || marks[0] === decimalSign(locale)) point = marks[0];
  }
  const [whole, part = "", extra] = point ? text.split(point) : [text];
  if (extra !== undefined || /[.,]/.test(part)) return null;
  const other = point === "," ? "." : ",";
  const pieces = whole.replace("-", "").split(point ? other : /[.,]/);
  if (pieces.length > 1 && (pieces.slice(1).some((piece) => piece.length !== 3) || pieces[0].length > 3 || !pieces[0])) return null;
  return Number(`${text.startsWith("-") ? "-" : ""}${pieces.join("") || "0"}.${part || "0"}`);
}

// Half a cent goes up. The tiny addition undoes errors such as 1.005 being stored as 1.00499.
export const cents = (value) => (Math.sign(value) * Math.round(Math.abs(value) * 100 + 1e-7)) / 100 || 0;

export const money = (value, locale) => new Intl.NumberFormat(locale, { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(cents(value));
export const percent = (value, locale) => `${new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value)}%`;
export const count = (value, locale) => new Intl.NumberFormat(locale, { maximumFractionDigits: 2 }).format(value);

// One thing per line, with its parts between tabs, semicolons or commas.
export function readTable(text, columns) {
  const clean = String(text || "").replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const separator = clean.includes("\t") ? "\t" : clean.includes(";") ? ";" : ",";
  const quoted = (clean.match(/"/g) || []).length % 2 === 0 && new RegExp(`(^|\\n|${separator})\\s*"`).test(clean);
  const rows = quoted ? parseCsv(clean, separator) : clean.split("\n").map((line) => line.split(separator));
  return rows.map((row) => Array.from({ length: columns }, (_, i) => String(row[i] ?? "").trim())).filter((row) => row.some(Boolean));
}
