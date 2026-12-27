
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
  toast,
} from "./core.js?v=c0e03c4342";

// Set by scripts/stamp-versions.mjs from the tool files' contents (npm run stamp).
const STUDENT_TOOLS_VERSION = "64eda7b2d0";

const THEME_KEY = "pt-student-theme";
const RECENT_KEY = "pt-student-recent";
const HOME_SCROLL_KEY = "pt-student-home-scroll";
const HOME_RETURN_TOOL_KEY = "pt-student-home-return-tool";
const RECENT_MAX = 4;
const OFFLINE_READY_KEY = "pt-student-offline-ready";

const SafeStorage = createSafeStorage("localStorage");
const CATEGORIES = [
  { id: "grades", label: "Grades" },
  { id: "learn", label: "Study & Exams" },
  { id: "papers", label: "Reading & Writing" }
];

const ICONS = {
  cap: "M2 9l10-5 10 5-10 5z M6 11v5c3 3 9 3 12 0v-5 M22 9v6",
  percent: "M5 19 19 5 M9 7a2 2 0 1 1-4 0 2 2 0 0 1 4 0z M19 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0z",
  cards: "M3 8h13v12H3z M7 8V4h14v12h-5",
  calendar: "M4 6h16v14H4z M4 10h16 M8 3v4 M16 3v4 M8 15l2.5 2 5-4",
  clock: "M12 21a8 8 0 1 0 0-16 8 8 0 0 0 0 16z M12 9v4l3 2 M9 2h6",
  quote: "M5 6h5v6c0 3-2 5-4 6 M14 6h5v6c0 3-2 5-4 6 M5 12h5 M14 12h5",
  sound: "M4 9v6h4l5 4V5L8 9z M16 9c1.5 2 1.5 4 0 6 M19 6c3 4 3 8 0 12",
  page: "M6 3h12v18H6z M9 8h6 M9 12h6 M9 16h6"
};

const TOOLS = [
  { id: "gpa-calculator", name: "GPA Calculator", category: "grades", desc: "Work out your GPA, and what you need to reach the one you want", icon: ICONS.cap },
  { id: "grade-calculator", name: "Grade Calculator", category: "grades", desc: "See your grade in a class and what you need on the final exam", icon: ICONS.percent },
  { id: "flashcards", name: "Flashcards", category: "learn", desc: "Make cards and let the app pick the ones to review today", icon: ICONS.cards },
  { id: "study-planner", name: "Study Planner", category: "learn", desc: "Spread your topics over the days before each exam", icon: ICONS.calendar },
  { id: "exam-timer", name: "Exam Timer", category: "learn", desc: "Share your time between questions, and stay on pace", icon: ICONS.clock },
  { id: "citation-maker", name: "Citation Maker", category: "papers", desc: "Make references and in-text citations for books, articles and websites", icon: ICONS.quote },
  { id: "read-aloud", name: "Read Aloud", category: "papers", desc: "Listen to your notes with a voice on your own device", icon: ICONS.sound },
  { id: "paper-maker", name: "Printable Paper", category: "papers", desc: "Make lined, grid, dotted and Cornell note pages as a PDF", icon: ICONS.page }
];

let currentCategory = "all";
let currentQuery = "";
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
  setAppTitle("Pocket Student");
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
  const response = await fetch(`templates/${encodeURIComponent(id)}`, { cache: "force-cache" });
  if (!response.ok) throw new Error(`Template not found: ${id}`);
  const html = await response.text();
  templateCache.set(id, html);
  return html;
}

function loadToolModule(id) {
  return import(`./tools/${encodeURIComponent(id)}.js?v=${STUDENT_TOOLS_VERSION}`);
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
    console.error("[student] tool failed to load:", error);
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
