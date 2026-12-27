import {
  $,
  $all,
  copyText,
  debounce,
  downloadTextFile,
  fileTooLarge,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=c9e0eee19f";

const TIME = /(?:(\d{1,3}):)?(\d{1,2}):(\d{1,2})(?:[.,](\d{1,3}))?/;
const ARROW = new RegExp(`^\\s*${TIME.source}\\s*-->\\s*${TIME.source}(.*)$`);
// YouTube's .sbv files: 0:00:01.000,0:00:04.000
const COMMA = new RegExp(`^\\s*${TIME.source}\\s*,\\s*${TIME.source}\\s*$`);
const toMs = (h, m, s, part) => ((Number(h || 0) * 60 + Number(m)) * 60 + Number(s)) * 1000 + Number((part || "0").padEnd(3, "0"));

// Files from older programs are not always UTF-8.
export function decodeText(bytes) {
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder("utf-16le").decode(bytes);
  if (bytes[0] === 0xfe && bytes[1] === 0xff) return new TextDecoder("utf-16be").decode(bytes);
  try { return new TextDecoder("utf-8", { fatal: true }).decode(bytes); } catch { return new TextDecoder("windows-1252").decode(bytes); }
}

const KEPT = /<\/?[biu]>/i;
const ENTITIES = { "&amp;": "&", "&lt;": "<", "&gt;": ">", "&nbsp;": " ", "&lrm;": "\u200e", "&rlm;": "\u200f" };
// Only bold, italic and underline work in both kinds of file.
const cleanVtt = (text) => text.replace(/<[^>]*>/g, (tag) => (KEPT.test(tag) ? tag.toLowerCase() : "")).replace(/&(?:amp|lt|gt|nbsp|lrm|rlm);/g, (name) => ENTITIES[name]);
const cleanSrt = (text) => text.replace(/<\/?font[^>]*>/gi, "").replace(/\{\\[^}]*\}/g, "");

export function readSubtitles(input) {
  const text = input.replace(/^\uFEFF/, "").replace(/\r\n?/g, "\n");
  const vtt = /^WEBVTT(?:[ \t\n]|$)/.test(text);
  const lines = text.split("\n");
  const times = lines.map((line) => ARROW.exec(line) || COMMA.exec(line));
  const cues = [];
  for (let i = 0; i < lines.length; i += 1) {
    const match = times[i];
    if (!match) continue;
    const words = [];
    let next = i + 1;
    for (; next < lines.length && !times[next]; next += 1) {
      // An empty line ends a subtitle. Some files have empty lines inside, so look at what follows.
      if (!lines[next].trim()) {
        let after = next;
        while (after < lines.length && !lines[after].trim()) after += 1;
        const ends = after >= lines.length || times[after] || (times[after + 1] && (vtt || /^\s*\d+\s*$/.test(lines[after]))) || vtt;
        if (ends) break;
        continue;
      }
      // A missing empty line: the next number belongs to the next subtitle.
      if (times[next + 1] && /^\s*\d+\s*$/.test(lines[next]) && Number(lines[next]) === cues.length + 2) break;
      words.push(lines[next].trim());
    }
    cues.push({
      start: toMs(...match.slice(1, 5)),
      end: toMs(...match.slice(5, 9)),
      text: (vtt ? cleanVtt : cleanSrt)(words.join("\n")).trim(),
      settings: vtt ? (match[9] || "").trim() : "",
    });
    i = next - 1;
  }
  return { cues, kind: vtt ? "vtt" : times.some((match, i) => match && COMMA.test(lines[i])) ? "sbv" : "srt" };
}

export function writeTime(ms, mark = ",") {
  const total = Math.max(0, Math.round(ms));
  const pad = (value, size = 2) => String(value).padStart(size, "0");
  return `${pad(Math.floor(total / 3600000))}:${pad(Math.floor(total / 60000) % 60)}:${pad(Math.floor(total / 1000) % 60)}${mark}${pad(total % 1000, 3)}`;
}

// rate first (the video runs faster or slower), then the move.
export function moveSubtitles(cues, move = 0, rate = 1) {
  const moved = cues.map((cue) => ({ ...cue, start: Math.round(cue.start * rate + move), end: Math.round(cue.end * rate + move) }));
  const kept = moved.filter((cue) => cue.end > 0 || cue.end < cue.start).map((cue) => ({ ...cue, start: Math.max(0, cue.start) }));
  return { cues: kept, lost: moved.length - kept.length };
}

export function tidySubtitles(cues) {
  const list = cues.filter((cue) => cue.text).map((cue) => ({ ...cue })).sort((a, b) => a.start - b.start);
  list.forEach((cue, i) => {
    const next = list[i + 1];
    if (next && cue.end > next.start && next.start > cue.start) cue.end = next.start;
  });
  return list;
}

export const plainWords = (text) => text.replace(/<\/?[biu]>/gi, "");
const toVttText = (text) => text.replace(/&/g, "&amp;").replace(/<(?!\/?[biu]>)/gi, "&lt;");

export function writeSubtitles(cues, kind) {
  if (kind === "txt") return cues.map((cue) => plainWords(cue.text).replace(/\s*\n\s*/g, " ")).filter(Boolean).join("\n") + (cues.length ? "\n" : "");
  if (kind === "vtt") return `WEBVTT\n\n${cues.map((cue) => `${writeTime(cue.start, ".")} --> ${writeTime(cue.end, ".")}${cue.settings ? ` ${cue.settings}` : ""}\n${toVttText(cue.text)}\n`).join("\n")}`;
  return cues.map((cue, i) => `${i + 1}\n${writeTime(cue.start)} --> ${writeTime(cue.end)}\n${cue.text}\n`).join("\n");
}

// The numbers Netflix asks for in English subtitles: 42 letters a line, 2 lines, 20 letters a second.
export function checkSubtitles(cues) {
  const problems = [];
  cues.forEach((cue, i) => {
    const words = plainWords(cue.text);
    const seconds = (cue.end - cue.start) / 1000;
    const next = cues[i + 1];
    const found = [];
    if (!words.trim()) found.push("has no text");
    if (seconds <= 0) found.push("ends before it starts");
    else {
      const speed = [...words.replace(/\n/g, "")].length / seconds;
      if (speed > 20) found.push(`is hard to read in time (${Math.round(speed)} characters a second)`);
    }
    if (next && next.start < cue.start) found.push("is not in time order");
    else if (next && cue.end > next.start) found.push("is still on screen when the next one starts");
    const lines = words.split("\n");
    if (lines.length > 2) found.push(`has ${lines.length} lines`);
    const longest = Math.max(...lines.map((line) => [...line].length));
    if (longest > 42) found.push(`has a long line (${longest} characters)`);
    if (found.length) problems.push({ number: i + 1, start: cue.start, found });
  });
  return problems;
}

const init = (root) => {
  let output = "";
  let name = "subtitles";
  let reading = 0;
  const SHOWN = 50;

  const update = () => {
    const text = $("#su-text", root).value;
    const { cues: read, kind } = readSubtitles(text);
    const to = $("#su-to", root).value;
    const { cues: moved, lost } = moveSubtitles(read, Math.round((Number($("#su-move", root).value) || 0) * 1000), Number($("#su-rate", root).value));
    const cues = $("#su-tidy", root).checked ? tidySubtitles(moved) : moved;
    output = cues.length ? writeSubtitles(cues, to) : "";
    const problems = checkSubtitles(cues);
    setText("#su-output", output ? (output.length > 200000 ? `${output.slice(0, 200000)}\n...` : output) : "The new file appears here.", root);
    setText("#su-status", !text.trim() ? "Choose a file or paste subtitles." : !read.length ? "This could not be read as subtitles. Each one needs a line like 00:00:01,000 --> 00:00:04,000." : [
      `${cues.length} subtitle${cues.length === 1 ? "" : "s"} from ${{ vtt: "a VTT", sbv: "an SBV", srt: "an SRT" }[kind]} file.`,
      lost && `${lost} now end${lost === 1 ? "s" : ""} before the video starts and ${lost === 1 ? "is" : "are"} left out.`,
      problems.length ? `${problems.length} to look at.` : "No problems found.",
    ].filter(Boolean).join(" "), root);
    $("#su-problems", root).replaceChildren(...problems.slice(0, SHOWN).map(({ number, start, found }) => Object.assign(document.createElement("li"), { textContent: `Number ${number}, at ${writeTime(start, ".").slice(0, 8)}, ${found.join(", ")}.` })));
    setText("#su-more", problems.length > SHOWN ? `And ${problems.length - SHOWN} more.` : "", root);
    $("#su-download", root).disabled = !output;
    $("#su-copy", root).disabled = !output;
  };

  $("#su-file", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    if (!file) return;
    const tooBig = fileTooLarge(file, 10);
    if (tooBig) { toast(tooBig, "error"); return; }
    reading += 1;
    const mine = reading;
    const text = decodeText(new Uint8Array(await file.arrayBuffer()));
    if (mine !== reading) return;
    name = file.name.replace(/\.[^.]+$/, "") || "subtitles";
    $("#su-text", root).value = text;
    const { kind } = readSubtitles(text);
    $("#su-to", root).value = kind === "srt" ? "vtt" : "srt";
    update();
  });
  $("#su-text", root).addEventListener("input", debounce(() => { $("#su-file", root).value = ""; name = "subtitles"; update(); }, 150));
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#su-copy", root).addEventListener("click", () => copyText(output));
  $("#su-download", root).addEventListener("click", () => {
    const kind = $("#su-to", root).value;
    downloadTextFile(`${name}.${kind}`, output, { srt: "application/x-subrip", vtt: "text/vtt", txt: "text/plain" }[kind]);
  });
  registerToolCleanup(() => { reading += 1; });
  update();
};

export default init;
