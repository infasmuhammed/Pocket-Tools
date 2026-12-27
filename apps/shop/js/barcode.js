// EAN-13, UPC-A, EAN-8 and Code 128. A code becomes a text of 1 (bar) and 0 (space).
const LEFT = ["0001101", "0011001", "0010011", "0111101", "0100011", "0110001", "0101111", "0111011", "0110111", "0001011"];
const RIGHT = LEFT.map((code) => code.replace(/./g, (bit) => (bit === "1" ? "0" : "1")));
const EVEN = RIGHT.map((code) => [...code].reverse().join(""));
// Which of the first six digits use the even set. This is how the first digit of EAN-13 is written.
const PARITY = ["000000", "001011", "001101", "001110", "010011", "011001", "011100", "010101", "010110", "011010"];

// Widths of bars and spaces for the values 0 to 106. 103 to 105 are the starts and 106 is the stop.
const WIDTHS = "212222 222122 222221 121223 121322 131222 122213 122312 132212 221213 221312 231212 112232 122132 122231 113222 123122 123221 223211 221132 221231 213212 223112 312131 311222 321122 321221 312212 322112 322211 212123 212321 232121 111323 131123 131321 112313 132113 132311 211313 231113 231311 112133 112331 132131 113123 113321 133121 313121 211331 231131 213113 213311 213131 311123 311321 331121 312113 312311 332111 314111 221411 431111 111224 111422 121124 121421 141122 141221 112214 112412 122114 122411 142112 142211 241211 221114 413111 241112 134111 111242 121142 121241 114212 124112 124211 411212 421112 421211 212141 214121 412121 111143 111341 131141 114113 114311 411113 411311 113141 114131 311141 411131 211412 211214 211232 2331112".split(" ");
const START_B = 104;
const START_C = 105;
const TO_C = 99;
const TO_B = 100;

// GS1: from the right, digits count three times and once in turn.
export function checkDigit(digits) {
  const sum = [...digits].reverse().reduce((total, digit, i) => total + Number(digit) * (i % 2 ? 1 : 3), 0);
  return String((10 - (sum % 10)) % 10);
}

function retail(text, length, name) {
  const digits = text.replace(/[\s-]/g, "");
  if (!/^\d+$/.test(digits)) throw new Error(`${name} holds only digits.`);
  if (digits.length === length - 1) return digits + checkDigit(digits);
  if (digits.length !== length) throw new Error(`${name} needs ${length} digits, and this has ${digits.length}.`);
  const right = checkDigit(digits.slice(0, -1));
  if (digits.at(-1) !== right) throw new Error(`The last digit should be ${right}, so there is a typing mistake somewhere.`);
  return digits;
}

const ean13 = (digits) => `101${[...digits.slice(1, 7)].map((digit, i) => (PARITY[digits[0]][i] === "1" ? EVEN : LEFT)[digit]).join("")}01010${[...digits.slice(7)].map((digit) => RIGHT[digit]).join("")}101`;

// Pairs of digits are packed together where that makes the barcode shorter.
export function code128Values(text) {
  const values = [];
  let packed = null;
  for (let i = 0; i < text.length;) {
    const run = /^\d*/.exec(text.slice(i))[0].length;
    const edge = i === 0 || i + run === text.length;
    if (packed ? run >= 2 : run >= (i === 0 && run === text.length ? 2 : edge ? 4 : 6) && (run % 2 === 0 || packed !== null || i > 0)) {
      if (run % 2 && !packed) { values.push(text.charCodeAt(i) - 32); i += 1; }
      if (!packed) values.push(values.length ? TO_C : START_C);
      packed = true;
      const pairs = Math.floor((/^\d*/.exec(text.slice(i))[0].length) / 2);
      for (let k = 0; k < pairs; k += 1, i += 2) values.push(Number(text.slice(i, i + 2)));
    } else {
      if (packed !== false) values.push(values.length ? TO_B : START_B);
      packed = false;
      values.push(text.charCodeAt(i) - 32);
      i += 1;
    }
  }
  values.push(values.reduce((sum, value, i) => sum + value * (i || 1), 0) % 103, 106);
  return values;
}

const bits = (values) => values.map((value) => [...WIDTHS[value]].map((width, i) => (i % 2 ? "0" : "1").repeat(Number(width))).join("")).join("");

// GS1 gives 0.264 mm as the thinnest bar for EAN and UPC in shops. quiet is the empty space on
// each side, counted in thin bars.
export const KINDS = {
  ean13: { name: "EAN-13", quiet: [11, 7], thinnest: 0.264 },
  upca: { name: "UPC-A", quiet: [9, 9], thinnest: 0.264 },
  ean8: { name: "EAN-8", quiet: [7, 7], thinnest: 0.264 },
  code128: { name: "Code 128", quiet: [10, 10], thinnest: 0.2 },
};

export function encode(kind, input) {
  const text = String(input || "").trim();
  if (!text) throw new Error("The code is empty.");
  if (kind === "ean13") {
    const digits = retail(text, 13, "EAN-13");
    return { modules: ean13(digits), text: `${digits[0]} ${digits.slice(1, 7)} ${digits.slice(7)}`, code: digits };
  }
  if (kind === "upca") {
    const digits = retail(text, 12, "UPC-A");
    return { modules: ean13(`0${digits}`), text: `${digits[0]} ${digits.slice(1, 6)} ${digits.slice(6, 11)} ${digits[11]}`, code: digits };
  }
  if (kind === "ean8") {
    const digits = retail(text, 8, "EAN-8");
    return { modules: `101${[...digits.slice(0, 4)].map((digit) => LEFT[digit]).join("")}01010${[...digits.slice(4)].map((digit) => RIGHT[digit]).join("")}101`, text: `${digits.slice(0, 4)} ${digits.slice(4)}`, code: digits };
  }
  if (!/^[ -~]+$/.test(text)) throw new Error("Code 128 holds only plain English letters, digits and signs.");
  if (text.length > 60) throw new Error("This code is too long for a label. Use 60 characters or fewer.");
  return { modules: bits(code128Values(text)), text, code: text };
}
