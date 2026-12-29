// Set 6: Pocket Dev → Formatters (6) and Encode & Crypto (5).
const flat = (t) => t.replace(/\s+/g, ' ');
const out = (h, sel) => h.page.$eval(sel, (el) => el.value ?? el.textContent);

export const tests = [
  {
    app: 'dev', id: 'json-formatter',
    async run(h) {
      await h.fill('#jf-input', '{"b":1,"a":[1,2],"c":{"z":true,"y":null}}');
      await h.click('#jf-sort');
      const sorted = await out(h, '#jf-output');
      h.expect(sorted.indexOf('"a"') < sorted.indexOf('"b"') && sorted.indexOf('"y"') < sorted.indexOf('"z"'), `keys not sorted: ${sorted}`);
      await h.click('#jf-minify');
      h.expect((await out(h, '#jf-output')).trim() === '{"b":1,"a":[1,2],"c":{"z":true,"y":null}}', `minify wrong: ${await out(h, '#jf-output')}`);
      await h.fill('#jf-input', '{"a": 1,}');
      await h.click('#jf-format');
      h.expect(/error|invalid|unexpected|position|line/i.test(await h.text('#jf-status')), `invalid JSON should explain the error: ${await h.text('#jf-status')}`);
    },
  },
  {
    app: 'dev', id: 'html-formatter',
    async run(h) {
      await h.fill('#hf-input', '<div><p>Hello <b>world</b></p><ul><li>a</li></ul></div>');
      await h.click('#hf-format');
      const f = await out(h, '#hf-output');
      h.expect(/\n\s+<p>/.test(f) && /\n\s+<li>/.test(f), `format should indent nested tags: ${f}`);
      await h.click('#hf-minify');
      h.expect(!/\n/.test((await out(h, '#hf-output')).trim()), 'minify should be one line');
    },
  },
  {
    app: 'dev', id: 'css-minifier',
    async run(h) {
      await h.fill('#cm-input', '/* note */\na {\n  color: red;\n  margin: 0 auto;\n}\n\nb { padding: 4px; }');
      await h.click('#cm-minify');
      const m = (await out(h, '#cm-output')).trim();
      h.expect(m === 'a{color:red;margin:0 auto}b{padding:4px}', `minified CSS wrong: ${m}`);
      await h.fill('#cm-input', '.menu :hover { width: calc(100% + 10px); }');
      await h.click('#cm-minify');
      const calc = (await out(h, '#cm-output')).trim();
      h.expect(calc === '.menu :hover{width:calc(100% + 10px)}', `minifying changed what the CSS means: ${calc}`);
    },
  },
  {
    app: 'dev', id: 'xml-formatter',
    // Firefox logs its own "XML Parsing Error" when the tool checks broken XML.
    allowConsole: [/XML Parsing Error/],
    async run(h) {
      await h.fill('#xf-input', '<root><item id="1">One</item><item id="2"><name>Two</name></item></root>');
      await h.click('#xf-format');
      const f = await out(h, '#xf-output');
      h.expect(/\n\s+<item id="1">One<\/item>/.test(f) && /\n\s{4,}<name>Two<\/name>/.test(f), `XML not indented: ${f}`);
      await h.fill('#xf-input', '<root><open></root>');
      await h.click('#xf-format');
      h.expect(/error|invalid|mismatch|parse/i.test(await h.text('#xf-status')), `broken XML should report an error: ${await h.text('#xf-status')}`);
    },
  },
  {
    app: 'dev', id: 'markdown-preview',
    async run(h) {
      await h.fill('#md-input', '# Title\n\nSome **bold** and a [link](https://example.com).\n\n<script>window.__pwned = 1</script><img src=x onerror="window.__pwned=2">\n\n- one\n- two');
      await h.page.waitForTimeout(400);
      const html = await h.page.$eval('#md-preview', (el) => el.innerHTML);
      h.expect(/<h1[^>]*>Title<\/h1>/.test(html) && /<strong>bold<\/strong>/.test(html) && /<li>two<\/li>/.test(html), `preview missing heading/bold/list: ${html.slice(0, 300)}`);
      h.expect(!(await h.page.$('#md-preview script, #md-preview [onerror], #md-preview iframe')), 'unsafe HTML reached the preview as real elements');
      h.expect(!(await h.page.evaluate(() => window.__pwned)), 'script in Markdown ran');
    },
  },
  {
    app: 'dev', id: 'csv-json-converter',
    async run(h) {
      await h.fill('#cj-input', 'name,city,note\nAsha,Kochi,"likes, commas"\nBen,Pune,"says ""hi"""');
      await h.click('#cj-to-json');
      let data = null;
      try { data = JSON.parse(await out(h, '#cj-output')); } catch {}
      h.expect(Array.isArray(data) && data.length === 2 && data[0].note === 'likes, commas' && data[1].note === 'says "hi"', `CSV with quotes and commas parsed wrong: ${await out(h, '#cj-output')}`);
      await h.fill('#cj-input', JSON.stringify(data || []));
      await h.click('#cj-to-csv');
      h.expect(/"likes, commas"/.test(await out(h, '#cj-output')), `JSON back to CSV should quote commas: ${await out(h, '#cj-output')}`);
    },
  },
  {
    app: 'dev', id: 'regex-tester',
    async run(h) {
      await h.fill('#rx-pattern', '(\\d{3})-(\\d{4})');
      await h.fill('#rx-flags', 'g');
      await h.fill('#rx-text', 'Call 555-1234 or 555-9876, not 55-12.');
      // Waits for the answer: the worker file may still be loading.
      await h.waitText('#tool-container', /\b2\b[^\d]{0,15}match/i);
      await h.fill('#rx-pattern', '([a-');
      await h.waitText('#rx-status', /invalid|error|unterminated/i);
    },
  },
  {
    app: 'dev', id: 'base64',
    async run(h) {
      await h.fill('#b64-input', 'héllo ✓');
      await h.click('#b64-encode');
      const enc = (await out(h, '#tool-container .output, #b64-output')).trim();
      h.expect(enc === 'aMOpbGxvIOKckw==', `UTF-8 text should encode to aMOpbGxvIOKckw==, got ${enc}`);
      await h.fill('#b64-input', 'aMOpbGxvIOKckw==');
      await h.click('#b64-decode');
      h.expect((await out(h, '#tool-container .output, #b64-output')).trim() === 'héllo ✓', 'decode should give back héllo ✓');
    },
  },
  {
    app: 'dev', id: 'url-encoder',
    async run(h) {
      await h.fill('#url-input', 'a b&c=d/é');
      await h.click('#url-encode');
      h.expect((await out(h, '#url-output')).trim() === 'a%20b%26c%3Dd%2F%C3%A9', `encodeURIComponent gave ${await out(h, '#url-output')}`);
      await h.fill('#url-input', 'a%20b%26c%3Dd%2F%C3%A9');
      await h.click('#url-decode');
      h.expect((await out(h, '#url-output')).trim() === 'a b&c=d/é', 'decode should reverse it');
      await h.fill('#url-input', '%E0%A4%A');
      await h.click('#url-decode');
      h.expect(/invalid|error|malformed/i.test(flat(await h.text('#tool-container'))), 'malformed %-encoding should show an error');
    },
  },
  {
    app: 'dev', id: 'jwt-decoder',
    async run(h) {
      await h.fill('#jwt-input', 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJzdWIiOiIxMjM0NTY3ODkwIiwibmFtZSI6IkpvaG4gRG9lIiwiaWF0IjoxNTE2MjM5MDIyfQ.SflKxwRJSMeKKF2QT4fwpMeJf36POk6yJV_adQssw5c');
      await h.click('#jwt-decode');
      const t = flat(await h.text('#tool-container'));
      h.expect(/HS256/.test(t) && /John Doe/.test(t) && /1234567890/.test(t), `header/payload not decoded: ${t.slice(0, 500)}`);
      h.expect(/2018/.test(t), 'iat 1516239022 should show as a 2018 date');
      await h.fill('#jwt-input', 'not.a.jwt');
      await h.click('#jwt-decode');
      h.expect(/invalid|error|could not/i.test(await h.text('#jwt-status')), `a broken token should show an error: ${await h.text('#jwt-status')}`);
    },
  },
  {
    app: 'dev', id: 'hash-generator',
    async run(h) {
      await h.fill('#hash-input', 'abc');
      await h.click('#hash-run');
      await h.page.waitForTimeout(400);
      const t = flat(await h.text('#tool-container'));
      h.expect(/ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad/i.test(t), 'SHA-256("abc") wrong or missing');
      h.expect(/a9993e364706816aba3e25717850c26c9cd0d89d/i.test(t), 'SHA-1("abc") wrong or missing');
    },
  },
];
