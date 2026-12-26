import {
  $,
  $all,
  copyText,
  escapeAttr,
  escapeHtml,
  registerToolCleanup,
  setText,
  toast,
} from "../core.js?v=d83e5116c1";

const FIELDS = ["url", "title", "description", "site", "image", "alt", "type", "socialTitle", "socialDescription"];
const DESCRIPTION_LENGTH = 160; // about what fits in two lines on a computer
const TITLE_WIDTH = 600; // pixels, about what fits on one line on a computer
const oneLine = (value) => String(value || "").replace(/\s+/g, " ").trim();
const isFull = (value) => { try { return /^https?:\/\//i.test(value) && Boolean(new URL(value).host); } catch { return false; } };

// size: { width, height } of the chosen picture, when it is known.
export function buildTags(data, size = null) {
  const d = Object.fromEntries(FIELDS.map((name) => [name, oneLine(data[name])]));
  const title = d.socialTitle || d.title;
  const description = d.socialDescription || d.description;
  const meta = (kind, name, content) => content ? `<meta ${kind}="${name}" content="${escapeAttr(content)}">` : "";
  const groups = [[
    d.title && `<title>${escapeHtml(d.title)}</title>`,
    meta("name", "description", d.description),
    d.url && `<link rel="canonical" href="${escapeAttr(d.url)}">`,
  ], [
    meta("property", "og:type", d.type || "website"),
    meta("property", "og:title", title),
    meta("property", "og:description", description),
    meta("property", "og:url", d.url),
    meta("property", "og:site_name", d.site),
    meta("property", "og:image", d.image),
    ...(d.image && size ? [meta("property", "og:image:width", String(size.width)), meta("property", "og:image:height", String(size.height))] : []),
    d.image && meta("property", "og:image:alt", d.alt),
  ], [
    meta("name", "twitter:card", d.image ? "summary_large_image" : "summary"),
  ]];
  return groups.map((group) => group.filter(Boolean).join("\n")).filter(Boolean).join("\n\n");
}

// picture: { width, height, bytes } or null. titleWidth: pixels, 0 when unknown.
export function checkPage(data, picture = null, titleWidth = 0) {
  const d = Object.fromEntries(FIELDS.map((name) => [name, oneLine(data[name])]));
  const out = [];
  if (!d.title) out.push("Add a title. It is the line people select.");
  else if (titleWidth > TITLE_WIDTH) out.push("The title may be cut off on Google. Put the important words first.");
  if (!d.description) out.push("Add a description. Without one, Google picks text from the page.");
  else if ([...d.description].length > DESCRIPTION_LENGTH) out.push(`The description is ${[...d.description].length} characters. Google often cuts it at about ${DESCRIPTION_LENGTH}.`);
  if (!d.url) out.push("Add the page address, so shares of the same page are counted together.");
  else if (!isFull(d.url)) out.push("The page address must be complete, starting with https://.");
  if (!d.image) out.push("Add a picture address. Links with a picture stand out more.");
  else if (!isFull(d.image)) out.push("The picture address must be complete, starting with https://. Apps cannot find a short one like /picture.jpg.");
  if (picture) {
    const { width, height, bytes } = picture;
    if (width < 200 || height < 200) out.push(`The picture is ${width} x ${height}. Facebook needs at least 200 x 200.`);
    else if (width < 600 || height < 315) out.push(`The picture is ${width} x ${height}. Under 600 x 315, Facebook shows it small.`);
    else if (width < 1200 || height < 600) out.push(`The picture is ${width} x ${height}. 1200 x 630 or larger looks sharper.`);
    if (Math.abs(width / height - 1.91) > 0.15) out.push("The picture's shape is not close to 1.91 to 1, so the edges may be cut off.");
    if (bytes > 8 * 1024 * 1024) out.push("The picture is over 8 MB, which is Facebook's limit.");
  }
  return out;
}

// Reads the tags from a page's HTML. DOMParser does not run scripts or load anything.
export function readTags(html) {
  const doc = new DOMParser().parseFromString(html, "text/html");
  const meta = (...names) => {
    for (const name of names) {
      const tag = [...doc.querySelectorAll("meta")].find((node) => [node.getAttribute("property"), node.getAttribute("name")].some((value) => value?.trim().toLowerCase() === name) && node.getAttribute("content")?.trim());
      if (tag) return oneLine(tag.getAttribute("content"));
    }
    return "";
  };
  const title = oneLine(doc.querySelector("head > title, title")?.textContent);
  const description = meta("description");
  const socialTitle = meta("og:title", "twitter:title");
  const socialDescription = meta("og:description", "twitter:description");
  return {
    url: oneLine(doc.querySelector('link[rel~="canonical" i]')?.getAttribute("href")) || meta("og:url"),
    title: title || socialTitle,
    description: description || socialDescription,
    site: meta("og:site_name"),
    image: meta("og:image", "og:image:url", "og:image:secure_url", "twitter:image", "twitter:image:src"),
    alt: meta("og:image:alt", "twitter:image:alt"),
    type: meta("og:type").toLowerCase() === "article" ? "article" : "website",
    socialTitle: title && socialTitle !== title ? socialTitle : "",
    socialDescription: description && socialDescription !== description ? socialDescription : "",
  };
}

// Shortens to what fits, at a space when there is one.
export function cutText(text, fits) {
  if (fits(text)) return text;
  const letters = [...text];
  let low = 0;
  let high = letters.length;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(`${letters.slice(0, middle).join("")} ...`)) low = middle; else high = middle - 1;
  }
  const short = letters.slice(0, low).join("");
  const space = short.lastIndexOf(" ");
  return `${(space > short.length * 0.6 ? short.slice(0, space) : short).trim()} ...`;
}

const init = (root) => {
  const field = (name) => $(`#sp-${name}`, root);
  const read = () => Object.fromEntries(FIELDS.map((name) => [name, field(name).value]));
  const canvas = document.createElement("canvas").getContext("2d");
  const titleWidth = (text) => { if (!canvas) return 0; canvas.font = "20px Arial, sans-serif"; return canvas.measureText(text).width; };
  let picture = null;

  const run = () => {
    const data = read();
    const title = oneLine(data.title) || "Your page title";
    const description = oneLine(data.description) || "Your description shows here.";
    let host = "example.com";
    let trail = "https://example.com";
    if (isFull(data.url.trim())) {
      const url = new URL(data.url.trim());
      host = url.host.replace(/^www\./, "");
      let path = url.pathname;
      try { path = decodeURIComponent(path); } catch {}
      trail = [url.origin, ...path.split("/").filter(Boolean)].join(" › ");
    }
    const values = {
      site: oneLine(data.site) || host,
      trail,
      "google-title": cutText(title, (text) => titleWidth(text) <= TITLE_WIDTH),
      "google-description": cutText(description, (text) => [...text].length <= DESCRIPTION_LENGTH),
      title: cutText(oneLine(data.socialTitle) || title, (text) => [...text].length <= 90),
      description: cutText(oneLine(data.socialDescription) || description, (text) => [...text].length <= 110),
      host,
      from: `From ${host}`,
    };
    $all("[data-show]", root).forEach((element) => { element.textContent = values[element.dataset.show]; });
    setText("#sp-output", buildTags(data, picture), root);
    $("#sp-checks", root).replaceChildren(...checkPage(data, picture, titleWidth(oneLine(data.title))).map((message) => {
      const item = document.createElement("li");
      item.textContent = message;
      return item;
    }));
    setText("#sp-status", $("#sp-checks", root).children.length ? "To improve:" : "All the important tags are there.", root);
  };

  const showPicture = (url) => {
    $all(".seo-picture", root).forEach((box) => {
      box.querySelector("img")?.remove();
      box.querySelector("span").hidden = Boolean(url);
      if (!url) return;
      const image = document.createElement("img");
      image.src = url;
      image.alt = "";
      box.append(image);
    });
  };

  let pictureUrl = "";
  const removePicture = () => {
    if (pictureUrl) URL.revokeObjectURL(pictureUrl);
    pictureUrl = "";
    picture = null;
    showPicture("");
    $("#sp-picture-clear", root).hidden = true;
  };
  $("#sp-picture", root).addEventListener("change", async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    const url = URL.createObjectURL(file);
    const image = new Image();
    try {
      image.src = url;
      await image.decode();
      if (!image.naturalWidth) throw new Error("no size");
    } catch {
      URL.revokeObjectURL(url);
      toast("This picture could not be opened. Try a JPG or PNG.", "error");
      return;
    }
    if (!root.isConnected) { URL.revokeObjectURL(url); return; }
    removePicture();
    pictureUrl = url;
    picture = { width: image.naturalWidth, height: image.naturalHeight, bytes: file.size };
    showPicture(url);
    $("#sp-picture-clear", root).hidden = false;
    run();
  });
  $("#sp-picture-clear", root).addEventListener("click", () => { removePicture(); run(); });

  FIELDS.forEach((name) => field(name).addEventListener("input", run));
  $("#sp-read", root).addEventListener("click", () => {
    const html = $("#sp-html", root).value;
    if (!html.trim()) { toast("Paste the page's code first.", "error"); return; }
    const tags = readTags(html);
    if (!FIELDS.some((name) => name !== "type" && tags[name])) { toast("No title or tags were found in this code.", "error"); return; }
    FIELDS.forEach((name) => { field(name).value = tags[name]; });
    if (tags.socialTitle || tags.socialDescription) $("#sp-more", root).open = true;
    run();
    toast("Tags filled in from the code");
  });
  $("#sp-copy", root).addEventListener("click", () => {
    if (!FIELDS.some((name) => name !== "type" && field(name).value.trim())) { toast("Fill in the page details first.", "error"); return; }
    copyText($("#sp-output", root).textContent, $("#sp-output", root), "Tags copied");
  });
  run();
  registerToolCleanup(() => { if (pictureUrl) URL.revokeObjectURL(pictureUrl); });
};

export default init;
