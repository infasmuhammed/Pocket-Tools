import {
  $,
  $all,
  output,
  setText,
  statGrid,
  textarea,
  wordsFromText,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const run = () => {
    const text = $("#te-input", root).value;
    const chars = text.length;
    const words = wordsFromText(text).length;
    const divisor = Number($("#te-profile", root).value) || 4;
    const context = Number($("#te-context", root).value) || 8000;
    const tokens = Math.ceil(chars / divisor);
    const pct = Math.min(100, Math.round((tokens / context) * 100));
    $("#te-stats", root).innerHTML = statGrid([
      ["Characters", String(chars)],
      ["Words", String(words)],
      ["Rough tokens", String(tokens)],
      ["Context used", `${pct}%`]
    ]);
    $("#te-advice", root).textContent = tokens > context
      ? `This is roughly ${tokens - context} tokens over the selected context. Split it into sections.`
      : `Rough remaining context: ${Math.max(0, context - tokens)} tokens.`;
    setText("#te-output", [
      `Characters: ${chars}`,
      `Words: ${words}`,
      `Estimated tokens: ${tokens}`,
      `Selected context: ${context}`,
      `Approx pages: ${(words / 450).toFixed(1)}`
    ].join("\n"), root);
  };
  $all("textarea,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

export default init;
