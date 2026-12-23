// Logic of the Pocket QA tools: what they generate must be right, because
// people test other software with it.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import zlib from 'node:zlib';
import { numberBoundaries, dateBoundaries, lengthBoundaries } from '../apps/qa/js/tools/boundary-values.js';
import { pairwise, parseParameters } from '../apps/qa/js/tools/pairwise.js';
import { generateRows, formatRows, FIELDS } from '../apps/qa/js/tools/test-data.js';
import { crc32, makeFile, padJpg, padPng } from '../apps/qa/js/tools/test-files.js';
import { diffJson, diffLines } from '../apps/qa/js/tools/text-compare.js';
import { buildReport } from '../apps/qa/js/tools/bug-report.js';
import { exportCases } from '../apps/qa/js/tools/test-cases.js';
import { GROUPS, longText } from '../apps/qa/js/tools/edge-cases.js';
import { STATUSES } from '../apps/qa/js/tools/http-status.js';

const pick = (rows) => rows.map((r) => `${r.value}${r.valid ? '' : '!'}`).join(' ');

test('boundary values: whole numbers, decimals, negatives and tiny ranges', () => {
  assert.equal(pick(numberBoundaries('1', '100', '1')), '0! 1 2 50 99 100 101!');
  assert.equal(pick(numberBoundaries('0.1', '0.3', '0.1')), '0.0! 0.1 0.2 0.3 0.4!');
  assert.equal(pick(numberBoundaries('-0.05', '0.05', '0.01')), '-0.06! -0.05 -0.04 0.00 0.04 0.05 0.06!');
  assert.equal(pick(numberBoundaries('5', '5', '1')), '4! 5 6!');
  assert.equal(pick(numberBoundaries('9007199254740990', '9007199254740993', '1')).split(' ').at(-1), '9007199254740994!');
  assert.throws(() => numberBoundaries('10', '1', '1'), /larger/);
  assert.throws(() => numberBoundaries('1', '10', '0'), /more than 0/);
  assert.throws(() => numberBoundaries('abc', '10', '1'), /plain numbers/);
});

test('boundary values: dates cross months and leap days, lengths have real text', () => {
  assert.equal(pick(dateBoundaries('2028-03-01', '2028-12-31')).split(' ')[0], '2028-02-29!');
  assert.throws(() => dateBoundaries('', '2028-01-01'), /both dates/);
  const rows = lengthBoundaries('0', '10', 'ab');
  assert.deepEqual(rows.map((r) => r.text.length), [0, 1, 5, 9, 10, 11]);
  assert.equal(rows.at(-1).text, 'abababababa');
});

test('pairwise covers every pair, is repeatable and stays small', () => {
  for (const sizes of [[2, 2], [4, 3, 3, 3, 3], [3, 3, 3, 3], [1, 5, 2], [20, 20, 2], Array(12).fill(4)]) {
    const tests = pairwise(sizes);
    for (let a = 0; a < sizes.length; a += 1) for (let b = a + 1; b < sizes.length; b += 1) {
      assert.equal(new Set(tests.map((t) => `${t[a]},${t[b]}`)).size, sizes[a] * sizes[b], `pair ${a},${b} of ${sizes}`);
    }
    assert.ok(tests.every((t) => t.every((v, p) => v >= 0 && v < sizes[p])));
    assert.deepEqual(pairwise(sizes), tests);
  }
  assert.ok(pairwise([4, 3, 3, 3, 3]).length <= 16);
  assert.throws(() => parseParameters('Browser: Chrome'), /two lines/);
  assert.throws(() => parseParameters('Browser Chrome\nB: 1'), /Line 1/);
  assert.deepEqual(parseParameters('A: 1, 1, 2\n\nTime: 10:30, 11:00').map((p) => p.values), [['1', '2'], ['10:30', '11:00']]);
});

test('test data: same seed gives the same rows, contacts are reserved, SQL is escaped', () => {
  const fields = Object.keys(FIELDS);
  const rows = generateRows(300, fields, 'abc', 0);
  assert.deepEqual(generateRows(300, fields, 'abc', 0), rows);
  assert.notDeepEqual(generateRows(300, fields, 'abd', 0), rows);
  for (const row of rows) {
    assert.match(row.email, /^[a-z]+\.[a-z]+\d+@example\.com$/);
    assert.match(row.phone, /^\+1 202-555-01\d\d$/);
    assert.match(row.uuid, /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/);
    assert.match(row.birth_date, /^\d{4}-\d{2}-\d{2}$/);
  }
  const sql = formatRows([{ id: 1, last_name: "O'Brien", is_active: true, city: null }], ['id', 'last_name', 'is_active', 'city'], 'sql', 'my users;');
  assert.equal(sql, "INSERT INTO my_users_ (id, last_name, is_active, city) VALUES (1, 'O''Brien', TRUE, NULL);");
  const blanks = generateRows(200, ['id', 'city'], 's', 100);
  assert.ok(blanks.every((r) => r.id && r.city === null));
});

test('test files: exact size and valid content for the types that need no canvas', async () => {
  assert.equal(crc32([new TextEncoder().encode('123456789')]), 0xcbf43926);
  for (const type of ['txt', 'csv', 'json', 'zip', 'pdf', 'bin']) {
    for (const size of [1000, 1001, 65536, 1048575, 1048576, 1048577]) {
      const blob = await makeFile(type, size);
      assert.equal(blob.size, size, `${type} ${size}`);
      const bytes = Buffer.from(await blob.arrayBuffer());
      if (type === 'json') JSON.parse(bytes.toString());
      if (type === 'csv') assert.ok(bytes.toString().trimEnd().split('\n').every((l) => l.split(',').length === 3), 'three columns in every row');
      if (type === 'pdf') {
        const text = bytes.toString('latin1');
        const xref = Number(/startxref\n(\d+)/.exec(text)[1]);
        assert.equal(text.slice(xref, xref + 4), 'xref');
        [...text.slice(xref).matchAll(/^(\d{10}) 00000 n /gm)].forEach((m, i) => assert.ok(text.slice(Number(m[1])).startsWith(`${i + 1} 0 obj`), `object ${i + 1} offset`));
      }
      if (type === 'zip') {
        const length = bytes.readUInt32LE(22);
        assert.equal(bytes.readUInt32LE(14), zlib.crc32(bytes.subarray(38, 38 + length)));
      }
    }
  }
  assert.equal((await makeFile('txt', 0)).size, 0);
  await assert.rejects(makeFile('pdf', 10), /smallest/);
});

test('test files: JPG and PNG padding is exact at every awkward size', () => {
  const total = (parts) => parts.reduce((n, p) => n + p.length, 0);
  const jpg = new Uint8Array([0xff, 0xd8, 1, 2, 3, 0xff, 0xd9]);
  for (const extra of [0, 4, 5, 65536, 65537, 65538, 65539, 65540, 65541, 131074, 131075, 200000]) {
    const bytes = Buffer.concat(padJpg(jpg, jpg.length + extra));
    assert.equal(bytes.length, jpg.length + extra, `extra ${extra}`);
    let at = 2;
    while (bytes[at] === 0xff && bytes[at + 1] === 0xfe) at += 2 + bytes.readUInt16BE(at + 2);
    assert.deepEqual([...bytes.subarray(at)], [1, 2, 3, 0xff, 0xd9], 'segments end exactly where the image goes on');
  }
  const jfif = [0xff, 0xd8, 0xff, 0xe0, 0, 4, 9, 9];
  const padded = Buffer.concat(padJpg(new Uint8Array([...jfif, 0xff, 0xd9]), 100));
  assert.deepEqual([...padded.subarray(0, 10)], [...jfif, 0xff, 0xfe], 'the JFIF header stays first');
  const png = new Uint8Array(60);
  for (const extra of [0, 12, 13, 1048588, 3000000]) assert.equal(total(padPng(png, 60 + extra)), 60 + extra);
  assert.throws(() => padPng(png, 65), /smallest/);
});

test('compare: lines and JSON', () => {
  const signs = (a, b) => diffLines(a, b).map((r) => ({ same: ' ', removed: '-', added: '+' })[r.type] + r.text).join('|');
  assert.equal(signs(['a', 'b', 'c'], ['a', 'x', 'c']), ' a|-b|+x| c');
  assert.equal(signs([], ['a']), '+a');
  assert.equal(signs(['a', 'a'], ['a']), ' a|-a');
  assert.deepEqual(diffJson({ a: 1, b: [1, 2], c: null }, { b: [1, 3, 4], a: 1, 'd e': 0 }), [
    { path: '$.b[1]', type: 'changed', expected: 2, actual: 3 },
    { path: '$.b[2]', type: 'extra', actual: 4 },
    { path: '$.c', type: 'missing', expected: null },
    { path: '$["d e"]', type: 'extra', actual: 0 },
  ]);
  assert.deepEqual(diffJson({ a: 1, b: 2 }, { b: 2, a: 1 }), []);
  assert.equal(diffJson([1], { 0: 1 }).length, 1);
});

test('reports: bug report formats and test case exports', () => {
  const data = { title: 'Pay button', severity: 'High', frequency: 'Every time', build: '2.4', url: '', before: '', steps: '1. Open cart\n- Select Pay', expected: 'Opens', actual: 'Nothing', notes: '' };
  const md = buildReport(data, [['Browser', 'Safari 19']]);
  assert.match(md, /^## Pay button\n/);
  assert.match(md, /1\. Open cart\n2\. Select Pay/);
  assert.match(md, /- \*\*Browser:\*\* Safari 19/);
  assert.doesNotMatch(md, /Before you start|Notes/);
  assert.match(buildReport(data, [], 'jira'), /h2\. Pay button[\s\S]*# Open cart\n# Select Pay/);
  const cases = [{ title: 'A | B', before: 'Signed in', steps: 'One\nTwo', expected: 'Says "ok", done', priority: 'High', result: 'Pass' }];
  assert.match(exportCases(cases, 'TC-', 'csv'), /TC-001,A \| B,Signed in,"1\. One\n2\. Two","Says ""ok"", done",High,Pass/);
  assert.match(exportCases(cases, 'TC-', 'markdown'), /A \\\| B .*1\. One<br>2\. Two/);
  assert.match(exportCases(cases, 'TC-', 'gherkin'), /Scenario: A \| B\n {4}Given Signed in\n {4}When One\n {4}And Two\n {4}Then Says/);
});

test('edge cases and status codes: complete and free of duplicates', () => {
  for (const [, items] of GROUPS) for (const item of items) assert.ok(item.length === 3 && item.every((v) => typeof v === 'string' && v.length), item[0]);
  assert.equal(longText('👋', 5).length, 5);
  assert.equal(longText('abc', 7), 'abcabca');
  assert.equal(new Set(STATUSES.map(([c]) => c)).size, STATUSES.length);
});
