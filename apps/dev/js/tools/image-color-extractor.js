import {
  $,
  $all,
  alphaText,
  bindCopy,
  blendColor,
  clampAlpha,
  contrastRatio,
  copyText,
  currentTheme,
  debounce,
  downloadTextFile,
  escapeAttr,
  escapeHtml,
  fileToImage,
  fileTooLarge,
  flashAction,
  formatBytes,
  formatColorNumber,
  panel,
  registerToolCleanup,
  rgbToDisplayP3,
  rgbToHex,
  rgbToHsl,
  rgbToOklch,
  SafeSessionStorage,
  sample,
  statGrid,
  toast,
} from "../core.js?v=347ad4c8fe";

const init = (root) => {
  const input = $("#ice-file", root);
  const drop = $("#ice-drop", root);
  const dropContent = $("#ice-drop-content", root);
  const canvas = $("#ice-canvas", root);
  const results = $("#ice-results", root);
		  let image = null;
		  let fileMeta = null;
				  let fileLoadId = 0;
				  let paletteColors = [];
				  let manualOrder = false;
				  let colorWorker = null;
				  let isExtracting = false;
				  let pendingExtraction = false;
				  let paletteDisplayFormat = "hex";
				  let selectedContrastIds = [];
				  let lastSampledLabel = "Auto";
				  let userAlphaPreference = false;
		  let canvasLogicalSize = { width: 960, height: 540 };
		  let cachedCanvasRect = null;
		  let cachedShellRect = null;
		  let cachedFit = null;
		  const savedPaletteKey = "pt-ice-saved-palette";
		  const defaultCanvas = { width: 960, height: 540 };
		  const maxCanvasSide = 1920;
		  const maxCanvasPixels = 2073600;
		  const maxSamplePixels = 1000000;
		  const manualPaletteLimit = 32;
	  const defaultDropContent = "<strong>Choose, drop, or paste an image</strong>";

		  const loupe = document.createElement("canvas");
		  loupe.className = "pixel-loupe hidden";
		  const loupeSize = 120;
		  document.body.append(loupe);
		  const sampleMarker = document.createElement("span");
		  sampleMarker.className = "sample-marker hidden";
		  document.body.append(sampleMarker);
	  const sharedSampleCanvas = document.createElement("canvas");
	  sharedSampleCanvas.width = 1;
	  sharedSampleCanvas.height = 1;
	  const sharedSampleContext = sharedSampleCanvas.getContext("2d", { willReadFrequently: true });
	  sharedSampleContext.imageSmoothingEnabled = false;
	  const samplingCanvas = document.createElement("canvas");
	  const samplingContext = samplingCanvas.getContext("2d", { willReadFrequently: true });
	  samplingContext.imageSmoothingEnabled = false;
	  const deviceScale = () => Math.max(1, window.devicePixelRatio || 1);
	  const setLoupeResolution = () => {
	    const scale = deviceScale();
	    loupe.width = Math.round(loupeSize * scale);
	    loupe.height = Math.round(loupeSize * scale);
	  };
	  const setPreviewCanvasSize = (width, height) => {
	    canvasLogicalSize = {
	      width: Math.max(1, Math.round(width)),
	      height: Math.max(1, Math.round(height))
	    };
	    const scale = deviceScale();
	    canvas.width = Math.max(1, Math.round(canvasLogicalSize.width * scale));
	    canvas.height = Math.max(1, Math.round(canvasLogicalSize.height * scale));
	    cachedFit = null;
	  };
	  setLoupeResolution();
	  setPreviewCanvasSize(defaultCanvas.width, defaultCanvas.height);
	  const rebuildFitCache = () => {
	    cachedFit = {
	      preview: image ? fitRect(image.width, image.height, canvasLogicalSize.width, canvasLogicalSize.height) : null,
	      display: cachedCanvasRect ? fitRect(canvasLogicalSize.width, canvasLogicalSize.height, cachedCanvasRect.width, cachedCanvasRect.height) : null
	    };
	  };
	  const clearRectCache = () => {
	    cachedCanvasRect = null;
	    cachedShellRect = null;
	    cachedFit = null;
	  };
	  const refreshRectCache = () => {
	    cachedCanvasRect = canvas.getBoundingClientRect();
	    cachedShellRect = canvas.parentElement.getBoundingClientRect();
	    rebuildFitCache();
	  };
	  const refreshCanvasEnvironment = () => {
	    setLoupeResolution();
	    setPreviewCanvasSize(canvasLogicalSize.width, canvasLogicalSize.height);
	    clearRectCache();
	    if (image) drawPreview();
	  };

  const fittedCanvasSize = (width, height) => {
    const sideScale = Math.min(1, maxCanvasSide / Math.max(width, height));
    const pixelScale = Math.min(1, Math.sqrt(maxCanvasPixels / Math.max(1, width * height)));
    const scale = Math.min(sideScale, pixelScale);
    return {
      width: Math.max(1, Math.round(width * scale)),
      height: Math.max(1, Math.round(height * scale))
    };
  };

	  const fitRect = (sourceWidth, sourceHeight, targetWidth, targetHeight) => {
	    const scale = Math.min(targetWidth / sourceWidth, targetHeight / sourceHeight);
	    const width = Math.max(1, sourceWidth * scale);
	    const height = Math.max(1, sourceHeight * scale);
	    return {
	      scale,
	      width,
	      height,
	      x: (targetWidth - width) / 2,
	      y: (targetHeight - height) / 2
	    };
	  };

		  const drawPreview = () => {
		    if (!image) return;
		    const context = canvas.getContext("2d");
		    if (!cachedFit?.preview) rebuildFitCache();
		    const fit = cachedFit?.preview;
		    if (!fit) return;
		    const scale = canvas.width / canvasLogicalSize.width;
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    context.clearRect(0, 0, canvas.width, canvas.height);
		    context.setTransform(scale, 0, 0, scale, 0, 0);
		    context.drawImage(image, fit.x, fit.y, fit.width, fit.height);
		    context.setTransform(1, 0, 0, 1, 0, 0);
		  };

		  const previewThumbnail = (source) => {
		    try {
		      const thumbnail = document.createElement("canvas");
		      thumbnail.width = 74;
		      thumbnail.height = 74;
		      const context = thumbnail.getContext("2d");
		      const fit = fitRect(source.width, source.height, thumbnail.width, thumbnail.height);
		      context.clearRect(0, 0, thumbnail.width, thumbnail.height);
		      context.drawImage(source, fit.x, fit.y, fit.width, fit.height);
		      return thumbnail.toDataURL("image/png");
		    } catch {
		      return "";
		    }
		  };

		  const resetImageDrop = () => {
		    if (image?.src) URL.revokeObjectURL(image.src);
		    image = null;
		    fileMeta = null;
		    loupe.classList.add("hidden");
		    const alphaCheckbox = $("#ice-preserve-alpha", root);
		    if (alphaCheckbox) {
		      alphaCheckbox.disabled = false;
		      alphaCheckbox.parentElement.style.opacity = "1";
		    }
		    clearRectCache();
		    input.value = "";
    setPreviewCanvasSize(defaultCanvas.width, defaultCanvas.height);
    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
    drop.classList.remove("has-file");
    dropContent.innerHTML = defaultDropContent;
  };

		  const paletteEntry = (r, g, b, alpha = 1, count = 1) => {
		    const nextAlpha = clampAlpha(alpha);
		    const hex = rgbToHex(r, g, b);
		    return {
		      id: crypto.randomUUID?.() || `color-${Date.now()}-${Math.random().toString(16).slice(2)}`,
		      r,
	      g,
	      b,
	      a: nextAlpha,
	      count,
	      hex,
	      value: nextAlpha < 1 ? `rgba(${r}, ${g}, ${b}, ${alphaText(nextAlpha)})` : hex
		    };
		  };

		  const cardBlendColor = () => currentTheme() === "dark"
		    ? { r: 26, g: 25, b: 23, a: 1 }
		    : { r: 255, g: 255, b: 255, a: 1 };

		  const savePalette = () => {
		    if (!paletteColors.length) {
		      SafeSessionStorage.removeItem(savedPaletteKey);
		      return;
		    }
		    SafeSessionStorage.setItem(savedPaletteKey, JSON.stringify(paletteColors));
		  };

		  const restoreSavedPalette = () => {
		    const saved = SafeSessionStorage.getItem(savedPaletteKey);
		    if (!saved) return;
		    try {
		      const parsed = JSON.parse(saved);
		      if (!Array.isArray(parsed)) return;
		      paletteColors = parsed
		        .map((entry) => {
		          if (!entry || !Number.isFinite(entry.r) || !Number.isFinite(entry.g) || !Number.isFinite(entry.b)) return null;
		          return paletteEntry(entry.r, entry.g, entry.b, entry.a ?? 1, entry.count || 1);
		        })
		        .filter(Boolean);
		      manualOrder = true;
		      selectedContrastIds = [];
		      if (paletteColors.length) renderPalette("Restored from previous session");
		    } catch {
		      SafeSessionStorage.removeItem(savedPaletteKey);
		    }
		  };

		  const sortedPalette = () => {
		    if (manualOrder) return [...paletteColors];
		    const mode = $("#ice-sort", root)?.value || "hue";
		    const colors = paletteColors.map((entry) => ({ entry, oklch: rgbToOklch(entry.r, entry.g, entry.b) }));
		    let hueStart = 0;
		    if (mode === "hue") {
		      const chromaticHues = colors
		        .filter(({ oklch }) => oklch.c >= 0.02)
		        .map(({ oklch }) => oklch.h)
		        .sort((a, b) => a - b);
		      if (chromaticHues.length > 1) {
		        let largestGap = -1;
		        chromaticHues.forEach((hue, index) => {
		          const nextHue = chromaticHues[(index + 1) % chromaticHues.length] + (index === chromaticHues.length - 1 ? 360 : 0);
		          const gap = nextHue - hue;
		          if (gap > largestGap) {
		            largestGap = gap;
		            hueStart = nextHue % 360;
		          }
		        });
		      }
		    }
		    const hueRank = (color) => ((color.h - hueStart + 360) % 360);
		    return colors.sort((a, b) => {
		      if (mode === "frequency") return (b.entry.count || 0) - (a.entry.count || 0);
		      if (mode === "lightness") return b.oklch.l - a.oklch.l;
		      if (mode === "hue") {
		        const aNeutral = a.oklch.c < 0.02;
		        const bNeutral = b.oklch.c < 0.02;
		        if (aNeutral && bNeutral) return b.oklch.l - a.oklch.l;
		        if (aNeutral !== bNeutral) return aNeutral ? 1 : -1;
		        const diff = hueRank(a.oklch) - hueRank(b.oklch);
		        return diff !== 0 ? diff : b.oklch.l - a.oklch.l;
		      }
		      return 0;
		    }).map(({ entry }) => entry);
		  };

		  const displayFormatValue = (entry, mode = paletteDisplayFormat) => {
		    const hsl = rgbToHsl(entry.r, entry.g, entry.b);
		    const formats = colorFormats(entry);
		    if (mode === "rgb") {
		      return entry.a < 1
		        ? `rgba(${entry.r}, ${entry.g}, ${entry.b}, ${alphaText(entry.a)})`
		        : `rgb(${entry.r}, ${entry.g}, ${entry.b})`;
		    }
		    if (mode === "hsl") {
		      return entry.a < 1
		        ? `hsla(${hsl.h}, ${hsl.s}%, ${hsl.l}%, ${alphaText(entry.a)})`
		        : `hsl(${hsl.h}, ${hsl.s}%, ${hsl.l}%)`;
		    }
		    if (mode === "oklch") return formats.oklch;
		    if (mode === "p3") return formats.p3;
		    return entry.value;
		  };

		  const imageColorBlock = (entry, label, index) => {
		    const primaryValue = displayFormatValue(entry);
		    const selected = selectedContrastIds.includes(entry.id);
		    const contrastColor = entry.a < 1 ? blendColor(entry, cardBlendColor()) : entry;
		    const whiteRatio = contrastRatio(contrastColor, { r: 255, g: 255, b: 255 });
		    const blackRatio = contrastRatio(contrastColor, { r: 17, g: 17, b: 17 });
		    const darkText = blackRatio > whiteRatio;
		    const warning = whiteRatio < 4.5 && blackRatio < 4.5
		      ? `<span class="contrast-warning" title="Fails 4.5:1 against both white and black text">!</span>`
		      : "";
		    return `
		      <div class="color-chip${darkText ?" dark-text" : ""}${selected ? " is-selected" : ""}" draggable="true" data-palette-index="${index}" data-palette-id="${escapeAttr(entry.id)}" style="background:${escapeAttr(entry.value)}">
		        <button class="chip-remove" type="button" data-remove-id="${escapeAttr(entry.id)}" aria-label="Remove ${escapeAttr(label)}">×</button>
		        <div class="chip-move-controls" aria-label="Move ${escapeAttr(label)}">
		          <button class="chip-move" type="button" data-move-id="${escapeAttr(entry.id)}" data-move-direction="-1" aria-label="Move ${escapeAttr(label)} left">‹</button>
		          <button class="chip-move" type="button" data-move-id="${escapeAttr(entry.id)}" data-move-direction="1" aria-label="Move ${escapeAttr(label)} right">›</button>
		        </div>
		        ${warning}
		        <strong>${escapeHtml(label)}</strong>
		        <button class="chip-format" type="button" data-copy-value="${escapeAttr(primaryValue)}">${escapeHtml(primaryValue)}</button>
		        <button class="chip-copy" type="button" data-select-contrast="${escapeAttr(entry.id)}">${selected ? "Selected" : "Select"}</button>
		      </div>
		    `;
		  };

	  const colorFormats = (entry) => {
	    const oklch = rgbToOklch(entry.r, entry.g, entry.b);
	    const p3 = rgbToDisplayP3(entry.r, entry.g, entry.b);
	    const alphaSuffix = entry.a < 1 ? ` / ${alphaText(entry.a)}` : "";
	    return {
	      oklch: `oklch(${formatColorNumber(oklch.l, 2)}% ${formatColorNumber(oklch.c, 4)} ${formatColorNumber(oklch.h, 2)}${alphaSuffix})`,
	      p3: `color(display-p3 ${formatColorNumber(p3.r, 4)} ${formatColorNumber(p3.g, 4)} ${formatColorNumber(p3.b, 4)}${alphaSuffix})`
	    };
	  };

	  const paletteCss = () => [
	    ":root {",
	    ...sortedPalette().flatMap((entry, index) => {
	      const name = String(index + 1).padStart(2, "0");
	      const formats = colorFormats(entry);
	      return [
	        `  --palette-${name}: ${entry.value};`,
	        `  --palette-${name}-oklch: ${formats.oklch};`,
	        `  --palette-${name}-p3: ${formats.p3};`
	      ];
	    }),
	    "}"
	  ].join("\n");

	  const paletteSvg = () => {
	    const colors = sortedPalette();
	    const size = 120;
	    return [
	      `<svg xmlns="http://www.w3.org/2000/svg" width="${colors.length * size}" height="${size}" viewBox="0 0 ${colors.length * size} ${size}">`,
	      ...colors.map((entry, index) => `  <rect x="${index * size}" y="0" width="${size}" height="${size}" fill="${entry.hex}"${entry.a < 1 ? ` fill-opacity="${alphaText(entry.a)}"` : ""}/>`),
	      "</svg>"
	    ].join("\n");
	  };

		  const paletteTailwind = () => [
		    "@theme {",
		    ...sortedPalette().map((entry, index) => `  --color-palette-${String(index + 1).padStart(2, "0")}: ${entry.value};`),
		    "}"
		  ].join("\n");

	  const paletteJson = () => JSON.stringify(sortedPalette().map((entry, index) => {
	    const hsl = rgbToHsl(entry.r, entry.g, entry.b);
	    const oklch = rgbToOklch(entry.r, entry.g, entry.b);
	    const p3 = rgbToDisplayP3(entry.r, entry.g, entry.b);
	    return {
	      name: `color-${String(index + 1).padStart(2, "0")}`,
	      value: entry.value,
	      hex: entry.hex,
	      alpha: entry.a,
	      rgb: { r: entry.r, g: entry.g, b: entry.b },
	      hsl: { h: hsl.h, s: hsl.s, l: hsl.l },
	      oklch: {
	        l: Number(formatColorNumber(oklch.l, 2)),
	        c: Number(formatColorNumber(oklch.c, 4)),
	        h: Number(formatColorNumber(oklch.h, 2))
	      },
	      displayP3: {
	        r: Number(formatColorNumber(p3.r, 4)),
	        g: Number(formatColorNumber(p3.g, 4)),
	        b: Number(formatColorNumber(p3.b, 4))
	      }
	    };
	  }), null, 2);

	  const paletteFilename = (extension) => {
	    const base = (fileMeta?.name || "image-palette").replace(/\.[^.]+$/, "").replace(/[^a-z0-9-]+/gi, "-").replace(/^-+|-+$/g, "").toLowerCase();
	    return `${base || "image-palette"}-palette.${extension}`;
	  };

	  const downloadCanvasPng = (board, filename) => {
	    try {
	      board.toBlob((blob) => {
	        if (!blob) {
	          toast("Export failed: Canvas tainted by external SVG assets.", "error");
	          return;
	        }
	        const url = URL.createObjectURL(blob);
	        const link = document.createElement("a");
	        link.href = url;
	        link.download = filename;
	        document.body.appendChild(link);
	        link.click();
	        link.remove();
	        window.setTimeout(() => URL.revokeObjectURL(url), 1500);
	      }, "image/png");
	    } catch {
	      toast("Export failed: Canvas tainted by external SVG assets.", "error");
	    }
	  };

			  const exportMoodboard = () => {
		    if (!image || !paletteColors.length) return;
		    const colors = sortedPalette();
		    const board = document.createElement("canvas");
		    const context = board.getContext("2d");
		    const width = 1280;
		    const padding = 48;
		    const gap = 12;
		    const chipHeight = 126;
		    const chipColumns = Math.min(6, colors.length);
		    const chipWidth = (width - (padding * 2) - (gap * (chipColumns - 1))) / chipColumns;
		    const fit = fitRect(image.width, image.height, width - (padding * 2), 720);
		    const rows = Math.ceil(colors.length / chipColumns);
		    board.width = width;
		    board.height = Math.ceil(padding + fit.height + 34 + (rows * chipHeight) + (Math.max(0, rows - 1) * gap) + padding);
		    const avgLuminance = colors.reduce((total, entry) => (
		      total + ((0.299 * entry.r) + (0.587 * entry.g) + (0.114 * entry.b))
		    ), 0) / colors.length;
		    const useDarkBoard = avgLuminance > 128;
		    const bgColor = useDarkBoard ? "#111111" : "#ffffff";
		    context.fillStyle = bgColor;
		    context.fillRect(0, 0, board.width, board.height);
		    context.drawImage(image, padding + fit.x, padding, fit.width, fit.height);
		    colors.forEach((entry, index) => {
		      const column = index % chipColumns;
		      const row = Math.floor(index / chipColumns);
		      const x = padding + (column * (chipWidth + gap));
		      const y = padding + fit.height + 34 + (row * (chipHeight + gap));
		      const color = entry.value;
		      const boardRgb = bgColor === "#111111" ? { r: 17, g: 17, b: 17, a: 1 } : { r: 255, g: 255, b: 255, a: 1 };
		      const textColor = contrastRatio(entry.a < 1 ? blendColor(entry, boardRgb) : entry, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
		      context.fillStyle = color;
		      context.fillRect(x, y, chipWidth, chipHeight);
		      context.fillStyle = textColor;
		      context.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
		      context.fillText(`Color ${String(index + 1).padStart(2, "0")}`, x + 18, y + 32, chipWidth - 36);
		      context.font = "500 15px ui-monospace, SFMono-Regular, Menlo, monospace";
		      context.fillText(entry.value, x + 18, y + 64, chipWidth - 36);
		      context.fillText(`rgb(${entry.r}, ${entry.g}, ${entry.b})`, x + 18, y + 92, chipWidth - 36);
		    });
		    downloadCanvasPng(board, paletteFilename("moodboard.png"));
			  };

			  const exportSwatchesPng = () => {
			    if (!paletteColors.length) return;
			    const colors = sortedPalette();
			    const board = document.createElement("canvas");
			    const context = board.getContext("2d");
			    board.width = 1200;
			    board.height = 220;
			    const bg = cardBlendColor();
			    context.fillStyle = bg.r === 255 ? "#ffffff" : "#1a1917";
			    context.fillRect(0, 0, board.width, board.height);
			    const chipWidth = board.width / colors.length;
			    colors.forEach((entry, index) => {
			      const startX = Math.round(index * chipWidth);
			      const endX = Math.round((index + 1) * chipWidth);
			      const contrastColor = entry.a < 1 ? blendColor(entry, cardBlendColor()) : entry;
			      const textColor = contrastRatio(contrastColor, { r: 255, g: 255, b: 255 }) < 4.5 ? "#111111" : "#ffffff";
			      context.fillStyle = entry.value;
			      context.fillRect(startX, 0, endX - startX, board.height);
			      context.fillStyle = textColor;
			      context.font = "700 18px ui-monospace, SFMono-Regular, Menlo, monospace";
			      context.fillText(entry.value, startX + 18, board.height - 34, Math.max(1, endX - startX - 36));
			    });
			    downloadCanvasPng(board, paletteFilename("swatches.png"));
			  };

			  const sendSelectedToContrast = () => {
			    if (selectedContrastIds.length !== 2) {
			      toast("Select two colors first.", "error");
			      return;
			    }
			    const colors = selectedContrastIds
			      .map((id) => paletteColors.find((entry) => entry.id === id))
			      .filter(Boolean);
			    if (colors.length !== 2) return;
			    SafeSessionStorage.setItem("pt-contrast-handoff", JSON.stringify({
			      fg: colors[0].value,
			      bg: colors[1].value
			    }));
			    window.location.hash = "#/tool/contrast-checker";
			  };

			  const renderPalette = (sampledLabel = "Auto") => {
	    lastSampledLabel = sampledLabel;
	    if (!paletteColors.length) {
	      results.className = "empty-state";
	      results.textContent = "No eligible colors found. Try turning off the neutral filter or choosing a different image.";
	      return;
	    }
	    const displayColors = sortedPalette();
	    const imageLabel = image ? `${image.width} x ${image.height}px` : "Palette only";
	    const copyFormatLabel = paletteDisplayFormat === "p3" ? "Display P3" : paletteDisplayFormat.toUpperCase();
	    results.className = "image-palette-panel";
		    results.innerHTML = `
		      ${statGrid([["Colors", String(displayColors.length)], ["Sampling", sampledLabel], ["Image", imageLabel]])}
		      <div class="palette-actions">
		        <div class="field">
		          <label for="ice-display-format">Display format</label>
		          <select id="ice-display-format" class="select">
		            <option value="hex"${paletteDisplayFormat === "hex" ? " selected" : ""}>HEX</option>
		            <option value="rgb"${paletteDisplayFormat === "rgb" ? " selected" : ""}>RGB</option>
		            <option value="hsl"${paletteDisplayFormat === "hsl" ? " selected" : ""}>HSL</option>
		            <option value="oklch"${paletteDisplayFormat === "oklch" ? " selected" : ""}>OKLCH</option>
		            <option value="p3"${paletteDisplayFormat === "p3" ? " selected" : ""}>Display P3</option>
		          </select>
			        </div>
			        <button id="ice-copy-css" class="btn btn-secondary" type="button">Copy CSS variables</button>
			        <button id="ice-copy-all-format" class="btn btn-secondary" type="button">Copy all ${escapeHtml(copyFormatLabel)}</button>
			        <button id="ice-test-contrast" class="btn btn-secondary" type="button"${selectedContrastIds.length === 2 ? "" : " disabled"}>Test contrast</button>
		        <div class="field">
		          <label for="ice-export-format">Export format</label>
		          <select id="ice-export-format" class="select">
		            <option value="tailwind">Tailwind v4</option>
		            <option value="svg">SVG</option>
		            <option value="swatches">Swatches PNG</option>
		            <option value="moodboard"${image ? "" : " disabled"}>Moodboard</option>
		            <option value="json">JSON</option>
		          </select>
		        </div>
			        <button id="ice-export-btn" class="btn btn-secondary" type="button">Download / Export</button>
			      </div>
			      <div class="swatch-grid">${displayColors.map((entry, index) => imageColorBlock(entry, `Color ${String(index + 1).padStart(2, "0")}`, index)).join("")}</div>
			    `;
			    $("#ice-display-format", results)?.addEventListener("change", (event) => {
			      paletteDisplayFormat = event.target.value;
			      renderPalette(lastSampledLabel);
			    });
			    $("#ice-copy-css", results)?.addEventListener("click", () => copyText(paletteCss()));
			    $("#ice-copy-all-format", results)?.addEventListener("click", () => {
			      const values = sortedPalette().map((entry) => displayFormatValue(entry, paletteDisplayFormat));
			      copyText(values.join(", "), null, `All ${copyFormatLabel} values copied`);
			    });
			    $("#ice-test-contrast", results)?.addEventListener("click", sendSelectedToContrast);
			    $("#ice-export-btn", results)?.addEventListener("click", () => {
			      const format = $("#ice-export-format", results)?.value || "tailwind";
			      if (format === "tailwind") downloadTextFile(paletteFilename("tailwind.css"), paletteTailwind(), "text/css");
			      if (format === "svg") downloadTextFile(paletteFilename("svg"), paletteSvg(), "image/svg+xml");
			      if (format === "swatches") exportSwatchesPng();
			      if (format === "moodboard") exportMoodboard();
			      if (format === "json") downloadTextFile(paletteFilename("json"), paletteJson(), "application/json");
			    });
		    $all("[data-remove-id]", results).forEach((button) => button.addEventListener("click", () => {
			      paletteColors = paletteColors.filter((entry) => entry.id !== button.dataset.removeId);
			      selectedContrastIds = selectedContrastIds.filter((id) => id !== button.dataset.removeId);
			      manualOrder = true;
			      savePalette();
			      renderPalette(lastSampledLabel);
			    }));
			    $all("[data-move-id]", results).forEach((button) => button.addEventListener("click", () => {
			      const current = sortedPalette();
			      const from = current.findIndex((entry) => entry.id === button.dataset.moveId);
			      const to = from + Number(button.dataset.moveDirection || 0);
			      if (from < 0 || to < 0 || to >= current.length) return;
			      [current[from], current[to]] = [current[to], current[from]];
			      paletteColors = current;
			      manualOrder = true;
			      savePalette();
			      renderPalette("Manual order");
			    }));
			    $all("[data-select-contrast]", results).forEach((button) => button.addEventListener("click", () => {
			      const id = button.dataset.selectContrast;
			      selectedContrastIds = selectedContrastIds.includes(id)
			        ? selectedContrastIds.filter((entryId) => entryId !== id)
			        : [...selectedContrastIds, id].slice(-2);
			      renderPalette(lastSampledLabel);
			    }));
			    $all("[data-palette-id]", results).forEach((chip) => {
			      let dragGhost = null;
			      chip.addEventListener("dragstart", (event) => {
			        event.dataTransfer.effectAllowed = "move";
			        event.dataTransfer.setData("text/plain", chip.dataset.paletteId || "");
			        chip.classList.add("is-dragging");
			        dragGhost?.remove();
			        dragGhost = chip.cloneNode(true);
			        dragGhost.querySelector(".chip-remove")?.remove();
			        dragGhost.querySelector(".chip-move-controls")?.remove();
			        dragGhost.classList.add("color-chip-drag-ghost");
			        dragGhost.style.position = "fixed";
			        dragGhost.style.left = "-9999px";
			        dragGhost.style.top = "-9999px";
			        dragGhost.style.width = `${chip.offsetWidth}px`;
			        dragGhost.style.height = `${chip.offsetHeight}px`;
			        dragGhost.style.pointerEvents = "none";
			        document.body.appendChild(dragGhost);
			        event.dataTransfer.setDragImage(dragGhost, chip.offsetWidth / 2, chip.offsetHeight / 2);
			      });
		      chip.addEventListener("dragend", () => {
		        chip.classList.remove("is-dragging");
		        dragGhost?.remove();
		        dragGhost = null;
		      });
		      chip.addEventListener("dragover", (event) => {
		        event.preventDefault();
		        event.dataTransfer.dropEffect = "move";
		      });
			      chip.addEventListener("drop", (event) => {
			        event.preventDefault();
			        const draggedId = event.dataTransfer.getData("text/plain");
			        const targetId = chip.dataset.paletteId;
			        if (!draggedId || !targetId || draggedId === targetId) return;
			        const current = sortedPalette();
			        const from = current.findIndex((entry) => entry.id === draggedId);
			        const to = current.findIndex((entry) => entry.id === targetId);
		        if (from < 0 || to < 0) return;
		        const [moved] = current.splice(from, 1);
		        current.splice(to, 0, moved);
		        paletteColors = current;
		        manualOrder = true;
		        savePalette();
		        renderPalette("Manual order");
		      });
		    });
		    bindCopy(results);
		  };

		  const samplingData = () => {
		    const scale = Math.min(1, Math.sqrt(maxSamplePixels / Math.max(1, image.width * image.height)));
		    samplingCanvas.width = Math.max(1, Math.round(image.width * scale));
		    samplingCanvas.height = Math.max(1, Math.round(image.height * scale));
		    samplingContext.clearRect(0, 0, samplingCanvas.width, samplingCanvas.height);
		    samplingContext.drawImage(image, 0, 0, samplingCanvas.width, samplingCanvas.height);
		    return {
	      data: samplingContext.getImageData(0, 0, samplingCanvas.width, samplingCanvas.height).data,
	      width: samplingCanvas.width,
	      height: samplingCanvas.height
	    };
	  };

	  const canvasPointToSource = (canvasX, canvasY) => {
	    if (!cachedFit?.preview) rebuildFitCache();
	    const fit = cachedFit?.preview;
	    if (!fit) return null;
	    const localX = canvasX - fit.x;
	    const localY = canvasY - fit.y;
	    if (localX < 0 || localY < 0 || localX > fit.width || localY > fit.height) return null;
	    return {
	      x: Math.max(0, Math.min(image.width - 1, Math.floor((localX / fit.width) * image.width))),
	      y: Math.max(0, Math.min(image.height - 1, Math.floor((localY / fit.height) * image.height)))
	    };
	  };

	  const clientPointToCanvas = (clientX, clientY) => {
	    if (!cachedCanvasRect || !cachedFit?.display) refreshRectCache();
	    const rect = cachedCanvasRect;
	    const fit = cachedFit?.display;
	    if (!rect || !fit) return null;
	    const localX = clientX - rect.left - fit.x;
	    const localY = clientY - rect.top - fit.y;
	    if (localX < 0 || localY < 0 || localX > fit.width || localY > fit.height) return null;
	    return {
	      x: Math.max(0, Math.min(canvasLogicalSize.width - 1, Math.floor(localX / fit.scale))),
	      y: Math.max(0, Math.min(canvasLogicalSize.height - 1, Math.floor(localY / fit.scale)))
	    };
	  };

	  const sampleSourcePixel = (sourceX, sourceY) => {
	    try {
	      sharedSampleContext.clearRect(0, 0, 1, 1);
	      sharedSampleContext.drawImage(image, sourceX, sourceY, 1, 1, 0, 0, 1, 1);
	      return sharedSampleContext.getImageData(0, 0, 1, 1).data;
	    } catch {
	      toast("Cannot sample pixel: Image contains cross-origin data (tainted canvas).", "error");
	      return null;
	    }
	  };

	  const sampleOriginalPixel = (canvasX, canvasY) => {
	    const source = canvasPointToSource(canvasX, canvasY);
	    if (!source) return null;
	    return sampleSourcePixel(source.x, source.y);
	  };

		  const showSampleMarker = (event) => {
		    sampleMarker.style.left = `${event.clientX}px`;
		    sampleMarker.style.top = `${event.clientY}px`;
	    sampleMarker.classList.remove("hidden", "is-pulsing");
	    void sampleMarker.offsetWidth;
	    sampleMarker.classList.add("is-pulsing");
	    window.setTimeout(() => sampleMarker.classList.add("hidden"), 900);
	  };

		  const addPaletteColor = (entry) => {
		    paletteColors = [{ ...entry, count: Number.MAX_SAFE_INTEGER }, ...paletteColors.filter((color) => color.value !== entry.value)];
		    paletteColors = paletteColors.slice(0, manualPaletteLimit);
		    manualOrder = true;
		    savePalette();
		    renderPalette("Manual sample");
		  };

	  const setFile = async (file) => {
	    if (!file) return;
	    const tooBig = fileTooLarge(file, 50);
	    if (tooBig) {
	      toast(tooBig, "error");
	      return;
	    }
	    const loadId = ++fileLoadId;
	    if (colorWorker) {
	      colorWorker.terminate();
	      colorWorker = null;
	      isExtracting = false;
	      pendingExtraction = false;
	      const runBtn = $("#ice-run", root);
	      if (runBtn) {
	        runBtn.textContent = "Extract colors";
	        runBtn.disabled = false;
	      }
	    }
	    const alphaCheckbox = $("#ice-preserve-alpha", root);
	    if (alphaCheckbox) {
	      const isJpeg = /^image\/jpe?g$/i.test(file.type || "");
	      if (isJpeg) {
	        if (!alphaCheckbox.disabled) userAlphaPreference = alphaCheckbox.checked;
	        alphaCheckbox.checked = false;
	        alphaCheckbox.disabled = true;
	        alphaCheckbox.parentElement.style.opacity = "0.4";
	      } else {
	        alphaCheckbox.disabled = false;
	        alphaCheckbox.parentElement.style.opacity = "1";
	        alphaCheckbox.checked = userAlphaPreference;
	      }
	    }
	    let nextImage;
    try {
      nextImage = await fileToImage(file);
    } catch (err) {
      if (loadId !== fileLoadId) return;
      resetImageDrop();
      results.className = "empty-state error";
      results.textContent = "Invalid file type. Please drop a valid image file (PNG, JPG, WebP, SVG).";
      return;
    }
	    if (loadId !== fileLoadId) return;
	    if (image?.src) URL.revokeObjectURL(image.src);
			    image = nextImage;
				    fileMeta = file;
			    paletteColors = [];
			    manualOrder = false;
			    selectedContrastIds = [];
			    lastSampledLabel = "Auto";
			    SafeSessionStorage.removeItem(savedPaletteKey);
    const size = fittedCanvasSize(image.width, image.height);
    setPreviewCanvasSize(size.width, size.height);
    clearRectCache();
	    drop.classList.add("has-file");
	    const thumbnail = previewThumbnail(image);
	    dropContent.innerHTML = `
	      <div class="file-preview">
	        ${thumbnail ? `<img src="${escapeAttr(thumbnail)}" alt="">` : '<span class="file-preview-thumb" aria-hidden="true"></span>'}
	        <div>
	          <strong>${escapeHtml(file.name)}</strong>
          <span>${image.width} x ${image.height}px · ${formatBytes(file.size)} · ${escapeHtml(file.type || "Image")}</span>
          <span>Click to replace the image.</span>
        </div>
      </div>
    `;
    drawPreview();
    extract();
  };

	  const extract = () => {
	    if (!image) {
	      results.className = "empty-state";
	      results.textContent = "Choose an image first.";
	      return;
	    }
	    if (isExtracting) {
	      pendingExtraction = true;
	      return;
	    }
	    pendingExtraction = false;
	    drawPreview();
	    const runBtn = $("#ice-run", root);
	    flashAction(runBtn);
	    runBtn.textContent = "Extracting...";
	    runBtn.disabled = true;
	    isExtracting = true;
	    const activeImage = image;
	    const finishExtraction = (worker) => {
	      worker.terminate();
	      if (colorWorker !== worker) return;
	      colorWorker = null;
	      isExtracting = false;
	      runBtn.textContent = "Extract colors";
	      runBtn.disabled = false;
	      if (pendingExtraction) {
	        pendingExtraction = false;
	        extract();
	      }
	    };
	    try {
	      const sample = samplingData();
	      const max = Math.max(4, Math.min(16, Number($("#ice-count", root).value) || 12));
	      const preserveAlpha = $("#ice-preserve-alpha", root)?.checked;
	      const ignoreBackground = $("#ice-ignore-neutral", root)?.checked;
	      if (colorWorker) {
	        colorWorker.terminate();
	        colorWorker = null;
	      }
	      const worker = new Worker("js/color-worker.js?v=99fb7232bc");
	      colorWorker = worker;
	      worker.onmessage = (event) => {
	        const payload = event.data || {};
	        if (!image || image !== activeImage || colorWorker !== worker) {
	          finishExtraction(worker);
	          return;
	        }
	        if (payload.error) {
	          toast(payload.error, "error");
	          finishExtraction(worker);
	          return;
	        }
	        paletteColors = (payload.palette || [])
	          .map((entry) => paletteEntry(entry.r, entry.g, entry.b, entry.a ?? 1, entry.count || 1))
	          .filter(Boolean);
	        manualOrder = false;
	        selectedContrastIds = [];
	        savePalette();
	        renderPalette(`${(payload.sampledCount || 0).toLocaleString()} pixels`);
	        finishExtraction(worker);
	      };
	      worker.onerror = () => {
	        toast("Color extraction failed.", "error");
	        finishExtraction(worker);
	      };
	      worker.postMessage({
	        buffer: sample.data.buffer,
	        width: sample.width,
	        height: sample.height,
	        max,
	        ignoreBackground,
	        preserveAlpha,
	        targetSamples: 10000
	      }, [sample.data.buffer]);
	    } catch (error) {
	      toast(error?.message || "Color extraction failed.", "error");
	      isExtracting = false;
	      runBtn.textContent = "Extract colors";
	      runBtn.disabled = false;
	      if (pendingExtraction) {
	        pendingExtraction = false;
	        extract();
	      }
	    }
		  };

  input.addEventListener("click", () => {
    input.value = "";
  });
  input.addEventListener("change", () => setFile(input.files?.[0]));
	  $("#ice-run", root).addEventListener("click", extract);
	  const extractIfImageReady = () => {
	    if (image && $("#ice-count", root)?.checkValidity()) extract();
	  };
	  $("#ice-count", root).addEventListener("input", debounce(extractIfImageReady, 260));
	  $("#ice-count", root).addEventListener("change", extractIfImageReady);
		  $("#ice-sort", root).addEventListener("change", () => {
		    manualOrder = false;
		    if (paletteColors.length) renderPalette(lastSampledLabel);
		  });
	  ["#ice-ignore-neutral", "#ice-preserve-alpha"].forEach((selector) => {
	    $(selector, root).addEventListener("change", () => {
	      if (selector === "#ice-preserve-alpha") userAlphaPreference = $("#ice-preserve-alpha", root)?.checked || false;
	      if (image && paletteColors.length) extract();
	    });
	  });
			  const clear = () => {
				    fileLoadId += 1;
				    pendingExtraction = false;
				    resetImageDrop();
			    paletteColors = [];
			    manualOrder = false;
			    selectedContrastIds = [];
			    SafeSessionStorage.removeItem(savedPaletteKey);
	    results.className = "empty-state";
    results.textContent = "Your extracted palette will appear here with copy-ready HEX, RGB and HSL values.";
  };
	  $("#ice-clear", root).addEventListener("click", clear);
		  const handlePaste = (event) => {
		    const items = event.clipboardData?.items || [];
		    for (const item of items) {
	      if (!item.type.startsWith("image/")) continue;
	      const file = item.getAsFile();
	      if (!file) break;
	      event.preventDefault();
	      setFile(file);
	      break;
		    }
		  };
		  window.addEventListener("paste", handlePaste);
		  window.addEventListener("resize", refreshCanvasEnvironment);
		  const handleScroll = () => {
		    clearRectCache();
		    hideLoupe();
		  };
		  window.addEventListener("scroll", handleScroll, true);
		  registerToolCleanup(() => {
		    if (colorWorker) {
		      colorWorker.terminate();
		      colorWorker = null;
		    }
		    pendingExtraction = false;
			    if (image?.src) URL.revokeObjectURL(image.src);
			    image = null;
			    fileMeta = null;
			    paletteColors = [];
			    selectedContrastIds = [];
			    sharedSampleContext.clearRect(0, 0, 1, 1);
			    samplingContext.clearRect(0, 0, samplingCanvas.width, samplingCanvas.height);
			    samplingCanvas.width = 1;
			    samplingCanvas.height = 1;
			    canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
				    loupe.remove();
				    sampleMarker.remove();
				    window.removeEventListener("paste", handlePaste);
		    window.removeEventListener("resize", refreshCanvasEnvironment);
		    window.removeEventListener("scroll", handleScroll, true);
	  });
  ["dragenter", "dragover"].forEach((eventName) => drop.addEventListener(eventName, (event) => {
    event.preventDefault();
    drop.classList.add("is-dragging");
  }));
  ["dragleave", "drop"].forEach((eventName) => drop.addEventListener(eventName, () => drop.classList.remove("is-dragging")));
	  drop.addEventListener("drop", (event) => {
	    event.preventDefault();
	    setFile(event.dataTransfer?.files?.[0]);
	  });

		  const hideLoupe = () => loupe.classList.add("hidden");
		  const drawCheckerboard = (context, width, height, size = 10) => {
		    context.fillStyle = "#f3f3f3";
		    context.fillRect(0, 0, width, height);
		    context.fillStyle = "#b8b8b8";
		    for (let y = 0; y < height; y += size) {
		      for (let x = 0; x < width; x += size) {
		        if (((x / size) + (y / size)) % 2 === 0) context.fillRect(x, y, size, size);
		      }
		    }
		  };
		  const renderLoupe = (event, isTouch = false) => {
	    if (!image) {
	      hideLoupe();
	      return;
	    }
	    const canvasPoint = clientPointToCanvas(event.clientX, event.clientY);
	    if (!canvasPoint) {
	      hideLoupe();
	      return;
	    }
	    const source = canvasPointToSource(canvasPoint.x, canvasPoint.y);
	    if (!source) {
	      hideLoupe();
	      return;
	    }
	    const size = Math.min(15, image.width, image.height);
	    const half = Math.floor(size / 2);
	    const sx = Math.max(0, Math.min(Math.max(0, image.width - size), source.x - half));
	    const sy = Math.max(0, Math.min(Math.max(0, image.height - size), source.y - half));
		    const context = loupe.getContext("2d");
		    const scale = deviceScale();
		    if (loupe.width !== Math.round(loupeSize * scale) || loupe.height !== Math.round(loupeSize * scale)) {
		      setLoupeResolution();
		    }
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    context.clearRect(0, 0, loupe.width, loupe.height);
		    context.setTransform(scale, 0, 0, scale, 0, 0);
		    drawCheckerboard(context, loupeSize, loupeSize);
		    context.imageSmoothingEnabled = false;
	    context.drawImage(image, sx, sy, size, size, 0, 0, loupeSize, loupeSize);
	    context.strokeStyle = "#ffffff";
	    context.lineWidth = 2;
	    context.strokeRect(0.5, 0.5, loupeSize - 1, loupeSize - 1);
	    context.strokeStyle = "#111111";
	    context.strokeRect(56, 56, 8, 8);
		    context.setTransform(1, 0, 0, 1, 0, 0);
		    let left = event.clientX + (isTouch ? -(loupeSize / 2) : 18);
		    let top = event.clientY + (isTouch ? -(loupeSize + 24) : 18);
		    if (left + loupeSize > window.innerWidth) left = window.innerWidth - loupeSize - 18;
		    if (top + loupeSize > window.innerHeight) top = window.innerHeight - loupeSize - 18;
		    loupe.style.left = `${Math.max(8, left)}px`;
		    loupe.style.top = `${Math.max(8, top)}px`;
	    loupe.classList.remove("hidden");
	  };

		  canvas.addEventListener("mouseenter", refreshRectCache);
		  canvas.addEventListener("mousemove", (event) => renderLoupe(event));
		  canvas.addEventListener("mouseleave", hideLoupe);
		  canvas.addEventListener("touchstart", (event) => {
		    event.preventDefault();
		    refreshRectCache();
		    renderLoupe(event.touches[0], true);
		  }, { passive: false });
		  canvas.addEventListener("touchmove", (event) => {
		    event.preventDefault();
		    renderLoupe(event.touches[0], true);
		  }, { passive: false });
		  canvas.addEventListener("touchend", hideLoupe);
		  canvas.addEventListener("click", (event) => {
	    if (!image) return;
	    drawPreview();
	    const canvasPoint = clientPointToCanvas(event.clientX, event.clientY);
	    if (!canvasPoint) {
	      toast("Click inside the visible image to sample a color.", "error");
	      return;
	    }
	    const pixel = sampleOriginalPixel(canvasPoint.x, canvasPoint.y);
	    if (!pixel) {
	      return;
	    }
	    const preserveAlpha = $("#ice-preserve-alpha", root)?.checked;
		    if (preserveAlpha ? pixel[3] < 15 : pixel[3] < 240) {
	      toast("Sampled pixel is transparent.", "error");
	      return;
		    }
		    showSampleMarker(event);
		    const entry = paletteEntry(pixel[0], pixel[1], pixel[2], preserveAlpha ? pixel[3] / 255 : 1);
		    addPaletteColor(entry);
		    copyText(entry.hex, null, `Added and copied ${entry.hex}`);
		  });
		  restoreSavedPalette();
};

export default init;
