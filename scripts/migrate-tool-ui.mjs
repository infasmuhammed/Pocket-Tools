// Phase tool: moves Pocket Everyday tools from their old per-tool "devskin" CSS onto shared/css/ui.css.
// Usage: node scripts/migrate-tool-ui.mjs apps/everyday [--final] <tool-id> [<tool-id>…]
//   --final  the last batch: shared skin layers are moved (deleted from styles.css),
//            and any leftover *-devskin rules are removed as dead code.
// Then switch each tool's root element to class="ui-tool …" (see docs/UI.md) and check it in the browser.

import fs from 'node:fs';
import path from 'node:path';

const args = process.argv.slice(2);
const FINAL = args.includes('--final');
const [appDir, ...tools] = args.filter((a) => a !== '--final');
const cssPath = path.join(appDir, 'css/styles.css');
const layoutPath = path.join(appDir, 'css/tool-layouts.css');
const src = fs.readFileSync(cssPath, 'utf8');
const registry = fs.readFileSync(path.join(appDir, 'js/registry.js'), 'utf8');
const allIds = [...registry.matchAll(/id: '([a-z-]+)',\s*name:/g)].map((m) => m[1]);
const otherIds = allIds.filter((id) => !tools.includes(id));

const SHARED = {
  'image-tool-devskin': 'ui-workbench',
  'document-tool-devskin': 'ui-docs',
  'text-tool-devskin': 'ui-text',
  'math-tool-devskin': 'ui-math',
  'time-tool-devskin': 'ui-time',
  'utility-tool-devskin': 'ui-utility',
};
// Whole-page skinning (body:has(.x-devskin) {...}) is never carried over.
const PAGE_LEVEL = /^(?:body|html|:root|main|#tool-container)[^,]*:has\(/;
const esc = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const classRe = (name) => new RegExp(`\\.${esc(name)}(?![\\w-])`);
const prefixRe = (id) => new RegExp(`\\.${esc(id)}-[\\w-]+`);

const ownedBy = (part) => tools.some((id) => classRe(`${id}-devskin`).test(part) || prefixRe(id).test(part));
const usesShared = (part) => Object.keys(SHARED).some((k) => classRe(k).test(part));
const mentionsOtherTool = (part) => otherIds.some((id) => classRe(`${id}-devskin`).test(part) || prefixRe(id).test(part));

function rewrite(part) {
  let out = part;
  for (const id of tools) out = out.replace(new RegExp(`\\.${esc(id)}-devskin(?![\\w-])`, 'g'), `.${id}-tool`);
  for (const [from, to] of Object.entries(SHARED)) out = out.replace(new RegExp(`\\.${esc(from)}(?![\\w-])`, 'g'), `.${to}`);
  return out.trim();
}

// ---- declaration filter: keep layout, drop look ----
const KEEP = new Set(['display', 'position', 'top', 'right', 'bottom', 'left', 'inset', 'z-index', 'float', 'clear',
  'width', 'min-width', 'max-width', 'height', 'min-height', 'max-height', 'aspect-ratio', 'box-sizing',
  'margin', 'margin-top', 'margin-right', 'margin-bottom', 'margin-left', 'margin-inline', 'margin-block', 'margin-inline-start', 'margin-inline-end', 'margin-block-start', 'margin-block-end',
  'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block', 'padding-inline-start', 'padding-inline-end', 'padding-block-start', 'padding-block-end',
  'gap', 'row-gap', 'column-gap', 'grid', 'grid-template', 'grid-template-columns', 'grid-template-rows', 'grid-template-areas', 'grid-area', 'grid-column', 'grid-row',
  'grid-column-start', 'grid-column-end', 'grid-row-start', 'grid-row-end', 'grid-auto-flow', 'grid-auto-columns', 'grid-auto-rows',
  'flex', 'flex-direction', 'flex-wrap', 'flex-flow', 'flex-grow', 'flex-shrink', 'flex-basis', 'order',
  'align-items', 'align-content', 'align-self', 'justify-items', 'justify-content', 'justify-self', 'place-items', 'place-content', 'place-self',
  'overflow', 'overflow-x', 'overflow-y', 'overflow-wrap', 'word-break', 'word-wrap', 'white-space', 'text-overflow', 'hyphens', 'line-clamp', '-webkit-line-clamp', '-webkit-box-orient',
  'text-align', 'vertical-align', 'font-size', 'font-weight', 'line-height', 'font-variant-numeric',
  'object-fit', 'object-position', 'image-rendering', 'cursor', 'pointer-events', 'user-select', '-webkit-user-select', 'touch-action',
  'visibility', 'opacity', 'resize', 'list-style', 'list-style-type', 'table-layout', 'border-collapse', 'border-spacing', 'content',
  'animation', 'animation-name', 'animation-duration', 'animation-timing-function', 'animation-iteration-count', 'scroll-snap-type', 'scroll-snap-align', 'contain']);

function splitTop(text, sep) {
  const out = [];
  let depth = 0; let quote = null; let start = 0;
  for (let i = 0; i < text.length; i += 1) {
    const c = text[i];
    if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; continue; }
    if (c === '"' || c === "'") quote = c;
    else if (c === '(' || c === '[') depth += 1;
    else if (c === ')' || c === ']') depth -= 1;
    else if (c === sep && depth === 0) { out.push(text.slice(start, i)); start = i + 1; }
  }
  out.push(text.slice(start));
  return out;
}

function filterDecls(body) {
  const kept = [];
  let dropped = 0;
  for (const raw of splitTop(body.replace(/\/\*[\s\S]*?\*\//g, ''), ';')) {
    const decl = raw.trim();
    if (!decl) continue;
    const colon = decl.indexOf(':');
    if (colon < 0) continue;
    const prop = decl.slice(0, colon).trim().toLowerCase();
    const value = decl.slice(colon + 1).trim();
    let keep = KEEP.has(prop) || prop.startsWith('--');
    if (prop.startsWith('--') && /#[0-9a-f]{3,8}\b|rgba?\(|hsla?\(|gradient|shadow/i.test(value)) keep = false; // colour variables
    if (prop === 'border-radius' && /50%|999/.test(value)) keep = true; // circles and pills
    if (prop === 'transform' && /rotate\(/.test(value) && !/translate/.test(value)) keep = true;
    if (prop === 'content' && /gradient/.test(value)) keep = false;
    if (keep) kept.push(`  ${prop}: ${value};`); else dropped += 1;
  }
  return { kept, dropped };
}

// ---- parse CSS into nodes with source positions ----
function parse(text, offset = 0) {
  const nodes = [];
  let i = 0;
  while (i < text.length) {
    if (/\s/.test(text[i])) { i += 1; continue; }
    if (text.startsWith('/*', i)) { const end = text.indexOf('*/', i + 2); i = end < 0 ? text.length : end + 2; continue; }
    const start = i;
    // read prelude up to { or ;
    let depth = 0; let quote = null;
    while (i < text.length) {
      const c = text[i];
      if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; i += 1; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (c === '(') depth += 1; else if (c === ')') depth -= 1;
      else if ((c === '{' || c === ';') && depth === 0) break;
      else if (text.startsWith('/*', i)) { const end = text.indexOf('*/', i + 2); i = end + 2; continue; }
      i += 1;
    }
    const prelude = text.slice(start, i).trim();
    if (text[i] === ';') { i += 1; nodes.push({ type: 'statement', start: offset + start, end: offset + i }); continue; }
    // block
    const bodyStart = i + 1;
    depth = 1; i += 1; quote = null;
    while (i < text.length && depth > 0) {
      const c = text[i];
      if (quote) { if (c === '\\') i += 1; else if (c === quote) quote = null; i += 1; continue; }
      if (c === '"' || c === "'") quote = c;
      else if (text.startsWith('/*', i)) { const end = text.indexOf('*/', i + 2); i = end + 2; continue; }
      else if (c === '{') depth += 1; else if (c === '}') depth -= 1;
      i += 1;
    }
    const bodyEnd = i - 1;
    const body = text.slice(bodyStart, bodyEnd);
    if (prelude.startsWith('@')) {
      const nested = /^@(media|supports|container|layer)\b/.test(prelude);
      nodes.push({ type: nested ? 'group' : 'at', prelude, start: offset + start, end: offset + i, children: nested ? parse(body, offset + bodyStart) : [] });
    } else {
      nodes.push({ type: 'rule', prelude, body, start: offset + start, end: offset + i, preludeStart: offset + start });
    }
  }
  return nodes;
}

const nodes = parse(src);
const edits = []; // { start, end, text }
const layoutChunks = [];
const stats = { moved: 0, copied: 0, mixed: 0, removedRules: 0, keptDecls: 0, droppedDecls: 0 };

function handleRules(list, mediaPrelude) {
  let removedAll = true;
  const out = [];
  for (const node of list) {
    if (node.type === 'group') {
      const res = handleRules(node.children, node.prelude);
      if (res.removedAll && node.children.length) {
        // Replace the child edits with one edit removing the whole block.
        for (let k = edits.length - 1; k >= 0; k -= 1) if (edits[k].start >= node.start && edits[k].end <= node.end) edits.splice(k, 1);
        edits.push({ start: node.start, end: node.end, text: '' });
      }
      if (!res.removedAll) removedAll = false;
      continue;
    }
    if (node.type !== 'rule') { removedAll = false; continue; }
    const parts = splitTop(node.prelude, ',').map((p) => p.trim()).filter(Boolean);
    const keepParts = []; const moveParts = []; const copyParts = [];
    for (const part of parts) {
      if (ownedBy(part)) moveParts.push(part);
      else if (usesShared(part) && !mentionsOtherTool(part)) {
        if (FINAL) moveParts.push(part); else { copyParts.push(part); keepParts.push(part); }
      } else if (FINAL && /-devskin(?![\w-])/.test(part)) {
        stats.deadDevskin = (stats.deadDevskin || 0) + 1; // a skin no tool uses any more
      } else keepParts.push(part);
    }
    const toLayout = [...moveParts, ...copyParts];
    if (toLayout.length) {
      const { kept, dropped } = filterDecls(node.body);
      stats.droppedDecls += dropped;
      if (kept.length) {
        stats.keptDecls += kept.length;
        for (const sel of new Set(toLayout.map(rewrite))) {
          if (PAGE_LEVEL.test(sel)) continue;
          collected.push({ media: mediaPrelude || '', sel, decls: kept.map((d) => { const m = d.trim().match(/^([^:]+):\s*(.*);$/); return [m[1], m[2]]; }) });
        }
      }
      stats.moved += moveParts.length; stats.copied += copyParts.length;
    }
    if (!keepParts.length) {
      edits.push({ start: node.start, end: node.end, text: '' });
      stats.removedRules += 1;
    } else {
      removedAll = false;
      if (moveParts.length) {
        stats.mixed += 1;
        edits.push({ start: node.start, end: src.indexOf('{', node.start), text: `${keepParts.join(',\n')} ` });
      }
    }
  }
  return { removedAll };
}

const collected = [];
handleRules(nodes, null);

// ---- compaction ----
// Shared components get their size and type only from ui.css, so tools look the same.
const GENERIC = /(?:^|[\s>+~])(?:\.btn(?:-secondary)?|\.btn-icon|label|input|select|textarea|\.drop-zone|\.tool-header|\.tool-kicker|h2|h3|\.panel-title|\.panel-copy|\.selected-file|\.inline-status|\.input-group|summary|\.empty-state)(?:[.:\[][^\s>+~]*)?(?:\s+(?:strong|span|h3|small))?$/;
const TYPE_SIZE = new Set(['font-size', 'font-weight', 'line-height', 'padding', 'padding-top', 'padding-right', 'padding-bottom', 'padding-left', 'padding-inline', 'padding-block', 'min-height', 'height']);
let strippedGeneric = 0;
for (const r of collected) {
  if (GENERIC.test(r.sel)) {
    const before = r.decls.length;
    r.decls = r.decls.filter(([prop]) => !TYPE_SIZE.has(prop));
    strippedGeneric += before - r.decls.length;
  }
}
// Drop rules that mention a class used nowhere in these tools (dead CSS from older versions).
const live = new Set(['ui-tool', ...Object.values(SHARED), ...tools.map((id) => `${id}-tool`)]);
const sources = [
  ...tools.map((id) => path.join(appDir, 'templates', `${id}.html`)),
  ...tools.map((id) => path.join(appDir, 'js/tools', `${id}.js`)),
  ...['js/core/ui.js', 'js/core/file.js', 'js/core/validate.js', 'js/core/lazy.js', 'js/router.js', 'js/app.js'].map((f) => path.join(appDir, f)),
].filter((f) => fs.existsSync(f));
for (const file of sources) {
  const text = fs.readFileSync(file, 'utf8');
  for (const m of text.matchAll(/class(?:Name)?=["'`]([^"'`]+)["'`]/g)) m[1].split(/\s+/).forEach((c) => live.add(c));
  // Any word in a JS/HTML string may be a class (classList.add('x'), template strings…).
  for (const m of text.matchAll(/["'`]([^"'`\n]{1,400})["'`]/g)) (m[1].match(/[A-Za-z][\w-]*/g) || []).forEach((w) => live.add(w));
}
const sourcesFound = sources.length;
let prunedDead = 0;
for (const r of collected) {
  const classes = [...r.sel.matchAll(/\.([A-Za-z_][\w-]*)/g)].map((m) => m[1]);
  if (classes.some((c) => !live.has(c))) { r.decls = []; prunedDead += 1; }
}
stats.prunedDead = prunedDead;
stats.sourcesScanned = sourcesFound;

// Existing layout rules (from earlier batches) are merged with the new ones.
const existingEntries = [];
if (fs.existsSync(layoutPath)) {
  const walk = (list, media) => {
    for (const node of list) {
      if (node.type === 'group') walk(node.children, node.prelude);
      else if (node.type === 'rule') {
        const decls = splitTop(node.body.replace(/\/\*[\s\S]*?\*\//g, ''), ';').map((d) => d.trim()).filter(Boolean)
          .map((d) => { const i = d.indexOf(':'); return [d.slice(0, i).trim(), d.slice(i + 1).trim()]; });
        for (const sel of splitTop(node.prelude, ',').map((x) => x.trim()).filter(Boolean)) existingEntries.push({ media: media || '', sel, decls });
      }
    }
  };
  walk(parse(fs.readFileSync(layoutPath, 'utf8')), null);
}
const all = [...existingEntries, ...collected];

// Merge rules with the same media + selector into their last position (later values win).
const merged = new Map();
all.forEach((r, index) => {
  const key = `${r.media}\u0000${r.sel}`;
  const prev = merged.get(key);
  const decls = new Map(prev ? prev.decls : []);
  for (const [prop, value] of r.decls) { decls.delete(prop); decls.set(prop, value); }
  merged.set(key, { media: r.media, sel: r.sel, decls: [...decls], index });
});
const finalRules = [...merged.values()].filter((r) => r.decls.length).sort((a, b) => a.index - b.index);
// Group consecutive rules with identical declarations and media into one selector list.
const grouped = [];
for (const r of finalRules) {
  const body = r.decls.map(([p, v]) => `  ${p}: ${v};`).join('\n');
  const last = grouped[grouped.length - 1];
  if (last && last.media === r.media && last.body === body) last.sels.push(r.sel);
  else grouped.push({ media: r.media, body, sels: [r.sel] });
}
let currentMedia = null; let buffer = [];
const flush = () => {
  if (!buffer.length) return;
  layoutChunks.push(currentMedia ? `${currentMedia} {\n${buffer.map((x) => x.replace(/^/gm, '  ')).join('\n\n')}\n}` : buffer.join('\n\n'));
  buffer = [];
};
for (const g of grouped) {
  if (g.media !== currentMedia) { flush(); currentMedia = g.media; }
  buffer.push(`${g.sels.join(',\n')} {\n${g.body}\n}`);
}
flush();
stats.strippedGeneric = strippedGeneric;
stats.layoutRules = grouped.length;

// apply edits back to front
edits.sort((a, b) => b.start - a.start);
let next = src;
for (const e of edits) next = next.slice(0, e.start) + e.text + next.slice(e.end);
next = next.replace(/\n{3,}/g, '\n\n');

// dedupe identical chunks (shared-layer copies can repeat across runs)
const header = '/* Pocket Everyday: layout rules for tools that use shared/css/ui.css.\n   Layout only (grids, sizes, spacing). No colours: those come from ui.css tokens.\n   Generated by scripts/migrate-tool-ui.mjs, then hand-tuned. */\n\n';
const section = `${layoutChunks.join('\n\n')}\n`;

fs.writeFileSync(cssPath, next);
fs.writeFileSync(layoutPath, header + section);
console.log(JSON.stringify({ ...stats, stylesBefore: src.split('\n').length, stylesAfter: next.split('\n').length, layoutLines: (header + section).split('\n').length }, null, 1));
