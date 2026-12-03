import {
  $,
  escapeHtml,
  output,
  resultGrid,
  searchParamsToObject,
  setActiveAction,
  setText,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const setStatus = (text, error = false) => {
    $("#url-status", root).className = `status-line${error ? " error" : ""}`;
    $("#url-status", root).textContent = text;
  };
  $("#url-encode", root).addEventListener("click", () => {
    setActiveAction(root, "#url-encode", ["#url-encode", "#url-decode", "#url-encode-uri", "#url-parse"]);
    const value = encodeURIComponent($("#url-input", root).value);
    setText("#url-output", value, root);
    setStatus("Encoded as a URL component.");
  });
  $("#url-decode", root).addEventListener("click", () => {
    setActiveAction(root, "#url-decode", ["#url-encode", "#url-decode", "#url-encode-uri", "#url-parse"]);
    try {
      setText("#url-output", decodeURIComponent($("#url-input", root).value), root);
      setStatus("Decoded component successfully.");
    } catch {
      setText("#url-output", "Invalid encoded URL text", root);
      setStatus("Invalid encoded URL text.", true);
    }
  });
  $("#url-encode-uri", root).addEventListener("click", () => {
    setActiveAction(root, "#url-encode-uri", ["#url-encode", "#url-decode", "#url-encode-uri", "#url-parse"]);
    setText("#url-output", encodeURI($("#url-input", root).value), root);
    setStatus("Encoded full URL while keeping URL separators readable.");
  });
  $("#url-parse", root).addEventListener("click", () => {
    setActiveAction(root, "#url-parse", ["#url-encode", "#url-decode", "#url-encode-uri", "#url-parse"]);
    try {
      const url = new URL($("#url-input", root).value);
      const params = [...url.searchParams.entries()];
      $("#url-details", root).innerHTML = resultGrid([
        ["Protocol", url.protocol || "-"],
        ["Origin", url.origin],
        ["Path", url.pathname || "/"],
        ["Params", String(params.length)]
      ]);
      $("#url-params", root).innerHTML = params.length
        ? params.map(([key, value]) => `<div class="mini-table-row"><span>${escapeHtml(key)}</span><code>${escapeHtml(value)}</code></div>`).join("")
        : `<div class="empty-state">No query parameters.</div>`;
      setText("#url-output", JSON.stringify({
        protocol: url.protocol,
        origin: url.origin,
        host: url.host,
        pathname: url.pathname,
        search: searchParamsToObject(url.searchParams),
        hash: url.hash
      }, null, 2), root);
      setStatus("URL parsed successfully.");
    } catch (error) {
      setText("#url-output", "Invalid URL", root);
      $("#url-details", root).innerHTML = "";
      $("#url-params", root).innerHTML = "";
      setStatus(error.message, true);
    }
  });
  $("#url-parse", root).click();
};

export default init;
