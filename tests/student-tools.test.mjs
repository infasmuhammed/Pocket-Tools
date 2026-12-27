// Pocket Student: grades, plans, cards and references people rely on.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readNumber, round, toDay, toText } from '../apps/student/js/saved.js';
import { cite, initials, looksTitleCase, plain, readNames, rich, sortKey } from '../apps/student/js/tools/citation-maker.js';
import { elapsedOf, makePlan as examPlan, pace, timesOf, writeClock } from '../apps/student/js/tools/exam-timer.js';
import { WAIT, answerCard, isDue, mergeCards, readCards, readDecks, writeCards } from '../apps/student/js/tools/flashcards.js';
import { addUp as gpa, neededGpa, pointsOf } from '../apps/student/js/tools/gpa-calculator.js';
import { addUp as grade, neededScore, readScore } from '../apps/student/js/tools/grade-calculator.js';
import { SIZES, drawPage, drawSvg, writePdf } from '../apps/student/js/tools/paper-maker.js';
import { pickVoices, readingTime, splitSentences } from '../apps/student/js/tools/read-aloud.js';
import { makePlan, topicsOf, writeCalendar } from '../apps/student/js/tools/study-planner.js';

const near = (a, b, by = 1e-6) => assert.ok(Math.abs(a - b) <= by, `${a} should be ${b}`);

test('numbers: commas, empty boxes and rounding', () => {
  assert.deepEqual(['1,5', ' 3 ', '', 'x', '1.2.3', '-2', '.5'].map(readNumber), [1.5, 3, null, null, null, -2, 0.5]);
  assert.equal(round(3.005), '3.01');
  assert.equal(round(89.95, 1), '90.0');
  assert.equal(round(0), '0.00');
});

test('GPA: credits, plus and minus, weighted classes and earlier terms', () => {
  const rows = [{ grade: 'A', credits: '3' }, { grade: 'B+', credits: '4' }, { grade: '', credits: '3' }, { grade: 'C', credits: '' }];
  near(gpa(rows, 'plus').term, (12 + 13.2) / 7);
  assert.equal(gpa(rows, 'plus').credits, 7);
  assert.equal(gpa([], 'plus').term, null);
  near(gpa(rows, 'plus', false, { gpa: 3, credits: 30 }).all, (25.2 + 90) / 37);
  assert.equal(pointsOf({ grade: 'A', level: 'ap' }, 'plain', true), 5);
  assert.equal(pointsOf({ grade: 'F', level: 'ap' }, 'plain', true), 0);
  assert.equal(pointsOf({ grade: 'A+' }, 'top'), 4.3);
  assert.equal(pointsOf({ grade: 'A+' }, 'plain'), null);
  near(gpa([{ grade: '8,5', credits: '2' }, { grade: '10', credits: '2' }], 'own').term, 9.25);
  near(neededGpa(3.5, 3.2, 60, 30), 4.1);
});

test('grades: scores, weights and what is still needed', () => {
  assert.deepEqual(['85', '85%', '17/20', '', '85,5', '110'].map(readScore), [85, 85, 85, null, 85.5, 110]);
  assert.deepEqual(['x', '1/0', '1/2/3', '-5', '/20'].map(readScore), [undefined, undefined, undefined, undefined, undefined]);
  const sum = grade([{ score: '92', weight: '20' }, { score: '39/50', weight: '35' }, { score: '', weight: '45' }]);
  near(sum.now, (92 * 20 + 78 * 35) / 55);
  near(sum.low, 45.7);
  near(sum.high, 90.7);
  near(neededScore(sum, 85), (8500 - 4570) / 45);
  assert.equal(neededScore(grade([{ score: '50', weight: '100' }]), 85), null);
  const points = grade([{ score: '50', weight: '50' }, { score: '', weight: '150' }]); // weights that add up to 200
  near((50 * 50 + neededScore(points, 80) * 150) / 200, 80);
});

test('plan: every topic appears once, in order, on a free day before the exam', () => {
  const topics = Array.from({ length: 17 }, (_, i) => `T${i}`);
  for (const [count, length] of [[17, 10], [3, 10], [17, 1], [1, 30]]) {
    const { days, problems } = makePlan({ start: '2027-03-01', off: [0, 6], review: 1, subjects: [{ name: 'Bio', date: toText(toDay('2027-03-01') + length), topics: topics.slice(0, count).join('\n') }] });
    assert.deepEqual(problems, []);
    const study = days.flatMap((day) => day.items.filter((item) => item.kind === 'study').map((item) => item.topic));
    assert.deepEqual(study, topics.slice(0, count));
    assert.equal(days.at(-1).items.at(-1).kind, 'exam');
    for (const day of days.slice(0, -1)) assert.ok(![0, 6].includes(new Date(`${day.date}T00:00Z`).getUTCDay()));
    const review = days.findIndex((day) => day.items.some((item) => item.kind === 'review'));
    if (length > 1) assert.ok(review > days.findLastIndex((day) => day.items.some((item) => item.kind === 'study')));
  }
  const bad = makePlan({ start: '2027-03-06', off: [0, 6], subjects: [{ name: 'A', date: '2027-03-08', topics: 'x' }, { name: 'B', date: '2027-03-01', topics: 'x' }, { name: '', date: '', topics: '' }, { name: 'D', date: '2030-01-01', topics: 'x' }] });
  assert.match(bad.problems.join(' '), /A: there is no free day.*B: the exam is before.*Exam 3: choose the exam date.*D: the exam is more than/);
  assert.deepEqual(topicsOf('1. Cells\n- Plants\n\n2024 election\n'), ['Cells', 'Plants', '2024 election']);
});

test('plan: the calendar file follows the standard', () => {
  const text = writeCalendar([{ date: '2027-12-31', items: [{ subject: 'Bio, 1; a\\b', kind: 'study', topic: 'കോശങ്ങൾ '.repeat(12) }] }], new Date('2026-12-27T10:00:00Z'));
  assert.ok(text.endsWith('END:VCALENDAR\r\n') && !/[^\r]\n/.test(text));
  for (const line of text.split('\r\n')) assert.ok(new TextEncoder().encode(line).length <= 75);
  assert.match(text, /DTSTART;VALUE=DATE:20271231\r\nDTEND;VALUE=DATE:20280101/);
  assert.match(text, /DTSTAMP:20261227T100000Z/);
  assert.ok(text.replace(/\r\n /g, '').includes(`SUMMARY:Bio\\, 1\\; a\\\\b: ${'കോശങ്ങൾ '.repeat(12)}`));
});

test('flashcards: lists are read however they are written', () => {
  const cards = (text) => readCards(text).cards.map((card) => [card.q, card.a]);
  assert.deepEqual(cards('Japan ; Tokyo\nItaly ; Rome; the city'), [['Japan', 'Tokyo'], ['Italy', 'Rome; the city']]);
  assert.deepEqual(cards('Paris, France\tcapital\nx\ty'), [['Paris, France', 'capital'], ['x', 'y']]);
  assert.deepEqual(cards('dog - perro\ncat - gato'), [['dog', 'perro'], ['cat', 'gato']]);
  assert.deepEqual(cards('#separator:Comma\n#html:true\n"a, b","one<br>two &lt;3",tag\n'), [['a, b', 'one\ntwo <3']]);
  assert.deepEqual(cards('5" pipe ; five\n6" pipe ; six'), [['5" pipe', 'five'], ['6" pipe', 'six']]);
  const untidy = readCards('a;1\na;2\nonly front\n;back');
  assert.deepEqual([untidy.cards.length, untidy.unread.length], [1, 2]);
  const tricky = [{ q: 'line\none', a: '"quoted"' }, { q: '# tag', a: 'tab\there' }, { q: 'a ; b', a: 'c' }];
  assert.deepEqual(readCards(`#separator:tab\n#html:false\n${writeCards(tricky)}\n`).cards, tricky);
  const semi = [{ q: 'a', a: 'b; c ; d' }, { q: 'x', a: '"y" z' }];
  assert.deepEqual(readCards(writeCards(semi, ' ; ')).cards, semi);
});

test('flashcards: cards come back later when you know them', () => {
  let card = { q: 'a', a: 'b' };
  assert.ok(isDue(card, 100));
  const waits = [];
  for (let day = 100, i = 0; i < 8; i += 1) { card = answerCard(card, true, day); waits.push(card.due - day); day = card.due; }
  assert.deepEqual(waits, [...WAIT.slice(1), 60, 60]);
  card = answerCard(card, false, 500);
  assert.deepEqual([card.step, card.due], [0, 500]);
  assert.equal(answerCard({ q: 'a', a: 'b', step: 3, due: 900 }, true, 500, true).due, 900);
  assert.deepEqual(mergeCards([{ q: 'a', a: 'b', step: 3, due: 9 }], [{ q: 'a', a: 'new' }, { q: 'c', a: 'd' }]), [{ q: 'a', a: 'new', step: 3, due: 9 }, { q: 'c', a: 'd', step: 0, due: 0 }]);
  assert.deepEqual(readDecks([{ name: 'x', cards: [{ q: 'a', a: 'b', step: 99, due: -1 }, { q: 5 }, null] }, { name: '' }, null, 7]), [{ name: 'x', cards: [{ q: 'a', a: 'b', step: 6, due: 0 }] }]);
  assert.deepEqual(readDecks('nonsense'), []);
});

test('exam timer: time for each question, pace and pauses', () => {
  const plan = examPlan({ minutes: 60, questions: 20, check: 5 });
  assert.deepEqual([plan.total, plan.each], [3600, 165]);
  assert.equal(examPlan({ minutes: 60, questions: 20, check: 0, extra: 25 }).total, 4500);
  assert.equal(examPlan({ minutes: 5, questions: 2, check: 5 }), null);
  assert.equal(examPlan({ minutes: 60, questions: 2.5 }), null);
  assert.equal(pace(100, 0, plan).ahead, 65);
  assert.equal(pace(400, 1, plan).ahead, -70);
  assert.equal(pace(3000, 20, plan).checking, true);
  assert.deepEqual(timesOf([10, 25, 27]), [10, 15, 2]);
  assert.equal(elapsedOf({ startedAt: 1000, pausedAt: 0, pausedFor: 2000 }, 13000), 10);
  assert.equal(elapsedOf({ startedAt: 1000, pausedAt: 5000, pausedFor: 0 }, 99000), 4);
  assert.deepEqual([writeClock(59.6), writeClock(3661), writeClock(-3)], ['01:00', '1:01:01', '00:00']);
});

test('names: people, organizations and initials', () => {
  assert.deepEqual(readNames('Smith, Jane\n\nWorld Health Organization\nEcho,'), [{ last: 'Smith', first: 'Jane' }, { org: 'World Health Organization' }, { org: 'Echo' }]);
  assert.equal(initials('Mary Ann'), 'M. A.');
  assert.equal(initials('Jean-Paul'), 'J.-P.');
  assert.equal(initials('J.R.R.'), 'J. R. R.');
  assert.equal(initials('Élodie b', ''), 'É.B.');
});

const text = (style, kind, data) => plain(cite(style, kind, data).reference);
const inText = (style, kind, data) => plain(cite(style, kind, data).inText);
const book = { authors: 'Smith, John', title: 'Research methods in practice', year: '2019', edition: '2', publisher: 'Example Press', place: 'London' };
const chapter = { authors: 'Lee, Kim', title: 'Cities and memory', editors: 'Diaz, Maria\nPark, Robert', book: 'Urban histories', year: '2020', pages: '45-60', publisher: 'Example University Press' };
const article = { authors: 'Okafor, Lee\nReyes, Mia', title: 'Sleep habits and first-year grades', journal: 'Journal of Student Wellbeing', year: '2018', volume: '12', issue: '4', pages: '210-225', link: 'doi:10.1234/example.5678' };
const web = { authors: 'Chen, Ana', title: 'Tips for better sleep', site: 'Example Health', year: '2024', month: '5', day: '9', link: 'https://www.example.org/sleep', accessed: '2026-12-03' };
const video = { title: 'Gaming and productivity', channel: 'Big Think', year: '2012', month: '7', day: '3', link: 'https://www.youtube.com/watch?v=abc', accessed: '2026-12-03' };

test('citations: APA 7', () => {
  assert.equal(text('apa', 'book', book), 'Smith, J. (2019). Research methods in practice (2nd ed.). Example Press.');
  assert.equal(text('apa', 'chapter', chapter), 'Lee, K. (2020). Cities and memory. In M. Diaz & R. Park (Eds.), Urban histories (pp. 45–60). Example University Press.');
  assert.equal(text('apa', 'article', article), 'Okafor, L., & Reyes, M. (2018). Sleep habits and first-year grades. Journal of Student Wellbeing, 12(4), 210–225. https://doi.org/10.1234/example.5678');
  assert.match(rich(cite('apa', 'article', article).reference), /<i>Journal of Student Wellbeing<\/i>, <i>12<\/i>\(4\)/);
  assert.equal(text('apa', 'web', web), 'Chen, A. (2024, May 9). Tips for better sleep. Example Health. https://www.example.org/sleep');
  assert.equal(text('apa', 'web', { ...web, authors: 'Example Health' }), 'Example Health. (2024, May 9). Tips for better sleep. https://www.example.org/sleep');
  assert.equal(text('apa', 'web', { ...web, authors: '', year: '' }), 'Tips for better sleep. (n.d.). Example Health. https://www.example.org/sleep');
  assert.equal(text('apa', 'video', video), 'Big Think. (2012, July 3). Gaming and productivity [Video]. YouTube. https://www.youtube.com/watch?v=abc');
  const crowd = (count) => Array.from({ length: count }, (_, i) => `N${i + 1}, A`).join('\n');
  assert.match(text('apa', 'book', { ...book, authors: crowd(20) }), /N19, A\., & N20, A\. \(2019\)/);
  assert.match(text('apa', 'book', { ...book, authors: crowd(21) }), /N19, A\., \. \. \. N21, A\. \(2019\)/);
  assert.equal(inText('apa', 'article', { ...article, page: 'p. 211-212' }), '(Okafor & Reyes, 2018, pp. 211–212)');
  assert.equal(plain(cite('apa', 'article', article).sentence), 'Okafor and Reyes (2018)');
  assert.equal(inText('apa', 'book', { ...book, authors: crowd(3) }), '(N1 et al., 2019)');
  assert.equal(inText('apa', 'article', { ...article, authors: '' }), '(“Sleep habits and first-year grades”, 2018)'.replace('”,', ',”'));
});

test('citations: MLA 9', () => {
  assert.equal(text('mla', 'book', { ...book, title: 'Research Methods in Practice' }), 'Smith, John. Research Methods in Practice. 2nd ed., Example Press, 2019.');
  assert.equal(text('mla', 'chapter', chapter), 'Lee, Kim. “Cities and memory.” Urban histories, edited by Maria Diaz and Robert Park, Example University Press, 2020, pp. 45-60.');
  assert.equal(text('mla', 'article', article), 'Okafor, Lee, and Mia Reyes. “Sleep habits and first-year grades.” Journal of Student Wellbeing, vol. 12, no. 4, 2018, pp. 210-225, https://doi.org/10.1234/example.5678.');
  assert.equal(text('mla', 'web', web), 'Chen, Ana. “Tips for better sleep.” Example Health, 9 May 2024, www.example.org/sleep.');
  assert.equal(text('mla', 'web', { ...web, year: '' }), 'Chen, Ana. “Tips for better sleep.” Example Health, www.example.org/sleep. Accessed 3 Dec. 2026.');
  assert.equal(text('mla', 'video', { ...video, authors: 'McGonigal, Jane' }), 'McGonigal, Jane. “Gaming and productivity.” YouTube, uploaded by Big Think, 3 July 2012, www.youtube.com/watch?v=abc.');
  assert.match(text('mla', 'book', { ...book, authors: 'A, B\nC, D\nE, F' }), /^A, B, et al\. /);
  assert.equal(inText('mla', 'article', { ...article, page: '211' }), '(Okafor and Reyes 211)');
  assert.equal(inText('mla', 'web', { ...web, authors: '' }), '(“Tips for better sleep”)');
});

test('citations: Harvard', () => {
  assert.equal(text('harvard', 'book', book), 'Smith, J. (2019) Research methods in practice. 2nd edn. London: Example Press.');
  assert.equal(text('harvard', 'chapter', { ...chapter, place: 'London' }), 'Lee, K. (2020) ‘Cities and memory’, in Diaz, M. and Park, R. (eds) Urban histories. London: Example University Press, pp. 45–60.');
  assert.equal(text('harvard', 'article', article), 'Okafor, L. and Reyes, M. (2018) ‘Sleep habits and first-year grades’, Journal of Student Wellbeing, 12(4), pp. 210–225. Available at: https://doi.org/10.1234/example.5678.');
  assert.equal(text('harvard', 'web', web), 'Chen, A. (2024) Tips for better sleep. Available at: https://www.example.org/sleep (Accessed: 3 December 2026).');
  assert.equal(inText('harvard', 'book', { ...book, authors: 'A, B\nC, D\nE, F', page: '5' }), '(A, C and E, 2019, p. 5)');
  assert.equal(inText('harvard', 'book', { ...book, authors: 'A, B\nC, D\nE, F\nG, H' }), '(A et al., 2019)');
  assert.equal(inText('harvard', 'web', { ...web, authors: '', year: '' }), '(Tips for better sleep, no date)');
});

test('citations: what is missing, safety and order', () => {
  assert.deepEqual(cite('apa', 'book', { title: 'X' }).missing, ['author', 'year', 'publisher']);
  assert.deepEqual(cite('apa', 'web', web).missing, []);
  assert.doesNotMatch(rich(cite('apa', 'book', { ...book, title: '<img src=x>' }).reference), /<img/);
  assert.doesNotMatch(text('apa', 'book', { ...book, title: 'Why sleep?' , edition: '' }), /\?\./);
  assert.equal(sortKey([{ text: '“The Best Day”' }]), 'best day”');
  assert.ok(looksTitleCase('The Great Book About Rivers') && !looksTitleCase('The great book about rivers in India'));
  for (const style of ['apa', 'mla', 'harvard']) for (const kind of ['book', 'chapter', 'article', 'web', 'video']) {
    assert.doesNotMatch(text(style, kind, { title: 'Only a title' }), /undefined|NaN|\.\.(?! \.)|, ,| {2}/, `${style} ${kind}`);
  }
});

test('read aloud: sentences cover the text, and only voices on the device are used', () => {
  const sample = 'Dr. Lee came. "Really?" she said!\n\nഇത് ഒരു വാക്യമാണ്. 猫が好きです。犬も好きです。 ... ';
  const pieces = splitSentences(sample);
  assert.ok(pieces.length >= 4);
  assert.equal(pieces.map((piece) => sample.slice(piece.start, piece.end)).join('').replace(/\s/g, ''), sample.replace(/\s/g, ''));
  const long = 'word '.repeat(500) + 'x'.repeat(600);
  const cut = splitSentences(long);
  assert.ok(cut.every((piece) => piece.end - piece.start <= 240));
  assert.equal(cut.map((piece) => long.slice(piece.start, piece.end)).join('').replace(/\s/g, ''), long.replace(/\s/g, ''));
  assert.deepEqual(splitSentences('  \n '), []);
  const voices = [{ name: 'Web', lang: 'en-US', localService: false }, { name: 'B', lang: 'de-DE', localService: true }, { name: 'A', lang: 'en_GB', localService: true }];
  assert.deepEqual(pickVoices(voices, 'en-AU').map((voice) => voice.name), ['A', 'B']);
  assert.equal(readingTime("It's a well-known fact").words, 4);
});

test('paper: everything stays on the page, and the PDF is well formed', () => {
  for (const kind of ['lined', 'grid', 'dotted', 'cornell', 'writing', 'music']) {
    for (const size of Object.keys(SIZES)) for (const wide of [false, true]) for (const gap of [4, 7.5, 15]) {
      const page = drawPage({ kind, size, wide, gap, header: true, margin: true });
      assert.ok(page.lines.length + page.dots.length > 5, `${kind} ${size} ${gap}`);
      for (const { x1, y1, x2, y2 } of page.lines) assert.ok(Math.min(x1, y1, x2, y2) >= 0 && Math.max(x1, x2) <= page.w && Math.max(y1, y2) <= page.h);
      for (const dot of page.dots) assert.ok(dot.x >= 5 && dot.x <= page.w - 5 && dot.y <= page.h - 9.9);
    }
  }
  const page = { ...drawPage({ kind: 'dotted', size: 'a4', gap: 5, header: true }), tint: [0.5, 0.5, 0.5] };
  const pdf = new TextDecoder().decode(writePdf(page, 3));
  assert.match(pdf, /\/Count 3/);
  assert.match(pdf, /MediaBox \[0 0 595\.276 841\.89\]/);
  const table = pdf.slice(Number(/startxref\n(\d+)/.exec(pdf)[1]));
  assert.ok(table.startsWith('xref'));
  [...table.matchAll(/^(\d{10}) 00000 n $/gm)].forEach((match, i) => assert.ok(pdf.slice(Number(match[1])).startsWith(`${i + 1} 0 obj`)));
  assert.doesNotMatch(pdf + drawSvg(page), /NaN|undefined/);
});
