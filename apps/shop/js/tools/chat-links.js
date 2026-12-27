import { $, $all, copyText, escapeHtml, setText, toast } from "../core.js?v=777a4b6121";
import { canvasToBlob, downloadBlob } from "../files.js?v=ae1e267c38";
import { makeQr } from "../qr.js?v=65f2931e69";
import { drawQr, paintPage } from "../sheets.js?v=78a4dcd8b7";

const PHONE = ["Phone number with country code", "+1 202 555 0143"];
export const APPS = {
  whatsapp: { ask: PHONE, message: true },
  telegram: { ask: ["Telegram username", "@yourshop"], message: true },
  messenger: { ask: ["Name of your Facebook page, as in its link", "yourshop"], message: true },
  sms: { ask: PHONE, message: true },
  email: { ask: ["Email address", "hello@example.com"], message: true, subject: true },
  call: { ask: PHONE, message: false },
};

// Digits with the country code first. A zero at the start is only used inside a country.
export function readPhone(text) {
  const clean = String(text).replace(/\(0\)/g, "").replace(/[\s().\-\/\u2010-\u2015\u200e\u202a\u202c]/g, "").replace(/^00/, "+");
  if (!/^\+?\d+$/.test(clean)) throw new Error("Type only the phone number, such as +1 202 555 0143.");
  const digits = clean.replace("+", "");
  if (digits.startsWith("0")) throw new Error("Start with the country code instead of the zero, such as +44 for the United Kingdom.");
  if (digits.length < 8 || digits.length > 15) throw new Error("A phone number with its country code has 8 to 15 digits.");
  return digits;
}

export function makeLink(app, who, message = "", subject = "") {
  const name = who.trim();
  if (!name) throw new Error("");
  const text = encodeURIComponent(message.trim().replace(/\r?\n/g, app === "email" || app === "sms" ? "\r\n" : "\n"));
  const query = text ? `?text=${text}` : "";
  if (app === "whatsapp") return `https://wa.me/${readPhone(name)}${query}`;
  if (app === "telegram") {
    const user = name.replace(/^(?:https?:\/\/)?(?:t|telegram)\.me\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
    if (!/^[a-z]\w{3,31}$/i.test(user)) throw new Error("A Telegram username has letters, digits and _ only, and at least 4 of them.");
    return `https://t.me/${user}${query}`;
  }
  if (app === "messenger") {
    const page = name.replace(/^(?:https?:\/\/)?(?:www\.|m\.)?(?:facebook\.com|fb\.com|m\.me)\//i, "").replace(/^@/, "").replace(/[/?].*$/, "");
    if (!/^[a-z0-9.\-]{2,100}$/i.test(page)) throw new Error("Type the name from the link of your page, such as yourshop in facebook.com/yourshop.");
    return `https://m.me/${page}${query}`;
  }
  if (app === "sms") return `sms:+${readPhone(name)}${text ? `?body=${text}` : ""}`;
  if (app === "call") return `tel:+${readPhone(name)}`;
  if (!/^[^\s@?&]+@[^\s@?&]+\.[^\s@?&]+$/.test(name)) throw new Error("This does not look like an email address.");
  const parts = [subject.trim() && `subject=${encodeURIComponent(subject.trim())}`, text && `body=${text}`].filter(Boolean);
  return `mailto:${name.replace(/%/g, "%25")}${parts.length ? `?${parts.join("&")}` : ""}`;
}

const init = (root) => {
  let link = "";
  let rows = null;
  const update = () => {
    const app = $("#cl-app", root).value;
    const { ask: [name, example], message, subject } = APPS[app];
    setText("#cl-who-name", name, root);
    $("#cl-who", root).placeholder = example;
    $("#cl-message-box", root).hidden = !message;
    $("#cl-subject-box", root).hidden = !subject;
    let problem = "";
    link = "";
    rows = null;
    try {
      link = makeLink(app, $("#cl-who", root).value, message ? $("#cl-message", root).value : "", $("#cl-subject", root).value);
      try { rows = makeQr(link); } catch (error) { problem = error.message; }
    } catch (error) { problem = error.message; }
    setText("#cl-link", link || "Your link appears here.", root);
    setText("#cl-note", problem, root);
    const canvas = $("#cl-qr", root);
    canvas.hidden = !rows;
    if (rows) paintPage(canvas, 100, 100, 6, (pen) => drawQr(pen, rows, 0, 0, 100));
    $("#cl-copy", root).disabled = $("#cl-html", root).disabled = !link;
    $("#cl-png", root).disabled = !rows;
    $("#cl-try", root).hidden = !link;
    if (link) $("#cl-try", root).href = link;
  };
  $all("[data-option]", root).forEach((element) => element.addEventListener("input", update));
  $("#cl-copy", root).addEventListener("click", () => copyText(link, $("#cl-link", root), "Link copied"));
  $("#cl-html", root).addEventListener("click", () => copyText(`<a href="${escapeHtml(link)}">Chat with us</a>`, $("#cl-link", root), "HTML copied"));
  $("#cl-png", root).addEventListener("click", async () => {
    const canvas = document.createElement("canvas");
    // Whole dots for each square, so the picture stays sharp.
    const side = rows.length + 8;
    paintPage(canvas, side, side, Math.max(8, Math.ceil(1000 / side)), (pen) => drawQr(pen, rows, 0, 0, side));
    downloadBlob("chat-qr-code.png", await canvasToBlob(canvas));
    toast("QR code saved");
  });
  update();
};

export default init;
