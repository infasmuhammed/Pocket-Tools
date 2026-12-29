// Set 12: Pocket Creator.
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';
// Reads the last download as a ZIP of pictures: { name: [width, height, middle pixel, bottom right pixel] }.
const inside = (h) => h.page.evaluate(async () => {
  const bytes = new Uint8Array(await window.__downloads.at(-1).blob.arrayBuffer());
  const view = new DataView(bytes.buffer);
  const parts = {};
  const add = async (name, data) => {
    const picture = await createImageBitmap(new Blob([data]));
    const canvas = new OffscreenCanvas(picture.width, picture.height);
    const context = canvas.getContext('2d');
    context.drawImage(picture, 0, 0);
    const at = (x, y) => [...context.getImageData(Math.floor(x), Math.floor(y), 1, 1).data];
    parts[name] = [picture.width, picture.height, at(picture.width / 2, picture.height / 2), at(picture.width * 0.9, picture.height * 0.9)];
  };
  if (view.getUint32(0) !== 0x504b0304) { await add('one', bytes); return parts; }
  let at = 0;
  while (view.getUint32(at) === 0x504b0304) {
    const [size, nameLength] = [view.getUint32(at + 18, true), view.getUint16(at + 26, true)];
    await add(new TextDecoder().decode(bytes.slice(at + 30, at + 30 + nameLength)), bytes.slice(at + 30 + nameLength, at + 30 + nameLength + size));
    at += 30 + nameLength + size;
  }
  return parts;
});
const near = (pixel, [r, g, b]) => pixel && [r, g, b].every((value, i) => Math.abs(pixel[i] - value) <= 12);
const svg = (width, height, inner) => ({ kind: 'text', name: 'wide.svg', type: 'image/svg+xml', text: `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}">${inner}</svg>` });

export const tests = [
  {
    app: 'creator', id: 'caption-checker', empty: PRIMARY,
    async run(h) {
      await h.fill('#cc-text', `${'word '.repeat(70)}#one #two https://example.com/a/b/c 😀`);
      await h.waitText('#cc-results', /Too long by/);
      const row = (id) => h.text(`#cc-results [data-place="${id}"]`);
      h.expect(/386 of 280\. ⚠ Too long by 106/.test(await row('x')), `x: ${await row('x')}`);
      h.expect(/2 hashtags, but only the first/.test(await row('threads')) && /✓ Fits/.test(await row('linkedin')), 'Threads or LinkedIn');
      h.expect(await h.count('#cc-posts li') === 2 && /1\/2$/.test(await h.text('#cc-posts li pre')), `thread: ${await h.text('#cc-posts')}`);
      await h.click('[data-post="1"]');
      h.expect(/2\/2$/.test((await h.copied()).at(-1)), 'copy the second post');
      await h.click('#cc-numbers');
      h.expect(!/1\/2/.test(await h.text('#cc-posts')), 'numbers off');
      await h.fill('#cc-text', '<img src=x onerror="window.__ran=1">');
      await h.waitText('#cc-thread-note', /fits in one/);
      h.expect(!await h.page.evaluate(() => window.__ran) && /<img/.test(await h.text('#cc-posts')), 'text must show as typed');
      await h.click('#cc-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('<img'), 'Copy');
    },
  },
  {
    app: 'creator', id: 'hashtag-sets', empty: PRIMARY,
    async run(h) {
      await h.fill('#ht-text', 'street food, travel, #Travel, 2026');
      h.expect(await h.text('#ht-output') === '#StreetFood #travel', `output: ${await h.text('#ht-output')}`);
      h.expect(/1 repeated/.test(await h.text('#ht-note')) && /Left out 2026/.test(await h.text('#ht-note')), `note: ${await h.text('#ht-note')}`);
      await h.click('#ht-copy');
      h.expect((await h.copied()).at(-1) === '#StreetFood #travel', 'Copy');
      await h.fill('#ht-name', '<b>Trips</b>');
      await h.click('#ht-save');
      await h.fill('#ht-text', '');
      await h.page.reload();
      await h.page.locator('#ht-sets li').waitFor();
      h.expect(/<b>Trips<\/b>/.test(await h.text('#ht-sets')), 'the set must stay after a reload, and show as typed');
      await h.click('[data-use="0"]');
      h.expect(await h.value('#ht-text') === '#StreetFood #travel', 'Use');
      await h.fill('#ht-text', 'beach');
      await h.click('[data-add="0"]');
      h.expect(await h.text('#ht-output') === '#beach #StreetFood #travel', `Add: ${await h.text('#ht-output')}`);
      await h.select('#ht-most', '1');
      h.expect(await h.text('#ht-output') === '#beach', 'How many');
      await h.click('[data-delete="0"]');
      h.expect(await h.count('#ht-sets li') === 0 && /No saved sets/.test(await h.text('#ht-empty')), 'Delete');
    },
  },
  {
    app: 'creator', id: 'thumbnail-maker', empty: PRIMARY, file: { sel: '#tm-file' },
    async run(h) {
      await h.upload('#tm-file', [{ kind: 'image', w: 2000, h: 1000, fill: '#2266cc', ink: false }]);
      await h.waitFor(() => !document.querySelector('#tm-x').disabled, null, { what: 'the picture' });
      await h.fill('#tm-text', 'HI');
      await h.select('#tm-place', 'mc');
      await h.setRange('#tm-letters', 60);
      const jpg = await h.download(() => h.click('#tm-jpg'));
      h.expect(jpg?.name.endsWith('-thumbnail.jpg') && jpg.type === 'image/jpeg' && jpg.image?.w === 1280 && jpg.image.h === 720, `jpg: ${JSON.stringify(jpg)}`);
      const parts = await inside(h);
      h.expect(near(parts.one[3], [34, 102, 204]), `the picture should fill it: ${JSON.stringify(parts)}`);
      const white = () => h.page.evaluate(() => { const c = document.querySelector('#tm-preview canvas'); const d = c.getContext('2d').getImageData(0, 0, c.width, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 240 && d[i + 1] > 240 && d[i + 2] > 240) n += 1; return n; });
      h.expect(await white() > 5000, `letters: ${await white()}`);
      await h.select('#tm-place', 'br');
      await h.waitText('#tm-note', /covers the bottom right/);
      await h.select('#tm-size', '1080x1920');
      const png = await h.download(() => h.click('#tm-png'));
      h.expect(png?.image?.w === 1080 && png.image.h === 1920 && png.type === 'image/png', `png: ${JSON.stringify(png)}`);
      await h.upload('#tm-file', [{ kind: 'text', name: 'x.png', type: 'image/png', text: 'no' }]);
      h.expect(!await h.page.locator('#tm-x').isDisabled(), 'a broken picture must not replace the good one');
    },
  },
  {
    app: 'creator', id: 'logo-watermark', empty: PRIMARY, file: { sel: '#lw-photos' },
    async run(h) {
      await h.upload('#lw-photos', [{ kind: 'image', w: 800, h: 600, fill: '#ffffff', ink: false, name: 'a.png' }, { kind: 'image', w: 600, h: 800, fill: '#ffffff', ink: false, name: 'a.png' }, { kind: 'text', name: 'bad.png', type: 'image/png', text: 'no' }]);
      await h.waitText('#lw-status', /choose your logo/);
      await h.upload('#lw-logo', [svg(100, 100, '<rect width="100" height="100" fill="#ff0000"/>')]);
      await h.waitText('#lw-status', /3 photos ready/);
      await h.setRange('#lw-strength', 100);
      await h.setRange('#lw-edge', 0);
      await h.setRange('#lw-size', 30);
      await h.download(() => h.click('#lw-download'));
      const files = await inside(h);
      h.expect(Object.keys(files).length === 2, `two photos: ${JSON.stringify(files)}`);
      for (const [name, file] of Object.entries(files)) h.expect(/^a-logo/.test(name) && near(file[2], [255, 255, 255]) && near(file[3], [255, 0, 0]), `${name}: ${JSON.stringify(file)}`);
      h.expect(/bad\.png could not be opened/.test(await h.text('#lw-skipped')) && /2 photos saved/.test(await h.text('#lw-status')), 'the broken photo is named');
      await h.select('#lw-place', 'tile');
      await h.setRange('#lw-strength', 50);
      await h.upload('#lw-photos', [{ kind: 'image', w: 500, h: 500, fill: '#ffffff', ink: false, name: 'one.jpg', type: 'image/jpeg' }]);
      await h.waitText('#lw-status', /1 photo ready/);
      const one = await h.download(() => h.click('#lw-download'));
      h.expect(/^one-logo\.(jpg|png)$/.test(one?.name) && one.image?.w === 500, `one: ${JSON.stringify(one)}`);
    },
  },
  {
    app: 'creator', id: 'photo-splitter', empty: PRIMARY, file: { sel: '#ps-file' },
    async run(h) {
      await h.upload('#ps-file', [svg(3000, 1000, '<rect width="1000" height="1000" fill="#ff0000"/><rect x="1000" width="1000" height="1000" fill="#00aa00"/><rect x="2000" width="1000" height="1000" fill="#0000ff"/>')]);
      await h.select('#ps-shape', '1:1');
      await h.fill('#ps-count', 3);
      await h.waitText('#ps-note', /3 pictures of 1080 x 1080/);
      await h.download(() => h.click('#ps-download'));
      let files = await inside(h);
      h.expect(near(files['wide-01.jpg']?.[2], [255, 0, 0]) && near(files['wide-02.jpg']?.[2], [0, 170, 0]) && near(files['wide-03.jpg']?.[3], [0, 0, 255]) && files['wide-01.jpg'][0] === 1080, `carousel: ${JSON.stringify(files)}`);
      await h.select('#ps-kind', 'grid');
      await h.select('#ps-rows', '1');
      await h.select('#ps-type', 'png');
      await h.waitText('#ps-preview', /Post 3/);
      await h.download(() => h.click('#ps-download'));
      files = await inside(h);
      h.expect(near(files['wide-01.png']?.[2], [0, 0, 255]) && near(files['wide-03.png']?.[2], [255, 0, 0]), `the right side is posted first: ${JSON.stringify(files)}`);
      await h.select('#ps-rows', '3');
      await h.select('#ps-fit', 'all');
      await h.waitText('#ps-note', /9 pictures.*Some posts are empty/);
    },
  },
  {
    app: 'creator', id: 'title-preview', empty: null, file: { sel: '#tp-file' },
    async run(h) {
      h.expect(/Fits in all three/.test(await h.text('#tp-list li:first-child')) && /Cut off in/.test(await h.text('#tp-list li:last-child')), `cuts: ${await h.text('#tp-list')}`);
      await h.click('[data-show="1"]');
      h.expect(await h.page.locator('#tp-previews strong').first().evaluate((el) => el.scrollHeight > el.clientHeight + 2), 'the long title should be cut in the preview');
      await h.upload('#tp-file', [{ kind: 'image', w: 600, h: 600 }]);
      await h.waitText('#tp-picture-note', /600 x 600 pixels.*needs 640.*not 16:9/);
      h.expect(await h.count('#tp-previews img') === 3, 'the thumbnail in each preview');
      await h.fill('#tp-titles', `<b>x</b>\n${'a'.repeat(101)}`);
      await h.waitText('#tp-list', /Too long by 1/);
      h.expect(await h.text('#tp-previews strong') === 'a'.repeat(101) || /<b>x<\/b>/.test(await h.text('#tp-list')), 'titles must show as typed');
      await h.check('#tp-dark');
      await h.waitFor(() => document.querySelector('#tp-previews .cr-video').style.background === 'rgb(15, 15, 15)', null, { what: 'dark preview' });
    },
  },
  {
    app: 'creator', id: 'chapter-maker', empty: PRIMARY,
    async run(h) {
      h.expect(/3 chapters\. They follow/.test(await h.text('#ch-status')), `start: ${await h.text('#ch-status')}`);
      await h.fill('#ch-text', '1:00 B\n0:30 A\n1:05 C\nnothing here');
      h.expect(/must start at 00:00/.test(await h.text('#ch-problems')) && /"nothing here"/.test(await h.text('#ch-problems')), `problems: ${await h.text('#ch-problems')}`);
      await h.click('#ch-sort');
      h.expect(/only 5 seconds/.test(await h.text('#ch-problems')), 'a chapter that is too short');
      await h.click('#ch-start');
      h.expect(/^00:00 Intro\n00:30 A\n01:00 B\n01:05 C$/.test(await h.text('#ch-output')), `sorted: ${await h.text('#ch-output')}`);
      await h.fill('#ch-move', 5);
      await h.click('#ch-copy');
      h.expect(/^00:00 Intro\n00:35 A/.test((await h.copied()).at(-1)), 'moved and copied');
      await h.fill('#ch-length', '1:12');
      h.expect(/last chapter is only 2/.test(await h.text('#ch-problems')), 'video length');
    },
  },
  {
    app: 'creator', id: 'subtitle-tool', empty: PRIMARY, imperfect: false, file: { sel: '#su-file' },
    async run(h) {
      const srt = '1\n00:00:01,000 --> 00:00:04,000\nHello <i>you</i>\n\n2\n00:00:03,500 --> 00:00:04,500\nThis one is far too long to read in a single second & more\n';
      await h.upload('#su-file', [{ kind: 'text', name: 'talk.en.srt', type: 'application/x-subrip', text: srt }]);
      await h.waitText('#su-status', /2 subtitles from an SRT file/);
      h.expect(await h.value('#su-to') === 'vtt', 'an SRT file should become VTT');
      h.expect(/hard to read in time/.test(await h.text('#su-problems')), `problems: ${await h.text('#su-problems')}`);
      await h.fill('#su-move', 1.5);
      const file = await h.download(() => h.click('#su-download'));
      h.expect(file?.name === 'talk.en.vtt' && /^WEBVTT\n\n00:00:02\.500 --> 00:00:05\.000\nHello <i>you<\/i>/.test(file.text) && /second &amp; more/.test(file.text), `vtt: ${JSON.stringify(file)}`);
      await h.check('#su-tidy', false);
      h.expect(/still on screen/.test(await h.text('#su-problems')), 'the overlap shows when tidying is off');
      await h.select('#su-to', 'txt');
      await h.click('#su-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('Hello you\nThis one'), 'only the words');
      await h.fill('#su-text', 'nothing');
      await h.waitText('#su-status', /could not be read as subtitles/);
      h.expect(await h.page.locator('#su-download').isDisabled(), 'nothing to download');
    },
  },
];
