// Opening, cropping and shrinking pictures for Pocket Creator's tools.
import { fileToImage, fileTooLarge } from "./core.js?v=c9e0eee19f";

// Phones refuse canvases with more pixels than this.
export const MAX_PIXELS = 16777216;

// The size a picture is saved at: its own, or smaller when browsers cannot make it.
export function safeSize(width, height) {
  const scale = Math.min(1, Math.sqrt(MAX_PIXELS / (width * height)), 8192 / Math.max(width, height));
  return scale === 1 ? { width, height, limited: false } : { width: Math.max(1, Math.floor(width * scale)), height: Math.max(1, Math.floor(height * scale)), limited: true };
}

// The part of a w x h picture that fills a W x H frame. x and y (0 to 1) choose
// which side is kept, and zoom cuts closer.
export function coverPart(w, h, W, H, x = 0.5, y = 0.5, zoom = 1) {
  const scale = Math.max(W / w, H / h) * Math.max(1, zoom);
  const [width, height] = [Math.min(w, W / scale), Math.min(h, H / scale)];
  return { x: (w - width) * x, y: (h - height) * y, w: width, h: height };
}

export async function openPicture(file) {
  const tooBig = fileTooLarge(file, 50);
  if (tooBig) throw new Error(tooBig);
  let image;
  try { image = await fileToImage(file); } catch { throw new Error(`${file.name} could not be opened as a picture.`); }
  const vector = /svg/.test(file.type) || /\.svg$/i.test(file.name);
  let [width, height] = [image.naturalWidth, image.naturalHeight];
  if (!vector) {
    if (!(width && height)) throw new Error(`${file.name} could not be opened as a picture.`);
    return { source: image, width, height, vector };
  }
  if (!(width && height)) [width, height] = [512, 512]; // Firefox: an SVG without a size
  const scale = 2048 / Math.max(width, height);
  const canvas = makeCanvas(Math.max(1, Math.round(width * scale)), Math.max(1, Math.round(height * scale)));
  canvas.getContext("2d").drawImage(image, 0, 0, canvas.width, canvas.height);
  return { source: canvas, width: canvas.width, height: canvas.height, vector };
}

export function makeCanvas(width, height) {
  const canvas = document.createElement("canvas");
  canvas.width = width;
  canvas.height = height;
  return canvas;
}

// Draws part of a picture. Shrinking a lot in one step makes edges jagged, so it
// is halved until it is close to the right size.
export function drawPart(context, picture, part, x, y, w, h) {
  let from = picture.source;
  let at = part;
  while (at.w > w * 2 && at.h > h * 2) {
    const half = makeCanvas(Math.max(1, Math.round(at.w / 2)), Math.max(1, Math.round(at.h / 2)));
    half.getContext("2d").drawImage(from, at.x, at.y, at.w, at.h, 0, 0, half.width, half.height);
    from = half;
    at = { x: 0, y: 0, w: half.width, h: half.height };
  }
  context.imageSmoothingQuality = "high";
  context.drawImage(from, at.x, at.y, at.w, at.h, x, y, w, h);
}

export const wholePicture = (picture) => ({ x: 0, y: 0, w: picture.width, h: picture.height });
export const baseName = (name) => name.replace(/\.[^.]+$/, "") || "picture";
