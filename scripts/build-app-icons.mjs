#!/usr/bin/env node
// Draws the app icons: the Pocket Tools pocket with each app's own colour and
// symbols. (Everyday, Dev and QA have their own older pictures.)
//
//   node scripts/build-app-icons.mjs        then npm run stamp
//
// A phone may keep an icon it already has as long as the file name is the same,
// so give the files a new name when a drawing changes.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { launch } from '../tests/browser/launch.mjs';

const ROOT = path.join(path.dirname(fileURLToPath(import.meta.url)), '..');
const pocket = `
  <g fill="#fff">
    <path fill-rule="evenodd" d="M236 314C187 314 167 326 167 350V740C167 812 214 870 272 900L515 1024L756 900C816 868 858 812 858 740V342C850 356 840 360 822 364L515 446L236 366C196 354 186 322 236 314ZM205 397L515 486L820 397V740C820 796 790 836 745 861L515 984L282 861C236 836 205 796 205 740Z"/>
    <path fill-rule="evenodd" d="M264 473L440 517C501 532 543 580 543 636C543 702 490 748 422 737L324 714V835C300 822 275 800 264 780ZM324 553V650L424 673C459 678 481 660 481 632C481 606 463 588 440 582Z"/>
    <path d="M523 532L769 476V544L678 566V832L621 867V579L564 593C556 568 542 548 523 532Z"/>
  </g>`;
const star = (x, y, r) => `M${x} ${y - r}Q${x + r * 0.14} ${y - r * 0.14} ${x + r} ${y}Q${x + r * 0.14} ${y + r * 0.14} ${x} ${y + r}Q${x - r * 0.14} ${y + r * 0.14} ${x - r} ${y}Q${x - r * 0.14} ${y - r * 0.14} ${x} ${y - r}Z`;
const BG = '#050507';
// c is the fill (a gradient), k the black behind everything.
const apps = {
  // A spray bottle, spraying.
  clean: { colors: ['#9ff6ff', '#12bfe0'], art: (c, k) => `
    <path d="M462 92H640Q704 92 704 156V182H590V226H498V182H462Q446 182 446 166V108Q446 92 462 92Z" fill="${c}"/>
    <path d="M478 182Q474 236 436 262" fill="none" stroke="${c}" stroke-width="30" stroke-linecap="round"/>
    <path d="M498 250H590Q694 290 694 400V520H394V400Q394 290 498 250Z" fill="${c}"/>
    <g fill="${c}"><circle cx="382" cy="137" r="21"/><circle cx="318" cy="96" r="21"/><circle cx="318" cy="178" r="21"/><circle cx="252" cy="137" r="21"/><circle cx="252" cy="54" r="21"/><circle cx="252" cy="220" r="21"/></g>
    <path d="${star(784, 214, 78)}" fill="${c}"/>` },
  // Rising bars and a magnifying glass.
  seo: { colors: ['#ffc46b', '#f97316'], art: (c, k) => `
    <rect x="238" y="262" width="74" height="220" rx="16" fill="${c}"/>
    <rect x="336" y="196" width="74" height="300" rx="16" fill="${c}"/>
    <path d="M668 300L782 414" stroke="${k}" stroke-width="104" stroke-linecap="round"/>
    <circle cx="582" cy="212" r="146" fill="${k}"/>
    <path d="M662 294L790 422" stroke="${c}" stroke-width="58" stroke-linecap="round"/>
    <circle cx="582" cy="212" r="108" fill="none" stroke="${c}" stroke-width="40"/>` },
  // A paint palette and a pencil.
  design: { colors: ['#ff9bd8', '#ec3a9b'], art: (c, k) => `
    <path d="M420 104C286 104 214 196 214 300C214 420 330 520 440 500C560 500 640 400 640 290C640 180 540 104 420 104Z" fill="${c}"/>
    <g fill="${k}"><circle cx="302" cy="290" r="31"/><circle cx="348" cy="202" r="31"/><circle cx="444" cy="174" r="31"/></g>
    <g transform="rotate(24 690 250)"><path d="M650 96Q650 66 690 66Q730 66 730 96V560H650Z" fill="${c}" stroke="${k}" stroke-width="44" paint-order="stroke"/><path d="M650 142H730" stroke="${k}" stroke-width="18"/></g>` },
  // A camera and a heart.
  creator: { colors: ['#ff9a8f', '#f0323c'], art: (c, k) => `
    <path d="M356 160L384 112Q392 98 408 98H506Q522 98 530 112L558 160H630Q684 160 684 214V520H226V214Q226 160 280 160Z" fill="${c}"/>
    <circle cx="455" cy="284" r="92" fill="${k}"/><circle cx="455" cy="284" r="54" fill="${c}"/>
    <path d="M740 330C658 268 634 222 658 178C680 142 724 146 740 182C756 146 802 142 824 178C848 222 822 268 740 330Z" fill="${c}" stroke="${k}" stroke-width="44" stroke-linejoin="round" paint-order="stroke"/>` },
  // A graduation cap.
  student: { colors: ['#ffe98a', '#f5b400'], art: (c, k) => `
    <path d="M340 250V380Q515 470 690 380V250Z" fill="${c}"/>
    <path d="M515 76L826 206L515 336L204 206Z" fill="${c}" stroke="${k}" stroke-width="30" stroke-linejoin="round" paint-order="stroke"/>
    <path d="M770 226V318" stroke="${c}" stroke-width="24" stroke-linecap="round"/><circle cx="770" cy="334" r="27" fill="${c}"/>` },
  // A shop front with its awning.
  shop: { colors: ['#e2f97a', '#8fc31f'], art: (c, k) => `
    <path d="M286 230H744V520H286Z" fill="none" stroke="${c}" stroke-width="28"/>
    <path d="M300 92H730L806 226H224Z" fill="${c}"/>
    <path d="M224 222H806V232A48.5 48.5 0 0 1 709 232A48.5 48.5 0 0 1 612 232A48.5 48.5 0 0 1 515 232A48.5 48.5 0 0 1 418 232A48.5 48.5 0 0 1 321 232A48.5 48.5 0 0 1 224 232Z" fill="${c}"/>
    <path d="M388 92L321 226M473 92L418 226M557 92L612 226M642 92L709 226" stroke="${k}" stroke-width="15"/>
    <rect x="462" y="318" width="106" height="200" rx="12" fill="${c}"/>` },
};
function svg(id, { scale = 1, size = 1024 } = {}) {
  const { colors, art } = apps[id];
  const move = scale === 1 ? '' : ` transform="translate(${512 * (1 - scale)} ${512 * (1 - scale) - 8}) scale(${scale})"`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 1024 1024">
  <defs><linearGradient id="c" gradientUnits="userSpaceOnUse" x1="0" y1="90" x2="0" y2="440"><stop stop-color="${colors[0]}"/><stop offset="1" stop-color="${colors[1]}"/></linearGradient>
  <clipPath id="above"><path d="M0 0H1024V318L826 344L515 426L222 344L190 320H0Z"/></clipPath></defs>
  <rect width="1024" height="1024" fill="${BG}"/><g${move}><g clip-path="url(#above)">${art('url(#c)', BG)}</g>${pocket}</g></svg>`;
}

const browser = await launch();
const page = await browser.newPage();
for (const id of Object.keys(apps)) {
  // Android cuts a "maskable" icon into its own shape, so the drawing is smaller.
  for (const [name, size, scale] of [['180', 180, 1], ['192', 192, 1], ['512', 512, 1], ['maskable-512', 512, 0.8]]) {
    await page.setViewportSize({ width: size, height: size });
    await page.setContent(`<style>body{margin:0}svg{display:block}</style>${svg(id, { size, scale })}`);
    fs.writeFileSync(path.join(ROOT, 'apps', id, 'assets', `app-icon-${name}.png`), await page.screenshot());
  }
}
await browser.close();
