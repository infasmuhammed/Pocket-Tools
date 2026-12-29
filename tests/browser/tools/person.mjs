// Checks every tool gets on top of its own test: what a person does that a
// script normally doesn't. Runs at phone size, on a fresh copy of the tool.
const BOXES = '#tool-container :is(input, textarea):visible';

// Clears each box and types into it one key at a time. A tool that corrects the
// value on every key turns "30" into "130", which pasting a value never shows.
export async function typeIntoEveryBox(page) {
  const problems = [];
  await page.evaluate(() => document.querySelectorAll('#tool-container details').forEach((d) => { d.open = true; }));
  const count = Math.min(await page.locator(BOXES).count(), 20);
  for (let i = 0; i < count; i += 1) {
    const box = page.locator(BOXES).nth(i);
    const about = await box.evaluate((e) => ({
      type: e.type, name: e.id || e.name || e.getAttribute('aria-label') || e.className, off: e.readOnly || e.disabled,
      min: Number(e.min) || 0, max: e.max === '' ? Infinity : Number(e.max), length: e.maxLength, value: e.value,
    }), null, { timeout: 2000 }).catch(() => null);
    if (!about || about.off || !/^(number|text|textarea|search|tel|url|email|password)$/.test(about.type)) continue;
    let typed = about.type === 'number' || /^\d+([.,]\d+)?$/.test(about.value) ? '30' : 'ab cd';
    if (about.max < 30) typed = String(Math.max(about.min, Math.floor(about.max / 2)));
    if (about.min > 30) typed = String(about.min + 5);
    if (about.length > 0) typed = typed.slice(0, about.length);
    await box.focus({ timeout: 2000 }).catch(() => {});
    await box.evaluate((e) => e.select(), null, { timeout: 2000 }).catch(() => {});
    await page.keyboard.press('Backspace');
    await page.keyboard.type(typed, { delay: 15 });
    const shown = await box.inputValue({ timeout: 2000 }).catch(() => '(the box is gone)');
    if (shown !== typed) problems.push(`typing "${typed}" in ${about.name} gives "${shown.slice(0, 40)}"`);
  }
  return problems;
}

// A long link or code without spaces must break, not push the page sideways.
export async function longText(page) {
  await page.evaluate(() => {
    for (const el of document.querySelectorAll('#tool-container :is(textarea, input:not([type]), input[type="text"])')) {
      if (el.disabled || el.readOnly) continue;
      el.value = 'W'.repeat(Math.min(400, el.maxLength > 0 ? el.maxLength : 400));
      el.dispatchEvent(new Event('input', { bubbles: true }));
      el.dispatchEvent(new Event('change', { bubbles: true }));
    }
  });
  await page.waitForTimeout(400);
  return page.evaluate(() => {
    const width = window.innerWidth;
    if (document.documentElement.scrollWidth <= width + 1) return [];
    const el = [...document.querySelectorAll('#tool-container *')].filter((e) => e.getBoundingClientRect().right > width + 1).at(-1);
    return [`phone: long text makes the page scroll sideways (e.g. ${el ? `${el.tagName.toLowerCase()}#${el.id}.${el.className}` : '?'})`];
  });
}

// Good files that are not perfect. None of them may be refused.
//   Pictures: chat apps, Windows and web pages save them under another ending or
//   none at all, and many phones add data after the picture.
//   PDFs: many programs write a wrong place for the list of contents.
export async function imperfectFiles(page, file) {
  await page.evaluate(() => {
    window.__seen = [];
    new MutationObserver((changes) => {
      for (const m of changes) for (const n of m.addedNodes) window.__seen.push((n.innerText || n.textContent || '').trim());
    }).observe(document.body, { childList: true, subtree: true });
  });
  const names = file.pdf ? ['wrong place.pdf'] : ['holiday.png', 'holiday', 'holiday.jfif'];
  const problems = [];
  for (const name of names) {
    await page.evaluate(async ([sel, name, pdf]) => {
      window.__seen.length = 0;
      const made = await window.__makeFile(pdf ? { kind: 'pdf', pages: 2 } : { kind: 'image', type: 'image/jpeg' });
      let data = new Uint8Array(await made.arrayBuffer());
      if (pdf) {
        const { loadPdfLib } = await import(new URL('/apps/everyday/js/core/lazy.js', location.href).href);
        const doc = await (await loadPdfLib()).PDFDocument.load(data);
        const text = new TextDecoder('latin1').decode(await doc.save({ useObjectStreams: false })).replace(/startxref\s+\d+/, 'startxref\n7');
        data = Uint8Array.from(text, (char) => char.charCodeAt(0));
      }
      const extra = pdf ? [] : [new TextEncoder().encode('SEFH more data from the phone SEFT')];
      const list = new DataTransfer();
      list.items.add(new File([data, ...extra], name, { type: pdf ? 'application/pdf' : { png: 'image/png', jfif: 'image/jpeg' }[name.split('.')[1]] || '' }));
      const input = document.querySelector(sel);
      input.files = list.files;
      input.dispatchEvent(new Event('change', { bubbles: true }));
    }, [file.sel, name, file.pdf]);
    await page.waitForTimeout(900);
    const refused = await page.evaluate(() => window.__seen.find((t) => t.length < 300 && /not (a )?(supported|valid|readable)|unsupported|invalid|damaged|corrupt|incomplete|rejected|do(es)? not match|no valid/i.test(t)));
    if (refused) problems.push(`a good ${file.pdf ? 'PDF' : 'picture'} named "${name}" is refused: ${refused.replace(/\s+/g, ' ').slice(0, 120)}`);
  }
  return problems;
}
