import {
  $,
  copyText,
  createSafeStorage,
  downloadTextFile,
  escapeHtml,
  statGrid,
  toast,
} from "../core.js?v=35a46596cb";

const STORE_KEY = "pt-qa-checklists";
const STATES = ["To do", "Pass", "Fail", "N/A"];

export const CHECKLISTS = {
  login: ["Sign in and accounts", [
    "Valid email and password sign in", "Wrong password shows a clear error and keeps the email", "The error does not reveal whether the email exists",
    "Empty fields are blocked with a message", "Spaces before and after the email are handled", "Password can be shown and hidden",
    "Password managers and autofill work", "Repeated failures are slowed down or locked", "Password reset email arrives and its link works once",
    "An expired or used reset link shows a helpful message", "Sign out ends the session, and Back does not show private pages", "The session ends in other tabs after sign out",
  ]],
  form: ["Forms", [
    "Required fields are marked and enforced", "Each error sits next to its field and says how to fix it", "Valid values are kept after an error",
    "Values at, just inside and just outside each limit", "Very long text, emoji and right-to-left text", "Names with apostrophes, hyphens and accents",
    "Text that looks like HTML is shown as text", "Double-clicking Submit sends only once", "Tab order is logical and Enter submits",
    "The right keyboard opens on phones (email, number, phone)", "Losing the connection while sending shows an error and keeps the data", "Refresh or Back does not send the form twice",
  ]],
  upload: ["File upload", [
    "Allowed file types upload", "Blocked types are refused with a clear message", "A file exactly at the size limit", "A file one byte over the limit", "An empty (0 byte) file",
    "A file with the wrong extension", "A damaged file", "Names with spaces, emoji and very long names", "Two files with the same name",
    "Progress shows, and Cancel works", "Losing the connection part-way is handled", "The downloaded file matches the uploaded one",
  ]],
  checkout: ["Cart and checkout", [
    "Add, change quantity and remove items", "Totals, tax, shipping and discounts add up", "Expired and invalid codes show a message",
    "An item that sells out during checkout", "A declined payment keeps the cart", "Paying twice by double-click or refresh is prevented",
    "Closing the page during payment leaves a clear order state", "Confirmation page and email match the order", "Refunds and cancellations update the order", "Guest and signed-in checkout both work",
  ]],
  responsive: ["Phones, tablets and browsers", [
    "No sideways scrolling at 320 px wide", "Phone, tablet and desktop widths", "Portrait and landscape", "Chrome, Safari, Firefox and Edge",
    "Buttons are easy to tap and not crowded", "Menus and dialogs fit and can be closed", "The on-screen keyboard does not cover the active field",
    "Text at 200% zoom stays readable", "Light and dark mode", "Slow connection shows loading states",
  ]],
  accessibility: ["Accessibility basics", [
    "Everything works with only a keyboard", "Focus is always visible", "Focus moves into dialogs and back out", "Images have useful alt text",
    "Every form field has a label", "Text contrast is at least 4.5:1", "Colour is not the only signal", "Headings are in a sensible order",
    "Errors and updates are read by a screen reader", "Animations respect reduced motion", "The page language is set",
  ]],
  release: ["Release smoke test", [
    "The right version is live", "Home page loads with no console errors", "Sign in and sign out", "The main task works end to end", "Search and navigation",
    "Forms and emails send", "Payments, if there are any", "Existing user data still opens", "Permissions for each role", "Error pages (404 and 500)",
    "Monitoring and logs are receiving data", "The way to roll back is known",
  ]],
};

export function checklistMarkdown(name, items) {
  const marks = { Pass: "x", "N/A": "x" };
  const count = (state) => items.filter((item) => item.state === state).length;
  return [
    `## ${name}`, "",
    `Pass: ${count("Pass")} · Fail: ${count("Fail")} · N/A: ${count("N/A")} · To do: ${count("To do")}`, "",
    ...items.map((item) => `- [${marks[item.state] || " "}] ${item.text}${item.state === "Fail" ? " (**FAIL**)" : item.state === "N/A" ? " (N/A)" : ""}${item.note.trim() ? `: ${item.note.trim()}` : ""}`),
  ].join("\n");
}

const init = (root) => {
  const storage = createSafeStorage("localStorage");
  let saved = {};
  try {
    const raw = JSON.parse(storage.getItem(STORE_KEY) || "{}");
    if (raw && typeof raw === "object" && !Array.isArray(raw)) saved = raw;
  } catch {}
  const select = $("#ck-type", root);
  const list = $("#ck-list", root);
  select.innerHTML = Object.entries(CHECKLISTS).map(([id, [name]]) => `<option value="${id}">${escapeHtml(name)}</option>`).join("");

  const fresh = (id) => CHECKLISTS[id][1].map((text) => ({ text, state: "To do", note: "" }));
  const items = () => {
    const id = select.value;
    if (!Array.isArray(saved[id])) saved[id] = fresh(id);
    saved[id] = saved[id].filter((item) => typeof item?.text === "string").map((item) => ({ text: item.text, state: STATES.includes(item.state) ? item.state : "To do", note: typeof item.note === "string" ? item.note : "" }));
    return saved[id];
  };
  const save = () => storage.setItem(STORE_KEY, JSON.stringify(saved));
  const stats = () => {
    const all = saved[select.value];
    const count = (state) => all.filter((item) => item.state === state).length;
    const done = all.length ? Math.round(((all.length - count("To do")) / all.length) * 100) : 0;
    $("#ck-stats", root).innerHTML = statGrid([["Done", `${done}%`], ["Pass", String(count("Pass"))], ["Fail", String(count("Fail"))], ["To do", String(count("To do"))]]);
  };
  const render = () => {
    list.innerHTML = items().map((item, i) => `
      <li class="ui-card qa-check" data-index="${i}">
        <p id="ck-text-${i}">${escapeHtml(item.text)}</p>
        <div class="qa-row">
          <div class="qa-row" role="group" aria-labelledby="ck-text-${i}">${STATES.slice(1).map((state) => `<button type="button" class="btn btn-secondary" data-state="${state}" aria-pressed="${item.state === state}">${state}</button>`).join("")}</div>
          <input class="input qa-note" aria-label="Note for: ${escapeHtml(item.text)}" placeholder="Note" value="${escapeHtml(item.note)}">
          <button type="button" class="btn btn-secondary" data-remove aria-label="Remove: ${escapeHtml(item.text)}">Remove</button>
        </div>
      </li>`).join("");
    stats();
  };

  list.addEventListener("click", (event) => {
    const button = event.target.closest("button");
    if (!button) return;
    const row = button.closest("[data-index]");
    const all = saved[select.value];
    const item = all[Number(row.dataset.index)];
    if ("remove" in button.dataset) {
      all.splice(Number(row.dataset.index), 1);
      render();
    } else {
      item.state = item.state === button.dataset.state ? "To do" : button.dataset.state;
      row.querySelectorAll("[data-state]").forEach((other) => other.setAttribute("aria-pressed", String(other.dataset.state === item.state)));
      stats();
    }
    save();
  });
  list.addEventListener("input", (event) => {
    if (!event.target.matches(".qa-note")) return;
    saved[select.value][Number(event.target.closest("[data-index]").dataset.index)].note = event.target.value;
    save();
  });
  select.addEventListener("input", render);
  $("#ck-add-form", root).addEventListener("submit", (event) => {
    event.preventDefault();
    const input = $("#ck-new", root);
    const text = input.value.trim();
    if (!text) { toast("Type a check first.", "error"); return; }
    saved[select.value].push({ text, state: "To do", note: "" });
    input.value = "";
    save();
    render();
  });
  $("#ck-reset", root).addEventListener("click", () => {
    if (!window.confirm("Start this checklist again? Results, notes and your own checks will be removed.")) return;
    saved[select.value] = fresh(select.value);
    save();
    render();
  });
  const markdown = () => checklistMarkdown(CHECKLISTS[select.value][0], saved[select.value]);
  $("#ck-copy", root).addEventListener("click", () => copyText(markdown(), null, "Checklist copied"));
  $("#ck-download", root).addEventListener("click", () => downloadTextFile(`${select.value}-checklist.md`, markdown(), "text/markdown"));
  render();
};

export default init;
