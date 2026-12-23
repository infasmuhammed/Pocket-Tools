import {
  $,
  base64ToBytes,
  bytesToBase64,
  escapeHtml,
  fileToDataUrl,
  fileTooLarge,
  flashAction,
  formatBytes,
  output,
  setActiveAction,
  setText,
  statGrid,
} from "../core.js?v=35a46596cb";

const init = (root) => {
  const setResult = (value, sourceBytes = 0, label = "Ready") => {
    setText("#b64-output", value, root);
    $("#b64-status", root).className = "status-line";
    $("#b64-status", root).innerHTML = `<strong>${escapeHtml(label)}</strong> ${formatBytes(new Blob([value]).size)} output.`;
    $("#b64-metrics", root).innerHTML = statGrid([
      ["Input", formatBytes(sourceBytes)],
      ["Output", formatBytes(new Blob([value]).size)],
      ["Mode", $("#b64-mode", root).value === "url" ? "URL-safe" : "Standard"]
    ]);
  };

  const applyMode = (value) => $("#b64-mode", root).value === "url"
    ? value.replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/g, "")
    : value;

  $("#b64-encode", root).addEventListener("click", () => {
    setActiveAction(root, "#b64-encode", ["#b64-encode", "#b64-decode", "#b64-file-run"]);
    const text = $("#b64-input", root).value;
    const bytes = new TextEncoder().encode(text);
    setResult(applyMode(bytesToBase64(bytes)), bytes.length, "Encoded text");
  });
  $("#b64-decode", root).addEventListener("click", () => {
    setActiveAction(root, "#b64-decode", ["#b64-encode", "#b64-decode", "#b64-file-run"]);
    try {
      const bytes = base64ToBytes($("#b64-input", root).value);
      setResult(new TextDecoder().decode(bytes), bytes.length, "Decoded text");
    } catch (error) {
      $("#b64-status", root).className = "status-line error";
      $("#b64-status", root).textContent = "Invalid Base64 input.";
      setText("#b64-output", error.message, root);
    }
  });
  $("#b64-file-run", root).addEventListener("click", async () => {
    setActiveAction(root, "#b64-file-run", ["#b64-encode", "#b64-decode", "#b64-file-run"]);
    const file = $("#b64-file", root).files?.[0];
    if (!file) {
      $("#b64-status", root).className = "status-line error";
      $("#b64-status", root).textContent = "Choose a file first.";
      return;
    }
    // Base64 text is a third bigger than the file and is shown on the page.
    const tooBig = fileTooLarge(file, 25);
    if (tooBig) {
      $("#b64-status", root).className = "status-line error";
      $("#b64-status", root).textContent = tooBig;
      return;
    }
    try {
      $("#b64-status", root).className = "status-line";
      $("#b64-status", root).innerHTML = `<strong>Encoding</strong> Reading ${escapeHtml(file.name)} with the browser file reader.`;
      const dataUrl = await fileToDataUrl(file);
      const marker = ";base64,";
      const markerIndex = dataUrl.indexOf(marker);
      if (markerIndex === -1) throw new Error("FileReader did not return Base64 data.");
      const prefix = dataUrl.slice(0, markerIndex + marker.length);
      const base = dataUrl.slice(markerIndex + marker.length);
      setResult(`${prefix}${applyMode(base)}`, file.size, `Encoded ${file.name}`);
    } catch (error) {
      if (!$("#b64-status", root)) return; // the tool was closed while the file was read
      $("#b64-status", root).className = "status-line error";
      $("#b64-status", root).textContent = `Couldn't read ${file.name}. Try choosing it again.`;
    }
  });
  $("#b64-swap", root).addEventListener("click", () => {
    flashAction($("#b64-swap", root));
    $("#b64-input", root).value = $("#b64-output", root).textContent;
    $("#b64-input", root).focus();
  });
  $("#b64-encode", root).click();
};

export default init;
