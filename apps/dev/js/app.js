"use strict";

const THEME_KEY = "pt-dev-theme";
const RECENT_KEY = "pt-dev-recent";
const HOME_SCROLL_KEY = "pt-dev-home-scroll";
const HOME_RETURN_TOOL_KEY = "pt-dev-home-return-tool";
const RECENT_MAX = 4;

function createSafeStorage(storageName) {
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

const SafeStorage = createSafeStorage("localStorage");
const SafeSessionStorage = createSafeStorage("sessionStorage");

const CATEGORIES = [
  { id: "colors", label: "Colors & UI" },
  { id: "format", label: "Formatters" },
  { id: "encode", label: "Encode & Crypto" },
  { id: "data", label: "Data & Time" },
  { id: "mobile", label: "Mobile" },
  { id: "ai", label: "AI & ML" }
];

const ICONS = {
  color: "M12 22a7 7 0 0 0 7-7c0-5-7-13-7-13S5 10 5 15a7 7 0 0 0 7 7z",
  gradient: "M4 4h16v16H4z M4 20 20 4",
  code: "M8 9l-4 3 4 3 M16 9l4 3-4 3 M14 5l-4 14",
  braces: "M8 4H6a2 2 0 0 0-2 2v3a2 2 0 0 1-2 2 2 2 0 0 1 2 2v3a2 2 0 0 0 2 2h2 M16 4h2a2 2 0 0 1 2 2v3a2 2 0 0 0 2 2 2 2 0 0 0-2 2v3a2 2 0 0 1-2 2h-2",
  regex: "M4 12h16 M8 8v8 M6 10l4 4 M10 10l-4 4 M15 8v8 M18 8v8",
  lock: "M6 10h12v10H6z M8 10V8a4 4 0 0 1 8 0v2",
  link: "M10 13a5 5 0 0 0 7.07 0l2-2a5 5 0 0 0-7.07-7.07l-1.2 1.2 M14 11a5 5 0 0 0-7.07 0l-2 2A5 5 0 0 0 12 20.07l1.2-1.2",
  clock: "M12 8v5l3 2 M21 12a9 9 0 1 1-18 0 9 9 0 0 1 18 0z",
  phone: "M8 2h8a2 2 0 0 1 2 2v16a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2V4a2 2 0 0 1 2-2z M11 18h2",
  spark: "M12 2l1.7 5.3L19 9l-5.3 1.7L12 16l-1.7-5.3L5 9l5.3-1.7L12 2z M19 15l.8 2.2L22 18l-2.2.8L19 21l-.8-2.2L16 18l2.2-.8L19 15z",
  hash: "M10 3 8 21 M16 3l-2 18 M4 8h17 M3 16h17",
  list: "M8 6h13 M8 12h13 M8 18h13 M3 6h.01 M3 12h.01 M3 18h.01",
  image: "M4 5h16v14H4z M8 13l2.5-3 3.5 4.5 2-2.5 4 5 M8.5 8.5h.01",
  mobile: "M7 2h10v20H7z M11 18h2 M10 6h4",
  text: "M4 7V4h16v3 M9 20h6 M12 4v16",
  shield: "M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z"
};

const TOOLS = [
  { id: "image-color-extractor", name: "Image Color Extractor", category: "colors", desc: "Extract OKLCH, Display P3 and Tailwind palettes from local images", icon: ICONS.image },
  { id: "gradient-generator", name: "Gradient Generator", category: "colors", desc: "Build CSS gradients visually", icon: ICONS.gradient },
  { id: "color-converter", name: "HEX RGB HSL Converter", category: "colors", desc: "Convert colors both ways", icon: ICONS.color },
  { id: "contrast-checker", name: "Contrast Checker", category: "colors", desc: "WCAG contrast ratio", icon: ICONS.color },
  { id: "palette-generator", name: "Palette Generator", category: "colors", desc: "Generate UI palettes from a seed", icon: ICONS.spark },

  { id: "json-formatter", name: "JSON Formatter", category: "format", desc: "Format, minify and sort JSON", icon: ICONS.braces },
  { id: "html-formatter", name: "HTML Formatter", category: "format", desc: "Pretty print or minify HTML", icon: ICONS.code },
  { id: "css-minifier", name: "CSS Minifier", category: "format", desc: "Minify CSS locally", icon: ICONS.code },
  { id: "xml-formatter", name: "XML Formatter", category: "format", desc: "Format compact XML", icon: ICONS.code },
  { id: "markdown-preview", name: "Markdown Preview", category: "format", desc: "Preview Markdown safely", icon: ICONS.text },
  { id: "csv-json-converter", name: "CSV JSON Converter", category: "format", desc: "Convert CSV and JSON arrays", icon: ICONS.list },

  { id: "regex-tester", name: "Regex Tester", category: "encode", desc: "Test patterns and groups", icon: ICONS.regex },
  { id: "base64", name: "Base64 Encoder Decoder", category: "encode", desc: "Encode and decode UTF-8 text", icon: ICONS.code },
  { id: "url-encoder", name: "URL Encoder Decoder", category: "encode", desc: "Encode, decode and parse URLs", icon: ICONS.link },
  { id: "jwt-decoder", name: "JWT Decoder", category: "encode", desc: "Decode header and payload", icon: ICONS.lock },
  { id: "hash-generator", name: "Hash Generator", category: "encode", desc: "SHA hashes with Web Crypto", icon: ICONS.hash },

  { id: "timestamp-converter", name: "Timestamp Converter", category: "data", desc: "Unix, ISO and local time", icon: ICONS.clock },
  { id: "uuid-generator", name: "UUID Generator", category: "data", desc: "UUID v4 and short IDs", icon: ICONS.hash },
  { id: "lorem-ipsum", name: "Lorem Ipsum Generator", category: "data", desc: "Generate placeholder copy", icon: ICONS.text },
  { id: "dummy-json", name: "Dummy JSON Generator", category: "data", desc: "Generate fake users, products and events", icon: ICONS.braces },
  { id: "semver-compare", name: "Semver Compare", category: "data", desc: "Compare version numbers", icon: ICONS.list },
  { id: "case-converter", name: "Developer Case Converter", category: "data", desc: "camel, Pascal, snake, kebab", icon: ICONS.text },

  { id: "mobile-density", name: "Mobile Density Converter", category: "mobile", desc: "dp, pt, px and density buckets", icon: ICONS.mobile },
  { id: "flutter-color", name: "Flutter Color Helper", category: "mobile", desc: "Create Flutter, Android and iOS color code", icon: ICONS.mobile },
  { id: "app-icon-sizes", name: "App Icon Sizes", category: "mobile", desc: "PWA, iOS and Android icon checklist", icon: ICONS.image },

  { id: "jsonl-validator", name: "JSONL Validator", category: "ai", desc: "Validate JSON Lines datasets", icon: ICONS.braces },
  { id: "token-estimator", name: "Token Estimator", category: "ai", desc: "Rough tokens, words and characters", icon: ICONS.spark }
];

let currentCategory = "all";
let currentQuery = "";
let currentToolCleanup = null;
let activeRegexWorker = null;
let activeRegexTimer = 0;
let activeRegexReject = null;
let deferredInstallPrompt = null;
const templateCache = new Map();

function instantScrollTo(top = 0) {
  window.scrollTo({ top, left: 0, behavior: "auto" });
}

function replaceWithHomeRoute() {
  window.history.replaceState(null, "", `${window.location.pathname}${window.location.search}#/`);
  route();
  requestAnimationFrame(restoreHomePosition);
}

function $(selector, root = document) {
  return root.querySelector(selector);
}

function $all(selector, root = document) {
  return [...root.querySelectorAll(selector)];
}

function escapeHtml(value) {
  return String(value)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;")
    .replaceAll("'", "&#039;");
}

function escapeAttr(value) {
  return escapeHtml(value).replaceAll("`", "&#096;");
}

function iconPath(path) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
}

function toast(message, type = "success") {
  const wrap = $("#toast-container");
  if (!wrap) return;
  while (wrap.children.length >= 2) {
    wrap.firstElementChild?.remove();
  }
  const item = document.createElement("div");
  item.className = `toast ${type}`;
  item.textContent = message;
  wrap.appendChild(item);
  window.setTimeout(() => item.remove(), 2600);
}

function fallbackCopyText(text) {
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

function showManualCopy(text) {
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

function selectTextForManualCopy(text, source) {
  if (source && "select" in source) {
    source.focus({ preventScroll: true });
    source.select();
    if (typeof source.setSelectionRange === "function") source.setSelectionRange(0, source.value.length);
    return true;
  }

  if (source && window.getSelection) {
    const selection = window.getSelection();
    const range = document.createRange();
    range.selectNodeContents(source);
    selection.removeAllRanges();
    selection.addRange(range);
    return Boolean(selection.toString());
  }

  showManualCopy(text);
  return true;
}

async function copyText(text, source = null, message = "Copied") {
  const value = String(text ?? "");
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

function bindCopy(container) {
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

function downloadTextFile(filename, text, type = "text/plain") {
  const blob = new Blob([text], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 0);
}

function toolShell(tool, body) {
  return `
    <div class="tool-header">
      <h2>${escapeHtml(tool.name)}</h2>
      <p>${escapeHtml(tool.desc)}. Everything runs locally in this browser.</p>
    </div>
    <div class="tool-dashboard">${body}</div>
  `;
}

function categoryLabel(id) {
  return CATEGORIES.find((cat) => cat.id === id)?.label || "Tool";
}

function textarea(id, label, value = "", rows = 10) {
  return `
    <div class="field">
      <label for="${id}">${label}</label>
      <textarea id="${id}" class="textarea" rows="${rows}" spellcheck="false">${escapeHtml(value)}</textarea>
    </div>
  `;
}

function output(id, label = "Output") {
  return `
    <div class="field">
      <div class="row">
        <span class="mini-label">${label}</span>
        <button class="btn-secondary" type="button" data-copy-target="#${id}">Copy</button>
      </div>
      <pre id="${id}" class="output"></pre>
    </div>
  `;
}

function panel(title, body, note = "") {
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

function statGrid(items) {
  return `<div class="stats-grid">${items.map(([label, value]) => `
    <div class="stat"><span>${escapeHtml(label)}</span><strong>${escapeHtml(value)}</strong></div>
  `).join("")}</div>`;
}

function resultGrid(items) {
  return `<div class="result-grid">${items.map(([label, value]) => `
    <div class="result-card"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>
  `).join("")}</div>`;
}

function formatBytes(bytes) {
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

function debounce(fn, delay = 120) {
  let timer = 0;
  return (...args) => {
    window.clearTimeout(timer);
    timer = window.setTimeout(() => fn(...args), delay);
  };
}

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
}

function currentTheme() {
  return document.documentElement.getAttribute("data-theme")
    || (matchMedia("(prefers-color-scheme: dark)").matches ? "dark" : "light");
}

function initTheme() {
  const saved = SafeStorage.getItem(THEME_KEY);
  if (saved === "light" || saved === "dark") applyTheme(saved);
  const button = $("#theme-toggle");
  if (!button) return;
  button.addEventListener("click", () => {
    const next = currentTheme() === "dark" ? "light" : "dark";
    const rect = button.getBoundingClientRect();
    const x = Math.round(rect.left + rect.width / 2);
    const y = Math.round(rect.top + rect.height / 2);
    const radius = Math.hypot(
      Math.max(x, window.innerWidth - x),
      Math.max(y, window.innerHeight - y)
    );

    document.documentElement.style.setProperty("--theme-x", `${x}px`);
    document.documentElement.style.setProperty("--theme-y", `${y}px`);
    document.documentElement.style.setProperty("--theme-r", `${Math.ceil(radius)}px`);

    const setNext = () => {
      applyTheme(next);
      SafeStorage.setItem(THEME_KEY, next);
    };

    if (matchMedia("(prefers-reduced-motion: reduce)").matches || !document.startViewTransition) {
      setNext();
      return;
    }

    try {
      const transition = document.startViewTransition(setNext);
      transition.ready?.catch(() => {});
      transition.updateCallbackDone?.catch(() => {});
      transition.finished?.catch(() => {});
    } catch {
      setNext();
    }
  });
}

function initInstallPrompt() {
  const button = $("#pwa-install-btn");
  if (!button || window.matchMedia("(display-mode: standalone)").matches) return;

  window.addEventListener("beforeinstallprompt", (event) => {
    event.preventDefault();
    deferredInstallPrompt = event;
    button.classList.remove("hidden");
  });

  button.addEventListener("click", async () => {
    if (!deferredInstallPrompt) return;
    const promptEvent = deferredInstallPrompt;
    deferredInstallPrompt = null;
    button.disabled = true;
    try {
      await promptEvent.prompt();
      const choice = await promptEvent.userChoice.catch(() => null);
      if (choice?.outcome === "accepted") toast("Pocket Dev installed.");
    } finally {
      button.disabled = false;
      button.classList.add("hidden");
    }
  });

  window.addEventListener("appinstalled", () => {
    deferredInstallPrompt = null;
    button.classList.add("hidden");
  });
}

function initServiceWorker() {
  if (!("serviceWorker" in navigator) || !location.protocol.startsWith("http")) return;

  // Reload only when this app's own worker is replaced by a newer version.
  // The first install (or a hand-over from the site-wide /sw.js) must not
  // reload, otherwise work the user has just started in a tool is lost.
  const ownWorkerUrl = new URL("sw.js", location.href).href;
  let activeWorkerUrl = navigator.serviceWorker.controller?.scriptURL || "";
  let refreshPending = false;
  const reloadWhenIdle = () => {
    if (refreshPending) return;
    if (!location.hash.startsWith("#/tool/")) {
      refreshPending = true;
      window.location.reload();
      return;
    }
    // Inside a tool: wait until the user goes back home before refreshing.
    window.addEventListener("hashchange", function onHashChange() {
      if (location.hash.startsWith("#/tool/")) return;
      window.removeEventListener("hashchange", onHashChange);
      refreshPending = true;
      window.location.reload();
    });
  };
  navigator.serviceWorker.addEventListener("controllerchange", () => {
    const previousUrl = activeWorkerUrl;
    activeWorkerUrl = navigator.serviceWorker.controller?.scriptURL || "";
    if (!navigator.onLine) return;
    if (previousUrl.split("?")[0] !== ownWorkerUrl) return;
    reloadWhenIdle();
  });

  navigator.serviceWorker.register("sw.js")
    .then((registration) => {
      if (navigator.onLine) registration.update().catch(() => {});
      window.addEventListener("online", () => registration.update().catch(() => {}));
    })
    .catch((error) => console.warn("[sw] registration failed:", error));
}

function renderCategories() {
  const root = $("#categories");
  if (!root) return;
  root.replaceChildren();
  const categories = [{ id: "all", label: "All" }, ...CATEGORIES];
  categories.forEach((category) => {
    const button = document.createElement("button");
    button.className = `chip${category.id === currentCategory ? " active" : ""}`;
    button.type = "button";
    button.textContent = category.label;
    button.dataset.category = category.id;
    button.addEventListener("click", () => {
      currentCategory = category.id;
      $all(".chip", root).forEach((chip) => chip.classList.toggle("active", chip.dataset.category === category.id));
      button.classList.remove("chip-tapped");
      void button.offsetWidth;
      button.classList.add("chip-tapped");
      button.addEventListener("animationend", () => button.classList.remove("chip-tapped"), { once: true });
      renderHomeGrid({ animate: true });
    });
    root.appendChild(button);
  });
}

function makeToolCard(tool) {
  const card = document.createElement("a");
  card.className = "tool-card";
  card.href = `#/tool/${encodeURIComponent(tool.id)}`;
  card.setAttribute("role", "listitem");
  card.addEventListener("click", () => {
    SafeSessionStorage.setItem(HOME_SCROLL_KEY, String(window.scrollY || 0));
    SafeSessionStorage.setItem(HOME_RETURN_TOOL_KEY, tool.id);
    pushRecent(tool.id);
  });
  card.innerHTML = `
    <span class="icon-wrap">${iconPath(tool.icon)}</span>
    <span class="name">${escapeHtml(tool.name)}</span>
    <span class="desc">${escapeHtml(tool.desc)}</span>
  `;
  return card;
}

function renderHomeGrid({ animate = true } = {}) {
  const grid = $("#tool-grid");
  if (!grid) return;
  grid.replaceChildren();
  grid.classList.remove("animate-cards", "stable-grid");
  if (animate) {
    void grid.offsetWidth;
    grid.classList.add("animate-cards");
  } else {
    grid.classList.add("stable-grid");
  }

  const query = currentQuery.trim().toLowerCase();
  const matches = (tool) => !query
    || tool.name.toLowerCase().includes(query)
    || tool.desc.toLowerCase().includes(query)
    || categoryLabel(tool.category).toLowerCase().includes(query);

  let count = 0;
  const categories = currentCategory === "all"
    ? CATEGORIES
    : CATEGORIES.filter((category) => category.id === currentCategory);

  categories.forEach((category) => {
    const tools = TOOLS.filter((tool) => tool.category === category.id && matches(tool));
    if (!tools.length) return;
    const label = document.createElement("div");
    label.className = "category-label";
    label.innerHTML = `<span class="cat-dot"></span>${escapeHtml(category.label)}`;
    grid.appendChild(label);
    tools.forEach((tool) => {
      const card = makeToolCard(tool);
      card.style.setProperty("--i", count);
      grid.appendChild(card);
      count += 1;
    });
  });

  if (!count) {
    const empty = document.createElement("p");
    empty.className = "search-empty";
    empty.textContent = currentQuery ? `No tools match "${currentQuery}".` : "No tools in this category.";
    grid.appendChild(empty);
  }
}

function getRecent() {
  try {
    const raw = JSON.parse(SafeStorage.getItem(RECENT_KEY) || "[]");
    return Array.isArray(raw) ? raw.filter((id) => TOOLS.some((tool) => tool.id === id)) : [];
  } catch {
    return [];
  }
}

function pushRecent(id) {
  const items = getRecent().filter((item) => item !== id);
  items.unshift(id);
  SafeStorage.setItem(RECENT_KEY, JSON.stringify(items.slice(0, RECENT_MAX)));
}

function renderRecent() {
  const existing = $("#recent-row");
  if (existing) existing.remove();
  const ids = getRecent();
  if (!ids.length) return;
  const search = $(".search-wrap");
  if (!search) return;
  const row = document.createElement("div");
  row.id = "recent-row";
  row.className = "recent-row";
  row.innerHTML = '<p class="recent-label">Recently used</p><div class="recent-scroll"></div>';
  const list = $(".recent-scroll", row);
  ids.map((id) => TOOLS.find((tool) => tool.id === id)).filter(Boolean).forEach((tool) => {
    const card = document.createElement("a");
    card.className = "recent-card";
    card.href = `#/tool/${encodeURIComponent(tool.id)}`;
    card.addEventListener("click", () => {
      SafeSessionStorage.setItem(HOME_SCROLL_KEY, String(window.scrollY || 0));
      SafeSessionStorage.setItem(HOME_RETURN_TOOL_KEY, tool.id);
      pushRecent(tool.id);
    });
    card.innerHTML = `<span class="recent-icon-wrap">${iconPath(tool.icon)}</span><span class="recent-name">${escapeHtml(tool.name)}</span>`;
    list.appendChild(card);
  });
  search.insertAdjacentElement("beforebegin", row);
}

function renderHome() {
  cleanupCurrentTool();
  $("#view-tool")?.classList.add("hidden");
  $("#view-home")?.classList.remove("hidden");
  $("#btn-back")?.classList.add("hidden");
  $("#tool-container")?.removeAttribute("data-category");
  setAppTitle("Pocket Dev");
  const count = $("#tool-count");
  if (count) count.textContent = String(TOOLS.length);
  const search = $("#tool-search");
  if (search && !search.dataset.ready) {
    search.placeholder = `Search ${TOOLS.length} tools...`;
    search.addEventListener("input", () => {
      currentQuery = search.value || "";
      renderHomeGrid({ animate: true });
    });
    search.dataset.ready = "true";
  }
  renderRecent();
  renderCategories();
  renderHomeGrid({ animate: false });
}

function cleanupCurrentTool() {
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

function registerToolCleanup(callback) {
  currentToolCleanup = typeof callback === "function" ? callback : null;
}

function setAppTitle(title) {
  const element = $("#app-title");
  if (!element) return;
  element.replaceChildren();
  const logo = document.createElement("img");
  logo.className = "app-logo";
  logo.src = "assets/pocket-tools-logo-192.png";
  logo.alt = "";
  logo.setAttribute("aria-hidden", "true");
  const text = document.createElement("span");
  text.textContent = title;
  element.append(logo, text);
}

async function loadToolTemplate(id) {
  if (templateCache.has(id)) return templateCache.get(id);
  const response = await fetch(`templates/${encodeURIComponent(id)}.html`, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Template not found: ${id}`);
  const html = await response.text();
  templateCache.set(id, html);
  return html;
}

async function renderTool(tool) {
  cleanupCurrentTool();
  $("#view-home")?.classList.add("hidden");
  $("#view-tool")?.classList.remove("hidden");
  $("#btn-back")?.classList.remove("hidden");
  setAppTitle(tool.name);
  const container = $("#tool-container");
  if (!container) return;
  container.dataset.category = tool.category;
  container.innerHTML = '<div class="skeleton" aria-hidden="true"></div>';
  instantScrollTo(0);
  try {
    container.innerHTML = await loadToolTemplate(tool.id);
    bindCopy(container);
    const initName = `init_${tool.id.replaceAll("-", "_")}`;
    if (typeof window[initName] === "function") window[initName](container);
    instantScrollTo(0);
  } catch (error) {
    console.error("[dev] tool template failed:", error);
    container.innerHTML = `
      <div class="tool-header">
        <h2>${escapeHtml(tool.name)}</h2>
        <p>This tool could not load. Go back and try again.</p>
      </div>
    `;
  }
}

function restoreHomePosition() {
  const saved = SafeSessionStorage.getItem(HOME_SCROLL_KEY);
  const savedScroll = Number(saved || 0);
  if (saved !== null && Number.isFinite(savedScroll)) {
    instantScrollTo(savedScroll);
    return;
  }

  const id = SafeSessionStorage.getItem(HOME_RETURN_TOOL_KEY);
  const card = id ? $(`.tool-card[href="#/tool/${CSS.escape(id)}"]`) : null;
  if (card) {
    card.scrollIntoView({ block: "center", behavior: "auto" });
    return;
  }
  instantScrollTo(0);
}

function route() {
  const hash = window.location.hash || "";
  if (!hash || hash === "#" || hash === "#/") {
    renderHome();
    return;
  }

  if (hash.startsWith("#/tool/")) {
    const id = decodeURIComponent(hash.replace("#/tool/", "")).trim();
    const tool = TOOLS.find((item) => item.id === id);
    if (tool) {
      renderTool(tool);
      return;
    }
  }

  replaceWithHomeRoute();
}

function sample(text = "") {
  return text.trim();
}

function setText(selector, value, root = document) {
  const element = $(selector, root);
  if (element) element.textContent = value;
}

function setHtml(selector, value, root = document) {
  const element = $(selector, root);
  if (element) element.innerHTML = value;
}

function fileToImage(file) {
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

function componentToHex(value) {
  return clamp255(value).toString(16).padStart(2, "0");
}

function rgbToHex(r, g, b) {
  return `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`.toUpperCase();
}

function randomHexColor() {
  return rgbToHex(
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256),
    Math.floor(Math.random() * 256)
  );
}

function hexToRgb(hex) {
  let raw = hex.trim().replace(/^#/, "");
  if (raw.length === 3) raw = raw.split("").map((char) => char + char).join("");
  if (!/^[0-9a-f]{6}$/i.test(raw)) return null;
  const num = Number.parseInt(raw, 16);
  return { r: (num >> 16) & 255, g: (num >> 8) & 255, b: num & 255 };
}

function hslToRgb(h, s, l) {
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

function rgbToHsl(r, g, b) {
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

function rgbToHsv(r, g, b) {
  r /= 255;
  g /= 255;
  b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const delta = max - min;
  let h = 0;
  if (delta !== 0) {
    if (max === r) h = 60 * (((g - b) / delta) % 6);
    else if (max === g) h = 60 * ((b - r) / delta + 2);
    else h = 60 * ((r - g) / delta + 4);
  }
  return {
    h: Math.round((h + 360) % 360),
    s: Math.round(max === 0 ? 0 : (delta / max) * 100),
    v: Math.round(max * 100)
  };
}

function rgbToCmyk(r, g, b) {
  const rr = r / 255;
  const gg = g / 255;
  const bb = b / 255;
  const k = 1 - Math.max(rr, gg, bb);
  if (k === 1) return { c: 0, m: 0, y: 0, k: 100 };
  return {
    c: Math.round(((1 - rr - k) / (1 - k)) * 100),
    m: Math.round(((1 - gg - k) / (1 - k)) * 100),
    y: Math.round(((1 - bb - k) / (1 - k)) * 100),
    k: Math.round(k * 100)
  };
}

function formatColorNumber(value, digits = 4) {
  return String(Number(value.toFixed(digits)));
}

function srgbToLinear(value) {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
}

function linearToEncoded(value) {
  const channel = Math.max(0, Math.min(1, value));
  return channel <= 0.0031308 ? channel * 12.92 : (1.055 * (channel ** (1 / 2.4))) - 0.055;
}

function encodedToRgb(value) {
  return clamp255(linearToEncoded(value) * 255);
}

function rgbToOklch(r, g, b) {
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

function oklchToRgb(lightness, chroma, hue) {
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

function rgbToDisplayP3(r, g, b) {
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

function parseColor(value) {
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

function clampPercent(value) {
  return Math.max(0, Math.min(100, Number(value) || 0));
}

function clamp255(value) {
  return Math.max(0, Math.min(255, Math.round(value)));
}

function clampAlpha(value) {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
}

function colorFunctionParts(value) {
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

function parseNumericPart(raw) {
  const match = String(raw).trim().match(/^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(%|deg|grad|rad|turn)?$/i);
  if (!match) return null;
  const value = Number(match[1]);
  if (!Number.isFinite(value)) return null;
  return { value, unit: (match[2] || "").toLowerCase() };
}

function parseRgbChannel(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (part.unit === "%") return part.value >= 0 && part.value <= 100 ? clamp255((part.value / 100) * 255) : null;
  if (part.unit) return null;
  return part.value >= 0 && part.value <= 255 ? clamp255(part.value) : null;
}

function parsePercentPart(raw) {
  const part = parseNumericPart(raw);
  return part && part.unit === "%" && part.value >= 0 && part.value <= 100 ? part.value : null;
}

function parseAlphaPart(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (part.unit === "%") return part.value >= 0 && part.value <= 100 ? part.value / 100 : null;
  if (part.unit) return null;
  return part.value >= 0 && part.value <= 1 ? part.value : null;
}

function parseHuePart(raw) {
  const part = parseNumericPart(raw);
  if (!part) return null;
  if (!part.unit || part.unit === "deg") return part.value;
  if (part.unit === "turn") return part.value * 360;
  if (part.unit === "rad") return part.value * 180 / Math.PI;
  if (part.unit === "grad") return part.value * 0.9;
  return null;
}

function alphaToHex(alpha) {
  return componentToHex(Math.round(clampAlpha(alpha) * 255)).toUpperCase();
}

function alphaText(alpha) {
  return String(Number(clampAlpha(alpha).toFixed(3)));
}

let sharedColorCanvas = null;
let sharedColorContext = null;

function parseCssNamedColor(raw) {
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

function colorBlock(hex, label = hex) {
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

function luminance({ r, g, b }) {
  const convert = (value) => {
    const v = value / 255;
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
  };
  return 0.2126 * convert(r) + 0.7152 * convert(g) + 0.0722 * convert(b);
}

function contrastRatio(a, b) {
  const l1 = luminance(a);
  const l2 = luminance(b);
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

function apcaContrast(text, background) {
  const textY = luminance(text);
  const backgroundY = luminance(background);
  const polarity = backgroundY > textY ? 1 : -1;
  const score = polarity === 1
    ? (backgroundY ** 0.56 - textY ** 0.57) * 1.14
    : (backgroundY ** 0.65 - textY ** 0.62) * 1.14;
  return score * 100;
}

function apcaLabel(score) {
  const absolute = Math.abs(score);
  if (absolute >= 75) return "Strong";
  if (absolute >= 60) return "Good";
  if (absolute >= 45) return "Large text";
  if (absolute >= 30) return "Spot text";
  return "Low";
}

function blendColor(foreground, background) {
  const alpha = clampAlpha(foreground.a ?? 1);
  return {
    r: Math.round((foreground.r * alpha) + (background.r * (1 - alpha))),
    g: Math.round((foreground.g * alpha) + (background.g * (1 - alpha))),
    b: Math.round((foreground.b * alpha) + (background.b * (1 - alpha))),
    a: 1
  };
}

function colorInputValue(color) {
  const hex = rgbToHex(color.r, color.g, color.b);
  const alpha = clampAlpha(color.a ?? 1);
  return alpha < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaText(alpha)})` : hex;
}

function colorCssValue(color) {
  const alpha = clampAlpha(color.a ?? 1);
  return alpha < 1 ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaText(alpha)})` : rgbToHex(color.r, color.g, color.b);
}

function sortObject(value) {
  if (Array.isArray(value)) return value.map(sortObject);
  if (value && typeof value === "object") {
    return Object.keys(value).sort().reduce((next, key) => {
      next[key] = sortObject(value[key]);
      return next;
    }, {});
  }
  return value;
}

function jsonDepth(value) {
  if (!value || typeof value !== "object") return 0;
  const children = Array.isArray(value) ? value : Object.values(value);
  return 1 + Math.max(0, ...children.map(jsonDepth));
}

function jsonKeyCount(value) {
  if (Array.isArray(value)) return value.reduce((sum, item) => sum + jsonKeyCount(item), 0);
  if (value && typeof value === "object") {
    return Object.entries(value).reduce((sum, [, item]) => sum + 1 + jsonKeyCount(item), 0);
  }
  return 0;
}

function minifyXml(input) {
  return input.replace(/>\s+</g, "><").replace(/\s{2,}/g, " ").trim();
}

function htmlStats(input, outputValue) {
  const tags = (input.match(/<\/?[a-z][^>]*>/gi) || []).length;
  return [["Input", formatBytes(new Blob([input]).size)], ["Output", formatBytes(new Blob([outputValue]).size)], ["Tags", String(tags)]];
}

const HTML_VOID_TAGS = new Set(["area", "base", "br", "col", "embed", "hr", "img", "input", "link", "meta", "param", "source", "track", "wbr"]);
const HTML_RAW_TEXT_TAGS = new Set(["script", "style"]);
const HTML_PREVIEW_BLOCKED_TAGS = new Set(["script", "style", "iframe", "object", "embed", "link", "meta", "base", "form", "input", "button", "textarea", "select", "option", "svg", "math"]);
const HTML_URI_ATTRS = new Set(["href", "src", "poster", "xlink:href"]);

function safePreviewUrl(value) {
  const raw = String(value || "").trim();
  if (!raw || raw.startsWith("#") || raw.startsWith("/") || raw.startsWith("./") || raw.startsWith("../")) return true;
  try {
    const url = new URL(raw, location.href);
    return ["http:", "https:", "mailto:", "tel:", "data:", "blob:"].includes(url.protocol);
  } catch {
    return false;
  }
}

function sanitizeHtmlForPreview(input) {
  const parsed = new DOMParser().parseFromString(input, "text/html");
  const template = document.createElement("template");

  const appendSafe = (source, target) => {
    if (source.nodeType === Node.TEXT_NODE) {
      target.append(document.createTextNode(source.textContent || ""));
      return;
    }
    if (source.nodeType !== Node.ELEMENT_NODE) return;

    const tag = source.tagName.toLowerCase();
    if (HTML_PREVIEW_BLOCKED_TAGS.has(tag)) return;

    const element = document.createElement(tag);
    [...source.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "style" || name === "srcdoc") return;
      if (HTML_URI_ATTRS.has(name) && !safePreviewUrl(attr.value)) return;
      element.setAttribute(attr.name, attr.value);
    });
    [...source.childNodes].forEach((child) => appendSafe(child, element));
    target.append(element);
  };

  [...parsed.body.childNodes].forEach((node) => appendSafe(node, template.content));
  return template.innerHTML;
}

function htmlAttrs(element) {
  return [...element.attributes].map((attr) => ` ${attr.name}="${escapeAttr(attr.value)}"`).join("");
}

function serializeHtmlDoctype(node) {
  let value = `<!DOCTYPE ${node.name || "html"}`;
  if (node.publicId) value += ` PUBLIC "${node.publicId}"`;
  if (node.systemId) value += node.publicId ? ` "${node.systemId}"` : ` SYSTEM "${node.systemId}"`;
  return `${value}>`;
}

const HTML_PRESERVE_WS_TAGS = new Set(["pre", "textarea", "listing", "plaintext", "xmp"]);
const HTML_BLOCK_TAGS = new Set([
  "address", "article", "aside", "blockquote", "body", "br", "canvas", "caption", "col", "colgroup", "dd", "details", "dialog",
  "div", "dl", "dt", "fieldset", "figcaption", "figure", "footer", "form", "h1", "h2", "h3", "h4", "h5", "h6", "head",
  "header", "hgroup", "hr", "html", "li", "link", "main", "menu", "meta", "nav", "noscript", "ol", "optgroup", "option",
  "p", "pre", "script", "section", "style", "summary", "table", "tbody", "td", "template", "tfoot", "th", "thead", "title",
  "tr", "ul", "video", "audio", "source", "track"
]);

function isBlockHtmlNode(node) {
  return Boolean(node) && node.nodeType === Node.ELEMENT_NODE && HTML_BLOCK_TAGS.has(node.tagName.toLowerCase());
}

function insidePreservedWhitespace(node) {
  for (let current = node.parentNode; current && current.nodeType === Node.ELEMENT_NODE; current = current.parentNode) {
    if (HTML_PRESERVE_WS_TAGS.has(current.tagName.toLowerCase())) return true;
  }
  return false;
}

function minifyHtmlText(node) {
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

function serializeHtmlNode(node, depth = 0, pretty = true) {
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
  const children = [...node.childNodes].map((child) => serializeHtmlNode(child, depth + 1, true)).filter(Boolean);
  if (!children.length) return `${indent}${open}</${tag}>`;
  if (children.length === 1 && node.childNodes.length === 1 && node.childNodes[0]?.nodeType === Node.TEXT_NODE) {
    return `${indent}${open}${children[0].trim()}</${tag}>`;
  }
  return `${indent}${open}\n${children.join("\n")}\n${indent}</${tag}>`;
}

function shouldSerializeFullHtmlDocument(input) {
  return /<!doctype\s+html|<html(?:\s|>)|<head(?:\s|>)|<body(?:\s|>)/i.test(input);
}

function serializeHtml(input, pretty = true) {
  const parsed = new DOMParser().parseFromString(input, "text/html");
  const nodes = shouldSerializeFullHtmlDocument(input) ? [...parsed.childNodes] : [...parsed.body.childNodes];
  const outputValue = nodes.map((node) => serializeHtmlNode(node, 0, pretty)).filter(Boolean).join(pretty ? "\n" : "");
  return outputValue || input.trim();
}

function formatHtml(input) {
  return serializeHtml(input, true);
}

function minifyHtml(input) {
  return serializeHtml(input, false);
}

function stripCssComments(input) {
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

function cssNeedsSpace(prev, next) {
  if (!prev || !next) return false;
  if ("{}:;,>+~)]".includes(next)) return false;
  if ("{}:;,>+~([".includes(prev)) return false;
  return true;
}

function minifyCss(input) {
  const clean = stripCssComments(input);
  let outputValue = "";
  let quote = "";
  let escaped = false;
  let pendingSpace = false;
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
    if ("{}:;,>+~".includes(char)) {
      outputValue = outputValue.trimEnd();
      outputValue += char;
      pendingSpace = false;
      continue;
    }
    if (pendingSpace && cssNeedsSpace(outputValue.at(-1), char)) outputValue += " ";
    pendingSpace = false;
    outputValue += char;
  }
  return outputValue.replace(/;}/g, "}").trim();
}

function formatCss(input) {
  const compact = minifyCss(input);
  let outputValue = "";
  let quote = "";
  let escaped = false;
  let depth = 0;
  let parens = 0;
  const indent = () => "  ".repeat(Math.max(0, depth));
  for (const char of compact) {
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
      outputValue = `${outputValue.trimEnd()}\n${indent()}}\n\n${indent()}`;
    } else if (char === ";") {
      outputValue = `${outputValue.trimEnd()};\n${indent()}`;
    } else if (char === ":" && parens === 0) {
      outputValue += ": ";
    } else if (char === "," && depth === 0 && parens === 0) {
      outputValue = `${outputValue.trimEnd()},\n${indent()}`;
    } else {
      outputValue += char;
    }
  }
  return outputValue.trim();
}

function formatXml(input) {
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

function parseCsv(input, delimiter = ",") {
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
    } else if (char === '"') {
      quote = !quote;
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

function normalizeCsvHeaders(headers, rows) {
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

function csvEscape(value, delimiter = ",") {
  const text = value == null ? "" : String(value);
  return text.includes('"') || text.includes("\n") || text.includes("\r") || text.includes(delimiter)
    ? `"${text.replaceAll('"', '""')}"`
    : text;
}

function markdownToHtml(markdown) {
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
      const ordered = /^\d/.test(line.match(listPattern)[2]);
      const items = [];
      while (i < lines.length && listPattern.test(lines[i])) {
        const match = lines[i].match(listPattern);
        if (/^\d/.test(match[2]) !== ordered) break;
        const task = match[3].match(/^\[([ xX])\]\s+(.*)$/);
        items.push(task
          ? `<li>${task[1].trim() ? "&#9745;" : "&#9744;"} ${inline(task[2])}</li>`
          : `<li>${inline(match[3])}</li>`);
        i += 1;
      }
      i -= 1;
      const tag = ordered ? "ol" : "ul";
      html.push(`<${tag}>${items.join("")}</${tag}>`);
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

function sanitizeMarkdownPreview(htmlString) {
  const doc = new DOMParser().parseFromString(htmlString, "text/html");
  doc.querySelectorAll("script, iframe, object, embed, form, input, button, textarea, select, option, svg, math").forEach((element) => element.remove());
  doc.body.querySelectorAll("*").forEach((element) => {
    [...element.attributes].forEach((attr) => {
      const name = attr.name.toLowerCase();
      if (name.startsWith("on") || name === "style" || name === "srcdoc") {
        element.removeAttribute(attr.name);
        return;
      }
      if (HTML_URI_ATTRS.has(name) && !safePreviewUrl(attr.value)) {
        element.removeAttribute(attr.name);
      }
    });
    if (element.tagName.toLowerCase() === "a") {
      element.setAttribute("target", "_blank");
      element.setAttribute("rel", "noopener");
    }
  });
  return doc.body.innerHTML;
}

function randomChoice(items) {
  return items[Math.floor(Math.random() * items.length)];
}

function uuidv4() {
  if (crypto.randomUUID) return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  bytes[6] = (bytes[6] & 0x0f) | 0x40;
  bytes[8] = (bytes[8] & 0x3f) | 0x80;
  return [...bytes].map((byte, index) => {
    const value = byte.toString(16).padStart(2, "0");
    return [4, 6, 8, 10].includes(index) ? `-${value}` : value;
  }).join("");
}

function base64UrlDecode(value) {
  const padded = value.replace(/-/g, "+").replace(/_/g, "/").padEnd(Math.ceil(value.length / 4) * 4, "=");
  return new TextDecoder().decode(Uint8Array.from(atob(padded), (char) => char.charCodeAt(0)));
}

function bytesToHex(buffer) {
  return [...new Uint8Array(buffer)].map((byte) => byte.toString(16).padStart(2, "0")).join("");
}

function bytesToBase64(bytes) {
  let binary = "";
  const chunk = 0x8000;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.slice(i, i + chunk));
  }
  return btoa(binary);
}

function fileToDataUrl(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.addEventListener("load", () => resolve(String(reader.result || "")));
    reader.addEventListener("error", () => reject(reader.error || new Error("Could not read file.")));
    reader.readAsDataURL(file);
  });
}

function base64ToBytes(value) {
  const clean = value.trim().replace(/\s+/g, "").replace(/-/g, "+").replace(/_/g, "/");
  const padded = clean.padEnd(Math.ceil(clean.length / 4) * 4, "=");
  return Uint8Array.from(atob(padded), (char) => char.charCodeAt(0));
}

function searchParamsToObject(searchParams) {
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

function randomAlphabetId(length, alphabet) {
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

function stopActiveRegexWorker(reason = "Regex run was cancelled.") {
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

function runRegexWorker(pattern, flags, text, timeout = 2000) {
  return new Promise((resolve, reject) => {
    if (!window.Worker) {
      reject(new Error("Web Workers are not available in this browser."));
      return;
    }

    stopActiveRegexWorker("Regex run was replaced by a newer input.");
    const worker = new Worker("js/regex-worker.js?v=1");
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

    timer = window.setTimeout(() => {
      finish(() => reject(new Error("Regex took too long and was stopped. Try a safer pattern or shorter test text.")));
    }, timeout);
    activeRegexTimer = timer;

    worker.addEventListener("message", (event) => {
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

function wordsFromText(text) {
  return text.trim().split(/[^A-Za-z0-9]+/).filter(Boolean);
}

function toWords(value) {
  return String(value)
    .replace(/([A-Z]+)([A-Z][a-z])/g, "$1 $2")
    .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
    .replace(/[_\-.]+/g, " ")
    .toLowerCase()
    .trim()
    .split(/\s+/)
    .filter(Boolean);
}

function toTitle(word) {
  return word ? `${word[0].toUpperCase()}${word.slice(1)}` : "";
}

function parseSemverValue(value) {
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

function comparePreRelease(a, b) {
  if (!a && !b) return 0;
  if (!a) return 1;
  if (!b) return -1;
  const left = a.split(".");
  const right = b.split(".");
  const max = Math.max(left.length, right.length);
  for (let i = 0; i < max; i += 1) {
    if (left[i] == null) return -1;
    if (right[i] == null) return 1;
    const ln = Number(left[i]);
    const rn = Number(right[i]);
    const bothNumeric = Number.isInteger(ln) && Number.isInteger(rn);
    if (bothNumeric && ln !== rn) return ln > rn ? 1 : -1;
    if (!bothNumeric && left[i] !== right[i]) return left[i] > right[i] ? 1 : -1;
  }
  return 0;
}

function compareSemverValues(a, b) {
  for (const key of ["major", "minor", "patch"]) {
    if (a[key] !== b[key]) return a[key] > b[key] ? 1 : -1;
  }
  return comparePreRelease(a.pre, b.pre);
}

function setActiveAction(root, activeSelector, selectors) {
  selectors.forEach((selector) => {
    const button = $(selector, root);
    const active = selector === activeSelector;
    button.classList.toggle("is-active", active);
    button.setAttribute("aria-pressed", active ? "true" : "false");
  });
}

function flashAction(button) {
  button.classList.remove("is-flashing");
  void button.offsetWidth;
  button.classList.add("is-flashing");
  window.setTimeout(() => button.classList.remove("is-flashing"), 440);
}

window.init_image_color_extractor = (root) => {
  const input = $("#ice-file", root);
  const drop = $("#ice-drop", root);
  const dropContent = $("#ice-drop-content", root);
  const canvas = $("#ice-canvas", root);
  const results = $("#ice-results", root);
		  let image = null;
		  let fileMeta = null;
				  let fileLoadId = 0;
				  let paletteColors = [];
				  let manualOrder = false;
				  let colorWorker = null;
				  let isExtracting = false;
				  let pendingExtraction = false;
				  let paletteDisplayFormat = "hex";
				  let selectedContrastIds = [];
				  let lastSampledLabel = "Auto";
				  let userAlphaPreference = false;
		  let canvasLogicalSize = { width: 960, height: 540 };
		  let cachedCanvasRect = null;
		  let cachedShellRect = null;
		  let cachedFit = null;
		  const savedPaletteKey = "pt-ice-saved-palette";
		  const defaultCanvas = { width: 960, height: 540 };
		  const maxCanvasSide = 1920;
		  const maxCanvasPixels = 2073600;
		  const maxSamplePixels = 1000000;
		  const manualPaletteLimit = 32;
	  const defaultDropContent = "<strong>Choose, drop, or paste an image</strong>";

		  const loupe = document.createElement("canvas");
		  loupe.className = "pixel-loupe hidden";
		  const loupeSize = 120;
		  document.body.append(loupe);
		  const sampleMarker = document.createElement("span");
		  sampleMarker.className = "sample-marker hidden";
		  document.body.append(sampleMarker);
	  const sharedSampleCanvas = document.createElement("canvas");
	  sharedSampleCanvas.width = 1;
	  sharedSampleCanvas.height = 1;
	  const sharedSampleContext = sharedSampleCanvas.getContext("2d", { willReadFrequently: true });
	  sharedSampleContext.imageSmoothingEnabled = false;
	  const samplingCanvas = document.createElement("canvas");
	  const samplingContext = samplingCanvas.getContext("2d", { willReadFrequently: true });
	  samplingContext.imageSmoothingEnabled = false;
	  const deviceScale = () => Math.max(1, window.devicePixelRatio || 1);
	  const setLoupeResolution = () => {
	    const scale = deviceScale();
	    loupe.width = Math.round(loupeSize * scale);
	    loupe.height = Math.round(loupeSize * scale);
	  };
	  const setPreviewCanvasSize = (width, height) => {
	    canvasLogicalSize = {
	      width: Math.max(1, Math.round(width)),
	      height: Math.max(1, Math.round(height))
	    };
	    const scale = deviceScale();
	    canvas.width = Math.max(1, Math.round(canvasLogicalSize.width * scale));
	    canvas.height = Math.max(1, Math.round(canvasLogicalSize.height * scale));
	    cachedFit = null;
	  };
	  setLoupeResolution();
	  setPreviewCanvasSize(defaultCanvas.width, defaultCanvas.height);
	  const rebuildFitCache = () => {
	    cachedFit = {
	      preview: image ? fitRect(image.width, image.height, canvasLogicalSize.width, canvasLogicalSize.height) : null,
	      display: cachedCanvasRect ? fitRect(canvasLogicalSize.width, canvasLogicalSize.height, cachedCanvasRect.width, cachedCanvasRect.height) : null
	    };
	  };
	  const clearRectCache = () => {
	    cachedCanvasRect = null;
	    cachedShellRect = null;
	    cachedFit = null;
	  };
	  const refreshRectCache = () => {
	    cachedCanvasRect = canvas.getBoundingClientRect();
	    cachedShellRect = canvas.parentElement.getBoundingClientRect();
	    rebuildFitCache();
	  };
	  const refreshCanvasEnvironment = () => {
	    setLoupeResolution();
	    setPreviewCanvasSize(canvasLogicalSize.width, canvasLogicalSize.height);
	    clearRectCache();
	    if (image) drawPreview();
	  };

  const fittedCanvasSize = (width, height) => {
    const sideScale = Math.min(1, maxCanvasSide / Math.max(width, height));
    const pixelScale = Math.min(1, Math.sqrt(maxCanvasPixels / Math.max(1, width * height)));
    const scale = Math.min(sideScale, pixelScale);
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale))
    };
  };

	  const fitRect = (sourceWidth, sourceHeight, targetWidth, targetHeight) => {
	    const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
	    const width = Math.max(1, sourceWidth * scale);
	    const height = Math.max(1, sourceHeight * scale);
	    return {
	      scale,
	      width,
	      height,
	      x: (targetWidth - width) / 2,
	      y: (targetHeight - height) / 2
	    };
	  };

		  const drawPreview = () => {
		    if (!image) return;
		    const context = canvas.getContext("2d");
		    if (!cachedFit?.preview) rebuildFitCache();
		    const fit = cachedFit?.preview;
		    if (!fit) return;
		    const scale = canvas.width / canvasLogicalSize.width;
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    context.clearRect(0, 0, canvas.width, canvas.height);
		    context.setTransform(scale, 0, 0, scale, 0, 0);
		    context.drawImage(image, fit.x, fit.y, fit.width, fit.height);
		    context.setTransform(1, 0, 0, 1, 0, 0);
		  };

		  const previewThumbnail = (source) => {
		    try {
		      const thumbnail = document.createElement("canvas");
		      thumbnail.width = 74;
		      thumbnail.height = 74;
		      const context = thumbnail.getContext("2d");
		      const fit = fitRect(source.width, source.height, thumbnail.width, thumbnail.height);
		      context.clearRect(0, 0, thumbnail.width, thumbnail.height);
		      context.drawImage(source, fit.x, fit.y, fit.width, fit.height);
		      return thumbnail.toDataURL("image/png");
		    } catch {
		      return "";
		    }
		  };

		  const resetImageDrop = () => {
		    if (image?.src) URL.revokeObjectURL(image.src);
		    image = null;
		    fileMeta = null;
		    loupe.classList.add("hidden");
		    const alphaCheckbox = $("#ice-preserve-alpha", root);
		    if (alphaCheckbox) {
		      alphaCheckbox.disabled = false;
		      alphaCheckbox.parentElement.style.opacity = "1";
		    }
		    clearRectCache();
		    input.value = "";
    setPreviewCanvasSize(defaultCanvas.width, defaultCanvas.height);
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    drop.classList.remove("has-file");
    dropContent.innerHTML = defaultDropContent;
  };

		  const paletteEntry = (r, g, b, alpha = 1, count = 1) => {
		    const nextAlpha = clampAlpha(alpha);
		    const hex = rgbToHex(r, g, b);
		    return {
		      id: crypto.randomUUID?.() || `color-${Date.now()}-${Math.random().toString(16).slice(2)}`,
		      r,
	      g,
	      b,
	      a: nextAlpha,
	      count,
	      hex,
	      value: nextAlpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alphaText(nextAlpha)})` : hex
		    };
		  };

		  const cardBlendColor = () => currentTheme() === "dark"
		    ? { r: 26, g: 25, b: 23, a: 1 }
		    : { r: 255, g: 255, b: 255, a: 1 };

		  const savePalette = () => {
		    if (!paletteColors.length) {
		      SafeSessionStorage.removeItem(savedPaletteKey);
		      return;
		    }
		    SafeSessionStorage.setItem(savedPaletteKey, JSON.stringify(paletteColors));
		  };

		  const restoreSavedPalette = () => {
		    const saved = SafeSessionStorage.getItem(savedPaletteKey);
		    if (!saved) return;
		    try {
		      const parsed = JSON.parse(saved);
		      if (!Array.isArray(parsed)) return;
		      paletteColors = parsed
		        .map((entry) => {
		          if (!entry || !Number.isFinite(entry.r) || !Number.isFinite(entry.g) || !Number.isFinite(entry.b)) return null;
		          return paletteEntry(entry.r, entry.g, entry.b, entry.a ?? 1, entry.count || 1);
		        })
		        .filter(Boolean);
		      manualOrder = true;
		      selectedContrastIds = [];
		      if (paletteColors.length) renderPalette("Restored from previous session");
		    } catch {
		      SafeSessionStorage.removeItem(savedPaletteKey);
		    }
		  };

		  const sortedPalette = () => {
		    if (manualOrder) return [...paletteColors];
		    const mode = $("#ice-sort", root)?.value || "hue";
		    const colors = paletteColors.map((entry) => ({ entry, oklch: rgbToOklch(entry.r, entry.g, entry.b) }));
		    let hueStart = 0;
		    if (mode === "hue") {
		      const chromaticHues = colors
		        .filter(({ oklch }) => oklch.c >= 0.02)
		        .map(({ oklch }) => oklch.h)
		        .sort((a, b) => a - b);
		      if (chromaticHues.length > 1) {
		        let largestGap = -1;
		        chromaticHues.forEach((hue, index) => {
		          const nextHue = chromaticHues[(index + 1) % chromaticHues.length] + (index === chromaticHues.length - 1 ? 360 : 0);
		          const gap = nextHue - hue;
		          if (gap > largestGap) {
		            largestGap = gap;
		            hueStart = nextHue % 360;
		          }
		        });
		      }
		    }
		    const hueRank = (color) => ((color.h - hueStart + 360) % 360);
		    return colors.sort((a, b) => {
		      if (mode === "frequency") return (b.entry.count || 0) - (a.entry.count || 0);
		      if (mode === "lightness") return b.oklch.l - a.oklch.l;
		      if (mode === "hue") {
		        const aNeutral = a.oklch.c < 0.02;
		        const bNeutral = b.oklch.c < 0.02;
		        if (aNeutral && bNeutral) return b.oklch.l - a.oklch.l;
		        if (aNeutral !== bNeutral) return aNeutral ? 1 : -1;
		        const diff = hueRank(a.oklch) - hueRank(b.oklch);
		        return diff !== 0 ? diff : b.oklch.l - a.oklch.l;
		      }
		      return 0;
		    }).map(({ entry }) => entry);
		  };

		  const displayFormatValue = (entry, mode = paletteDisplayFormat) => {
		    const hsl = rgbToHsl(entry.r, entry.g, entry.b);
		    const formats = colorFormats(entry);
		    if (mode === "rgb") {
		      return entry.a < 1
		        ? `rgba(${entry.r}, ${entry.g}, ${entry.b}, ${alphaText(entry.a)})`
		        : `rgb(${entry.r}, ${entry.g}, ${entry.b})`;
		    }
		    if (mode === "hsl") {
		      return entry.a < 1
		        ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaText(entry.a)})`
		        : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
		    }
		    if (mode === "oklch") return formats.oklch;
		    if (mode === "p3") return formats.p3;
		    return entry.value;
		  };

		  const imageColorBlock = (entry, label, index) => {
		    const primaryValue = displayFormatValue(entry);
		    const selected = selectedContrastIds.includes(entry.id);
		    const contrastColor = entry.a < 1 ? blendColor(entry, cardBlendColor()) : entry;
		    const whiteRatio = contrastRatio(contrastColor, { r: 255, g: 255, b: 255 });
		    const blackRatio = contrastRatio(contrastColor, { r: 17, g: 17, b: 17 });
		    const darkText = blackRatio > whiteRatio;
		    const warning = whiteRatio < 4.5 && blackRatio < 4.5
		      ? `<span class="contrast-warning" title="Fails 4.5:1 against both white and black text">!</span>`
		      : "";
		    return `
		      <div class="color-chip${darkText ? " dark-text" : ""}${selected ? " is-selected" : ""}" draggable="true" data-palette-index="${index}" data-palette-id="${escapeAttr(entry.id)}" style="background:${escapeAttr(entry.value)}">
		        <button class="chip-remove" type="button" data-remove-id="${escapeAttr(entry.id)}" aria-label="Remove ${escapeAttr(label)}">×</button>
		        <div class="chip-move-controls" aria-label="Move ${escapeAttr(label)}">
		          <button class="chip-move" type="button" data-move-id="${escapeAttr(entry.id)}" data-move-direction="-1" aria-label="Move ${escapeAttr(label)} left">‹</button>
		          <button class="chip-move" type="button" data-move-id="${escapeAttr(entry.id)}" data-move-direction="1" aria-label="Move ${escapeAttr(label)} right">›</button>
		        </div>
		        ${warning}
		        <strong>${escapeHtml(label)}</strong>
		        <button class="chip-format" type="button" data-copy-value="${escapeAttr(primaryValue)}">${escapeHtml(primaryValue)}</button>
		        <button class="chip-copy" type="button" data-select-contrast="${escapeAttr(entry.id)}">${selected ? "Selected" : "Select"}</button>
		      </div>
		    `;
		  };

	  const colorFormats = (entry) => {
	    const oklch = rgbToOklch(entry.r, entry.g, entry.b);
	    const p3 = rgbToDisplayP3(entry.r, entry.g, entry.b);
	    const alphaSuffix = entry.a < 1 ? ` / ${alphaText(entry.a)}` : "";
	    return {
	      oklch: `oklch(${formatColorNumber(oklch.l, 2)}% ${formatColorNumber(oklch.c, 4)} ${formatColorNumber(oklch.h, 2)}${alphaSuffix})`,
	      p3: `color(display-p3 ${formatColorNumber(p3.r, 4)} ${formatColorNumber(p3.g, 4)} ${formatColorNumber(p3.b, 4)}${alphaSuffix})`
	    };
	  };

	  const paletteCss = () => [
	    ":root {",
	    ...sortedPalette().flatMap((entry, index) => {
	      const name = String(index + 1).padStart(2, "0");
	      const formats = colorFormats(entry);
	      return [
	        `  --palette-${name}: ${entry.value};`,
	        `  --palette-${name}-oklch: ${formats.oklch};`,
	        `  --palette-${name}-p3: ${formats.p3};`
	      ];
	    }),
	    "}"
	  ].join("\n");

	  const paletteSvg = () => {
	    const colors = sortedPalette();
	    const size = 120;
	    return [
	      `<svg xmlns="http://www.w3.org/2000/svg" width="${colors.length * size}" height="${size}" viewBox="0 0 ${colors.length * size} ${size}">`,
	      ...colors.map((entry, index) => `  <rect x="${index * size}" y="0" width="${size}" height="${size}" fill="${entry.hex}"${entry.a < 1 ? ` fill-opacity="${alphaText(entry.a)}"` : ""}/>`),
	      "</svg>"
	    ].join("\n");
	  };

		  const paletteTailwind = () => [
		    "@theme {",
		    ...sortedPalette().map((entry, index) => `  --color-palette-${String(index + 1).padStart(2, "0")}: ${entry.value};`),
		    "}"
		  ].join("\n");

	  const paletteJson = () => JSON.stringify(sortedPalette().map((entry, index) => {
	    const hsl = rgbToHsl(entry.r, entry.g, entry.b);
	    const oklch = rgbToOklch(entry.r, entry.g, entry.b);
	    const p3 = rgbToDisplayP3(entry.r, entry.g, entry.b);
	    return {
	      name: `color-${String(index + 1).padStart(2, "0")}`,
	      value: entry.value,
	      hex: entry.hex,
	      alpha: entry.a,
	      rgb: { r: entry.r, g: entry.g, b: entry.b },
	      hsl: { h: hsl.h, s: hsl.s, l: hsl.l },
	      oklch: {
	        l: Number(formatColorNumber(oklch.l, 2)),
	        c: Number(formatColorNumber(oklch.c, 4)),
	        h: Number(formatColorNumber(oklch.h, 2))
	      },
	      displayP3: {
	        r: Number(formatColorNumber(p3.r, 4)),
	        g: Number(formatColorNumber(p3.g, 4)),
	        b: Number(formatColorNumber(p3.b, 4))
	      }
	    };
	  }), null, 2);

	  const paletteFilename = (extension) => {
	    const base = (fileMeta?.name || "image-palette").replace(/\.[^.]+$/, "").replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
	    return `${base || "image-palette"}-palette.${extension}`;
	  };

	  const downloadCanvasPng = (board, filename) => {
	    try {
	      board.toBlob((blob) => {
	        if (!blob) {
	          toast("Export failed: Canvas tainted by external SVG assets.", "error");
	          return;
	        }
	        const url = URL.createObjectURL(blob);
	        const link = document.createElement("a");
	        link.href = url;
	        link.download = filename;
	        document.body.appendChild(link);
	        link.click();
	        link.remove();
	        window.setTimeout(() => URL.revokeObjectURL(url), 0);
	      }, "image/png");
	    } catch {
	      toast("Export failed: Canvas tainted by external SVG assets.", "error");
	    }
	  };

			  const exportMoodboard = () => {
		    if (!image || !paletteColors.length) return;
		    const colors = sortedPalette();
		    const board = document.createElement("canvas");
		    const context = board.getContext("2d");
		    const width = 1280;
		    const padding = 48;
		    const gap = 12;
		    const chipHeight = 126;
		    const chipColumns = Math.min(6, colors.length);
		    const chipWidth = (width - (padding * 2) - (gap * (chipColumns - 1))) / chipColumns;
		    const fit = fitRect(image.width, image.height, width - (padding * 2), 720);
		    const rows = Math.ceil(colors.length / chipColumns);
		    board.width = width;
		    board.height = Math.ceil(padding + fit.height + 34 + (rows * chipHeight) + (Math.max(0, rows - 1) * gap) + padding);
		    const avgLuminance = colors.reduce((total, entry) => (
		      total + ((0.299 * entry.r) + (0.587 * entry.g) + (0.114 * entry.b))
		    ), 0) / colors.length;
		    const useDarkBoard = avgLuminance > 128;
		    const bgColor = useDarkBoard ? "#111111" : "#ffffff";
		    context.fillStyle = bgColor;
		    context.fillRect(0, 0, board.width, board.height);
		    context.drawImage(image, padding + fit.x, padding, fit.width, fit.height);
		    colors.forEach((entry, index) => {
		      const column = index % chipColumns;
		      const row = Math.floor(index / chipColumns);
		      const x = padding + (column * (chipWidth + gap));
		      const y = padding + fit.height + 34 + (row * (chipHeight + gap));
		      const color = entry.value;
		      const boardRgb = bgColor === "#111111" ? { r: 17, g: 17, b: 17, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
		      const textColor = contrastRatio(entry.a < 1 ? blendColor(entry, boardRgb) : entry, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
		      context.fillStyle = color;
		      context.fillRect(x, y, chipWidth, chipHeight);
		      context.fillStyle = textColor;
		      context.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
		      context.fillText(`Color ${String(index + 1).padStart(2, "0")}`, x + 18, y + 32, chipWidth - 36);
		      context.font = "500 15px ui-monospace, SFMono-Regular, Menlo, monospace";
		      context.fillText(entry.value, x + 18, y + 64, chipWidth - 36);
		      context.fillText(`rgb(${entry.r}, ${entry.g}, ${entry.b})`, x + 18, y + 92, chipWidth - 36);
		    });
		    downloadCanvasPng(board, paletteFilename("moodboard.png"));
			  };

			  const exportSwatchesPng = () => {
			    if (!paletteColors.length) return;
			    const colors = sortedPalette();
			    const board = document.createElement("canvas");
			    const context = board.getContext("2d");
			    board.width = 1200;
			    board.height = 220;
			    const bg = cardBlendColor();
			    context.fillStyle = bg.r === 255 ? "#ffffff" : "#1a1917";
			    context.fillRect(0, 0, board.width, board.height);
			    const chipWidth = board.width / colors.length;
			    colors.forEach((entry, index) => {
			      const startX = Math.round(index * chipWidth);
			      const endX = Math.round((index + 1) * chipWidth);
			      const contrastColor = entry.a < 1 ? blendColor(entry, cardBlendColor()) : entry;
			      const textColor = contrastRatio(contrastColor, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
			      context.fillStyle = entry.value;
			      context.fillRect(startX, 0, endX - startX, board.height);
			      context.fillStyle = textColor;
			      context.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
			      context.fillText(entry.value, startX + 18, board.height - 34, Math.max(1, endX - startX - 36));
			    });
			    downloadCanvasPng(board, paletteFilename("swatches.png"));
			  };

			  const sendSelectedToContrast = () => {
			    if (selectedContrastIds.length !== 2) {
			      toast("Select two colors first.", "error");
			      return;
			    }
			    const colors = selectedContrastIds
			      .map((id) => paletteColors.find((entry) => entry.id === id))
			      .filter(Boolean);
			    if (colors.length !== 2) return;
			    SafeSessionStorage.setItem("pt-contrast-handoff", JSON.stringify({
			      fg: colors[0].value,
			      bg: colors[1].value
			    }));
			    window.location.hash = "#/tool/contrast-checker";
			  };

			  const renderPalette = (sampledLabel = "Auto") => {
	    lastSampledLabel = sampledLabel;
	    if (!paletteColors.length) {
	      results.className = "empty-state";
	      results.textContent = "No eligible colors found. Try turning off the neutral filter or choosing a different image.";
	      return;
	    }
	    const displayColors = sortedPalette();
	    const imageLabel = image ? `${image.width} x ${image.height}px` : "Palette only";
	    const copyFormatLabel = paletteDisplayFormat === "p3" ? "Display P3" : paletteDisplayFormat.toUpperCase();
	    results.className = "image-palette-panel";
		    results.innerHTML = `
		      ${statGrid([["Colors", String(displayColors.length)], ["Sampling", sampledLabel], ["Image", imageLabel]])}
		      <div class="palette-actions">
		        <div class="field">
		          <label for="ice-display-format">Display format</label>
		          <select id="ice-display-format" class="select">
		            <option value="hex"${paletteDisplayFormat === "hex" ? " selected" : ""}>HEX</option>
		            <option value="rgb"${paletteDisplayFormat === "rgb" ? " selected" : ""}>RGB</option>
		            <option value="hsl"${paletteDisplayFormat === "hsl" ? " selected" : ""}>HSL</option>
		            <option value="oklch"${paletteDisplayFormat === "oklch" ? " selected" : ""}>OKLCH</option>
		            <option value="p3"${paletteDisplayFormat === "p3" ? " selected" : ""}>Display P3</option>
		          </select>
			        </div>
			        <button id="ice-copy-css" class="btn-secondary" type="button">Copy CSS variables</button>
			        <button id="ice-copy-all-format" class="btn-secondary" type="button">Copy all ${escapeHtml(copyFormatLabel)}</button>
			        <button id="ice-test-contrast" class="btn-secondary" type="button"${selectedContrastIds.length === 2 ? "" : " disabled"}>Test contrast</button>
		        <div class="field">
		          <label for="ice-export-format">Export format</label>
		          <select id="ice-export-format" class="select">
		            <option value="tailwind">Tailwind v4</option>
		            <option value="svg">SVG</option>
		            <option value="swatches">Swatches PNG</option>
		            <option value="moodboard"${image ? "" : " disabled"}>Moodboard</option>
		            <option value="json">JSON</option>
		          </select>
		        </div>
			        <button id="ice-export-btn" class="btn-secondary" type="button">Download / Export</button>
			      </div>
			      <div class="swatch-grid">${displayColors.map((entry, index) => imageColorBlock(entry, `Color ${String(index + 1).padStart(2, "0")}`, index)).join("")}</div>
			    `;
			    $("#ice-display-format", results)?.addEventListener("change", (event) => {
			      paletteDisplayFormat = event.target.value;
			      renderPalette(lastSampledLabel);
			    });
			    $("#ice-copy-css", results)?.addEventListener("click", () => copyText(paletteCss()));
			    $("#ice-copy-all-format", results)?.addEventListener("click", () => {
			      const values = sortedPalette().map((entry) => displayFormatValue(entry, paletteDisplayFormat));
			      copyText(values.join(", "), null, `All ${copyFormatLabel} values copied`);
			    });
			    $("#ice-test-contrast", results)?.addEventListener("click", sendSelectedToContrast);
			    $("#ice-export-btn", results)?.addEventListener("click", () => {
			      const format = $("#ice-export-format", results)?.value || "tailwind";
			      if (format === "tailwind") downloadTextFile(paletteFilename("tailwind.css"), paletteTailwind(), "text/css");
			      if (format === "svg") downloadTextFile(paletteFilename("svg"), paletteSvg(), "image/svg+xml");
			      if (format === "swatches") exportSwatchesPng();
			      if (format === "moodboard") exportMoodboard();
			      if (format === "json") downloadTextFile(paletteFilename("json"), paletteJson(), "application/json");
			    });
		    $all("[data-remove-id]", results).forEach((button) => button.addEventListener("click", () => {
			      paletteColors = paletteColors.filter((entry) => entry.id !== button.dataset.removeId);
			      selectedContrastIds = selectedContrastIds.filter((id) => id !== button.dataset.removeId);
			      manualOrder = true;
			      savePalette();
			      renderPalette(lastSampledLabel);
			    }));
			    $all("[data-move-id]", results).forEach((button) => button.addEventListener("click", () => {
			      const current = sortedPalette();
			      const from = current.findIndex((entry) => entry.id === button.dataset.moveId);
			      const to = from + Number(button.dataset.moveDirection || 0);
			      if (from < 0 || to < 0 || to >= current.length) return;
			      [current[from], current[to]] = [current[to], current[from]];
			      paletteColors = current;
			      manualOrder = true;
			      savePalette();
			      renderPalette("Manual order");
			    }));
			    $all("[data-select-contrast]", results).forEach((button) => button.addEventListener("click", () => {
			      const id = button.dataset.selectContrast;
			      selectedContrastIds = selectedContrastIds.includes(id)
			        ? selectedContrastIds.filter((entryId) => entryId !== id)
			        : [...selectedContrastIds, id].slice(-2);
			      renderPalette(lastSampledLabel);
			    }));
			    $all("[data-palette-id]", results).forEach((chip) => {
			      let dragGhost = null;
			      chip.addEventListener("dragstart", (event) => {
			        event.dataTransfer.effectAllowed = "move";
			        event.dataTransfer.setData("text/plain", chip.dataset.paletteId || "");
			        chip.classList.add("is-dragging");
			        dragGhost?.remove();
			        dragGhost = chip.cloneNode(true);
			        dragGhost.querySelector(".chip-remove")?.remove();
			        dragGhost.querySelector(".chip-move-controls")?.remove();
			        dragGhost.classList.add("color-chip-drag-ghost");
			        dragGhost.style.position = "fixed";
			        dragGhost.style.left = "-9999px";
			        dragGhost.style.top = "-9999px";
			        dragGhost.style.width = `${chip.offsetWidth}px`;
			        dragGhost.style.height = `${chip.offsetHeight}px`;
			        dragGhost.style.pointerEvents = "none";
			        document.body.appendChild(dragGhost);
			        event.dataTransfer.setDragImage(dragGhost, chip.offsetWidth / 2, chip.offsetHeight / 2);
			      });
		      chip.addEventListener("dragend", () => {
		        chip.classList.remove("is-dragging");
		        dragGhost?.remove();
		        dragGhost = null;
		      });
		      chip.addEventListener("dragover", (event) => {
		        event.preventDefault();
		        event.dataTransfer.dropEffect = "move";
		      });
			      chip.addEventListener("drop", (event) => {
			        event.preventDefault();
			        const draggedId = event.dataTransfer.getData("text/plain");
			        const targetId = chip.dataset.paletteId;
			        if (!draggedId || !targetId || draggedId === targetId) return;
			        const current = sortedPalette();
			        const from = current.findIndex((entry) => entry.id === draggedId);
			        const to = current.findIndex((entry) => entry.id === targetId);
		        if (from < 0 || to < 0) return;
		        const [moved] = current.splice(from, 1);
		        current.splice(to, 0, moved);
		        paletteColors = current;
		        manualOrder = true;
		        savePalette();
		        renderPalette("Manual order");
		      });
		    });
		    bindCopy(results);
		  };

		  const samplingData = () => {
		    const scale = Math.min(1, Math.sqrt(maxSamplePixels / Math.max(1, image.width * image.height)));
		    samplingCanvas.width = Math.max(1, Math.round(image.width * scale));
		    samplingCanvas.height = Math.max(1, Math.round(image.height * scale));
		    samplingContext.clearRect(0, 0, samplingCanvas.width, samplingCanvas.height);
		    samplingContext.drawImage(image, 0, 0, samplingCanvas.width, samplingCanvas.height);
		    return {
	      data: samplingContext.getImageData(0, 0, samplingCanvas.width, samplingCanvas.height).data,
	      width: samplingCanvas.width,
	      height: samplingCanvas.height
	    };
	  };

	  const canvasPointToSource = (canvasX, canvasY) => {
	    if (!cachedFit?.preview) rebuildFitCache();
	    const fit = cachedFit?.preview;
	    if (!fit) return null;
	    const localX = canvasX - fit.x;
	    const localY = canvasY - fit.y;
	    if (localX < 0 || localY < 0 || localX > fit.width || localY > fit.height) return null;
	    return {
	      x: Math.max(0, Math.min(image.width - 1, Math.floor((localX / fit.width) * image.width))),
	      y: Math.max(0, Math.min(image.height - 1, Math.floor((localY / fit.height) * image.height)))
	    };
	  };

	  const clientPointToCanvas = (clientX, clientY) => {
	    if (!cachedCanvasRect || !cachedFit?.display) refreshRectCache();
	    const rect = cachedCanvasRect;
	    const fit = cachedFit?.display;
	    if (!rect || !fit) return null;
	    const localX = clientX - rect.left - fit.x;
	    const localY = clientY - rect.top - fit.y;
	    if (localX < 0 || localY < 0 || localX > fit.width || localY > fit.height) return null;
	    return {
	      x: Math.max(0, Math.min(canvasLogicalSize.width - 1, Math.floor(localX / fit.scale))),
	      y: Math.max(0, Math.min(canvasLogicalSize.height - 1, Math.floor(localY / fit.scale)))
	    };
	  };

	  const sampleSourcePixel = (sourceX, sourceY) => {
	    try {
	      sharedSampleContext.clearRect(0, 0, 1, 1);
	      sharedSampleContext.drawImage(image, sourceX, sourceY, 1, 1, 0, 0, 1, 1);
	      return sharedSampleContext.getImageData(0, 0, 1, 1).data;
	    } catch {
	      toast("Cannot sample pixel: Image contains cross-origin data (tainted canvas).", "error");
	      return null;
	    }
	  };

	  const sampleOriginalPixel = (canvasX, canvasY) => {
	    const source = canvasPointToSource(canvasX, canvasY);
	    if (!source) return null;
	    return sampleSourcePixel(source.x, source.y);
	  };

		  const showSampleMarker = (event) => {
		    sampleMarker.style.left = `${event.clientX}px`;
		    sampleMarker.style.top = `${event.clientY}px`;
	    sampleMarker.classList.remove("hidden", "is-pulsing");
	    void sampleMarker.offsetWidth;
	    sampleMarker.classList.add("is-pulsing");
	    window.setTimeout(() => sampleMarker.classList.add("hidden"), 900);
	  };

		  const addPaletteColor = (entry) => {
		    paletteColors = [{ ...entry, count: Number.MAX_SAFE_INTEGER }, ...paletteColors.filter((color) => color.value !== entry.value)];
		    paletteColors = paletteColors.slice(0, manualPaletteLimit);
		    manualOrder = true;
		    savePalette();
		    renderPalette("Manual sample");
		  };

	  const setFile = async (file) => {
	    if (!file) return;
	    const loadId = ++fileLoadId;
	    if (colorWorker) {
	      colorWorker.terminate();
	      colorWorker = null;
	      isExtracting = false;
	      pendingExtraction = false;
	      const runBtn = $("#ice-run", root);
	      if (runBtn) {
	        runBtn.textContent = "Extract colors";
	        runBtn.disabled = false;
	      }
	    }
	    const alphaCheckbox = $("#ice-preserve-alpha", root);
	    if (alphaCheckbox) {
	      const isJpeg = /^image\/jpe?g$/i.test(file.type || "");
	      if (isJpeg) {
	        if (!alphaCheckbox.disabled) userAlphaPreference = alphaCheckbox.checked;
	        alphaCheckbox.checked = false;
	        alphaCheckbox.disabled = true;
	        alphaCheckbox.parentElement.style.opacity = "0.4";
	      } else {
	        alphaCheckbox.disabled = false;
	        alphaCheckbox.parentElement.style.opacity = "1";
	        alphaCheckbox.checked = userAlphaPreference;
	      }
	    }
	    let nextImage;
    try {
      nextImage = await fileToImage(file);
    } catch (err) {
      if (loadId !== fileLoadId) return;
      resetImageDrop();
      results.className = "empty-state error";
      results.textContent = "Invalid file type. Please drop a valid image file (PNG, JPG, WebP, SVG).";
      return;
    }
	    if (loadId !== fileLoadId) return;
	    if (image?.src) URL.revokeObjectURL(image.src);
			    image = nextImage;
				    fileMeta = file;
			    paletteColors = [];
			    manualOrder = false;
			    selectedContrastIds = [];
			    lastSampledLabel = "Auto";
			    SafeSessionStorage.removeItem(savedPaletteKey);
    const size = fittedCanvasSize(image.width, image.height);
    setPreviewCanvasSize(size.width, size.height);
    clearRectCache();
	    drop.classList.add("has-file");
	    const thumbnail = previewThumbnail(image);
	    dropContent.innerHTML = `
	      <div class="file-preview">
	        ${thumbnail ? `<img src="${escapeAttr(thumbnail)}" alt="">` : '<span class="file-preview-thumb" aria-hidden="true"></span>'}
	        <div>
	          <strong>${escapeHtml(file.name)}</strong>
          <span>${image.width} x ${image.height}px · ${formatBytes(file.size)} · ${escapeHtml(file.type || "Image")}</span>
          <span>Click to replace the image.</span>
        </div>
      </div>
    `;
    drawPreview();
    extract();
  };

	  const extract = () => {
	    if (!image) {
	      results.className = "empty-state";
	      results.textContent = "Choose an image first.";
	      return;
	    }
	    if (isExtracting) {
	      pendingExtraction = true;
	      return;
	    }
	    pendingExtraction = false;
	    drawPreview();
	    const runBtn = $("#ice-run", root);
	    flashAction(runBtn);
	    runBtn.textContent = "Extracting...";
	    runBtn.disabled = true;
	    isExtracting = true;
	    const activeImage = image;
	    const finishExtraction = (worker) => {
	      worker.terminate();
	      if (colorWorker !== worker) return;
	      colorWorker = null;
	      isExtracting = false;
	      runBtn.textContent = "Extract colors";
	      runBtn.disabled = false;
	      if (pendingExtraction) {
	        pendingExtraction = false;
	        extract();
	      }
	    };
	    try {
	      const sample = samplingData();
	      const max = Math.max(4, Math.min(16, Number($("#ice-count", root).value) || 12));
	      const preserveAlpha = $("#ice-preserve-alpha", root)?.checked;
	      const ignoreBackground = $("#ice-ignore-neutral", root)?.checked;
	      if (colorWorker) {
	        colorWorker.terminate();
	        colorWorker = null;
	      }
	      const worker = new Worker("js/color-worker.js?v=2");
	      colorWorker = worker;
	      worker.onmessage = (event) => {
	        const payload = event.data || {};
	        if (!image || image !== activeImage || colorWorker !== worker) {
	          finishExtraction(worker);
	          return;
	        }
	        if (payload.error) {
	          toast(payload.error, "error");
	          finishExtraction(worker);
	          return;
	        }
	        paletteColors = (payload.palette || [])
	          .map((entry) => paletteEntry(entry.r, entry.g, entry.b, entry.a ?? 1, entry.count || 1))
	          .filter(Boolean);
	        manualOrder = false;
	        selectedContrastIds = [];
	        savePalette();
	        renderPalette(`${(payload.sampledCount || 0).toLocaleString()} pixels`);
	        finishExtraction(worker);
	      };
	      worker.onerror = () => {
	        toast("Color extraction failed.", "error");
	        finishExtraction(worker);
	      };
	      worker.postMessage({
	        buffer: sample.data.buffer,
	        width: sample.width,
	        height: sample.height,
	        max,
	        ignoreBackground,
	        preserveAlpha,
	        targetSamples: 10000
	      }, [sample.data.buffer]);
	    } catch (error) {
	      toast(error?.message || "Color extraction failed.", "error");
	      isExtracting = false;
	      runBtn.textContent = "Extract colors";
	      runBtn.disabled = false;
	      if (pendingExtraction) {
	        pendingExtraction = false;
	        extract();
	      }
	    }
		  };

  input.addEventListener("click", () => {
    input.value = "";
  });
  input.addEventListener("change", () => setFile(input.files?.[0]));
	  $("#ice-run", root).addEventListener("click", extract);
	  const extractIfImageReady = () => {
	    if (image && $("#ice-count", root)?.checkValidity()) extract();
	  };
	  $("#ice-count", root).addEventListener("input", debounce(extractIfImageReady, 260));
	  $("#ice-count", root).addEventListener("change", extractIfImageReady);
		  $("#ice-sort", root).addEventListener("change", () => {
		    manualOrder = false;
		    if (paletteColors.length) renderPalette(lastSampledLabel);
		  });
	  ["#ice-ignore-neutral", "#ice-preserve-alpha"].forEach((selector) => {
	    $(selector, root).addEventListener("change", () => {
	      if (selector === "#ice-preserve-alpha") userAlphaPreference = $("#ice-preserve-alpha", root)?.checked || false;
	      if (image && paletteColors.length) extract();
	    });
	  });
			  const clear = () => {
				    fileLoadId += 1;
				    pendingExtraction = false;
				    resetImageDrop();
			    paletteColors = [];
			    manualOrder = false;
			    selectedContrastIds = [];
			    SafeSessionStorage.removeItem(savedPaletteKey);
	    results.className = "empty-state";
    results.textContent = "Your extracted palette will appear here with copy-ready HEX, RGB and HSL values.";
  };
	  $("#ice-clear", root).addEventListener("click", clear);
		  const handlePaste = (event) => {
		    const items = event.clipboardData?.items || [];
		    for (const item of items) {
	      if (!item.type.startsWith("image/")) continue;
	      const file = item.getAsFile();
	      if (!file) break;
	      event.preventDefault();
	      setFile(file);
	      break;
		    }
		  };
		  window.addEventListener("paste", handlePaste);
		  window.addEventListener("resize", refreshCanvasEnvironment);
		  const handleScroll = () => {
		    clearRectCache();
		    hideLoupe();
		  };
		  window.addEventListener("scroll", handleScroll, true);
		  registerToolCleanup(() => {
		    if (colorWorker) {
		      colorWorker.terminate();
		      colorWorker = null;
		    }
		    pendingExtraction = false;
			    if (image?.src) URL.revokeObjectURL(image.src);
			    image = null;
			    fileMeta = null;
			    paletteColors = [];
			    selectedContrastIds = [];
			    sharedSampleContext.clearRect(0, 0, 1, 1);
			    samplingContext.clearRect(0, 0, samplingCanvas.width, samplingCanvas.height);
			    samplingCanvas.width = 1;
			    samplingCanvas.height = 1;
			    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
				    loupe.remove();
				    sampleMarker.remove();
				    window.removeEventListener("paste", handlePaste);
		    window.removeEventListener("resize", refreshCanvasEnvironment);
		    window.removeEventListener("scroll", handleScroll, true);
	  });
  ["dragenter", "dragover"].forEach((eventName) => drop.addEventListener(eventName, (event) => {
    event.preventDefault();
    drop.classList.add("is-dragging");
  }));
  ["dragleave", "drop"].forEach((eventName) => drop.addEventListener(eventName, () => drop.classList.remove("is-dragging")));
	  drop.addEventListener("drop", (event) => {
	    event.preventDefault();
	    setFile(event.dataTransfer?.files?.[0]);
	  });

		  const hideLoupe = () => loupe.classList.add("hidden");
		  const drawCheckerboard = (context, width, height, size = 10) => {
		    context.fillStyle = "#f3f3f3";
		    context.fillRect(0, 0, width, height);
		    context.fillStyle = "#b8b8b8";
		    for (let y = 0; y < height; y += size) {
		      for (let x = 0; x < width; x += size) {
		        if (((x / size) + (y / size)) % 2 === 0) context.fillRect(x, y, size, size);
		      }
		    }
		  };
		  const renderLoupe = (event, isTouch = false) => {
	    if (!image) {
	      hideLoupe();
	      return;
	    }
	    const canvasPoint = clientPointToCanvas(event.clientX, event.clientY);
	    if (!canvasPoint) {
	      hideLoupe();
	      return;
	    }
	    const source = canvasPointToSource(canvasPoint.x, canvasPoint.y);
	    if (!source) {
	      hideLoupe();
	      return;
	    }
	    const size = Math.min(15, image.width, image.height);
	    const half = Math.floor(size / 2);
	    const sx = Math.max(0, Math.min(Math.max(0, image.width - size), source.x - half));
	    const sy = Math.max(0, Math.min(Math.max(0, image.height - size), source.y - half));
		    const context = loupe.getContext("2d");
		    const scale = deviceScale();
		    if (loupe.width !== Math.round(loupeSize * scale) || loupe.height !== Math.round(loupeSize * scale)) {
		      setLoupeResolution();
		    }
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    context.clearRect(0, 0, loupe.width, loupe.height);
		    context.setTransform(scale, 0, 0, scale, 0, 0);
		    drawCheckerboard(context, loupeSize, loupeSize);
		    context.imageSmoothingEnabled = false;
	    context.drawImage(image, sx, sy, size, size, 0, 0, loupeSize, loupeSize);
	    context.strokeStyle = "#ffffff";
	    context.lineWidth = 2;
	    context.strokeRect(0.5, 0.5, loupeSize - 1, loupeSize - 1);
	    context.strokeStyle = "#111111";
	    context.strokeRect(56, 56, 8, 8);
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    let left = event.clientX + (isTouch ? -(loupeSize / 2) : 18);
		    let top = event.clientY + (isTouch ? -(loupeSize + 24) : 18);
		    if (left + loupeSize > window.innerWidth) left = window.innerWidth - loupeSize - 18;
		    if (top + loupeSize > window.innerHeight) top = window.innerHeight - loupeSize - 18;
		    loupe.style.left = `${Math.max(8, left)}px`;
		    loupe.style.top = `${Math.max(8, top)}px`;
	    loupe.classList.remove("hidden");
	  };

		  canvas.addEventListener("mouseenter", refreshRectCache);
		  canvas.addEventListener("mousemove", (event) => renderLoupe(event));
		  canvas.addEventListener("mouseleave", hideLoupe);
		  canvas.addEventListener("touchstart", (event) => {
		    event.preventDefault();
		    refreshRectCache();
		    renderLoupe(event.touches[0], true);
		  }, { passive: false });
		  canvas.addEventListener("touchmove", (event) => {
		    event.preventDefault();
		    renderLoupe(event.touches[0], true);
		  }, { passive: false });
		  canvas.addEventListener("touchend", hideLoupe);
		  canvas.addEventListener("click", (event) => {
	    if (!image) return;
	    drawPreview();
	    const canvasPoint = clientPointToCanvas(event.clientX, event.clientY);
	    if (!canvasPoint) {
	      toast("Click inside the visible image to sample a color.", "error");
	      return;
	    }
	    const pixel = sampleOriginalPixel(canvasPoint.x, canvasPoint.y);
	    if (!pixel) {
	      return;
	    }
	    const preserveAlpha = $("#ice-preserve-alpha", root)?.checked;
		    if (preserveAlpha ? pixel[3] < 15 : pixel[3] < 240) {
	      toast("Sampled pixel is transparent.", "error");
	      return;
		    }
		    showSampleMarker(event);
		    const entry = paletteEntry(pixel[0], pixel[1], pixel[2], preserveAlpha ? pixel[3] / 255 : 1);
		    addPaletteColor(entry);
		    copyText(entry.hex, null, `Added and copied ${entry.hex}`);
		  });
		  restoreSavedPalette();
	};

window.init_gradient_generator = (root) => {
  const colorIds = ["a", "b", "c"];
  const alphaInputs = colorIds.map((id) => $(`#gg-${id}-alpha`, root));

  const colorValue = (id) => {
    const hex = $(`#gg-${id}`, root).value;
    const alpha = Math.max(0, Math.min(100, Number($(`#gg-${id}-alpha`, root).value) || 0));
    if (alpha >= 100) return hex;
    const color = hexToRgb(hex);
    if (!color) return hex;
    return `rgba(${color.r},${color.g},${color.b},${alphaText(alpha / 100)})`;
  };

  const state = () => ({
    a: colorValue("a"),
    b: colorValue("b"),
    c: colorValue("c"),
    angle: Number($("#gg-angle", root).value) || 0,
    type: $("#gg-type", root).value,
	    position: $("#gg-position", root).value,
	    shape: $("#gg-shape", root).value,
	    midpoint: $("#gg-softness", root).value,
	    useC: $("#gg-use-c", root).checked
	  });

	  const stopPercent = (value) => `${Math.max(0, Math.min(100, Number(value) || 0))}%`;

	  const colorStops = ({ a, b, c, midpoint, useC }) => {
	    const stop = stopPercent(midpoint);
	    return useC ? `${a} 0%, ${b} ${stop}, ${c} 100%` : `${a} 0%, ${stop}, ${b} 100%`;
	  };

  const build = (settings = state()) => {
    if (settings.type === "conic") {
      const stop = stopPercent(settings.midpoint);
      const conicStops = settings.useC
        ? `${settings.a}, ${settings.b} ${stop}, ${settings.c}`
        : `${settings.a}, ${stop}, ${settings.b}`;
      return `conic-gradient(from ${settings.angle}deg at ${settings.position}, ${conicStops})`;
    }
    const stops = colorStops(settings);
    if (settings.type === "radial") return `radial-gradient(${settings.shape} at ${settings.position}, ${stops})`;
    return `linear-gradient(${settings.angle}deg, ${stops})`;
  };

	  const tailwindArbitraryGradient = (css) => `bg-[${css.replace(/\s+/g, "_")}]`;

	  const tailwindOutput = (settings, css) => {
	    if (settings.type !== "linear" || Number(settings.midpoint) !== 50) return tailwindArbitraryGradient(css);
	    const normalized = ((settings.angle % 360) + 360) % 360;
	    const isOrthogonal = normalized % 90 === 0;
	    if (!isOrthogonal) return tailwindArbitraryGradient(css);
	    const dirMap = { 0: "t", 90: "r", 180: "b", 270: "l" };
	    const direction = dirMap[normalized];
	    const stops = settings.useC
	      ? `from-[${settings.a}] via-[${settings.b}] to-[${settings.c}]`
	      : `from-[${settings.a}] to-[${settings.b}]`;
	    return `bg-gradient-to-${direction} ${stops}`;
	  };

  const syncControls = () => {
    const { type, useC } = state();
	    const visibility = {
	      angle: type !== "radial",
	      position: type !== "linear",
	      shape: type === "radial",
	      midpoint: true
	    };
    Object.entries(visibility).forEach(([name, visible]) => {
      const field = $(`[data-gradient-field="${name}"]`, root);
      if (!field) return;
      field.hidden = !visible;
      $all("input,select", field).forEach((element) => {
        element.disabled = !visible;
      });
    });
    const colorCField = $("#gg-c", root).closest(".field");
    colorCField.hidden = !useC;
    $("#gg-c", root).disabled = !useC;
    $("#gg-c-alpha", root).disabled = !useC;
    $("#gg-b-label-text", root).textContent = useC ? "Middle color" : "End color";
    const alphaBInput = $("#gg-b-alpha", root);
    if (alphaBInput) {
      alphaBInput.setAttribute("aria-label", useC ? "Middle color opacity" : "End color opacity");
    }
  };

  const cohesiveColor = (hue, saturation, lightness) => {
    const color = hslToRgb(hue, saturation, lightness);
    return rgbToHex(color.r, color.g, color.b);
  };

  const update = () => {
    syncControls();
    const settings = state();
    const css = build(settings);
    const angleValue = $("#gg-angle-val", root);
    const midpointValue = $("#gg-soft-val", root);
    if (angleValue) angleValue.textContent = `${settings.angle}°`;
    if (midpointValue) midpointValue.textContent = `${settings.midpoint}%`;
    const midpointLabel = midpointValue ? midpointValue.parentElement : null;
    if (midpointLabel?.firstChild) {
      midpointLabel.firstChild.textContent = settings.useC ? "Middle Color Position " : "Color Blend Point ";
    }
    colorIds.forEach((id) => {
      const alphaValue = $(`#gg-${id}-alpha-val`, root);
      const alphaInput = $(`#gg-${id}-alpha`, root);
      if (alphaValue && alphaInput) alphaValue.textContent = `${alphaInput.value}%`;
    });
    $("#gg-preview", root).style.background = css;
    setText("#gg-output", `background-image: ${css};`, root);
    setText("#gg-tailwind", tailwindOutput(settings, css), root);
    const meta = [
      ["Type", settings.type],
      ...(settings.type !== "radial" ? [["Angle", `${settings.angle}deg`]] : []),
      ...(settings.type !== "linear" ? [["Position", settings.position]] : []),
      ...(settings.type === "radial" ? [["Shape", settings.shape]] : []),
      ["Colors", (settings.useC ? [settings.a, settings.b, settings.c] : [settings.a, settings.b]).join(" -> ")]
    ];
    $("#gg-meta", root).innerHTML = resultGrid(meta);
  };
  $all("input,select", root).forEach((element) => {
    element.addEventListener("input", update);
  });
	  $all("[data-gradient]", root).forEach((button) => {
	    button.addEventListener("click", () => {
	      const [a, b, c] = button.dataset.gradient.split(",");
      $("#gg-a", root).value = a;
      $("#gg-b", root).value = b;
      $("#gg-c", root).value = c;
	      alphaInputs.forEach((input) => {
	        input.value = "100";
	      });
      $("#gg-use-c", root).checked = true;
	      $("#gg-softness", root).value = "50";
	      update();
	    });
	  });
	  $all("[data-gg-aspect]", root).forEach((button) => {
	    button.addEventListener("click", () => {
	      const aspect = button.dataset.ggAspect;
	      const preview = $("#gg-preview", root);
	      preview.classList.remove("gradient-aspect-wide", "gradient-aspect-square", "gradient-aspect-mobile");
	      preview.classList.add(`gradient-aspect-${aspect}`);
	      $all("[data-gg-aspect]", root).forEach((next) => {
	        const active = next === button;
	        next.classList.toggle("is-active", active);
	        next.setAttribute("aria-pressed", active ? "true" : "false");
	      });
	    });
	  });
	  $("#gg-random", root).addEventListener("click", () => {
    const baseHue = Math.floor(Math.random() * 360);
    const saturation = Math.floor(56 + Math.random() * 22);
    const lightness = Math.floor(42 + Math.random() * 18);
    $("#gg-a", root).value = cohesiveColor(baseHue - 24, saturation, Math.max(22, lightness - 10));
    $("#gg-b", root).value = cohesiveColor(baseHue, saturation, lightness);
    $("#gg-c", root).value = cohesiveColor(baseHue + 24, Math.max(42, saturation - 8), Math.min(82, lightness + 12));
	    alphaInputs.forEach((input) => {
	      input.value = "100";
	    });
    $("#gg-angle", root).value = String(Math.floor(Math.random() * 361));
    $("#gg-softness", root).value = "50";
    update();
  });
  $("#gg-reverse", root).addEventListener("click", () => {
    const first = $("#gg-a", root).value;
    const firstAlpha = $("#gg-a-alpha", root).value;
    if ($("#gg-use-c", root).checked) {
      $("#gg-a", root).value = $("#gg-c", root).value;
      $("#gg-c", root).value = first;
      $("#gg-a-alpha", root).value = $("#gg-c-alpha", root).value;
      $("#gg-c-alpha", root).value = firstAlpha;
    } else {
      $("#gg-a", root).value = $("#gg-b", root).value;
      $("#gg-b", root).value = first;
      $("#gg-a-alpha", root).value = $("#gg-b-alpha", root).value;
      $("#gg-b-alpha", root).value = firstAlpha;
    }
	    const currentMidpoint = Number($("#gg-softness", root).value) || 50;
	    $("#gg-softness", root).value = String(100 - currentMidpoint);
    update();
  });
	  const preview = $("#gg-preview", root);
	  const copyPreviewCss = () => {
	    copyText(`background-image: ${build(state())};`, null, "CSS copied to clipboard");
	  };
	  preview.setAttribute("tabindex", "0");
	  preview.setAttribute("role", "button");
	  preview.setAttribute("aria-label", "Copy gradient CSS to clipboard");
	  preview.addEventListener("click", copyPreviewCss);
	  preview.addEventListener("keydown", (event) => {
	    if (event.key !== "Enter" && event.key !== " ") return;
	    event.preventDefault();
	    copyPreviewCss();
	  });
	  preview.style.cursor = "copy";
  update();
};

window.init_color_converter = (root) => {
  let alphaState = 1;
  let pickerFrame = 0;
  let announceTimer = 0;

  const announce = (message) => {
    window.clearTimeout(announceTimer);
    announceTimer = window.setTimeout(() => {
      const status = $("#cc-status", root);
      if (status) status.textContent = message;
    }, 220);
  };

  const copyableResultGrid = (items) => `<div class="result-grid copy-result-grid">${items.map(([label, value]) => `
    <button class="result-card copy-result-card" type="button" data-copy-value="${escapeAttr(value)}" aria-label="Copy ${escapeAttr(label)} ${escapeAttr(value)}">
      <span>${escapeHtml(label)}</span>
      <code>${escapeHtml(value)}</code>
      <small>Copy</small>
    </button>
  `).join("")}</div>`;

  const update = (source = "text") => {
    const textInput = $("#cc-input", root);
    const picker = $("#cc-picker", root);
    const alphaSlider = $("#cc-alpha", root);
    const alphaValueLabel = $("#cc-alpha-value", root);
    const parsed = parseColor(source === "picker" ? picker.value : textInput.value);
    const color = parsed ? {
      ...parsed,
      a: source === "picker" || source === "alpha" ? alphaState : clampAlpha(parsed.a ?? 1)
    } : null;
    const results = $("#cc-results", root);
    if (!color) {
      results.innerHTML = '<div class="empty-state" role="status">Enter a valid HEX, RGB, HSL or CSS named color. Values outside valid ranges are rejected.</div>';
      const preview = $("#cc-preview", root);
      preview.style.background = "var(--bg)";
      preview.style.backgroundImage = "none";
      preview.style.backgroundSize = "";
      preview.style.color = "var(--muted)";
      preview.innerHTML = `
        <strong>Invalid Color</strong>
        <span>Check formatting</span>
      `;
      announce("Invalid color. Check formatting and valid CSS ranges.");
      return;
    }
    const alpha = clampAlpha(color.a ?? 1);
    alphaState = alpha;
    if (source !== "alpha") alphaSlider.value = String(alpha);
    alphaValueLabel.textContent = `${Math.round(alpha * 100)}%`;
    const hasAlpha = alpha < 1;
    const alphaLabel = alphaText(alpha);
    const hex = rgbToHex(color.r, color.g, color.b);
    const displayHex = hasAlpha ? `${hex}${alphaToHex(alpha)}` : hex;
    const hsl = rgbToHsl(color.r, color.g, color.b);
    const oklch = rgbToOklch(color.r, color.g, color.b);
    const p3 = rgbToDisplayP3(color.r, color.g, color.b);
    if (source !== "picker") picker.value = hex;
    if (source === "picker" || source === "alpha") textInput.value = displayHex;
    const preview = $("#cc-preview", root);
    const rgbText = hasAlpha ? `rgba(${color.r}, ${color.g}, ${color.b}, ${alphaLabel})` : `rgb(${color.r}, ${color.g}, ${color.b})`;
    const hslText = hasAlpha ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaLabel})` : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
    const whiteBlend = {
      r: Math.round((color.r * alpha) + (255 * (1 - alpha))),
      g: Math.round((color.g * alpha) + (255 * (1 - alpha))),
      b: Math.round((color.b * alpha) + (255 * (1 - alpha)))
    };
    const blackBlend = {
      r: Math.round(color.r * alpha),
      g: Math.round(color.g * alpha),
      b: Math.round(color.b * alpha)
    };
    const whiteContrast = contrastRatio(whiteBlend, { r: 255, g: 255, b: 255 });
    const blackContrast = contrastRatio(blackBlend, { r: 0, g: 0, b: 0 });
    const whitePasses = whiteContrast >= 4.5;
    const blackPasses = blackContrast >= 4.5;
    preview.style.backgroundColor = "var(--bg)";
    preview.style.backgroundImage = `linear-gradient(${rgbText}, ${rgbText}), conic-gradient(var(--border) 90deg, var(--bg) 90deg 180deg, var(--border) 180deg 270deg, var(--bg) 270deg)`;
    preview.style.backgroundSize = "100% 100%, 16px 16px";
    preview.style.color = contrastRatio(whiteBlend, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
    const contrastMarkup = hasAlpha
      ? '<span class="contrast-pill">Contrast depends on the page background</span>'
      : `
        <span class="contrast-pill">White: ${whiteContrast.toFixed(2)}:1 ${whitePasses ? "Pass" : "Fail"}</span>
        <span class="contrast-pill">Black: ${blackContrast.toFixed(2)}:1 ${blackPasses ? "Pass" : "Fail"}</span>
      `;
    preview.innerHTML = `
      <strong>${displayHex}</strong>
      <span>${rgbText}</span>
      ${contrastMarkup}
    `;
    const alphaSuffix = hasAlpha ? ` / ${alphaLabel}` : "";
    const formats = [
      ["HEX", displayHex],
      ["RGB", rgbText],
      ["HSL", hslText],
      ["OKLCH", `oklch(${formatColorNumber(oklch.l, 2)}% ${formatColorNumber(oklch.c, 4)} ${formatColorNumber(oklch.h, 2)}${alphaSuffix})`],
      ["Display P3", `color(display-p3 ${formatColorNumber(p3.r, 4)} ${formatColorNumber(p3.g, 4)} ${formatColorNumber(p3.b, 4)}${alphaSuffix})`],
      ["RGB channels", `${color.r} ${color.g} ${color.b}`],
      ["HSL channels", `${hsl.h} ${hsl.s}% ${hsl.l}%`]
    ];
    results.innerHTML = copyableResultGrid(formats);
    bindCopy(results);
    announce(`Color converted to ${displayHex}, ${rgbText}, and ${hslText}.`);
  };
  $("#cc-input", root).addEventListener("input", () => update("text"));
  $("#cc-picker", root).addEventListener("input", () => {
    if (pickerFrame) window.cancelAnimationFrame(pickerFrame);
    pickerFrame = window.requestAnimationFrame(() => {
      pickerFrame = 0;
      update("picker");
    });
  });
  $("#cc-alpha", root).addEventListener("input", () => {
    alphaState = clampAlpha(Number($("#cc-alpha", root).value));
    update("alpha");
  });
  update();
};

window.init_contrast_checker = (root) => {
  let lastState = null;

  const syncPicker = (selector, color) => {
    const picker = $(selector, root);
    if (picker && color) picker.value = rgbToHex(color.r, color.g, color.b);
  };

  const textSetting = () => {
    const value = $("#co-text-class", root).value;
    if (value === "large") return { label: "Large text", size: 24, weight: 400, aa: 3, aaa: 4.5 };
    if (value === "large-bold") return { label: "Large bold", size: 18.66, weight: 700, aa: 3, aaa: 4.5 };
    return { label: "Standard text", size: 16, weight: 400, aa: 4.5, aaa: 7 };
  };

  const passingSuggestion = (color, anchor, target, mode = "foreground", canvasSolid = { r: 255, g: 255, b: 255, a: 1 }, foregroundSource = null) => {
    const alpha = clampAlpha(color.a ?? 1);
    const base = rgbToHsl(color.r, color.g, color.b);
    let best = null;
    for (let distance = 1; distance <= 100; distance += 1) {
      for (const lightness of [base.l - distance, base.l + distance]) {
        if (lightness < 0 || lightness > 100) continue;
        const candidate = { ...hslToRgb(base.h, base.s, lightness), a: alpha };
        const background = mode === "background" ? blendColor(candidate, canvasSolid) : anchor;
        const foreground = mode === "foreground" ? blendColor(candidate, anchor) : blendColor(foregroundSource || anchor, background);
        const ratio = contrastRatio(foreground, background);
        if (ratio >= target) {
          const next = { color: candidate, ratio, distance };
          if (!best || next.distance < best.distance) best = next;
        }
      }
      if (best) return best;
    }
    return null;
  };

  const heatmap = (fgSolid, bgSolid, targetAa, targetAaa) => {
    const fgHex = rgbToHex(fgSolid.r, fgSolid.g, fgSolid.b);
    const bgHex = rgbToHex(bgSolid.r, bgSolid.g, bgSolid.b);
    const mark = (target) => {
      let best = { index: 50, diff: Number.POSITIVE_INFINITY };
      for (let index = 0; index <= 100; index += 1) {
        const mix = index / 100;
        const candidate = {
          r: Math.round((bgSolid.r * (1 - mix)) + (fgSolid.r * mix)),
          g: Math.round((bgSolid.g * (1 - mix)) + (fgSolid.g * mix)),
          b: Math.round((bgSolid.b * (1 - mix)) + (fgSolid.b * mix))
        };
        const diff = Math.abs(contrastRatio(fgSolid, candidate) - target);
        if (diff < best.diff) best = { index, diff };
      }
      return best.index;
    };
    return `
      <div class="contrast-heatmap" style="--co-bg:${bgHex};--co-fg:${fgHex};--aa:${mark(targetAa)}%;--aaa:${mark(targetAaa)}%">
        <span class="co-mark co-aa">AA</span>
        <span class="co-mark co-aaa">AAA</span>
      </div>
    `;
  };

  const update = () => {
    const fgRaw = $("#co-fg", root).value;
    const bgRaw = $("#co-bg", root).value;
    const canvasRaw = $("#co-canvas", root).value;
    const fg = parseColor(fgRaw);
    const bg = parseColor(bgRaw);
    const canvas = parseColor(canvasRaw);
    const text = textSetting();
    const preview = $("#co-preview", root);
    const suggestTextButton = $("#co-suggest-text", root);
    const suggestBgButton = $("#co-suggest-bg", root);
    if (!fg || !bg || !canvas) {
      lastState = null;
      suggestTextButton.classList.add("hidden");
      suggestBgButton.classList.add("hidden");
      preview.style.color = "";
      preview.style.background = "";
      preview.innerHTML = "<strong>Enter valid colors</strong><p>Use HEX, RGB, HSL, named colors, or alpha colors to calculate the contrast ratio.</p>";
      $("#co-results", root).innerHTML = '<div class="empty-state">Enter valid colors to see contrast ratio.</div>';
      return;
    }
    syncPicker("#co-fg-picker", fg);
    syncPicker("#co-bg-picker", bg);
    syncPicker("#co-canvas-picker", canvas);
    const canvasSolid = blendColor(canvas, { r: 255, g: 255, b: 255, a: 1 });
    const bgSolid = blendColor(bg, canvasSolid);
    const fgSolid = blendColor(fg, bgSolid);
    const ratio = contrastRatio(fgSolid, bgSolid);
    const apca = apcaContrast(fgSolid, bgSolid);
    const aaTarget = text.aa;
    const aaaTarget = text.aaa;
    const tests = [
      ["AA", ratio >= aaTarget],
      ["AAA", ratio >= aaaTarget],
      ["APCA", Math.abs(apca) >= (text.label === "Standard text" ? 60 : 45)]
    ];
    const fgDisplay = colorInputValue(fg);
    const bgDisplay = colorInputValue(bg);
    const canvasDisplay = colorInputValue(canvas);
    preview.style.color = colorCssValue(fg);
    preview.style.background = `linear-gradient(${colorCssValue(bg)}, ${colorCssValue(bg)}), ${colorCssValue(canvas)}`;
    preview.innerHTML = `<strong style="font-size:${text.size}px;font-weight:${text.weight}">Readable interface text</strong><p>This preview uses your selected color pair, text class and base canvas.</p>`;
    const target = ratio < aaTarget ? aaTarget : (ratio < aaaTarget ? aaaTarget : null);
    const targetLabel = target === aaaTarget ? "AAA" : "AA";
    const textSuggestion = target ? passingSuggestion(fg, bgSolid, target, "foreground") : null;
    const bgSuggestion = target ? passingSuggestion(bg, fgSolid, target, "background", canvasSolid, fg) : null;
    $("#co-results", root).innerHTML = `
      ${statGrid([["WCAG ratio", `${ratio.toFixed(2)}:1`], ["APCA", `Lc ${apca.toFixed(1)} · ${apcaLabel(apca)}`], ["Text class", text.label], ["Foreground", fgDisplay], ["Background", bgDisplay], ["Canvas", canvasDisplay]])}
      <div class="badge-row">${tests.map(([label, pass]) => `<span class="badge ${pass ? "pass" : "fail"}">${label}: ${pass ? "Pass" : "Fail"}</span>`).join("")}</div>
      ${heatmap(fgSolid, bgSolid, aaTarget, aaaTarget)}
    `;
    lastState = { fg, bg, canvas, textSuggestion, bgSuggestion };
    suggestTextButton.textContent = target ? `Fix text for ${targetLabel}` : "Fix text color";
    suggestBgButton.textContent = target ? `Fix background for ${targetLabel}` : "Fix background color";
    suggestTextButton.classList.toggle("hidden", !textSuggestion);
    suggestBgButton.classList.toggle("hidden", !bgSuggestion);
  };
  $("#co-fg-picker", root).addEventListener("input", () => {
    $("#co-fg", root).value = $("#co-fg-picker", root).value;
    update();
  });
  $("#co-bg-picker", root).addEventListener("input", () => {
    $("#co-bg", root).value = $("#co-bg-picker", root).value;
    update();
  });
  $("#co-canvas-picker", root).addEventListener("input", () => {
    $("#co-canvas", root).value = $("#co-canvas-picker", root).value;
    update();
  });
  $("#co-swap", root).addEventListener("click", () => {
    const fg = parseColor($("#co-fg", root).value);
    const bg = parseColor($("#co-bg", root).value);
    if (!fg || !bg) return;
    $("#co-fg", root).value = colorInputValue(bg);
    $("#co-bg", root).value = colorInputValue(fg);
    update();
  });
  $("#co-suggest-text", root).addEventListener("click", () => {
    if (!lastState?.textSuggestion) return;
    $("#co-fg", root).value = colorInputValue(lastState.textSuggestion.color);
    update();
  });
  $("#co-suggest-bg", root).addEventListener("click", () => {
    if (!lastState?.bgSuggestion) return;
    $("#co-bg", root).value = colorInputValue(lastState.bgSuggestion.color);
    update();
  });
	  ["#co-fg", "#co-bg", "#co-canvas", "#co-text-class"].forEach((selector) => {
	    $(selector, root).addEventListener("input", update);
	  });
	  try {
	    const handoff = JSON.parse(SafeSessionStorage.getItem("pt-contrast-handoff") || "null");
	    if (handoff?.fg && handoff?.bg) {
	      $("#co-fg", root).value = handoff.fg;
	      $("#co-bg", root).value = handoff.bg;
	      SafeSessionStorage.removeItem("pt-contrast-handoff");
	    }
	  } catch {
	    SafeSessionStorage.removeItem("pt-contrast-handoff");
	  }
	  update();
	};

window.init_palette_generator = (root) => {
  let lastCss = "";
  let lastTailwind = "";
  const shadeWeights = [50, 100, 200, 300, 400, 500, 600, 700, 800, 900, 950];
  const shadeLightness = [96, 92, 86, 78, 70, 62, 54, 45, 36, 27, 18];
  const harmonyNames = ["primary", "secondary", "accent", "support", "neutral"];
  const clampPercent = (value) => Math.max(0, Math.min(100, Math.round(value)));
  const clampLightness = (value) => Math.max(7, Math.min(98, value));
  const harmonyOffsets = (mode, count) => {
    const bases = {
      mono: [0],
      analogous: [0, -30, 30, -55, 55],
      triadic: [0, 120, 240, 150, 210],
      complement: [0, 180, 150, 210, 30],
      split: [0, 150, 210, -30, 30]
    };
    return (bases[mode] || bases.analogous).slice(0, count);
  };
  const withHue = (hue, offset) => (hue + offset + 360) % 360;
  const adjustedChroma = (chroma, modifier, index, preserveSeed = false) => {
    if (preserveSeed) return chroma;
    const next = chroma * (1 + modifier / 100);
    const edgeDamp = index <= 1 ? 0.45 : index >= shadeWeights.length - 2 ? 0.62 : 1;
    return Math.max(0, Math.min(0.34, next * edgeDamp));
  };
  const shadeScale = (seed, spread, saturationAdjust, seedWeight) => {
    const seedHex = rgbToHex(seed.r, seed.g, seed.b);
    const seedOklch = rgbToOklch(seed.r, seed.g, seed.b);
    const anchor = Math.max(0, shadeWeights.indexOf(Number(seedWeight)));
    const anchorLightness = shadeLightness[anchor];
    const spreadScale = spread / 7;
    const upwardRoom = Math.max(0.08, (96 - seedOklch.l) / Math.max(1, shadeLightness[0] - anchorLightness));
    const downwardRoom = Math.max(0.08, (seedOklch.l - 12) / Math.max(1, anchorLightness - shadeLightness[shadeLightness.length - 1]));
    return shadeWeights.map((weight, index) => {
      if (index === anchor) return { hex: seedHex, label: `Primary ${weight}`, token: `primary-${weight}`, weight };
      const targetDistance = shadeLightness[index] - anchorLightness;
      const roomScale = targetDistance > 0 ? upwardRoom : downwardRoom;
      const lightness = clampLightness(seedOklch.l + (targetDistance * Math.min(spreadScale, roomScale)));
      const rgb = oklchToRgb(
        lightness,
        adjustedChroma(seedOklch.c, saturationAdjust, index),
        seedOklch.h
      );
      return { hex: rgbToHex(rgb.r, rgb.g, rgb.b), label: `Primary ${weight}`, token: `primary-${weight}`, weight };
    });
  };
  const harmonyPalette = (seed, mode, count, saturationAdjust) => {
    const seedHex = rgbToHex(seed.r, seed.g, seed.b);
    const hsl = rgbToHsl(seed.r, seed.g, seed.b);
    return harmonyOffsets(mode, count).map((offset, index) => {
      const rgb = index === 0
        ? seed
        : hslToRgb(withHue(hsl.h, offset), clampPercent(hsl.s + saturationAdjust), hsl.l);
      return {
        hex: index === 0 ? seedHex : rgbToHex(rgb.r, rgb.g, rgb.b),
        label: harmonyNames[index] ? `${harmonyNames[index][0].toUpperCase()}${harmonyNames[index].slice(1)}` : `Accent ${index}`,
        token: harmonyNames[index] || `accent-${index}`,
        offset
      };
    });
  };
  const cssOutput = (colors) => colors.map((entry) => `  --${entry.token}: ${entry.hex};`).join("\n");
  const tailwindOutput = (colors, generator) => {
    if (generator === "shade") {
      const values = colors.map((entry) => `          ${entry.weight}: "${entry.hex}",`).join("\n");
      return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n        primary: {\n${values}\n        }\n      }\n    }\n  }\n};`;
    }
    const values = colors.map((entry) => `        "${entry.token}": "${entry.hex}",`).join("\n");
    return `module.exports = {\n  theme: {\n    extend: {\n      colors: {\n${values}\n      }\n    }\n  }\n};`;
  };

  const update = () => {
    const seedInput = $("#pg-color", root);
    const seed = parseColor(seedInput.value);
    const swatches = $("#pg-swatches", root);
    const copyButton = $("#pg-copy-css", root);
    const tailwindButton = $("#pg-copy-tailwind", root);
    if (!seed) {
      lastCss = "";
      lastTailwind = "";
      copyButton.disabled = true;
      tailwindButton.disabled = true;
      swatches.classList.add("is-empty");
      swatches.innerHTML = '<div class="empty-state">Enter a valid seed color to generate a palette.</div>';
      return;
    }
    $("#pg-color-picker", root).value = rgbToHex(seed.r, seed.g, seed.b);
    swatches.classList.remove("is-empty");
    copyButton.disabled = false;
    tailwindButton.disabled = false;
    const generator = $("#pg-generator", root).value;
    const mode = $("#pg-mode", root).value;
    const count = Math.max(2, Math.min(5, Number($("#pg-count", root).value) || 3));
    const saturationAdjust = Number($("#pg-saturation", root).value) || 0;
    const spread = Number($("#pg-spread", root).value) || 8;
    const seedWeight = $("#pg-seed-weight", root).value;
    $all("[data-pg-field='mode'], [data-pg-field='count']", root).forEach((field) => field.classList.toggle("hidden", generator === "shade"));
    $all("[data-pg-field='seed-weight'], [data-pg-field='spread']", root).forEach((field) => field.classList.toggle("hidden", generator === "harmony"));
    const colors = generator === "shade"
      ? shadeScale(seed, spread, saturationAdjust, seedWeight)
      : harmonyPalette(seed, mode, count, saturationAdjust);
    swatches.innerHTML = colors.map((entry) => colorBlock(entry.hex, entry.label)).join("");
    lastCss = cssOutput(colors);
    lastTailwind = tailwindOutput(colors, generator);
    bindCopy(swatches);
  };
  ["#pg-generator", "#pg-color", "#pg-mode", "#pg-count", "#pg-seed-weight", "#pg-saturation", "#pg-spread"].forEach((selector) => {
    $(selector, root).addEventListener("input", update);
  });
  $("#pg-color-picker", root).addEventListener("input", () => {
    $("#pg-color", root).value = $("#pg-color-picker", root).value;
    update();
  });
  $("#pg-random", root).addEventListener("click", () => {
    $("#pg-color", root).value = randomHexColor();
    update();
  });
  $("#pg-copy-css", root).addEventListener("click", () => {
    if (!lastCss) return;
    copyText(`:root {\n${lastCss}\n}`, null, "CSS variables copied");
  });
  $("#pg-copy-tailwind", root).addEventListener("click", () => {
    if (!lastTailwind) return;
    copyText(lastTailwind, null, "Tailwind config copied");
  });
  update();
};

window.init_json_formatter = (root) => {
  const input = $("#jf-input", root);
  const format = (mode) => {
    try {
      const active = mode === "sort" ? "#jf-sort" : mode === "minify" ? "#jf-minify" : "#jf-format";
      setActiveAction(root, active, ["#jf-format", "#jf-minify", "#jf-sort"]);
      let value = JSON.parse(input.value);
      if (mode === "sort") value = sortObject(value);
      const outputValue = JSON.stringify(value, null, mode === "minify" ? 0 : 2);
      setText("#jf-output", outputValue, root);
      $("#jf-status", root).className = "status-line";
      const unsafeNumbers = (input.value.replace(/"(?:[^"\\]|\\.)*"/g, '""').match(/-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?/g) || [])
        .filter((token) => /^-?\d+$/.test(token) && !Number.isSafeInteger(Number(token)));
      $("#jf-status", root).innerHTML = unsafeNumbers.length
        ? `<strong>Valid JSON</strong> Warning: ${unsafeNumbers.length} large integer${unsafeNumbers.length === 1 ? "" : "s"} (for example ${escapeHtml(unsafeNumbers[0])}) cannot be represented exactly in JavaScript and ${unsafeNumbers.length === 1 ? "was" : "were"} rounded in the output.`
        : "<strong>Valid JSON</strong> Ready to copy or keep editing.";
      $("#jf-metrics", root).innerHTML = statGrid([
        ["Type", Array.isArray(value) ? "Array" : typeof value],
        ["Keys", String(jsonKeyCount(value))],
        ["Depth", String(jsonDepth(value))],
        ["Output", formatBytes(new Blob([outputValue]).size)]
      ]);
    } catch (error) {
      $("#jf-status", root).className = "status-line error";
      $("#jf-status", root).textContent = `Invalid JSON: ${error.message}`;
      $("#jf-metrics", root).innerHTML = "";
      setText("#jf-output", "", root);
    }
  };
  $("#jf-format", root).addEventListener("click", () => format("format"));
  $("#jf-minify", root).addEventListener("click", () => format("minify"));
  $("#jf-sort", root).addEventListener("click", () => format("sort"));
  $("#jf-sample", root).addEventListener("click", () => {
    flashAction($("#jf-sample", root));
    input.value = JSON.stringify({ app: "Pocket Dev", offline: true, tools: ["json", "regex", "colors"], meta: { version: 1, private: true } }, null, 2);
    format("format");
  });
  input.addEventListener("input", debounce(() => format("format")));
  format("format");
};

window.init_html_formatter = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "minify" ? "#hf-minify" : "#hf-format", ["#hf-format", "#hf-minify"]);
    const input = $("#hf-input", root).value;
    const outputValue = mode === "minify" ? minifyHtml(input) : formatHtml(input);
    setText("#hf-output", outputValue, root);
    $("#hf-metrics", root).innerHTML = statGrid(htmlStats(input, outputValue));
  };
  $("#hf-format", root).addEventListener("click", () => run("format"));
  $("#hf-minify", root).addEventListener("click", () => run("minify"));
  $("#hf-preview-btn", root).addEventListener("click", () => {
    flashAction($("#hf-preview-btn", root));
    $("#hf-preview", root).innerHTML = sanitizeHtmlForPreview($("#hf-input", root).value);
  });
  run("format");
};

window.init_css_minifier = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "format" ? "#cm-format" : "#cm-minify", ["#cm-minify", "#cm-format"]);
    const input = $("#cm-input", root).value;
    const outputValue = mode === "format" ? formatCss(input) : minifyCss(input);
    setText("#cm-output", outputValue, root);
    const saved = input.length ? Math.max(0, Math.round((1 - outputValue.length / input.length) * 100)) : 0;
    $("#cm-metrics", root).innerHTML = statGrid([["Input", formatBytes(new Blob([input]).size)], ["Output", formatBytes(new Blob([outputValue]).size)], ["Saved", `${saved}%`]]);
  };
  $("#cm-minify", root).addEventListener("click", () => run("minify"));
  $("#cm-format", root).addEventListener("click", () => run("format"));
  run("minify");
};

window.init_xml_formatter = (root) => {
  const run = (mode) => {
    setActiveAction(root, mode === "minify" ? "#xf-minify" : "#xf-format", ["#xf-format", "#xf-minify"]);
    const input = $("#xf-input", root).value;
    const parsed = new DOMParser().parseFromString(input, "application/xml");
    const error = parsed.querySelector("parsererror");
    if (error) {
      $("#xf-status", root).className = "status-line error";
      $("#xf-status", root).textContent = "XML parser found an error. Output is best-effort formatting.";
    } else {
      $("#xf-status", root).className = "status-line";
      $("#xf-status", root).innerHTML = "<strong>Valid XML</strong> Parsed successfully.";
    }
    setText("#xf-output", mode === "minify" ? minifyXml(input) : formatXml(input).join("\n"), root);
  };
  $("#xf-format", root).addEventListener("click", () => run("format"));
  $("#xf-minify", root).addEventListener("click", () => run("minify"));
  run("format");
};

window.init_markdown_preview = (root) => {
  const update = () => {
    const input = $("#md-input", root).value;
    const html = markdownToHtml(input);
    const safeHtml = sanitizeMarkdownPreview(html);
    setHtml("#md-preview", safeHtml, root);
    setText("#md-output", safeHtml, root);
    $("#md-metrics", root).innerHTML = statGrid([["Words", String(wordsFromText(input).length)], ["Characters", String(input.length)], ["HTML", formatBytes(new Blob([safeHtml]).size)]]);
  };
  $("#md-input", root).addEventListener("input", update);
  update();
};

window.init_csv_json_converter = (root) => {
  $("#cj-to-json", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-json", ["#cj-to-json", "#cj-to-csv"]);
    const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
    const rows = parseCsv($("#cj-input", root).value, delimiter);
    const rawHeaders = rows.shift() || [];
    const headers = normalizeCsvHeaders(rawHeaders, rows);
    const data = rows.map((row) => Object.fromEntries(headers.map((header, index) => [header, row[index] || ""])));
    const outputValue = JSON.stringify(data, null, $("#cj-pretty", root).value === "pretty" ? 2 : 0);
    setText("#cj-output", outputValue, root);
    $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([outputValue]).size)]]);
  });
  $("#cj-to-csv", root).addEventListener("click", () => {
    setActiveAction(root, "#cj-to-csv", ["#cj-to-json", "#cj-to-csv"]);
    try {
      const data = JSON.parse($("#cj-input", root).value);
      if (!Array.isArray(data)) throw new Error("Input must be a JSON array.");
      const headers = [...new Set(data.flatMap((item) => Object.keys(item || {})))];
      const delimiter = $("#cj-delimiter", root).value === "\\t" ? "\t" : $("#cj-delimiter", root).value;
      const csv = [
        headers.map((header) => csvEscape(header, delimiter)).join(delimiter),
        ...data.map((item) => headers.map((header) => csvEscape(item?.[header], delimiter)).join(delimiter))
      ].join("\n");
      setText("#cj-output", csv, root);
      $("#cj-metrics", root).innerHTML = statGrid([["Rows", String(data.length)], ["Columns", String(headers.length)], ["Output", formatBytes(new Blob([csv]).size)]]);
    } catch (error) {
      setText("#cj-output", error.message, root);
      $("#cj-metrics", root).innerHTML = "";
    }
  });
};

window.init_regex_tester = (root) => {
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

window.init_base64 = (root) => {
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
      $("#b64-status", root).className = "status-line error";
      $("#b64-status", root).textContent = error.message;
    }
  });
  $("#b64-swap", root).addEventListener("click", () => {
    flashAction($("#b64-swap", root));
    $("#b64-input", root).value = $("#b64-output", root).textContent;
    $("#b64-input", root).focus();
  });
  $("#b64-encode", root).click();
};

window.init_url_encoder = (root) => {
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

window.init_jwt_decoder = (root) => {
  const run = () => {
    try {
      const parts = $("#jwt-input", root).value.trim().split(".");
      if (parts.length < 2) throw new Error("JWT should contain at least header and payload segments.");
      const header = JSON.parse(base64UrlDecode(parts[0] || ""));
      const payload = JSON.parse(base64UrlDecode(parts[1] || ""));
      const now = Math.floor(Date.now() / 1000);
      const expires = payload.exp ? new Date(payload.exp * 1000) : null;
      const issued = payload.iat ? new Date(payload.iat * 1000) : null;
      const notBefore = payload.nbf ? new Date(payload.nbf * 1000) : null;
      $("#jwt-status", root).className = "status-line";
      $("#jwt-status", root).innerHTML = `<strong>Decoded</strong> Signature is shown but not verified.`;
      $("#jwt-claims", root).innerHTML = resultGrid([
        ["Algorithm", header.alg || "-"],
        ["Type", header.typ || "-"],
        ["Expires", expires ? (payload.exp < now ? "Expired" : expires.toLocaleString()) : "-"],
        ["Subject", payload.sub || payload.name || "-"]
      ]);
      setText("#jwt-header", JSON.stringify(header, null, 2), root);
      setText("#jwt-payload", JSON.stringify({
        ...payload,
        ...(expires ? { expLocal: expires.toString() } : {}),
        ...(issued ? { iatLocal: issued.toString() } : {}),
        ...(notBefore ? { nbfLocal: notBefore.toString() } : {})
      }, null, 2), root);
      setText("#jwt-signature", parts[2] || "(no signature segment)", root);
    } catch (error) {
      $("#jwt-status", root).className = "status-line error";
      $("#jwt-status", root).textContent = error.message;
      $("#jwt-claims", root).innerHTML = "";
      setText("#jwt-header", "", root);
      setText("#jwt-payload", "Invalid JWT. This tool decodes only; it does not verify signatures.", root);
      setText("#jwt-signature", "", root);
    }
  };
  $("#jwt-decode", root).addEventListener("click", () => {
    setActiveAction(root, "#jwt-decode", ["#jwt-decode"]);
    run();
  });
  $("#jwt-clear", root).addEventListener("click", () => {
    flashAction($("#jwt-clear", root));
    $("#jwt-input", root).value = "";
    run();
  });
  $("#jwt-input", root).addEventListener("input", run);
  run();
};

window.init_hash_generator = (root) => {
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
    run(new TextEncoder().encode($("#hash-input", root).value), "text");
  });
  $("#hash-file-run", root).addEventListener("click", async () => {
    setActiveAction(root, "#hash-file-run", ["#hash-run", "#hash-file-run"]);
    const file = $("#hash-file", root).files?.[0];
    if (!file) {
      $("#hash-status", root).className = "status-line error";
      $("#hash-status", root).textContent = "Choose a file first.";
      return;
    }
    $("#hash-status", root).className = "status-line";
    run(new Uint8Array(await file.arrayBuffer()), file.name);
  });
  $("#hash-run", root).click();
};

window.init_timestamp_converter = (root) => {
  const run = () => {
    const raw = $("#ts-input", root).value.trim();
    const numeric = Number(raw);
    const mode = $("#ts-format", root).value;
    const date = Number.isFinite(numeric)
      ? new Date(mode === "millis" || (mode === "auto" && raw.length > 10) ? numeric : numeric * 1000)
      : new Date(raw);
    if (Number.isNaN(date.getTime())) {
      $("#ts-status", root).className = "status-line error";
      $("#ts-status", root).textContent = "Invalid date or timestamp.";
      $("#ts-cards", root).innerHTML = "";
      return setText("#ts-output", "Invalid date or timestamp", root);
    }
    const localZone = Intl.DateTimeFormat().resolvedOptions().timeZone || "Local";
    $("#ts-status", root).className = "status-line";
    $("#ts-status", root).innerHTML = `<strong>Converted</strong> Local timezone: ${escapeHtml(localZone)}.`;
    $("#ts-cards", root).innerHTML = resultGrid([
      ["Unix seconds", String(Math.floor(date.getTime() / 1000))],
      ["Unix millis", String(date.getTime())],
      ["ISO 8601", date.toISOString()],
      ["UTC", date.toUTCString()]
    ]);
    setText("#ts-output", [
      `Unix seconds: ${Math.floor(date.getTime() / 1000)}`,
      `Unix milliseconds: ${date.getTime()}`,
      `ISO: ${date.toISOString()}`,
      `Local: ${date.toString()}`,
      `UTC: ${date.toUTCString()}`,
      `Timezone: ${localZone}`
    ].join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  $("#ts-now", root).addEventListener("click", () => {
    flashAction($("#ts-now", root));
    $("#ts-input", root).value = String(Math.floor(Date.now() / 1000));
    $("#ts-format", root).value = "seconds";
    run();
  });
  $("#ts-iso", root).addEventListener("click", () => {
    flashAction($("#ts-iso", root));
    $("#ts-input", root).value = new Date().toISOString();
    $("#ts-format", root).value = "auto";
    run();
  });
  run();
};

window.init_uuid_generator = (root) => {
  const run = () => {
    const count = Math.max(1, Math.min(200, Number($("#uuid-count", root).value) || 1));
    const mode = $("#uuid-mode", root).value;
    const prefix = $("#uuid-prefix", root).value;
    const alphabet = "0123456789abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ";
    const makeShort = () => randomAlphabetId(12, alphabet);
    const makeHex = () => bytesToHex(crypto.getRandomValues(new Uint8Array(12)));
    const ids = Array.from({ length: count }, () => `${prefix}${mode === "short" ? makeShort() : mode === "hex" ? makeHex() : uuidv4()}`);
    const format = $("#uuid-format", root).value;
    $("#uuid-stats", root).innerHTML = statGrid([["Generated", String(ids.length)], ["Mode", mode.toUpperCase()], ["Unique", String(new Set(ids).size)]]);
    setText("#uuid-output", format === "json" ? JSON.stringify(ids, null, 2) : format === "csv" ? ids.map((id) => csvEscape(id)).join(",\n") : ids.join("\n"), root);
  };
  $("#uuid-run", root).addEventListener("click", () => {
    flashAction($("#uuid-run", root));
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  run();
};

window.init_lorem_ipsum = (root) => {
  const banks = {
    classic: "lorem ipsum dolor sit amet consectetur adipiscing elit sed do eiusmod tempor incididunt ut labore et dolore magna aliqua enim ad minim veniam quis nostrud exercitation ullamco laboris nisi aliquip ex ea commodo consequat duis aute irure in reprehenderit voluptate velit esse cillum fugiat nulla pariatur excepteur sint occaecat cupidatat non proident sunt culpa qui officia deserunt mollit anim id est laborum integer posuere erat ante venenatis dapibus aliquet curabitur blandit tempus porttitor".split(" "),
    product: "workspace privacy workflow dashboard preview offline export import instant polished simple focused reliable accessible responsive settings insight action secure fast clean modern helpful smart team project update share review launch plan create organize track progress".split(" "),
    dev: "component function schema payload request response token parser format module runtime cache local secure build deploy route hook config state query index service handler client server stream buffer queue worker plugin release version".split(" ")
  };
  const CLASSIC_OPENING = "Lorem ipsum dolor sit amet, consectetur adipiscing elit";
  // Pick words without repeating the previous one so text reads naturally.
  const pickWords = (bank, total, previous = "") => {
    const out = [];
    let last = previous;
    while (out.length < total) {
      let word = randomChoice(bank);
      if (word === last && bank.length > 1) continue;
      out.push(word);
      last = word;
    }
    return out;
  };
  const buildParagraph = (bank, total, isFirstClassic) => {
    const words = isFirstClassic ? CLASSIC_OPENING.replace(",", "").split(" ").slice(0, total) : [];
    words.push(...pickWords(bank, total - words.length, words[words.length - 1]));
    const sentences = [];
    let index = 0;
    while (index < words.length) {
      const remaining = words.length - index;
      let length = Math.min(remaining, 6 + Math.floor(Math.random() * 9));
      if (remaining - length > 0 && remaining - length < 4) length = remaining;
      const sentence = words.slice(index, index + length);
      if (sentence.length > 7) sentence[Math.floor(sentence.length / 2) - 1] += ",";
      sentence[0] = sentence[0].charAt(0).toUpperCase() + sentence[0].slice(1);
      sentences.push(`${sentence.join(" ")}.`);
      index += length;
    }
    if (isFirstClassic && total >= 8) {
      sentences[0] = sentences[0].replace(/^Lorem ipsum dolor sit amet consectetur/, "Lorem ipsum dolor sit amet, consectetur");
    }
    return sentences.join(" ");
  };
  const run = () => {
    const count = Math.max(1, Math.min(20, Number($("#li-count", root).value) || 1));
    const words = Math.max(5, Math.min(200, Number($("#li-words", root).value) || 20));
    const tone = $("#li-tone", root).value;
    const bank = banks[tone] || banks.classic;
    const paragraphs = Array.from({ length: count }, (_, index) => buildParagraph(bank, words, index === 0 && bank === banks.classic));
    const format = $("#li-format", root).value;
    const outputValue = format === "html"
      ? paragraphs.map((item) => `<p>${item}</p>`).join("\n")
      : format === "list"
        ? paragraphs.map((item) => `- ${item}`).join("\n")
        : paragraphs.join("\n\n");
    $("#li-stats", root).innerHTML = statGrid([["Paragraphs", String(count)], ["Words", String(wordsFromText(outputValue).length)], ["Characters", String(outputValue.length)]]);
    setText("#li-output", outputValue, root);
  };
  $("#li-run", root).addEventListener("click", () => {
    flashAction($("#li-run", root));
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  run();
};

window.init_dummy_json = (root) => {
  const first = ["Asha", "Noah", "Maya", "Irfan", "Lina", "Omar", "Zara", "Dev"];
  const last = ["Khan", "Rao", "Smith", "Nair", "Chen", "Patel", "Ali", "Stone"];
  const run = () => {
    const count = Math.max(1, Math.min(200, Number($("#dj-count", root).value) || 1));
    const type = $("#dj-type", root).value;
    const idStyle = $("#dj-id", root).value;
    const makeId = (index) => idStyle === "uuid" ? uuidv4() : index + 1;
    const data = Array.from({ length: count }, (_, index) => {
      if (type === "products") return { id: makeId(index), sku: `SKU-${1000 + index}`, name: `Product ${index + 1}`, price: Number((Math.random() * 250 + 10).toFixed(2)), inStock: Math.random() > 0.25, category: randomChoice(["tools", "books", "software", "hardware"]) };
      if (type === "events") return { id: makeId(index), type: randomChoice(["click", "view", "purchase", "signup"]), timestamp: new Date(Date.now() - Math.random() * 1e9).toISOString(), source: randomChoice(["web", "ios", "android"]) };
      if (type === "tasks") return { id: makeId(index), title: `Task ${index + 1}`, status: randomChoice(["todo", "doing", "blocked", "done"]), priority: randomChoice(["low", "medium", "high"]), estimateHours: Math.ceil(Math.random() * 12) };
      if (type === "devices") return { id: makeId(index), platform: randomChoice(["ios", "android", "flutter"]), model: randomChoice(["phone", "tablet", "foldable"]), width: randomChoice([360, 390, 412, 768]), density: randomChoice([2, 2.625, 3, 3.5]) };
      const name = `${randomChoice(first)} ${randomChoice(last)}`;
      return { id: makeId(index), name, email: `${name.toLowerCase().replace(/\s+/g, ".")}@example.com`, role: randomChoice(["admin", "editor", "viewer"]), active: Math.random() > 0.2 };
    });
    const format = $("#dj-format", root).value;
    const outputValue = format === "jsonl"
      ? data.map((item) => JSON.stringify(item)).join("\n")
      : JSON.stringify(data, null, format === "compact" ? 0 : 2);
    $("#dj-stats", root).innerHTML = statGrid([["Records", String(data.length)], ["Fields", String(Object.keys(data[0] || {}).length)], ["Size", formatBytes(new Blob([outputValue]).size)]]);
    setText("#dj-output", outputValue, root);
  };
  $("#dj-run", root).addEventListener("click", () => {
    flashAction($("#dj-run", root));
    run();
  });
  $all("input,select", root).forEach((element) => element.addEventListener("input", debounce(run)));
  run();
};

window.init_semver_compare = (root) => {
  const run = () => {
    const a = parseSemverValue($("#sv-a", root).value);
    const b = parseSemverValue($("#sv-b", root).value);
    if (!a || !b) {
      $("#sv-status", root).className = "status-line error";
      $("#sv-status", root).textContent = "Use versions like 1.2.3, v2.0.0-beta.1 or 3.1.0+build.";
      $("#sv-cards", root).innerHTML = "";
      return setText("#sv-output", "Invalid semver input.", root);
    }
    const diff = compareSemverValues(a, b);
    const result = diff === 0 ? "Versions are equal" : diff > 0 ? "Version A is newer" : "Version B is newer";
    $("#sv-status", root).className = "status-line";
    $("#sv-status", root).innerHTML = `<strong>${result}</strong> Build metadata is ignored for precedence.`;
    $("#sv-cards", root).innerHTML = resultGrid([
      ["A parsed", `${a.major}.${a.minor}.${a.patch}${a.pre ? `-${a.pre}` : ""}`],
      ["B parsed", `${b.major}.${b.minor}.${b.patch}${b.pre ? `-${b.pre}` : ""}`],
      ["Difference", diff === 0 ? "Equal" : diff > 0 ? "A > B" : "B > A"]
    ]);
    setText("#sv-output", `${result}\n\nA: ${JSON.stringify(a, null, 2)}\nB: ${JSON.stringify(b, null, 2)}`, root);
  };
  $all("input", root).forEach((element) => element.addEventListener("input", run));
  run();
};

window.init_case_converter = (root) => {
  const run = () => {
    const words = toWords($("#case-input", root).value);
    const pascal = words.map(toTitle).join("");
    const camel = `${words[0] || ""}${words.slice(1).map(toTitle).join("")}`;
    const values = [
      ["camelCase", camel],
      ["PascalCase", pascal],
      ["snake_case", words.join("_")],
      ["kebab-case", words.join("-")],
      ["CONSTANT_CASE", words.join("_").toUpperCase()],
      ["Title Case", words.map(toTitle).join(" ")],
      ["Sentence case", words.length ? `${toTitle(words[0])}${words.slice(1).length ? ` ${words.slice(1).join(" ")}` : ""}` : ""],
      ["dot.case", words.join(".")]
    ];
    $("#case-stats", root).innerHTML = statGrid([["Words", String(words.length)], ["Characters", String($("#case-input", root).value.length)]]);
    $("#case-cards", root).innerHTML = values.map(([label, value]) => `<div class="mini-table-row"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>`).join("");
    setText("#case-output", values.map(([label, value]) => `${label}: ${value}`).join("\n"), root);
  };
  $("#case-input", root).addEventListener("input", run);
  run();
};

window.init_mobile_density = (root) => {
  const run = () => {
    const value = Number($("#md-value", root).value) || 0;
    const density = Number($("#md-density", root).value) || 1;
    const viewport = Number($("#md-css", root).value) || 390;
    const rounding = $("#md-round", root).value;
    const format = (next) => {
      if (rounding === "ceil") return `${Math.ceil(next)}px`;
      if (rounding === "floor") return `${Math.floor(next)}px`;
      if (rounding === "none") return `${Number(next.toFixed(2))}px`;
      return `${Math.round(next)}px`;
    };
    const rows = [
      ["Android mdpi", "1x", format(value)],
      ["Android hdpi", "1.5x", format(value * 1.5)],
      ["Android xhdpi", "2x", format(value * 2)],
      ["Android xxhdpi", "3x", format(value * 3)],
      ["Android xxxhdpi", "4x", format(value * 4)],
      ["iOS @2x", "2x", format(value * 2)],
      ["iOS @3x", "3x", format(value * 3)],
      ["Custom", `${density}x`, format(value * density)]
    ];
    $("#md-stats", root).innerHTML = statGrid([
      ["Base", `${value} dp/pt`],
      ["Viewport @custom", `${format(viewport * density)}`],
      ["Custom density", `${density}x`]
    ]);
    $("#md-table", root).innerHTML = rows.map(([name, scale, pixels]) => `<div class="mini-table-row"><span>${escapeHtml(name)} ${escapeHtml(scale)}</span><code>${escapeHtml(pixels)}</code></div>`).join("");
    setText("#md-output", rows.map(([name, scale, pixels]) => `${name} (${scale}): ${pixels}`).join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

window.init_flutter_color = (root) => {
  const run = () => {
    const parsed = parseColor($("#fc-hex", root).value) || hexToRgb($("#fc-color", root).value);
    const hex = rgbToHex(parsed.r, parsed.g, parsed.b);
    $("#fc-color", root).value = hex;
    $("#fc-hex", root).value = hex;
    const rgb = hexToRgb(hex);
    const alpha = Math.max(0, Math.min(100, Number($("#fc-alpha", root).value) || 0));
    const alphaHex = componentToHex(Math.round(alpha * 2.55)).toUpperCase();
    const name = ($("#fc-name", root).value || "brand").replace(/[^a-z0-9_]/gi, "_").toLowerCase();
    const argb = `${alphaHex}${hex.slice(1)}`;
    $("#fc-preview", root).style.background = hex;
    $("#fc-preview", root).style.opacity = Math.max(0.18, alpha / 100);
    $("#fc-preview", root).innerHTML = `<strong>${hex}</strong><span>${alpha}% alpha · ${name}</span>`;
    $("#fc-cards", root).innerHTML = resultGrid([
      ["Flutter ARGB", `0x${argb}`],
      ["Android", `#${argb}`],
      ["RGB", `${rgb.r}, ${rgb.g}, ${rgb.b}`],
      ["Alpha", `${alpha}%`]
    ]);
    setText("#fc-output", [
      `Flutter: const Color(0x${argb});`,
      `Dart ARGB int: 0x${argb}`,
      `Android XML: <color name="${name}">#${argb}</color>`,
      `Compose: Color(0x${argb})`,
      `SwiftUI: Color(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, opacity: ${(alpha / 100).toFixed(2)})`,
      `UIKit: UIColor(red: ${(rgb.r / 255).toFixed(3)}, green: ${(rgb.g / 255).toFixed(3)}, blue: ${(rgb.b / 255).toFixed(3)}, alpha: ${(alpha / 100).toFixed(2)})`,
      `CSS: rgba(${rgb.r}, ${rgb.g}, ${rgb.b}, ${(alpha / 100).toFixed(2)})`
    ].join("\n"), root);
  };
  $("#fc-color", root).addEventListener("input", () => {
    $("#fc-hex", root).value = $("#fc-color", root).value.toUpperCase();
    run();
  });
  $all("#fc-hex,#fc-alpha,#fc-name", root).forEach((element) => element.addEventListener("input", run));
  run();
};

window.init_app_icon_sizes = (root) => {
  const sizes = [
    ["pwa", "PWA icon", "192x192, 512x512"],
    ["pwa", "PWA maskable", "512x512 with safe zone"],
    ["ios", "Apple touch", "180x180"],
    ["ios", "App Store", "1024x1024"],
    ["android", "Android launcher", "48, 72, 96, 144, 192"],
    ["android", "Play Store", "512x512"],
    ["all", "Favicons", "16x16, 32x32, 48x48"],
    ["all", "Safari pinned tab", "Monochrome SVG"]
  ];
  const run = () => {
    const platform = $("#ais-platform", root).value;
    const visible = sizes.filter(([group]) => platform === "all" || group === platform || group === "all");
    const base = Number($("#ais-base", root).value) || 1024;
    $("#ais-stats", root).innerHTML = statGrid([["Master", `${base}x${base}`], ["Exports", String(visible.length)], ["Safe zone", "80% center"]]);
    $("#ais-table", root).innerHTML = visible.map(([, label, value]) => `<div class="mini-table-row"><span>${escapeHtml(label)}</span><code>${escapeHtml(value)}</code></div>`).join("");
    setText("#ais-output", visible.map(([, label, value]) => `${label}: ${value}`).join("\n"), root);
  };
  $all("input,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

window.init_jsonl_validator = (root) => {
  const run = () => {
    const lines = $("#jsonl-input", root).value.split(/\r?\n/).filter((line) => line.trim());
    const errors = [];
    const schema = $("#jsonl-schema", root).value;
    lines.forEach((line, index) => {
      try {
        const parsed = JSON.parse(line);
        if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) errors.push(`Line ${index + 1}: record must be an object.`);
        if (schema === "prompt" && (!("prompt" in parsed) || !("completion" in parsed))) errors.push(`Line ${index + 1}: missing prompt or completion.`);
        if (schema === "messages" && !Array.isArray(parsed.messages)) errors.push(`Line ${index + 1}: missing messages array.`);
      } catch (error) {
        errors.push(`Line ${index + 1}: ${error.message}`);
      }
    });
    $("#jsonl-status", root).className = `status-line${errors.length ? " error" : ""}`;
    $("#jsonl-status", root).innerHTML = errors.length ? `<strong>${errors.length} issues</strong> Fix the listed records.` : `<strong>Valid</strong> ${lines.length} records passed.`;
    $("#jsonl-stats", root).innerHTML = statGrid([["Records", String(lines.length)], ["Issues", String(errors.length)], ["Size", formatBytes(new Blob([$("#jsonl-input", root).value]).size)]]);
    setText("#jsonl-output", errors.length ? errors.join("\n") : `${lines.length} valid JSONL records`, root);
  };
  $("#jsonl-sample", root).addEventListener("click", () => {
    flashAction($("#jsonl-sample", root));
    $("#jsonl-schema", root).value = "messages";
    $("#jsonl-input", root).value = '{"messages":[{"role":"system","content":"You are concise."},{"role":"user","content":"Summarize this."}]}\n{"messages":[{"role":"user","content":"Create test cases."}]}';
    run();
  });
  $all("textarea,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

window.init_token_estimator = (root) => {
  const run = () => {
    const text = $("#te-input", root).value;
    const chars = text.length;
    const words = wordsFromText(text).length;
    const divisor = Number($("#te-profile", root).value) || 4;
    const context = Number($("#te-context", root).value) || 8000;
    const tokens = Math.ceil(chars / divisor);
    const pct = Math.min(100, Math.round((tokens / context) * 100));
    $("#te-stats", root).innerHTML = statGrid([
      ["Characters", String(chars)],
      ["Words", String(words)],
      ["Rough tokens", String(tokens)],
      ["Context used", `${pct}%`]
    ]);
    $("#te-advice", root).textContent = tokens > context
      ? `This is roughly ${tokens - context} tokens over the selected context. Split it into sections.`
      : `Rough remaining context: ${Math.max(0, context - tokens)} tokens.`;
    setText("#te-output", [
      `Characters: ${chars}`,
      `Words: ${words}`,
      `Estimated tokens: ${tokens}`,
      `Selected context: ${context}`,
      `Approx pages: ${(words / 450).toFixed(1)}`
    ].join("\n"), root);
  };
  $all("textarea,select", root).forEach((element) => element.addEventListener("input", run));
  run();
};

document.addEventListener("DOMContentLoaded", () => {
  if ("scrollRestoration" in window.history) {
    window.history.scrollRestoration = "manual";
  }
  const preventWindowFileDrop = (event) => {
    event.preventDefault();
  };
  window.addEventListener("dragover", preventWindowFileDrop, false);
  window.addEventListener("drop", preventWindowFileDrop, false);
  initTheme();
  initInstallPrompt();
  $("#btn-back")?.addEventListener("click", () => {
    replaceWithHomeRoute();
  });
  window.addEventListener("hashchange", () => {
    const home = !window.location.hash || window.location.hash === "#" || window.location.hash === "#/";
    route();
    if (home) requestAnimationFrame(restoreHomePosition);
  });
  route();
  initServiceWorker();
});
