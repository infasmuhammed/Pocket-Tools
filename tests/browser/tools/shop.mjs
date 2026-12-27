// Set 14: Pocket Shop.
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';
// Text of the last PDF, with its pictures left in as noise.
const lastPdf = (h) => h.page.evaluate(async () => new TextDecoder('latin1').decode(await window.__downloads.at(-1).blob.arrayBuffer()));
const saved = (h, what) => h.waitFor(() => window.__downloads?.length, null, { what });
// How many dark dots there are in the preview, so an empty one is noticed.
const dark = (h, sel) => h.page.evaluate((s) => { const canvas = document.querySelector(s); const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height); let n = 0; for (let i = 0; i < data.length; i += 4) if (data[i] < 90 && data[i + 1] < 90 && data[i + 2] < 90) n += 1; return n; }, sel);

export const tests = [
  {
    app: 'shop', id: 'margin-calculator', empty: PRIMARY,
    async run(h) {
      await h.waitText('#mg-stats', /4\.00[\s\S]*40%[\s\S]*66\.67%/);
      h.expect(/10% off\s*9\.00\s*3\.00\s*134 instead of 100/.test((await h.text('#mg-discounts')).replace(/\s+/g, ' ')), `table: ${await h.text('#mg-discounts')}`);
      await h.select('#mg-know', 'margin');
      await h.fill('#mg-second', '50');
      await h.waitText('#mg-stats', /PRICE\s*12\.00/i);
      await h.fill('#mg-fee', '10');
      await h.waitText('#mg-stats', /PRICE\s*15\.00/i);
      await h.fill('#mg-second', '95');
      await h.waitText('#mg-note', /not possible/);
      await h.select('#mg-know', 'price');
      await h.fill('#mg-second', '5,00');
      await h.waitText('#mg-note', /You lose 1\.50/);
      await h.click('#mg-copy');
      h.expect(/^Price: 5\.00\nCost: 6\.00/.test((await h.copied()).at(-1)), 'Copy');
      await h.page.reload();
      await h.waitText('#mg-note', /You lose 1\.50/);
    },
  },
  {
    app: 'shop', id: 'sales-tax', empty: PRIMARY,
    async run(h) {
      await h.waitText('#tx-stats', /10\.75[\s\S]*1\.08[\s\S]*11\.83/);
      await h.fill('#tx-text', '<b>Tea</b> 120\nNothing here');
      await h.fill('#tx-rate', '20');
      await h.select('#tx-way', 'out');
      await h.waitText('#tx-stats', /100\.00[\s\S]*20\.00[\s\S]*120\.00/);
      h.expect(/No amount found in: "Nothing here"/.test(await h.text('#tx-note')), 'note');
      await h.fill('#tx-text', '<b>Tea</b> 120\nCake ; 60');
      await h.waitText('#tx-rows', /<b>Tea<\/b>\s*100\.00\s*20\.00\s*120\.00/);
      await h.fill('#tx-second', '5');
      await h.waitText('#tx-stats', /TAX 5%/i);
      await h.click('#tx-csv');
      await saved(h, 'the CSV');
      const text = await h.page.evaluate(() => window.__downloads.at(-1).blob.text());
      h.expect(/Name,Without tax,Tax 20%,Tax 5%,With tax\r\n<b>Tea<\/b>,96\.00,19\.20,4\.80,120\.00/.test(text), `csv: ${text}`);
      await h.fill('#tx-rate', 'x');
      await h.waitText('#tx-note', /Type the tax rate/);
    },
  },
  {
    app: 'shop', id: 'break-even', empty: PRIMARY,
    async run(h) {
      await h.waitText('#be-stats', /400[\s\S]*4,800\.00[\s\S]*7\.50[\s\S]*15\.4/);
      await h.fill('#be-goal', '1500');
      await h.waitText('#be-goal-text', /600 sales a month, about 23\.1 a day/);
      await h.fill('#be-cost', '12');
      await h.waitText('#be-note', /costs you as much/);
      h.expect(!await h.visible('#be-table'), 'no table without profit');
    },
  },
  {
    app: 'shop', id: 'price-tags', empty: PRIMARY,
    async run(h) {
      await h.waitText('#pt-note', /^3 tags on 1 page\.$/);
      h.expect(await dark(h, '#pt-preview') > 2000, 'the preview is empty');
      await h.fill('#pt-text', 'താമര ; 4,99 € ; 6,99 €\n猫のおもちゃ ; ¥500');
      await h.fill('#pt-copies', '10');
      await h.waitText('#pt-note', /^20 tags on 2 pages\.$/);
      await h.select('#pt-sheet', 'a4-65');
      await h.fill('#pt-start', '60');
      await h.waitText('#pt-note', /^20 tags on 2 pages\.$/);
      await h.click('#pt-download');
      await saved(h, 'the PDF');
      const pdf = await lastPdf(h);
      h.expect(pdf.startsWith('%PDF-1.4') && /\/Count 2/.test(pdf) && /Width 2480 \/Height 3508/.test(pdf), `pdf: ${pdf.slice(0, 200)}`);
      await h.fill('#pt-start', '66');
      await h.waitText('#pt-note', /from 1 to 65/);
      await h.select('#pt-sheet', 'roll-50');
      await h.waitText('#pt-note', /^20 tags on 20 pages\.$/);
    },
  },
  {
    app: 'shop', id: 'barcode-labels', empty: PRIMARY,
    async run(h) {
      await h.waitText('#bc-note', /^2 labels on 1 page\.$/);
      await h.select('#bc-kind', 'ean13');
      await h.waitText('#bc-note', /Left out: MUG-001: EAN-13 holds only digits/);
      await h.fill('#bc-text', '590123412345 ; Tea ; $4\n5901234123450');
      await h.waitText('#bc-note', /last digit should be 7.*1 label on 1 page/);
      h.expect(await dark(h, '#bc-preview') > 1000, 'the preview is empty');
      await h.click('#bc-download');
      await saved(h, 'the PDF');
      const pdf = await lastPdf(h);
      // EAN-13 has 30 bars, and each one is a shape in the PDF.
      h.expect((pdf.match(/ re$/gm) || []).length === 30, `bars: ${(pdf.match(/ re$/gm) || []).length}`);
      const picture = await h.download(() => h.click('#bc-png'));
      h.expect(picture?.type === 'image/png' && picture.name === 'barcode-5901234123457.png', `PNG: ${JSON.stringify(picture)}`);
      await h.select('#bc-kind', 'code128');
      await h.fill('#bc-text', 'A-VERY-LONG-CODE-FOR-ONE-SMALL-LABEL');
      await h.select('#bc-sheet', 'a4-65');
      await h.waitText('#bc-note', /very thin/);
    },
  },
  {
    app: 'shop', id: 'sale-sign', empty: PRIMARY,
    async run(h) {
      h.expect(await dark(h, '#sg-preview') > 3000, 'the preview is empty');
      await h.fill('#sg-link', 'example.com/sale');
      await h.waitText('#sg-note', /start with https/);
      await h.fill('#sg-link', 'https://example.com/sale');
      await h.waitText('#sg-note', /^$/);
      await h.click('#sg-pdf');
      await saved(h, 'the PDF');
      h.expect((((await lastPdf(h)).match(/ re$/gm)) || []).length > 100, 'the QR code is in the PDF as shapes');
      await h.select('#sg-size', 'square');
      await h.select('#sg-look', 'red');
      const picture = await h.download(() => h.click('#sg-png'));
      h.expect(picture?.type === 'image/png' && picture.name === 'sale-sign.png' && picture.size > 5000, `picture: ${JSON.stringify(picture)}`);
      await h.fill('#sg-title', '');
      await h.fill('#sg-price', '');
      h.expect(await h.page.isDisabled('#sg-pdf'), 'nothing to save');
    },
  },
  {
    app: 'shop', id: 'cash-counter', empty: PRIMARY,
    async run(h) {
      await h.fill('[data-piece="20"]', '3');
      await h.fill('[data-piece="0.1"]', '3');
      await h.fill('[data-piece="0.01"]', '7');
      await h.waitText('#ca-stats', /60\.37/);
      await h.fill('#ca-float', '50');
      await h.fill('#ca-sales', '10.40');
      await h.waitText('#ca-stats', /60\.40[\s\S]*0\.03 short[\s\S]*10\.37/);
      await h.click('#ca-copy');
      h.expect(/\$20 x 3 = 60\.00\n\$0\.10 x 3 = 0\.30/.test((await h.copied()).at(-1)), `copy: ${(await h.copied()).at(-1)}`);
      await h.page.reload();
      await h.waitText('#ca-stats', /0\.03 short/);
      await h.fill('[data-piece="20"]', '1.5');
      await h.waitText('#ca-note', /whole numbers/);
      await h.click('#ca-clear');
      await h.waitText('#ca-stats', /COUNTED\s*0\.00/i);
      h.expect(await h.value('#ca-float') === '50', 'the starting amount stays');
      await h.select('#ca-kind', 'own');
      await h.fill('#ca-own', '100 2.5');
      await h.fill('[data-piece="2.5"]', '2');
      await h.waitText('#ca-stats', /5\.00/);
    },
  },
  {
    app: 'shop', id: 'restock-planner', empty: PRIMARY,
    async run(h) {
      await h.waitText('#rs-list', /Coffee beans, 1 kg: Order on[\s\S]*Order 42\. Stock lasts about 9 days\. Order again at 16 left/);
      await h.fill('[data-row="0"] [data-field="stock"]', '4');
      await h.waitText('#rs-list', /^Coffee beans, 1 kg: Order now/);
      await h.waitText('#rs-note', /runs out before/);
      await h.click('#rs-add');
      await h.fill('[data-row="2"] [data-field="name"]', '<img src=x onerror="window.__ran=1">');
      await h.waitText('#rs-note', /1 product needs numbers/);
      await h.fill('[data-row="2"] [data-field="stock"]', '0');
      await h.fill('[data-row="2"] [data-field="week"]', '7');
      await h.waitText('#rs-list', /<img src=x/);
      h.expect(!await h.page.evaluate(() => window.__ran), 'names must show as typed');
      await h.click('#rs-copy');
      h.expect(/Paper cups: \d+ \(order on/.test((await h.copied()).at(-1)), `copy: ${(await h.copied()).at(-1)}`);
      await h.page.reload();
      await h.waitFor(() => document.querySelectorAll('#rs-rows li').length === 3, null, { what: 'the three saved products' });
      h.expect((await h.value('[data-row="2"] [data-field="name"]')).startsWith('<img'), 'the list stays');
    },
  },
  {
    app: 'shop', id: 'chat-links', empty: PRIMARY,
    async run(h) {
      await h.fill('#cl-who', '020 7946 0018');
      await h.waitText('#cl-note', /country code/);
      await h.fill('#cl-who', '+44 20 7946 0018');
      await h.fill('#cl-message', 'Hi & "bye"');
      await h.waitText('#cl-link', /^https:\/\/wa\.me\/442079460018\?text=Hi%20%26%20%22bye%22$/);
      h.expect(await dark(h, '#cl-qr') > 5000, 'the QR code is empty');
      h.expect(await h.page.getAttribute('#cl-try', 'href') === await h.text('#cl-link'), 'Try it');
      await h.click('#cl-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('https://wa.me/'), 'Copy');
      await h.click('#cl-png');
      await saved(h, 'the QR code');
      await h.select('#cl-app', 'call');
      await h.waitText('#cl-link', /^tel:\+442079460018$/);
      h.expect(!await h.visible('#cl-message'), 'a call has no message');
      await h.select('#cl-app', 'email');
      await h.fill('#cl-who', 'shop@example.com');
      await h.fill('#cl-subject', 'Order');
      await h.waitText('#cl-link', /^mailto:shop@example\.com\?subject=Order&body=Hi/);
      await h.fill('#cl-who', '');
      h.expect(!await h.visible('#cl-qr') && await h.page.isDisabled('#cl-copy'), 'nothing without an address');
    },
  },
];
