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
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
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
    $("#hash-status", root).className = "status-line";
    $("#hash-status", root).innerHTML = `<strong>Generated</strong> ${escapeHtml(label)} (${formatBytes(bytes.length)}).`;
    $("#hash-cards", root).innerHTML = resultGrid(results.map(([name, value]) => [name, `${value.slice(0, 18)}...`]));
    setText("#hash-output", results.map(([name, value]) => `${name}: ${value}`).join("\n"), root);
  };
  $("#hash-run", root).addEventListener("click", () => {
    setActiveAction(root, "#hash-run", ["#hash-run", "#hash-file-run"]);
    run(new TextEncoder().encode($("#hash-input", root).value), "text").catch(() => {
      $("#hash-status", root).className = "status-line error";
      $("#hash-status", root).textContent = "Couldn't hash this text.";
    });
  });
  $("#hash-file-run", root).addEventListener("click", async () => {
    setActiveAction(root, "#hash-file-run", ["#hash-run", "#hash-file-run"]);
    const file = $("#hash-file", root).files?.[0];
    if (!file) {
      $("#hash-status", root).className = "status-line error";
      $("#hash-status", root).textContent = "Choose a file first.";
      return;
    }
    const tooBig = fileTooLarge(file);
    if (tooBig) {
      $("#hash-status", root).className = "status-line error";
      $("#hash-status", root).textContent = tooBig;
      return;
    }
    const button = $("#hash-file-run", root);
    button.disabled = true;
    $("#hash-status", root).className = "status-line";
    $("#hash-status", root).innerHTML = `<strong>Hashing</strong> ${escapeHtml(file.name)}…`;
    try {
      await run(new Uint8Array(await file.arrayBuffer()), file.name);
    } catch {
      $("#hash-status", root).className = "status-line error";
      $("#hash-status", root).textContent = `Couldn't read ${file.name}. Try choosing it again.`;
    } finally {
      button.disabled = false;
    }
  });
  $("#hash-run", root).click();
};

export default init;
