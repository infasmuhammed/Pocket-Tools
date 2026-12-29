// Set 11: Pocket Design. The 5 color tools shared with Pocket Dev run the same tests there.
import { DESIGN_FROM_DEV } from '../../../scripts/sync-qa-tools.mjs';
import { tests as colors } from './dev-colors-mobile.mjs';

const shared = colors.filter((t) => DESIGN_FROM_DEV.includes(t.id)).map((t) => ({ ...t, app: 'design' }));
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';
const svg = (inside, attributes = 'viewBox="0 0 24 12"') => `<svg xmlns="http://www.w3.org/2000/svg" ${attributes}>${inside}</svg>`;

// Reads the last download as a ZIP or ICO of PNG files: { name: [width, height, first pixel, middle pixel] }.
const inside = (h) => h.page.evaluate(async () => {
  const bytes = new Uint8Array(await window.__downloads.at(-1).blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const parts = {};
  const add = async (name, data) => {
    if (data[0] !== 0x89) { parts[name] = new TextDecoder().decode(data); return; }
    const picture = await createImageBitmap(new Blob([data], { type: 'image/png' }));
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const context = canvas.getContext('2d');
    context.drawImage(picture, 0, 0);
    parts[name] = [picture.width, picture.height, [...context.getImageData(0, 0, 1, 1).data], [...context.getImageData(picture.width >> 1, picture.height >> 1, 1, 1).data]];
  };
  const ico = async (data) => {
    const v = new DataView(data.buffer, data.byteOffset);
    for (let i = 0; i < v.getUint16(4, true); i += 1) {
      const at = 6 + i * 16;
      await add(`ico-${data[at]}`, data.slice(v.getUint32(at + 12, true), v.getUint32(at + 12, true) + v.getUint32(at + 8, true)));
    }
  };
  if (view.getUint32(0) !== 0x504b0304) { await ico(bytes); return parts; }
  let at = 0;
  while (view.getUint32(at) === 0x504b0304) {
    const [size, nameLength] = [view.getUint32(at + 18, true), view.getUint16(at + 26, true)];
    const name = new TextDecoder().decode(bytes.slice(at + 30, at + 30 + nameLength));
    const data = bytes.slice(at + 30 + nameLength, at + 30 + nameLength + size);
    if (name.endsWith('.ico')) await ico(data); else await add(name, data);
    at += 30 + nameLength + size;
  }
  return parts;
});
const near = (pixel, [r, g, b, a = 255]) => pixel && [r, g, b, a].every((value, i) => Math.abs(pixel[i] - value) <= 6);

const own = [
  {
    app: 'design', id: 'favicon-maker', empty: PRIMARY, file: { sel: '#fm-file' },
    async run(h) {
      await h.fill('#fm-text', 'Pocket');
      const letters = await h.download(() => h.click('#fm-ico'));
      h.expect(letters?.name === 'favicon.ico', `name: ${letters?.name}`);
      let files = await inside(h);
      h.expect(['ico-16', 'ico-32', 'ico-48'].every((name) => files[name]?.[0] === Number(name.slice(4))), `ico sizes: ${JSON.stringify(files)}`);
      h.expect(files['ico-48']?.[2][3] === 0, 'rounded corners must be see-through');
      await h.select('#fm-kind', 'picture');
      h.expect(await h.page.locator('#fm-download').isDisabled(), 'needs a picture first');
      await h.upload('#fm-file', [{ kind: 'image', w: 300, h: 200, fill: '#cc2200', ink: false }]);
      h.expect(/300 x 200/.test(await h.text('#fm-note')) && /not square/.test(await h.text('#fm-note')), `note: ${await h.text('#fm-note')}`);
      await h.check('#fm-clear');
      await h.fill('#fm-padding', 0);
      await h.fill('#fm-name', 'My Site');
      const zip = await h.download(() => h.click('#fm-download'));
      h.expect(zip?.name === 'favicons.zip' && zip.zip, `zip: ${JSON.stringify(zip)}`);
      files = await inside(h);
      const expected = { 'favicon-96x96.png': 96, 'apple-touch-icon.png': 180, 'icon-192.png': 192, 'icon-512.png': 512, 'icon-maskable-512.png': 512, 'ico-16': 16, 'ico-32': 32, 'ico-48': 48 };
      for (const [name, size] of Object.entries(expected)) h.expect(files[name]?.[0] === size && files[name][1] === size && near(files[name][3], [204, 34, 0]), `${name}: ${JSON.stringify(files[name])}`);
      h.expect(files['icon-512.png'][2][3] === 0, 'the corner should be see-through');
      h.expect(near(files['apple-touch-icon.png'][2], [31, 95, 208]) && near(files['icon-maskable-512.png'][2], [31, 95, 208]), 'phone icons need a background');
      h.expect(JSON.parse(files['site.webmanifest']).name === 'My Site' && /apple-touch-icon/.test(files['head-tags.txt']), 'manifest or tags');
      await h.click('#fm-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('<link rel="icon"'), 'Copy tags');
      await h.upload('#fm-file', [{ kind: 'text', name: 'a.svg', type: 'image/svg+xml', text: svg('<rect width="24" height="12" fill="#00aa00"/>') }]);
      await h.download(() => h.click('#fm-ico'));
      files = await inside(h);
      h.expect(near(files['ico-32']?.[3], [0, 170, 0]), `an SVG without a size: ${JSON.stringify(files)}`);
      await h.upload('#fm-file', [{ kind: 'text', name: 'broken.png', type: 'image/png', text: 'no' }]);
      h.expect(/Choose a picture/.test(await h.text('#fm-note')), 'a broken picture must not be used');
    },
  },
  {
    app: 'design', id: 'svg-to-png', empty: PRIMARY, imperfect: false, file: { sel: '#sv-file' },
    allowConsole: [/XML Parsing Error/], // Firefox logs broken XML by itself
    async run(h) {
      await h.fill('#sv-code', svg('<rect width="12" height="12" fill="#ff0000"/>'));
      await h.waitText('#sv-status', /1 picture ready/);
      let file = await h.download(() => h.click('#sv-download'));
      h.expect(file?.name === 'picture.png' && file.image?.w === 1024 && file.image.h === 512 && file.image.alpha, `png: ${JSON.stringify(file)}`);
      await h.select('#sv-type', 'jpg');
      await h.select('#sv-size', '2');
      await h.waitText('#sv-list', /48 x 24/);
      file = await h.download(() => h.click('#sv-download'));
      h.expect(file?.name === 'picture.jpg' && file.type === 'image/jpeg' && file.image?.w === 48 && !file.image.alpha, `jpg: ${JSON.stringify(file)}`);
      // Code copied from a web page: no xmlns, and not valid XML.
      await h.fill('#sv-code', '<svg viewBox="0 0 10 10" hidden><circle cx=5 cy=5 r=5><text>Hi</text></svg>');
      await h.waitText('#sv-list', /20 x 20/);
      h.expect(/font/.test(await h.text('#sv-list')), 'should mention the font');
      // Scripts inside must not run, and nothing may be fetched.
      await h.fill('#sv-code', svg('<script>window.top.__ran = 1</script><image href="https://example.com/a.png" width="5" height="5"/><rect width="4" height="4"/>', 'width="1in" height="1in" onload="window.__ran = 1"'));
      await h.waitText('#sv-list', /192 x 192/);
      h.expect(/left out/.test(await h.text('#sv-list')) && !await h.page.evaluate(() => window.__ran), 'outside files are left out and scripts do not run');
      await h.fill('#sv-code', 'hello');
      await h.waitText('#sv-list', /not SVG code/);
      h.expect(await h.page.locator('#sv-download').isDisabled(), 'nothing to download');
      await h.select('#sv-type', 'png');
      await h.upload('#sv-file', [
        { kind: 'text', name: 'icon.svg', type: 'image/svg+xml', text: svg('<rect width="24" height="12" fill="#0000ff"/>') },
        { kind: 'text', name: 'icon.svg', type: 'image/svg+xml', text: svg('<rect width="24" height="12" fill="#00ff00"/>') },
        { kind: 'text', name: 'bad.svg', type: 'image/svg+xml', text: '<html></html>' },
      ]);
      await h.waitText('#sv-status', /2 pictures ready\. 1 could not/);
      await h.download(() => h.click('#sv-download'));
      const files = await inside(h);
      h.expect(near(files['icon.png']?.[3], [0, 0, 255]) && near(files['icon-2.png']?.[3], [0, 255, 0]), `zip: ${JSON.stringify(files)}`);
    },
  },
  {
    app: 'design', id: 'color-blindness', empty: PRIMARY, file: { sel: '#cb-file' },
    async run(h) {
      h.expect(/#D62728 and #2CA02C look alike to green-blind people/.test(await h.text('#cb-notes')), `red and green: ${await h.text('#cb-notes')}`);
      await h.clickText('color-blind friendly');
      h.expect(/No two colors look alike/.test(await h.text('#cb-status')), 'the friendly set should pass');
      await h.fill('#cb-colors', 'tomato\n<b>x</b>');
      h.expect(/"<b>x<\/b>"/.test(await h.text('#cb-notes')), 'should say what was not read');
      await h.upload('#cb-file', [{ kind: 'image', w: 2000, h: 1000, fill: '#ff0000', ink: false }]);
      await h.waitFor(() => document.querySelectorAll('#cb-pictures canvas').length === 5, null, { what: 'five pictures' });
      await h.waitText('#cb-picture-status', /1600 x 800/);
      const colors = await h.page.evaluate(() => [...document.querySelectorAll('#cb-pictures canvas')].map((c) => [...c.getContext('2d').getImageData(9, 9, 1, 1).data]));
      h.expect(near(colors[0], [255, 0, 0]) && near(colors[1], [94, 94, 13]) && near(colors[2], [147, 147, 0]) && near(colors[4], [127, 127, 127]), `colors: ${JSON.stringify(colors)}`);
      const file = await h.download(() => h.page.locator('#cb-pictures button').first().click());
      h.expect(/-protan\.png$/.test(file?.name) && file.image?.w === 1600, `download: ${JSON.stringify(file)}`);
      await h.upload('#cb-file', [{ kind: 'text', name: 'x.png', type: 'image/png', text: 'no' }]);
      await h.waitText('#cb-picture-status', /could not be opened/);
    },
  },
  {
    app: 'design', id: 'shadow-maker', empty: PRIMARY,
    async run(h) {
      await h.clickText('Sharp');
      h.expect(await h.text('#sh-output') === 'box-shadow: 6px 6px 0 #000000;', `sharp: ${await h.text('#sh-output')}`);
      await h.fill('#sh-x-0', -4);
      await h.fill('#sh-opacity-0', 50);
      await h.click('#sh-add');
      await h.check('#sh-inset-1');
      const shown = await h.page.evaluate(() => getComputedStyle(document.querySelector('#sh-box')).boxShadow);
      h.expect(/-4px 6px 0px 0px/.test(shown) && /inset/.test(shown), `preview: ${shown}`);
      await h.click('#sh-copy');
      h.expect(/^box-shadow: -4px 6px 0 rgba\(0, 0, 0, 0\.5\),\n {2}inset 0 4px 12px/.test((await h.copied()).at(-1)), `copied: ${(await h.copied()).at(-1)}`);
      await h.select('#sh-kind', 'drop');
      h.expect(/^filter: drop-shadow\(-4px 6px 0 rgba/.test(await h.text('#sh-output')) && /inside shadows/.test(await h.text('#sh-note')), 'drop-shadow');
      h.expect(/drop-shadow/.test(await h.page.evaluate(() => getComputedStyle(document.querySelector('#sh-box')).filter)), 'the preview should use the filter');
      await h.click('[data-remove="0"]');
      await h.click('[data-remove="0"]');
      h.expect(await h.text('#sh-output') === 'filter: none;', 'no shadows left');
    },
  },
  {
    app: 'design', id: 'type-scale', empty: PRIMARY,
    async run(h) {
      h.expect(/--text-0: clamp\(1rem, [\d.]+rem \+ [\d.]+vw, 1\.125rem\);/.test(await h.text('#ts-output')), `css: ${await h.text('#ts-output')}`);
      // The browser must agree with the preview, on both screens and in between.
      const agree = await h.page.evaluate(() => {
        const css = document.querySelector('#ts-output').textContent;
        const value = /--text-5: ([^;]+);/.exec(css)[1].replace(/([\d.]+)vw/, (_, n) => `${n * 8}px`); // as if 800 px wide
        const probe = document.body.appendChild(Object.assign(document.createElement('i'), { textContent: 'x' }));
        probe.style.fontSize = value;
        const size = parseFloat(getComputedStyle(probe).fontSize);
        probe.remove();
        const slider = document.querySelector('#ts-width');
        slider.value = 800;
        slider.dispatchEvent(new Event('input', { bubbles: true }));
        return [size, parseFloat(document.querySelector('#ts-preview .dz-line').style.fontSize)];
      });
      h.expect(Math.abs(agree[0] - agree[1]) < 0.2, `browser ${agree[0]}, preview ${agree[1]}`);
      await h.select('#ts-ratio-to', '1.618');
      h.expect(/2\.5 times/.test(await h.text('#ts-checks')), 'should warn about zooming');
      await h.fill('#ts-text', '<b>Hi</b>');
      h.expect(await h.text('#ts-preview .dz-line') === '<b>Hi</b>', 'the text must show as typed');
      const file = await h.download(() => h.click('#ts-download'));
      h.expect(file?.name === 'type-scale.css' && /:root/.test(file.text), 'download');
      await h.click('#ts-copy');
      h.expect(/^:root/.test((await h.copied()).at(-1)), 'Copy');
    },
  },
];

export const tests = [...own, ...shared];
