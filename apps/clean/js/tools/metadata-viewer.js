import {
  $,
  copyText,
  escapeHtml,
  formatBytes,
  registerToolCleanup,
  setStatus,
} from "../core.js?v=315b01ecce";
import { about, count, findingsHtml, findingsText, passFiles, personal, problem, readFile, watchFiles } from "../findings.js?v=eec9b488b9";

const init = (root) => {
  let alive = true;
  let entries = [];
  const status = $("#mv-status", root);
  const list = $("#mv-list", root);
  const [remove, clear] = [$("#mv-remove", root), $("#mv-clear", root)];

  const show = (entry) => {
    const { file, element } = entry;
    if (entry.error) {
      element.innerHTML = `<div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${formatBytes(file.size)}</p></div></div><p class="cl-problem">${escapeHtml(entry.error)}</p>`;
      return;
    }
    const found = personal(entry.items).length;
    element.innerHTML = `
      <div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${about(entry.type, file.size)} · ${found ? `${count(found, "hidden detail")}` : "no hidden details found"}</p></div>
        <button class="btn btn-secondary" type="button" ${entry.items.length ? "" : "disabled"}>Copy list</button></div>
      ${findingsHtml(entry.items)}`;
    $("button", element).addEventListener("click", () => copyText(findingsText(file.name, entry.items)));
  };

  const refresh = () => {
    const good = entries.filter((entry) => entry.items);
    const found = good.reduce((total, entry) => total + personal(entry.items).length, 0);
    remove.disabled = !found;
    clear.disabled = !entries.length;
    if (!entries.length) setStatus(status, "ok", "Add a picture.", "It is read on this device and never uploaded.");
    else if (!good.length) setStatus(status, "error", "Could not read the file.", entries[0].error || "");
    else setStatus(status, found ? "warn" : "ok", found ? `${count(found, "hidden detail")} found` : "No hidden details found", `in ${count(good.length, "picture")}.${entries.length > good.length ? ` ${count(entries.length - good.length, "file")} could not be read.` : ""}`);
  };

  const add = async (files) => {
    const batch = files.map((file) => ({ file, element: document.createElement("article") }));
    setStatus(status, "ok", "Reading…");
    for (const entry of batch) {
      try {
        const { type, items } = await readFile(entry.file);
        Object.assign(entry, { type, items });
      } catch (error) { entry.error = problem(error); }
      if (!alive) return;
      entry.element.className = "panel cl-file";
      show(entry);
      list.append(entry.element);
      entries.push(entry);
    }
    refresh();
  };

  const stopWatching = watchFiles($("#mv-drop", root), $("#mv-upload", root), add);
  registerToolCleanup(() => { alive = false; stopWatching(); });
  remove.addEventListener("click", () => {
    passFiles(entries.filter((entry) => entry.items).map((entry) => entry.file));
    window.location.hash = "#/tool/image-cleaner";
  });
  clear.addEventListener("click", () => { entries = []; list.replaceChildren(); refresh(); });
  refresh();
};

export default init;
