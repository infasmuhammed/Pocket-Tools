import { $, $all, debounce, registerToolCleanup, setText } from "../core.js?v=142961e2c5";

const MAX_TEXT = 200000;
const LONGEST = 240;

// Sentences with their place in the text. Very long ones are cut at a comma or space, so no voice stops halfway.
export function splitSentences(text, locale) {
  const raw = [];
  if (typeof Intl !== "undefined" && Intl.Segmenter) {
    for (const part of new Intl.Segmenter(locale || undefined, { granularity: "sentence" }).segment(text)) raw.push([part.index, part.segment]);
  } else {
    for (const match of text.matchAll(/[^.!?。！？।\n]+[.!?。！？।]*["'”’)\]]*\s*|\s+|[.!?。！？।]+/g)) raw.push([match.index, match[0]]);
  }
  const out = [];
  const add = (start, piece) => {
    const lead = piece.length - piece.trimStart().length;
    const clean = piece.trim();
    if (!clean) return;
    if (!/[\p{L}\p{N}]/u.test(clean) && out.length) { out.at(-1).end = start + lead + clean.length; return; }
    out.push({ start: start + lead, end: start + lead + clean.length });
  };
  for (let [start, piece] of raw) {
    while (piece.trimEnd().length > LONGEST) {
      const part = piece.slice(0, LONGEST);
      const cut = Math.max(part.lastIndexOf(", "), part.lastIndexOf("; "), part.lastIndexOf("، "), part.lastIndexOf("、"));
      let at = cut > LONGEST / 3 ? cut + 1 : part.lastIndexOf(" ");
      if (at < 1) at = /[\uD800-\uDBFF]/.test(part.at(-1)) ? LONGEST - 1 : LONGEST;
      add(start, piece.slice(0, at));
      [start, piece] = [start + at, piece.slice(at)];
    }
    add(start, piece);
  }
  return out;
}

// Only voices on this device. Others send the text to a company's server.
export function pickVoices(voices, language = "en") {
  const base = (code) => code.toLowerCase().replace("_", "-").split("-")[0];
  return voices.filter((voice) => voice.localService === true)
    .sort((a, b) => (base(b.lang) === base(language)) - (base(a.lang) === base(language)) || a.lang.localeCompare(b.lang) || a.name.localeCompare(b.name));
}

export function readingTime(text, rate = 1) {
  const count = (text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}'’-]*/gu) || []).length;
  return { words: count, minutes: count / (150 * rate) };
}

const init = (root) => {
  const speech = window.speechSynthesis;
  const box = $("#ra-text", root);
  let voices = [];
  let sentences = [];
  let shown = null; // the text the sentences belong to
  let at = 0;
  let playing = false;
  let turn = 0; // goes up with every start and stop, so an old voice cannot move the text

  const mark = () => {
    $all("#ra-reader span", root).forEach((span, i) => {
      const now = i === at && playing;
      if (now) span.setAttribute("aria-current", "true"); else span.removeAttribute("aria-current");
      Object.assign(span.style, now ? { background: "#ffe08a", color: "#111111" } : { background: "", color: "" });
      if (now) { const [a, b] = [span.getBoundingClientRect(), $("#ra-reader", root).getBoundingClientRect()]; if (a.top < b.top || a.bottom > b.bottom) $("#ra-reader", root).scrollTop += a.top - b.top - 40; }
    });
    setText("#ra-play", playing ? "Pause" : at ? "Continue" : "Play", root);
    const ready = voices.length > 0 && sentences.length > 0;
    $("#ra-play", root).disabled = !ready;
    $("#ra-back", root).disabled = !ready || at === 0;
    $("#ra-next", root).disabled = !ready || at >= sentences.length - 1;
    $("#ra-start", root).disabled = !ready || (!playing && at === 0);
  };

  const stop = () => { turn += 1; playing = false; speech?.cancel(); };
  // Pausing stops the voice and remembers the sentence, because speech pause does not work on Android.
  const speak = () => {
    turn += 1;
    const mine = turn;
    speech.cancel();
    playing = true;
    mark();
    const words = new SpeechSynthesisUtterance(box.value.slice(sentences[at].start, sentences[at].end));
    const voice = voices[Number($("#ra-voice", root).value)];
    words.voice = voice;
    words.lang = voice.lang;
    words.rate = Number($("#ra-rate", root).value);
    words.onend = () => {
      if (mine !== turn) return;
      if (at < sentences.length - 1) { at += 1; speak(); } else { at = 0; playing = false; setText("#ra-status", "Finished.", root); mark(); }
    };
    words.onerror = (event) => {
      if (mine !== turn || event.error === "canceled" || event.error === "interrupted") return;
      playing = false;
      setText("#ra-status", "This voice could not read the text. Try another voice.", root);
      mark();
    };
    setText("#ra-status", "", root);
    speech.speak(words);
  };

  const fill = () => {
    if (box.value === shown) return;
    shown = box.value;
    stop();
    at = 0;
    const text = box.value;
    sentences = splitSentences(text);
    const reader = $("#ra-reader", root);
    reader.replaceChildren();
    let from = 0;
    sentences.forEach((sentence, i) => {
      reader.append(text.slice(from, sentence.start), Object.assign(document.createElement("span"), { textContent: text.slice(sentence.start, sentence.end) }));
      reader.lastChild.dataset.at = i;
      from = sentence.end;
    });
    time();
    mark();
  };
  const time = () => {
    const { words, minutes } = readingTime(box.value, Number($("#ra-rate", root).value));
    setText("#ra-rate-name", `${Number($("#ra-rate", root).value)}x`, root);
    setText("#ra-time", words ? `${words} word${words === 1 ? "" : "s"}, about ${minutes < 1 ? "a minute" : `${Math.round(minutes)} minute${Math.round(minutes) === 1 ? "" : "s"}`} to listen.` : "", root);
  };

  const findVoices = () => {
    const chosen = voices[Number($("#ra-voice", root).value)]?.voiceURI;
    voices = speech ? pickVoices(speech.getVoices(), navigator.language) : [];
    $("#ra-voice", root).replaceChildren(...voices.map((voice, i) => new Option(`${voice.name} (${voice.lang})`, i, false, voice.voiceURI === chosen)));
    $("#ra-voice", root).disabled = !voices.length;
    setText("#ra-none", voices.length ? "" : "This browser has no voice on your device. Add a voice in your device's settings (look for text to speech or spoken content), or try another browser.", root);
    mark();
  };

  $("#ra-play", root).addEventListener("click", () => { if (playing) { stop(); mark(); } else { fill(); if (sentences.length) speak(); } });
  const move = (to) => { fill(); at = Math.max(0, Math.min(sentences.length - 1, to)); if (playing) speak(); else mark(); };
  $("#ra-back", root).addEventListener("click", () => move(at - 1));
  $("#ra-next", root).addEventListener("click", () => move(at + 1));
  $("#ra-start", root).addEventListener("click", () => { stop(); at = 0; mark(); });
  $("#ra-reader", root).addEventListener("click", (event) => {
    const target = event.target.closest("[data-at]");
    if (!target || !voices.length || String(window.getSelection())) return;
    at = Number(target.dataset.at);
    speak();
  });
  $("#ra-voice", root).addEventListener("input", () => { if (playing) speak(); });
  $("#ra-rate", root).addEventListener("input", time);
  $("#ra-rate", root).addEventListener("change", () => { if (playing) speak(); });
  box.maxLength = MAX_TEXT;
  box.addEventListener("input", debounce(fill, 200));
  speech?.addEventListener?.("voiceschanged", findVoices);
  registerToolCleanup(() => { stop(); speech?.removeEventListener?.("voiceschanged", findVoices); });
  fill();
  findVoices();
};

export default init;
