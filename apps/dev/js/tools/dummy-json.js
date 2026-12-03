import {
  $,
  $all,
  debounce,
  flashAction,
  formatBytes,
  output,
  randomChoice,
  setText,
  statGrid,
  uuidv4,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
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

export default init;
