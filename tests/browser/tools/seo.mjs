// Set 10: Pocket SEO.
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';

export const tests = [
  {
    app: 'seo', id: 'social-preview', empty: PRIMARY, file: { sel: '#sp-picture' },
    async run(h) {
      await h.fill('#sp-title', 'Tea & <b>Cake</b>');
      await h.fill('#sp-description', 'word '.repeat(60));
      await h.fill('#sp-url', 'https://www.example.com/caf%C3%A9/tea');
      h.expect(await h.text('[data-show="google-title"]') === 'Tea & <b>Cake</b>', 'the title must show as typed');
      h.expect(await h.text('[data-show="trail"]') === 'https://www.example.com › café › tea', `trail: ${await h.text('[data-show="trail"]')}`);
      const shown = await h.text('[data-show="google-description"]');
      h.expect(shown.length <= 160 && shown.endsWith('word ...'), `description cut wrong: ${shown.length}`);
      h.expect(/<title>Tea &amp; &lt;b&gt;Cake/.test(await h.text('#sp-output')), 'tags must be escaped');
      await h.upload('#sp-picture', [{ kind: 'image', w: 1200, h: 628 }]);
      h.expect(await h.count('.seo-picture img') === 3, 'the picture should show in three previews');
      h.expect(!/The picture is|shape/.test(await h.text('#sp-checks')), 'a 1200 x 628 picture is fine');
      await h.fill('#sp-image', '/p.png');
      h.expect(/picture address must be complete/.test(await h.text('#sp-checks')), 'should point out a short picture address');
      h.expect(/og:image:width" content="1200"/.test(await h.text('#sp-output')), 'picture size missing');
      await h.click('#sp-copy');
      h.expect(/og:title/.test((await h.copied()).at(-1)), 'Copy did not copy the tags');
      await h.click('#sp-picture-clear');
      h.expect(await h.count('.seo-picture img') === 0, 'Remove the picture');
      await h.openAll();
      // Nothing in the pasted code may run or load.
      await h.fill('#sp-html', '<html><head><title>One &amp; only</title><meta content="From code" name="Description"><meta property="og:title" content="Shared"><meta property="og:image" content="https://example.com/a.jpg"><link rel="canonical" href="https://example.com/x"><script>window.__ran = 1</script></head><body><img src="https://example.com/no.png" onerror="window.__ran = 1"></body></html>');
      await h.click('#sp-read');
      h.expect(await h.value('#sp-title') === 'One & only' && await h.value('#sp-description') === 'From code' && await h.value('#sp-socialTitle') === 'Shared' && await h.value('#sp-url') === 'https://example.com/x', 'tags were not read from the code');
      h.expect(await h.text('.seo-preview[aria-label="X preview"] h3') === 'Shared', 'the shared title should be used');
      h.expect(!await h.page.evaluate(() => window.__ran), 'pasted code ran');
      await h.fill('#sp-html', 'just text');
      await h.click('#sp-read');
      h.expect(await h.value('#sp-title') === 'One & only', 'text without tags must not empty the form');
    },
  },
  {
    app: 'seo', id: 'schema-maker', empty: PRIMARY,
    async run(h) {
      await h.fill('#sc-headline', 'Hello </script>');
      h.expect(/Good to add/.test(await h.text('#sc-checks')), 'should say what to add');
      await h.select('#sc-type', 'product');
      await h.fill('#sc-name', 'Cup');
      await h.fill('#sc-price', '9.50');
      h.expect(/currency code/.test(await h.text('#sc-checks')), 'should ask for the currency');
      await h.fill('#sc-currency', 'eur');
      await h.select('#sc-availability', 'InStock');
      const code = await h.text('#sc-output');
      const data = JSON.parse(code.replace(/<\/?script[^>]*>/g, ''));
      h.expect(data['@type'] === 'Product' && data.offers.priceCurrency === 'EUR' && data.offers.availability === 'https://schema.org/InStock', `product: ${code}`);
      await h.click('#sc-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('<script type="application/ld+json">'), 'Copy');
      await h.select('#sc-type', 'business');
      await h.fill('#sc-hours', 'Mon-Fri 09:00-17:00\nSat open');
      h.expect(/"Friday"/.test(await h.text('#sc-output')) && /"Sat open" was left out/.test(await h.text('#sc-checks')), 'opening hours');
      await h.select('#sc-type', 'faq');
      h.expect(/stopped showing/.test(await h.text('#sc-note')), 'must say that Google no longer shows these');
      await h.select('#sc-type', 'article');
      h.expect(await h.value('#sc-headline') === 'Hello </script>', 'details are kept when switching');
      h.expect(/Hello \\u003c\/script>/.test(await h.text('#sc-output')), 'a value must not close the script tag');
    },
  },
  {
    app: 'seo', id: 'slug-maker', empty: PRIMARY,
    async run(h) {
      await h.fill('#sl-titles', 'Crème Brûlée & Co.\nहिंदी में किताबें\n🎉\nCreme brulee and co');
      h.expect(await h.text('#sl-output') === 'creme-brulee-and-co\nहिंदी-में-किताबें\ncreme-brulee-and-co-2', `slugs: ${await h.text('#sl-output')}`);
      h.expect(/3 slugs.*1 repeated.*1 left out/.test(await h.text('#sl-status')), `status: ${await h.text('#sl-status')}`);
      await h.fill('#sl-prefix', 'https://example.com/blog');
      await h.select('#sl-separator', '_');
      await h.check('#sl-plain');
      h.expect(await h.text('#sl-output') === 'https://example.com/blog/creme_brulee_and_co\nhttps://example.com/blog/creme_brulee_and_co_2', `options: ${await h.text('#sl-output')}`);
      await h.click('#sl-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('https://example.com/blog/creme'), 'Copy');
      const file = await h.download(() => h.click('#sl-download'));
      h.expect(file?.name === 'slugs.csv' && /Crème Brûlée & Co\.,https:\/\/example\.com\/blog\/creme/.test(file.text), `CSV: ${file?.text}`);
    },
  },
  {
    app: 'seo', id: 'robots-txt', empty: PRIMARY,
    async run(h) {
      await h.fill('#rt-block', '/admin/');
      await h.fill('#rt-allow', '/admin/help/');
      await h.check('[data-bot="GPTBot"]');
      h.expect(/Disallow: \/admin\/\nAllow: \/admin\/help\/\n\nUser-agent: GPTBot\nDisallow: \/\n/.test(await h.value('#rt-file')), `file: ${await h.value('#rt-file')}`);
      await h.fill('#rt-urls', '/admin/x\nhttps://example.com/admin/help/a\n/');
      const results = async () => h.page.locator('#rt-results li').allInnerTexts();
      h.expect((await results()).map((r) => r.split(':')[0]).join() === 'Blocked,Allowed,Allowed', `results: ${await results()}`);
      h.expect(/Line 2: Disallow: \/admin\//.test((await results())[0]), 'should name the line');
      await h.fill('#rt-bot', 'GPTBot');
      h.expect((await results()).every((r) => r.startsWith('Blocked')), 'GPTBot should be blocked everywhere');
      const file = await h.download(() => h.click('#rt-download'));
      h.expect(file?.name === 'robots.txt' && /GPTBot/.test(file.text), 'download');
      // A pasted file is checked, and the options do not write over it.
      await h.fill('#rt-file', 'User-agent: *\nDissalow: /x');
      h.expect(/Line 2: "dissalow"/.test(await h.text('#rt-issues')), 'should point out the typo');
      await h.fill('#rt-block', '/other/');
      h.expect(/Dissalow/.test(await h.value('#rt-file')), 'options must not replace a pasted file');
      await h.click('#rt-copy');
      h.expect(/Dissalow/.test((await h.copied()).at(-1)), 'Copy');
    },
  },
  {
    app: 'seo', id: 'sitemap-maker', empty: PRIMARY, imperfect: false, file: { sel: '#sm-open' },
    allowConsole: [/XML Parsing Error/], // Firefox logs broken XML by itself
    async run(h) {
      await h.fill('#sm-site', 'example.com');
      await h.fill('#sm-urls', '/a?x=1&y=2 2026-12-01\n/b\n/b\nmailto:x');
      h.expect(/2 addresses in the sitemap.*1 repeat left out.*1 line left out/s.test(await h.text('#sm-status')), `status: ${await h.text('#sm-status')}`);
      const file = await h.download(() => h.click('#sm-download'));
      h.expect(file?.name === 'sitemap.xml' && /<loc>https:\/\/example\.com\/a\?x=1&amp;y=2<\/loc>/.test(file.text), `sitemap: ${file?.text}`);
      await h.fill('#sm-xml', file.text);
      h.expect(/No problems found in a sitemap with 2 addresses/.test(await h.text('#sm-check-status')), `own sitemap: ${await h.text('#sm-check-status')}`);
      await h.fill('#sm-xml', file.text.replace('&amp;', '&'));
      h.expect(/An & must be written as &amp;/.test(await h.text('#sm-check-status')), `broken &: ${await h.text('#sm-check-status')}`);
      await h.page.locator('#sm-open').setInputFiles({ name: 'old.xml', mimeType: 'text/xml', buffer: Buffer.from('<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:image="http://www.google.com/schemas/sitemap-image/1.1"><url><loc>https://example.com/</loc><image:image><image:loc>https://cdn.example.com/1.jpg</image:loc></image:image><priority>1</priority></url><url><loc>/about</loc><lastmod>1.12.2026</lastmod></url></urlset>') });
      await h.waitText('#sm-problems', /\/about/);
      h.expect(/2 problems found/.test(await h.text('#sm-check-status')) && /Google ignores <priority>/.test(await h.text('#sm-problems')), `check: ${await h.text('#sm-check-status')}`);
      await h.page.evaluate(() => { const el = document.querySelector('#sm-urls'); el.value = Array.from({ length: 50001 }, (_, i) => `/p/${i}`).join('\n'); el.dispatchEvent(new Event('input', { bubbles: true })); });
      await h.waitText('#sm-status', /50,001 addresses[^]*Split into 2 files/);
      const second = await h.download(() => h.click('#sm-files .btn:last-child'));
      h.expect(second?.name === 'sitemap-2.xml' && /\/p\/50000</.test(second.text), 'second part of a long list');
    },
  },
];
