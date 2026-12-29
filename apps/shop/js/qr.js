// QR codes for links and short texts. The level says how much of the code may be
// damaged and still be read: L about 7%, M 15%, Q 25%, H 30%.
// For each level: its number in the code, then for each version (1 to 40) the
// correction bytes in a block and the number of blocks (ISO/IEC 18004, table 9).
const LEVELS = {
  L: [1, [7, 10, 15, 20, 26, 18, 20, 24, 30, 18, 20, 24, 26, 30, 22, 24, 28, 30, 28, 28, 28, 28, 30, 30, 26, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [1, 1, 1, 1, 1, 2, 2, 2, 2, 4, 4, 4, 4, 4, 6, 6, 6, 6, 7, 8, 8, 9, 9, 10, 12, 12, 12, 13, 14, 15, 16, 17, 18, 19, 19, 20, 21, 22, 24, 25]],
  M: [0, [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28],
    [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49]],
  Q: [3, [13, 22, 18, 26, 18, 24, 18, 22, 20, 24, 28, 26, 24, 20, 30, 24, 28, 28, 26, 30, 28, 30, 30, 30, 30, 28, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [1, 1, 2, 2, 4, 4, 6, 6, 8, 8, 8, 10, 12, 16, 12, 17, 16, 18, 21, 20, 23, 23, 25, 27, 29, 34, 34, 35, 38, 40, 43, 45, 48, 51, 53, 56, 59, 62, 65, 68]],
  H: [2, [17, 28, 22, 16, 22, 28, 26, 26, 24, 28, 24, 28, 22, 24, 24, 30, 28, 28, 26, 28, 30, 24, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30, 30],
    [1, 1, 2, 4, 4, 4, 5, 6, 8, 8, 11, 11, 16, 16, 18, 16, 19, 21, 25, 25, 25, 34, 30, 32, 35, 37, 40, 42, 45, 48, 51, 54, 57, 60, 63, 66, 70, 74, 77, 81]],
};

const bit = (value, i) => (value >>> i) & 1;

function rawModules(version) {
  let result = (16 * version + 128) * version + 64;
  if (version >= 2) {
    const align = Math.floor(version / 7) + 2;
    result -= (25 * align - 10) * align - 55;
    if (version >= 7) result -= 36;
  }
  return result;
}

function times(x, y) {
  let z = 0;
  for (let i = 7; i >= 0; i -= 1) z = (z << 1) ^ ((z >>> 7) * 0x11d) ^ (bit(y, i) * x);
  return z;
}
function divisor(degree) {
  const result = [...new Array(degree - 1).fill(0), 1];
  let root = 1;
  for (let i = 0; i < degree; i += 1) {
    for (let j = 0; j < degree; j += 1) { result[j] = times(result[j], root); if (j + 1 < degree) result[j] ^= result[j + 1]; }
    root = times(root, 2);
  }
  return result;
}
function remainder(data, by) {
  const result = by.map(() => 0);
  for (const byte of data) {
    const factor = byte ^ result.shift();
    result.push(0);
    by.forEach((value, i) => { result[i] ^= times(value, factor); });
  }
  return result;
}

function alignPlaces(version, size) {
  if (version === 1) return [];
  const amount = Math.floor(version / 7) + 2;
  const step = Math.floor((version * 8 + amount * 3 + 5) / (amount * 4 - 4)) * 2;
  const result = [6];
  for (let at = size - 7; result.length < amount; at -= step) result.splice(1, 0, at);
  return result;
}

const MASKS = [(x, y) => (x + y) % 2, (x, y) => y % 2, (x) => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2, (x, y) => ((x * y) % 2) + ((x * y) % 3), (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2, (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2];

function penalty(grid) {
  const size = grid.length;
  let result = 0;
  const line = (get) => {
    for (let a = 0; a < size; a += 1) {
      let run = 0;
      let text = "";
      for (let b = 0; b < size; b += 1) {
        const dark = get(a, b);
        run = b && dark === get(a, b - 1) ? run + 1 : 1;
        if (run === 5) result += 3; else if (run > 5) result += 1;
        text += dark ? 1 : 0;
      }
      for (const pattern of ["10111010000", "00001011101"]) for (let i = text.indexOf(pattern); i >= 0; i = text.indexOf(pattern, i + 1)) result += 40;
    }
  };
  line((a, b) => grid[a][b]);
  line((a, b) => grid[b][a]);
  let dark = 0;
  for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) {
    dark += grid[y][x] ? 1 : 0;
    if (x && y && grid[y][x] === grid[y - 1][x] && grid[y][x] === grid[y][x - 1] && grid[y][x] === grid[y - 1][x - 1]) result += 3;
  }
  return result + Math.floor(Math.abs((dark * 20) / (size * size) - 10)) * 10;
}

// Rows of true (dark) and false, without the empty edge of 4 that a QR code needs around it.
export function makeQr(text, level = "M") {
  const [levelBits, perBlock, blockCount] = LEVELS[level];
  const dataBytes = (version) => Math.floor(rawModules(version) / 8) - perBlock[version - 1] * blockCount[version - 1];
  const bytes = new TextEncoder().encode(text);
  let version = 1;
  const need = () => 4 + (version < 10 ? 8 : 16) + bytes.length * 8;
  while (version <= 40 && need() > dataBytes(version) * 8) version += 1;
  if (version > 40) throw new Error("This text is too long for a QR code.");
  const size = version * 4 + 17;

  const stream = [];
  const push = (value, length) => { for (let i = length - 1; i >= 0; i -= 1) stream.push(bit(value, i)); };
  push(4, 4);
  push(bytes.length, version < 10 ? 8 : 16);
  bytes.forEach((byte) => push(byte, 8));
  const room = dataBytes(version) * 8;
  push(0, Math.min(4, room - stream.length));
  push(0, (8 - (stream.length % 8)) % 8);
  for (let pad = 0xec; stream.length < room; pad ^= 0xec ^ 0x11) push(pad, 8);
  const data = Array.from({ length: stream.length / 8 }, (_, i) => stream.slice(i * 8, i * 8 + 8).reduce((sum, value) => (sum << 1) | value, 0));

  const raw = Math.floor(rawModules(version) / 8);
  const [blocks, extra] = [blockCount[version - 1], perBlock[version - 1]];
  const short = blocks - (raw % blocks);
  const shortLength = Math.floor(raw / blocks);
  const by = divisor(extra);
  const parts = [];
  for (let i = 0, at = 0; i < blocks; i += 1) {
    const length = shortLength - extra + (i < short ? 0 : 1);
    const piece = data.slice(at, at + length);
    at += length;
    parts.push({ piece, fix: remainder(piece, by) });
  }
  const all = [];
  for (let i = 0; i <= shortLength - extra; i += 1) for (const { piece } of parts) if (i < piece.length) all.push(piece[i]);
  for (let i = 0; i < extra; i += 1) for (const { fix } of parts) all.push(fix[i]);

  const grid = Array.from({ length: size }, () => new Array(size).fill(false));
  const fixed = Array.from({ length: size }, () => new Array(size).fill(false));
  const set = (x, y, dark) => { if (x >= 0 && y >= 0 && x < size && y < size) { grid[y][x] = Boolean(dark); fixed[y][x] = true; } };
  for (let i = 0; i < size; i += 1) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [size - 4, 3], [3, size - 4]]) for (let dy = -4; dy <= 4; dy += 1) for (let dx = -4; dx <= 4; dx += 1) { const far = Math.max(Math.abs(dx), Math.abs(dy)); set(cx + dx, cy + dy, far !== 2 && far !== 4); }
  const places = alignPlaces(version, size);
  places.forEach((x, i) => places.forEach((y, j) => {
    if ((!i && !j) || (!i && j === places.length - 1) || (i === places.length - 1 && !j)) return;
    for (let dy = -2; dy <= 2; dy += 1) for (let dx = -2; dx <= 2; dx += 1) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
  }));
  const format = (mask) => {
    const data5 = (levelBits << 3) | mask;
    let rest = data5;
    for (let i = 0; i < 10; i += 1) rest = (rest << 1) ^ ((rest >>> 9) * 0x537);
    const value = ((data5 << 10) | rest) ^ 0x5412;
    for (let i = 0; i <= 5; i += 1) set(8, i, bit(value, i));
    set(8, 7, bit(value, 6)); set(8, 8, bit(value, 7)); set(7, 8, bit(value, 8));
    for (let i = 9; i < 15; i += 1) set(14 - i, 8, bit(value, i));
    for (let i = 0; i < 8; i += 1) set(size - 1 - i, 8, bit(value, i));
    for (let i = 8; i < 15; i += 1) set(8, size - 15 + i, bit(value, i));
    set(8, size - 8, true);
  };
  format(0);
  if (version >= 7) {
    let rest = version;
    for (let i = 0; i < 12; i += 1) rest = (rest << 1) ^ ((rest >>> 11) * 0x1f25);
    const value = (version << 12) | rest;
    for (let i = 0; i < 18; i += 1) { const [a, b] = [size - 11 + (i % 3), Math.floor(i / 3)]; set(a, b, bit(value, i)); set(b, a, bit(value, i)); }
  }

  let at = 0;
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let step = 0; step < size; step += 1) for (let j = 0; j < 2; j += 1) {
      const x = right - j;
      const y = ((right + 1) & 2) === 0 ? size - 1 - step : step;
      if (!fixed[y][x] && at < all.length * 8) { grid[y][x] = Boolean(bit(all[at >>> 3], 7 - (at & 7))); at += 1; }
    }
  }
  const flip = (mask) => { for (let y = 0; y < size; y += 1) for (let x = 0; x < size; x += 1) if (!fixed[y][x] && MASKS[mask](x, y) === 0) grid[y][x] = !grid[y][x]; };
  let best = 0;
  let lowest = Infinity;
  for (let mask = 0; mask < 8; mask += 1) {
    flip(mask);
    format(mask);
    const score = penalty(grid);
    if (score < lowest) [best, lowest] = [mask, score];
    flip(mask);
  }
  flip(best);
  format(best);
  return grid;
}
