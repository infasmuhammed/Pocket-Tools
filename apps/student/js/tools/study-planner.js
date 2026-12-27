import { $, $all, copyText, downloadTextFile, escapeHtml, setText, toast } from "../core.js?v=c0e03c4342";
import { DAY, editRows, load, localToday, save, toDay, toText, words } from "../saved.js?v=2c6fabfb91";

const KEY = "pt-student-plan";
const MAX_SUBJECTS = 20;
const MAX_DAYS = 400;

export const topicsOf = (text) => String(text || "").split(/\r?\n/).map((line) => line.replace(/^\s*(?:[-•*]|\d+[.)])\s+/, "").trim()).filter(Boolean).slice(0, 300);

// Topics are spread evenly, in order, over the free days before each exam. off has weekdays, 0 is Sunday.
export function makePlan({ subjects, start, off = [], review = 1 }) {
  const first = toDay(start);
  const days = new Map();
  const problems = [];
  const put = (day, item) => { if (!days.has(day)) days.set(day, []); days.get(day).push(item); };
  if (first === null) return { days: [], problems: ["Choose the day you start."] };
  subjects.forEach((subject, i) => {
    const name = subject.name.trim() || `Exam ${i + 1}`;
    const exam = toDay(subject.date);
    if (exam === null) { problems.push(`${name}: choose the exam date.`); return; }
    if (exam < first) { problems.push(`${name}: the exam is before the day you start.`); return; }
    if (exam - first > MAX_DAYS) { problems.push(`${name}: the exam is more than ${MAX_DAYS} days away. Choose a later start.`); return; }
    put(exam, { subject: name, kind: "exam", topic: "" });
    const topics = topicsOf(subject.topics);
    if (!topics.length) { problems.push(`${name}: write at least one topic.`); return; }
    const free = [];
    for (let day = first; day < exam; day += 1) if (!off.includes(new Date(day * DAY).getUTCDay())) free.push(day);
    if (!free.length) { problems.push(`${name}: there is no free day before the exam.`); return; }
    const last = Math.min(review, free.length - 1);
    const study = free.slice(0, free.length - last);
    topics.forEach((topic, at) => put(study[Math.floor((at * study.length) / topics.length)], { subject: name, kind: "study", topic }));
    free.slice(free.length - last).forEach((day) => put(day, { subject: name, kind: "review", topic: "" }));
  });
  return { days: [...days].sort((a, b) => a[0] - b[0]).map(([day, items]) => ({ date: toText(day), items })), problems };
}

export const describe = ({ subject, kind, topic }) => (kind === "exam" ? `${subject}: EXAM` : kind === "review" ? `${subject}: go over everything` : `${subject}: ${topic}`);

export function longDate(date, locale) {
  return new Intl.DateTimeFormat(locale, { weekday: "long", day: "numeric", month: "long", year: "numeric", timeZone: "UTC" }).format(new Date(`${date}T00:00Z`));
}

// A calendar file: lines end in CRLF and hold at most 75 bytes, as RFC 5545 asks.
export function writeCalendar(days, now = new Date()) {
  const clean = (text) => text.replace(/([\\;,])/g, "\\$1").replace(/\r?\n/g, "\\n");
  const fold = (line) => {
    const parts = [""];
    let size = 0;
    for (const char of line) {
      const bytes = new TextEncoder().encode(char).length;
      if (size + bytes > 74) { parts.push(""); size = 0; }
      parts[parts.length - 1] += char;
      size += bytes;
    }
    return parts.join("\r\n ");
  };
  const stamp = now.toISOString().replace(/[-:]|\.\d+/g, "");
  const lines = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//Pocket Tools//Study Planner//EN"];
  days.forEach(({ date, items }) => items.forEach((item, i) => lines.push(
    "BEGIN:VEVENT", `UID:${stamp}-${date}-${i}@pockettools.in`, `DTSTAMP:${stamp}`,
    `DTSTART;VALUE=DATE:${date.replaceAll("-", "")}`, `DTEND;VALUE=DATE:${toText(toDay(date) + 1).replaceAll("-", "")}`,
    `SUMMARY:${clean(describe(item))}`, "TRANSP:TRANSPARENT", "END:VEVENT",
  )));
  return `${[...lines, "END:VCALENDAR"].map(fold).join("\r\n")}\r\n`;
}

const init = (root) => {
  const old = load(KEY) || {};
  const today = localToday();
  const subjects = Array.isArray(old.subjects)
    ? old.subjects.filter((row) => row && typeof row === "object").slice(0, MAX_SUBJECTS).map((row) => ({ name: words(row.name, 80), date: words(row.date, 10), topics: words(row.topics, 20000) }))
    : [{ name: "Biology", date: toText(toDay(today) + 10), topics: "Cells\nGenetics\nEvolution\nEcology\nPlants\nThe human body" }];
  $("#sp-start", root).value = toDay(old.start) !== null && toDay(old.start) >= toDay(today) ? old.start : today;
  if (["0", "1", "2", "3"].includes(old.review)) $("#sp-review", root).value = old.review;
  $all("[data-weekday]", root).forEach((box) => { box.checked = Array.isArray(old.off) && old.off.includes(Number(box.value)); });
  let days = [];

  const draw = (row, i) => `<div class="st-row"><label class="field st-wide"><span>Exam</span><input class="input" data-field="name" maxlength="80" autocomplete="off" value="${escapeHtml(row.name)}"></label>
    <label class="field"><span>Exam date</span><input class="input" type="date" data-field="date" value="${escapeHtml(row.date)}"></label></div>
    <label class="field"><span>Topics, one per line</span><textarea class="textarea" rows="5" data-field="topics" maxlength="20000">${escapeHtml(row.topics)}</textarea></label>
    <div class="st-row"><button class="btn btn-secondary" type="button" data-remove aria-label="Remove exam ${i + 1}">Remove</button></div>`;

  const update = () => {
    const settings = { start: $("#sp-start", root).value, off: $all("[data-weekday]:checked", root).map((box) => Number(box.value)), review: Number($("#sp-review", root).value) };
    const plan = subjects.length ? makePlan({ subjects, ...settings }) : { days: [], problems: ["Add an exam to start."] };
    days = plan.days;
    const most = Math.max(0, ...days.map((day) => day.items.filter((item) => item.kind === "study").length));
    setText("#sp-note", [...plan.problems, most > 1 && `The busiest day has ${most} topics.`].filter(Boolean).join(" "), root);
    $("#sp-days", root).innerHTML = days.map((day) => `<li><strong>${escapeHtml(longDate(day.date))}</strong>${day.items.map((item) => `<span>${escapeHtml(describe(item))}</span>`).join("")}</li>`).join("");
    $("#sp-calendar", root).disabled = $("#sp-copy", root).disabled = !days.length;
    save(KEY, { subjects, ...settings, review: String(settings.review) });
  };

  const list = editRows($("#sp-exams", root), subjects, draw, update);
  $("#sp-add", root).addEventListener("click", () => {
    if (subjects.length >= MAX_SUBJECTS) { toast(`The limit is ${MAX_SUBJECTS} exams.`, "error"); return; }
    list.add({ name: "", date: "", topics: "" });
  });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#sp-copy", root).addEventListener("click", () => copyText(days.map((day) => `${longDate(day.date)}\n${day.items.map((item) => `- ${describe(item)}`).join("\n")}`).join("\n\n"), $("#sp-days", root), "Plan copied"));
  $("#sp-calendar", root).addEventListener("click", () => {
    downloadTextFile("study-plan.ics", writeCalendar(days), "text/calendar");
    toast("Calendar file saved");
  });
  update();
};

export default init;
