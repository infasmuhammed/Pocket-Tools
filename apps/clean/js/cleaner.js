// The screen shared by the cleaners for pictures, PDFs, Office files, and video
// and sound: add files, see what is hidden, clean, check again, download.
//
// Each tool passes: id (prefix of its element ids), thing and things (what it
// calls a file), done (said after cleaning), zip (name for several files),
// scan and clean, notes(items, kept), allowed(item, kept, choice): what may
// still be in a cleaned file, and check(before, after): an extra test. With
// read: { whole: false, maxMb }, scan and clean work on files instead of bytes.
import { $, $all, escapeHtml, formatBytes, registerToolCleanup, setStatus } from "./core.js?v=315b01ecce";
import { about, count, findingsHtml, personal, problem, readFile, takeFiles, watchFiles } from "./findings.js?v=63c8f5d051";
import { MetadataError, TYPES, makeZip } from "./metadata.js?v=2834444a90";

const AI_NOTE = "This removes the AI label data in the file. If a person or a site asks whether AI was used, please say so.";
const OWNER_NOTE = "This file has a copyright notice in its details. If the file is not yours, do not remove it: that can be against the law.";

// The cleaners for documents, video and sound keep and explain the same things.
export const documentNotes = (items) => [
  ...(items.some((item) => item.group === "ai") ? [AI_NOTE] : []),
  ...(items.some((item) => item.key === "copyright") ? [OWNER_NOTE] : []),
];
export const documentAllowed = (item, kept, choice) => (kept.title && item.key === "title") || (kept.credit && item.key === "artist")
  || (item.group === "notes" && choice[item.key?.replace("inner-", "")] !== "remove");

function cleanName(name, type) {
  const dot = name.lastIndexOf(".");
  const base = dot > 0 ? name.slice(0, dot) : name;
  return `${base || "file"}-clean.${dot > 0 ? name.slice(dot + 1) : TYPES[type].ext}`;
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

export const cleaner = (tool) => (root) => {
  let alive = true;
  let busy = false;
  let entries = [];
  const status = $(`#${tool.id}-status`, root);
  const list = $(`#${tool.id}-list`, root);
  const [run, download, clear] = [$(`#${tool.id}-clean`, root), $(`#${tool.id}-download`, root), $(`#${tool.id}-clear`, root)];
  const options = $all(`#${tool.id}-keep input`, root);
  const keep = () => Object.fromEntries(options.map((option) => [option.value, option.checked]));
  // Questions about things people wrote on purpose, such as comments. They are
  // only asked when a file has them, and nothing is cleaned before the answer.
  const ask = $(`#${tool.id}-ask`, root);
  const questions = ask ? $all("[data-ask]", ask) : [];
  const answers = ask ? $all("input", ask) : [];
  const choice = () => Object.fromEntries(questions.map((question) => [question.dataset.ask, $("input:checked", question)?.value]));
  const unanswered = () => questions.find((question) => !question.hidden && !$("input:checked", question));
  const ready = () => entries.filter((entry) => entry.items && !entry.blocked);

  const show = (entry) => {
    const { file, element, items, result } = entry;
    if (!items) {
      element.innerHTML = `<div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${formatBytes(file.size)}</p></div></div><p class="cl-problem">${escapeHtml(entry.error)}</p>`;
      return;
    }
    const before = personal(items);
    const notes = [];
    if (!entry.blocked) notes.push(...tool.notes(items, result ? result.kept : keep()));
    let summary = before.length ? `${count(before.length, "hidden detail")} found. Nothing is removed yet.` : "No hidden details found.";
    if (entry.blocked || entry.error) summary = entry.blocked || entry.error;
    if (result) {
      const left = personal(result.items);
      const removed = before.filter((item) => !left.some((other) => other.label === item.label && other.value === item.value)).length;
      summary = `${removed ? `${count(removed, "hidden detail")} removed.` : "There was nothing to remove."} Checked again: ${left.length ? `${count(left.length, "detail")} kept because you asked.` : "none left."}`;
      const check = result.items.filter((item) => item.group === "review").length;
      if (check) summary += ` ${count(check, "thing")} to check yourself, listed under After.`;
    }
    element.innerHTML = `
      <div class="panel-title"><div><h3>${escapeHtml(file.name)}</h3><p>${about(entry.type, file.size)}${result ? ` → ${formatBytes(result.blob.size)}` : ""}</p></div>
        ${result ? '<button class="btn btn-secondary" type="button" data-save>Download</button>' : ""}</div>
      <p class="${entry.blocked || entry.error ? "cl-problem" : "cl-summary"}">${escapeHtml(summary)}</p>
      ${notes.map((note) => `<p class="cl-note">${escapeHtml(note)}</p>`).join("")}
      ${items.length ? `<details><summary>${result ? "Before" : "What was found"} <small>${count(items.length, "detail")}</small></summary><div>${findingsHtml(items)}</div></details>` : ""}
      ${result?.items.length ? `<details><summary>After <small>${count(result.items.length, "detail")}</small></summary><div>${findingsHtml(result.items)}</div></details>` : ""}`;
    $("[data-save]", element)?.addEventListener("click", () => save(result.blob, result.name));
  };

  const refresh = (message = true) => {
    const good = ready();
    questions.forEach((question) => { question.hidden = !good.some((entry) => entry.ask?.[question.dataset.ask]); });
    if (ask) ask.hidden = questions.every((question) => question.hidden);
    const done = good.filter((entry) => entry.result);
    run.disabled = busy || !good.length;
    clear.disabled = busy || !entries.length;
    download.disabled = busy || !done.length;
    download.textContent = done.length > 1 ? "Download all (ZIP)" : "Download";
    [...options, ...answers].forEach((option) => { option.disabled = busy; });
    if (!message) return;
    const skipped = entries.length - good.length;
    const failed = good.filter((entry) => entry.error).length;
    const more = skipped ? ` ${count(skipped, "file")} could not be ${entries.some((entry) => entry.blocked) ? "cleaned" : "read"}.` : "";
    if (!entries.length) setStatus(status, "ok", `Add ${tool.things}.`, "They are cleaned on this device and never uploaded.");
    else if (!good.length) setStatus(status, "error", entries[0].blocked ? "This file was left alone." : "Could not read the file.", entries[0].blocked || entries[0].error);
    else if (failed) setStatus(status, "error", `${count(failed, tool.thing)} could not be cleaned.`, "See the message next to it.");
    else if (done.length) setStatus(status, "ok", `${count(done.length, tool.thing)} cleaned and checked.`, `${tool.done}${more}`);
    else {
      const found = good.reduce((total, entry) => total + personal(entry.items).length, 0);
      setStatus(status, found ? "warn" : "ok", found ? `${count(found, "hidden detail")} found` : "No hidden details found", `in ${count(good.length, tool.thing)}.${more}${unanswered() ? " Answer the question above, then choose Remove all." : ""}`);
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
        const { type, items, ask: asks, blocked } = await readFile(file, tool.scan, tool.read);
        Object.assign(entry, { type, items, ask: asks, blocked });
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

  const cleanOne = async (entry, kept, chosen) => {
    const { bytes } = await readFile(entry.file, tool.scan, tool.read);
    const cleaned = await tool.clean(bytes, kept, chosen);
    const { mime } = TYPES[cleaned.type];
    const blob = new Blob([cleaned.blob || cleaned.bytes], { type: mime });
    // Look again at what was made, instead of trusting that it worked.
    const { items } = await tool.scan(cleaned.blob ? blob : new Uint8Array(await blob.arrayBuffer()));
    if (personal(items).some((item) => !tool.allowed(item, kept, chosen))) throw new MetadataError("Some details could not be removed, so no cleaned file was made. Please report this.");
    await tool.check?.(new Blob([bytes], { type: mime }), blob);
    return { blob, items, kept, name: cleanName(entry.file.name, cleaned.type) };
  };

  const stopWatching = watchFiles($(`#${tool.id}-drop`, root), $(`#${tool.id}-upload`, root), add);
  registerToolCleanup(() => { alive = false; stopWatching(); });

  run.addEventListener("click", async () => {
    const question = unanswered();
    if (question) {
      setStatus(status, "warn", "One answer is needed first.", "Choose what to do, then choose Remove all again.");
      $("input", question).focus();
      question.scrollIntoView({ block: "center" });
      return;
    }
    busy = true;
    refresh(false);
    const kept = keep();
    const chosen = choice();
    const good = ready();
    for (const [index, entry] of good.entries()) {
      setStatus(status, "ok", "Cleaning…", `${index + 1} of ${good.length}`);
      entry.error = "";
      entry.result = null;
      try { entry.result = await cleanOne(entry, kept, chosen); } catch (error) { entry.error = problem(error); }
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
      files.push({ name: unique, blob });
    }
    download.disabled = true;
    try { save(await makeZip(files), tool.zip); } catch (error) { if (alive) setStatus(status, "error", "The ZIP could not be made.", problem(error)); }
    download.disabled = false;
  });

  clear.addEventListener("click", () => { entries = []; answers.forEach((answer) => { answer.checked = false; }); list.replaceChildren(); refresh(); });
  // A different choice means the cleaned files no longer match it.
  [...options, ...answers].forEach((option) => option.addEventListener("change", () => {
    entries.forEach((entry) => { if (entry.items) { entry.result = null; entry.error = ""; show(entry); } });
    refresh();
  }));

  refresh();
  const passed = takeFiles();
  if (passed.length) add(passed);
};
