import {
  $,
  escapeHtml,
  output,
  setText,
  statGrid,
  toTitle,
  toWords,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const run = () => {
    const words = toWords($("#case-input", root).value);
    const pascal = words.map(toTitle).join("");
    const camel = `${words[0] || ""}${words.slice(1).map(toTitle).join("")}`;
    const values = [
      ["camelCase", camel],
      ["PascalCase", pascal],
      ["snake_case", words.join("_")],
      ["kebab-case", words.join("-")],
      ["CONSTANT_CASE", words.join("_").toUpperCase()],
      ["Title Case", words.map(toTitle).join(" ")],
      ["Sentence case", words.length ? `${toTitle(words[0])}${words.slice(1).length ? ` ${words.slice(1).join(" ")}` : ""}` : ""],
      ["dot.case", words.join(".")]
    ];
    $("#case-stats", root).innerHTML = statGrid([["Words", String(words.length)], ["Characters", String($("#case-input", root).value.length)]]);
    $("#case-cards", root).innerHTML = values.map(([label, value]) => `<div class="mini-table-row"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>`).join("");
    setText("#case-output", values.map(([label, value]) => `${label}: ${value}`).join("\n"), root);
  };
  $("#case-input", root).addEventListener("input", run);
  run();
};

export default init;
