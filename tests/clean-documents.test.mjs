// Pocket Clean's promise for PDF, Word, Excel and PowerPoint files: every made-up
// "Secret" detail is gone, and everything "Visible" is still there.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import * as documents from './fixtures/clean/documents.mjs';
import * as office from '../apps/clean/js/office-details.js';

const root = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
// The qpdf file is made for browsers. These three names let it start in Node.
Object.assign(globalThis, { require: createRequire(import.meta.url), __dirname: path.join(root, 'apps/clean/lib'), __filename: '/x.js' });
const pdfs = await import('../apps/clean/js/pdf-details.js');

const latin1 = (data) => Buffer.from(data).toString('latin1');
const words = (text, re) => [...new Set(text.match(re) || [])].sort();
const label = (items, name) => items.filter((item) => item.label === name).map((item) => item.value);
const personal = (items) => items.filter((item) => !['display', 'review', 'notes'].includes(item.group)).map((item) => `${item.label}: ${item.value}`);

// Every part of an Office file, and of the Office files inside it, as text.
function unzip(data, prefix = '') {
  const b = Buffer.from(data);
  const parts = {};
  let at = b.readUInt32LE(b.length - 6);
  for (let i = b.readUInt16LE(b.length - 12); i > 0; i -= 1) {
    const [method, packed, nameSize, extra, local] = [b.readUInt16LE(at + 10), b.readUInt32LE(at + 20), b.readUInt16LE(at + 28), b.readUInt16LE(at + 30), b.readUInt32LE(at + 42)];
    const name = b.toString('utf8', at + 46, at + 46 + nameSize);
    const from = local + 30 + b.readUInt16LE(local + 26) + b.readUInt16LE(local + 28);
    const raw = b.subarray(from, from + packed);
    const body = method ? zlib.inflateRawSync(raw) : raw;
    if (/\.xlsx$/.test(name)) Object.assign(parts, unzip(body, `${prefix}${name}/`));
    else parts[prefix + name] = latin1(body);
    at += 46 + nameSize + extra + b.readUInt16LE(at + 32);
  }
  return parts;
}
const all = (data) => Object.entries(unzip(data)).flat().join('\n');

test('PDF: finds the hidden details', async () => {
  const { items, ask, blocked } = await pdfs.scan(documents.pdf());
  assert.deepEqual(ask, { comments: 1, attachments: 1 });
  assert.equal(blocked, '');
  assert.deepEqual(label(items, 'Author'), ['SecretAuthor']);
  assert.deepEqual(label(items, 'Date created'), ['2026-12-01 10:00']);
  assert.deepEqual(label(items, 'Comment author'), ['SecretReviewer']);
  assert.deepEqual(label(items, 'Picture: GPS position'), ['48.858369, 2.294481']);
  assert.deepEqual(label(items, 'Private app data'), ['SecretApp']);
  assert.match(label(items, 'Earlier saved versions')[0], /^1\./);
  assert.ok(items.some((item) => item.group === 'ai' && /ChatGPT/.test(item.value)), 'AI software is not in the AI group');
  assert.deepEqual(items.filter((item) => item.group === 'review').map((item) => item.label), ['Hidden layer', 'Script', 'Link to a file on a computer']);
});

test('PDF: removes everything and keeps the pages, comments and attachments as asked', async () => {
  const kept = await pdfs.clean(documents.pdf(), {}, { comments: 'names', attachments: 'keep' });
  const text = latin1(kept.bytes);
  assert.deepEqual(words(text, /Secret\w*|2026|5ec7e75/gi), []);
  for (const word of ['Visible page 1', 'Visible page 2', 'Visible comment', 'Visible attachment text', 'https://example.com/Visible']) assert.ok(text.includes(word), word);
  assert.deepEqual(personal((await pdfs.scan(kept.bytes)).items), []);

  const removed = await pdfs.clean(documents.pdf(), {}, { comments: 'remove', attachments: 'remove' });
  assert.ok(!/Visible comment|VisibleNotes|Visible attachment/.test(latin1(removed.bytes)));
  assert.ok(latin1(removed.bytes).includes('https://example.com/Visible'), 'links are not comments');
  assert.deepEqual((await pdfs.scan(removed.bytes)).ask, { comments: 0, attachments: 0 });
});

test('PDF: keeps the title and author only when asked', async () => {
  const { bytes } = await pdfs.clean(documents.pdf(), { title: true, credit: true }, { comments: 'remove', attachments: 'remove' });
  assert.deepEqual(words(latin1(bytes), /Secret\w*/g), ['SecretAuthor', 'SecretTitle']);
  assert.deepEqual(personal((await pdfs.scan(bytes)).items), ['Author: SecretAuthor', 'Title: SecretTitle']);
});

test('PDF: signed, locked, cut-off and other files are refused with a reason', async () => {
  const signed = documents.pdf({ signed: true });
  assert.match((await pdfs.scan(signed)).blocked, /digital signature/);
  await assert.rejects(pdfs.clean(signed), /digital signature/);
  const locked = new Uint8Array(fs.readFileSync(path.join(root, 'tests/fixtures/pdf/locked-rc4.pdf')));
  await assert.rejects(pdfs.scan(locked), /locked with a password/);
  await assert.rejects(pdfs.scan(documents.pdf().subarray(0, 900)), /damaged/);
  await assert.rejects(pdfs.scan(new Uint8Array(documents.photo())), /not a PDF/);
});

test('PDF: a file with a small fault is cleaned, and the repair is not called an earlier version', async () => {
  // The index is a few bytes away from where the file says it is.
  const faulty = Buffer.from(latin1(documents.pdf({ versions: false })).replace(/startxref\n(\d+)/, (_, at) => `startxref\n${at - 300}`), 'latin1');
  const { items } = await pdfs.scan(new Uint8Array(faulty));
  assert.deepEqual(label(items, 'Earlier saved versions'), []);
  const { bytes } = await pdfs.clean(new Uint8Array(faulty), {}, { comments: 'names', attachments: 'keep' });
  assert.deepEqual(words(latin1(bytes), /Secret\w*/g), []);
  assert.ok(latin1(bytes).includes('Visible page 2'));
});

test('PDF: two files at the same time do not get mixed up', async () => {
  const [one, two] = await Promise.all([pdfs.scan(documents.pdf()), pdfs.scan(documents.pdf({ versions: false, extras: false }))]);
  assert.deepEqual([one.ask.comments, two.ask.comments], [1, 0]);
});

for (const type of ['docx', 'xlsx', 'pptx']) {
  test(`${type}: names are removed and what people wrote stays`, async () => {
    const before = documents[type]();
    const scanned = await office.scan(before);
    assert.equal(scanned.type, type);
    assert.deepEqual(label(scanned.items, 'Company'), ['SecretCompany']);
    assert.deepEqual(label(scanned.items, 'Author'), ['SecretAuthor']);
    assert.deepEqual(label(scanned.items, 'SecretClient'), ['SecretClientName']);
    const { bytes } = await office.clean(before, {}, { comments: 'names', changes: 'names', notes: 'keep' });
    const after = all(bytes);
    assert.deepEqual(words(after, /secret\w*|2026|00AA11BB/gi), []);
    // Paths in links are only pointed out, so they stay.
    assert.deepEqual(words(after, /Visible[ \w]*/g), words(all(before), /Visible[ \w]*/g));
    const again = await office.scan(bytes);
    assert.deepEqual(personal(again.items), []);
    assert.deepEqual(again.ask, scanned.ask);
    assert.deepEqual(Buffer.from((await office.clean(bytes, {}, { comments: 'names', changes: 'names', notes: 'keep' })).bytes), Buffer.from(bytes));
  });

  test(`${type}: comments, changes and notes can be removed, and the title and author kept`, async () => {
    const { bytes } = await office.clean(documents[type](), { title: true, credit: true }, { comments: 'remove', changes: 'remove', notes: 'remove' });
    const { ask, items } = await office.scan(bytes);
    assert.deepEqual(ask, { comments: 0, changes: 0, notes: 0 });
    assert.deepEqual(personal(items), ['Author: SecretAuthor', 'Title: SecretTitle & more']);
    const parts = unzip(bytes);
    // Nothing may point at a part that is no longer there.
    for (const [name, text] of Object.entries(parts)) {
      if (!name.endsWith('.rels')) continue;
      const base = name.replace(/_rels\/[^/]*$/, '');
      for (const [tag, target] of text.matchAll(/<Relationship [^>]*Target="([^"]*)"[^>]*>/g)) {
        if (/External/.test(tag)) continue;
        const file = target.startsWith('/') ? (/^.*\.xlsx\//.exec(name)?.[0] || '') + target.slice(1) : path.posix.join(base, target);
        assert.ok(parts[file] !== undefined || Object.keys(parts).some((part) => part.startsWith(`${file}/`)), `${name} points at ${file}, which is missing`);
      }
    }
  });
}

test('docx: accepting changes gives the text Word would give', async () => {
  const { bytes } = await office.clean(documents.docx(), {}, { comments: 'remove', changes: 'remove' });
  const text = unzip(bytes)['word/document.xml'];
  const lines = text.split('</w:p>').map((part) => [...part.matchAll(/<w:t(?: [^>]*)?>([^<]*)/g)].map((m) => m[1]).join('')).filter(Boolean);
  assert.deepEqual(lines, ['Visible start', 'Visible kept VisibleAdded Visible end', 'VisibleJoin one VisibleJoin two', 'VisibleMoved', 'Visible bold', 'Visible hidden words', 'Visible field', 'Visible cell', 'Visible link']);
  assert.doesNotMatch(text, /DeletedWords|DeletedRow|MovedAway|<w:(ins|del|move|comment|rPrChange)/);
});

test('Office: signed, locked, old and other files are refused with a reason', async () => {
  const signed = documents.docx({ signed: true });
  assert.match((await office.scan(signed)).blocked, /digital signature/);
  await assert.rejects(office.clean(signed), /digital signature/);
  const old = Buffer.concat([Buffer.from('d0cf11e0a1b11ae1', 'hex'), Buffer.alloc(600)]);
  await assert.rejects(office.scan(new Uint8Array(old)), /old Office file/);
  await assert.rejects(office.scan(new Uint8Array(Buffer.concat([old, Buffer.from('EncryptedPackage', 'utf16le')]))), /locked with a password/);
  await assert.rejects(office.scan(new Uint8Array(documents.photo())), /not supported/);
  const whole = documents.xlsx();
  await assert.rejects(office.scan(whole.subarray(0, whole.length - 400)), /damaged/);
});
