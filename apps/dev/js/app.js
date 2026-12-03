
import {
  $,
  $all,
  bindCopy,
  cleanupCurrentTool,
  createSafeStorage,
  currentTheme,
  escapeHtml,
  installErrorSafetyNet,
  SafeSessionStorage,
  showManualCopy,
  toast,
} from "./core.js?v=347ad4c8fe";

// Set by scripts/stamp-versions.mjs from the tool files' contents (npm run stamp).
const DEV_TOOLS_VERSION = "0fb6024c3b";

const THEME_KEY = "pt-dev-theme";
const RECENT_KEY = "pt-dev-recent";
const HOME_SCROLL_KEY = "pt-dev-home-scroll";
const HOME_RETURN_TOOL_KEY = "pt-dev-home-return-tool";
const RECENT_MAX = 4;
const OFFLINE_READY_KEY = "pt-dev-offline-ready";

const SafeStorage = createSafeStorage("localStorage");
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

function iconPath(path) {
  return `<svg class="icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${path}"/></svg>`;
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

function applyTheme(theme) {
  if (theme === "light" || theme === "dark") {
    document.documentElement.setAttribute("data-theme", theme);
  } else {
    document.documentElement.removeAttribute("data-theme");
  }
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
    if (previousUrl.split("?")[0] !== ownWorkerUrl) {
      // First time this app's own worker takes over: everything is now saved.
      if (activeWorkerUrl.split("?")[0] === ownWorkerUrl && !SafeStorage.getItem(OFFLINE_READY_KEY)) {
        SafeStorage.setItem(OFFLINE_READY_KEY, "1");
        toast("Ready to work offline.");
      }
      return;
    }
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
  renderToken += 1;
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

function loadToolModule(id) {
  return import(`./tools/${encodeURIComponent(id)}.js?v=${DEV_TOOLS_VERSION}`);
}

// Incremented on every navigation, so a slow tool load that finishes after the
// user has already moved on does not overwrite the newer view.
let renderToken = 0;

async function renderTool(tool) {
  const token = ++renderToken;
  cleanupCurrentTool();
  $("#view-home")?.classList.add("hidden");
  $("#view-tool")?.classList.remove("hidden");
  $("#btn-back")?.classList.remove("hidden");
  setAppTitle(tool.name);
  const container = $("#tool-container");
  if (!container) return;
  container.dataset.category = tool.category;
  container.innerHTML = `
    <div class="ui-tool ui-loader" role="status">
      <div class="ui-loader-dots" aria-hidden="true"><span></span><span></span><span></span></div>
      <p>Opening ${escapeHtml(tool.name)}…</p>
    </div>
  `;
  instantScrollTo(0);
  try {
    const [html, toolModule] = await Promise.all([loadToolTemplate(tool.id), loadToolModule(tool.id)]);
    if (token !== renderToken) return;
    container.innerHTML = html;
    bindCopy(container);
    toolModule.default(container);
    instantScrollTo(0);
  } catch (error) {
    if (token !== renderToken) return;
    console.error("[dev] tool failed to load:", error);
    const why = navigator.onLine
      ? "Something interrupted the download. Try again. If it keeps happening, reload the page."
      : "You're offline and this tool isn't saved on this device yet. Connect once and it will work offline after that.";
    container.innerHTML = `
      <div class="ui-tool ui-load-error" role="alert">
        <div class="ui-load-error-mark" aria-hidden="true">!</div>
        <h2>${escapeHtml(tool.name)} didn't open</h2>
        <p>${why}</p>
        <div class="ui-load-error-actions">
          <button type="button" class="btn" data-load-retry>Try again</button>
          <button type="button" class="btn btn-secondary" data-load-home>All tools</button>
        </div>
      </div>
    `;
    // A failed import() stays failed for the page's lifetime, so retry reloads.
    $("[data-load-retry]", container)?.addEventListener("click", () => window.location.reload());
    $("[data-load-home]", container)?.addEventListener("click", () => replaceWithHomeRoute());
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

function setHtml(selector, value, root = document) {
  const element = $(selector, root);
  if (element) element.innerHTML = value;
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

installErrorSafetyNet();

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
  // Number fields: a value outside the field's min/max is pulled back to the
  // limit, and the user is told, instead of being changed silently.
  $("#tool-container")?.addEventListener("change", (event) => {
    const input = event.target;
    if (!(input instanceof HTMLInputElement) || input.type !== "number" || input.value === "") return;
    const value = Number(input.value);
    const min = input.min === "" ? -Infinity : Number(input.min);
    const max = input.max === "" ? Infinity : Number(input.max);
    if (!Number.isFinite(value) || (value >= min && value <= max)) return;
    const limit = value < min ? min : max;
    input.value = String(limit);
    const label = input.labels?.[0]?.textContent.trim() || "This value";
    toast(`${label}: ${value < min ? "the minimum" : "the most allowed"} is ${limit}, so ${limit} is used.`, "error");
    input.dispatchEvent(new Event("input", { bubbles: true }));
  }, true);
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
