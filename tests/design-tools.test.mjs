// Pocket Design: the files and code people will use in their own work.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { crc32, makeIco, makeZip, uniqueName } from '../apps/design/js/files.js';
import { CLOSE, TYPES, closePairs, distance, readColors, simulateColor } from '../apps/design/js/tools/color-blindness.js';
import { HEAD_TAGS, PICTURES, makeManifest, placeIn } from '../apps/design/js/tools/favicon-maker.js';
import { PRESETS, leftOut, rgba, shadowCss } from '../apps/design/js/tools/shadow-maker.js';
import { lengthToPx, naturalSize, outputSize } from '../apps/design/js/tools/svg-to-png.js';
import { checkScale, fluidSize, makeScale, scaleCss, sizeAt } from '../apps/design/js/tools/type-scale.js';

const hex = (value) => ({ r: Number.parseInt(value.slice(1, 3), 16), g: Number.parseInt(value.slice(3, 5), 16), b: Number.parseInt(value.slice(5, 7), 16) });
const type = (id) => TYPES.find((item) => item.id === id);

test('ZIP files: right checksums, sizes and places', () => {
  const text = 'héllo '.repeat(50);
  const zip = Buffer.from(makeZip([{ name: 'a.txt', bytes: text }, { name: 'é.bin', bytes: new Uint8Array([1, 2, 3]) }], new Date(2026, 11, 27, 10, 20, 30)));
  assert.equal(crc32(Buffer.from('123456789')), 0xcbf43926);
  assert.equal(crc32(Buffer.from(text)), zlib.crc32(text));
  const end = zip.length - 22;
  assert.equal(zip.readUInt32LE(end), 0x06054b50);
  assert.equal(zip.readUInt16LE(end + 10), 2);
  let at = zip.readUInt32LE(end + 16);
  const names = [];
  for (let i = 0; i < 2; i += 1) {
    assert.equal(zip.readUInt32LE(at), 0x02014b50);
    const [crc, size, nameLength, local] = [zip.readUInt32LE(at + 16), zip.readUInt32LE(at + 24), zip.readUInt16LE(at + 28), zip.readUInt32LE(at + 42)];
    names.push(zip.subarray(at + 46, at + 46 + nameLength).toString());
    assert.equal(zip.readUInt32LE(local), 0x04034b50);
    const data = zip.subarray(local + 30 + nameLength, local + 30 + nameLength + size);
    assert.equal(crc32(data), crc);
    at += 46 + nameLength;
  }
  assert.deepEqual(names, ['a.txt', 'é.bin']);
  assert.equal(at, end);
  const used = new Set();
  assert.deepEqual(['a.png', 'A.png', 'a.png'].map((name) => uniqueName(name, used)), ['a.png', 'A-2.png', 'a-3.png']);
});

test('ICO files: one entry for each size, 0 for 256', () => {
  const ico = Buffer.from(makeIco([{ size: 16, bytes: new Uint8Array([1, 2]) }, { size: 256, bytes: new Uint8Array([3, 4, 5]) }]));
  assert.deepEqual([ico.readUInt16LE(0), ico.readUInt16LE(2), ico.readUInt16LE(4)], [0, 1, 2]);
  assert.deepEqual([ico[6], ico[7], ico[22], ico[23]], [16, 16, 0, 0]);
  assert.deepEqual([ico.readUInt32LE(14), ico.readUInt32LE(18), ico.readUInt32LE(30), ico.readUInt32LE(34)], [2, 38, 3, 40]);
  assert.deepEqual([...ico.subarray(38)], [1, 2, 3, 4, 5]);
});

test('favicons: Android never cuts anything off, and every file is linked', () => {
  for (const [w, h] of [[100, 100], [400, 100], [90, 300]]) {
    const at = placeIn(w, h, 512, 0, true);
    assert.ok(Math.hypot(at.w / 2, at.h / 2) <= 512 * 0.4 + 0.01, 'the corners must be inside the safe circle');
    assert.ok(Math.abs(at.x + at.w / 2 - 256) < 0.01 && Math.abs(at.y + at.h / 2 - 256) < 0.01);
  }
  assert.deepEqual(placeIn(200, 100, 100, 10), { x: 10, y: 30, w: 80, h: 40 });
  const manifest = JSON.parse(makeManifest(' My "Site" ', '#123456'));
  assert.equal(manifest.name, 'My "Site"');
  assert.ok(!('name' in JSON.parse(makeManifest('', '#123456'))));
  const names = new Set(PICTURES.map((picture) => picture.name));
  for (const icon of manifest.icons) assert.ok(names.has(icon.src.slice(1)), icon.src);
  for (const [, file] of HEAD_TAGS.matchAll(/href="\/([^"]+)"/g)) assert.ok(names.has(file) || ['favicon.ico', 'site.webmanifest'].includes(file), file);
});

test('SVG sizes: units, missing sizes and limits', () => {
  assert.equal(lengthToPx('1in'), 96);
  assert.equal(Math.round(lengthToPx('25.4mm')), 96);
  for (const bad of ['100%', 'auto', '-5', '0', '', null]) assert.equal(lengthToPx(bad), 0, String(bad));
  assert.deepEqual(naturalSize({ viewBox: '0 0 24 12' }), { width: 24, height: 12 });
  assert.deepEqual(naturalSize({ width: '48', viewBox: '0,0,24,12' }), { width: 48, height: 24 });
  assert.deepEqual(naturalSize({ width: '100%', height: '100%', viewBox: '0 0 10 20' }), { width: 10, height: 20 });
  assert.deepEqual(naturalSize({}), { width: 300, height: 150 });
  assert.deepEqual(outputSize({ width: 24, height: 12 }, 'width', 1024), { width: 1024, height: 512, limited: false });
  assert.deepEqual(outputSize({ width: 24, height: 12 }, '2'), { width: 48, height: 24, limited: false });
  const big = outputSize({ width: 100, height: 100 }, 'width', 8192);
  assert.ok(big.limited && big.width * big.height <= 16777216, JSON.stringify(big));
});

test('shadows: valid CSS, and nothing a kind of shadow does not know', () => {
  assert.equal(rgba('#FF8000', 25), 'rgba(255, 128, 0, 0.25)');
  assert.equal(shadowCss(PRESETS.sharp), 'box-shadow: 6px 6px 0 #000000;');
  assert.equal(shadowCss(PRESETS.pressed), 'box-shadow: inset 0 2px 6px rgba(0, 0, 0, 0.2);');
  assert.equal(shadowCss([]), 'box-shadow: none;');
  assert.equal(shadowCss(PRESETS.pressed, 'text'), 'text-shadow: none;');
  assert.equal(shadowCss(PRESETS.outline, 'drop'), 'filter: drop-shadow(0 0 0 rgba(0, 0, 0, 0.12))\n  drop-shadow(0 2px 6px rgba(0, 0, 0, 0.08));');
  assert.match(leftOut(PRESETS.outline, 'text'), /no spread, so that is/);
  assert.equal(leftOut(PRESETS.outline, 'box'), '');
});

test('type scale: clamp() gives the right size on both screens', () => {
  // The worked example in Smashing Magazine: 16 to 48 px between 320 and 1280 px.
  assert.equal(fluidSize(16, 48, 320, 1280), 'clamp(1rem, 0.3333rem + 3.3333vw, 3rem)');
  assert.equal(fluidSize(16, 16, 320, 1280), '1rem');
  const at = (css, width) => {
    const [, min, start, sign, slope, max] = /clamp\(([\d.]+)rem, ([\d.-]+)rem ([+-]) ([\d.]+)vw, ([\d.]+)rem\)/.exec(css);
    return Math.min(Math.max(Number(start) * 16 + (sign === '-' ? -1 : 1) * Number(slope) * (width / 100), Number(min) * 16), Number(max) * 16);
  };
  const options = { from: 16, to: 18, ratioFrom: 1.2, ratioTo: 1.25, narrow: 360, wide: 1240, up: 5, down: 1 };
  const steps = makeScale(options);
  assert.equal(steps.length, 7);
  for (const step of steps) {
    for (const width of [200, 360, 800, 1240, 2000]) assert.ok(Math.abs(at(step.value, width) - sizeAt(step, width, options)) < 0.05, `${step.value} at ${width}`);
  }
  // A size that gets smaller must still have its limits in the right order.
  assert.match(fluidSize(20, 12, 360, 1240), /^clamp\(0\.75rem, [\d.]+rem - [\d.]+vw, 1\.25rem\)$/);
  assert.deepEqual(checkScale(steps, options), ['1 size is under 12 px, which is hard to read.'].filter(() => steps.some((s) => s.from < 12)));
  assert.match(checkScale(makeScale({ ...options, ratioFrom: 1.067, ratioTo: 1.5 }), options)[0], /2\.5 times/);
  assert.match(checkScale(steps, { narrow: 900, wide: 900 })[0], /wider/);
  assert.match(scaleCss(steps), /h1 \{ font-size: var\(--text-5\); \}[\s\S]*h5 \{ font-size: var\(--text-1\); \}\n$/);
});

test('color blindness: grays stay gray, and known problem colors are found', () => {
  for (const item of TYPES) {
    for (const value of ['#000000', '#ffffff', '#808080']) {
      const seen = simulateColor(hex(value), item);
      assert.ok(distance(seen, hex(value)) < 1, `${item.id} ${value} ${JSON.stringify(seen)}`);
    }
  }
  const [red, green] = [hex('#d62728'), hex('#2ca02c')];
  assert.ok(distance(simulateColor(red, type('deutan')), simulateColor(green, type('deutan'))) < CLOSE);
  assert.ok(distance(simulateColor(hex('#ffff00'), type('tritan')), simulateColor(hex('#ffffff'), type('tritan'))) < CLOSE);
  // Okabe and Ito made this set so that everyone can tell the colors apart.
  const safe = ['#000000', '#e69f00', '#56b4e9', '#009e73', '#f0e442', '#0072b2', '#d55e00', '#cc79a7'].map(hex);
  assert.deepEqual(closePairs(safe).filter((pair) => pair.type.id !== 'gray'), []);
  // Two colors that everyone sees as the same are not reported.
  assert.deepEqual(closePairs([hex('#101010'), hex('#111111')]), []);
});

test('color blindness: reads colors however they are written', () => {
  globalThis.document ??= {};
  const { colors, wrong } = readColors('#f00, rgb(0, 128, 0)\nhsl(240, 100%, 50%); #12345');
  assert.deepEqual(colors.map(({ r, g, b }) => [r, g, b]), [[255, 0, 0], [0, 128, 0], [0, 0, 255]]);
  assert.deepEqual(wrong, ['#12345']);
});
