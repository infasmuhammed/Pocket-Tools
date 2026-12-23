// Set 8: Pocket QA. The 13 tools shared with Pocket Dev run the same tests there.
import { SHARED_WITH_DEV } from '../../../scripts/sync-qa-tools.mjs';
import { tests as format } from './dev-format-encode.mjs';
import { tests as data } from './dev-data-ai.mjs';
import { tests as colors } from './dev-colors-mobile.mjs';

const shared = [...format, ...data, ...colors].filter((t) => SHARED_WITH_DEV.includes(t.id)).map((t) => ({ ...t, app: 'qa' }));
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';

const own = [
  {
    app: 'qa', id: 'bug-report', empty: PRIMARY,
    async run(h) {
      await h.fill('#br-title', 'Pay button <b>does nothing</b>');
      await h.fill('#br-steps', 'Open the cart\nSelect Pay');
      await h.fill('#br-expected', 'Payment opens');
      h.expect(/the actual result/.test(await h.text('#br-status')), 'should say what is missing');
      await h.fill('#br-actual', 'Nothing');
      const text = await h.text('#br-output');
      h.expect(/2\. Select Pay/.test(text) && /<b>does nothing<\/b>/.test(text) && /Browser:\*\* (Chrome|Safari|Firefox) \d/.test(text), `report wrong: ${text}`);
      await h.click('#br-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('## Pay button'), 'Copy did not copy the report');
      const file = await h.download(() => h.click('#br-download'));
      h.expect(file?.name === 'pay-button-b-does-nothing-b.md', `download name: ${file?.name}`);
      await h.page.waitForTimeout(400);
      await h.page.reload();
      await h.waitText('#br-output', /Select Pay/);
      await h.fill('#br-title', 'Last words');
      await h.page.reload(); // at once: the save is delayed, but must still happen
      await h.waitText('#br-output', /Last words/);
      await h.click('#br-clear');
      h.expect(await h.value('#br-title') === '', 'Clear should empty the form');
    },
  },
  {
    app: 'qa', id: 'test-cases', empty: PRIMARY,
    async run(h) {
      h.expect(await h.count('.qa-case') === 2, 'two examples to start');
      await h.click('#tc-add');
      await h.fill('#tc-title-2', 'Third, "quoted"');
      await h.select('#tc-result-0', 'Pass');
      h.expect(/TC-003,"Third, ""quoted"""/.test(await h.text('#tc-output')), `CSV: ${await h.text('#tc-output')}`);
      await h.click('.qa-case [data-action="copy"]');
      h.expect(await h.count('.qa-case') === 4 && await h.value('#tc-result-1') === 'Not run', 'Duplicate should add a case that is not run');
      const file = await h.download(() => h.click('#tc-download'));
      h.expect(file?.name === 'test-cases.csv' && /TC-004/.test(file.text), 'CSV download');
      await h.page.waitForTimeout(400);
      await h.page.reload();
      await h.waitText('#tc-output', /TC-004/);
      await h.fill('#tc-title-0', 'Last words');
      await h.page.evaluate(() => { location.hash = '#/tool/http-status'; });
      await h.waitText('#tool-container', /Too Many Requests/);
      await h.page.evaluate(() => { location.hash = '#/tool/test-cases'; });
      await h.waitText('#tc-output', /Last words/);
      await h.click('#tc-clear');
      h.expect(await h.count('.qa-case') === 0, 'Delete all');
    },
  },
  {
    app: 'qa', id: 'qa-checklist', empty: PRIMARY,
    async run(h) {
      await h.select('#ck-type', 'upload');
      await h.click('.qa-check [data-state="Fail"]');
      await h.fill('.qa-check .qa-note', 'Spins forever');
      await h.fill('#ck-new', 'My own <i>check</i>');
      await h.click('#ck-add-form button');
      h.expect(await h.count('.qa-check') === 13, 'own check added');
      await h.click('#ck-copy');
      const text = (await h.copied()).at(-1) || '';
      h.expect(/\(\*\*FAIL\*\*\): Spins forever/.test(text) && /- \[ \] My own <i>check<\/i>/.test(text), `copied: ${text}`);
    },
  },
  {
    app: 'qa', id: 'test-data', empty: PRIMARY,
    async run(h) {
      await h.fill('#td-count', 50);
      await h.fill('#td-seed', 'demo');
      await h.select('#td-format', 'json');
      await h.waitText('#td-output', /^\[/);
      const first = await h.text('#td-output');
      h.expect(JSON.parse(first).length === 50, '50 rows');
      await h.click('#td-run');
      await h.fill('#td-seed', 'demo');
      await h.page.waitForTimeout(250);
      h.expect(await h.text('#td-output') === first, 'the same seed should give the same rows');
      await h.select('#td-format', 'sql');
      await h.page.waitForTimeout(250);
      h.expect(await h.visible('#td-table') && /^INSERT INTO users \(/.test(await h.text('#td-output')), 'SQL output');
      const file = await h.download(() => h.click('#td-download'));
      h.expect(file?.name === 'test-data.sql', 'SQL download');
    },
  },
  {
    app: 'qa', id: 'edge-cases', empty: PRIMARY,
    async run(h) {
      await h.fill('#ec-search', 'one space');
      await h.click('[data-pick]');
      h.expect((await h.copied()).at(-1) === ' ', 'a single space must be copied exactly');
      await h.fill('#ec-search', 'script tag');
      h.expect(await h.count('#tool-container script') === 0 && /<script>/.test(await h.text('#ec-list')), 'code must show as text');
      await h.fill('#ec-search', 'zzzz');
      h.expect(await h.visible('#ec-empty'), 'no matches message');
      await h.fill('#ec-length', 1000);
      await h.click('#ec-long-copy');
      h.expect((await h.copied()).at(-1).length === 1000, 'long text length');
    },
  },
  {
    app: 'qa', id: 'boundary-values', empty: PRIMARY,
    async run(h) {
      await h.fill('#bv-min', '0.5'); await h.fill('#bv-max', '9.99'); await h.fill('#bv-step', '0.01');
      const text = await h.text('#bv-rows');
      h.expect(/0\.49/.test(text) && /10\.00/.test(text), `values: ${text}`);
      await h.select('#bv-type', 'length'); await h.fill('#bv-min', '0'); await h.fill('#bv-max', '20');
      h.expect(!(await h.visible('#bv-step')), 'step is hidden for text');
      await h.page.locator('#bv-rows button').last().click();
      h.expect((await h.copied()).at(-1)?.length === 21, 'one over the limit');
      await h.fill('#bv-min', '50');
      h.expect(/larger/.test(await h.text('#bv-status')), 'explains a bad range');
      await h.select('#bv-type', 'date');
      h.expect(/2026-12-31/.test(await h.text('#bv-rows')), 'day before the first date');
    },
  },
  {
    app: 'qa', id: 'pairwise', empty: PRIMARY,
    async run(h) {
      const rows = await h.count('#pw-table tbody tr');
      h.expect(rows >= 12 && rows <= 16, `expected a short set, got ${rows}`);
      await h.click('#pw-copy');
      h.expect((await h.copied()).at(-1)?.startsWith('Test,Browser,Device'), 'CSV copy');
      await h.fill('#pw-input', 'Only one: a, b');
      await h.waitText('#pw-status', /at least two/);
      h.expect(await h.page.locator('#pw-copy').isDisabled(), 'nothing to copy');
    },
  },
  {
    app: 'qa', id: 'test-files', empty: false,
    async run(h) {
      // The harness opens PDFs with Pocket Everyday's PDF libraries, looked up next to the open app.
      await h.page.route('**/apps/qa/lib/**', async (route) => route.fulfill({ response: await route.fetch({ url: route.request().url().replace('/apps/qa/', '/apps/everyday/') }) }));
      await h.select('#tf-unit', 'kb'); await h.fill('#tf-size', 200);
      for (const type of ['pdf', 'jpg', 'png', 'zip', 'json', 'csv', 'txt', 'bin']) {
        await h.select('#tf-type', type);
        for (const [make, size] of [['exact', 204800], ['under', 204799], ['over', 204801]]) {
          const file = await h.download(() => h.click(`[data-make="${make}"]`));
          h.expect(file?.size === size, `${type} ${make}: ${file?.size} bytes, expected ${size}`);
          if (type === 'pdf') h.expect(file?.pdfPages === 1 && /Pocket QA test file/.test(file.pdfText?.[0] || ''), `PDF does not open: ${file?.pdfError}`);
          if (type === 'jpg' || type === 'png') h.expect(file?.image?.w === 640, `${type} does not open: ${file?.imageError}`);
          if (type === 'zip') h.expect(file?.zip, 'not a ZIP');
        }
      }
      await h.select('#tf-type', 'png'); await h.select('#tf-unit', 'b'); await h.fill('#tf-size', 10);
      await h.click('[data-make="exact"]');
      await h.waitText('#tf-status', /smallest/);
    },
  },
  {
    app: 'qa', id: 'text-compare', empty: PRIMARY,
    async run(h) {
      h.expect(/- plan: pro\n\+ plan: free/.test(await h.text('#tx-output')), `diff: ${await h.text('#tx-output')}`);
      await h.select('#tx-mode', 'json');
      h.expect(/not valid JSON/.test(await h.text('#tx-status')), 'explains bad JSON');
      await h.fill('#tx-expected', '{"a":{"b":1},"x":1}'); await h.fill('#tx-actual', '{"x":1,"a":{"b":2}}');
      await h.waitText('#tx-output', /\$\.a\.b: expected 1, got 2/);
      await h.fill('#tx-actual', '{"x":1,"a":{"b":1}}');
      await h.waitText('#tx-status', /They match/);
    },
  },
  {
    app: 'qa', id: 'http-status', empty: PRIMARY,
    async run(h) {
      await h.fill('#hs-search', '429');
      h.expect(await h.count('#hs-list li') === 1, 'one match for 429');
      await h.click('#hs-list button');
      h.expect((await h.copied()).at(-1) === '429 Too Many Requests', 'copy');
      await h.fill('#hs-search', '');
      await h.select('#hs-group', '5');
      h.expect(!/404/.test(await h.text('#hs-list')), '5xx only');
    },
  },
];

export const tests = [...own, ...shared];
