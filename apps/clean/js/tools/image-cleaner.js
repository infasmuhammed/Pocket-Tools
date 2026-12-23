import {
  $,
  $all,
  escapeHtml,
  formatBytes,
  registerToolCleanup,
  setStatus,
} from "../core.js?v=315b01ecce";
import { about, count, findingsHtml, personal, problem, readFile, takeFiles, watchFiles } from "../findings.js?v=eec9b488b9";
import { MetadataError, TYPES, clean, makeZip, scan } from "../metadata.js?v=589aa7ff28";

const AI_NOTE = "This removes the AI label data in the file, but a site may still label the picture, because some AI pictures carry an invisible watermark in the image itself, which this tool does not touch. If a site asks you to say a picture is AI-made, please do.";
const OWNER_NOTE = "This file names an author or copyright owner. If the picture is not yours, keep those details: removing them can be against the law.";

async function opens(blob) {
  try { (await createImageBitmap(blob)).close(); return true; } catch { return false; }
}

function cleanName(name, type) {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base || "picture"}-clean.${dot > 0 ? name.slice(dot + 1) : TYPES[type].ext}`;
}

function save(blob, name) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = name;
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 60000);
}

const init = (root) => {
  let alive = true;
  let busy = false;
  let entries = [];
  const status = $("#ic-status", root);
  const list = $("#ic-list", root);
  const [run, download, clear] = [$("#ic-clean", root), $("#ic-download", root), $("#ic-clear", root)];
  const options = $all("#ic-keep input", root);
  const keep = () => Object.fromEntries(options.map((option) => [option.value, option.checked]));

  const show = (entry) => {
    const { file, element, items, result } = entry;
    if (!items) {
      element.innerHTML = `<div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${formatBytes(file.size)}</p></div></div><p class="cl-problem">${escapeHtml(entry.error)}</p>`;
      return;
    }
    const before = personal(items);
    const notes = [];
    if (items.some((item) => item.group === "ai")) notes.push(AI_NOTE);
    if (items.some((item) => ["artist", "copyright"].includes(item.key)) && !(result ? result.kept.credit : keep().credit)) notes.push(OWNER_NOTE);
    let summary = before.length ? `${count(before.length, "hidden detail")} found. Nothing is removed yet.` : "No hidden details found.";
    if (entry.error) summary = entry.error;
    if (result) {
      const left = personal(result.items);
      const removed = before.filter((item) => !left.some((other) => other.label === item.label && other.value === item.value)).length;
      summary = `${removed ? `${count(removed, "hidden detail")} removed.` : "There was nothing to remove."} Checked again: ${left.length ? `${count(left.length, "detail")} kept because you asked.` : "none left."}`;
    }
    element.innerHTML = `
      <div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${about(entry.type, file.size)}${result ? ` → ${formatBytes(result.blob.size)}` : ""}</p></div>
        ${result ? '<button class="btn btn-secondary" type="button" data-save>Download</button>' : ""}</div>
      <p class="${entry.error ? "cl-problem" : "cl-summary"}">${escapeHtml(summary)}</p>
      ${notes.map((note) => `<p class="cl-note">${escapeHtml(note)}</p>`).join("")}
      ${items.length ? `<details><summary>${result ? "Before" : "What was found"} <small>${count(items.length, "detail")}</small></summary><div>${findingsHtml(items)}</div></details>` : ""}
      ${result?.items.length ? `<details><summary>After <small>${count(result.items.length, "detail")} kept</small></summary><div>${findingsHtml(result.items)}</div></details>` : ""}`;
    $("[data-save]", element)?.addEventListener("click", () => save(result.blob, result.name));
  };

  const refresh = (message = true) => {
    const good = entries.filter((entry) => entry.items);
    const done = good.filter((entry) => entry.result);
    run.disabled = busy || !good.length;
    clear.disabled = busy || !entries.length;
    download.disabled = busy || !done.length;
    download.textContent = done.length > 1 ? "Download all (ZIP)" : "Download";
    options.forEach((option) => { option.disabled = busy; });
    if (!message) return;
    const skipped = entries.length - good.length;
    const failed = good.filter((entry) => entry.error).length;
    const more = skipped ? ` ${count(skipped, "file")} could not be read.` : "";
    if (!entries.length) setStatus(status, "ok", "Add pictures.", "They are cleaned on this device and never uploaded.");
    else if (!good.length) setStatus(status, "error", "Could not read the file.", entries[0].error);
    else if (failed) setStatus(status, "error", `${count(failed, "picture")} could not be cleaned.`, "See the message next to it.");
    else if (done.length) setStatus(status, "ok", `${count(done.length, "picture")} cleaned and checked.`, `The picture quality is unchanged.${more}`);
    else {
      const found = good.reduce((total, entry) => total + personal(entry.items).length, 0);
      setStatus(status, found ? "warn" : "ok", found ? `${count(found, "hidden detail")} found` : "No hidden details found", `in ${count(good.length, "picture")}.${more}`);
    }
  };

  const add = async (files) => {
    if (busy) return;
    busy = true;
    refresh(false);
    setStatus(status, "ok", "Reading…");
    for (const file of files) {
      const entry = { file, element: document.createElement("article") };
      try {
        const { type, items } = await readFile(file);
        Object.assign(entry, { type, items });
      } catch (error) { entry.error = problem(error); }
      if (!alive) return;
      entry.element.className = "panel cl-file";
      entries.push(entry);
      show(entry);
      list.append(entry.element);
    }
    busy = false;
    refresh();
  };

  const cleanOne = async (entry, kept) => {
    const { bytes } = await readFile(entry.file);
    const cleaned = await clean(bytes, kept);
    const { mime } = TYPES[cleaned.type];
    const blob = new Blob([cleaned.bytes], { type: mime });
    // Look again at what was made, instead of trusting that it worked.
    const { items } = await scan(new Uint8Array(await blob.arrayBuffer()));
    const allowed = (item) => (kept.credit && ["artist", "copyright"].includes(item.key)) || (kept.taken && item.key === "taken");
    if (personal(items).some((item) => !allowed(item))) throw new MetadataError("Some details could not be removed, so no cleaned file was made. Please report this.");
    if (await opens(new Blob([bytes], { type: mime })) && !(await opens(blob))) throw new MetadataError("The cleaned picture did not open, so it was thrown away. Please report this.");
    return { blob, items, kept, name: cleanName(entry.file.name, cleaned.type) };
  };

  const stopWatching = watchFiles($("#ic-drop", root), $("#ic-upload", root), add);
  registerToolCleanup(() => { alive = false; stopWatching(); });

  run.addEventListener("click", async () => {
    busy = true;
    refresh(false);
    const kept = keep();
    const good = entries.filter((entry) => entry.items);
    for (const [index, entry] of good.entries()) {
      setStatus(status, "ok", "Cleaning…", `${index + 1} of ${good.length}`);
      entry.error = "";
      entry.result = null;
      try { entry.result = await cleanOne(entry, kept); } catch (error) { entry.error = problem(error); }
      if (!alive) return;
      show(entry);
    }
    busy = false;
    refresh();
  });

  download.addEventListener("click", async () => {
    const results = entries.map((entry) => entry.result).filter(Boolean);
    if (results.length === 1) { save(results[0].blob, results[0].name); return; }
    const used = new Set();
    const files = [];
    for (const { blob, name } of results) {
      const dot = name.lastIndexOf(".");
      let unique = name;
      for (let n = 2; used.has(unique.toLowerCase()); n += 1) unique = `${name.slice(0, dot)}-${n}${name.slice(dot)}`;
      used.add(unique.toLowerCase());
      files.push({ name: unique, bytes: new Uint8Array(await blob.arrayBuffer()) });
    }
    save(makeZip(files), "clean-pictures.zip");
  });

  clear.addEventListener("click", () => { entries = []; list.replaceChildren(); refresh(); });
  // A different choice means the cleaned files no longer match it.
  options.forEach((option) => option.addEventListener("change", () => {
    entries.forEach((entry) => { if (entry.items) { entry.result = null; entry.error = ""; show(entry); } });
    refresh();
  }));

  refresh();
  const passed = takeFiles();
  if (passed.length) add(passed);
};

export default init;
