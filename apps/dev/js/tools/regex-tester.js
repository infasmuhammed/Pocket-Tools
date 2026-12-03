import {
  $,
  $all,
  debounce,
  escapeHtml,
  output,
  registerToolCleanup,
  runRegexWorker,
  setText,
  stopActiveRegexWorker,
  textarea,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  let runId = 0;
  registerToolCleanup(() => {
    runId += 1;
    stopActiveRegexWorker();
  });

  const renderMatches = (matches, flags, text) => {
    $("#rx-status", root).className = "status-line";
    $("#rx-status", root).innerHTML = `<strong>${matches.length} ${matches.length === 1 ? "match" : "matches"}</strong> Pattern compiled with /${escapeHtml(flags)}.${flags.includes("g") ? "" : " Add g to scan every match."}`;
    setText("#rx-output", JSON.stringify(matches, null, 2), root);
    let last = 0;
    const parts = [];
    matches.forEach((match) => {
      parts.push(escapeHtml(text.slice(last, match.index)));
      parts.push(`<mark>${escapeHtml(match.match)}</mark>`);
      last = match.index + match.match.length;
    });
    parts.push(escapeHtml(text.slice(last)));
    $("#rx-preview", root).innerHTML = parts.join("") || "No test text.";
  };

  const run = async () => {
    const id = ++runId;
    const text = $("#rx-text", root).value;
    try {
      const rawFlags = [...new Set($("#rx-flags", root).value.replace(/[^dgimsuvy]/g, "").split(""))].join("");
      const flags = rawFlags;
      const pattern = $("#rx-pattern", root).value;
      $("#rx-status", root).className = "status-line";
      $("#rx-status", root).innerHTML = "<strong>Running</strong> Testing pattern in a worker.";
      const matches = await runRegexWorker(pattern, flags, text);
      if (id !== runId) return;
      renderMatches(matches, flags, text);
    } catch (error) {
      if (id !== runId) return;
      $("#rx-status", root).className = "status-line error";
      $("#rx-status", root).textContent = error.message;
      setText("#rx-output", error.message, root);
      $("#rx-preview", root).textContent = text;
    }
  };
  const debouncedRun = debounce(run, 120);
  $all("input,textarea", root).forEach((element) => element.addEventListener("input", debouncedRun));
  run();
};

export default init;
