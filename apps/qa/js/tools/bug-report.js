import {
  $,
  $all,
  copyText,
  createSafeStorage,
  debounce,
  downloadTextFile,
  setText,
  toast,
} from "../core.js?v=2c1b3a4886";

const DRAFT_KEY = "pt-qa-bug-report";
const FIELDS = ["title", "severity", "frequency", "build", "url", "before", "steps", "expected", "actual", "notes"];

export function detectEnvironment(nav = navigator, win = window) {
  const ua = nav.userAgent || "";
  const isIpad = /Macintosh/.test(ua) && nav.maxTouchPoints > 1;
  const os = /Android/.test(ua) ? "Android"
    : isIpad || /iPhone|iPad|iPod/.test(ua) ? "iOS / iPadOS"
      : /Windows/.test(ua) ? "Windows"
        : /Mac OS X/.test(ua) ? "macOS"
          : /CrOS/.test(ua) ? "ChromeOS"
            : /Linux/.test(ua) ? "Linux" : "Unknown";
  const names = { Edg: "Edge", EdgA: "Edge", EdgiOS: "Edge", OPR: "Opera", SamsungBrowser: "Samsung Internet", FxiOS: "Firefox", CriOS: "Chrome", Version: "Safari" };
  const match = /(EdgA|EdgiOS|Edg|OPR|SamsungBrowser|Firefox|FxiOS|CriOS)\/([\d.]+)/.exec(ua) || /(Chrome)\/([\d.]+)/.exec(ua) || /(Version)\/([\d.]+)/.exec(ua);
  let timezone = "";
  try { timezone = Intl.DateTimeFormat().resolvedOptions().timeZone || ""; } catch {}
  return [
    ["Browser", match ? `${names[match[1]] || match[1]} ${match[2]}` : "Unknown"],
    ["Operating system", os],
    ["Screen", `${win.screen.width} x ${win.screen.height} at ${Number((win.devicePixelRatio || 1).toFixed(2))}x`],
    ["Window", `${win.innerWidth} x ${win.innerHeight}`],
    ["Language", nav.language || "Unknown"],
    ["Time zone", timezone || "Unknown"],
  ];
}

const lines = (value) => String(value || "").split("\n").map((line) => line.trim()).filter(Boolean);
// "1. Open the page" → "Open the page": the numbers are added back by the format.
const stepLines = (value) => lines(value).map((line) => line.replace(/^(\d+[.)]|[-*•])\s+/, ""));

export function buildReport(data, environment, format = "markdown") {
  const heading = (text) => format === "jira" ? `h3. ${text}` : format === "plain" ? text.toUpperCase() : `### ${text}`;
  const bullet = (label, value) => format === "jira" ? `* *${label}:* ${value}` : format === "plain" ? `- ${label}: ${value}` : `- **${label}:** ${value}`;
  const out = [];
  const section = (title, body) => { if (body) out.push(heading(title), body, ""); };
  const title = data.title.trim() || "Untitled bug";
  out.push(format === "jira" ? `h2. ${title}` : format === "plain" ? title : `## ${title}`, "");
  out.push([
    data.severity && bullet("Severity", data.severity),
    data.frequency && bullet("How often", data.frequency),
    data.build.trim() && bullet("Version or build", data.build.trim()),
    data.url.trim() && bullet("Page or screen", data.url.trim()),
  ].filter(Boolean).join("\n"), "");
  section("Before you start", lines(data.before).join("\n"));
  section("Steps to reproduce", stepLines(data.steps).map((step, i) => format === "jira" ? `# ${step}` : `${i + 1}. ${step}`).join("\n"));
  section("Expected result", data.expected.trim());
  section("Actual result", data.actual.trim());
  section("Environment", environment.map(([label, value]) => bullet(label, value)).join("\n"));
  section("Notes", data.notes.trim());
  return `${out.join("\n").replace(/\n{3,}/g, "\n\n").trim()}\n`;
}

const init = (root) => {
  const storage = createSafeStorage("localStorage");
  const field = (name) => $(`#br-${name}`, root);
  try {
    const draft = JSON.parse(storage.getItem(DRAFT_KEY) || "{}");
    FIELDS.forEach((name) => { if (typeof draft[name] === "string") field(name).value = draft[name]; });
  } catch {}

  const read = () => Object.fromEntries(FIELDS.map((name) => [name, field(name).value]));
  const report = () => buildReport(read(), $("#br-env", root).checked ? detectEnvironment() : [], $("#br-format", root).value);
  const run = () => {
    setText("#br-output", report(), root);
    const missing = [["title", "a title"], ["steps", "steps"], ["expected", "the expected result"], ["actual", "the actual result"]]
      .filter(([name]) => !field(name).value.trim()).map(([, label]) => label);
    setText("#br-status", missing.length ? `Still to add: ${missing.join(", ")}.` : "All the key parts are filled in.", root);
  };
  const save = debounce(() => storage.setItem(DRAFT_KEY, JSON.stringify(read())), 300);

  $all("input,select,textarea", root).forEach((element) => element.addEventListener("input", () => { run(); save(); }));
  $("#br-copy", root).addEventListener("click", () => copyText(report(), $("#br-output", root), "Bug report copied"));
  $("#br-download", root).addEventListener("click", () => {
    const slug = field("title").value.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 60);
    const markdown = $("#br-format", root).value === "markdown";
    downloadTextFile(`${slug || "bug-report"}.${markdown ? "md" : "txt"}`, report(), markdown ? "text/markdown" : "text/plain");
  });
  $("#br-clear", root).addEventListener("click", () => {
    if (!window.confirm("Clear this bug report?")) return;
    FIELDS.forEach((name) => {
      const element = field(name);
      if (element.tagName === "SELECT") element.selectedIndex = [...element.options].findIndex((option) => option.defaultSelected) || 0;
      else element.value = "";
      if (element.tagName === "SELECT" && element.selectedIndex < 0) element.selectedIndex = 0;
    });
    save();
    run();
    toast("Report cleared");
  });
  run();
};

export default init;
