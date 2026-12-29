import {
  $,
  $all,
  copyText,
  escapeAttr,
  setText,
  toast,
} from "../core.js?v=dbac90735c";

const MAX_LAYERS = 8;
const layer = (x, y, blur, spread, opacity, inset = false) => ({ x, y, blur, spread, opacity, inset, color: "#000000" });

export const PRESETS = {
  soft: [layer(0, 1, 2, 0, 6), layer(0, 4, 12, 0, 8)],
  card: [layer(0, 1, 3, 0, 10), layer(0, 8, 24, -6, 14)],
  floating: [layer(0, 2, 4, 0, 6), layer(0, 8, 16, 0, 8), layer(0, 24, 48, -8, 16)],
  sharp: [layer(6, 6, 0, 0, 100)],
  outline: [layer(0, 0, 0, 1, 12), layer(0, 2, 6, 0, 8)],
  pressed: [layer(0, 2, 6, 0, 20, true)],
};

export function rgba(hex, opacity) {
  const value = Number.parseInt(hex.slice(1), 16);
  const rgb = [(value >> 16) & 255, (value >> 8) & 255, value & 255];
  return opacity >= 100 ? hex.toLowerCase() : `rgba(${rgb.join(", ")}, ${Number((opacity / 100).toFixed(2))})`;
}

const px = (value) => (value ? `${value}px` : "0");

// kind: "box" (box-shadow), "drop" (filter: drop-shadow) or "text" (text-shadow).
// Only box-shadow knows spread and inset, so the others leave them out.
export function shadowCss(layers, kind = "box") {
  if (kind === "box") {
    const list = layers.map((l) => `${l.inset ? "inset " : ""}${px(l.x)} ${px(l.y)} ${px(l.blur)} ${l.spread ? `${px(l.spread)} ` : ""}${rgba(l.color, l.opacity)}`);
    return `box-shadow: ${list.length ? list.join(",\n  ") : "none"};`;
  }
  const list = layers.filter((l) => !l.inset).map((l) => `${px(l.x)} ${px(l.y)} ${px(l.blur)} ${rgba(l.color, l.opacity)}`);
  if (kind === "text") return `text-shadow: ${list.length ? list.join(",\n  ") : "none"};`;
  return `filter: ${list.length ? list.map((item) => `drop-shadow(${item})`).join("\n  ") : "none"};`;
}

export function leftOut(layers, kind) {
  if (kind === "box") return "";
  const parts = [
    layers.some((l) => !l.inset && l.spread) && "spread",
    layers.some((l) => l.inset) && "inside shadows",
  ].filter(Boolean);
  return parts.length ? `This kind of shadow has no ${parts.join(" or ")}, so ${parts.length > 1 ? "those are" : "that is"} left out.` : "";
}

const FIELDS = [["x", "Right", -200, 200], ["y", "Down", -200, 200], ["blur", "Blur", 0, 300], ["spread", "Spread", -200, 200], ["opacity", "Strength", 0, 100]];

const init = (root) => {
  let layers = PRESETS.card.map((l) => ({ ...l }));
  const kind = () => $("#sh-kind", root).value;

  const update = () => {
    const css = shadowCss(layers, kind());
    const box = $("#sh-box", root);
    box.style.boxShadow = "";
    box.style.filter = "";
    box.style.textShadow = "";
    const [name, value] = [css.slice(0, css.indexOf(":")), css.slice(css.indexOf(":") + 1, -1).trim()];
    box.style.setProperty(name, value);
    const text = kind() === "text";
    box.style.backgroundColor = text ? "transparent" : $("#sh-color", root).value;
    box.style.color = text ? $("#sh-color", root).value : "transparent";
    box.style.borderRadius = `${$("#sh-radius", root).value}px`;
    $("#sh-stage", root).style.backgroundColor = $("#sh-back", root).value;
    setText("#sh-output", css, root);
    setText("#sh-note", leftOut(layers, kind()), root);
  };

  const draw = () => {
    $("#sh-layers", root).innerHTML = layers.map((l, i) => `
      <div class="dz-stack" role="group" aria-label="Shadow ${i + 1}" data-layer="${i}">
        <span class="mini-label">Shadow ${i + 1}</span>
        <div class="dz-numbers">
          ${FIELDS.map(([key, label, min, max]) => `<div class="field"><label for="sh-${key}-${i}">${label}</label><input id="sh-${key}-${i}" class="input" type="number" min="${min}" max="${max}" value="${l[key]}" data-key="${key}"></div>`).join("")}
          <div class="field"><label for="sh-color-${i}">Color</label><input id="sh-color-${i}" class="input" type="color" value="${escapeAttr(l.color)}" data-key="color"></div>
        </div>
        <div class="dz-row dz-middle">
          <label for="sh-inset-${i}"><input id="sh-inset-${i}" type="checkbox" data-key="inset"${l.inset ? " checked" : ""}> Inside the box</label>
          <button class="btn btn-secondary" type="button" data-remove="${i}" aria-label="Remove shadow ${i + 1}">Remove</button>
        </div>
      </div>`).join("");
    update();
  };

  const limits = new Map(FIELDS.map(([key, , min, max]) => [key, [min, max]]));
  $("#sh-layers", root).addEventListener("input", (event) => {
    const { key } = event.target.dataset;
    const item = layers[event.target.closest("[data-layer]")?.dataset.layer];
    if (!key || !item) return;
    if (key === "inset") item.inset = event.target.checked;
    else if (key === "color") item.color = event.target.value;
    else {
      const [min, max] = limits.get(key);
      item[key] = Math.min(max, Math.max(min, Number(event.target.value) || 0));
    }
    update();
  });
  $("#sh-layers", root).addEventListener("click", (event) => {
    const button = event.target.closest("[data-remove]");
    if (!button) return;
    layers.splice(Number(button.dataset.remove), 1);
    draw();
    $("#sh-add", root).focus();
  });
  $("#sh-add", root).addEventListener("click", () => {
    if (layers.length >= MAX_LAYERS) { toast(`${MAX_LAYERS} shadows is the most.`, "error"); return; }
    layers.push(layer(0, 4, 12, 0, 10));
    draw();
  });
  $all("[data-preset]", root).forEach((button) => button.addEventListener("click", () => {
    layers = PRESETS[button.dataset.preset].map((l) => ({ ...l }));
    draw();
  }));
  ["#sh-kind", "#sh-color", "#sh-back", "#sh-radius"].forEach((selector) => $(selector, root).addEventListener("input", update));
  $("#sh-copy", root).addEventListener("click", () => copyText($("#sh-output", root).textContent, $("#sh-output", root), "CSS copied"));
  draw();
};

export default init;
