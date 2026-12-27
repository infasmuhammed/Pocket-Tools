import {
  $,
  $all,
  copyText,
  createSafeStorage,
  escapeHtml,
  setText,
  toast,
} from "../core.js?v=c9e0eee19f";

const KEY = "pt-creator-hashtag-sets";
const MAX_SETS = 100;

// "street food, travel" gives StreetFood and travel. Without commas or new lines, every word is one tag.
export function parseTags(text) {
  const clean = text.normalize("NFC").trim();
  const phrases = /[,;，、\n]/.test(clean);
  const pieces = clean.split(/[,;，、\n]+/).flatMap((chunk) => {
    if (/[#＃]/.test(chunk)) return chunk.split(/[\s#＃]+/);
    if (!phrases) return chunk.split(/\s+/);
    const words = chunk.trim().split(/\s+/);
    return [words.length > 1 ? words.map((word) => { const [first = "", ...rest] = word; return first.toLocaleUpperCase("en") + rest.join(""); }).join("") : words[0]];
  });
  const tags = [];
  const seen = new Set();
  const result = { tags, repeated: 0, numbers: [], changed: 0 };
  for (const piece of pieces) {
    if (!piece) continue;
    const tag = piece.replace(/[^\p{L}\p{M}\p{N}_\u200c\u200d]/gu, "");
    if (!tag) continue;
    if (!/[\p{L}_]/u.test(tag)) { result.numbers.push(tag); continue; }
    if (tag !== piece) result.changed += 1;
    if (seen.has(tag.toLowerCase())) { result.repeated += 1; continue; }
    seen.add(tag.toLowerCase());
    tags.push(tag);
  }
  return result;
}

export function pickTags(tags, order = "typed", most = 0, random = Math.random) {
  const list = [...tags];
  if (order === "az") list.sort((a, b) => a.localeCompare(b, "en", { sensitivity: "base" }));
  if (order === "mix") for (let i = list.length - 1; i > 0; i -= 1) { const j = Math.floor(random() * (i + 1)); [list[i], list[j]] = [list[j], list[i]]; }
  return most ? list.slice(0, most) : list;
}

// Saved sets can come from an older version or be edited by hand, so check every part.
export function readSets(raw) {
  try {
    const list = JSON.parse(raw || "[]");
    if (!Array.isArray(list)) return [];
    return list.filter((set) => set && typeof set.name === "string" && Array.isArray(set.tags))
      .map((set) => ({ name: set.name.slice(0, 60), tags: parseTags(set.tags.filter((tag) => typeof tag === "string").map((tag) => `#${tag}`).join(" ")).tags }))
      .filter((set) => set.name && set.tags.length).slice(0, MAX_SETS);
  } catch { return []; }
}

const init = (root) => {
  const storage = createSafeStorage("localStorage");
  let sets = readSets(storage.getItem(KEY));
  let shown = [];

  const update = () => {
    const { tags, repeated, numbers, changed } = parseTags($("#ht-text", root).value);
    shown = pickTags(tags, $("#ht-order", root).value, Number($("#ht-most", root).value));
    const output = shown.map((tag) => `#${tag}`).join($("#ht-lines", root).checked ? "\n" : " ");
    setText("#ht-output", output || "Your hashtags appear here.", root);
    $("#ht-copy", root).disabled = !shown.length;
    $("#ht-save", root).disabled = !tags.length;
    $("#ht-again", root).hidden = $("#ht-order", root).value !== "mix";
    setText("#ht-note", !tags.length ? "" : [
      `${shown.length}${shown.length < tags.length ? ` of ${tags.length}` : ""} hashtag${tags.length === 1 ? "" : "s"}, ${output.length} characters.`,
      repeated && `${repeated} repeated, left out.`,
      changed && `${changed} had signs that hashtags cannot have, now removed.`,
      numbers.length && `Left out ${numbers.slice(0, 5).join(", ")}: a hashtag needs at least one letter.`,
      shown.length > 5 && "Instagram is moving to 5 hashtags for each post.",
    ].filter(Boolean).join(" "), root);
  };

  const list = () => {
    $("#ht-sets", root).innerHTML = sets.map((set, i) => `<li><strong>${escapeHtml(set.name)}</strong><span class="muted small">${escapeHtml(set.tags.map((tag) => `#${tag}`).join(" "))}</span><div class="cr-row"><button class="btn btn-secondary" type="button" data-use="${i}" aria-label="Use ${escapeHtml(set.name)}">Use</button><button class="btn btn-secondary" type="button" data-add="${i}" aria-label="Add ${escapeHtml(set.name)} to the box">Add</button><button class="btn btn-secondary" type="button" data-delete="${i}" aria-label="Delete ${escapeHtml(set.name)}">Delete</button></div></li>`).join("");
    setText("#ht-empty", sets.length ? "" : "No saved sets yet.", root);
  };
  const keep = () => { storage.setItem(KEY, JSON.stringify(sets)); list(); };

  $("#ht-save", root).addEventListener("click", () => {
    const { tags } = parseTags($("#ht-text", root).value);
    const name = $("#ht-name", root).value.trim().slice(0, 60);
    if (!name) { toast("Give the set a name first.", "error"); $("#ht-name", root).focus(); return; }
    const same = sets.findIndex((set) => set.name.toLowerCase() === name.toLowerCase());
    if (same < 0 && sets.length >= MAX_SETS) { toast(`You can save ${MAX_SETS} sets. Delete one first.`, "error"); return; }
    if (same < 0) sets.push({ name, tags }); else sets[same] = { name, tags };
    keep();
    toast(same < 0 ? "Set saved" : "Set updated");
  });
  $("#ht-sets", root).addEventListener("click", (event) => {
    const { use, add, delete: remove } = event.target.closest("button")?.dataset || {};
    const box = $("#ht-text", root);
    const text = (i) => sets[i].tags.map((tag) => `#${tag}`).join(" ");
    if (use !== undefined) { box.value = text(Number(use)); $("#ht-name", root).value = sets[Number(use)].name; update(); }
    if (add !== undefined) { box.value = `${parseTags(box.value).tags.map((tag) => `#${tag} `).join("")}${text(Number(add))}`; update(); }
    if (remove !== undefined) { const [gone] = sets.splice(Number(remove), 1); keep(); toast(`${gone.name} deleted`); $("#ht-name", root).focus(); }
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#ht-again", root).addEventListener("click", update);
  $("#ht-copy", root).addEventListener("click", () => copyText($("#ht-output", root).textContent, $("#ht-output", root), "Hashtags copied"));
  list();
  update();
};

export default init;
