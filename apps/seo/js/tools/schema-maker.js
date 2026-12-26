import {
  $,
  copyText,
  escapeAttr,
  escapeHtml,
  setText,
  toast,
} from "../core.js?v=d83e5116c1";

const AVAILABILITY = [["InStock", "In stock"], ["OutOfStock", "Out of stock"], ["PreOrder", "Pre-order"], ["BackOrder", "Back order"], ["Discontinued", "Discontinued"]];
const DAYS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];

// need: "must" (required by Google) or "good" (recommended).
export const TYPES = {
  article: {
    note: "For blog posts and news. Google can use it to show a better title, picture and date.",
    fields: [
      { id: "kind", label: "Kind", options: [["Article", "Article"], ["BlogPosting", "Blog post"], ["NewsArticle", "News article"]] },
      { id: "headline", label: "Headline", need: "good" },
      { id: "image", label: "Picture addresses, one per line", lines: 2, need: "good", url: true },
      { id: "published", label: "Published", type: "date", need: "good" },
      { id: "modified", label: "Last changed", type: "date" },
      { id: "authorKind", label: "Written by", options: [["Person", "A person"], ["Organization", "An organization"]] },
      { id: "author", label: "Author name", need: "good" },
      { id: "authorUrl", label: "Author page address", need: "good", url: true },
    ],
  },
  product: {
    note: "For a page about one product. Google can show the price, stock and rating.",
    fields: [
      { id: "name", label: "Product name", need: "must" },
      { id: "description", label: "Description", lines: 2 },
      { id: "image", label: "Picture addresses, one per line", lines: 2, need: "good", url: true },
      { id: "brand", label: "Brand" },
      { id: "sku", label: "Product code (SKU)" },
      { id: "price", label: "Price, numbers only", placeholder: "19.99" },
      { id: "currency", label: "Currency code", placeholder: "USD" },
      { id: "availability", label: "Stock", options: [["", "Not set"], ...AVAILABILITY] },
      { id: "url", label: "Page address", url: true },
      { id: "rating", label: "Average rating, out of 5", placeholder: "4.6" },
      { id: "ratings", label: "Number of ratings", placeholder: "128" },
    ],
  },
  business: {
    note: "For a business people can visit. Google can show the address, hours and phone.",
    fields: [
      { id: "kind", label: "Kind", options: [["LocalBusiness", "Any local business"], ["Store", "Shop"], ["Restaurant", "Restaurant"], ["CafeOrCoffeeShop", "Café"], ["Hotel", "Hotel"], ["BeautySalon", "Beauty salon"], ["Dentist", "Dentist"], ["AutoRepair", "Car repair"], ["ProfessionalService", "Professional service"]] },
      { id: "name", label: "Business name", need: "must" },
      { id: "street", label: "Street address", need: "must" },
      { id: "city", label: "City", need: "must" },
      { id: "region", label: "State or region" },
      { id: "postal", label: "Postal code" },
      { id: "country", label: "Country code", placeholder: "US" },
      { id: "phone", label: "Phone with country code", placeholder: "+1 555 010 0199", need: "good" },
      { id: "url", label: "Website", need: "good", url: true },
      { id: "image", label: "Picture addresses, one per line", lines: 2, url: true },
      { id: "priceRange", label: "Price range", placeholder: "$$" },
      { id: "hours", label: "Opening hours, one line for each", lines: 3, placeholder: "Mon-Fri 09:00-17:00\nSat 10:00-14:00", need: "good" },
    ],
  },
  faq: {
    note: "Google stopped showing question-and-answer results in May 2026. This code is still valid and other services may read it, but do not expect it to change how your page looks on Google.",
    fields: [
      { id: "faq", label: "Question on one line, its answer below, then an empty line", lines: 10, placeholder: "Do you ship abroad?\nYes, to most countries.\n\nCan I return an item?\nYes, within 30 days.", need: "must" },
    ],
  },
};

const lines = (value) => String(value || "").split(/\r\n|\r|\n/).map((line) => line.trim()).filter(Boolean);
const isFull = (value) => { try { return /^https?:\/\//i.test(value) && Boolean(new URL(value).host); } catch { return false; } };

export function parseFaq(text) {
  return String(text || "").replace(/\r\n?/g, "\n").split(/\n[ \t]*\n+/).map((block) => {
    const [question = "", ...answer] = lines(block);
    return { question, answer: answer.join("\n") };
  }).filter((item) => item.question);
}

// "Mon-Fri 09:00-17:00" → the days, opening and closing time. Null when it cannot be read.
export function parseHours(line) {
  const m = /^([a-z]+)(?:\s*(?:-|–|to)\s*([a-z]+))?\s*:?\s+(\d{1,2}):(\d\d)\s*(?:-|–|to)\s*(\d{1,2}):(\d\d)$/i.exec(line.trim());
  if (!m) return null;
  const day = (name) => name && name.length > 1 ? DAYS.findIndex((full) => full.toLowerCase().startsWith(name.toLowerCase().slice(0, 3)) && (name.length <= 5 || full.toLowerCase() === name.toLowerCase())) : -1;
  const [from, to] = [day(m[1]), m[2] ? day(m[2]) : day(m[1])];
  if (from < 0 || to < 0 || +m[3] > 23 || +m[5] > 24 || +m[4] > 59 || +m[6] > 59 || (+m[5] === 24 && +m[6])) return null;
  const days = [];
  for (let i = from; ; i = (i + 1) % 7) { days.push(DAYS[i]); if (i === to) break; }
  const time = (h, min) => `${String(h).padStart(2, "0")}:${min}`;
  return { days, opens: time(+m[3], m[4]), closes: +m[5] === 24 ? "23:59" : time(+m[5], m[6]) };
}

// Leaves out everything that is empty.
const prune = (value) => {
  if (Array.isArray(value)) { const list = value.map(prune).filter((item) => item !== undefined); return list.length ? list : undefined; }
  if (value && typeof value === "object") {
    const entries = Object.entries(value).map(([key, item]) => [key, prune(item)]).filter(([, item]) => item !== undefined);
    return entries.some(([key]) => !key.startsWith("@")) ? Object.fromEntries(entries) : undefined;
  }
  return value === "" || value == null ? undefined : value;
};

export function buildSchema(type, data) {
  const v = (id) => String(data[id] ?? "").trim();
  const images = lines(data.image);
  const image = images.length > 1 ? images : images[0];
  const body = {
    article: () => ({
      "@type": v("kind") || "Article",
      headline: v("headline"),
      image,
      datePublished: v("published"),
      dateModified: v("modified"),
      author: { "@type": v("authorKind") || "Person", name: v("author"), url: v("authorUrl") },
    }),
    product: () => ({
      "@type": "Product",
      name: v("name"),
      description: v("description"),
      image,
      brand: { "@type": "Brand", name: v("brand") },
      sku: v("sku"),
      aggregateRating: v("rating") ? { "@type": "AggregateRating", ratingValue: v("rating"), ratingCount: v("ratings") } : "",
      offers: v("price") ? { "@type": "Offer", url: v("url"), price: v("price"), priceCurrency: v("currency").toUpperCase(), availability: v("availability") && `https://schema.org/${v("availability")}` } : "",
    }),
    business: () => ({
      "@type": v("kind") || "LocalBusiness",
      name: v("name"),
      image,
      address: { "@type": "PostalAddress", streetAddress: v("street"), addressLocality: v("city"), addressRegion: v("region"), postalCode: v("postal"), addressCountry: v("country").toUpperCase() },
      telephone: v("phone"),
      url: v("url"),
      priceRange: v("priceRange"),
      openingHoursSpecification: lines(data.hours).map(parseHours).filter(Boolean).map((hours) => ({ "@type": "OpeningHoursSpecification", dayOfWeek: hours.days, opens: hours.opens, closes: hours.closes })),
    }),
    faq: () => ({
      "@type": "FAQPage",
      mainEntity: parseFaq(data.faq).filter((item) => item.answer).map((item) => ({ "@type": "Question", name: item.question, acceptedAnswer: { "@type": "Answer", text: item.answer } })),
    }),
  }[type]();
  return prune({ "@context": "https://schema.org", ...body });
}

// < is written as \u003c, so no value can close the script tag.
export const toScript = (schema) => schema ? `<script type="application/ld+json">\n${JSON.stringify(schema, null, 2).replace(/</g, "\\u003c")}\n</script>` : "";

export function checkData(type, data) {
  const v = (id) => String(data[id] ?? "").trim();
  const out = [];
  const { fields } = TYPES[type];
  const missing = (need) => fields.filter((field) => field.need === need && !v(field.id)).map((field) => field.label.split(",")[0].toLowerCase());
  if (missing("must").length) out.push(`Needed: ${missing("must").join(", ")}.`);
  if (missing("good").length) out.push(`Good to add: ${missing("good").join(", ")}.`);
  fields.filter((field) => field.url).forEach((field) => {
    const bad = lines(v(field.id)).find((value) => !isFull(value));
    if (bad) out.push(`"${bad.slice(0, 60)}" must be a full address, starting with https://.`);
  });
  if (type === "article" && v("published") && v("modified") && v("modified") < v("published")) out.push("The last change is before the publish date.");
  if (type === "product") {
    if (!v("price") && !v("rating")) out.push("Needed: a price or a rating. Google shows product results only with one of them.");
    if (v("price") && !/^\d+(\.\d+)?$/.test(v("price"))) out.push("Write the price with numbers and a dot only, such as 1299.50.");
    if (v("price") && !/^[a-z]{3}$/i.test(v("currency"))) out.push("Add the three-letter currency code, such as USD or EUR.");
    if (v("rating") && !(Number(v("rating")) >= 1 && Number(v("rating")) <= 5)) out.push("The rating must be from 1 to 5.");
    if (v("rating") && !/^[1-9]\d*$/.test(v("ratings"))) out.push("Add how many ratings the average comes from.");
    if (v("rating")) out.push("Use a real rating that visitors can also see on the page.");
  }
  if (type === "business") {
    if (v("country") && !/^[a-z]{2}$/i.test(v("country"))) out.push("Use the two-letter country code, such as US or DE.");
    lines(data.hours).filter((line) => !parseHours(line)).forEach((line) => out.push(`"${line.slice(0, 60)}" was left out. Write hours like Mon-Fri 09:00-17:00.`));
  }
  if (type === "faq") parseFaq(data.faq).filter((item) => !item.answer).forEach((item) => out.push(`"${item.question.slice(0, 60)}" has no answer, so it was left out.`));
  return out;
}

const init = (root) => {
  const saved = Object.fromEntries(Object.keys(TYPES).map((type) => [type, {}])); // kept while switching type
  const picker = $("#sc-type", root);
  const form = $("#sc-fields", root);

  const run = () => {
    const type = picker.value;
    TYPES[type].fields.forEach((field) => { saved[type][field.id] = $(`#sc-${field.id}`, root).value; });
    setText("#sc-output", toScript(buildSchema(type, saved[type])), root);
    const checks = checkData(type, saved[type]);
    $("#sc-checks", root).replaceChildren(...checks.map((message) => {
      const item = document.createElement("li");
      item.textContent = message;
      return item;
    }));
    setText("#sc-status", checks.length ? "To check:" : "Everything needed is filled in.", root);
  };

  const showFields = () => {
    const type = picker.value;
    setText("#sc-note", TYPES[type].note, root);
    form.innerHTML = TYPES[type].fields.map((field) => {
      const id = `sc-${field.id}`;
      const value = saved[type][field.id] ?? "";
      const hint = field.placeholder ? ` placeholder="${escapeAttr(field.placeholder)}"` : "";
      const input = field.options
        ? `<select id="${id}" class="select">${field.options.map(([key, label]) => `<option value="${key}"${key === value ? " selected" : ""}>${escapeHtml(label)}</option>`).join("")}</select>`
        : field.lines
          ? `<textarea id="${id}" class="textarea" rows="${field.lines}" spellcheck="false"${hint}>${escapeHtml(value)}</textarea>`
          : `<input id="${id}" class="input" type="${field.type || "text"}" value="${escapeAttr(value)}" autocomplete="off"${hint}>`;
      return `<div class="field"><label for="${id}">${escapeHtml(field.label)}</label>${input}</div>`;
    }).join("");
    run();
  };

  picker.addEventListener("change", showFields);
  // Not "change": Chrome also sends that while a typed-in field is being replaced.
  form.addEventListener("input", run);
  $("#sc-copy", root).addEventListener("click", () => {
    const text = $("#sc-output", root).textContent;
    if (!text) { toast("Fill in the details first.", "error"); return; }
    copyText(text, $("#sc-output", root), "Code copied");
  });
  showFields();
};

export default init;
