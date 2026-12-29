import { $, $all, registerToolCleanup, setText, statGrid } from "../core.js?v=142961e2c5";
import { load, readNumber, save } from "../saved.js?v=21eaa1b4fd";

const KEY = "pt-student-exam";
const DAY_MS = 86400000;

// Times are in seconds. check is kept free at the end for looking over the answers.
export function makePlan({ minutes, questions, check = 0, extra = 0 }) {
  if (!(minutes > 0 && minutes <= 1440) || !(questions >= 1 && questions <= 500) || !Number.isInteger(questions) || !(check >= 0) || check >= minutes) return null;
  const total = Math.round(minutes * 60 * (1 + extra / 100));
  const checking = check * 60;
  return { total, checking, questions, each: (total - checking) / questions };
}

export function writeClock(seconds) {
  const all = Math.max(0, Math.round(seconds));
  const pad = (value) => String(value).padStart(2, "0");
  return all >= 3600 ? `${Math.floor(all / 3600)}:${pad(Math.floor(all / 60) % 60)}:${pad(all % 60)}` : `${pad(Math.floor(all / 60))}:${pad(all % 60)}`;
}

// done is how many questions are finished. ahead is in seconds, and negative when behind.
export function pace(elapsed, done, plan) {
  if (done >= plan.questions) return { checking: true, ahead: plan.total - plan.checking - elapsed };
  const target = (done + 1) * plan.each;
  return { checking: false, target, ahead: target - elapsed };
}

// marks has the time at which each question was finished.
export const timesOf = (marks) => marks.map((mark, i) => mark - (marks[i - 1] || 0));

export const elapsedOf = (run, now) => Math.max(0, ((run.pausedAt || now) - run.startedAt - run.pausedFor) / 1000);

function readRun(value, now) {
  if (!value || !value.plan || typeof value.startedAt !== "number" || typeof value.pausedFor !== "number" || !Array.isArray(value.marks)) return null;
  const { total, checking, questions, each } = value.plan;
  if (![total, checking, questions, each, ...value.marks].every(Number.isFinite) || !(each > 0) || value.startedAt > now || now - value.startedAt > 2 * DAY_MS) return null;
  return value;
}

const init = (root) => {
  let run = readRun(load(KEY), Date.now());
  let timer = 0;
  let sound = null;
  let lock = null;
  let rung = new Set();

  const beep = (times) => {
    if (!sound || !$("#et-sound", root).checked) return;
    for (let i = 0; i < times; i += 1) {
      const [tone, gain, at] = [sound.createOscillator(), sound.createGain(), sound.currentTime + i * 0.35];
      tone.frequency.value = 660;
      gain.gain.setValueAtTime(0.0001, at);
      gain.gain.exponentialRampToValueAtTime(0.12, at + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, at + 0.28);
      tone.connect(gain).connect(sound.destination);
      tone.start(at);
      tone.stop(at + 0.3);
    }
  };
  // Browsers only allow sound after a press, so this runs from the buttons.
  const wake = () => {
    const Context = window.AudioContext || window.webkitAudioContext;
    if (!sound && Context) sound = new Context();
    sound?.resume?.().catch?.(() => {});
    navigator.wakeLock?.request("screen").then((value) => { lock?.release().catch(() => {}); lock = value; }).catch(() => {});
  };
  const rest = () => { lock?.release().catch(() => {}); lock = null; };

  const settings = () => {
    const value = (id) => readNumber($(`#et-${id}`, root).value);
    return makePlan({ minutes: value("minutes"), questions: value("questions"), check: value("check") || 0, extra: Number($("#et-extra", root).value) });
  };
  const words = (seconds) => { const [m, s] = [Math.floor(Math.round(seconds) / 60), Math.round(seconds) % 60]; return [m && `${m} min`, (s || !m) && `${s} s`].filter(Boolean).join(" "); };

  const setup = () => {
    const plan = settings();
    $("#et-start", root).disabled = !plan;
    setText("#et-plan", plan ? `${words(plan.each)} for each question${plan.checking ? `, and ${words(plan.checking)} at the end to check` : ""}. ${words(plan.total)} in all.` : "Type the minutes and the number of questions. The time to check has to be shorter than the exam.", root);
  };

  const finish = () => {
    window.clearInterval(timer);
    rest();
    const elapsed = Math.min(run.plan.total, elapsedOf(run, Date.now()));
    const times = timesOf(run.marks);
    const over = times.map((time, i) => ({ time, name: i + 1 })).filter((item) => item.time > run.plan.each).sort((a, b) => b.time - a.time);
    $("#et-stats", root).innerHTML = statGrid([["Time used", words(elapsed)], ["Questions done", `${times.length} of ${run.plan.questions}`], ["Average", times.length ? words(run.marks.at(-1) / times.length) : "–"]]);
    setText("#et-slow", !times.length ? "" : over.length ? `Longer than planned: ${over.slice(0, 8).map((item) => `question ${item.name} (${words(item.time)})`).join(", ")}${over.length > 8 ? ` and ${over.length - 8} more` : ""}.` : "Every question you finished was within its time.", root);
    run = null;
    save(KEY, null);
    show();
    $("#et-result", root).hidden = false;
    $("#et-again", root).focus();
  };

  const tick = () => {
    if (!run) return;
    const elapsed = elapsedOf(run, Date.now());
    const left = run.plan.total - elapsed;
    if (left <= 0) { beep(4); finish(); return; }
    for (const minutes of [10, 5, 1]) {
      if (left <= minutes * 60 && run.plan.total > minutes * 120 && !rung.has(minutes)) {
        rung.add(minutes);
        if (left > minutes * 60 - 3) { beep(1); setText("#et-warn", `${minutes} minute${minutes === 1 ? "" : "s"} left.`, root); }
      }
    }
    const state = pace(elapsed, run.marks.length, run.plan);
    setText("#et-left", writeClock(Math.ceil(left)), root);
    setText("#et-now", state.checking ? "All done. Check your answers." : `Question ${run.marks.length + 1} of ${run.plan.questions}`, root);
    setText("#et-pace", state.checking ? "" : state.ahead >= 0 ? `${writeClock(state.ahead)} left for this one` : `${writeClock(-state.ahead)} over. Move on and come back later.`, root);
    $("#et-bar", root).value = Math.min(1, elapsed / run.plan.total);
  };

  function show() {
    $("#et-setup", root).hidden = Boolean(run);
    $("#et-run", root).hidden = !run;
    if (run) $("#et-result", root).hidden = true;
    if (!run) { setup(); return; }
    setText("#et-pause", run.pausedAt ? "Continue" : "Pause", root);
    $("#et-next", root).disabled = Boolean(run.pausedAt) || run.marks.length >= run.plan.questions;
    $("#et-back", root).disabled = Boolean(run.pausedAt) || !run.marks.length;
    window.clearInterval(timer);
    if (!run.pausedAt) timer = window.setInterval(tick, 250);
    tick();
  }
  const change = () => { save(KEY, run); show(); };

  $("#et-start", root).addEventListener("click", () => {
    const plan = settings();
    if (!plan) return;
    wake();
    rung = new Set();
    setText("#et-warn", "", root);
    run = { plan, startedAt: Date.now(), pausedAt: 0, pausedFor: 0, marks: [] };
    change();
    $("#et-next", root).focus();
  });
  $("#et-next", root).addEventListener("click", () => { run.marks.push(elapsedOf(run, Date.now())); change(); });
  $("#et-back", root).addEventListener("click", () => { run.marks.pop(); change(); });
  $("#et-pause", root).addEventListener("click", () => {
    if (run.pausedAt) { run.pausedFor += Date.now() - run.pausedAt; run.pausedAt = 0; wake(); } else { run.pausedAt = Date.now(); rest(); }
    change();
  });
  $("#et-stop", root).addEventListener("click", finish);
  $("#et-again", root).addEventListener("click", () => { $("#et-result", root).hidden = true; $("#et-minutes", root).focus(); });
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", setup));
  Object.assign($("#et-left", root).style, { fontSize: "clamp(3rem, 16vw, 6rem)", fontWeight: "700", lineHeight: "1.1", fontVariantNumeric: "tabular-nums" });
  const back = () => { if (!document.hidden && run && !run.pausedAt) { tick(); if (sound) wake(); } };
  document.addEventListener("visibilitychange", back);
  registerToolCleanup(() => {
    window.clearInterval(timer);
    document.removeEventListener("visibilitychange", back);
    rest();
    sound?.close?.().catch?.(() => {});
  });
  show();
};

export default init;
