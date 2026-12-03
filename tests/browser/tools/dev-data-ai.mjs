// Set 7: Pocket Dev → Data & Time (6) and AI (2).
const flat = (t) => t.replace(/\s+/g, ' ');
const out = (h, sel) => h.page.$eval(sel, (el) => el.value ?? el.textContent);

export const tests = [
  {
    app: 'dev', id: 'timestamp-converter',
    async run(h) {
      await h.fill('#ts-input', '1700000000');
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#tool-container'));
      h.expect(/2023-11-14T22:13:20(\.000)?Z/.test(t), `1700000000 is 2023-11-14T22:13:20Z: ${t.slice(0, 500)}`);
      await h.fill('#ts-input', '1700000000000');
      await h.page.waitForTimeout(300);
      h.expect(/2023-11-14T22:13:20/.test(flat(await h.text('#tool-container'))), 'milliseconds should be detected too');
    },
  },
  {
    app: 'dev', id: 'uuid-generator',
    async run(h) {
      await h.fill('#uuid-count', 25);
      await h.click('#uuid-run');
      const ids = (await out(h, '#uuid-output')).match(/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/gi) || [];
      h.expect(ids.length === 25, `asked for 25 UUIDs, got ${ids.length}`);
      h.expect(new Set(ids).size === ids.length, 'UUIDs are not unique');
      const mode = await h.value('#uuid-mode');
      if (/4/.test(mode)) h.expect(ids.every((u) => /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab]/i.test(u)), 'not valid v4 UUIDs');
    },
  },
  {
    app: 'dev', id: 'lorem-ipsum',
    async run(h) {
      await h.fill('#li-count', 4);
      await h.click('#li-run');
      const t = (await out(h, '#li-output')).trim();
      const paras = t.split(/\n\s*\n/).filter(Boolean);
      h.expect(paras.length === 4 || /words|sentences/i.test(await h.value('#li-format')), `asked for 4 paragraphs, got ${paras.length}`);
    },
  },
  {
    app: 'dev', id: 'dummy-json',
    async run(h) {
      await h.fill('#dj-count', 12);
      await h.click('#dj-run');
      const raw = await out(h, '#dj-output');
      let data = null;
      try { data = JSON.parse(raw); } catch {}
      if (!data) { const lines = raw.trim().split('\n'); try { data = lines.map((l) => JSON.parse(l)); } catch {} }
      h.expect(Array.isArray(data) && data.length === 12, `expected 12 records of valid JSON: ${raw.slice(0, 200)}`);
    },
  },
  {
    app: 'dev', id: 'semver-compare',
    async run(h) {
      const check = async (a, b, re, label) => {
        await h.fill('#sv-a', a); await h.fill('#sv-b', b); await h.page.waitForTimeout(250);
        const t = flat(await h.text('#tool-container'));
        h.expect(re.test(t), `${label}: ${t.slice(0, 300)}`);
      };
      await check('1.2.3', '1.10.0', /1\.2\.3\s*(<|is (older|lower|less))|1\.10\.0\s*(>|is (newer|higher|greater))|B is newer|newer/i, '1.2.3 < 1.10.0 (numeric, not text order)');
      await check('1.0.0-beta', '1.0.0', /1\.0\.0-beta\s*(<|is (older|lower|less))|1\.0\.0\s*(>|is newer)|prerelease|newer/i, '1.0.0-beta < 1.0.0');
      await check('2.0.0+build.1', '2.0.0+build.2', /equal|same|=/i, 'build metadata is ignored');
      await check('1.2', 'banana', /invalid|not a valid|error/i, 'invalid versions should be flagged');
    },
  },
  {
    app: 'dev', id: 'case-converter',
    async run(h) {
      await h.fill('#case-input', 'Hello world-of XMLHttp_request');
      await h.page.waitForTimeout(300);
      const t = flat(await h.text('#tool-container'));
      h.expect(/helloWorldOfXmlHttpRequest|helloWorldOfXMLHttpRequest/.test(t), `camelCase missing: ${t.slice(0, 500)}`);
      h.expect(/hello_world_of_xml_http_request/.test(t), 'snake_case missing');
      h.expect(/hello-world-of-xml-http-request/.test(t), 'kebab-case missing');
    },
  },
  {
    app: 'dev', id: 'jsonl-validator',
    async run(h) {
      await h.fill('#jsonl-input', '{"messages":[{"role":"user","content":"hi"}]}\n{"messages":[{"role":"assistant","content":"yo"}]}\n{"messages": [broken}');
      await h.page.waitForTimeout(400);
      const t = flat(await h.text('#tool-container'));
      h.expect(/line 3/i.test(t) || /\b3\b[^.]{0,30}(invalid|error)/i.test(t), `the broken 3rd line should be reported: ${t.slice(0, 500)}`);
      h.expect(/RECORDS 3 ISSUES 1\b/i.test(t), `should count 3 records with 1 issue: ${t.slice(0, 400)}`);
    },
  },
  {
    app: 'dev', id: 'token-estimator',
    async run(h) {
      const text = 'The quick brown fox jumps over the lazy dog. '.repeat(40);
      await h.fill('#te-input', text);
      await h.page.waitForTimeout(400);
      const t = flat(await h.text('#te-stats'));
      const nums = (t.match(/\d[\d,]*/g) || []).map((n) => Number(n.replace(/,/g, '')));
      // ~1,800 characters of plain English is roughly 350-500 tokens.
      h.expect(nums.some((n) => n >= 300 && n <= 600), `token estimate for 1,800 chars of English looks off: ${t}`);
    },
  },
];
