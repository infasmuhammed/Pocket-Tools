import {
  $,
  $all,
  bytesToHex,
  csvEscape,
  debounce,
  flashAction,
  output,
  randomAlphabetId,
  setText,
  statGrid,
  uuidv4,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const run = () => {
    const count = Math.max(1, Math.min(200, Number($("#uuid-count", root).value) || 1));
    const mode = $("#uuid-mode", root).value;
    const prefix = $("#uuid-prefix", root).value;
    const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const makeShort = () => randomAlphabetId(12, alphabet);
    const makeHex = () => bytesToHex(crypto.getRandomValues(new Uint8Array(12)));
    const ids = Array.from({ length: count }, () => `${prefix}${mode === "short" ? makeShort() : mode === "hex" ? makeHex() : uuidv4()}`);
    const format = $("#uuid-format", root).value;
    $("#uuid-stats", root).innerHTML = statGrid([["Generated", String(ids.length)], ["Mode", mode.toUpperCase()], ["Unique", String(new Set(ids).size)]]);
    setText("#uuid-output", format === "json" ? JSON.stringify(ids, null, 2) : format === "csv" ? ids.map((id) => csvEscape(id)).join(",\n") : ids.join("\n"), root);
  };
  $("#uuid-run", root).addEventListener("click", () => {
    flashAction($("#uuid-run", root));
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  run();
};

export default init;
