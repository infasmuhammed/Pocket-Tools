import {
  $,
  escapeHtml,
  fallbackCopyText,
  showManualCopy,
  toast,
} from "../core.js?v=2c1b3a4886";

// [name, value, what to look for]
export const GROUPS = [
  ["Text and languages", [
    ["Emoji", "Hello 👋🏽 👨‍👩‍👧‍👦 🇯🇵", "Saved and shown whole, and counted sensibly"],
    ["Accents", "Zoë Ångström Đặng façade", "Not turned into ? or Ã«"],
    ["Combining accents", "Cafe\u0301", "Search should match the single-character version, Café"],
    ["Right to left", "مرحبا بالعالم", "Reads right to left and does not break the layout"],
    ["Mixed direction", "Order 123 שלום (open)", "Brackets and numbers stay in place"],
    ["Chinese and Japanese", "漢字テスト 测试", "Shown with the right font, no boxes"],
    ["Rare character", "𠮷野家 𝒳", "Characters outside the basic range are kept"],
    ["Upper case changes length", "Straße İstanbul", "ß becomes SS and İ is not I"],
    ["Stacked marks", "Z\u0351\u036b\u0343a\u0363\u0369l\u0348\u0373g\u0349\u0353o\u034c\u0351", "Does not cover the lines above"],
  ]],
  ["Names", [
    ["Apostrophe", "Siobhán O'Brien", "Saved as typed, with no error"],
    ["Hyphen and particles", "Anne-Marie van der Berg", "Not split or re-capitalised"],
    ["One letter", "O", "A minimum of 2 letters would be wrong"],
    ["The word null", "Null", "Treated as a real surname"],
    ["Very long name", "Wolfeschlegelsteinhausenbergerdorff", "Wraps or shortens neatly"],
  ]],
  ["Spaces and empty", [
    ["One space", " ", "A required field should not accept it"],
    ["Spaces around text", "  padded  ", "Trimmed, or matched on search"],
    ["Tab and line break", "line one\n\tline two", "Allowed or refused on purpose"],
    ["Non-breaking space", "10\u00a0000", "Often pasted from documents"],
    ["Zero-width space", "pass\u200bword", "Looks normal but is not equal to password"],
    ["Direction override", "report\u202efdp.exe", "File names can look like another type"],
  ]],
  ["Numbers", [
    ["Zero", "0", "Not treated as empty"],
    ["Negative", "-1", "Quantities and prices refuse it"],
    ["Minus zero", "-0", "Shown as 0"],
    ["Leading zeros", "007", "Kept in codes and postcodes"],
    ["Rounding", "0.1 + 0.2", "Totals show 0.30, not 0.30000000000000004"],
    ["Comma decimal", "1.234,56", "Common in Europe"],
    ["Exponent", "1e5", "Number fields accept this"],
    ["Over 32 bits", "2147483648", "One more than the largest 32-bit whole number"],
    ["Over the safe limit", "9007199254740993", "JavaScript rounds it to ...992"],
    ["Not a number", "NaN", "Should never reach the screen"],
  ]],
  ["Dates", [
    ["Leap day", "2028-02-29", "Accepted"],
    ["Not a leap day", "2027-02-29", "Refused, not moved to 1 March"],
    ["1900 was not a leap year", "1900-02-29", "Refused"],
    ["Day or month first", "03/04/2027", "3 April or March 4: is it clear?"],
    ["End of year", "2027-12-31T23:59:59Z", "May show as next year in some time zones"],
    ["Before 1970", "1969-12-31", "Negative timestamp"],
    ["After 2038", "2038-01-19T03:14:08Z", "Overflows 32-bit timestamps"],
    ["Clock change", "2027-03-14T02:30:00 America/New_York", "This local time does not exist"],
  ]],
  ["Emails and links", [
    ["Plus address", "name+test@example.com", "Valid"],
    ["Long ending", "name@example.photography", "Valid"],
    ["Subdomain", "name@mail.example.co.uk", "Valid"],
    ["Apostrophe in email", "o'brien@example.com", "Valid"],
    ["No domain ending", "name@example", "Usually refused"],
    ["Two dots", "name..test@example.com", "Not valid"],
    ["Link with symbols", "https://example.com/a%20b?q=a&b=c#top", "Kept exactly"],
    ["Script link", "javascript:alert(1)", "Must never become a clickable link"],
  ]],
  ["Code-like text", [
    ["HTML", "<b>bold</b>", "Shown as text, not in bold"],
    ["Script tag", "<script>alert(1)</script>", "Shown as text. Nothing pops up"],
    ["Image handler", "<img src=x onerror=alert(1)>", "Shown as text. Nothing pops up"],
    ["Quote", "' OR '1'='1", "No database error and no extra results"],
    ["Template", "{{7*7}} ${7*7}", "Shown as typed, not 49"],
    ["Spreadsheet formula", "=1+1", "Exported CSV should not run it as a formula"],
    ["Path", "../../etc/passwd", "Refused in file names"],
    ["Percent signs", "100% %s %d %00", "Saved and shown as typed"],
  ]],
  ["File names", [
    ["Spaces and symbols", "my file (1) & final #2.pdf", "Uploads and downloads with the same name"],
    ["Emoji", "photo 📷.jpg", "Name is kept"],
    ["Two endings", "invoice.pdf.exe", "Checked by the last ending or the content"],
    ["No ending", "README", "Handled"],
    ["Reserved on Windows", "CON.txt", "Cannot be saved on Windows"],
    ["Capital ending", "PHOTO.JPG", "Accepted the same as .jpg"],
  ]],
];

// Counts what a person sees as one character where the browser supports it.
export function measure(text) {
  const graphemes = typeof Intl !== "undefined" && Intl.Segmenter ? [...new Intl.Segmenter("en", { granularity: "grapheme" }).segment(text)].length : [...text].length;
  return { graphemes, units: text.length, bytes: new TextEncoder().encode(text).length };
}

export function longText(pattern, length) {
  const parts = [...(pattern || "a")];
  let out = "";
  // Length is in JavaScript units (what maxlength counts); a pair is never cut in half.
  for (let i = 0; out.length + parts[i % parts.length].length <= length; i += 1) out += parts[i % parts.length];
  return out.padEnd(length, "a");
}

// Shows invisible characters, so "one space" is not an empty box.
const visible = (value) => escapeHtml(value)
  .replace(/\n/g, "↵\n").replace(/\t/g, "⇥ ").replace(/\u00a0/g, "⍽").replace(/\u200b/g, "[ZWSP]").replace(/\u202e/g, "[RLO]")
  .replace(/^ +| +$/g, (spaces) => "␣".repeat(spaces.length));

// copyText() in core.js refuses blank text; here a blank value is the point.
async function copyExact(text) {
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(text);
      toast("Copied");
      return;
    }
  } catch {}
  try {
    if (fallbackCopyText(text)) { toast("Copied"); return; }
  } catch {}
  showManualCopy(text);
}

const init = (root) => {
  const group = $("#ec-group", root);
  group.innerHTML = `<option value="all">All</option>${GROUPS.map(([name], i) => `<option value="${i}">${escapeHtml(name)}</option>`).join("")}`;
  const list = $("#ec-list", root);
  const render = () => {
    const query = $("#ec-search", root).value.trim().toLowerCase();
    let shown = 0;
    list.innerHTML = GROUPS.map(([name, items], g) => {
      if (group.value !== "all" && group.value !== String(g)) return "";
      const rows = items.map((item, i) => [item, i]).filter(([item]) => !query || `${name} ${item.join(" ")}`.toLowerCase().includes(query));
      shown += rows.length;
      if (!rows.length) return "";
      return `<section class="panel"><div class="panel-title"><h3>${escapeHtml(name)}</h3></div><ul class="qa-list">${rows.map(([[label, value, look], i]) => {
        const size = measure(value);
        return `<li class="ui-card qa-value"><div><strong>${escapeHtml(label)}</strong><code><bdi>${visible(value)}</bdi></code><small>${escapeHtml(look)} · ${size.graphemes} characters, ${size.bytes} bytes</small></div><button type="button" class="btn btn-secondary" data-pick="${g}:${i}" aria-label="Copy ${escapeHtml(label)}">Copy</button></li>`;
      }).join("")}</ul></section>`;
    }).join("");
    $("#ec-empty", root).hidden = shown > 0;
  };
  list.addEventListener("click", (event) => {
    const button = event.target.closest("[data-pick]");
    if (!button) return;
    const [g, i] = button.dataset.pick.split(":").map(Number);
    copyExact(GROUPS[g][1][i][1]);
  });
  group.addEventListener("input", render);
  $("#ec-search", root).addEventListener("input", render);

  const long = () => longText($("#ec-pattern", root).value, Math.max(1, Math.min(1000000, Math.floor(Number($("#ec-length", root).value)) || 1)));
  const updateLong = () => {
    const text = long();
    const size = measure(text.length > 20000 ? text.slice(0, 20000) : text);
    $("#ec-long-info", root).textContent = text.length > 20000 ? `${text.length} characters as a field counts them.` : `${text.length} as a field counts them, ${size.graphemes} visible characters, ${size.bytes} bytes.`;
  };
  $("#ec-pattern", root).addEventListener("input", updateLong);
  $("#ec-length", root).addEventListener("input", updateLong);
  $("#ec-long-copy", root).addEventListener("click", () => copyExact(long()));
  render();
  updateLong();
};

export default init;
