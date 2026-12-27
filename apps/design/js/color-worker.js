self.onmessage = (event) => {
  try {
    self.postMessage(extractPalette(event.data || {}));
  } catch (error) {
    self.postMessage({ error: error?.message || "Color extraction failed." });
  }
};

const clamp255 = (value) => Math.max(0, Math.min(255, Math.round(value)));
const clampAlpha = (value) => {
  const num = Number(value);
  return Number.isFinite(num) ? Math.max(0, Math.min(1, num)) : 1;
};
const componentToHex = (value) => clamp255(value).toString(16).padStart(2, "0");
const rgbToHex = (r, g, b) => `#${componentToHex(r)}${componentToHex(g)}${componentToHex(b)}`.toUpperCase();
const alphaText = (alpha) => String(Number(clampAlpha(alpha).toFixed(3)));

const srgbToLinear = (value) => {
  const channel = value / 255;
  return channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4;
};

const linearToEncoded = (value) => {
  const channel = Math.max(0, Math.min(1, value));
  return channel <= 0.0031308 ? channel * 12.92 : 1.055 * (channel ** (1 / 2.4)) - 0.055;
};

const rgbToOklch = (r, g, b) => {
  const red = srgbToLinear(r);
  const green = srgbToLinear(g);
  const blue = srgbToLinear(b);
  const l = Math.cbrt((0.4122214708 * red) + (0.5363325363 * green) + (0.0514459929 * blue));
  const m = Math.cbrt((0.2119034982 * red) + (0.6806995451 * green) + (0.1073969566 * blue));
  const s = Math.cbrt((0.0883024619 * red) + (0.2817188376 * green) + (0.6299787005 * blue));
  const lightness = (0.2104542553 * l) + (0.793617785 * m) - (0.0040720468 * s);
  const a = (1.9779984951 * l) - (2.428592205 * m) + (0.4505937099 * s);
  const axisB = (0.0259040371 * l) + (0.7827717662 * m) - (0.808675766 * s);
  const chroma = Math.sqrt((a * a) + (axisB * axisB));
  const hue = chroma < 0.00001 ? 0 : (Math.atan2(axisB, a) * 180 / Math.PI + 360) % 360;
  return {
    l: lightness * 100,
    c: chroma,
    h: hue
  };
};

const distanceOklch = (first, second) => {
  const firstA = first.c * Math.cos(first.h * Math.PI / 180);
  const firstB = first.c * Math.sin(first.h * Math.PI / 180);
  const secondA = second.c * Math.cos(second.h * Math.PI / 180);
  const secondB = second.c * Math.sin(second.h * Math.PI / 180);
  return Math.sqrt(
    (first.l - second.l) ** 2
    + ((firstA - secondA) * 100) ** 2
    + ((firstB - secondB) * 100) ** 2
  );
};

const colorDistance = (a, b) => {
  const first = rgbToOklch(a.r, a.g, a.b);
  const second = rgbToOklch(b.r, b.g, b.b);
  return distanceOklch(first, second);
};

const paletteEntry = (r, g, b, alpha = 1, count = 1) => {
  const nextR = clamp255(r);
  const nextG = clamp255(g);
  const nextB = clamp255(b);
  const nextAlpha = clampAlpha(alpha);
  const hex = rgbToHex(nextR, nextG, nextB);
  return {
    r: nextR,
    g: nextG,
    b: nextB,
    a: nextAlpha,
    count,
    hex,
    value: nextAlpha < 1 ? `rgba(${nextR}, ${nextG}, ${nextB}, ${alphaText(nextAlpha)})` : hex
  };
};

const backgroundSamples = (sampleData, width, height) => {
  if (!sampleData || !width || !height) return [];
  const points = [];
  const addPoint = (x, y) => {
    const px = Math.max(0, Math.min(width - 1, Math.round(x)));
    const py = Math.max(0, Math.min(height - 1, Math.round(y)));
    points.push((py * width + px) * 4);
  };
  const insetX = Math.max(1, width * 0.05);
  const insetY = Math.max(1, height * 0.05);
  const columns = [0, insetX, width * 0.25, width * 0.5, width * 0.75, width - insetX, width - 1];
  const rows = [0, insetY, height * 0.25, height * 0.5, height * 0.75, height - insetY, height - 1];
  columns.forEach((x) => {
    addPoint(x, 0);
    addPoint(x, insetY);
    addPoint(x, height - insetY);
    addPoint(x, height - 1);
  });
  rows.forEach((y) => {
    addPoint(0, y);
    addPoint(insetX, y);
    addPoint(width - insetX, y);
    addPoint(width - 1, y);
  });
  const colors = new Map();
  points.forEach((index) => {
    if (sampleData[index + 3] < 240) return;
    const next = { r: sampleData[index], g: sampleData[index + 1], b: sampleData[index + 2] };
    const key = `${Math.round(next.r / 18)}:${Math.round(next.g / 18)}:${Math.round(next.b / 18)}`;
    const bucket = colors.get(key) || { color: next, count: 0 };
    bucket.count += 1;
    colors.set(key, bucket);
  });
  return [...colors.values()]
    .sort((a, b) => b.count - a.count)
    .map((entry) => entry.color)
    .filter((color, index, list) => list.findIndex((other) => colorDistance(color, other) <= 5) === index)
    .slice(0, 6);
};

const mergeCandidates = (candidates) => {
  const merged = [];
  candidates.sort((a, b) => b.count - a.count).forEach((candidate) => {
    const existing = merged.find((entry) => colorDistance(entry, candidate) < 6 && Math.abs((entry.a ?? 1) - (candidate.a ?? 1)) < 0.08);
    if (existing) {
      existing.count += candidate.count;
    } else {
      merged.push({ ...candidate });
    }
  });
  return merged.sort((a, b) => b.count - a.count);
};

const representativeEntry = (entries) => {
  if (!entries.length) return null;
  let rLinear = 0;
  let gLinear = 0;
  let bLinear = 0;
  let alphaSum = 0;
  let total = 0;
  entries.forEach((entry) => {
    const weight = entry.count || 1;
    const alpha = clampAlpha(entry.a ?? 1);
    const effectiveWeight = weight * alpha;
    rLinear += srgbToLinear(entry.r) * effectiveWeight;
    gLinear += srgbToLinear(entry.g) * effectiveWeight;
    bLinear += srgbToLinear(entry.b) * effectiveWeight;
    alphaSum += alpha * weight;
    total += weight;
  });
  const averageAlpha = total ? alphaSum / total : 0;
  if (averageAlpha <= 0) return paletteEntry(0, 0, 0, 0, total);
  const totalWeight = averageAlpha * total;
  return paletteEntry(
    clamp255(linearToEncoded(rLinear / totalWeight) * 255),
    clamp255(linearToEncoded(gLinear / totalWeight) * 255),
    clamp255(linearToEncoded(bLinear / totalWeight) * 255),
    averageAlpha,
    total
  );
};

const medianCutPalette = (entries, max) => {
  if (!entries.length) return [];
  const perceptualPoint = (entry) => {
    const color = rgbToOklch(entry.r, entry.g, entry.b);
    return {
      l: color.l,
      a: color.c * Math.cos(color.h * Math.PI / 180) * 100,
      b: color.c * Math.sin(color.h * Math.PI / 180) * 100
    };
  };
  const sourceEntries = entries.map((entry) => ({ ...entry, perceptual: perceptualPoint(entry) }));
  const rangeFor = (colors, channel) => {
    let min = Infinity;
    let maxValue = -Infinity;
    colors.forEach((entry) => {
      min = Math.min(min, entry.perceptual[channel]);
      maxValue = Math.max(maxValue, entry.perceptual[channel]);
    });
    return maxValue - min;
  };
  const boxes = [{ colors: sourceEntries }];
  while (boxes.length < max) {
    let splitIndex = -1;
    let splitScore = 0;
    boxes.forEach((box, index) => {
      if (box.colors.length < 2) return;
      const score = Math.max(rangeFor(box.colors, "l"), rangeFor(box.colors, "a"), rangeFor(box.colors, "b")) * box.colors.length;
      if (score > splitScore) {
        splitScore = score;
        splitIndex = index;
      }
    });
    if (splitIndex < 0) break;
    const box = boxes.splice(splitIndex, 1)[0];
    const channel = ["l", "a", "b"].sort((first, second) => rangeFor(box.colors, second) - rangeFor(box.colors, first))[0];
    const sorted = [...box.colors].sort((first, second) => first.perceptual[channel] - second.perceptual[channel]);
    const midpoint = Math.floor(sorted.length / 2);
    boxes.push({ colors: sorted.slice(0, midpoint) }, { colors: sorted.slice(midpoint) });
  }
  return boxes
    .map((box) => representativeEntry(box.colors))
    .filter(Boolean)
    .sort((a, b) => b.count - a.count);
};

function extractPalette(payload) {
  const {
    buffer,
    width,
    height,
    max = 12,
    ignoreBackground = false,
    preserveAlpha = false,
    targetSamples = 10000
  } = payload;
  if (!buffer || !width || !height) return { palette: [], sampledCount: 0 };
  const data = new Uint8ClampedArray(buffer);
  const totalPixels = width * height;
  const step = Math.max(1, Math.floor(totalPixels / targetSamples));
  const backgrounds = ignoreBackground ? backgroundSamples(data, width, height) : [];
  const backgroundOklch = backgrounds.map((color) => rgbToOklch(color.r, color.g, color.b));
  const sampledEntries = [];
  let sampled = 0;
  for (let i = 0; i < data.length; i += 4 * step) {
    const rawAlpha = data[i + 3];
    if (preserveAlpha ? rawAlpha === 0 : rawAlpha < 240) continue;
    const r = data[i];
    const g = data[i + 1];
    const b = data[i + 2];
    if (ignoreBackground) {
      const pixelOklch = rgbToOklch(r, g, b);
      if (backgroundOklch.some((color) => distanceOklch(pixelOklch, color) <= 8)) continue;
    }
    sampledEntries.push(paletteEntry(r, g, b, preserveAlpha ? rawAlpha / 255 : 1));
    sampled += 1;
  }
  const candidates = medianCutPalette(sampledEntries, Math.min(max * 3, 48));
  const selected = [];
  const seen = new Set();
  mergeCandidates(candidates).forEach((entry) => {
    if (selected.length >= max) return;
    if (!seen.has(entry.value) && !selected.some((color) => colorDistance(color, entry) < 6)) {
      seen.add(entry.value);
      selected.push(entry);
    }
  });
  return {
    palette: selected.map(({ r, g, b, a, count }) => ({ r, g, b, a, count })),
    sampledCount: sampled
  };
}
