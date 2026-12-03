import {
  $,
  $all,
  alphaText,
  copyText,
  hexToRgb,
  hslToRgb,
  output,
  resultGrid,
  rgbToHex,
  setText,
} from "../core.js?v=fec78b0adb";

const init = (root) => {
  const colorIds = ["a", "b", "c"];
  const alphaInputs = colorIds.map((id) => $(`#gg-${id}-alpha`, root));

  const colorValue = (id) => {
    const hex = $(`#gg-${id}`, root).value;
    const alpha = Math.max(0, Math.min(100, Number($(`#gg-${id}-alpha`, root).value) || 0));
    if (alpha >= 100) return hex;
    const color = hexToRgb(hex);
    if (!color) return hex;
    return `rgba(${color.r},${color.g},${color.b},${alphaText(alpha / 100)})`;
  };

  const state = () => ({
    a: colorValue("a"),
    b: colorValue("b"),
    c: colorValue("c"),
    angle: Number($("#gg-angle", root).value) || 0,
    type: $("#gg-type", root).value,
	    position: $("#gg-position", root).value,
	    shape: $("#gg-shape", root).value,
	    midpoint: $("#gg-softness", root).value,
	    useC: $("#gg-use-c", root).checked
	  });

	  const stopPercent = (value) => `${Math.max(0, Math.min(100, Number(value) || 0))}%`;

	  const colorStops = ({ a, b, c, midpoint, useC }) => {
	    const stop = stopPercent(midpoint);
	    return useC ? `${a} 0%, ${b} ${stop}, ${c} 100%` : `${a} 0%, ${stop}, ${b} 100%`;
	  };

  const build = (settings = state()) => {
    if (settings.type === "conic") {
      const stop = stopPercent(settings.midpoint);
      const conicStops = settings.useC
        ? `${settings.a}, ${settings.b} ${stop}, ${settings.c}`
        : `${settings.a}, ${stop}, ${settings.b}`;
      return `conic-gradient(from ${settings.angle}deg at ${settings.position}, ${conicStops})`;
    }
    const stops = colorStops(settings);
    if (settings.type === "radial") return `radial-gradient(${settings.shape} at ${settings.position}, ${stops})`;
    return `linear-gradient(${settings.angle}deg, ${stops})`;
  };

	  const tailwindArbitraryGradient = (css) => `bg-[${css.replace(/\s+/g, "_")}]`;

	  const tailwindOutput = (settings, css) => {
	    if (settings.type !== "linear" || Number(settings.midpoint) !== 50) return tailwindArbitraryGradient(css);
	    const normalized = ((settings.angle % 360) + 360) % 360;
	    const isOrthogonal = normalized % 90 === 0;
	    if (!isOrthogonal) return tailwindArbitraryGradient(css);
	    const dirMap = { 0: "t", 90: "r", 180: "b", 270: "l" };
	    const direction = dirMap[normalized];
	    const stops = settings.useC
	      ? `from-[${settings.a}] via-[${settings.b}] to-[${settings.c}]`
	      : `from-[${settings.a}] to-[${settings.b}]`;
	    return `bg-gradient-to-${direction} ${stops}`;
	  };

  const syncControls = () => {
    const { type, useC } = state();
	    const visibility = {
	      angle: type !== "radial",
	      position: type !== "linear",
	      shape: type === "radial",
	      midpoint: true
	    };
    Object.entries(visibility).forEach(([name, visible]) => {
      const field = $(`[data-gradient-field="${name}"]`, root);
      if (!field) return;
      field.hidden = !visible;
      $all("input,select", field).forEach((element) => {
        element.disabled = !visible;
      });
    });
    const colorCField = $("#gg-c", root).closest(".field");
    colorCField.hidden = !useC;
    $("#gg-c", root).disabled = !useC;
    $("#gg-c-alpha", root).disabled = !useC;
    $("#gg-b-label-text", root).textContent = useC ? "Middle color" : "End color";
    const alphaBInput = $("#gg-b-alpha", root);
    if (alphaBInput) {
      alphaBInput.setAttribute("aria-label", useC ? "Middle color opacity" : "End color opacity");
    }
  };

  const cohesiveColor = (hue, saturation, lightness) => {
    const color = hslToRgb(hue, saturation, lightness);
    return rgbToHex(color.r, color.g, color.b);
  };

  const update = () => {
    syncControls();
    const settings = state();
    const css = build(settings);
    const angleValue = $("#gg-angle-val", root);
    const midpointValue = $("#gg-soft-val", root);
    if (angleValue) angleValue.textContent = `${settings.angle}°`;
    if (midpointValue) midpointValue.textContent = `${settings.midpoint}%`;
    const midpointLabel = midpointValue ? midpointValue.parentElement : null;
    if (midpointLabel?.firstChild) {
      midpointLabel.firstChild.textContent = settings.useC ? "Middle Color Position " : "Color Blend Point ";
    }
    colorIds.forEach((id) => {
      const alphaValue = $(`#gg-${id}-alpha-val`, root);
      const alphaInput = $(`#gg-${id}-alpha`, root);
      if (alphaValue && alphaInput) alphaValue.textContent = `${alphaInput.value}%`;
    });
    $("#gg-preview", root).style.background = css;
    setText("#gg-output", `background-image: ${css};`, root);
    setText("#gg-tailwind", tailwindOutput(settings, css), root);
    const meta = [
      ["Type", settings.type],
      ...(settings.type !== "radial" ? [["Angle", `${settings.angle}deg`]] : []),
      ...(settings.type !== "linear" ? [["Position", settings.position]] : []),
      ...(settings.type === "radial" ? [["Shape", settings.shape]] : []),
      ["Colors", (settings.useC ? [settings.a, settings.b, settings.c] : [settings.a, settings.b]).join(" -> ")]
    ];
    $("#gg-meta", root).innerHTML = resultGrid(meta);
  };
  $all("input,select", root).forEach((element) => {
    element.addEventListener("input", update);
  });
	  $all("[data-gradient]", root).forEach((button) => {
	    button.addEventListener("click", () => {
	      const [a, b, c] = button.dataset.gradient.split(",");
      $("#gg-a", root).value = a;
      $("#gg-b", root).value = b;
      $("#gg-c", root).value = c;
	      alphaInputs.forEach((input) => {
	        input.value = "100";
	      });
      $("#gg-use-c", root).checked = true;
	      $("#gg-softness", root).value = "50";
	      update();
	    });
	  });
	  $all("[data-gg-aspect]", root).forEach((button) => {
	    button.addEventListener("click", () => {
	      const aspect = button.dataset.ggAspect;
	      const preview = $("#gg-preview", root);
	      preview.classList.remove("gradient-aspect-wide", "gradient-aspect-square", "gradient-aspect-mobile");
	      preview.classList.add(`gradient-aspect-${aspect}`);
	      $all("[data-gg-aspect]", root).forEach((next) => {
	        const active = next === button;
	        next.classList.toggle("is-active", active);
	        next.setAttribute("aria-pressed", active ? "true" : "false");
	      });
	    });
	  });
	  $("#gg-random", root).addEventListener("click", () => {
    const baseHue = Math.floor(Math.random() * 360);
    const saturation = Math.floor(56 + Math.random() * 22);
    const lightness = Math.floor(42 + Math.random() * 18);
    $("#gg-a", root).value = cohesiveColor(baseHue - 24, saturation, Math.max(22, lightness - 10));
    $("#gg-b", root).value = cohesiveColor(baseHue, saturation, lightness);
    $("#gg-c", root).value = cohesiveColor(baseHue + 24, Math.max(42, saturation - 8), Math.min(82, lightness + 12));
	    alphaInputs.forEach((input) => {
	      input.value = "100";
	    });
    $("#gg-angle", root).value = String(Math.floor(Math.random() * 361));
    $("#gg-softness", root).value = "50";
    update();
  });
  $("#gg-reverse", root).addEventListener("click", () => {
    const first = $("#gg-a", root).value;
    const firstAlpha = $("#gg-a-alpha", root).value;
    if ($("#gg-use-c", root).checked) {
      $("#gg-a", root).value = $("#gg-c", root).value;
      $("#gg-c", root).value = first;
      $("#gg-a-alpha", root).value = $("#gg-c-alpha", root).value;
      $("#gg-c-alpha", root).value = firstAlpha;
    } else {
      $("#gg-a", root).value = $("#gg-b", root).value;
      $("#gg-b", root).value = first;
      $("#gg-a-alpha", root).value = $("#gg-b-alpha", root).value;
      $("#gg-b-alpha", root).value = firstAlpha;
    }
	    const currentMidpoint = Number($("#gg-softness", root).value) || 50;
	    $("#gg-softness", root).value = String(100 - currentMidpoint);
    update();
  });
	  const preview = $("#gg-preview", root);
	  const copyPreviewCss = () => {
	    copyText(`background-image: ${build(state())};`, null, "CSS copied to clipboard");
	  };
	  preview.setAttribute("tabindex", "0");
	  preview.setAttribute("role", "button");
	  preview.setAttribute("aria-label", "Gradient Preview: copy CSS to clipboard");
	  preview.addEventListener("click", copyPreviewCss);
	  preview.addEventListener("keydown", (event) => {
	    if (event.key !== "Enter" && event.key !== " ") return;
	    event.preventDefault();
	    copyPreviewCss();
	  });
	  preview.style.cursor = "copy";
  update();
};

export default init;
