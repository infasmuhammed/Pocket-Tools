// Pocket Shop: money, barcodes, QR codes and labels that shops print and rely on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkDigit, code128Values, encode } from '../apps/shop/js/barcode.js';
import { cents, money, readAmount, readTable } from '../apps/shop/js/money.js';
import { makeQr } from '../apps/shop/js/qr.js';
import { SHEETS, drawBars, placeLabels, writePdf } from '../apps/shop/js/sheets.js';
import { readCodes, thinBar } from '../apps/shop/js/tools/barcode-labels.js';
import { salesNeeded } from '../apps/shop/js/tools/break-even.js';
import { countCash, readPieces } from '../apps/shop/js/tools/cash-counter.js';
import { makeLink, readPhone } from '../apps/shop/js/tools/chat-links.js';
import { work } from '../apps/shop/js/tools/margin-calculator.js';
import { readTags } from '../apps/shop/js/tools/price-tags.js';
import { planOrder } from '../apps/shop/js/tools/restock-planner.js';
import { readLines, taxOf } from '../apps/shop/js/tools/sales-tax.js';

const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-6, `${a} should be ${b}`);

test('amounts are read the way different countries write them', () => {
  const en = { '1234.5': 1234.5, '1,234.50': 1234.5, '1.234,50': 1234.5, '1 234,50': 1234.5, "1'234.50": 1234.5, '4,99': 4.99, '4.99': 4.99, '1,500': 1500, '1.500': 1.5, '$12': 12, '12 €': 12, '12,345,678': 12345678, '.5': 0.5, '0,125': 0.125, '-3.20': -3.2, '12.': 12, '0.500': 0.5 };
  for (const [text, value] of Object.entries(en)) assert.equal(readAmount(text, 'en-US'), value, text);
  assert.equal(readAmount('1.500', 'de-DE'), 1500);
  assert.equal(readAmount('1,500', 'de-DE'), 1.5);
  for (const text of ['', 'abc', '1.2.3', '1,23,4', '12a', '1..2', '1,2345.6', '-', '.', ',']) assert.equal(readAmount(text, 'en-US'), null, text);
  assert.deepEqual([cents(1.005), cents(-1.005), cents(2.675), cents(0)], [1.01, -1.01, 2.68, 0]);
  assert.equal(money(1234.5, 'en-US'), '1,234.50');
});

test('lists are read from lines and spreadsheets', () => {
  assert.deepEqual(readTable('a ; 1\n\n b;2;x', 3), [['a', '1', ''], ['b', '2', 'x']]);
  assert.deepEqual(readTable('Tea, green\t4,99', 2), [['Tea, green', '4,99']]);
  assert.deepEqual(readTable('"Tea; green";5\n', 2), [['Tea; green', '5']]);
  assert.deepEqual(readTable('Pipe 5" ; 3\nPipe 6" ; 4', 2), [['Pipe 5"', '3'], ['Pipe 6"', '4']]);
  assert.deepEqual(readTags('Tomatoes ; $2.99 ; ; per kilo'), [{ name: 'Tomatoes', price: '$2.99', old: '', small: 'per kilo' }]);
});

test('margin: every way of asking agrees with the others', () => {
  const plain = work({ know: 'price', first: 6, second: 10 });
  near(plain.margin, 40); near(plain.markup, 200 / 3); near(plain.profit, 4);
  for (const [fee, fixed] of [[0, 0], [2.9, 0.3], [15, 1]]) {
    const a = work({ know: 'price', first: 6, second: 10, fee, fixed });
    near(a.profit, 10 - 6 - 10 * (fee / 100) - fixed);
    near(work({ know: 'margin', first: 6, second: a.margin, fee, fixed }).price, 10);
    near(work({ know: 'markup', first: 6, second: a.markup, fee, fixed }).price, 10);
    near(work({ know: 'cost', first: 10, second: a.margin, fee, fixed }).cost, 6);
  }
  assert.equal(work({ know: 'margin', first: 6, second: 100 }), null);
  assert.equal(work({ know: 'cost', first: 10, second: 90, fee: 20 }), null);
  assert.equal(work({ know: 'price', first: 0, second: 10 }).markup, null);
});

test('tax: adding and taking out agree, and the parts add up', () => {
  assert.deepEqual(taxOf(4.5, [10], false), { net: 4.5, taxes: [0.45], total: 4.95 });
  assert.deepEqual(taxOf(120, [20], true), { net: 100, taxes: [20], total: 120 });
  assert.deepEqual(taxOf(100, [5, 9.975], false), { net: 100, taxes: [5, 9.98], total: 114.98 });
  for (let i = 1; i < 400; i += 1) for (const rates of [[20], [8.25], [6, 1.5], [0]]) {
    const amount = i * 0.37;
    const out = taxOf(amount, rates, true);
    assert.equal(cents(out.net + out.taxes.reduce((a, b) => a + b, 0)), out.total, `${amount} ${rates}`);
    assert.ok(out.taxes.every((tax) => tax >= 0));
  }
  assert.deepEqual(readLines('Coffee 4.50\nCake ; 6,25\n3\nNo price\nVitamin B 12 7.00', 'en-US').map((line) => [line.name, line.amount]), [['Coffee', 4.5], ['Cake', 6.25], ['', 3], ['No price', null], ['Vitamin B 12', 7]]);
});

test('break-even counts whole sales', () => {
  assert.equal(salesNeeded(3000, 12, 4.5), 400);
  assert.equal(salesNeeded(100, 10, 1.8), 13);
  assert.equal(salesNeeded(3000, 12, 4.5, 1500), 600);
  assert.equal(salesNeeded(100, 5, 5), null);
  assert.equal(salesNeeded(0.3, 0.3, 0.2), 3);
});

test('cash: totals, over and short, and your own pieces', () => {
  assert.deepEqual(countCash([20, 0.1, 0.01], [3, 3, 7], 50, 10.4), { total: 60.37, expected: 60.4, difference: -0.03, out: 10.37 });
  assert.deepEqual(countCash([10], [2]), { total: 20, expected: null, difference: null, out: null });
  assert.deepEqual(readPieces('100, 50, 0.5\n20 20 x 0', 'en-US'), [100, 50, 20, 0.5]);
});

test('restock: ordering in time never runs out, whatever the numbers', () => {
  assert.deepEqual(planOrder({ stock: 18, week: 14, delivery: 5, spare: 3, cover: 21 }), { level: 16, lasts: 9, wait: 1, order: 42 });
  assert.equal(planOrder({ stock: 5, week: 0, delivery: 5, spare: 3, cover: 21 }).wait, Infinity);
  for (const stock of [0, 3, 17, 200]) for (const week of [1, 7, 33]) for (const delivery of [0, 4, 20]) {
    const plan = planOrder({ stock, week, delivery, spare: 2, cover: 14 });
    const atDelivery = stock - (week / 7) * (plan.wait + delivery);
    if (plan.wait > 0) assert.ok(atDelivery >= -1e-6, `${stock} ${week} ${delivery}`);
    assert.ok(plan.order >= 1 && Number.isInteger(plan.order));
  }
});

test('chat links follow what each app documents', () => {
  assert.equal(readPhone('+44 (0)20 7946-0018'), '442079460018');
  assert.equal(readPhone('0044 20 7946 0018'), '442079460018');
  assert.throws(() => readPhone('020 7946 0018'), /country code/);
  assert.throws(() => readPhone('12345'), /8 to 15/);
  assert.throws(() => readPhone('call me'), /only the phone number/);
  assert.equal(makeLink('whatsapp', '+1 202 555 0143', 'Hi & hello?\nNew'), 'https://wa.me/12025550143?text=Hi%20%26%20hello%3F%0ANew');
  assert.equal(makeLink('telegram', 'https://t.me/your_shop?x=1', 'Hi'), 'https://t.me/your_shop?text=Hi');
  assert.equal(makeLink('messenger', 'facebook.com/your.shop/', ''), 'https://m.me/your.shop');
  assert.equal(makeLink('sms', '+12025550143', 'Hi there'), 'sms:+12025550143?body=Hi%20there');
  assert.equal(makeLink('call', '+12025550143', 'ignored'), 'tel:+12025550143');
  assert.equal(makeLink('email', 'a@example.com', 'x\ny', 'Order & more'), 'mailto:a@example.com?subject=Order%20%26%20more&body=x%0D%0Ay');
  for (const [app, who] of [['telegram', 'a b'], ['email', 'nobody'], ['email', 'a@b.com?cc=x@y.com'], ['messenger', 'a"b']]) assert.throws(() => makeLink(app, who), /./);
});

test('barcodes: check digits, wrong numbers and Code 128', () => {
  // Numbers printed in the GS1 and Wikipedia examples.
  assert.equal(checkDigit('590123412345'), '7');
  assert.equal(checkDigit('03600029145'), '2');
  assert.equal(encode('ean13', '590123412345').code, '5901234123457');
  assert.throws(() => encode('ean13', '5901234123450'), /should be 7/);
  assert.throws(() => encode('upca', '123'), /needs 12 digits, and this has 3/);
  assert.throws(() => encode('ean8', 'abc'), /only digits/);
  assert.throws(() => encode('code128', 'é'), /plain English/);
  assert.equal(encode('ean13', '5901234123457').modules.length, 95);
  assert.equal(encode('ean8', '9638507').modules.length, 67);
  assert.equal(encode('upca', '03600029145').modules, encode('ean13', '0036000291452').modules);
  // The Wikipedia example has 54 here because it starts with set A (103). Set B is one higher.
  assert.deepEqual(code128Values('PJJ123C'), [104, 48, 42, 42, 17, 18, 19, 35, 55, 106]);
  assert.deepEqual(code128Values('1234'), [105, 12, 34, (105 + 12 + 68) % 103, 106]);
  for (const text of ['A1234', '1234A', 'AB123456CD', 'A12345', '12']) {
    const { modules } = encode('code128', text);
    assert.equal((modules.length - 13) % 11, 0);
    assert.ok(modules.startsWith('11010') && modules.endsWith('1100011101011'));
  }
  const { good, bad } = readCodes('5901234123457 ; Tea ; 4\n123 ; Bad', 'ean13');
  assert.deepEqual([good.length, bad.length, good[0].name], [1, 1, 'Tea']);
  assert.equal(thinBar(good[0], 'ean13', 63.5), 0.33);
});

test('QR codes have the right size and marks', () => {
  assert.equal(makeQr('a').length, 21);
  assert.equal(makeQr('x'.repeat(14)).length, 21);
  assert.equal(makeQr('x'.repeat(15)).length, 25);
  assert.equal(makeQr('x'.repeat(2331)).length, 177);
  assert.throws(() => makeQr('x'.repeat(2332)), /too long/);
  const rows = makeQr('https://pockettools.in/');
  const corner = (x, y) => rows.slice(y, y + 7).map((row) => row.slice(x, x + 7).map(Number).join('')).join(' ');
  const mark = '1111111 1000001 1011101 1011101 1011101 1000001 1111111';
  assert.deepEqual([corner(0, 0), corner(rows.length - 7, 0), corner(0, rows.length - 7)], [mark, mark, mark]);
});

test('label sheets stay on the paper, and start where you say', () => {
  for (const [id, sheet] of Object.entries(SHEETS)) {
    assert.ok(sheet.left >= -1e-6 && sheet.top >= -1e-6, id);
    const pages = placeLabels(new Array(sheet.cols * sheet.rows + 1).fill('x'), sheet);
    assert.equal(pages.length, 2);
    const last = pages[0].at(-1);
    assert.ok(last.x + last.w <= sheet.w + 1e-6 && last.y + last.h <= sheet.h + 1e-6, id);
  }
  const pages = placeLabels(['a', 'b'], SHEETS['a4-21'], 21);
  assert.deepEqual(pages.map((page) => page.map((label) => label.item)), [['a'], ['b']]);
});

test('the PDF is well formed, and bars match the code', () => {
  const bars = [];
  drawBars({ bar: (...box) => bars.push(box) }, '1101', 10, 5, 0.5, 20);
  assert.deepEqual(bars, [[10, 5, 1, 20], [11.5, 5, 0.5, 20]]);
  const page = { w: 210, h: 297, width: 1, height: 1, jpeg: new Uint8Array([255, 216, 255, 217]), bars };
  const pdf = new TextDecoder('latin1').decode(writePdf([page, page]));
  const table = pdf.slice(Number(/startxref\n(\d+)/.exec(pdf)[1]));
  assert.ok(table.startsWith('xref\n0 9\n'));
  [...table.matchAll(/^(\d{10}) 00000 n $/gm)].forEach((match, i) => assert.ok(pdf.slice(Number(match[1])).startsWith(`${i + 1} 0 obj`)));
  assert.match(pdf, /\/Count 2/);
  assert.doesNotMatch(pdf, /NaN|undefined/);
});
