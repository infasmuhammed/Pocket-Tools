import {
  $,
  $all,
  copyText,
  setText,
} from "../core.js?v=c9e0eee19f";

const TIME = "(?:(\\d{1,3}):)?(\\d{1,3}):(\\d{2})";
const EDGE = "[\\s\\-–—:|.)\\]]*";
const AT_START = new RegExp(`^[\\s\\-•*]*(?:\\d+[.)]\\s+)?[\\[(]?${TIME}(?![\\d:])(?:[.,]\\d+)?${EDGE}(.*)$`);
const AT_END = new RegExp(`^(.*?)[\\s\\-–—|]*[\\[(]?(?<![\\d:])${TIME}[\\])]?\\s*$`);

export function readTime(text) {
  const match = new RegExp(`^\\s*${TIME}\\s*$`).exec(text || "");
  return match ? toSeconds(match[1], match[2], match[3]) : null;
}

function toSeconds(hours, minutes, seconds) {
  if (Number(seconds) > 59 || (hours !== undefined && Number(minutes) > 59)) return null;
  return Number(hours || 0) * 3600 + Number(minutes) * 60 + Number(seconds);
}

export function readChapters(text) {
  const chapters = [];
  const unread = [];
  for (const line of text.split(/\r?\n/)) {
    if (!line.trim()) continue;
    let match = AT_START.exec(line);
    let [time, title] = match ? [toSeconds(match[1], match[2], match[3]), match[4]] : [null, ""];
    if (!match) {
      match = AT_END.exec(line);
      if (match) [time, title] = [toSeconds(match[2], match[3], match[4]), match[1].replace(/^[\s\-•*]+/, "")];
    }
    if (time === null) unread.push(line.trim()); else chapters.push({ time, title: title.trim() });
  }
  return { chapters, unread };
}

export function writeTime(total, long = total >= 3600) {
  const pad = (value) => String(value).padStart(2, "0");
  const [hours, minutes, seconds] = [Math.floor(total / 3600), Math.floor(total / 60) % 60, total % 60];
  return long ? `${pad(hours)}:${pad(minutes)}:${pad(seconds)}` : `${pad(minutes)}:${pad(seconds)}`;
}

// Moves every chapter except one at 0:00, which has to stay there.
export function moveChapters(chapters, seconds) {
  return chapters.map((chapter) => (chapter.time === 0 ? chapter : { ...chapter, time: Math.max(0, chapter.time + seconds) }));
}

export function writeChapters(chapters) {
  const long = chapters.some((chapter) => chapter.time >= 3600);
  return chapters.map((chapter) => `${writeTime(chapter.time, long)} ${chapter.title}`.trimEnd()).join("\n");
}

// YouTube's own rules: starts at 00:00, three or more, in order, 10 seconds or longer.
export function checkChapters(chapters, end = null) {
  const problems = [];
  if (!chapters.length) return problems;
  if (chapters[0].time !== 0) problems.push("The first chapter must start at 00:00.");
  if (chapters.length < 3) problems.push(`YouTube needs at least 3 chapters. You have ${chapters.length}.`);
  chapters.forEach((chapter, i) => {
    const at = writeTime(chapter.time);
    const next = chapters[i + 1];
    if (!chapter.title) problems.push(`${at} has no title.`);
    if (next && next.time < chapter.time) problems.push(`${writeTime(next.time)} comes after ${at}, but it is earlier.`);
    else if (next && next.time === chapter.time) problems.push(`${at} is used twice.`);
    else if (next && next.time - chapter.time < 10) problems.push(`${at} is only ${next.time - chapter.time} seconds long. A chapter needs 10 or more.`);
  });
  const last = chapters.at(-1);
  if (end !== null && last.time >= end) problems.push(`${writeTime(last.time)} is after the end of the video.`);
  else if (end !== null && end - last.time < 10) problems.push(`The last chapter is only ${end - last.time} seconds long. A chapter needs 10 or more.`);
  if (chapters.some((chapter) => /[<>]/.test(chapter.title))) problems.push("YouTube does not allow < or > in a description.");
  return problems;
}

const init = (root) => {
  let output = "";

  const update = () => {
    const { chapters: typed, unread } = readChapters($("#ch-text", root).value);
    const lengthText = $("#ch-length", root).value.trim();
    const end = lengthText ? readTime(lengthText) : null;
    const chapters = moveChapters(typed, Math.round(Number($("#ch-move", root).value) || 0));
    output = writeChapters(chapters);
    const problems = checkChapters(chapters, end);
    if (lengthText && end === null) problems.push("Write the video length like 12:34 or 1:02:03.");
    if (unread.length) problems.push(`No time found in: ${unread.slice(0, 3).map((line) => `"${line.slice(0, 60)}"`).join(", ")}${unread.length > 3 ? ` and ${unread.length - 3} more` : ""}. These lines are left out.`);
    setText("#ch-output", output || "Your chapters appear here.", root);
    setText("#ch-status", !chapters.length ? (unread.length ? "No times found." : "") : problems.length ? `${problems.length} thing${problems.length === 1 ? "" : "s"} to fix.` : `${chapters.length} chapters. They follow YouTube's rules.`, root);
    $("#ch-problems", root).replaceChildren(...problems.map((problem) => Object.assign(document.createElement("li"), { textContent: problem })));
    $("#ch-copy", root).disabled = !output;
    $("#ch-sort", root).hidden = !typed.some((chapter, i) => i && chapter.time < typed[i - 1].time);
    $("#ch-start", root).hidden = !typed.length || typed.some((chapter) => chapter.time === 0);
  };

  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#ch-sort", root).addEventListener("click", () => {
    const { chapters, unread } = readChapters($("#ch-text", root).value);
    $("#ch-text", root).value = [writeChapters(chapters.sort((a, b) => a.time - b.time)), ...unread].join("\n");
    update();
  });
  $("#ch-start", root).addEventListener("click", () => {
    $("#ch-text", root).value = `00:00 Intro\n${$("#ch-text", root).value}`;
    update();
  });
  $("#ch-copy", root).addEventListener("click", () => copyText(output, $("#ch-output", root), "Chapters copied"));
  update();
};

export default init;
