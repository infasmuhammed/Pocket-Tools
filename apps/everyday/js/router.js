import { UI } from './core/ui.js';
import { getTool, isValidToolId } from './registry.js?v=f884bb8482';

const HOME_SCROLL_KEY = 'pt-home-scroll';

// Shown while a tool's files load.
function loadingView(name) {
  const box = document.createElement('div');
  box.className = 'ui-tool ui-loader';
  box.setAttribute('role', 'status');
  const dots = document.createElement('div');
  dots.className = 'ui-loader-dots';
  dots.setAttribute('aria-hidden', 'true');
  dots.append(document.createElement('span'), document.createElement('span'), document.createElement('span'));
  const label = document.createElement('p');
  label.textContent = `Opening ${name}…`;
  box.append(dots, label);
  return box;
}

// Shown instead of a blank page when a tool's files could not load.
function loadErrorView(name, retry, home) {
  const box = document.createElement('div');
  box.className = 'ui-tool ui-load-error';
  box.setAttribute('role', 'alert');
  const mark = document.createElement('div');
  mark.className = 'ui-load-error-mark';
  mark.setAttribute('aria-hidden', 'true');
  mark.textContent = '!';
  const title = document.createElement('h2');
  title.textContent = `${name} didn't open`;
  const text = document.createElement('p');
  text.textContent = navigator.onLine
    ? 'Something interrupted the download. Try again. If it keeps happening, reload the page.'
    : "You're offline and this tool isn't saved on this device yet. Connect once and it will work offline after that.";
  const actions = document.createElement('div');
  actions.className = 'ui-load-error-actions';
  const again = document.createElement('button');
  again.type = 'button';
  again.className = 'btn';
  again.textContent = 'Try again';
  again.addEventListener('click', retry);
  const back = document.createElement('button');
  back.type = 'button';
  back.className = 'btn btn-secondary';
  back.textContent = 'All tools';
  back.addEventListener('click', home);
  actions.append(again, back);
  box.append(mark, title, text, actions);
  return box;
}
const HOME_RETURN_TOOL_KEY = 'pt-home-return-tool';

const SafeSessionStorage = (() => {
  const memory = new Map();
  const getStorage = () => {
    try {
      return window.sessionStorage || null;
    } catch {
      return null;
    }
  };

  return {
    getItem(key) {
      const storage = getStorage();
      if (storage) {
        try {
          return storage.getItem(key);
        } catch {}
      }
      return memory.has(key) ? memory.get(key) : null;
    },
  };
})();

const TOOL_INFO_STEPS = {
  'bill-splitter': [
    'Enter the bill amount, taxes, and the people who are sharing it.',
    'Pick equal, shares, percent, or manual amount mode.',
    'Review each person’s final amount and copy the split summary.',
  ],
  'case-converter': [
    'Paste or type text into the input editor.',
    'Choose the case conversion or cleanup action you want to apply.',
    'Review the cleaned output and copy or export the final text.',
  ],
  'days-between': [
    'Pick the two dates you want to compare.',
    'Adjust any options for inclusive or exclusive counting if needed.',
    'Read the total day difference instantly from the results panel.',
  ],
  'discount-calculator': [
    'Enter the original price and discount percentage.',
    'Open Advanced Options only when you need coupon, cashback, tax, or deal comparison.',
    'Read the final price, savings, and best deal instantly.',
  ],
  'emi-calculator': [
    'Enter the loan amount, interest rate, and tenure.',
    'Choose whether the tenure is counted in months or years.',
    'Read the monthly EMI, total interest, and total amount payable instantly.',
  ],
  'grocery-calculator': [
    'Add each item with its quantity and price.',
    'Update or remove rows as you build the shopping list.',
    'Use the running totals to check the full shopping cost and stay within budget before checkout.',
  ],
  'invoice-maker': [
    'Add your business name and logo once; they stay saved on this device.',
    'Choose Invoice, Quotation or Receipt, pick your currency, and add the customer and items.',
    'Check the live preview, then download the PDF or share it with your customer.',
  ],
  'id-masker': [
    'Upload, drop, or paste a document image that contains personal identifiers.',
    'Choose the right preset or custom mode, then place masks over the details you want to hide.',
    'Preview the result and download, copy, or share the masked image safely.',
  ],
  'password-generator': [
    'Choose the password length and the character types you want to include.',
    'Generate a password until you get one that fits your use case.',
    'Copy the result and use it wherever you need a strong password.',
  ],
  'percentage-change': [
    'Enter the original value and the new value.',
    'Read the percentage change, absolute difference, and direction instantly.',
    'Open Advanced Calculations only when you need reverse math, percentage difference, or formulas.',
  ],
  'pocket-split': [
    'Create the trip or group and add the participants.',
    'Log expenses with payer, amount, category, and split method.',
    'Review balances and settlements to see who owes whom.',
  ],
  'pomodoro': [
    'Set focus minutes, short break minutes, long break minutes, and sound.',
    'Use an optional quick preset when you want the fields filled automatically.',
    'Start, pause, reset, or expand the timer into a distraction-free fullscreen view.',
  ],
  'qr-generator': [
    'Choose the QR type such as URL, Wi-Fi, contact card, event, or location.',
    'Fill in the matching form fields and adjust size, margin, or error correction if needed.',
    'Generate the QR code, preview it, and download or share the final export.',
  ],
  'random-decision': [
    'Enter one option per line and choose the decision mode you want to use.',
    'Spin the wheel, pick randomly, narrow to three finalists, shuffle the list, or eliminate options one by one.',
    'Review the winner, copy the result, or share the final decision with the group.',
  ],
  'signature-png': [
    'Draw a signature or upload a signature photo, scan, or pasted image.',
    'Let the tool automatically remove the background, clean the strokes, and crop empty space.',
    'Preview the transparent PNG, then download it for documents, forms, contracts, or PDFs.',
  ],
  'team-generator': [
    'Add members one by one or paste a whole list at once.',
    'Choose equal teams, team count, team size, or travel mode.',
    'Generate teams, reroll if needed, and copy the final split.',
  ],
  'timezone': [
    'Choose Timezone A, Timezone B, and the meeting date and time.',
    'Read the converted time and suggested overlap window instantly.',
    'Open Advanced Options only when you need work hours or a third timezone.',
  ],
  'unit-converter': [
    'Choose the measurement category such as length, weight, or temperature.',
    'Enter the value and pick the source and target units.',
    'Read the converted result instantly and switch units anytime.',
  ],
  'word-counter': [
    'Paste or type text into the editor.',
    'Watch the word count, character count, reading time, and speaking time update live.',
    'Copy the text, summary, or statistics once you are done reviewing it.',
  ],
};

const TOOL_INFO_DISABLED = new Set(['format-converter', 'bulk-renamer', 'social-resizer']);

function toolInfoAboutText(toolName, description) {
  const cleanDescription = (description || '').trim().replace(/\s+/g, ' ');
  const sentence = cleanDescription
    ? (/[.!?]$/.test(cleanDescription) ? cleanDescription : `${cleanDescription}.`)
    : `${toolName} helps you complete the task quickly and clearly.`;
  return `${sentence} It works locally in your browser, so you can finish the job without sending your data anywhere.`;
}

function defaultToolInfoSteps(toolName) {
  return [
    `Open ${toolName} and enter or upload the content you want to work with.`,
    'Adjust the available settings until the result matches what you need.',
    'Review the output and copy, download, or save the final result.',
  ];
}

function makeToolInfoSection(toolName, description, steps) {
  const info = document.createElement('details');
  info.className = 'tool-info tool-info-collapsed';

  const summary = document.createElement('summary');
  summary.textContent = 'About this tool';

  const aboutSection = document.createElement('section');
  aboutSection.className = 'tool-info-section';
  const aboutTitle = document.createElement('h3');
  aboutTitle.textContent = `What is ${toolName}?`;
  const aboutBody = document.createElement('p');
  aboutBody.textContent = toolInfoAboutText(toolName, description);
  aboutSection.append(aboutTitle, aboutBody);

  const stepsSection = document.createElement('section');
  stepsSection.className = 'tool-info-section';
  const stepsTitle = document.createElement('h3');
  stepsTitle.textContent = 'How to use';
  const stepsList = document.createElement('ol');
  (steps?.length ? steps : defaultToolInfoSteps(toolName)).forEach((step) => {
    const item = document.createElement('li');
    item.textContent = step;
    stepsList.appendChild(item);
  });
  stepsSection.append(stepsTitle, stepsList);

  info.append(summary, aboutSection, stepsSection);
  return info;
}

function collapseToolInfo(container) {
  container.querySelectorAll('.tool-info').forEach((info) => {
    if (info.tagName.toLowerCase() === 'details') {
      info.classList.add('tool-info-collapsed');
      if (!info.querySelector(':scope > summary')) {
        const summary = document.createElement('summary');
        summary.textContent = 'About this tool';
        info.prepend(summary);
      }
      return;
    }

    const details = document.createElement('details');
    details.className = `${info.className} tool-info-collapsed`.trim();
    const summary = document.createElement('summary');
    summary.textContent = 'About this tool';
    details.appendChild(summary);
    while (info.firstChild) details.appendChild(info.firstChild);
    info.replaceWith(details);
  });
}

function ensureToolInfo(toolId, container, tool) {
  if (TOOL_INFO_DISABLED.has(toolId)) return;
  if (container.querySelector('.tool-info')) return;

  const root = container.firstElementChild;
  if (!root) return;

  const headerTitle = root.querySelector('.tool-header h2')?.textContent?.trim() || tool?.name || 'This tool';
  const headerDescription = root.querySelector('.tool-header p:last-of-type')?.textContent?.trim() || tool?.desc || '';
  const steps = TOOL_INFO_STEPS[toolId] || defaultToolInfoSteps(headerTitle);

  root.appendChild(makeToolInfoSection(headerTitle, headerDescription, steps));
}

function instantScrollTo(top = 0) {
  window.scrollTo({ top, left: 0, behavior: 'auto' });
}

function setAppTitle(element, title) {
  element.replaceChildren();
  const logo = document.createElement('img');
  logo.className = 'app-logo';
  logo.src = 'assets/pocket-tools-logo-192.png';
  logo.alt = '';
  logo.setAttribute('aria-hidden', 'true');
  const text = document.createElement('span');
  text.textContent = title;
  element.append(logo, text);
}

class Router {
  constructor() {
    this.currentToolId = null;
    this.currentToolModule = null;
    this.templateCache = new Map();
    this.moduleCache = new Map();
    this.renderToken = 0;
    window.addEventListener('hashchange', () => this.handleRoute());
  }

  goHome() {
    window.history.replaceState(null, '', `${window.location.pathname}${window.location.search}#/`);
    this.handleRoute();
  }

  destroyCurrentTool() {
    if (this.currentToolModule?.destroy) {
      try {
        this.currentToolModule.destroy();
      } catch (err) {
        console.warn('[router] tool destroy failed:', err);
      }
    }
    this.currentToolId = null;
    this.currentToolModule = null;
  }

  async handleRoute() {
    const viewHome = document.getElementById('view-home');
    const viewTool = document.getElementById('view-tool');
    const toolContainer = document.getElementById('tool-container');
    const btnBack = document.getElementById('btn-back');
    const appTitle = document.getElementById('app-title');

    const hash = window.location.hash || '';
    UI.clearToasts?.();

    // Home
    if (!hash || hash === '#' || hash === '#/') {
      this.renderToken += 1;
      this.destroyCurrentTool();
      viewTool.classList.add('hidden');
      viewHome.classList.remove('hidden');
      btnBack.classList.add('hidden');
      setAppTitle(appTitle, 'Pocket Tools');
      delete toolContainer.dataset.category;
      toolContainer.replaceChildren();
      const saved = SafeSessionStorage.getItem(HOME_SCROLL_KEY);
      const savedScroll = Number(saved || 0);
      const returnToolId = SafeSessionStorage.getItem(HOME_RETURN_TOOL_KEY);
      requestAnimationFrame(() => {
        if (saved !== null && Number.isFinite(savedScroll)) {
          instantScrollTo(savedScroll);
          return;
        }

        const returnCard = returnToolId
          ? document.querySelector(`.tool-card[href="#/tool/${encodeURIComponent(returnToolId)}"]`)
          : null;
        if (returnCard) {
          returnCard.scrollIntoView({ block: 'center', behavior: 'auto' });
        } else {
          instantScrollTo(0);
        }
      });
      return;
    }

    // Tool route
    if (hash.startsWith('#/tool/')) {
      // #/tool/<id>?name=value: optional settings for links from the tool pages.
      const [rawId, query = ''] = hash.replace('#/tool/', '').split('?');
      const toolId = decodeURIComponent(rawId).trim();

      // Whitelist guard — only known tool IDs allowed (prevents path traversal)
      if (!isValidToolId(toolId)) {
        UI.showError('Unknown tool.');
        this.goHome();
        return;
      }

      viewHome.classList.add('hidden');
      viewTool.classList.remove('hidden');
      btnBack.classList.remove('hidden');
      btnBack.onclick = () => { this.goHome(); };

      const tool = getTool(toolId);
      setAppTitle(appTitle, tool.name);
      toolContainer.dataset.category = tool.category;
      toolContainer.replaceChildren(loadingView(tool.name));
      instantScrollTo(0);
      const token = ++this.renderToken;

      try {
        await this.loadTool(toolId, toolContainer, tool, token);
        if (token === this.renderToken && query) applyPresets(toolContainer, new URLSearchParams(query));
        instantScrollTo(0);
      } catch (err) {
        if (token !== this.renderToken) return;
        console.error('[router] loadTool failed:', err);
        toolContainer.replaceChildren(loadErrorView(tool.name, () => window.location.reload(), () => this.goHome()));
      }
      return;
    }

    // Unknown hash — go home
    this.goHome();
  }

  // token: the navigation this load belongs to. If the user has moved on
  // (another tool, or home) by the time a file arrives, the load stops, so a
  // slow tool never starts up on top of the page that replaced it.
  async loadTool(toolId, container, tool = getTool(toolId), token = this.renderToken) {
    this.destroyCurrentTool();

    // The page and the code load together, and the tool is shown once both are
    // here. Shown earlier, it would ignore a file chosen or a button pressed.
    const [html, module] = await Promise.all([this.loadTemplate(toolId), this.loadModule(toolId)]);
    if (token !== this.renderToken) return;

    // Templates are static, served from same origin, gated by CSP.
    container.innerHTML = html;
    ensureToolInfo(toolId, container, tool);
    collapseToolInfo(container);

    if (module.default && typeof module.default.init === 'function') {
      module.default.init();
      this.currentToolId = toolId;
      this.currentToolModule = module.default;
    }
  }

  // Both are kept after the first load.
  async loadTemplate(toolId) {
    let html = this.templateCache.get(toolId);
    if (!html) {
      const res = await fetch(`templates/${toolId}`);
      if (!res.ok) throw new Error(`Template not found: ${toolId}`);
      html = await res.text();
      this.templateCache.set(toolId, html);
    }
    return html;
  }

  async loadModule(toolId) {
    let module = this.moduleCache.get(toolId);
    if (!module) {
      const toolVersion = {
        'image-compressor': '3785269987',
        'format-converter': 'b8700fe5b1',
        'bulk-renamer': '7ce83da461',
        'social-resizer': '849230f886',
        'ratio-cropper': 'd0d69269ec',
        'photo-pdf': '88a8351297',
        'color-picker': 'd6cae48129',
        'watermark': '1256539e79',
        'black-and-white': '5086b7f6c9',
        'case-converter': '83bc67aaae',
        'merge-pdf': '748bdad349',
        'split-pdf': 'c63200dc3a',
        'protect-pdf': 'c27ddc0dc5',
        'page-numbers': 'b4c4727318',
        'rotate-pdf': '07063435ea',
        'unprotect-pdf': '2fe7c5ef09',
        'compress-pdf': '8bd3b0ffbb',
        'pdf-to-image': 'e5a44dbfee',
        'bill-splitter': '6ff63d7033',
  'days-between': '89f01ebd42',
  'discount-calculator': '685a6992de',
  'emi-calculator': '8d60945972',
  'grocery-calculator': '389581c14e',
  'password-generator': 'be3ce58da8',
  'qr-generator': '67ac459d0f',
  'random-decision': 'cced0dd425',
  'signature-png': 'ef976b5b36',
  'id-masker': '700e4ee120',
  'invoice-maker': 'd165211921',
  'pomodoro': 'b37f732f10',
        'percentage-change': '0581f824fd',
        'pocket-split': '7530d1910f',
        'receipt-enhancer': '49a43e63d4',
        'team-generator': '72f649fdc4',
        'timezone': 'decb2cd2da',
        'unit-converter': '47b04c88e0',
        'word-counter': '3ff687f466',
      }[toolId];
      const moduleUrl = toolVersion
        ? `./tools/${toolId}.js?v=${toolVersion}`
        : `./tools/${toolId}.js`;
      module = await import(moduleUrl);
      this.moduleCache.set(toolId, module);
    }
    return module;
  }
}

// Sets the controls a template marks with data-link-setting="<name>" from link
// settings, in the order the link lists them (so a mode can be chosen before
// the field it unlocks). Only marked controls can be set, and only to values
// they accept: a select must have that option (or one ending in "/<value>",
// so format=jpeg picks image/jpeg); a number must be within its min and max.
export function applyPresets(container, params) {
  for (const [name, raw] of params) {
    const value = String(raw).trim().slice(0, 40);
    const el = [...container.querySelectorAll('[data-link-setting]')].find((node) => node.dataset.linkSetting === name);
    if (!el || !value) continue;
    if (el instanceof HTMLSelectElement) {
      const option = [...el.options].find((o) => o.value === value) || [...el.options].find((o) => o.value.endsWith(`/${value}`));
      if (!option) continue;
      el.value = option.value;
    } else if (el instanceof HTMLInputElement && el.type === 'number') {
      const n = Number(value);
      const min = el.min === '' ? -Infinity : Number(el.min);
      const max = el.max === '' ? Infinity : Number(el.max);
      if (!Number.isFinite(n) || n < min || n > max) continue;
      el.value = String(n);
    } else {
      continue;
    }
    el.dispatchEvent(new Event('input', { bubbles: true }));
    el.dispatchEvent(new Event('change', { bubbles: true }));
  }
}

export const appRouter = new Router();
