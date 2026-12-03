// Set 5: Pocket Dev → Colors & UI (5) and Mobile (3).
const flat = (t) => t.replace(/\s+/g, ' ');
const all = async (h) => flat(await h.text('#tool-container'));

export const tests = [
  {
    app: 'dev', id: 'image-color-extractor', file: { sel: '#ice-file' },
    async run(h) {
      await h.upload('#ice-file', [{ kind: 'image', w: 300, h: 200, fill: '#3366cc', ink: false }]);
      await h.click('#ice-run').catch(() => {});
      await h.page.waitForTimeout(800);
      h.expect(/#?3366CC/i.test(await h.text('#ice-results')), `a solid #3366CC image should give #3366CC: ${flat(await h.text('#ice-results')).slice(0, 300)}`);
    },
  },
  {
    app: 'dev', id: 'gradient-generator',
    async run(h) {
      await h.setRange('#gg-angle', 90);
      const css = flat(await h.text('#gg-output'));
      h.expect(/linear-gradient\(\s*90deg/.test(css), `angle 90 should give linear-gradient(90deg…): ${css.slice(0, 200)}`);
      await h.click('#gg-preview');
      h.expect((await h.copied()).some((t) => /gradient\(/.test(t)), 'clicking the preview did not copy the CSS');
    },
  },
  {
    app: 'dev', id: 'color-converter',
    async run(h) {
      await h.fill('#cc-input', '#3366cc');
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#cc-results'));
      h.expect(/rgb\(51,\s?102,\s?204\)/.test(t), `#3366cc is rgb(51, 102, 204): ${t.slice(0, 300)}`);
      h.expect(/hsl\(220,\s?60%,\s?50%\)/.test(t), `#3366cc is hsl(220, 60%, 50%): ${t.slice(0, 300)}`);
      await h.fill('#cc-input', 'rgb(255, 0, 0)');
      await h.page.waitForTimeout(300);
      h.expect(/#FF0000/i.test(await h.text('#cc-results')), 'rgb(255, 0, 0) should convert to #FF0000');
      await h.fill('#cc-input', 'not a colour');
      await h.page.waitForTimeout(300);
      h.expect(!/NaN|undefined/.test(await all(h)), 'invalid input shows NaN or undefined');
    },
  },
  {
    app: 'dev', id: 'contrast-checker',
    async run(h) {
      await h.fill('#co-fg', '#777777');
      await h.fill('#co-bg', '#ffffff');
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#co-results'));
      h.expect(/4\.48/.test(t), `#777 on white is 4.48:1: ${t.slice(0, 300)}`);
      await h.fill('#co-fg', '#000000');
      await h.page.waitForTimeout(300);
      h.expect(/21(\.0+)?\s*:\s*1|21(\.0+)?:1/.test(flat(await h.text('#co-results'))), 'black on white should be 21:1');
    },
  },
  {
    app: 'dev', id: 'palette-generator',
    async run(h) {
      await h.fill('#pg-color', '#2B5797');
      await h.page.waitForTimeout(300);
      const chips = await h.count('#tool-container .color-chip');
      h.expect(chips >= 5, `expected a shade scale, got ${chips} chips`);
      h.expect(/#2B5797/i.test(await all(h)), 'the seed colour should appear in the palette');
      await h.click('#pg-copy-css');
      h.expect((await h.copied()).some((t) => /--[\w-]+:\s*#[0-9a-f]{6}/i.test(t)), 'Copy CSS vars did not copy CSS variables');
    },
  },
  {
    app: 'dev', id: 'mobile-density',
    async run(h) {
      await h.fill('#md-value', 24);
      await h.fill('#md-density', 3);
      await h.page.waitForTimeout(300);
      h.expect(/Custom \(3x\):\s*72\s?px/.test(await all(h)), '24dp at 3x should be 72px');
    },
  },
  {
    app: 'dev', id: 'flutter-color',
    async run(h) {
      await h.fill('#fc-hex', '#3366CC');
      await h.setRange('#fc-alpha', 50);
      await h.page.waitForTimeout(300);
      const t = await all(h);
      h.expect(/0x80?3366CC|0x7F3366CC/i.test(t), `#3366CC at 50% should be 0x803366CC (or 0x7F…): ${t.slice(0, 400)}`);
      await h.setRange('#fc-alpha', 100);
      await h.page.waitForTimeout(200);
      h.expect(/0xFF3366CC/i.test(await all(h)), 'at 100% it should be 0xFF3366CC');
    },
  },
  {
    app: 'dev', id: 'app-icon-sizes',
    async run(h) {
      const opts = await h.page.$$eval('#ais-platform option', (o) => o.map((x) => ({ v: x.value, t: x.text })));
      const ios = opts.find((o) => /ios|apple/i.test(o.t)) || opts[0];
      await h.select('#ais-platform', ios.v);
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#ais-output'));
      h.expect(/180x180/.test(t) && /1024x1024/.test(t), `iOS sizes should include 180 and 1024: ${t.slice(0, 300)}`);
    },
  },
];
