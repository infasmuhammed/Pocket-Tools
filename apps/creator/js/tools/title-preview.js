import {
  $,
  $all,
  debounce,
  escapeHtml,
  fileTooLarge,
  formatBytes,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=c9e0eee19f";
import { openPicture } from "../pictures.js?v=867b592237";

const MAX_TITLES = 10;
export const titlesOf = (text) => text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean).slice(0, MAX_TITLES);

export function checkTitle(title) {
  const problems = [];
  if (title.length > 100) problems.push(`Too long by ${title.length - 100}. YouTube allows 100 characters.`);
  if (/[<>]/.test(title)) problems.push("YouTube does not allow < or >.");
  return problems;
}

// From YouTube's help page: 16:9 for videos, at least 640 pixels wide, up to 50 MB.
export function checkThumbnail({ width, height, size = 0 }) {
  const problems = [];
  if (width < 640) problems.push(`It is ${width} pixels wide. YouTube needs 640 or more.`);
  if (Math.abs(width / height - 16 / 9) > 0.02) problems.push("It is not 16:9, so YouTube will add bars or cut it.");
  if (size > 50 * 1024 * 1024) problems.push("It is over 50 MB, which is YouTube's limit.");
  return problems;
}

// Sizes in the YouTube app and site. They change a little from screen to screen.
const VIEWS = [
  { id: "home", name: "Home, on a phone", card: 360, picture: 360, font: 16, line: 22, under: true },
  { id: "list", name: "Up next, on a computer", card: 400, picture: 168, font: 14, line: 20 },
  { id: "search", name: "Small list, on a phone", card: 340, picture: 160, font: 14, line: 18 },
];

const init = (root) => {
  let url = "";
  let picture = null;
  let loading = 0;
  let chosen = 0;

  const card = (view, title, dark) => {
    const [ink, soft, back] = dark ? ["#f1f1f1", "#aaaaaa", "#0f0f0f"] : ["#0f0f0f", "#606060", "#ffffff"];
    const channel = $("#tp-channel", root).value.trim() || "Your channel";
    const box = document.createElement("div");
    box.className = `cr-video${view.under ? " cr-video-tall" : ""}`;
    Object.assign(box.style, { maxWidth: `${view.card}px`, background: back, color: ink, fontFamily: "Roboto, Arial, sans-serif" });
    box.innerHTML = `<div class="cr-video-picture">${url ? `<img src="${url}" alt="">` : ""}<span>${escapeHtml($("#tp-length", root).value.trim() || "10:24")}</span></div><div class="cr-video-words"><strong>${escapeHtml(title)}</strong><small>${escapeHtml(channel)}</small></div>`;
    Object.assign($(".cr-video-picture", box).style, { width: view.under ? "100%" : `${view.picture}px`, background: dark ? "#272727" : "#e5e5e5", borderRadius: view.under ? "0" : "8px" });
    Object.assign($(".cr-video-picture span", box).style, { background: "rgba(0, 0, 0, 0.8)", color: "#ffffff", fontSize: "12px", fontWeight: "500", padding: "1px 4px", borderRadius: "4px" });
    Object.assign($("strong", box).style, { fontSize: `${view.font}px`, lineHeight: `${view.line}px`, maxHeight: `${view.line * 2}px`, fontWeight: "500" });
    Object.assign($("small", box).style, { color: soft, fontSize: "12px" });
    return box;
  };

  // Measured on a card of the right width, even when this screen is narrower.
  const isCut = (view, title) => {
    const box = card(view, title, false);
    Object.assign(box.style, { position: "absolute", visibility: "hidden", width: `${view.card}px`, maxWidth: "none", left: "0", top: "0" });
    $("#tp-measure", root).replaceChildren(box);
    const words = $("strong", box);
    const cut = words.scrollHeight > words.clientHeight + 2;
    $("#tp-measure", root).replaceChildren();
    return cut;
  };

  const update = () => {
    const titles = titlesOf($("#tp-titles", root).value);
    chosen = Math.min(chosen, Math.max(0, titles.length - 1));
    const dark = $("#tp-dark", root).checked;
    $("#tp-previews", root).replaceChildren(...VIEWS.map((view) => {
      const figure = document.createElement("figure");
      figure.append(Object.assign(document.createElement("figcaption"), { className: "mini-label", textContent: view.name }), card(view, titles[chosen] || "Your title appears here", dark));
      return figure;
    }));
    $("#tp-list", root).innerHTML = titles.map((title, i) => {
      const cut = VIEWS.filter((view) => isCut(view, title)).map((view) => view.name.toLowerCase());
      const notes = [...checkTitle(title), cut.length ? `Cut off in: ${cut.join("; ")}.` : "Fits in all three places."];
      return `<li><strong>${escapeHtml(title)}</strong><span class="muted small">${title.length} characters. ${escapeHtml(notes.join(" "))}</span><div class="cr-row"><button class="btn btn-secondary" type="button" data-show="${i}" aria-pressed="${i === chosen}" aria-label="${i === chosen ? "Shown" : "Show"}: title ${i + 1}">${i === chosen ? "Shown" : "Show"}</button></div></li>`;
    }).join("");
    setText("#tp-empty", titles.length ? "" : "Type a title to see it here.", root);
    setText("#tp-picture-note", picture ? [`${picture.width} x ${picture.height} pixels, ${formatBytes(picture.size)}.`, ...checkThumbnail(picture)].join(" ") : "", root);
  };
  const later = debounce(update, 80);

  $("#tp-file", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    loading += 1;
    const mine = loading;
    const tooBig = fileTooLarge(file, 100);
    if (tooBig) { toast(tooBig, "error"); return; }
    let opened;
    try { opened = await openPicture(file); } catch (error) { if (mine === loading) toast(error.message, "error"); return; }
    if (mine !== loading) return;
    URL.revokeObjectURL(url);
    url = URL.createObjectURL(file);
    picture = { width: opened.width, height: opened.height, size: file.size };
    update();
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", later));
  $("#tp-list", root).addEventListener("click", (event) => {
    const button = event.target.closest("[data-show]");
    if (!button) return;
    chosen = Number(button.dataset.show);
    update();
    $(`[data-show="${chosen}"]`, root)?.focus();
  });
  registerToolCleanup(() => { loading += 1; URL.revokeObjectURL(url); });
  update();
};

export default init;
