// Pocket Clean's promise for videos and sound: every made-up file is full of
// "Secret" details, and none may be left. The picture and sound must be the
// same, byte for byte, and at the same place in the file.
import assert from 'node:assert/strict';
import test from 'node:test';
import { clean, scan } from '../apps/clean/js/media-details.js';
import { NOTE, box, essence, frames, id3, latin, movie, song, u32 } from './fixtures/clean/media.mjs';

const known = (error) => error.constructor.name === 'MetadataError';
const blob = (...parts) => new Blob(parts);
const personal = (items) => items.filter((item) => !['display', 'review'].includes(item.group));
const run = async (bytes, keep) => { const { type, blob: out } = await clean(blob(bytes), keep); return { type, bytes: Buffer.from(await out.arrayBuffer()), left: personal((await scan(out)).items), all: (await scan(out)).items }; };
const listed = (items) => items.map((item) => `${item.group}: ${item.label} = ${item.value}`).join('\n');
const withoutNote = (b) => Buffer.from(b.toString('latin1').replace(NOTE, ' '.repeat(NOTE.length)), 'latin1');

for (const [name, options, type] of [['MOV from a phone', {}, 'mov'], ['MP4 from an app', { brand: 'isom' }, 'mp4'], ['MP4 with its index first', { brand: 'isom', moovFirst: true }, 'mp4'], ['M4A song', { brand: 'M4A ' }, 'm4a'], ['MOV with uncompressed sound', { pcm: true }, 'mov']]) {
  test(`${name}: everything hidden is found and removed`, async () => {
    const original = movie(options);
    const found = await scan(blob(original));
    const text = listed(found.items);
    assert.equal(found.type, type);
    assert.match(text, /location: GPS position = 48\.858\d*, 2\.294\d*/);
    for (const word of ['SecretTitle', 'SecretArtist', 'SecretCopyright', 'SecretSoundHandler', 'SecretTrackName', '2026-12-01 10:00']) assert.match(text, new RegExp(word), word);
    if (type === 'mov') for (const word of ['device: Camera model = SecretPhone', 'SecretMake', 'person: user = SecretUser|SecretUser', 'location: Data track = location.ISO6709', 'SecretNoteInFreeSpace', 'SecretEditor', 'SecretCanon', 'SecretStitcher']) assert.match(text, new RegExp(word), word);
    if (options.brand === 'isom') for (const word of ['ai: Content Credentials', 'ai: Digital source type', 'SecretPlace', 'Store account = secret@example.com', 'Cover picture', 'Track number = 3']) assert.match(text, new RegExp(word), word);
    const out = await run(original);
    assert.equal(listed(out.left), '');
    assert.equal(out.bytes.length, original.length, 'nothing moves');
    assert.doesNotMatch(out.bytes.toString('latin1'), /secret|2026|48\.8|sora/i);
    const where = { pcm: options.pcm, video: type !== 'm4a' };
    assert.deepEqual(essence(out.bytes, where), withoutNote(essence(original, where)), 'picture and sound');
    if (type !== 'm4a') assert.match(listed(out.all), /360° view = Kept[\s\S]*Rotation = Turned 90° right/);
    if (type !== 'mov') assert.match(listed(out.all), /Silence to skip/);
    assert.deepEqual((await run(out.bytes)).bytes, out.bytes, 'cleaning twice changes nothing');
  });
}

test('MP4 and MOV: title, artist and copyright stay when asked, and nothing else', async () => {
  for (const options of [{}, { brand: 'isom' }, { brand: 'M4A ' }]) {
    const out = await run(movie(options), { title: true, credit: true });
    assert.deepEqual(out.left.map((item) => [item.key, item.value]).sort(), [['artist', 'SecretArtist'], ['copyright', 'SecretCopyright'], ['title', 'SecretTitle']]);
    assert.doesNotMatch(out.bytes.toString('latin1').replace(/Secret(Title|Artist|Copyright)/g, ''), /secret|2026|48\.8/i);
  }
  const text = 'é'.repeat(9);
  const quicktime = (value) => box('udta', box('\xa9nam', Buffer.from([0, Buffer.byteLength(value), 0x55, 0xc4]), value));
  assert.equal((await run(movie({ info: [quicktime(text)] }), { title: true })).left[0].value, text);
});

test('An encoder note that old players need is pointed out, not removed', async () => {
  const old = Buffer.from(movie().toString('latin1').replace('core 164', 'core 148'), 'latin1');
  const out = await run(old);
  assert.deepEqual(out.left, []);
  assert.match(listed(out.all), /review: Video encoder settings = x264 - core 148/);
});

test('MP3: every kind of tag goes, the sound stays the same', async () => {
  for (const version of [2, 3, 4]) {
    const text = listed((await scan(blob(song({ version })))).items);
    for (const word of ['SecretTitle', 'SecretArtist', 'SecretCopyright', 'SecretComment', 'Cover picture', 'SecretMember', 'SecretOldArtist', 'Unused data', 'GPS position = 48\\.8584, 2\\.2945', ...(version === 2 ? [] : ['SecretEditor', 'secret@example.com', 'SecretLyrics', 'ai: Content Credentials'])]) assert.match(text, new RegExp(word), `ID3v2.${version} ${word}`);
    const out = await run(song({ version }));
    assert.deepEqual(out.left, []);
    assert.deepEqual(out.bytes, song({ tags: false }));
    const kept = await run(song({ version }), { title: true, credit: true });
    assert.deepEqual(kept.left.map((item) => item.value).sort(), ['SecretArtist', 'SecretCopyright', 'SecretTitle']);
    assert.deepEqual(kept.bytes.subarray(-song({ tags: false }).length), song({ tags: false }));
  }
  assert.deepEqual((await scan(blob(frames(6)))).items, []);
  assert.equal((await run(Buffer.concat([id3(4, [['TIT2', 'Größe 日本']]), frames(6)]), { title: true })).left[0].value, 'Größe 日本');
});

test('Files that can not be cleaned safely are left alone, with a reason', async () => {
  const good = movie();
  const pieces = (extra) => Buffer.concat([movie({ brand: 'isom', tracks: extra, moovFirst: true }), box('moof', box('mfhd', u32(0, 1))), box('mdat', 'x')]);
  for (const [bytes, reason] of [
    [movie({ locked: true }), /copy-protected/],
    [good.subarray(0, 300), /damaged/],
    [Buffer.concat([box('ftyp', 'isom', u32(0)), box('mdat', 'x')]), /no index/],
    [pieces(true), /extra data track/],
    [latin('RIFF____WAVEfmt '), /not supported/],
    [latin('fLaC'.padEnd(500, '\0')), /not supported/],
    [Buffer.alloc(0), /not supported/],
    [box('ftyp', 'heic', u32(0), 'mif1heic'), /Image Cleaner/],
    [box('wide', Buffer.alloc(0)), /damaged|not supported/],
  ]) await assert.rejects(clean(blob(bytes), {}), (error) => known(error) && reason.test(error.message), String(reason));
  assert.deepEqual((await run(pieces(false))).left, []);
});

test('Damaged files give a clear message and never a wrong result', async () => {
  // A few thousand files with random damage: cleaned with the sound and picture
  // in place, or refused. Never a crash or an endless loop.
  let seed = 7;
  const random = (n) => { seed = (seed * 48271) % 2147483647; return seed % n; };
  for (const [original, rounds] of [[movie(), 900], [movie({ brand: 'isom' }), 900], [song(), 500]]) {
    for (let i = 0; i < rounds; i += 1) {
      const bytes = Buffer.from(original);
      for (let n = random(4) + 1; n; n -= 1) bytes[random(bytes.length)] = random(256);
      try {
        const out = await clean(blob(random(5) ? bytes : bytes.subarray(0, random(bytes.length))), {});
        assert.deepEqual(personal((await scan(out.blob)).items), []);
      } catch (error) { assert.ok(known(error), `round ${i}: ${error.stack}`); }
    }
  }
});
