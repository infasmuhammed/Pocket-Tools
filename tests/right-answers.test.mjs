// Results checked against answers worked out another way (by hand, from the
// standard, or with another program).
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import test from 'node:test';
import * as dev from '../apps/dev/js/core.js';
import { makeQr } from '../apps/shop/js/qr.js';
import { totalDaysBetween, businessDayInfo, calendarDuration } from '../apps/everyday/js/tools/days-between.js';
import { buildAmortizationSchedule, calculateLoan } from '../apps/everyday/js/tools/emi-calculator.js';
import { zonedTimeToUtc } from '../apps/everyday/js/tools/timezone.js';

test('CSS: smaller, but it still means the same', () => {
  const cases = {
    '.a { width: calc(100% + 10px); }': '.a{width:calc(100% + 10px)}',
    '.a :hover { color : red; }': '.a :hover{color:red}',
    'li:nth-child( 2n + 1 ) > a + b { x: y }': 'li:nth-child(2n + 1)>a+b{x:y}',
    'a::after { content: ";}  x" ; }': 'a::after{content:";}  x"}',
    '@media screen and (min-width : 600px) { a , :focus { margin : 0 auto } }': '@media screen and (min-width:600px){a,:focus{margin:0 auto}}',
    '.a { color : red; & :hover { x : y } }': '.a{color:red;& :hover{x:y}}',
  };
  for (const [from, to] of Object.entries(cases)) assert.equal(dev.minifyCss(from), to);
  assert.equal(dev.formatCss('a:hover{color:red;top:0}'), 'a:hover {\n  color: red;\n  top: 0;\n}');
  assert.match(dev.formatCss('.a{background:url(data:image/png;base64,AA==)}'), /url\(data:image\/png;base64,AA==\);/);
});

test('CSV: inches, quotes and nested values', () => {
  assert.deepEqual(dev.parseCsv('name,qty\nPipe 5" long,10\nNut,3'), [['name', 'qty'], ['Pipe 5" long', '10'], ['Nut', '3']]);
  assert.deepEqual(dev.parseCsv('a,b\n"x, ""y""\nz",2'), [['a', 'b'], ['x, "y"\nz', '2']]);
  assert.equal(dev.csvEscape({ a: 1 }), '"{""a"":1}"');
});

test('Markdown: a list inside a list', () => {
  assert.equal(dev.markdownToHtml('1. one\n   - a\n   - b\n2. two'), '<ol><li>one<ul><li>a</li><li>b</li></ul></li><li>two</li></ol>');
});

test('words are counted in every script', () => {
  assert.equal(dev.wordsFromText('हिन्दी भाषा है').length, 3);
  assert.equal(dev.wordsFromText('Hello, world 3').length, 3);
});

test('versions sort in the order of semver.org', () => {
  const order = ['1.0.0-alpha', '1.0.0-alpha.1', '1.0.0-alpha.beta', '1.0.0-beta', '1.0.0-beta.2', '1.0.0-beta.11', '1.0.0-rc.1', '1.0.0', '2.0.0', '2.1.0', '2.1.1'].map(dev.parseSemverValue);
  for (let i = 1; i < order.length; i += 1) assert.equal(dev.compareSemverValues(order[i], order[i - 1]), 1);
});

test('loans: normal, tiny and huge rates', () => {
  assert.equal(calculateLoan(1000000, 8.5, 60).monthlyEmi, 20516.53);
  assert.equal(calculateLoan(1200, 1e-12, 12).monthlyEmi, 100);
  assert.ok(Number.isFinite(calculateLoan(1000, 1000, 1200).monthlyEmi));
  const rows = buildAmortizationSchedule(1000000, 8.5, 60);
  assert.deepEqual([rows.length, rows.at(-1).balance], [60, 0]);
});

test('dates and time zones', () => {
  assert.equal(totalDaysBetween('2024-02-01', '2024-03-01'), 29);
  assert.deepEqual(businessDayInfo('2026-12-25', '2027-01-01'), { businessDays: 5, weekendDays: 2 });
  assert.deepEqual(calendarDuration('2020-01-31', '2020-03-01'), { years: 0, months: 1, days: 1 });
  assert.equal(zonedTimeToUtc('2026-07-01', '09:00', 'America/New_York').toISOString(), '2026-07-01T13:00:00.000Z');
  assert.equal(zonedTimeToUtc('2026-11-01', '12:00', 'America/New_York').toISOString(), '2026-11-01T17:00:00.000Z');
});

test('QR codes: every level holds what the standard says, and known codes are unchanged', () => {
  for (const [level, most] of Object.entries({ L: 2953, M: 2331, Q: 1663, H: 1273 })) {
    assert.equal(makeQr('x'.repeat(most), level).length, 177);
    assert.throws(() => makeQr('x'.repeat(most + 1), level), /too long/);
  }
  // These codes were read back with a scanner when this test was written.
  const print = (text, level) => createHash('sha256').update(makeQr(text, level).map((row) => row.map(Number).join('')).join('\n')).digest('hex').slice(0, 16);
  assert.deepEqual(['L', 'M', 'Q', 'H'].map((level) => print('Party 🎉🎂 at 7 👨‍👩‍👧', level)), ['dd43c6d9305af4b8', 'afef2d98706078d7', 'b6fa795beb170493', '072e315e1a6994aa']);
});
