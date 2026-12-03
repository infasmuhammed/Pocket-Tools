import {
  $,
  formatBytes,
  fragmentToHtml,
  markdownToHtml,
  output,
  sanitizePreviewHtml,
  setText,
  statGrid,
  wordsFromText,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const update = () => {
    const input = $("#md-input", root).value;
    const html = markdownToHtml(input);
    const safeFragment = sanitizePreviewHtml(html, { openLinksInNewTab: true });
    const safeHtml = fragmentToHtml(safeFragment);
    $("#md-preview", root).replaceChildren(safeFragment);
    setText("#md-output", safeHtml, root);
    $("#md-metrics", root).innerHTML = statGrid([["Words", String(wordsFromText(input).length)], ["Characters", String(input.length)], ["HTML", formatBytes(new Blob([safeHtml]).size)]]);
  };
  $("#md-input", root).addEventListener("input", update);
  update();
};

export default init;
