import {
  $,
  bytesToHex,
  escapeHtml,
  fileTooLarge,
  formatBytes,
  output,
  resultGrid,
  setActiveAction,
  setText,
} from "../core.js?v=0aa1153c75";

const init = (root) => {
  // Hashing is async: the user may switch tools before it ends, which removes
  // these elements. Then there is nothing to update.
  const status = (className, text, html) => {
    const el = $("#hash-status", root);
    if (!el) return;
    el.className = className;
    if (html) el.innerHTML = html;
    else el.textContent = text;
  };
  const run = async (bytes, label) => {
    if (!crypto.subtle) {
      setText("#hash-output", "Web Crypto is not available in this browser context.", root);
      return;
    }
    const algorithms = ["SHA-1", "SHA-256", "SHA-384", "SHA-512"];
    const results = [];
    for (const algorithm of algorithms) {
      results.push([algorithm, bytesToHex(await crypto.subtle.digest(algorithm, bytes))]);
    }
    if (!$("#hash-cards", root)) return;
    status("status-line", "", `<strong>Generated</strong> ${escapeHtml(label)} (${formatBytes(bytes.length)}).`);
    $("#hash-cards", root).innerHTML = resultGrid(results.map(([name, value]) => [name, `${value.slice(0, 18)}...`]));
    setText("#hash-output", results.map(([name, value]) => `${name}: ${value}`).join("\n"), root);
  };
  $("#hash-run", root).addEventListener("click", () => {
    setActiveAction(root, "#hash-run", ["#hash-run", "#hash-file-run"]);
    run(new TextEncoder().encode($("#hash-input", root).value), "text").catch(() => {
      status("status-line error", "Couldn't hash this text.");
    });
  });
  $("#hash-file-run", root).addEventListener("click", async () => {
    setActiveAction(root, "#hash-file-run", ["#hash-run", "#hash-file-run"]);
    const file = $("#hash-file", root).files?.[0];
    if (!file) {
      status("status-line error", "Choose a file first.");
      return;
    }
    const tooBig = fileTooLarge(file);
    if (tooBig) {
      status("status-line error", tooBig);
      return;
    }
    const button = $("#hash-file-run", root);
    button.disabled = true;
    status("status-line", "", `<strong>Hashing</strong> ${escapeHtml(file.name)}…`);
    try {
      await run(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch {
      status("status-line error", `Couldn't read ${file.name}. Try choosing it again.`);
    } finally {
      button.disabled = false;
    }
  });
  $("#hash-run", root).click();
};

export default init;
