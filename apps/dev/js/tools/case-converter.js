import {
  $,
  escapeHtml,
  output,
  setText,
  statGrid,
  toTitle,
  toWords,
} from "../core.js?v=6012d47006";

const init = (root) => {
  const run = () => {
    const words = toWords($("#case-input", root).value);
    // Names in code can't hold commas, quotes or other signs.
    const parts = words.join(" ").replace(/['’]/g, "").split(/[^\p{L}\p{M}\p{N}$]+/u).filter(Boolean);
    const pascal = parts.map(toTitle).join("");
    const camel = `${parts[0] || ""}${parts.slice(1).map(toTitle).join("")}`;
    const values = [
      ["camelCase", camel],
      ["PascalCase", pascal],
      ["snake_case", parts.join("_")],
      ["kebab-case", parts.join("-")],
      ["CONSTANT_CASE", parts.join("_").toUpperCase()],
      ["Title Case", words.map(toTitle).join(" ")],
      ["Sentence case", words.length ? `${toTitle(words[0])}${words.slice(1).length ? ` ${words.slice(1).join(" ")}` : ""}` : ""],
      ["dot.case", parts.join(".")]
    ];
    $("#case-stats", root).innerHTML = statGrid([["Words", String(words.length)], ["Characters", String($("#case-input", root).value.length)]]);
    $("#case-cards", root).innerHTML = values.map(([label, value]) => `<div class="mini-table-row"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>`).join("");
    setText("#case-output", values.map(([label, value]) => `${label}: ${value}`).join("\n"), root);
  };
  $("#case-input", root).addEventListener("input", run);
  run();
};

export default init;
