// Set 3: Pocket Everyday → Text (2) and Money & Math (6). Numbers are checked
// against values worked out by hand.
const all = (h) => h.text('#tool-container');
const has = (text, re) => re.test(text.replace(/\s+/g, ' '));

export const tests = [
  {
    app: 'everyday', id: 'word-counter',
    async run(h) {
      await h.fill('#wc-input', 'The quick brown fox jumps over the lazy dog. It barked twice!');
      await h.page.waitForTimeout(300);
      const text = await all(h);
      h.expect(has(text, /\b12\b[^\d]{0,20}words?|words?[^\d]{0,20}\b12\b/i), `expected 12 words: ${text.slice(0, 400)}`);
      h.expect(has(text, /\b2\b[^\d]{0,20}sentences?|sentences?[^\d]{0,20}\b2\b/i), 'expected 2 sentences');
      for (const [words, sample] of [[3, 'हिन्दी भाषा है'], [3, 'മലയാളം എന്റെ ഭാഷ'], [5, "Don't pay 3.14 or 1,000"]]) {
        await h.fill('#wc-input', sample);
        await h.waitText('#wc-words', new RegExp(`^${words}$`));
      }
      await h.fill('#wc-input', 'The quick brown fox jumps over the lazy dog.');
      await h.openAll();
      await h.fill('#wc-find', 'the');
      await h.page.waitForTimeout(300);
      h.expect(/\b2\b/.test(await h.text('#wc-find-count')), `find "the" should count 2: ${await h.text('#wc-find-count')}`);
    },
  },
  {
    app: 'everyday', id: 'case-converter',
    async run(h) {
      await h.fill('#cc-input', 'hello   wonderful world');
      await h.clickText('Title Case');
      h.expect((await h.value('#cc-output')).trim() === 'Hello   Wonderful World' || (await h.value('#cc-output')).trim() === 'Hello Wonderful World', `title case gave "${await h.value('#cc-output')}"`);
      await h.fill('#cc-input', "don't stop");
      h.expect(await h.value('#cc-output') === "Don't Stop", `title case gave "${await h.value('#cc-output')}"`);
      await h.fill('#cc-input', 'hello   wonderful world');
      await h.clickText('UPPERCASE');
      h.expect(/^HELLO\s+WONDERFUL WORLD$/.test((await h.value('#cc-output')).trim()), `uppercase gave "${await h.value('#cc-output')}"`);
      await h.click('#cc-copy');
      h.expect((await h.copied()).some((t) => /HELLO/.test(t)), 'copy did not copy the output');
    },
  },
  {
    app: 'everyday', id: 'bill-splitter',
    async run(h) {
      await h.fill('#bs-amount', 1000);
      for (const name of ['Asha', 'Ben', 'Chen']) { await h.fill('#bs-person-name', name); await h.click('#bs-add-person'); }
      await h.page.waitForTimeout(300);
      // It starts with 3 placeholder people, so 6 in all: shares must add up to exactly 1000.
      const list = await h.text('#bs-result-list');
      const shares = [...list.matchAll(/share\s*\$?([\d,]+\.\d\d)/gi)].map((m) => Number(m[1].replace(/,/g, '')));
      const sum = Math.round(shares.reduce((a, b) => a + b, 0) * 100) / 100;
      h.expect(shares.length === 6 && sum === 1000 && shares.every((x) => x === 166.67 || x === 166.66), `6 shares of 1000 should be 166.67/166.66 adding to 1000: ${shares.join(', ')} = ${sum}`);
    },
  },
  {
    app: 'everyday', id: 'pocket-split',
    async run(h) {
      for (const name of ['Asha', 'Ben']) { await h.fill('#ps-member-name', name); await h.click('#ps-add-member'); }
      await h.fill('#ps-expense-name', 'Hotel');
      await h.fill('#ps-expense-amount', 300);
      await h.select('#ps-paid-by', { label: 'Asha' }).catch(() => h.select('#ps-paid-by', { index: 0 }));
      await h.click('#ps-add-expense');
      await h.page.waitForTimeout(400);
      const text = await all(h);
      h.expect(has(text, /Ben[^.]{0,40}(owes|pays|→|to)[^.]{0,30}Asha[^.]{0,30}150|150[^.]{0,40}Ben[^.]{0,30}Asha/i), `expected "Ben owes Asha 150": ${text.replace(/\s+/g, ' ').slice(0, 900)}`);
    },
  },
  {
    app: 'everyday', id: 'discount-calculator',
    async run(h) {
      await h.fill('#dc-price', 2000);
      await h.fill('#dc-discount', 25);
      await h.page.waitForTimeout(300);
      const text = await all(h);
      h.expect(has(text, /1,?500(\.00)?/) && has(text, /\b500(\.00)?\b/), `2000 at 25% off should be 1500 (save 500): ${text.replace(/\s+/g, ' ').slice(0, 600)}`);
    },
  },
  {
    app: 'everyday', id: 'emi-calculator',
    async run(h) {
      await h.fill('#emi-principal', 100000);
      await h.fill('#emi-rate', 12);
      await h.click('#emi-unit-months');
      await h.fill('#emi-tenure', 12);
      await h.page.waitForTimeout(300);
      const text = await all(h);
      // 1,00,000 at 12% for 12 months: EMI 8,884.88, total 1,06,618.55, interest 6,618.55.
      h.expect(has(text, /8,?884\.88/), `EMI should be 8,884.88: ${text.replace(/\s+/g, ' ').slice(0, 600)}`);
      h.expect(has(text, /6,?618\.5[45]/), 'total interest should be 6,618.55');
      // A mistyped tenure explains itself instead of freezing the page.
      await h.fill('#emi-tenure', 999999999);
      await h.waitText('#emi-status', /up to 100 years/);
    },
  },
  {
    app: 'everyday', id: 'percentage-change',
    async run(h) {
      await h.fill('#pc-original', 80);
      await h.fill('#pc-new', 100);
      await h.page.waitForTimeout(300);
      const text = await all(h);
      h.expect(has(text, /\+?25(\.0+)?\s?%/), `80 → 100 should be +25%: ${text.replace(/\s+/g, ' ').slice(0, 500)}`);
      await h.fill('#pc-original', 0);
      await h.page.waitForTimeout(300); // from 0 is undefined: must not show NaN/Infinity
      h.expect(!/NaN|Infinity/.test(await all(h)), 'percentage from 0 shows NaN or Infinity');
    },
  },
  {
    app: 'everyday', id: 'grocery-calculator',
    async run(h) {
      await h.fill('#gc-budget', 500);
      await h.fill('#gc-item', 'Rice');
      await h.fill('#gc-qty', 2);
      await h.fill('#gc-price', 45.5);
      await h.click('#gc-add');
      await h.fill('#gc-item', 'Milk');
      await h.fill('#gc-qty', 3);
      await h.fill('#gc-price', 30);
      await h.click('#gc-add');
      await h.page.waitForTimeout(300);
      h.expect(/181(\.00)?/.test(await h.text('#gc-total')), `2 × 45.50 + 3 × 30 = 181: ${await h.text('#gc-total')}`);
      await h.openAll();
      const csv = await h.download(() => h.click('#gc-download-csv'));
      h.expect(/Rice/.test(csv?.text || '') && /Milk/.test(csv?.text || ''), `CSV missing items: ${JSON.stringify(csv)}`);
    },
  },
  {
    app: 'everyday', id: 'invoice-maker', empty: '#inv-download',
    async run(h) {
      // Empty business name: no file, a clear message instead.
      await h.click('#inv-download');
      h.expect(/business name/i.test(await h.text('#inv-status')), `missing name should be explained: ${await h.text('#inv-status')}`);
      await h.select('#inv-currency', 'USD');
      await h.fill('#inv-shop-name', 'Sunrise Store');
      await h.fill('#inv-customer-name', 'Alex Morgan');
      const row = (i) => `#inv-items .invoice-item-row:nth-child(${i}) input`;
      await h.fill(`${row(1)}[data-key="name"]`, 'Phone case');
      await h.fill(`${row(1)}[data-key="qty"]`, 2);
      await h.fill(`${row(1)}[data-key="rate"]`, 250);
      await h.click('#inv-add-item');
      await h.fill(`${row(2)}[data-key="name"]`, 'Charger');
      await h.fill(`${row(2)}[data-key="rate"]`, '1199.50');
      await h.fill('#inv-discount', 5);
      await h.fill('#inv-tax-rate', 18);
      // 1,699.50 − 5% (84.98) = 1,614.52; + 18% (290.61) = 1,905.13
      await h.waitText('#inv-total', /1,905\.13/);
      h.expect(/84\.98/.test(await h.text('#inv-discount-total')), `discount: ${await h.text('#inv-discount-total')}`);
      h.expect(/290\.61/.test(await h.text('#inv-tax-total')), `tax: ${await h.text('#inv-tax-total')}`);
      h.expect(await h.count('#inv-preview canvas') === 1, 'preview should show one page');

      // A special price for this customer: charged at 200 instead of 250.
      await h.fill(`${row(1)}[data-key="special"]`, 200);
      // 1,599.50 − 5% (79.98) = 1,519.52; + 18% (273.51) = 1,793.03
      await h.waitText('#inv-total', /1,793\.03/);
      h.expect(/1,699\.50/.test(await h.text('#inv-regular')), `regular total: ${await h.text('#inv-regular')}`);
      h.expect(/100\.00/.test(await h.text('#inv-savings')), `special price savings: ${await h.text('#inv-savings')}`);
      h.expect(/179\.98/.test(await h.text('#inv-saved')), `customer saves (100 + 79.98): ${await h.text('#inv-saved')}`);
      await h.fill(`${row(1)}[data-key="special"]`, '');
      await h.waitText('#inv-total', /1,905\.13/);
      h.expect(await h.value('#inv-number') === 'INV-0001', `first number: ${await h.value('#inv-number')}`);

      const out = await h.download(() => h.click('#inv-download'));
      h.expect(out?.pdf && out.pdfPages === 1, `expected a 1-page PDF, got ${JSON.stringify(out && { pdf: out.pdf, pages: out.pdfPages, error: out.pdfError })}`);
      h.expect(out?.name === 'INV-0001.pdf', `file name: ${out?.name}`);
      h.expect(JSON.stringify(out?.pdfSizes) === '[[595,842]]', `A4 page expected: ${JSON.stringify(out?.pdfSizes)}`);

      // The next bill gets the next number, keeps the business, clears the items.
      await h.click('#inv-new');
      h.expect(await h.value('#inv-number') === 'INV-0002', `next number: ${await h.value('#inv-number')}`);
      h.expect(await h.value('#inv-shop-name') === 'Sunrise Store', 'business name should be kept');
      h.expect(await h.value(`${row(1)}[data-key="name"]`) === '', 'items should be cleared');

      // Quotations count on their own; receipts hide the due date.
      await h.clickText('Quotation');
      h.expect(await h.value('#inv-number') === 'QT-0001', `quotation number: ${await h.value('#inv-number')}`);
      await h.clickText('Receipt');
      h.expect(!(await h.visible('#inv-due')), 'receipt should not ask for a due date');

      // Yen has no decimals. (The tax rate is a saved setting, so clear it first.)
      await h.fill('#inv-tax-rate', '');
      await h.select('#inv-currency', 'JPY');
      await h.fill(`${row(1)}[data-key="name"]`, 'Tea');
      await h.fill(`${row(1)}[data-key="rate"]`, '99.6');
      await h.fill(`${row(1)}[data-key="qty"]`, 3);
      await h.waitText('#inv-total', /300(?![.,]\d)/);
      await h.select('#inv-currency', 'USD');
    },
  },
];
