// Pocket Dev shared helpers, imported by the app shell (app.js) and by every
// tool module in tools/. Import it by the exact URL app.js uses (same ?v token)
// everywhere: a different URL would load a second, separate copy.

export function createSafeStorage(storageName) {
  const memory = new Map();
  const getStorage = () => {
    try {
      return window[storageName] || null;
    } catch {
      return null;
    }
  };

  return {
    getItem(key) {
      const storage = getStorage();
      if (storage) {
        try {
          return storage.getItem(key);
        } catch {}
      }
      return memory.has(key) ? memory.get(key) : null;
    },
    setItem(key, value) {
      const stringValue = String(value);
      const storage = getStorage();
      if (storage) {
        try {
          storage.setItem(key, stringValue);
          return;
        } catch {}
      }
      memory.set(key, stringValue);
    },
    removeItem(key) {
      const storage = getStorage();
      if (storage) {
        try {
          storage.removeItem(key);
        } catch {}
      }
      memory.delete(key);
    }
  };
}

export const SafeSessionStorage = createSafeStorage("sessionStorage");

export let currentToolCleanup = null;
export let activeRegexWorker = null;
export let activeRegexTimer = 0;
export let activeRegexReject = null;
export function $(selector, root = document) {
  return root.querySelector(selector);
}

export function $all(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

export function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

export function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

const recentToasts = new Map();

// Errors stay longer than success messages; the same message twice in a row
// within 1.8s is shown once.
export function toast(message, type = "success") {
  const wrap = $("#toast-container");
  if (!wrap) return;
  const key = `${type}:${message}`;
  const now = Date.now();
  if ((recentToasts.get(key) || 0) + 1800 > now) return;
  recentToasts.set(key, now);
  while (wrap.children.length >= 2) {
    wrap.firstElementChild?.remove();
  }
  const item = document.createElement("div");
  item.className = `toast ${type}`;
  item.textContent = message;
  wrap.appendChild(item);
  window.setTimeout(() => item.remove(), type === "error" || type === "warning" ? 4500 : 2600);
}

// Last line of defence: an error no tool caught still gets a friendly message
// instead of a button that silently does nothing.
export function installErrorSafetyNet() {
  const ignore = (err, file) => {
    const msg = String(err?.message || err || "");
    if (err?.name === "AbortError") return true;
    if (/ResizeObserver loop|^Script error\.?$/.test(msg)) return true;
    if (file && !file.startsWith(window.location.origin)) return true;
    return false;
  };
  const show = () => toast("Something went wrong. Try again, or reload the page.", "error");
  window.addEventListener("error", (event) => {
    if (event.target && event.target !== window) return;
    if (ignore(event.error || event.message, event.filename)) return;
    show();
  });
  window.addEventListener("unhandledrejection", (event) => {
    if (ignore(event.reason)) return;
    show();
  });
}

export function fallbackCopyText(text) {
  const active = document.activeElement;
  const selection = window.getSelection();
  const ranges = selection ? Array.from({ length: selection.rangeCount }, (_, index) => selection.getRangeAt(index)) : [];
  const textarea = document.createElement("textarea");
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.style.position = "fixed";
  textarea.style.top = "0";
  textarea.style.left = "-9999px";
  textarea.style.width = "1px";
  textarea.style.height = "1px";
  textarea.style.opacity = "0";
  document.body.appendChild(textarea);
  textarea.focus();
  textarea.select();

  let copied = false;
  try {
    copied = document.execCommand("copy");
  } finally {
    textarea.remove();
    if (selection) {
      selection.removeAllRanges();
      ranges.forEach((range) => selection.addRange(range));
    }
    if (active && typeof active.focus === "function") active.focus({ preventScroll: true });
  }
  return copied;
}

export function showManualCopy(text) {
  $(".manual-copy")?.remove();

  const wrap = document.createElement("div");
  wrap.className = "manual-copy";
  wrap.setAttribute("role", "dialog");
  wrap.setAttribute("aria-label", "Manual copy");

  const label = document.createElement("p");
  label.textContent = "Copy is blocked here. Press Ctrl/Cmd+C while this text is selected.";

  const textarea = document.createElement("textarea");
  textarea.className = "manual-copy-input";
  textarea.value = text;
  textarea.setAttribute("readonly", "");
  textarea.setAttribute("aria-label", "Text to copy");

  const close = document.createElement("button");
  close.className = "btn-secondary";
  close.type = "button";
  close.textContent = "Close";
  close.addEventListener("click", () => wrap.remove());

  wrap.append(label, textarea, close);
  document.body.appendChild(wrap);
  textarea.focus({ preventScroll: true });
  textarea.select();
}

export async function copyText(text, source = null, message = "Copied") {
  const value = String(text ?? "");
  if (!value.trim()) {
    toast("Nothing to copy yet.", "error");
    return;
  }
  try {
    if (window.isSecureContext && navigator.clipboard?.writeText) {
      await navigator.clipboard.writeText(value);
      toast(message);
      return;
    }
  } catch {}

  try {
    if (fallbackCopyText(value)) {
      toast(message);
      return;
    }
  } catch {
    // Fall through to the manual copy panel below.
  }

  showManualCopy(value);
}

export function bindCopy(container) {
  $all("[data-copy-target]", container).forEach((button) => {
    button.addEventListener("click", () => {
      const target = $(button.dataset.copyTarget, container);
      if (!target) return;
      copyText("value" in target ? target.value : target.textContent, target);
    });
  });
  $all("[data-copy-value]", container).forEach((button) => {
    button.addEventListener("click", () => copyText(button.dataset.copyValue || ""));
  });
}

// One status line per tool: kind is "ok", "warn" or "error".
export function setStatus(el, kind, title, text = "") {
  if (!el) return;
  el.className = `status-line formatter-status${kind === "error" ? " error" : kind === "warn" ? " warn" : ""}`;
  el.innerHTML = `<strong>${escapeHtml(title)}</strong> ${escapeHtml(text)}`;
}

// Big files are read fully into memory; past this size the tab can freeze or crash.
export const MAX_FILE_MB = 200;
export function fileTooLarge(file, maxMb = MAX_FILE_MB) {
  return file.size > maxMb * 1024 * 1024 ? `${file.name} is ${formatBytes(file.size)}. The limit here is ${maxMb} MB.` : "";
}

export function downloadTextFile(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  // Revoking straight away can cancel the download in Safari and Firefox.
  window.setTimeout(() => URL.revokeObjectURL(url), 1500);
}

export function textarea(id, label, value = "", rows = 10) {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <textarea id="${id}" class="textarea" rows="${rows}" spellcheck="false">${escapeHtml(value)}</textarea>
    </div>
  `;
}

export function output(id, label = "Output") {
  return `
    <div class="field">
      <div class="row">
        <span class="mini-label">${label}</span>
        <button class="btn btn-secondary" type="button" data-copy-target="#${id}">Copy</button>
      </div>
      <pre id="${id}" class="output"></pre>
    </div>
  `;
}

export function panel(title, body, note = "") {
  return `
    <div class="panel">
      <div class="panel-title">
        <div>
          <h3>${escapeHtml(title)}</h3>
          ${note ? `<p>${escapeHtml(note)}</p>` : ""}
        </div>
      </div>
      ${body}
    </div>
  `;
}

export function statGrid(items) {
  return `<div class="stats-grid">${items.map(([label, value]) => `
    <div class="stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>
  `).join("")}</div>`;
}

export function resultGrid(items) {
  return `<div class="result-grid">${items.map(([label, value]) => `
    <div class="result-card"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>
  `).join("")}</div>`;
}

export function formatBytes(bytes) {
  if (!Number.isFinite(bytes)) return "0 B";
  const units = ["B", "KB", "MB", "GB"];
  let value = bytes;
  let unit = 0;
  while (value >= 1024 && unit < units.length - 1) {
    value /= 1024;
    unit += 1;
  }
  return `${value >= 10 || unit === 0 ? value.toFixed(0) : value.toFixed(1)} ${units[unit]}`;
}

// Delayed calls still waiting. Leaving a tool or the page runs them at once, while
// the tool's elements still exist: the last edit is saved and nothing runs later
// against a tool that is gone.
const pendingCalls = new Set();

export function debounce(fn, delay = 120) {
  let timer = 0;
  let latest = [];
  const runNow = () => {
    window.clearTimeout(timer);
    pendingCalls.delete(runNow);
    fn(...latest);
  };
  return (...args) => {
    latest = args;
    window.clearTimeout(timer);
    pendingCalls.add(runNow);
    timer = window.setTimeout(runNow, delay);
  };
}

export function flushPendingCalls() {
  [...pendingCalls].forEach((runNow) => {
    try {
      runNow();
    } catch (error) {
      console.warn("[tools] delayed update failed:", error);
    }
  });
}
globalThis.addEventListener?.("pagehide", flushPendingCalls); // the unit tests import this file outside a browser

export function currentTheme() {
  return document.documentElement.getAttribute("data-theme")
    || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

export function cleanupCurrentTool() {
  flushPendingCalls();
  const cleanup = currentToolCleanup;
  currentToolCleanup = null;
  if (cleanup) {
    try {
      cleanup();
    } catch (error) {
      console.warn("[dev] tool cleanup failed:", error);
    }
  }
  const container = $("#tool-container");
  if (container) {
    container.replaceChildren();
    container.removeAttribute("data-category");
  }
}

export function registerToolCleanup(callback) {
  currentToolCleanup = typeof callback === "function" ? callback : null;
}

export function sample(text = "") {
  return text.trim();
}

export function setText(selector, value, root = document) {
  const element = $(selector, root);
  if (element) element.textContent = value;
}

export function fileToImage(file) {
  return new Promise((resolve, reject) => {
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error("Could not load image."));
    };
    img.src = url;
  });
}

export function componentToHex(value) {
  return clamp255(value).toString(16).padStart(2, "0");
}

export function rgbToHex(r, g, b) {
  return `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`.toUpperCase();
}

export function randomHexColor() {
  return rgbToHex(
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256)
  );
}

export function hexToRgb(hex) {
  let raw = hex.trim().replace(/^#/, "");
  if (raw.length === 3) raw = raw.split("").map((char) => char + char).join("");
  if (!/^[0-9a-f]{6}$/i.test(raw)) return null;
  const num = Number.parseInt(raw, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

export function hslToRgb(h, s, l) {
  h = Number.isFinite(Number(h)) ? ((Number(h) % 360) + 360) % 360 : 0;
  s = clampPercent(s) / 100;
  l = clampPercent(l) / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs((h / 60) % 2 - 1));
  const m = l - c / 2;
  let r = 0;
  let g = 0;
  let b = 0;
  if (h < 60) [r, g, b] = [c, x, 0];
  else if (h < 120) [r, g, b] = [x, c, 0];
  else if (h < 180) [r, g, b] = [0, c, x];
  else if (h < 240) [r, g, b] = [0, x, c];
  else if (h < 300) [r, g, b] = [x, 0, c];
  else [r, g, b] = [c, 0, x];
  return {
    r: Math.round((r + m) * 255),
    g: Math.round((g + m) * 255),
    b: Math.round((b + m) * 255)
  };
}

export function rgbToHsl(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  let h = 0;
  let s = 0;
  const l = (max + min) / 2;
  const d = max - min;
  if (d !== 0) {
    s = d / (1 - Math.abs(2 * l - 1));
    if (max === r) h = 60 * (((g - b) / d) % 6);
    else if (max === g) h = 60 * ((b - r) / d + 2);
    else h = 60 * ((r - g) / d + 4);
  }
  return { h: Math.round((h + 360) % 360), s: Math.round(s * 100), l: Math.round(l * 100) };
}

export function formatColorNumber(value, digits = 4) {
  return String(Number(value.toFixed(digits)));
}

export function srgbToLinear(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

export function linearToEncoded(value) {
  const channel = Math.max(0, Math.min(1, value));
  return channel <= 0.0031308 ? channel * 12.92 : (1.055 * (channel ** (1 / 2.4))) - 0.055;
}

export function encodedToRgb(value) {
  return clamp255(linearToEncoded(value) * 255);
}

export function rgbToOklch(r, g, b) {
  const red = srgbToLinear(r);
  const green = srgbToLinear(g);
  const blue = srgbToLinear(b);
  const l = Math.cbrt((0.4122214708 * red) + (0.5363325363 * green) + (0.0514459929 * blue));
  const m = Math.cbrt((0.2119034982 * red) + (0.6806995451 * green) + (0.1073969566 * blue));
  const s = Math.cbrt((0.0883024619 * red) + (0.2817188376 * green) + (0.6299787005 * blue));
  const lightness = (0.2104542553 * l) + (0.793617785 * m) - (0.0040720468 * s);
  const a = (1.9779984951 * l) - (2.428592205 * m) + (0.4505937099 * s);
  const bAxis = (0.0259040371 * l) + (0.7827717662 * m) - (0.808675766 * s);
  const chroma = Math.sqrt((a * a) + (bAxis * bAxis));
  const hue = chroma < 0.00001 ? 0 : (Math.atan2(bAxis, a) * 180 / Math.PI + 360) % 360;
  return {
    l: Math.max(0, Math.min(100, lightness * 100)),
    c: Math.max(0, chroma),
    h: hue
  };
}

export function oklchToRgb(lightness, chroma, hue) {
  const lchL = Math.max(0, Math.min(1, lightness / 100));
  const hueRad = hue * Math.PI / 180;
  const a = chroma * Math.cos(hueRad);
  const b = chroma * Math.sin(hueRad);
  const lPrime = lchL + (0.3963377774 * a) + (0.2158037573 * b);
  const mPrime = lchL - (0.1055613458 * a) - (0.0638541728 * b);
  const sPrime = lchL - (0.0894841775 * a) - (1.291485548 * b);
  const l = lPrime ** 3;
  const m = mPrime ** 3;
  const s = sPrime ** 3;
  return {
    r: encodedToRgb((4.0767416621 * l) - (3.3077115913 * m) + (0.2309699292 * s)),
    g: encodedToRgb((-1.2684380046 * l) + (2.6097574011 * m) - (0.3413193965 * s)),
    b: encodedToRgb((-0.0041960863 * l) - (0.7034186147 * m) + (1.707614701 * s))
  };
}

export function rgbToDisplayP3(r, g, b) {
  const red = srgbToLinear(r);
  const green = srgbToLinear(g);
  const blue = srgbToLinear(b);
  const x = (0.4124564 * red) + (0.3575761 * green) + (0.1804375 * blue);
  const y = (0.2126729 * red) + (0.7151522 * green) + (0.0721750 * blue);
  const z = (0.0193339 * red) + (0.1191920 * green) + (0.9503041 * blue);
  return {
    r: linearToEncoded((2.4934969 * x) - (0.9313836 * y) - (0.4027107 * z)),
    g: linearToEncoded((-0.8294889 * x) + (1.7626640 * y) + (0.0236247 * z)),
    b: linearToEncoded((0.0358458 * x) - (0.0761724 * y) + (0.9568845 * z))
  };
}

export function parseColor(value) {
  const raw = value.trim();
  const hexMatch = raw.match(/^#?([0-9a-f]{3}|[0-9a-f]{4}|[0-9a-f]{6}|[0-9a-f]{8})$/i);
  if (hexMatch) {
    const hex = hexMatch[1];
    const expanded = hex.length <= 4 ? hex.split("").map((char) => char + char).join("") : hex;
    const rgb = hexToRgb(expanded.slice(0, 6));
    if (!rgb) return null;
    const alpha = expanded.length === 8 ? Number.parseInt(expanded.slice(6, 8), 16) / 255 : 1;
    return { ...rgb, a: clampAlpha(alpha) };
  }
  let match = raw.match(/^rgba?\(([^)]+)\)$/i);
  if (match) {
    const parts = colorFunctionParts(match[1]);
    if (parts && (parts.length === 3 || parts.length === 4)) {
      const channels = parts.slice(0, 3).map(parseRgbChannel);
      const alpha = parts[3] ? parseAlphaPart(parts[3]) : 1;
      if (channels.every((part) => part !== null) && alpha !== null) {
        return {
          r: channels[0],
          g: channels[1],
          b: channels[2],
          a: alpha
        };
      }
    }
  }
  match = raw.match(/^hsla?\(([^)]+)\)$/i);
  if (match) {
    const parts = colorFunctionParts(match[1]);
    if (parts && (parts.length === 3 || parts.length === 4)) {
      const hue = parseHuePart(parts[0]);
      const saturation = parsePercentPart(parts[1]);
      const lightness = parsePercentPart(parts[2]);
      const alpha = parts[3] ? parseAlphaPart(parts[3]) : 1;
      if (hue !== null && saturation !== null && lightness !== null && alpha !== null) {
        return { ...hslToRgb(hue, saturation, lightness), a: alpha };
      }
    }
  }
  return parseCssNamedColor(raw);
}

export function clampPercent(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

export function clamp255(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

export function clampAlpha(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
}

export function colorFunctionParts(value) {
  const raw = value.trim();
  if (!raw) return null;
  if (raw.includes(",")) {
    if (raw.includes("/")) return null;
    const parts = raw.split(",").map((part) => part.trim());
    if ((parts.length !== 3 && parts.length !== 4) || parts.some((part) => !part || /\s/.test(part))) return null;
    return parts;
  }
  const slashParts = raw.split("/").map((part) => part.trim());
  if (slashParts.length > 2 || slashParts.some((part) => !part)) return null;
  const channels = slashParts[0].split(/\s+/).filter(Boolean);
  if (channels.length !== 3) return null;
  if (slashParts.length === 1) return channels;
  const alpha = slashParts[1].split(/\s+/).filter(Boolean);
  return alpha.length === 1 ? [...channels, alpha[0]] : null;
}

export function parseNumericPart(raw) {
  const match = String(raw).trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  return { value, unit: (match[2] || "").toLowerCase() };
}

export function parseRgbChannel(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (part.unit === "%") return part.value >= 0 && part.value <= 100 ? clamp255((part.value / 100) * 255) : null;
  if (part.unit) return null;
  return part.value >= 0 && part.value <= 255 ? clamp255(part.value) : null;
}

export function parsePercentPart(raw) {
  const part = parseNumericPart(raw);
  return part && part.unit === "%" && part.value >= 0 && part.value <= 100 ? part.value : null;
}

export function parseAlphaPart(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (part.unit === "%") return part.value >= 0 && part.value <= 100 ? part.value / 100 : null;
  if (part.unit) return null;
  return part.value >= 0 && part.value <= 1 ? part.value : null;
}

export function parseHuePart(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (!part.unit || part.unit === "deg") return part.value;
  if (part.unit === "turn") return part.value * 360;
  if (part.unit === "rad") return part.value * 180 / Math.PI;
  if (part.unit === "grad") return part.value * 0.9;
  return null;
}

export function alphaToHex(alpha) {
  return componentToHex(Math.round(clampAlpha(alpha) * 255)).toUpperCase();
}

export function alphaText(alpha) {
  return String(Number(clampAlpha(alpha).toFixed(3)));
}

export let sharedColorCanvas = null;
export let sharedColorContext = null;

export function parseCssNamedColor(raw) {
  if (!raw || /^(?:inherit|initial|unset|currentcolor)$/i.test(raw)) return null;
  if (/^#?[0-9a-f]+$/i.test(raw)) return null;
  if (/^(?:rgb|rgba|hsl|hsla)\b/i.test(raw)) return null;
  if (/^transparent$/i.test(raw)) return { r: 0, g: 0, b: 0, a: 0 };
  if (/^rebeccapurple$/i.test(raw)) return { r: 102, g: 51, b: 153, a: 1 };
  if (!sharedColorCanvas) {
    sharedColorCanvas = document.createElement("canvas");
    sharedColorCanvas.width = 1;
    sharedColorCanvas.height = 1;
    sharedColorContext = sharedColorCanvas.getContext("2d", { willReadFrequently: true });
  }
  sharedColorContext.fillStyle = "#000000";
  sharedColorContext.fillStyle = raw;
  const normalized = sharedColorContext.fillStyle;
  if (normalized === "#000000" && !/^black$/i.test(raw) && !/^#?0{3,8}$/i.test(raw)) return null;
  if (normalized.startsWith("#")) return parseColor(normalized);
  if (normalized.startsWith("rgba") || normalized.startsWith("rgb")) return parseColor(normalized);
  return null;
}

export function colorBlock(hex, label = hex) {
  const rgb = hexToRgb(hex) || { r: 0, g: 0, b: 0 };
  const darkText = contrastRatio(rgb, { r: 255, g: 255, b: 255 }) < 4.5;
  const hsl = rgbToHsl(rgb.r, rgb.g, rgb.b);
  return `
    <div class="color-chip${darkText ? " dark-text" : ""}" style="background:${hex}">
      <strong>${escapeHtml(label)}</strong>
      <span>${hex}</span>
      <span>rgb(${rgb.r}, ${rgb.g}, ${rgb.b})</span>
      <span>hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)</span>
      <button type="button" data-copy-value="${hex}">Copy HEX</button>
    </div>
  `;
}

export function luminance({ r, g, b }) {
  const convert = (value) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * convert(r) + 0.7152 * convert(g) + 0.0722 * convert(b);
}

export function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export function apcaContrast(text, background) {
  const textY = luminance(text);
  const backgroundY = luminance(background);
  const polarity = backgroundY > textY ? 1 : -1;
  const score = polarity === 1
    ? (backgroundY ** 0.56 - textY ** 0.57) * 1.14
    : (backgroundY ** 0.65 - textY ** 0.62) * 1.14;
  return score * 100;
}

export function apcaLabel(score) {
  const absolute = Math.abs(score);
  if (absolute >= 75) return "Strong";
  if (absolute >= 60) return "Good";
  if (absolute >= 45) return "Large text";
  if (absolute >= 30) return "Spot text";
  return "Low";
}

export function blendColor(foreground, background) {
  const alpha = clampAlpha(foreground.a ?? 1);
  return {
    r: Math.round((foreground.r * alpha) + (background.r * (1 - alpha))),
    g: Math.round((foreground.g * alpha) + (background.g * (1 - alpha))),
    b: Math.round((foreground.b * alpha) + (background.b * (1 - alpha))),
    a: 1
  };
}

export function colorInputValue(color) {
  const hex = rgbToHex(color.r, color.g, color.b);
  const alpha = clampAlpha(color.a ?? 1);
  return alpha < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaText(alpha)})` : hex;
}

export function colorCssValue(color) {
  const alpha = clampAlpha(color.a ?? 1);
  return alpha < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaText(alpha)})` : rgbToHex(color.r, color.g, color.b);
}

export function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((next, key) => {
      next[key] = sortObject(value[key]);
      return next;
    }, {});
  }
  return value;
}

export function jsonDepth(value) {
  if (!value || typeof value !== "object") return 0;
  const children = Array.isArray(value) ? value : Object.values(value);
  return 1 + Math.max(0, ...children.map(jsonDepth));
}

export function jsonKeyCount(value) {
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + jsonKeyCount(item), 0);
  if (value && typeof value === "object") {
    return Object.entries(value).reduce((sum, [, item]) => sum + 1 + jsonKeyCount(item), 0);
  }
  return 0;
}

export function minifyXml(input) {
  return input.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
}

export function htmlStats(input, outputValue) {
  const tags = (input.match(/<\/?[a-z][^>]*>/gi) || []).length;
  return [["Input", formatBytes(new Blob([input]).size)], ["Output", formatBytes(new Blob([outputValue]).size)], ["Tags", String(tags)]];
}

export const HTML_VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
export const HTML_RAW_TEXT_TAGS = new Set(["script", "style"]);
// Preview sanitizer: an allowlist. Anything not listed here is dropped.
// Tags allowed in previews, with the attributes each may keep.
export const PREVIEW_GLOBAL_ATTRS = ["title", "lang", "dir"];
export const PREVIEW_ALLOWED_TAGS = {
  a: ["href"], abbr: [], address: [], article: [], aside: [], b: [], bdi: [], bdo: [],
  blockquote: ["cite"], br: [], caption: [], cite: [], code: ["class"], col: ["span"],
  colgroup: ["span"], dd: [], del: ["cite", "datetime"], details: ["open"], dfn: [], div: [],
  dl: [], dt: [], em: [], figcaption: [], figure: [], footer: [], h1: [], h2: [], h3: [],
  h4: [], h5: [], h6: [], header: [], hr: [], i: [], img: ["src", "alt", "width", "height"],
  ins: ["cite", "datetime"], kbd: [], li: ["value"], main: [], mark: [], nav: [],
  ol: ["start", "reversed", "type"], p: [], pre: [], q: ["cite"], s: [], samp: [],
  section: [], small: [], span: [], strong: [], sub: [], summary: [], sup: [],
  table: [], tbody: [], td: ["colspan", "rowspan"], tfoot: [], th: ["colspan", "rowspan", "scope"],
  thead: [], time: ["datetime"], tr: [], u: [], ul: [], var: [], wbr: [],
};
// Tags removed together with everything inside them. Any other tag that is not
// allowed is unwrapped: the tag goes, its (sanitized) children stay.
export const PREVIEW_DROP_WITH_CONTENT = new Set([
  "script", "style", "template", "noscript", "iframe", "frame", "frameset", "object", "embed",
  "applet", "svg", "math", "head", "title", "meta", "link", "base", "noembed", "noframes",
  "xmp", "plaintext", "textarea", "select", "option", "button", "input", "canvas", "audio", "video",
]);

export function safePreviewUrl(value, attrName) {
  const raw = String(value || "").trim();
  if (!raw) return false;
  if (raw.startsWith("#") || raw.startsWith("./") || raw.startsWith("../") || (raw.startsWith("/") && !raw.startsWith("//"))) return true;
  try {
    const url = new URL(raw, location.href);
    if (attrName === "src") {
      return ["http:", "https:", "blob:"].includes(url.protocol) || /^data:image\/(png|gif|jpe?g|webp|avif);/i.test(raw);
    }
    return ["http:", "https:", "mailto:", "tel:"].includes(url.protocol);
  } catch {
    return false;
  }
}

// Returns a DocumentFragment built node by node with createElement, so the
// result is never re-parsed from a string before it reaches the page.
export function sanitizePreviewHtml(input, { openLinksInNewTab = false } = {}) {
  const parsed = new DOMParser().parseFromString(String(input || ""), "text/html");
  const fragment = document.createDocumentFragment();

  const appendSafe = (source, target) => {
    if (source.nodeType === Node.TEXT_NODE) {
      target.append(document.createTextNode(source.textContent || ""));
      return;
    }
    if (source.nodeType !== Node.ELEMENT_NODE) return;

    const tag = source.localName;
    if (PREVIEW_DROP_WITH_CONTENT.has(tag)) return;
    const allowedAttrs = PREVIEW_ALLOWED_TAGS[tag];
    if (!allowedAttrs || source.namespaceURI !== "http://www.w3.org/1999/xhtml") {
      [...source.childNodes].forEach((child) => appendSafe(child, target));
      return;
    }

    const element = document.createElement(tag);
    [...source.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (!PREVIEW_GLOBAL_ATTRS.includes(name) && !allowedAttrs.includes(name)) return;
      if ((name === "href" || name === "src" || name === "cite") && !safePreviewUrl(attr.value, name)) return;
      if (name === "class" && !/^language-[\w+#.-]{1,40}$/.test(attr.value)) return;
      element.setAttribute(name, attr.value);
    });
    if (tag === "a" && openLinksInNewTab) {
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener noreferrer");
    }
    [...source.childNodes].forEach((child) => appendSafe(child, element));
    target.append(element);
  };

  [...parsed.body.childNodes].forEach((node) => appendSafe(node, fragment));
  return fragment;
}

export function fragmentToHtml(fragment) {
  const holder = document.createElement("div");
  holder.append(fragment.cloneNode(true));
  return holder.innerHTML;
}

export function htmlAttrs(element) {
  return [...element.attributes].map((attr) => ` ${attr.name}="${escapeAttr(attr.value)}"`).join("");
}

export function serializeHtmlDoctype(node) {
  let value = `<!DOCTYPE ${node.name || "html"}`;
  if (node.publicId) value += ` PUBLIC "${node.publicId}"`;
  if (node.systemId) value += node.publicId ? ` "${node.systemId}"` : ` SYSTEM "${node.systemId}"`;
  return `${value}>`;
}

export const HTML_PRESERVE_WS_TAGS = new Set(["pre", "textarea", "listing", "plaintext", "xmp"]);
export const HTML_BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "body", "br", "canvas", "caption", "col", "colgroup", "dd", "details", "dialog",
  "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "head",
  "header", "hgroup", "hr", "html", "li", "link", "main", "menu", "meta", "nav", "noscript", "ol", "optgroup", "option",
  "p", "pre", "script", "section", "style", "summary", "table", "tbody", "td", "template", "tfoot", "th", "thead", "title",
  "tr", "ul", "video", "audio", "source", "track"
]);

export function isBlockHtmlNode(node) {
  return Boolean(node) && node.nodeType === Node.ELEMENT_NODE && HTML_BLOCK_TAGS.has(node.tagName.toLowerCase());
}

export function insidePreservedWhitespace(node) {
  for (let current = node.parentNode; current && current.nodeType === Node.ELEMENT_NODE; current = current.parentNode) {
    if (HTML_PRESERVE_WS_TAGS.has(current.tagName.toLowerCase())) return true;
  }
  return false;
}

export function minifyHtmlText(node) {
  const text = node.textContent || "";
  if (insidePreservedWhitespace(node)) return escapeHtml(text);
  let value = text.replace(/\s+/g, " ");
  const parentIsBlock = !node.parentNode || node.parentNode.nodeType !== Node.ELEMENT_NODE || isBlockHtmlNode(node.parentNode);
  const previous = node.previousSibling;
  const next = node.nextSibling;
  // Whitespace next to block boundaries is not rendered, so it can go.
  // Whitespace between inline content is significant and becomes one space.
  if ((!previous && parentIsBlock) || isBlockHtmlNode(previous)) value = value.replace(/^ /, "");
  if ((!next && parentIsBlock) || isBlockHtmlNode(next)) value = value.replace(/ $/, "");
  return escapeHtml(value);
}

export function serializeHtmlNode(node, depth = 0, pretty = true) {
  const indent = pretty ? "  ".repeat(depth) : "";
  if (node.nodeType === Node.DOCUMENT_TYPE_NODE) {
    return `${indent}${serializeHtmlDoctype(node)}`;
  }
  if (node.nodeType === Node.TEXT_NODE) {
    const isRawText = HTML_RAW_TEXT_TAGS.has(node.parentNode?.tagName?.toLowerCase());
    if (isRawText) return node.textContent ? `${indent}${node.textContent}` : "";
    if (!pretty) return minifyHtmlText(node);
    const value = (node.textContent || "").replace(/\s+/g, " ").trim();
    return value ? `${indent}${escapeHtml(value)}` : "";
  }
  if (node.nodeType === Node.COMMENT_NODE) {
    return pretty ? `${indent}<!--${node.textContent || ""}-->` : "";
  }
  if (node.nodeType !== Node.ELEMENT_NODE) return "";

  const tag = node.tagName.toLowerCase();
  const open = `<${tag}${htmlAttrs(node)}>`;
  if (HTML_VOID_TAGS.has(tag)) return `${indent}<${tag}${htmlAttrs(node)}>`;
  if (HTML_RAW_TEXT_TAGS.has(tag)) return `${indent}${open}${node.textContent || ""}</${tag}>`;
  if (HTML_PRESERVE_WS_TAGS.has(tag)) {
    // Keep pre/textarea content byte-for-byte; only the opening tag is indented.
    const inner = [...node.childNodes].map((child) => serializeHtmlNode(child, 0, false)).join("");
    const leadingNewline = tag !== "textarea" && /^\n/.test(node.textContent || "") ? "\n" : "";
    return `${indent}${open}${leadingNewline}${inner}</${tag}>`;
  }

  if (!pretty) {
    return `${open}${[...node.childNodes].map((child) => serializeHtmlNode(child, 0, false)).join("")}</${tag}>`;
  }
  // Text with inline tags stays on one line: a line break inside "un<b>real</b>"
  // would show up on the page as a space.
  const inside = [...node.querySelectorAll("*")];
  const hasText = [...node.childNodes].some((child) => child.nodeType === Node.TEXT_NODE && child.textContent.trim());
  const hasComment = [node, ...inside].some((el) => [...el.childNodes].some((child) => child.nodeType === Node.COMMENT_NODE));
  if (hasText && !hasComment && !inside.some((el) => el.tagName !== "BR" && isBlockHtmlNode(el))) {
    return `${indent}${open}${[...node.childNodes].map((child) => serializeHtmlNode(child, 0, false)).join("")}</${tag}>`;
  }
  const children = [...node.childNodes].map((child) => serializeHtmlNode(child, depth + 1, true)).filter(Boolean);
  if (!children.length) return `${indent}${open}</${tag}>`;
  if (children.length === 1 && node.childNodes.length === 1 && node.childNodes[0]?.nodeType === Node.TEXT_NODE) {
    return `${indent}${open}${children[0].trim()}</${tag}>`;
  }
  return `${indent}${open}\n${children.join("\n")}\n${indent}</${tag}>`;
}

export function shouldSerializeFullHtmlDocument(input) {
  return /<!doctype\s+html|<html(?:\s|>)|<head(?:\s|>)|<body(?:\s|>)/i.test(input);
}

export function serializeHtml(input, pretty = true) {
  const parsed = new DOMParser().parseFromString(input, "text/html");
  const nodes = shouldSerializeFullHtmlDocument(input) ? [...parsed.childNodes] : [...parsed.body.childNodes];
  const outputValue = nodes.map((node) => serializeHtmlNode(node, 0, pretty)).filter(Boolean).join(pretty ? "\n" : "");
  return outputValue || input.trim();
}

export function formatHtml(input) {
  return serializeHtml(input, true);
}

export function minifyHtml(input) {
  return serializeHtml(input, false);
}

export function stripCssComments(input) {
  let outputValue = "";
  let quote = "";
  let escaped = false;
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];
    if (quote) {
      outputValue += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") {
      quote = char;
      outputValue += char;
      continue;
    }
    if (char === "/" && next === "*") {
      i += 2;
      while (i < input.length && !(input[i] === "*" && input[i + 1] === "/")) i += 1;
      i += 1;
      continue;
    }
    outputValue += char;
  }
  return outputValue;
}

export function cssNeedsSpace(prev, next) {
  if (!prev || !next) return false;
  if ("{}:;,>+~)]".includes(next)) return false;
  if ("{}:;,>+~([".includes(prev)) return false;
  return true;
}

// True when the text from here on belongs to a selector (or an at-rule), not to
// a declaration: a { comes before the next ; or }.
function cssBeforeBlock(css, start) {
  let quote = "";
  for (let i = start; i < css.length; i += 1) {
    const char = css[i];
    if (quote) {
      if (char === "\\") i += 1;
      else if (char === quote) quote = "";
    } else if (char === "\"" || char === "'") quote = char;
    else if (char === "{") return true;
    else if (char === ";" || char === "}") return false;
  }
  return false;
}

export function minifyCss(input) {
  const clean = stripCssComments(input);
  let outputValue = "";
  let quote = "";
  let escaped = false;
  let pendingSpace = false;
  let parens = 0;
  for (let i = 0; i < clean.length; i += 1) {
    const char = clean[i];
    if (quote) {
      outputValue += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") {
      if (pendingSpace && cssNeedsSpace(outputValue.at(-1), char)) outputValue += " ";
      pendingSpace = false;
      quote = char;
      outputValue += char;
      continue;
    }
    if (/\s/.test(char)) {
      pendingSpace = true;
      continue;
    }
    if (char === "+" && parens && pendingSpace) {
      // calc(100% + 10px) is not valid without the spaces.
      outputValue += " + ";
      while (/\s/.test(clean[i + 1] || "")) i += 1;
      pendingSpace = false;
      continue;
    }
    if (char === ":" && pendingSpace && !parens && !/[\s{}:;,>+~]/.test(outputValue.at(-1) || ";") && cssBeforeBlock(clean, i)) {
      // ".menu :hover" is any hovered thing inside .menu; ".menu:hover" is not.
      outputValue += " :";
      pendingSpace = false;
      continue;
    }
    if ("{}:;,>+~".includes(char)) {
      outputValue = outputValue.trimEnd();
      if (char === "}" && outputValue.endsWith(";")) outputValue = outputValue.slice(0, -1);
      outputValue += char;
      pendingSpace = false;
      continue;
    }
    if (char === "(") parens += 1;
    if (char === ")") parens = Math.max(0, parens - 1);
    if (pendingSpace && cssNeedsSpace(outputValue.at(-1), char)) outputValue += " ";
    pendingSpace = false;
    outputValue += char;
  }
  return outputValue.trim();
}

export function formatCss(input) {
  const compact = minifyCss(input);
  let outputValue = "";
  let quote = "";
  let escaped = false;
  let depth = 0;
  let parens = 0;
  const indent = () => "  ".repeat(Math.max(0, depth));
  for (let at = 0; at < compact.length; at += 1) {
    const char = compact[at];
    if (quote) {
      outputValue += char;
      if (escaped) escaped = false;
      else if (char === "\\") escaped = true;
      else if (char === quote) quote = "";
      continue;
    }
    if (char === "\"" || char === "'") {
      quote = char;
      outputValue += char;
      continue;
    }
    if (char === "(") parens += 1;
    if (char === ")") parens = Math.max(0, parens - 1);
    if (char === "{") {
      outputValue = `${outputValue.trimEnd()} {\n${indent()}  `;
      depth += 1;
    } else if (char === "}") {
      depth = Math.max(0, depth - 1);
      const before = outputValue.trimEnd();
      outputValue = `${before}${/[{};]$/.test(before) ? "" : ";"}\n${indent()}}\n\n${indent()}`;
    } else if (char === ";" && parens === 0) {
      outputValue = `${outputValue.trimEnd()};\n${indent()}`;
    } else if (char === ":" && parens === 0) {
      // In a selector (a:hover) the colon stays as it is.
      outputValue += cssBeforeBlock(compact, at + 1) ? ":" : ": ";
    } else if (char === "," && depth === 0 && parens === 0) {
      outputValue = `${outputValue.trimEnd()},\n${indent()}`;
    } else {
      outputValue += char;
    }
  }
  return outputValue.trim();
}

export function formatXml(input) {
  // Tokenise into markup (comments, CDATA, processing instructions, doctype,
  // tags with quoted attributes) and text, then indent by element depth.
  const tokenPattern = /(<!--[\s\S]*?-->|<!\[CDATA\[[\s\S]*?\]\]>|<\?[\s\S]*?\?>|<!DOCTYPE(?:[^>[]|\[[\s\S]*?\])*>|<\/?[A-Za-z_:][^>"']*(?:(?:"[^"]*"|'[^']*')[^>"']*)*>)/i;
  const parts = input.split(tokenPattern).filter((part) => part && part.trim());
  const isOpen = (part) => /^<[A-Za-z_:]/.test(part) && !/\/>$/.test(part);
  const isClose = (part) => /^<\//.test(part);
  const isMarkup = (part) => part.startsWith("<") && tokenPattern.test(part);
  const lines = [];
  let depth = 0;
  for (let i = 0; i < parts.length; i += 1) {
    const part = parts[i].trim();
    const indent = "  ".repeat(depth);
    if (isOpen(part)) {
      const next = parts[i + 1]?.trim();
      const after = parts[i + 2]?.trim();
      if (next && isClose(next)) {
        lines.push(`${indent}${part}${next}`);
        i += 1;
        continue;
      }
      if (next && !isMarkup(next) && after && isClose(after)) {
        lines.push(`${indent}${part}${next}${after}`);
        i += 2;
        continue;
      }
      lines.push(`${indent}${part}`);
      depth += 1;
      continue;
    }
    if (isClose(part)) {
      depth = Math.max(0, depth - 1);
      lines.push(`${"  ".repeat(depth)}${part}`);
      continue;
    }
    lines.push(`${indent}${part}`);
  }
  return lines;
}

export function parseCsv(input, delimiter = ",") {
  const rows = [];
  let row = [];
  let cell = "";
  let quote = false;
  const separator = delimiter || ",";
  for (let i = 0; i < input.length; i += 1) {
    const char = input[i];
    const next = input[i + 1];
    if (char === '"' && quote && next === '"') {
      cell += '"';
      i += 1;
    } else if (char === '"' && (quote || !cell.trim())) {
      // Only a quote at the start of a cell opens one: in 5" pipe it is an inch.
      quote = !quote;
      if (quote) cell = "";
    } else if (!quote && input.startsWith(separator, i)) {
      row.push(cell);
      cell = "";
      i += separator.length - 1;
    } else if ((char === "\n" || char === "\r") && !quote) {
      if (char === "\r" && next === "\n") i += 1;
      row.push(cell);
      rows.push(row);
      row = [];
      cell = "";
    } else {
      cell += char;
    }
  }
  row.push(cell);
  rows.push(row);
  return rows.filter((items) => items.some((item) => item.trim()));
}

export function normalizeCsvHeaders(headers, rows) {
  const maxColumns = Math.max(headers.length, ...rows.map((row) => row.length), 0);
  const seen = new Map();
  return Array.from({ length: maxColumns }, (_, index) => {
    const raw = (headers[index] || "").trim();
    const base = raw || `column_${index + 1}`;
    const count = seen.get(base) || 0;
    seen.set(base, count + 1);
    return count ? `${base}_${count + 1}` : base;
  });
}

export function csvEscape(value, delimiter = ",") {
  const text = value == null ? "" : typeof value === "object" ? JSON.stringify(value) : String(value);
  return text.includes('"') || text.includes("\n") || text.includes("\r") || text.includes(delimiter)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

export function markdownToHtml(markdown) {
  const lines = String(markdown).replace(/\r\n?/g, "\n").split("\n");
  const html = [];
  const codeSpans = [];
  const inline = (raw) => {
    let text = escapeHtml(raw).replace(/`([^`]+)`/g, (_, code) => {
      codeSpans.push(`<code>${code}</code>`);
      return `\u0000${codeSpans.length - 1}\u0000`;
    });
    text = text
      .replace(/!\[([^\]]*)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, '<a href="$2">$1</a>')
      .replace(/\[([^\]]+)\]\(([^)\s]+)(?:\s+&quot;[^&]*&quot;)?\)/g, '<a href="$2">$1</a>')
      .replace(/(\*\*|__)(?=\S)([\s\S]*?\S)\1/g, "<strong>$2</strong>")
      .replace(/(^|[^*\w])\*(?=\S)([^*]*?\S)\*(?!\*)/g, "$1<em>$2</em>")
      .replace(/(^|[^_\w])_(?=\S)([^_]*?\S)_(?![_\w])/g, "$1<em>$2</em>")
      .replace(/~~(?=\S)([\s\S]*?\S)~~/g, "<del>$1</del>")
      .replace(/ {2,}$/, "<br>");
    return text.replace(/\u0000(\d+)\u0000/g, (_, index) => codeSpans[Number(index)]);
  };
  const listPattern = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/;
  // One list, with the lists indented under its items. Returns the line after it.
  const readList = (start) => {
    const first = lines[start].match(listPattern);
    const depth = first[1].length;
    const ordered = /^\d/.test(first[2]);
    const items = [];
    let at = start;
    while (at < lines.length) {
      const match = lines[at].match(listPattern);
      if (!match) break;
      if (match[1].length >= depth + 2 && items.length) {
        const [inner, next] = readList(at);
        items[items.length - 1] += inner;
        at = next;
        continue;
      }
      if (match[1].length < depth || /^\d/.test(match[2]) !== ordered) break;
      const task = match[3].match(/^\[([ xX])\]\s+(.*)$/);
      items.push(task ? `${task[1].trim() ? "&#9745;" : "&#9744;"} ${inline(task[2])}` : inline(match[3]));
      at += 1;
    }
    const tag = ordered ? "ol" : "ul";
    const from = ordered && Number.parseInt(first[2], 10) !== 1 ? ` start="${Number.parseInt(first[2], 10)}"` : "";
    return [`<${tag}${from}>${items.map((item) => `<li>${item}</li>`).join("")}</${tag}>`, at];
  };
  let paragraph = [];
  const flushParagraph = () => {
    if (paragraph.length) html.push(`<p>${paragraph.map(inline).join("\n")}</p>`);
    paragraph = [];
  };
  for (let i = 0; i < lines.length; i += 1) {
    const line = lines[i];
    const fence = line.match(/^\s*(```|~~~)\s*([\w+-]*)\s*$/);
    if (fence) {
      flushParagraph();
      const code = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith(fence[1])) {
        code.push(lines[i]);
        i += 1;
      }
      const language = fence[2] ? ` class="language-${escapeAttr(fence[2])}"` : "";
      html.push(`<pre><code${language}>${escapeHtml(code.join("\n"))}</code></pre>`);
      continue;
    }
    if (!line.trim()) {
      flushParagraph();
      continue;
    }
    const heading = line.match(/^\s{0,3}(#{1,6})\s+(.*?)\s*#*\s*$/);
    if (heading) {
      flushParagraph();
      html.push(`<h${heading[1].length}>${inline(heading[2])}</h${heading[1].length}>`);
      continue;
    }
    if (/^\s{0,3}([-*_])(\s*\1){2,}\s*$/.test(line)) {
      flushParagraph();
      html.push("<hr>");
      continue;
    }
    if (/^\s{0,3}>/.test(line)) {
      flushParagraph();
      const quote = [];
      while (i < lines.length && /^\s{0,3}>/.test(lines[i])) {
        quote.push(lines[i].replace(/^\s{0,3}>\s?/, ""));
        i += 1;
      }
      i -= 1;
      html.push(`<blockquote>${markdownToHtml(quote.join("\n"))}</blockquote>`);
      continue;
    }
    if (listPattern.test(line)) {
      flushParagraph();
      const [list, next] = readList(i);
      html.push(list);
      i = next - 1;
      continue;
    }
    if (line.includes("|") && /^\s*\|?\s*:?-{3,}:?\s*(\|\s*:?-{3,}:?\s*)*\|?\s*$/.test(lines[i + 1] || "")) {
      flushParagraph();
      const cells = (row) => row.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((cell) => cell.trim());
      const head = cells(line).map((cell) => `<th>${inline(cell)}</th>`).join("");
      const body = [];
      i += 2;
      while (i < lines.length && lines[i].includes("|") && lines[i].trim()) {
        body.push(`<tr>${cells(lines[i]).map((cell) => `<td>${inline(cell)}</td>`).join("")}</tr>`);
        i += 1;
      }
      i -= 1;
      html.push(`<table><thead><tr>${head}</tr></thead><tbody>${body.join("")}</tbody></table>`);
      continue;
    }
    paragraph.push(line);
  }
  flushParagraph();
  return html.join("\n");
}

export function randomChoice(items) {
  return items[Math.floor(Math.random() * items.length)];
}

export function uuidv4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return [...bytes].map((byte, index) => {
    const value = byte.toString(16).padStart(2, "0");
    return [4, 6, 8, 10].includes(index) ? `-${value}` : value;
  }).join("");
}

export function base64UrlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0)));
}

export function bytesToHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

export function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.slice(i, i + chunk));
  }
  return btoa(binary);
}

export function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result || "")));
    reader.addEventListener("error", () => reject(reader.error || new Error("Could not read file.")));
    reader.readAsDataURL(file);
  });
}

export function base64ToBytes(value) {
  const clean = value.trim().replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

export function searchParamsToObject(searchParams) {
  const outputValue = {};
  searchParams.forEach((value, key) => {
    if (Object.hasOwn(outputValue, key)) {
      outputValue[key] = Array.isArray(outputValue[key])
        ? [...outputValue[key], value]
        : [outputValue[key], value];
    } else {
      outputValue[key] = value;
    }
  });
  return outputValue;
}

export function randomAlphabetId(length, alphabet) {
  const max = Math.floor(256 / alphabet.length) * alphabet.length;
  const chars = [];
  while (chars.length < length) {
    const bytes = crypto.getRandomValues(new Uint8Array(Math.max(16, (length - chars.length) * 2)));
    for (const byte of bytes) {
      if (byte >= max) continue;
      chars.push(alphabet[byte % alphabet.length]);
      if (chars.length === length) break;
    }
  }
  return chars.join("");
}

export function stopActiveRegexWorker(reason = "Regex run was cancelled.") {
  const worker = activeRegexWorker;
  const timer = activeRegexTimer;
  const reject = activeRegexReject;
  activeRegexWorker = null;
  activeRegexTimer = 0;
  activeRegexReject = null;

  if (timer) window.clearTimeout(timer);
  if (worker) worker.terminate();
  if (reject) reject(new Error(reason));
}

export function runRegexWorker(pattern, flags, text, timeout = 2000) {
  return new Promise((resolve, reject) => {
    if (!window.Worker) {
      reject(new Error("Web Workers are not available in this browser."));
      return;
    }

    stopActiveRegexWorker("Regex run was replaced by a newer input.");
    const worker = new Worker("js/regex-worker.js?v=f31ccf0ab6");
    let timer = 0;
    activeRegexWorker = worker;
    activeRegexReject = reject;

    const finish = (callback) => {
      if (activeRegexWorker === worker) {
        activeRegexWorker = null;
        activeRegexTimer = 0;
        activeRegexReject = null;
      }
      window.clearTimeout(timer);
      worker.terminate();
      callback();
    };

    const stopAfter = (wait, message) => {
      window.clearTimeout(timer);
      timer = window.setTimeout(() => finish(() => reject(new Error(message))), wait);
      activeRegexTimer = timer;
    };
    // The worker says when it has loaded. Only then does the time limit for the
    // pattern start, so a slow connection is not taken for a slow pattern.
    stopAfter(20000, "The regex tester could not load. Check your connection and try again.");

    worker.addEventListener("message", (event) => {
      if (event.data?.ready) {
        stopAfter(timeout, "Regex took too long and was stopped. Try a safer pattern or shorter test text.");
        return;
      }
      finish(() => {
        if (event.data?.ok) resolve(event.data.matches || []);
        else reject(new Error(event.data?.error || "Regex failed."));
      });
    });

    worker.addEventListener("error", (event) => {
      finish(() => reject(new Error(event.message || "Regex worker failed.")));
    });

    worker.postMessage({ pattern, flags, text });
  });
}

export function wordsFromText(text) {
  return text.match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) || [];
}

export function toWords(value) {
  return String(value)
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

export function toTitle(word) {
  return word ? `${word[0].toUpperCase()}${word.slice(1)}` : "";
}

export function parseSemverValue(value) {
  const match = String(value).trim().replace(/^v/i, "").match(/^(\d+)(?:\.(\d+))?(?:\.(\d+))?(?:-([0-9A-Za-z.-]+))?(?:\+([0-9A-Za-z.-]+))?$/);
  if (!match) return null;
  return {
    major: Number(match[1] || 0),
    minor: Number(match[2] || 0),
    patch: Number(match[3] || 0),
    pre: match[4] || "",
    build: match[5] || ""
  };
}

export function comparePreRelease(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const left = a.split(".");
  const right = b.split(".");
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    if (left[i] == null) return -1;
    if (right[i] == null) return 1;
    const isNumber = (part) => /^\d+$/.test(part);
    const ln = Number(left[i]);
    const rn = Number(right[i]);
    const bothNumeric = isNumber(left[i]) && isNumber(right[i]);
    if (bothNumeric && ln !== rn) return ln > rn ? 1 : -1;
    if (isNumber(left[i]) !== isNumber(right[i])) return isNumber(left[i]) ? -1 : 1;
    if (!bothNumeric && left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

export function compareSemverValues(a, b) {
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  return comparePreRelease(a.pre, b.pre);
}

export function setActiveAction(root, activeSelector, selectors) {
  selectors.forEach((selector) => {
    const button = $(selector, root);
    const active = selector === activeSelector;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

export function flashAction(button) {
  button.classList.remove("is-flashing");
  void button.offsetWidth;
  button.classList.add("is-flashing");
  window.setTimeout(() => button.classList.remove("is-flashing"), 440);
}
