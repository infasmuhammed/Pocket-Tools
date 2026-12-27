// Pocket SEO: the results people will put on their own sites.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildRobots, checkAddress, parseRobots, pathMatches } from '../apps/seo/js/tools/robots-txt.js';
import { buildSitemaps, checkSitemap, readAddresses, validDate } from '../apps/seo/js/tools/sitemap-maker.js';
import { makeSlugs, slugify } from '../apps/seo/js/tools/slug-maker.js';
import { buildSchema, checkData, parseFaq, parseHours, toScript } from '../apps/seo/js/tools/schema-maker.js';
import { buildTags, checkPage, cutText } from '../apps/seo/js/tools/social-preview.js';

const allowed = (file, bot, url) => checkAddress(parseRobots(file), bot, url).allowed;

test('robots.txt: the longest rule wins, and Allow wins a tie', () => {
  // The examples in Google's documentation and RFC 9309.
  const cases = [
    ['allow: /p\ndisallow: /', 'https://example.com/page', true],
    ['allow: /folder\ndisallow: /folder', 'https://example.com/folder/page', true],
    ['allow: /page\ndisallow: /*.htm', 'https://example.com/page.htm', false],
    ['allow: /page\ndisallow: /*.ph', 'https://example.com/page.php5', true],
    ['allow: /$\ndisallow: /', 'https://example.com/', true],
    ['allow: /$\ndisallow: /', 'https://example.com/page.htm', false],
  ];
  for (const [rules, url, expected] of cases) assert.equal(allowed(`user-agent: *\n${rules}`, 'Googlebot', url), expected, `${rules} ${url}`);
});

test('robots.txt: path patterns match as documented', () => {
  const yes = [['/fish', '/fish.html'], ['/fish', '/fishheads/yummy.html'], ['/fish/', '/fish/?id=anything'], ['/*.php', '/folder/filename.php?parameters'], ['/*.php$', '/folder/filename.php'], ['/fish*.php', '/fishheads/catfish.php?parameters'], ['/', '/any'], ['*', '/any'], ['/a*b*c$', '/abbc']];
  const no = [['/fish', '/Fish.asp'], ['/fish', '/catfish'], ['/fish/', '/fish'], ['/*.php$', '/filename.php?parameters'], ['/*.php', '/windows.PHP'], ['/fish*.php', '/Fish.PHP'], ['/ab*b$', '/ab']];
  for (const [rule, path] of yes) assert.ok(pathMatches(path, rule), `${rule} should match ${path}`);
  for (const [rule, path] of no) assert.ok(!pathMatches(path, rule), `${rule} should not match ${path}`);
  const start = Date.now();
  pathMatches(`/${'a'.repeat(20000)}`, `/${'*a'.repeat(2000)}*b$`);
  assert.ok(Date.now() - start < 500, 'many * must stay fast');
});

test('robots.txt: a crawler uses its own group, or else the * group', () => {
  const file = 'User-agent: *\nDisallow: /all/\n\nUser-agent: GPTBot\nUser-agent: ClaudeBot\nDisallow: /\n\nUser-agent: Googlebot\nDisallow: /g/\nSitemap: https://example.com/s.xml\nUser-agent: googlebot\nDisallow: /g2/';
  assert.equal(allowed(file, 'Googlebot', '/all/x'), true, 'groups are not combined with *');
  assert.equal(allowed(file, 'Googlebot', '/g2/x'), false, 'groups for the same crawler are combined');
  assert.equal(allowed(file, 'Googlebot-Image', '/g/x'), false, 'Googlebot-Image follows Googlebot');
  assert.equal(allowed(file, 'gptbot/1.2', '/x'), false);
  assert.equal(allowed(file, 'ClaudeBot', '/x'), false);
  assert.equal(allowed(file, 'Bingbot', '/all/x'), false);
  assert.equal(allowed(file, 'Bingbot', '/x'), true);
  assert.equal(allowed(file, 'GPTBot', '/robots.txt'), true);
  assert.equal(allowed('User-agent: *\nDisallow:', 'Bingbot', '/x'), true, 'an empty Disallow blocks nothing');
  assert.equal(allowed('User-agent: *\r\nDisallow: /caf%C3%A9 # menu', 'x', '/café'), false, 'encoded and plain letters are the same');
});

test('robots.txt: mistakes are named with their line', () => {
  const { issues, sitemaps } = parseRobots('Disallow: /early\nUser-agent: *\nDisallow: admin\nDissalow: /x\nCrawl-delay: 5\nNoindex: /y\nSitemap: /sitemap.xml\nSitemap: https://example.com/a.xml\nhello');
  assert.deepEqual(issues.map((i) => i.line), [1, 3, 4, 5, 6, 7, 9]);
  assert.deepEqual(sitemaps, ['https://example.com/a.xml']);
  assert.match(parseRobots('User-agent: *\nDisallow: /').issues[0].message, /whole site is blocked/);
  assert.equal(parseRobots('User-agent: GPTBot\nDisallow: /').issues.length, 0);
});

test('robots.txt: the file made from the options does what they say', () => {
  const file = buildRobots({ block: 'admin/\nhttps://example.com/cart?x=1\n/*.pdf$', allow: '/admin/help/', bots: ['GPTBot', 'CCBot'], sitemaps: 'https://example.com/sitemap.xml' });
  assert.equal(file, 'User-agent: *\nDisallow: /admin/\nDisallow: /cart?x=1\nDisallow: /*.pdf$\nAllow: /admin/help/\n\nUser-agent: GPTBot\nUser-agent: CCBot\nDisallow: /\n\nSitemap: https://example.com/sitemap.xml\n');
  assert.deepEqual(parseRobots(file).issues, []);
  assert.equal(allowed(file, 'Googlebot', '/admin/help/a'), true);
  assert.equal(allowed(file, 'Googlebot', '/admin/a'), false);
  assert.equal(allowed(file, 'CCBot', '/'), false);
  assert.equal(buildRobots({}), 'User-agent: *\nDisallow:\n');
  assert.equal(buildRobots({ access: 'none', bots: ['GPTBot'] }), 'User-agent: *\nDisallow: /\n');
});

test('sitemap: addresses are read, completed and cleaned', () => {
  const { pages, skipped, repeated, origins } = readAddresses('https://example.com/a?x=1&y=2 2026-12-27\n/about\nexample.com/contact\n\nhttps://example.com/about#team\nmailto:me@example.com\nhttps://example.com/b 27/12/2026\nhttps://example.com/two words here', 'example.com');
  assert.deepEqual(pages, [{ loc: 'https://example.com/a?x=1&y=2', lastmod: '2026-12-27' }, { loc: 'https://example.com/about', lastmod: '' }, { loc: 'https://example.com/contact', lastmod: '' }]);
  assert.deepEqual(skipped.map((s) => s.line), [6, 7, 8]);
  assert.equal(repeated, 1);
  assert.deepEqual(origins, ['https://example.com']);
  assert.match(readAddresses('/about').skipped[0].reason, /add your site address/);
  const [file] = buildSitemaps(pages);
  assert.match(file.text, /<loc>https:\/\/example\.com\/a\?x=1&amp;y=2<\/loc>\n {4}<lastmod>2026-12-27<\/lastmod>/);
  assert.deepEqual(buildSitemaps([]), []);
});

test('sitemap: a long list is split and gets an index', () => {
  const pages = Array.from({ length: 100001 }, (_, i) => ({ loc: `https://example.com/${i}`, lastmod: '' }));
  const files = buildSitemaps(pages);
  assert.deepEqual(files.map((f) => f.name), ['sitemap.xml', 'sitemap-1.xml', 'sitemap-2.xml', 'sitemap-3.xml']);
  assert.match(files[0].text, /<sitemapindex[\s\S]*https:\/\/example\.com\/sitemap-3\.xml/);
  assert.equal(files.slice(1).reduce((n, f) => n + f.text.match(/<loc>/g).length, 0), 100001);
  assert.equal(files[1].text.match(/<loc>/g).length, 50000);
  for (const file of buildSitemaps(pages.slice(0, 200), { maxBytes: 3000 }).slice(1)) assert.ok(Buffer.byteLength(file.text) <= 3000);
});

test('sitemap: dates follow the W3C form', () => {
  for (const date of ['2026', '2026-12', '2026-12-27', '2028-02-29', '2026-12-27T10:30Z', '2026-12-27T10:30:15.5+05:30']) assert.ok(validDate(date), date);
  for (const date of ['27-12-2026', '2026-13-01', '2026-02-29', '2026-12-27T10:30', '2026-12-27 10:30', '2026-12-27T25:00Z', 'today']) assert.ok(!validDate(date), date);
});

test('sitemap: the checker names each kind of problem once', () => {
  const namespace = 'http://www.sitemaps.org/schemas/sitemap/0.9';
  const e = (loc, lastmod = '', extra = false) => ({ loc, lastmod, extra });
  const now = Date.parse('2026-12-27');
  assert.deepEqual(checkSitemap({ root: 'urlset', namespace, entries: [e('https://a.com/')] }, now).problems, []);
  const { problems, count } = checkSitemap({ root: 'urlset', namespace: null, entries: [e('https://a.com/'), e('https://a.com/'), e('/x'), e(''), e('https://b.com/'), e('https://a.com/#x', 'yesterday'), e('https://a.com/y', '2030-01-01', true)] }, now);
  assert.equal(count, 7);
  assert.equal(problems.length, 9);
  assert.equal(problems.at(-1).level, 'note');
  assert.match(checkSitemap({ root: 'html', namespace: null, entries: [] }).problems[0].message, /starts with <html>/);
});

test('slugs: accents, other scripts, marks and options', () => {
  const cases = [
    ['  10 Easy Recipes, for Busy Days! ', '10-easy-recipes-for-busy-days'],
    ["Don't Stop: Rock & Roll", 'dont-stop-rock-and-roll'],
    ['Crème Brûlée — Straße, Łódź, Smørrebrød', 'creme-brulee-strasse-lodz-smorrebrod'],
    ['हिंदी में किताबें', 'हिंदी-में-किताबें'],
    ['日本語 の 本', '日本語-の-本'],
    ['İstanbul ığdır', 'istanbul-igdir'],
    ['Йод и ёлка', 'йод-и-ёлка'],
    ['🎉', ''],
  ];
  for (const [title, slug] of cases) assert.equal(slugify(title), slug, title);
  assert.equal(slugify('हिंदी Books 2026', { plain: true }), 'books-2026');
  assert.equal(slugify('The Art of the Deal', { dropSmall: true }), 'art-deal');
  assert.equal(slugify('To Be or The', { dropSmall: true }), 'be');
  assert.equal(slugify('The Of', { dropSmall: true }), 'the-of', 'never drops every word');
  assert.equal(slugify('one two three', { max: 9 }), 'one-two');
  assert.equal(slugify('extraordinary', { max: 5 }), 'extra');
  assert.equal(slugify('a b', { separator: '_' }), 'a_b');
});

test('slugs: every slug in a list is different', () => {
  assert.deepEqual(makeSlugs('Same\nsame!\nSame 2\nSAME').map((s) => s.slug), ['same', 'same-2', 'same-2-2', 'same-3']);
  const short = makeSlugs(Array(12).fill('abcdef').join('\n'), { max: 5 }).map((s) => s.slug);
  assert.equal(new Set(short).size, 12);
  assert.ok(short.every((slug) => slug.length <= 5), short.join());
});

test('structured data: only what was filled in, and it cannot break out of the script tag', () => {
  assert.equal(toScript(buildSchema('article', {})), '');
  const article = buildSchema('article', { kind: 'BlogPosting', headline: '</script><b>', image: 'https://a.com/1.jpg\nhttps://a.com/2.jpg', published: '2026-12-01', author: 'Ann', authorKind: 'Person' });
  assert.deepEqual(article, { '@context': 'https://schema.org', '@type': 'BlogPosting', headline: '</script><b>', image: ['https://a.com/1.jpg', 'https://a.com/2.jpg'], datePublished: '2026-12-01', author: { '@type': 'Person', name: 'Ann' } });
  const code = toScript(article);
  assert.equal(code.match(/<\/script>/g).length, 1);
  assert.deepEqual(JSON.parse(code.replace(/<\/?script[^>]*>/g, '')), article);
  const product = buildSchema('product', { name: 'Cup', price: '9.50', currency: 'usd', availability: 'InStock', rating: '4.5', ratings: '12' });
  assert.deepEqual(product.offers, { '@type': 'Offer', price: '9.50', priceCurrency: 'USD', availability: 'https://schema.org/InStock' });
  assert.deepEqual(product.aggregateRating, { '@type': 'AggregateRating', ratingValue: '4.5', ratingCount: '12' });
  assert.equal(product.brand, undefined);
});

test('structured data: opening hours and questions are read', () => {
  assert.deepEqual(parseHours('Mon-Wed 9:00-17:00'), { days: ['Monday', 'Tuesday', 'Wednesday'], opens: '09:00', closes: '17:00' });
  assert.deepEqual(parseHours('Saturday to Mon: 10:00 to 24:00').days, ['Saturday', 'Sunday', 'Monday']);
  assert.deepEqual(parseHours('Thurs 18:00–02:00'), { days: ['Thursday'], opens: '18:00', closes: '02:00' });
  for (const bad of ['Closed Sunday', 'Mon 9-5', 'Moon 09:00-10:00', 'Mon 25:00-26:00']) assert.equal(parseHours(bad), null, bad);
  assert.deepEqual(parseFaq('Q1?\nA1\nmore\n\n\nQ2?\n \nQ3?\nA3'), [{ question: 'Q1?', answer: 'A1\nmore' }, { question: 'Q2?', answer: '' }, { question: 'Q3?', answer: 'A3' }]);
  assert.equal(buildSchema('faq', { faq: 'Q1?\nA1\n\nQ2?' }).mainEntity.length, 1);
});

test('structured data: missing and wrong details are named', () => {
  assert.match(checkData('product', {}).join(' '), /product name.*price or a rating/);
  assert.deepEqual(checkData('product', { name: 'Cup', image: 'https://a.com/1.jpg', price: '9.50', currency: 'EUR' }), []);
  assert.equal(checkData('product', { name: 'Cup', image: '/1.jpg', price: '9,50 €', rating: '9' }).length, 6);
  assert.match(checkData('article', { published: '2026-12-02', modified: '2026-12-01' }).join(' '), /before the publish date/);
  assert.match(checkData('business', { country: 'USA', hours: 'always' }).join(' '), /two-letter.*left out/);
});

test('page tags: complete, escaped and only what was filled in', () => {
  const tags = buildTags({ title: 'Tea "&" <Cake>', description: 'Two\nlines', url: 'https://a.com/', image: 'https://a.com/p.jpg', alt: 'Tea', socialTitle: 'Tea!' }, { width: 1200, height: 630 });
  assert.match(tags, /^<title>Tea &quot;&amp;&quot; &lt;Cake&gt;<\/title>\n<meta name="description" content="Two lines">\n<link rel="canonical" href="https:\/\/a\.com\/">/);
  for (const line of ['<meta property="og:type" content="website">', '<meta property="og:title" content="Tea!">', '<meta property="og:image:width" content="1200">', '<meta property="og:image:alt" content="Tea">', '<meta name="twitter:card" content="summary_large_image">']) assert.ok(tags.includes(line), line);
  assert.doesNotMatch(tags, /site_name|undefined|content=""/);
  assert.match(buildTags({ title: 'x' }), /twitter:card" content="summary"/);
});

test('page checks name what is missing or will not work', () => {
  const good = { title: 'Tea', description: 'About tea', url: 'https://a.com/', image: 'https://a.com/p.jpg' };
  assert.deepEqual(checkPage(good, { width: 1200, height: 630, bytes: 1e5 }, 100), []);
  assert.equal(checkPage({}).length, 4);
  assert.match(checkPage({ ...good, image: '/p.jpg' })[0], /must be complete/);
  assert.match(checkPage(good, { width: 150, height: 150, bytes: 1 })[0], /at least 200/);
  assert.match(checkPage(good, null, 700)[0], /cut off/);
  assert.equal(cutText('one two three four', (text) => text.length <= 14), 'one two ...');
  assert.equal(cutText('short', () => true), 'short');
});
