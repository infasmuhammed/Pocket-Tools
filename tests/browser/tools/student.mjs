// Set 13: Pocket Student.
const PRIMARY = '#tool-container .btn:not(.btn-secondary):visible';
const lastText = (h) => h.page.evaluate(() => window.__downloads.at(-1).blob.text());

export const tests = [
  {
    app: 'student', id: 'gpa-calculator', empty: PRIMARY,
    async run(h) {
      await h.waitText('#gp-term', /^3\.70$/); // A x3, B x3, A x4
      await h.click('#gp-add');
      h.expect(await h.count('#gp-rows li') === 4, 'one more course');
      await h.fill('[data-row="3"] [data-field="name"]', '<img src=x onerror="window.__ran=1">');
      await h.select('[data-row="3"] [data-field="grade"]', 'F');
      await h.fill('[data-row="3"] [data-field="credits"]', '10');
      await h.waitText('#gp-term', /^1\.85$/);
      await h.click('[data-row="3"] [data-remove]');
      await h.fill('#gp-gpa', '3');
      await h.fill('#gp-credits', '10');
      await h.waitText('#gp-all', /^3\.35$/);
      await h.fill('#gp-goal', '3,5');
      await h.fill('#gp-next', '10');
      await h.waitText('#gp-need', /average of 3\.80/);
      await h.click('#gp-weighted');
      await h.select('[data-row="0"] [data-field="level"]', 'ap');
      await h.waitText('#gp-term', /^4\.00$/);
      await h.page.reload();
      await h.waitText('#gp-term', /^4\.00$/);
      await h.select('#gp-scale', 'own');
      await h.fill('[data-row="0"] [data-field="grade"]', '9');
      await h.waitText('#gp-term', /^9\.00$/);
      h.expect(!await h.page.evaluate(() => window.__ran), 'course names must not run');
    },
  },
  {
    app: 'student', id: 'grade-calculator', empty: PRIMARY,
    async run(h) {
      await h.waitText('#gr-now', /^83\.1%$/);
      h.expect(/your goal\s*87\.3% on Final exam/.test(await h.text('#gr-goals')), `goals: ${await h.text('#gr-goals')}`);
      await h.fill('#gr-goal', '95');
      await h.waitText('#gr-goals', /Not possible without extra credit/);
      await h.fill('[data-row="2"] [data-field="score"]', 'abc');
      await h.waitText('#gr-note', /part 3 cannot be read/);
      await h.fill('[data-row="2"] [data-field="score"]', '90');
      await h.waitText('#gr-note', /final grade/);
      h.expect(await h.text('#gr-now') === '86.2%', `final: ${await h.text('#gr-now')}`);
      await h.click('#gr-add');
      await h.fill('[data-row="3"] [data-field="weight"]', '10');
      await h.waitText('#gr-note', /add up to 110%/);
      await h.page.reload();
      await h.waitText('#gr-note', /add up to 110%/);
    },
  },
  {
    app: 'student', id: 'flashcards', empty: PRIMARY, imperfect: false, file: { sel: '#fc-file' },
    async run(h) {
      await h.click('#fc-make');
      await h.fill('#fc-text', 'one ; 1\ntwo ; 2\n<b>x</b> ; 3\nno back');
      await h.waitText('#fc-note', /3 cards.*"no back"/);
      await h.fill('#fc-deck', '<i>Numbers</i>');
      await h.click('#fc-make');
      await h.waitText('#fc-decks', /3 cards, 3 to study today/);
      h.expect(await h.count('#fc-decks i') === 0, 'a deck name must show as typed');
      await h.click('[data-study="0"]');
      h.expect(!await h.visible('#fc-answer') && !await h.text('#fc-back'), 'the answer must be hidden');
      const first = await h.text('#fc-front');
      await h.click('#fc-show');
      h.expect({ one: '1', two: '2', '<b>x</b>': '3' }[first] === await h.text('#fc-back'), 'the right answer');
      await h.click('#fc-again');
      for (let i = 0; i < 3; i += 1) { await h.click('#fc-show'); await h.click('#fc-good'); }
      await h.waitText('#fc-progress', /Done\. 2 of 3 right the first time\. The next cards come back in 1 day/);
      await h.page.reload();
      await h.waitText('#fc-decks', /none to study today/);
      await h.click('[data-save="0"]');
      await h.waitFor(() => window.__downloads?.length, null, { what: 'the deck file' });
      const text = await lastText(h);
      h.expect(text.startsWith('#separator:tab\n#html:false\none\t1\n'), `file: ${text}`);
      await h.upload('#fc-file', [{ kind: 'text', name: 'Week 3.csv', type: 'text/csv', text: 'hola,hello\n"adios, amigo",bye' }]);
      await h.waitText('#fc-note', /^2 cards/);
      h.expect(await h.value('#fc-deck') === 'Week 3', 'name from the file');
      await h.click('#fc-make');
      h.expect(await h.count('#fc-decks li') === 2, 'two decks');
      await h.click('[data-delete="1"]');
      h.expect(await h.count('#fc-decks li') === 2, 'delete must ask first');
      await h.click('[data-delete="1"]');
      h.expect(await h.count('#fc-decks li') === 1, 'deleted');
    },
  },
  {
    app: 'student', id: 'study-planner', empty: PRIMARY,
    async run(h) {
      await h.waitText('#sp-days', /Biology: Cells[\s\S]*Biology: go over everything[\s\S]*Biology: EXAM/);
      await h.page.evaluate(() => { const set = (sel, value) => { const box = document.querySelector(sel); box.value = value; box.dispatchEvent(new Event('input', { bubbles: true })); }; set('#sp-start', '2030-03-01'); set('[data-field="date"]', '2030-03-05'); });
      await h.fill('[data-field="topics"]', 'One\nTwo\nThree\n<img src=x onerror="window.__ran=1">');
      // 1 March 2030 is a Friday
      await h.click('[data-weekday][value="0"]');
      await h.waitFor(() => document.querySelectorAll('#sp-days li').length === 4, null, { what: 'four days with Sunday off' });
      h.expect(await h.count('#sp-days img') === 0 && !await h.page.evaluate(() => window.__ran), 'topics must show as typed');
      await h.click('#sp-copy');
      h.expect(/- Biology: One\n- Biology: Two\n/.test((await h.copied()).at(-1)), `copy: ${(await h.copied()).at(-1)}`);
      await h.click('#sp-calendar');
      await h.waitFor(() => window.__downloads?.length, null, { what: 'the calendar file' });
      const text = await lastText(h);
      h.expect((text.match(/BEGIN:VEVENT/g) || []).length === 6 && /DTSTART;VALUE=DATE:20300305/.test(text), `calendar: ${text}`);
      await h.click('#sp-add');
      await h.waitText('#sp-note', /Exam 2: choose the exam date/);
    },
  },
  {
    // Pressing Start leaves only buttons, and Safari's Tab key skips those.
    app: 'student', id: 'exam-timer', empty: false,
    async run(h) {
      await h.waitText('#et-plan', /2 min 45 s for each question, and 5 min at the end/);
      await h.select('#et-extra', '25');
      await h.waitText('#et-plan', /1h 15|75 min in all/);
      await h.fill('#et-check', '60');
      h.expect(await h.page.isDisabled('#et-start'), 'no time left for questions');
      await h.fill('#et-check', '0');
      await h.select('#et-extra', '0');
      await h.fill('#et-minutes', '10');
      await h.fill('#et-questions', '2');
      await h.click('#et-start');
      await h.waitText('#et-left', /^(10:00|09:5\d)$/);
      // Move the start back by six minutes, as if that time had passed.
      const pass = (minutes) => h.page.evaluate((ms) => { const run = JSON.parse(localStorage.getItem('pt-student-exam')); run.startedAt -= ms; localStorage.setItem('pt-student-exam', JSON.stringify(run)); }, minutes * 60000);
      await pass(6);
      await h.page.reload();
      await h.waitText('#et-left', /^(04:00|03:5\d)$/);
      await h.waitText('#et-pace', /01:0\d over/);
      await h.click('#et-next');
      await h.waitText('#et-now', /Question 2 of 2/);
      await h.click('#et-pause');
      const held = await h.text('#et-left');
      await h.page.waitForTimeout(1300);
      h.expect(await h.text('#et-left') === held, 'pause must hold the time');
      await h.click('#et-pause');
      await h.click('#et-next');
      await h.waitText('#et-now', /Check your answers/);
      await h.click('#et-stop');
      await h.waitText('#et-slow', /question 1 \(6 min/);
      h.expect(/2 of 2/.test(await h.text('#et-stats')), `result: ${await h.text('#et-stats')}`);
      await h.click('#et-again');
      await h.fill('#et-minutes', '10');
      await h.click('#et-start');
      await pass(11);
      await h.page.reload();
      await h.waitText('#et-stats', /10 min/);
    },
  },
  {
    app: 'student', id: 'citation-maker', empty: PRIMARY,
    async run(h) {
      await h.fill('#cm-authors', 'Smith, Jane\nJohn Doe');
      await h.fill('#cm-title', 'The <b>best</b> book');
      await h.waitText('#cm-note', /Still empty: year, publisher\. "John Doe" is used as an organization.*Doe, John/);
      await h.fill('#cm-authors', 'Smith, Jane\nDoe, John');
      await h.fill('#cm-year', '2020');
      await h.fill('#cm-publisher', 'Example Press');
      await h.waitText('#cm-reference', /^Smith, J\., & Doe, J\. \(2020\)\. The <b>best<\/b> book\. Example Press\.$/);
      h.expect(await h.text('#cm-reference i') === 'The <b>best</b> book.', 'the title is italic');
      await h.fill('#cm-page', '12');
      await h.waitText('#cm-in-text', /^\(Smith & Doe, 2020, p\. 12\)$/);
      await h.click('#cm-copy');
      await h.click('#cm-add');
      await h.click('#cm-clear');
      await h.select('#cm-kind', 'web');
      h.expect(!await h.visible('#cm-publisher') && await h.visible('#cm-site'), 'boxes of a web page');
      await h.fill('#cm-title', 'A page');
      await h.fill('#cm-authors', 'Adams, Amy');
      await h.fill('#cm-link', 'https://example.com');
      await h.click('#cm-add');
      h.expect(/^Adams[\s\S]*Smith/.test(await h.text('#cm-list')), 'the list is in order');
      await h.select('#cm-style', 'mla');
      await h.waitText('#cm-list', /Smith, Jane, and John Doe\. The <b>best<\/b> book\. Example Press, 2020\./);
      await h.page.reload();
      await h.waitText('#cm-list', /Smith, Jane, and John Doe/);
      await h.click('[data-edit="0"]');
      h.expect(await h.value('#cm-publisher') === 'Example Press' && await h.count('#cm-list li') === 1, 'edit brings it back');
    },
  },
  {
    app: 'student', id: 'read-aloud', empty: PRIMARY,
    async run(h) {
      // Test browsers have no voices, so this puts in one on the device and one that is not.
      const mock = () => {
        window.__said = [];
        const voices = [{ name: 'Online', lang: 'en-US', localService: false, voiceURI: 'o' }, { name: 'Device', lang: 'en-GB', localService: true, voiceURI: 'd' }];
        const speech = Object.assign(new EventTarget(), {
          getVoices: () => voices,
          cancel() { clearTimeout(this.timer); },
          speak(words) { window.__said.push([words.text, words.voice.name, words.rate]); this.timer = setTimeout(() => words.onend?.(), window.__slow ? 60000 : 60); },
        });
        Object.defineProperty(window, 'speechSynthesis', { value: speech, configurable: true });
        window.SpeechSynthesisUtterance = class { constructor(text) { this.text = text; } };
      };
      await h.page.addInitScript(mock);
      await h.page.reload();
      await h.page.locator('#ra-voice option').first().waitFor({ state: 'attached' });
      h.expect(await h.count('#ra-voice option') === 1 && /Device/.test(await h.page.locator('#ra-voice option').textContent()), 'only the voice on the device');
      await h.fill('#ra-text', 'One is here. Two is <b>bold</b>. Three.');
      await h.waitFor(() => document.querySelectorAll('#ra-reader span').length === 3, null, { what: 'three sentences' });
      await h.click('#ra-play');
      await h.waitText('#ra-status', /Finished/);
      const said = await h.page.evaluate(() => window.__said);
      h.expect(JSON.stringify(said.map((item) => item[0])) === '["One is here.","Two is <b>bold</b>.","Three."]', `said: ${JSON.stringify(said)}`);
      await h.page.evaluate(() => { window.__slow = true; });
      await h.click('#ra-reader span:nth-of-type(2)');
      h.expect(await h.text('#ra-reader [aria-current]') === 'Two is <b>bold</b>.', 'press a sentence');
      await h.click('#ra-next');
      h.expect(await h.text('#ra-reader [aria-current]') === 'Three.', 'Next');
      await h.click('#ra-play');
      h.expect(await h.text('#ra-play') === 'Continue' && await h.count('#ra-reader [aria-current]') === 0, 'Pause');
      await h.click('#ra-play');
      h.expect((await h.page.evaluate(() => window.__said.at(-1)[0])) === 'Three.', 'goes on from the same sentence');
      await h.click('#ra-start');
      h.expect(await h.text('#ra-play') === 'Play', 'Start again');
    },
  },
  {
    app: 'student', id: 'paper-maker', empty: PRIMARY,
    async run(h) {
      const lines = await h.count('#pm-preview line');
      h.expect(lines > 30, `lines: ${lines}`);
      for (const kind of ['grid', 'dotted', 'cornell', 'writing', 'music']) {
        await h.select('#pm-kind', kind);
        h.expect(await h.count('#pm-preview line, #pm-preview circle') > 15, kind);
      }
      await h.select('#pm-kind', 'cornell');
      h.expect(!await h.visible('#pm-margin') && /Summary/.test(await h.text('#pm-preview')), 'Cornell');
      await h.select('#pm-size', 'letter');
      await h.click('#pm-header');
      await h.fill('#pm-pages', '0');
      h.expect(await h.page.isDisabled('#pm-download'), 'no pages');
      await h.fill('#pm-pages', '3');
      await h.click('#pm-download');
      await h.waitFor(() => window.__downloads?.length, null, { what: 'the PDF' });
      const text = await lastText(h);
      h.expect(text.startsWith('%PDF-1.4') && /\/Count 3/.test(text) && /MediaBox \[0 0 612 792\]/.test(text), `pdf: ${text.slice(0, 300)}`);
    },
  },
];
