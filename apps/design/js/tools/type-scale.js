import {
  $,
  $all,
  copyText,
  downloadTextFile,
  escapeHtml,
  setText,
} from "../core.js?v=8424b6681e";

const ROOT_PX = 16;
const round = (value, digits = 4) => Number(value.toFixed(digits));
const rem = (px) => `${round(px / ROOT_PX)}rem`;

// One line of text: `from` px on the narrow screen, `to` px on the wide one.
export function fluidSize(from, to, narrow, wide) {
  if (from === to || wide <= narrow) return rem(from);
  const slope = (to - from) / (wide - narrow);
  const start = from - slope * narrow;
  const middle = `${rem(start)} ${slope < 0 ? "-" : "+"} ${round(Math.abs(slope) * 100)}vw`;
  return `clamp(${rem(Math.min(from, to))}, ${middle}, ${rem(Math.max(from, to))})`;
}

export function sizeAt(step, width, { narrow, wide }) {
  if (wide <= narrow) return step.from;
  const part = Math.min(1, Math.max(0, (width - narrow) / (wide - narrow)));
  return step.from + (step.to - step.from) * part;
}

// Steps from the biggest to the smallest; step 0 is normal text.
export function makeScale({ from, to, ratioFrom, ratioTo, narrow, wide, up, down }) {
  const steps = [];
  for (let n = up; n >= -down; n -= 1) {
    const step = { n, from: from * ratioFrom ** n, to: to * ratioTo ** n };
    steps.push({ ...step, value: fluidSize(step.from, step.to, narrow, wide) });
  }
  return steps;
}

export const stepName = (n) => (n < 0 ? `--text-small-${-n}` : `--text-${n}`);

export function scaleCss(steps) {
  return `:root {\n${steps.map((step) => `  ${stepName(step.n)}: ${step.value};`).join("\n")}\n}\n\nbody { font-size: var(--text-0); }\n${steps.filter((step) => step.n > 0).map((step, i) => (i < 6 ? `h${i + 1} { font-size: var(${stepName(step.n)}); }\n` : "")).join("")}`;
}

export function checkScale(steps, { narrow, wide }) {
  const notes = [];
  if (wide <= narrow) notes.push("The wide screen must be wider than the narrow one, so the sizes stay the same on every screen.");
  // Above 2.5 times, text can fail to reach double size when people zoom in (WCAG 1.4.4).
  else if (steps.some((step) => Math.max(step.from, step.to) > 2.5 * Math.min(step.from, step.to))) notes.push("Some sizes grow to more than 2.5 times their smallest size. Text like that may not get twice as big when people zoom in.");
  const small = steps.filter((step) => Math.min(step.from, step.to) < 12).length;
  if (small) notes.push(`${small} size${small === 1 ? " is" : "s are"} under 12 px, which is hard to read.`);
  if (wide > narrow && steps.some((step) => step.n > 0 && step.to < step.from)) notes.push("Some headings are smaller on the wide screen than on the narrow one.");
  return notes;
}

const init = (root) => {
  const number = (id, min, max, fallback) => {
    const value = Number.parseFloat($(id, root).value);
    return Number.isFinite(value) ? Math.min(max, Math.max(min, value)) : fallback;
  };
  let css = "";
  const run = () => {
    const options = {
      from: number("#ts-from", 6, 60, 16),
      to: number("#ts-to", 6, 60, 18),
      ratioFrom: number("#ts-ratio-from", 1, 2, 1.2),
      ratioTo: number("#ts-ratio-to", 1, 2, 1.25),
      narrow: number("#ts-narrow", 200, 4000, 360),
      wide: number("#ts-wide", 200, 4000, 1240),
      up: Math.round(number("#ts-up", 1, 8, 5)),
      down: Math.round(number("#ts-down", 0, 3, 1)),
    };
    const steps = makeScale(options);
    css = scaleCss(steps);
    setText("#ts-output", css, root);
    $("#ts-checks", root).innerHTML = checkScale(steps, options).map((note) => `<li>${escapeHtml(note)}</li>`).join("");
    const slider = $("#ts-width", root);
    slider.min = Math.min(options.narrow, options.wide);
    slider.max = Math.max(options.narrow, options.wide);
    const width = Number(slider.value);
    setText("#ts-width-label", `Screen width: ${width} px`, root);
    const text = $("#ts-text", root).value.trim() || "The quick brown fox";
    $("#ts-preview", root).innerHTML = steps.map((step) => {
      const size = sizeAt(step, width, options);
      return `<li><span class="mini-label">${stepName(step.n).slice(2)} · ${round(size, 1)} px</span><div class="dz-line" style="font-size:${round(size, 2)}px">${escapeHtml(text)}</div></li>`;
    }).join("");
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  $("#ts-copy", root).addEventListener("click", () => copyText(css, $("#ts-output", root), "CSS copied"));
  $("#ts-download", root).addEventListener("click", () => downloadTextFile("type-scale.css", css, "text/css"));
  run();
};

export default init;
