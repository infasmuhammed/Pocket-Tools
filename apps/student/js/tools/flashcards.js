import { $, downloadTextFile, escapeHtml, fileTooLarge, setText, toast } from "../core.js?v=c0e03c4342";
import { load, localToday, save, toDay, words } from "../saved.js?v=f1d035b06b";

const KEY = "pt-student-flashcards";
const MAX_CARDS = 3000;
const MAX_DECKS = 100;
const SIDE = 2000;
// Days until a card comes back after each right answer in a row. A wrong answer starts again.
export const WAIT = [0, 1, 3, 7, 14, 30, 60];
const NAMED = { comma: ",", semicolon: ";", tab: "\t", space: " ", pipe: "|", colon: ":" };

// Rows of cells. A quote only counts at the start of a cell, so 5" stays as it is.
function readCells(text, separator) {
  const rows = [];
  let [row, cell, quoted] = [[], "", false];
  for (let i = 0; i < text.length; i += 1) {
    if (quoted) {
      if (text[i] !== '"') cell += text[i];
      else if (text[i + 1] === '"') { cell += '"'; i += 1; } else quoted = false;
    } else if (text[i] === '"' && !cell.trim()) { quoted = true; cell = ""; } else if (text[i] === "\n") { row.push(cell); rows.push(row); [row, cell] = [[], ""]; } else if (text.startsWith(separator, i)) { row.push(cell); cell = ""; i += separator.length - 1; } else cell += text[i];
  }
  row.push(cell);
  rows.push(row);
  return rows;
}

// One card per line: front ; back. Also reads the text files Anki saves.
export function readCards(input) {
  const heads = {};
  let text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  for (let match; (match = /^#([a-z ]+):(.*)(?:\n|$)/i.exec(text)); text = text.slice(match[0].length)) heads[match[1].toLowerCase()] = match[2].trim();
  const lines = text.split("\n").filter((line) => line.trim());
  let separator = NAMED[heads.separator?.toLowerCase()] || heads.separator;
  if (!separator) {
    const count = (sign) => lines.filter((line) => line.includes(sign)).length;
    separator = ["\t", ";", " - ", " – ", " = ", ",", ":"].reduce((best, sign) => (count(sign) > count(best) ? sign : best), "\t");
  }
  const closed = (text.match(/"/g) || []).length % 2 === 0;
  const rows = closed ? readCells(text, separator) : lines.map((line) => line.split(separator));
  const tidy = (cell) => (heads.html?.toLowerCase() === "true" ? cell.replace(/<br\s*\/?>|<\/(?:div|p)>/gi, "\n").replace(/<[^>]*>/g, "").replace(/&nbsp;/g, " ").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&amp;/g, "&") : cell).trim().slice(0, SIDE);
  const cards = [];
  const unread = [];
  const seen = new Set();
  for (const row of rows) {
    if (!row.some((cell) => cell.trim())) continue;
    const q = tidy(row[0]);
    const a = tidy(separator === "\t" || heads.separator ? row[1] || "" : row.slice(1).join(separator));
    if (!q || !a) unread.push(row.join(separator).trim());
    else if (!seen.has(q)) { seen.add(q); cards.push({ q, a }); }
  }
  return { cards: cards.slice(0, MAX_CARDS), unread, cut: Math.max(0, cards.length - MAX_CARDS) };
}

export function writeCards(cards, separator = "\t") {
  const cell = (text) => (/["\n]|^#|^\s|\s$/.test(text) || text.includes(separator) ? `"${text.replaceAll('"', '""')}"` : text);
  return cards.map((card) => `${cell(card.q)}${separator}${cell(card.a)}`).join("\n");
}

export const isDue = (card, today) => (card.due || 0) <= today;

// early is practice before the card is due: a right answer then changes nothing.
export function answerCard(card, right, today, early = false) {
  if (!right) return { ...card, step: 0, due: today };
  if (early) return card;
  const step = Math.min(WAIT.length - 1, (card.step || 0) + 1);
  return { ...card, step, due: today + WAIT[step] };
}

// New text for a deck: cards with the same front keep how well they are known.
export function mergeCards(old, cards) {
  const known = new Map(old.map((card) => [card.q, card]));
  return cards.map((card) => ({ q: card.q, a: card.a, step: known.get(card.q)?.step || 0, due: known.get(card.q)?.due || 0 }));
}

export function readDecks(value) {
  if (!Array.isArray(value)) return [];
  const count = (number, most) => (Number.isInteger(number) && number >= 0 ? Math.min(number, most) : 0);
  return value.filter((deck) => deck && words(deck.name).trim() && Array.isArray(deck.cards)).slice(0, MAX_DECKS).map((deck) => ({
    name: words(deck.name, 60),
    cards: deck.cards.filter((card) => card && words(card.q) && words(card.a)).slice(0, MAX_CARDS)
      .map((card) => ({ q: words(card.q, SIDE), a: words(card.a, SIDE), step: count(card.step, WAIT.length - 1), due: count(card.due, 1e6) })),
  }));
}

const init = (root) => {
  const today = () => toDay(localToday());
  const decks = readDecks(load(KEY));
  let deck = null; // the one being studied
  let queue = [];
  let [early, open, right, total] = [false, false, 0, 0];

  const keep = () => {
    if (!save(KEY, decks)) toast("Your browser has no room left, so this is not saved. Delete a deck or download it.", "error");
  };
  const list = () => {
    $("#fc-decks", root).innerHTML = decks.map((item, i) => {
      const due = item.cards.filter((card) => isDue(card, today())).length;
      const name = escapeHtml(item.name);
      return `<li><strong>${name}</strong><span class="muted small">${item.cards.length} card${item.cards.length === 1 ? "" : "s"}, ${due ? `${due} to study today` : "none to study today"}</span><div class="st-row"><button class="btn btn-secondary" type="button" data-study="${i}" aria-label="Study ${name}">Study</button><button class="btn btn-secondary" type="button" data-edit="${i}" aria-label="Edit ${name}">Edit</button><button class="btn btn-secondary" type="button" data-save="${i}" aria-label="Download ${name}">Download</button><button class="btn btn-secondary" type="button" data-delete="${i}" aria-label="Delete ${name}">Delete</button></div></li>`;
    }).join("");
    setText("#fc-empty", decks.length ? "" : "No decks yet.", root);
  };

  const show = () => {
    const card = queue[0];
    $("#fc-study", root).hidden = !deck;
    if (!deck) return;
    $("#fc-card", root).hidden = !card;
    $("#fc-answer", root).hidden = !card || !open;
    $("#fc-show", root).hidden = !card || open;
    $("#fc-again", root).hidden = $("#fc-good", root).hidden = !card || !open;
    setText("#fc-name", deck.name, root);
    if (card) {
      setText("#fc-front", card.q, root);
      setText("#fc-back", open ? card.a : "", root);
      setText("#fc-progress", `${queue.length} to go`, root);
    } else {
      const next = Math.min(...deck.cards.map((item) => item.due || 0)) - today();
      setText("#fc-progress", total ? `Done. ${right} of ${total} right the first time.${next > 0 ? ` The next cards come back in ${next} day${next === 1 ? "" : "s"}.` : ""}` : "", root);
    }
  };

  const study = (item) => {
    deck = item;
    const due = deck.cards.filter((card) => isDue(card, today()));
    early = !due.length;
    const most = Number($("#fc-most", root).value) || Infinity;
    const cards = early ? [...deck.cards] : due;
    for (let i = cards.length - 1; i > 0; i -= 1) { const j = Math.floor(Math.random() * (i + 1)); [cards[i], cards[j]] = [cards[j], cards[i]]; }
    queue = cards.slice(0, most);
    [open, right, total] = [false, 0, queue.length];
    setText("#fc-mode", early ? "Nothing is due today, so this is extra practice. Right answers do not change when a card comes back." : "", root);
    show();
    $("#fc-show", root).focus();
    $("#fc-study", root).scrollIntoView({ block: "nearest" });
  };

  const missed = new Set();
  const answer = (good) => {
    if (!open || !queue.length) return;
    const card = queue.shift();
    const again = missed.has(card);
    Object.assign(card, answerCard(card, good, today(), early));
    if (good) { if (!again) right += 1; missed.delete(card); } else { missed.add(card); queue.push(card); }
    open = false;
    keep();
    list();
    show();
    (queue.length ? $("#fc-show", root) : $("#fc-close", root)).focus();
  };

  $("#fc-show", root).addEventListener("click", () => { open = true; show(); $("#fc-good", root).focus(); });
  $("#fc-again", root).addEventListener("click", () => answer(false));
  $("#fc-good", root).addEventListener("click", () => answer(true));
  $("#fc-close", root).addEventListener("click", () => { deck = null; missed.clear(); show(); $("#fc-text", root).focus(); });

  const check = () => {
    const { cards, unread, cut } = readCards($("#fc-text", root).value);
    $("#fc-make", root).disabled = !cards.length;
    setText("#fc-note", [
      cards.length && `${cards.length} card${cards.length === 1 ? "" : "s"}.`,
      unread.length && `Left out, because one side is missing: ${unread.slice(0, 3).map((line) => `"${line.slice(0, 40)}"`).join(", ")}${unread.length > 3 ? ` and ${unread.length - 3} more` : ""}.`,
      cut && `A deck holds ${MAX_CARDS} cards, so ${cut} are left out.`,
    ].filter(Boolean).join(" "), root);
    return cards;
  };
  $("#fc-text", root).addEventListener("input", check);
  $("#fc-file", root).addEventListener("change", async (event) => {
    const [file] = event.target.files;
    if (!file) return;
    if (fileTooLarge(file, 5)) { toast(fileTooLarge(file, 5), "error"); return; }
    const text = await file.text();
    if (/[\0\uFFFD]/.test(text) || !readCards(text).cards.length) { toast(`${file.name} is not a supported card list. Use a text or CSV file with a front and a back on each line.`, "error"); return; }
    $("#fc-text", root).value = text;
    if (!$("#fc-deck", root).value.trim()) $("#fc-deck", root).value = file.name.replace(/\.[^.]+$/, "").slice(0, 60);
    check();
  });

  $("#fc-make", root).addEventListener("click", () => {
    const cards = check();
    const name = $("#fc-deck", root).value.trim().slice(0, 60);
    if (!name) { toast("Give the deck a name first.", "error"); $("#fc-deck", root).focus(); return; }
    const old = decks.find((item) => item.name.toLowerCase() === name.toLowerCase());
    if (!old && decks.length >= MAX_DECKS) { toast(`You can keep ${MAX_DECKS} decks. Delete one first.`, "error"); return; }
    if (old) old.cards = mergeCards(old.cards, cards); else decks.push({ name, cards: mergeCards([], cards) });
    if (deck === old) { deck = null; missed.clear(); show(); }
    keep();
    list();
    toast(old ? "Deck updated" : "Deck saved");
  });

  $("#fc-decks", root).addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const { study: go, edit, save: file, delete: remove } = button.dataset;
    if (go !== undefined) { missed.clear(); study(decks[Number(go)]); }
    if (edit !== undefined) {
      const item = decks[Number(edit)];
      $("#fc-text", root).value = writeCards(item.cards, item.cards.some((card) => /;/.test(card.q)) ? "\t" : " ; ");
      $("#fc-deck", root).value = item.name;
      check();
      $("#fc-text", root).focus();
    }
    if (file !== undefined) {
      const item = decks[Number(file)];
      downloadTextFile(`${item.name.replace(/[\\/:*?"<>|]+/g, "-")}.txt`, `#separator:tab\n#html:false\n${writeCards(item.cards)}\n`);
    }
    if (remove !== undefined) {
      // The first press asks, because the cards cannot be brought back.
      if (!button.dataset.sure) { button.dataset.sure = "1"; button.textContent = "Delete for good?"; button.setAttribute("aria-label", `Delete for good? ${decks[Number(remove)].name}`); return; }
      const [gone] = decks.splice(Number(remove), 1);
      if (deck === gone) { deck = null; missed.clear(); show(); }
      keep();
      list();
      toast(`${gone.name} deleted`);
      $("#fc-deck", root).focus();
    }
  });
  $("#fc-front", root).style.fontSize = $("#fc-back", root).style.fontSize = "1.5rem";
  list();
  show();
  check();
};

export default init;
