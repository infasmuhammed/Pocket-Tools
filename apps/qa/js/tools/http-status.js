import {
  $,
  copyText,
  escapeHtml,
} from "../core.js?v=2c1b3a4886";

// [code, name, meaning, what to test]
export const STATUSES = [
  [100, "Continue", "The server is ready for the request body.", "Large uploads that send Expect: 100-continue."],
  [101, "Switching Protocols", "The connection is changing, usually to WebSocket.", "Live features connect, and reconnect after a drop."],
  [103, "Early Hints", "Links the browser can start loading before the full answer.", "The page still works where this is ignored."],
  [200, "OK", "The request worked.", "The body is right too, not an error message with a 200."],
  [201, "Created", "Something new was made.", "A Location header or ID comes back, and the item exists."],
  [202, "Accepted", "The work will be done later.", "There is a way to see progress and failure."],
  [204, "No Content", "It worked and there is nothing to send back.", "The body is empty and the screen still updates."],
  [206, "Partial Content", "Part of a file, asked for with a Range header.", "Video seeking and paused downloads."],
  [301, "Moved Permanently", "The address has changed for good.", "One hop, right place, and the query string is kept."],
  [302, "Found", "The address is different for now.", "After sign-in you land on the page you asked for."],
  [303, "See Other", "Look at another address with GET.", "Refreshing after a form does not send it again."],
  [304, "Not Modified", "The saved copy is still good.", "New content shows after a release."],
  [307, "Temporary Redirect", "Moved for now; keep the same method and body.", "A POST stays a POST."],
  [308, "Permanent Redirect", "Moved for good; keep the same method and body.", "A POST stays a POST."],
  [400, "Bad Request", "The request is malformed.", "Broken JSON, wrong types and missing fields each say what is wrong."],
  [401, "Unauthorized", "Not signed in, or the token is not valid.", "Missing, expired and changed tokens."],
  [402, "Payment Required", "Rarely used; some APIs use it for billing.", "The message explains what to pay for."],
  [403, "Forbidden", "Signed in, but not allowed.", "Open another user's item by changing the ID."],
  [404, "Not Found", "Nothing is at this address.", "Deleted items, wrong IDs and a helpful error page."],
  [405, "Method Not Allowed", "The address exists but not for this method.", "The Allow header lists what works."],
  [406, "Not Acceptable", "It cannot answer in the format asked for.", "Send an Accept header it does not support."],
  [408, "Request Timeout", "The client took too long to send the request.", "Slow connections."],
  [409, "Conflict", "It clashes with the current state.", "Two people edit the same item, or an email is used twice."],
  [410, "Gone", "It was here and has been removed for good.", "Old links explain this."],
  [411, "Length Required", "The Content-Length header is missing.", "Send a body without it."],
  [412, "Precondition Failed", "A condition such as If-Match was not met.", "Save with an old version tag."],
  [413, "Content Too Large", "The body is over the limit.", "Files at the limit and one byte over."],
  [414, "URI Too Long", "The address is too long.", "Very long searches and filters."],
  [415, "Unsupported Media Type", "The body is in a format it does not take.", "Send the wrong Content-Type."],
  [416, "Range Not Satisfiable", "The part of the file asked for does not exist.", "Ask for bytes past the end."],
  [418, "I'm a teapot", "An old joke that some servers use to refuse bots.", "Usually nothing."],
  [421, "Misdirected Request", "The request reached a server that cannot answer it.", "Shared certificates and proxies."],
  [422, "Unprocessable Content", "The format is fine but the values are not.", "Each field error names its field."],
  [423, "Locked", "The item is locked.", "Edit while someone else has it open."],
  [425, "Too Early", "The server will not risk a repeated request.", "The client tries again."],
  [426, "Upgrade Required", "A newer protocol or version is needed.", "Old app versions show an update message."],
  [428, "Precondition Required", "The request must include a condition.", "Save without If-Match."],
  [429, "Too Many Requests", "The rate limit was reached.", "Retry-After is sent and the app waits for it."],
  [431, "Request Header Fields Too Large", "The headers or cookies are too big.", "Very large cookies."],
  [451, "Unavailable For Legal Reasons", "Blocked by a legal demand.", "The page explains why."],
  [500, "Internal Server Error", "Something broke on the server.", "No stack trace or secrets are shown."],
  [501, "Not Implemented", "The server does not support this method.", "Unusual methods."],
  [502, "Bad Gateway", "A server in front got a bad answer from the one behind.", "Restart the app server while using it."],
  [503, "Service Unavailable", "Overloaded or down for maintenance.", "The maintenance page shows, with Retry-After."],
  [504, "Gateway Timeout", "The server behind took too long.", "Slow reports and searches."],
  [505, "HTTP Version Not Supported", "That HTTP version is not supported.", "Usually nothing."],
  [507, "Insufficient Storage", "There is no room to save it.", "A full disk or quota gives a clear message."],
  [508, "Loop Detected", "The server found an endless loop.", "Folders or links that point at each other."],
  [511, "Network Authentication Required", "The network wants a sign-in, such as hotel Wi-Fi.", "The app does not treat it as its own data."],
];

const init = (root) => {
  const render = () => {
    const query = $("#hs-search", root).value.trim().toLowerCase();
    const group = $("#hs-group", root).value;
    const rows = STATUSES.filter(([code, ...rest]) => (group === "all" || String(code)[0] === group) && (!query || `${code} ${rest.join(" ")}`.toLowerCase().includes(query)));
    $("#hs-list", root).innerHTML = rows.map(([code, name, meaning, test]) => `<li class="ui-card qa-value"><div><strong>${code} ${escapeHtml(name)}</strong><p>${escapeHtml(meaning)}</p><small>Test: ${escapeHtml(test)}</small></div><button type="button" class="btn btn-secondary" data-code="${code}" aria-label="Copy ${code} ${escapeHtml(name)}">Copy</button></li>`).join("");
    $("#hs-count", root).textContent = rows.length ? `${rows.length} ${rows.length === 1 ? "code" : "codes"}` : "No codes match. Try a number or a word.";
  };
  $("#hs-search", root).addEventListener("input", render);
  $("#hs-group", root).addEventListener("input", render);
  $("#hs-list", root).addEventListener("click", (event) => {
    const button = event.target.closest("[data-code]");
    if (!button) return;
    const [code, name] = STATUSES.find(([value]) => String(value) === button.dataset.code);
    copyText(`${code} ${name}`);
  });
  render();
};

export default init;
