// Pocket Clean promises that hidden details are gone and the picture is untouched.
// The files in tests/fixtures/clean were written by macOS (ImageIO), with made-up
// details that all contain "Secret", the GPS position of the Eiffel Tower and 2026 dates.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { MetadataError, clean, concat, crc32, detectType, makeZip, pngChunk, scan } from '../apps/clean/js/metadata.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const load = (file) => new Uint8Array(fs.readFileSync(path.join(root, file)));
const fixture = (name) => load(`tests/fixtures/clean/${name}`);
const bytes = (text) => new Uint8Array(Buffer.from(text, 'latin1'));
const has = (data, text) => Buffer.from(data).includes(Buffer.from(text, 'latin1'));
const value = (items, label) => items.find((item) => item.label === label)?.value;
const personal = (items) => items.filter((item) => item.group !== 'display').map((item) => `${item.label}: ${item.value}`);
const be = (n, size) => Uint8Array.from({ length: size }, (_, i) => Math.floor(n / 256 ** (size - 1 - i)) & 255);
const le = (n, size) => be(n, size).reverse();
const segment = (marker, data) => concat([new Uint8Array([0xff, marker]), be(data.length + 2, 2), data]);
const riff = (type, data) => concat([bytes(type), le(data.length, 4), data, new Uint8Array(data.length % 2)]);
const PHOTOS = ['photo.jpg', 'photo.png', 'photo.heic', 'photo.avif', 'photo.tif'];

for (const name of PHOTOS) {
  test(`${name}: finds the details, removes them all and stays the same picture`, async () => {
    const before = fixture(name);
    const { items } = await scan(before);
    assert.equal(value(items, 'GPS position'), '48.858369, 2.294481');
    assert.equal(value(items, 'Camera model'), 'SecretModel');
    assert.equal(value(items, 'Camera serial number'), 'SecretSerial');
    assert.equal(value(items, 'Author'), 'SecretArtist');
    assert.equal(value(items, 'Copyright'), 'SecretCopy');
    assert.equal(value(items, 'Date taken'), '2026:12:01 09:59:58');
    assert.equal(value(items, 'City'), 'SecretCity');
    assert.ok(has(before, 'Secret'));

    const { type, bytes: after } = await clean(before);
    assert.equal(detectType(after), type);
    for (const secret of ['Secret', '2026', 'http://ns.adobe.com']) assert.ok(!has(after, secret), `${name} still contains "${secret}"`);
    const again = await scan(after);
    assert.deepEqual(personal(again.items), []);
    assert.equal(value(again.items, 'Colour profile'), 'Display P3');
    if (['jpg', 'png', 'tiff'].includes(type)) assert.equal(value(again.items, 'Rotation'), 'Turned 90° right');
    // Cleaning a clean file changes nothing.
    assert.deepEqual(Buffer.from((await clean(after)).bytes), Buffer.from(after));
  });
}

test('the compressed picture data is copied byte for byte', async () => {
  const scanData = (jpg) => { const b = Buffer.from(jpg); return b.subarray(b.lastIndexOf(Buffer.from([0xff, 0xda]))); };
  const jpg = fixture('photo.jpg');
  assert.deepEqual(scanData((await clean(jpg)).bytes), scanData(jpg));
  const idat = (png) => { const b = Buffer.from(png); const at = b.indexOf('IDAT'); return b.subarray(at, at + b.readUInt32BE(at - 4) + 8); };
  const png = fixture('photo.png');
  assert.deepEqual(idat((await clean(png)).bytes), idat(png));
  for (const name of ['photo.heic', 'photo.avif', 'photo.tif']) {
    const before = fixture(name);
    // Picture data is found by position in these files, so nothing may move.
    assert.equal((await clean(before)).bytes.length, before.length, name);
  }
});

test('choices: keep author and copyright, date taken, or drop the colour profile', async () => {
  for (const name of ['photo.jpg', 'photo.png']) {
    const { bytes: after } = await clean(fixture(name), { color: false, credit: true, taken: true });
    const { items } = await scan(after);
    assert.deepEqual(personal(items).sort(), ['Author: SecretArtist', 'Copyright: SecretCopy', 'Date taken: 2026:12:01 09:59:58'], name);
    assert.equal(value(items, 'Colour profile'), undefined);
    assert.equal(value(items, 'Rotation'), 'Turned 90° right');
    assert.ok(!has(after, 'SecretModel') && !has(after, 'SecretCity'));
  }
  const tif = await scan((await clean(fixture('photo.tif'), { credit: true })).bytes);
  assert.deepEqual(personal(tif.items).sort(), ['Author: SecretArtist', 'Copyright: SecretCopy']);
  const heic = await scan((await clean(fixture('photo.heic'), { credit: true })).bytes);
  assert.deepEqual(personal(heic.items).sort(), ['Author: SecretArtist', 'Copyright: SecretCopy']);
});

test('a real ChatGPT picture: the signed AI record is found and removed', async () => {
  const picture = load('apps/everyday/assets/pwa-icon.png');
  const { items } = await scan(picture);
  assert.equal(value(items, 'Digital source type'), 'Made with AI');
  assert.match(value(items, 'Names in the record'), /openai/i);
  const { bytes: after } = await clean(picture);
  assert.deepEqual((await scan(after)).items, []);
  assert.ok(!has(after, 'c2pa') && !has(after, 'trainedAlgorithmicMedia'));
});

test('AI prompts and labels are recognised, and ordinary words are not', async () => {
  const png = fixture('photo.png');
  const withText = (key, text) => concat([png.subarray(0, 33), pngChunk('tEXt', bytes(`${key}\0${text}`)), png.subarray(33)]);
  const group = async (key, text) => (await scan(withText(key, text))).items.find((item) => item.value === text)?.group;
  assert.equal(await group('parameters', 'a cat, Steps: 20, Sampler: Euler'), 'ai');
  assert.equal(await group('workflow', '{"nodes":[]}'), 'ai');
  assert.equal(await group('Software', 'Midjourney'), 'ai');
  assert.equal(await group('Software', 'Adobe Photoshop'), 'software');
  assert.equal(await group('Description', 'Our Gemini zodiac party'), 'other');

  const xmp = (source) => `<x:xmpmeta xmlns:x="adobe:ns:meta/"><rdf:RDF><rdf:Description Iptc4xmpExt:DigitalSourceType="http://cv.iptc.org/newscodes/digitalsourcetype/${source}"/></rdf:RDF></x:xmpmeta>`;
  const jpg = fixture('photo.jpg');
  const withXmp = (source) => concat([jpg.subarray(0, 2), segment(0xe1, bytes(`http://ns.adobe.com/xap/1.0/\0${xmp(source)}`)), jpg.subarray(2)]);
  const label = async (source) => (await scan(withXmp(source))).items.find((item) => item.label === 'Digital source type');
  assert.deepEqual([(await label('trainedAlgorithmicMedia')).group, (await label('trainedAlgorithmicMedia')).value], ['ai', 'Made with AI']);
  assert.notEqual((await label('digitalCapture')).group, 'ai');
  assert.ok(!has((await clean(withXmp('trainedAlgorithmicMedia'))).bytes, 'trainedAlgorithmicMedia'));
});

test('JPG: comments, unknown data and anything after the picture go', async () => {
  const jpg = fixture('photo.jpg');
  const dirty = concat([jpg.subarray(0, 2), segment(0xfe, bytes('Secret note')), segment(0xe9, bytes('SecretApp\0data')), jpg.subarray(2), bytes('\0\0\0\x18ftypmp42Secret motion video')]);
  const { items } = await scan(dirty);
  assert.match(value(items, 'After the picture'), /short video/);
  assert.equal(value(items, 'Comment'), 'Secret note');
  assert.deepEqual(Buffer.from((await clean(dirty)).bytes), Buffer.from((await clean(jpg)).bytes));
});

test('PNG: every chunk that is not part of the picture goes, and checksums stay right', async () => {
  const png = fixture('photo.png');
  const extra = [pngChunk('tIME', new Uint8Array([7, 0xea, 12, 1, 10, 0, 0])), pngChunk('iTXt', bytes('Author\0\0\0\0\0SecretPerson')), pngChunk('prVt', bytes('Secret'))];
  const dirty = concat([png.subarray(0, 33), ...extra, png.subarray(33), bytes('Secret tail')]);
  assert.equal(value((await scan(dirty)).items, 'Last changed'), '2026-12-01 10:00:00');
  const { bytes: after } = await clean(dirty);
  assert.ok(!has(after, 'Secret'));
  const b = Buffer.from(after);
  for (let at = 8; at < b.length;) {
    const size = b.readUInt32BE(at);
    assert.equal(b.readUInt32BE(at + 8 + size), crc32(b.subarray(at + 4, at + 8 + size)), b.toString('latin1', at + 4, at + 8));
    at += 12 + size;
  }
});

test('WebP: EXIF, XMP and unknown chunks go, and the header flags match', async () => {
  const webp = fixture('photo.webp');
  const exif = concat([bytes('II*\0'), le(8, 4), le(1, 2), le(271, 2), le(2, 2), le(11, 4), le(26, 4), le(0, 4), bytes('SecretMake\0')]);
  const body = concat([webp.subarray(12), riff('EXIF', exif), riff('XMP ', bytes('<rdf:Description dc:title="SecretTitle"/>')), riff('C2PA', bytes('Secret c2pa OpenAI')), riff('ABCD', bytes('Secret'))]);
  const dirty = concat([bytes('RIFF'), le(body.length + 4, 4), bytes('WEBP'), body]);
  dirty[20] |= 0x0c;
  const { items } = await scan(dirty);
  assert.equal(value(items, 'Camera maker'), 'SecretMake');
  assert.equal(value(items, 'Title'), 'SecretTitle');
  assert.ok(items.some((item) => item.label.startsWith('Content Credentials')));
  const { bytes: after } = await clean(dirty);
  assert.deepEqual(Buffer.from(after), Buffer.from(webp));
  assert.equal(Buffer.from(after).readUInt32LE(4), after.length - 8);
});

test('GIF: comments and XMP go, frames, timing and looping stay', async () => {
  const gif = fixture('anim.gif');
  const start = 13 + (gif[10] & 0x80 ? 3 * 2 ** ((gif[10] & 7) + 1) : 0);
  const dirty = concat([gif.subarray(0, start), new Uint8Array([0x21, 0xfe, 11]), bytes('Secret note'), new Uint8Array([0]), gif.subarray(start)]);
  assert.equal(value((await scan(dirty)).items, 'Comment'), 'Secret note');
  const { bytes: after } = await clean(dirty);
  assert.ok(!has(after, 'Secret') && has(after, 'NETSCAPE2.0'));
  assert.deepEqual(Buffer.from(after), Buffer.from((await clean(gif)).bytes));
});

test('HEIC: Content Credentials in the middle of the file are wiped without moving the picture', async () => {
  const heic = fixture('photo.heic');
  const id = bytes('\xd8\xfe\xc3\xd6\x1b\x0e\x48\x3c\x92\x97\x58\x28\x87\x7e\xc4\x81');
  const box = (type, data) => concat([be(data.length + 8, 4), bytes(type), data]);
  const dirty = concat([heic, box('uuid', concat([id, bytes('Secret http://cv.iptc.org/newscodes/digitalsourcetype/trainedAlgorithmicMedia')])), box('free', new Uint8Array(4))]);
  assert.equal(value((await scan(dirty)).items, 'Digital source type'), 'Made with AI');
  const { bytes: after } = await clean(dirty);
  assert.ok(!has(after, 'Secret'));
  assert.deepEqual(personal((await scan(after)).items), []);
  assert.deepEqual(Buffer.from(after.subarray(0, heic.length)), Buffer.from((await clean(heic)).bytes));
});

test('wrong and damaged files give a clear message and never a half-cleaned file', async () => {
  await assert.rejects(scan(bytes('not a picture')), /not supported/);
  await assert.rejects(scan(new Uint8Array(0)), MetadataError);
  for (const name of [...PHOTOS, 'photo.webp', 'anim.gif']) {
    const good = fixture(name);
    let seed = 7;
    const random = (n) => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n; };
    for (let round = 0; round < 150; round += 1) {
      let bad = good.slice();
      if (round % 3 === 0) bad = bad.subarray(0, random(bad.length));
      else for (let i = 0; i < 4; i += 1) bad[random(Math.min(bad.length, 1500))] = random(256);
      try {
        const { bytes: after } = await clean(bad);
        assert.ok(after.length <= bad.length + 200, name);
      } catch (error) {
        assert.ok(error instanceof MetadataError, `${name} round ${round}: ${error.stack}`);
      }
    }
  }
});

test('the ZIP holds every file, unchanged, with names in any language', async () => {
  const files = [{ name: 'a-clean.txt', bytes: bytes('one') }, { name: 'فوتو-clean.txt', bytes: bytes('two') }];
  const zip = Buffer.from(await (await makeZip(files.map(({ name, bytes }) => ({ name, blob: new Blob([bytes]) })))).arrayBuffer());
  let at = 0;
  for (const file of files) {
    assert.equal(zip.readUInt32LE(at), 0x04034b50);
    assert.equal(zip.readUInt32LE(at + 14), crc32(file.bytes));
    const [size, nameSize] = [zip.readUInt32LE(at + 18), zip.readUInt16LE(at + 26)];
    assert.equal(zip.toString('utf8', at + 30, at + 30 + nameSize), file.name);
    assert.deepEqual(zip.subarray(at + 30 + nameSize, at + 30 + nameSize + size), Buffer.from(file.bytes));
    at += 30 + nameSize + size;
  }
  assert.equal(zip.readUInt32LE(at), 0x02014b50);
});
