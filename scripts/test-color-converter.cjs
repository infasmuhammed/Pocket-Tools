const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const appPath = path.join(__dirname, "..", "apps", "dev", "js", "core.js");
const appSource = fs.readFileSync(appPath, "utf8");
const start = appSource.indexOf("function componentToHex");
const end = appSource.indexOf("function colorBlock");

if (start === -1 || end === -1 || end <= start) {
  throw new Error("Could not locate color utility block in apps/dev/js/core.js");
}

// core.js is an ES module; drop the export keywords so the slice runs in a plain vm context.
const colorUtilities = appSource.slice(start, end).replace(/^export /gm, "").replace(/export\s*$/, "");
const sandbox = {
  Math,
  Number,
  String,
  document: {
    createElement() {
      const context = { _fillStyle: "#000000" };
      Object.defineProperty(context, "fillStyle", {
        get() {
          return this._fillStyle;
        },
        set(value) {
          this._fillStyle = value === "black" || /^#?0{3,8}$/i.test(String(value)) ? "#000000" : "#000000";
        }
      });
      return { getContext: () => context };
    }
  }
};

vm.runInNewContext(`${colorUtilities}
this.api = { parseColor, rgbToHex, rgbToHsl };`, sandbox);

const { parseColor, rgbToHex, rgbToHsl } = sandbox.api;

function assertColor(input, expected) {
  assert.deepEqual(JSON.parse(JSON.stringify(parseColor(input))), expected, input);
}

function assertInvalid(input) {
  assert.equal(parseColor(input), null, input);
}

assertColor("#abc", { r: 170, g: 187, b: 204, a: 1 });
assertColor("#abcd", { r: 170, g: 187, b: 204, a: 221 / 255 });
assertColor("#11223344", { r: 17, g: 34, b: 51, a: 68 / 255 });
assertColor("rgb(255 0 0 / 50%)", { r: 255, g: 0, b: 0, a: 0.5 });
assertColor("hsl(0.5turn 100% 50%)", { r: 0, g: 255, b: 255, a: 1 });
assertColor("transparent", { r: 0, g: 0, b: 0, a: 0 });
assertColor("rebeccapurple", { r: 102, g: 51, b: 153, a: 1 });

assertInvalid("rgb(300, -20, 260)");
assertInvalid("rgb(100abc 0 0)");
assertInvalid("rgb(1, 2 3)");
assertInvalid("hsl(120, 200%, -10%)");
assertInvalid("hsl(120, 100, 50)");
assertInvalid("lab(50% 20 30)");

assert.equal(rgbToHex(25, -76, 25), "#190019");
assert.deepEqual(JSON.parse(JSON.stringify(rgbToHsl(0, 255, 255))), { h: 180, s: 100, l: 50 });

console.log("Color converter parser tests passed.");
