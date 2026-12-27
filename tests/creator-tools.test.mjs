// Pocket Creator: counting, splitting and timing that people rely on when they post.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { coverPart, safeSize } from '../apps/creator/js/pictures.js';
import { PLACES, checkPlace, countBluesky, countMastodon, countThreads, countX, findLinks, findTags, splitPosts } from '../apps/creator/js/tools/caption-checker.js';
import { checkChapters, moveChapters, readChapters, readTime, writeChapters } from '../apps/creator/js/tools/chapter-maker.js';
import { parseTags, pickTags, readSets } from '../apps/creator/js/tools/hashtag-sets.js';
import { placeLogo } from '../apps/creator/js/tools/logo-watermark.js';
import { SHAPES, bestCount, splitPicture } from '../apps/creator/js/tools/photo-splitter.js';
import { checkSubtitles, decodeText, moveSubtitles, readSubtitles, tidySubtitles, writeSubtitles, writeTime } from '../apps/creator/js/tools/subtitle-tool.js';
import { fitLetters, linesOf, placeText } from '../apps/creator/js/tools/thumbnail-maker.js';
import { checkThumbnail, checkTitle, titlesOf } from '../apps/creator/js/tools/title-preview.js';

const place = (id) => PLACES.find((item) => item.id === id);
const near = (a, b, by = 0.01) => assert.ok(Math.abs(a - b) <= by, `${a} should be ${b}`);

test('captions: X counts the way its documentation says', () => {
  assert.equal(countX('hello'), 5);
  assert.equal(countX('cafe\u0301'), 4); // the same as café
  assert.equal(countX('日本'), 4);
  for (const emoji of ['😀', '👨‍👩‍👧‍👦', '👍🏽', '🇮🇳', '❤️', '1️⃣']) assert.equal(countX(emoji), 2, emoji);
  assert.equal(countX('©'), 1);
  assert.equal(countX('മലയാളം'), 6);
  assert.equal(countX(`see https://example.com/${'a'.repeat(200)}.`), 4 + 23 + 1);
  assert.equal(countX('pockettools.in is up'), 23 + 6);
  assert.deepEqual(findLinks('a@example.com, end.Next and v1.2 (https://a.io/x).'), ['https://a.io/x']);
});

test('captions: Threads, Bluesky and Mastodon count in their own ways', () => {
  assert.equal(countThreads('hi 😀'), 3 + 4);
  assert.equal(countBluesky('hi 👨‍👩‍👧‍👦'), 4);
  assert.equal(countMastodon('go https://example.com/a/long/one'), 3 + 23);
});

test('captions: hashtags are found and the limits are checked', () => {
  assert.deepEqual(findTags('#one #2026 a#no #two2, https://x.com/#four &#39; #കേരളം #1st'), ['one', 'two2', 'കേരളം', '1st']);
  assert.equal(checkPlace(place('instagram'), '#a #b #c #d #e').problems.length, 0);
  assert.match(checkPlace(place('instagram'), '#a #b #c #d #e #f').problems[0], /limit is 5/);
  assert.match(checkPlace(place('threads'), '#a #b').problems[0], /only the first/);
  assert.match(checkPlace(place('youtube'), 'a <b>').problems[0], /does not allow/);
  assert.match(checkPlace(place('x'), 'a'.repeat(292)).problems[0], /Too long by 12\./);
  assert.equal(checkPlace(place('x'), 'a'.repeat(280)).problems.length, 0);
});

test('threads: every post fits and no word is lost', () => {
  const text = Array.from({ length: 60 }, (_, i) => `Sentence number ${i} has a few words 😀 in it.${i % 7 ? '' : '\n\nNew part https://example.com/some/very/long/address/that/goes/on'}`).join(' ');
  const words = (value) => value.split(/\s+/).filter(Boolean);
  for (const id of ['x', 'threads', 'bluesky', 'mastodon']) {
    const plain = splitPosts(text, place(id), false);
    assert.ok(plain.length > 1);
    for (const post of plain) assert.ok(place(id).count(post) <= place(id).limit, id);
    assert.deepEqual(plain.flatMap(words), words(text));
    const numbered = splitPosts(text, place(id), true);
    numbered.forEach((post, i) => {
      assert.ok(place(id).count(post) <= place(id).limit, `${id} ${place(id).count(post)}`);
      assert.ok(post.endsWith(` ${i + 1}/${numbered.length}`));
    });
  }
  assert.deepEqual(splitPosts('short', place('x')), ['short']);
  assert.deepEqual(splitPosts('  ', place('x')), []);
  const solid = splitPosts('字'.repeat(500), place('x'), false); // no spaces at all
  assert.equal(solid.join(''), '字'.repeat(500));
  assert.ok(splitPosts('word '.repeat(9000), place('x')).every((post) => countX(post) <= 280));
});

test('hashtags: cleaned, joined and never repeated', () => {
  assert.deepEqual(parseTags('street food, travel, #Travel').tags, ['StreetFood', 'travel']);
  assert.deepEqual(parseTags('sun sea #sand').tags, ['sun', 'sea', 'sand']);
  const mixed = parseTags("#don't #2026 #a-b ##c#d");
  assert.deepEqual([mixed.tags, mixed.numbers, mixed.changed], [['dont', 'ab', 'c', 'd'], ['2026'], 2]);
  assert.deepEqual(parseTags('#കേരളം #നന്മ\u200d').tags.length, 2);
  assert.deepEqual(pickTags(['b', 'A', 'c'], 'az', 2), ['A', 'b']);
  const shuffled = pickTags(['a', 'b', 'c', 'd'], 'mix');
  assert.deepEqual([...shuffled].sort(), ['a', 'b', 'c', 'd']);
  assert.deepEqual(readSets('{bad'), []);
  assert.deepEqual(readSets('[{"name":"x","tags":["a","a","<b>",5]},{"name":""},null]'), [{ name: 'x', tags: ['a', 'b'] }]);
});

test('chapters: times are read however they are written', () => {
  const { chapters, unread } = readChapters('0:00 Intro\n[01:05] - Setup\n1. 2:10 | Step\nThe end (1:02:03)\n\nhello\n- 3:00');
  assert.deepEqual(chapters, [{ time: 0, title: 'Intro' }, { time: 65, title: 'Setup' }, { time: 130, title: 'Step' }, { time: 3723, title: 'The end' }, { time: 180, title: '' }]);
  assert.deepEqual(unread, ['hello']);
  assert.equal(writeChapters(chapters.slice(0, 2)), '00:00 Intro\n01:05 Setup');
  assert.equal(writeChapters(chapters.slice(0, 4)).split('\n')[3], '01:02:03 The end');
  assert.deepEqual([readTime('12:34'), readTime('1:00:00'), readTime('1:75'), readTime('x')], [754, 3600, null, null]);
});

test("chapters: YouTube's rules", () => {
  const list = (...times) => times.map((time) => ({ time, title: 't' }));
  assert.deepEqual(checkChapters(list(0, 10, 20)), []);
  assert.match(checkChapters(list(5, 20, 40))[0], /start at 00:00/);
  assert.match(checkChapters(list(0, 20))[0], /at least 3/);
  assert.match(checkChapters(list(0, 9, 40))[0], /only 9 seconds/);
  assert.match(checkChapters(list(0, 40, 20))[0], /earlier/);
  assert.match(checkChapters(list(0, 20, 40), 45)[0], /last chapter is only 5/);
  assert.match(checkChapters(list(0, 20, 40), 30)[0], /after the end/);
  assert.deepEqual(moveChapters(list(0, 20), 5).map((c) => c.time), [0, 25]);
});

const SRT = '\uFEFF1\r\n00:00:01,000 --> 00:00:04,000\r\nHello <i>there</i>\r\nsecond line\r\n\r\n2\r\n00:00:05,500 --> 00:00:07,250\r\nTom & Jerry <3\r\n';

test('subtitles: SRT to VTT and back keeps the words and times', () => {
  const { cues, kind } = readSubtitles(SRT);
  assert.equal(kind, 'srt');
  assert.deepEqual(cues.map((cue) => [cue.start, cue.end, cue.text]), [[1000, 4000, 'Hello <i>there</i>\nsecond line'], [5500, 7250, 'Tom & Jerry <3']]);
  const vtt = writeSubtitles(cues, 'vtt');
  assert.equal(vtt, 'WEBVTT\n\n00:00:01.000 --> 00:00:04.000\nHello <i>there</i>\nsecond line\n\n00:00:05.500 --> 00:00:07.250\nTom &amp; Jerry &lt;3\n');
  const back = readSubtitles(vtt);
  assert.equal(back.kind, 'vtt');
  assert.equal(writeSubtitles(back.cues, 'srt'), SRT.replace(/\uFEFF|\r/g, ''));
  assert.equal(writeSubtitles(cues, 'txt'), 'Hello there second line\nTom & Jerry <3\n');
});

test('subtitles: untidy files', () => {
  const vtt = readSubtitles('WEBVTT - x\n\nSTYLE\n::cue { color: red }\n\nNOTE hi\n\nid1\n00:01.000 --> 00:02.000 align:start\n<v Ann><c.red>Hi</c> <00:01.500>you\n');
  assert.deepEqual(vtt.cues, [{ start: 1000, end: 2000, text: 'Hi you', settings: 'align:start' }]);
  // An empty line inside a subtitle, and a missing one between two.
  const untidy = readSubtitles('1\n00:00:01,000 --> 00:00:02,000\nA\n\nB\n2\n00:00:03,000 --> 00:00:04,000\nC\n\n\n3\n00:00:05,0 --> 00:00:06,5\n1984\n');
  assert.deepEqual(untidy.cues.map((cue) => cue.text), ['A\nB', 'C', '1984']);
  assert.equal(untidy.cues[2].end, 6500);
  const sbv = readSubtitles('0:00:01.000,0:00:02.000\nHi\n\n0:00:03.000,0:00:04.000\nBye\n');
  assert.deepEqual([sbv.kind, sbv.cues.length, sbv.cues[1].text], ['sbv', 2, 'Bye']);
  assert.equal(decodeText(new Uint8Array([0x63, 0x61, 0x66, 0xe9])), 'café');
  assert.equal(decodeText(new TextEncoder().encode('café')), 'café');
  assert.equal(decodeText(new Uint8Array([0xff, 0xfe, 0x41, 0])), 'A');
});

test('subtitles: moving, speed, tidying and checks', () => {
  const cue = (start, end, text = 'Hi') => ({ start, end, text, settings: '' });
  const moved = moveSubtitles([cue(500, 900), cue(1000, 3000)], -1500);
  assert.deepEqual([moved.lost, moved.cues.map((c) => [c.start, c.end])], [1, [[0, 1500]]]);
  assert.equal(moveSubtitles([cue(3600000, 3601000)], 0, 0.95904095904).cues[0].start, 3452547);
  assert.deepEqual(tidySubtitles([cue(3000, 5000), cue(1000, 3500), cue(6000, 7000, '')]).map((c) => [c.start, c.end]), [[1000, 3000], [3000, 5000]]);
  assert.equal(writeTime(3723004), '01:02:03,004');
  assert.deepEqual(checkSubtitles([cue(0, 2000), cue(2000, 4000)]), []);
  assert.match(checkSubtitles([cue(0, 1000, 'x'.repeat(43))])[0].found.join(), /hard to read in time.*long line/);
  assert.match(checkSubtitles([cue(0, 5000, 'a\nb\nc'), cue(4000, 6000)])[0].found.join(), /still on screen.*3 lines/);
  assert.match(checkSubtitles([cue(2000, 1000)])[0].found[0], /ends before/);
});

test('pictures: cropping stays inside the picture and keeps its shape', () => {
  assert.deepEqual(coverPart(200, 100, 100, 100), { x: 50, y: 0, w: 100, h: 100 });
  assert.deepEqual(coverPart(200, 100, 100, 100, 1, 1, 2), { x: 150, y: 50, w: 50, h: 50 });
  assert.deepEqual(safeSize(4000, 3000), { width: 4000, height: 3000, limited: false });
  const big = safeSize(12000, 9000);
  assert.ok(big.limited && big.width * big.height <= 16777216 && big.width <= 8192);
});

test('splitter: the pieces cover the picture without gaps', () => {
  assert.equal(bestCount(3240, 1440, '3:4'), 3);
  assert.equal(bestCount(100, 1000, '1:1'), 2);
  const { pieces } = splitPicture(3000, 1000, { columns: 3, rows: 1, shape: '1:1' });
  assert.deepEqual(pieces.map((piece) => Math.round(piece.part.x)), [0, 1000, 2000]);
  for (const shape of Object.keys(SHAPES)) {
    const grid = splitPicture(1234, 987, { columns: 3, rows: 3, shape }).pieces;
    assert.deepEqual(grid.map((piece) => piece.order), [9, 8, 7, 6, 5, 4, 3, 2, 1]);
    grid.slice(1, 3).forEach((piece, i) => near(piece.part.x, grid[i].part.x + grid[i].part.w));
    near(grid[3].part.y, grid[0].part.y + grid[0].part.h);
    for (const piece of grid) near(piece.part.w / piece.part.h, piece.width / piece.height);
  }
  const all = splitPicture(100, 1000, { columns: 3, rows: 1, shape: '1:1', fit: 'all' }).pieces;
  assert.deepEqual([all[0].part, all[2].part], [null, null]);
  near(all[1].part.w, 100);
  near(all[1].at.w / all[1].at.h, 0.1);
});

test('logo: stays on the photo, and looks the same on tall and wide photos', () => {
  for (const spot of ['tl', 'tc', 'tr', 'mc', 'bl', 'bc', 'br']) {
    for (const [W, H] of [[4000, 3000], [3000, 4000], [300, 5000]]) {
      const [logo] = placeLogo(800, 100, W, H, spot, 0.9, 0.2);
      assert.ok(logo.x >= -0.01 && logo.y >= -0.01 && logo.x + logo.w <= W + 0.01 && logo.y + logo.h <= H + 0.01, `${spot} ${W}x${H}`);
      near(logo.w / logo.h, 8);
    }
  }
  near(placeLogo(10, 10, 4000, 3000, 'br', 0.2, 0.05)[0].w, placeLogo(10, 10, 3000, 4000, 'br', 0.2, 0.05)[0].w);
  const tiles = placeLogo(100, 50, 1000, 1000, 'tile', 0.2, 0);
  assert.ok(tiles.length > 10 && tiles.length < 400);
});

test('thumbnails and titles', () => {
  assert.deepEqual(linesOf(' a \r\n\n b\nc\nd\ne\nf'), ['a', 'b', 'c', 'd', 'e']);
  assert.equal(fitLetters(100, 5, 1, 400, 1000), 80);
  near(fitLetters(100, 1, 2, 1000, 112), 50);
  assert.deepEqual(placeText('br', 1000, 500, 100, 20), { x: 980, y: 380, align: 'right' });
  assert.deepEqual(checkThumbnail({ width: 1280, height: 720 }), []);
  assert.equal(checkThumbnail({ width: 500, height: 500, size: 60e6 }).length, 3);
  assert.equal(checkTitle('a'.repeat(100)).length, 0);
  assert.equal(checkTitle(`${'a'.repeat(100)}<`).length, 2);
  assert.equal(titlesOf('a\n\nb').length, 2);
});
