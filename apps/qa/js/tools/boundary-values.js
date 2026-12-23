import {
  $,
  $all,
  copyText,
  csvEscape,
  escapeHtml,
  setStatus,
  statGrid,
} from "../core.js?v=35a46596cb";

const DAY = 86400000;

const decimals = (text) => (String(text).trim().split(".")[1] || "").length;
// Works in whole units of 10^-places, so 0.1 + 0.2 style errors never show up.
export function numberBoundaries(minText, maxText, stepText) {
  const [min, max, step] = [minText, maxText, stepText].map((text) => String(text).trim());
  if ([min, max, step].some((text) => !/^-?\d+(\.\d+)?$/.test(text))) throw new Error("Enter plain numbers, such as 1, -5 or 0.01.");
  const places = Math.max(decimals(min), decimals(max), decimals(step));
  const toUnits = (text) => {
    const negative = text.startsWith("-");
    const [whole, part = ""] = text.replace("-", "").split(".");
    const units = BigInt(whole + part.padEnd(places, "0"));
    return negative ? -units : units;
  };
  const show = (units) => {
    const digits = (units < 0n ? -units : units).toString().padStart(places + 1, "0");
    return `${units < 0n ? "-" : ""}${places ? `${digits.slice(0, -places)}.${digits.slice(-places)}` : digits}`;
  };
  return boundaries(toUnits(min), toUnits(max), toUnits(step), show);
}

export function dateBoundaries(minText, maxText) {
  const parse = (text) => {
    const time = Date.parse(`${text}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || !Number.isFinite(time)) throw new Error("Choose both dates.");
    return BigInt(time / DAY);
  };
  return boundaries(parse(minText), parse(maxText), 1n, (days) => {
    const date = new Date(Number(days) * DAY);
    return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
  });
}

function boundaries(min, max, step, show) {
  if (step <= 0n) throw new Error("The step must be more than 0.");
  if (min > max) throw new Error("The minimum is larger than the maximum.");
  const middle = min + ((max - min) / 2n / step) * step;
  const candidates = [
    [min - step, "Just below the minimum"], [min, "Minimum"], [min + step, "Just above the minimum"],
    [middle, "Middle"],
    [max - step, "Just below the maximum"], [max, "Maximum"], [max + step, "Just above the maximum"],
  ];
  const rows = new Map();
  for (const [value, why] of candidates) {
    const key = value.toString();
    // In a tiny range one value can play two parts, e.g. minimum and maximum.
    if (rows.has(key)) {
      if (why !== "Middle") rows.get(key).why.push(why.toLowerCase());
    } else rows.set(key, { value, why: [why] });
  }
  return [...rows.values()].sort((a, b) => (a.value < b.value ? -1 : a.value > b.value ? 1 : 0))
    .map((row) => ({ value: show(row.value), valid: row.value >= min && row.value <= max, why: row.why.join(", ") }));
}

export function lengthBoundaries(minText, maxText, pattern = "a") {
  const chars = [...(pattern || "a")].filter((char) => char.length === 1);
  if (!chars.length) chars.push("a");
  return numberBoundaries(minText, maxText, "1").filter((row) => Number(row.value) >= 0).map((row) => {
    const length = Number(row.value);
    if (!Number.isInteger(length) || length > 100001) throw new Error("Text length must be a whole number up to 100,000.");
    return { ...row, length, text: Array.from({ length }, (_, i) => chars[i % chars.length]).join("") };
  });
}

const init = (root) => {
  let rows = [];
  const type = () => $("#bv-type", root).value;
  const run = () => {
    $all("[data-for]", root).forEach((element) => { element.hidden = !element.dataset.for.split(" ").includes(type()); });
    const status = $("#bv-status", root);
    try {
      const min = $("#bv-min", root).value;
      const max = $("#bv-max", root).value;
      rows = type() === "date" ? dateBoundaries($("#bv-from", root).value, $("#bv-to", root).value)
        : type() === "length" ? lengthBoundaries(min, max, $("#bv-pattern", root).value)
          : numberBoundaries(min, max, $("#bv-step", root).value);
      setStatus(status, "ok", "Ready.", "Try each value and check the result matches.");
    } catch (error) {
      rows = [];
      setStatus(status, "error", "Check the limits.", error.message);
    }
    $("#bv-stats", root).innerHTML = rows.length ? statGrid([["Values", String(rows.length)], ["Should pass", String(rows.filter((row) => row.valid).length)], ["Should be refused", String(rows.filter((row) => !row.valid).length)]]) : "";
    $("#bv-rows", root).innerHTML = rows.map((row, i) => {
      const shown = type() === "length" ? `${row.length} characters` : row.value;
      return `<li class="ui-card qa-value"><div><strong>${escapeHtml(shown)}</strong><small>${escapeHtml(row.why)} · ${row.valid ? "should be accepted" : "should be refused"}</small></div><button type="button" class="btn btn-secondary" data-row="${i}" aria-label="Copy ${escapeHtml(shown)}"${row.text === "" ? " disabled" : ""}>${row.text === "" ? "Empty" : "Copy"}</button></li>`;
    }).join("");
    $("#bv-copy", root).disabled = !rows.length;
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  $("#bv-rows", root).addEventListener("click", (event) => {
    const button = event.target.closest("[data-row]");
    if (button) copyText(rows[Number(button.dataset.row)].text ?? rows[Number(button.dataset.row)].value);
  });
  $("#bv-copy", root).addEventListener("click", () => {
    const length = type() === "length";
    copyText([["value", "expected", "why"], ...rows.map((row) => [length ? `${row.length} characters` : row.value, row.valid ? "accept" : "refuse", row.why])].map((row) => row.map((cell) => csvEscape(cell)).join(",")).join("\n"), null, "Table copied as CSV");
  });
  run();
};

export default init;
