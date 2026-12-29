// What the tools in this app share on screen: reading files, showing what was
// found in them, and handing files from one tool to the next.
import { escapeHtml, fileTooLarge, formatBytes } from "./core.js?v=90146c2031";
import { GROUPS, MetadataError, TYPES, scan } from "./metadata.js?v=2834444a90";

// Left out: parts the file needs, and things that are only pointed out.
export const personal = (items) => items.filter((item) => !["display", "review"].includes(item.group));
export const count = (number, word) => `${number} ${word}${number === 1 ? "" : "s"}`;
export const about = (type, size) => `${TYPES[type].label} · ${formatBytes(size)}`;

export function findingsHtml(items) {
  return GROUPS.map((group) => {
    const rows = items.filter((item) => item.group === group.id);
    if (!rows.length) return "";
    return `<section class="cl-group"><h4>${escapeHtml(group.label)}</h4><dl>${rows.map((item) => `<div><dt>${escapeHtml(item.label)}</dt><dd>${escapeHtml(item.value)}</dd></div>`).join("")}</dl></section>`;
  }).join("");
}

export function findingsText(name, items) {
  const lines = [name];
  for (const group of GROUPS) {
    const rows = items.filter((item) => item.group === group.id);
    if (rows.length) lines.push("", group.label, ...rows.map((item) => `  ${item.label}: ${item.value}`));
  }
  return lines.join("\n");
}

// A tool that reads only the parts it needs (`whole` is false) gets the file
// itself, so large videos never have to fit in memory.
export async function readFile(file, read = scan, { whole = true, maxMb } = {}) {
  const tooLarge = fileTooLarge(file, maxMb);
  if (tooLarge) throw new MetadataError(tooLarge);
  if (!whole) return { bytes: file, ...(await read(file)) };
  const bytes = new Uint8Array(await file.arrayBuffer());
  return { bytes, ...(await read(bytes)) };
}

export const problem = (error) => (error instanceof MetadataError ? error.message : "This file could not be read.");

// Picking, dropping and pasting files.
export function watchFiles(zone, input, onFiles) {
  const take = (list) => { const files = [...(list || [])]; if (files.length) onFiles(files); };
  input.addEventListener("change", () => { take(input.files); input.value = ""; });
  // Safari's Tab key skips file inputs, so the box itself takes the focus.
  zone.addEventListener("click", (event) => { if (event.target !== input) input.click(); });
  zone.addEventListener("keydown", (event) => { if (event.key === "Enter" || event.key === " ") { event.preventDefault(); input.click(); } });
  zone.addEventListener("dragover", (event) => { event.preventDefault(); zone.classList.add("dragging"); });
  zone.addEventListener("dragleave", () => zone.classList.remove("dragging"));
  zone.addEventListener("drop", (event) => { event.preventDefault(); zone.classList.remove("dragging"); take(event.dataTransfer?.files); });
  const paste = (event) => take(event.clipboardData?.files);
  document.addEventListener("paste", paste);
  return () => document.removeEventListener("paste", paste);
}

let waiting = [];
export function passFiles(files) { waiting = files; }
export function takeFiles() { const files = waiting; waiting = []; return files; }
