# Tool UI

Every tool should look the same: black, white and gray, in light and dark mode.
The look lives in one file, `shared/css/ui.css`, used by both apps.

## Rules

- **No colours of your own.** Use the `--ui-*` tokens in `ui.css`. Red
  (`--ui-danger`) and green (`--ui-success`) are only for errors and success.
- **Main action:** `.btn`, which is solid black in light mode and solid white in dark mode.
- **Other actions:** `.btn btn-secondary`.
- **Selected option** in a group of buttons: add `.is-active` (or `aria-pressed="true"`)
  to a `.btn-secondary`. It turns into a solid fill.
- **No decoration inside tools:** no badges ("Free", "Offline"), gradients,
  glows or tinted header cards.
- **System font** everywhere; monospace only for code, JSON, hashes and similar.
- **Tool-specific CSS is layout only** (grids, sizes, spacing), in the app's
  `css/tool-layouts.css`. `npm test` fails on colours, fonts, shadows or
  backgrounds there.

## Building blocks

| Use | Markup |
|---|---|
| Tool root | `<div class="ui-tool my-tool-tool">` |
| Page header | `.tool-header` with `.tool-kicker`, `h2`, `p` |
| Panel | `.image-panel` or `.tool-panel`, title in `.panel-title > h3` |
| Upload box | `label.drop-zone` with `input[type=file]`, `strong`, `span` |
| Fields | `.settings-grid > .input-group > label + input/select/textarea` |
| Buttons | `.btn`, `.btn.btn-secondary`, `.btn-secondary.is-active` |
| Choice card | `label.ui-choice > input[type=radio] + span + small` |
| Item card (file, page) | `.ui-card` (`.is-selected` for selected) |
| Status line | `.inline-status`, plus `.status-error` / `.status-success` |
| Bar (strength, progress) | `.ui-meter > span` (width set by JS, `data-level="weak|strong"`) |
| More options | `details > summary` |

## Moving a tool onto ui.css

1. `node scripts/migrate-tool-ui.mjs apps/everyday <tool-id> [...]`
   - moves the tool's rules out of `styles.css`
   - keeps only layout properties
   - drops rules for classes the tool no longer uses
   - writes the result to `css/tool-layouts.css`
2. In `templates/<tool-id>.html`, replace the root's `*-devskin` classes:
   - start with `ui-tool <tool-id>-tool`
   - add the class each shared skin it had maps to:

     | Old shared skin | New class |
     |---|---|
     | `image-tool-devskin` | `ui-workbench` |
     | `document-tool-devskin` | `ui-docs` |
     | `text-tool-devskin` | `ui-text` |
     | `math-tool-devskin` | `ui-math` |
     | `time-tool-devskin` | `ui-time` |
     | `utility-tool-devskin` | `ui-utility` |
3. Remove decoration (badges, step chips). Use `ui-choice`, `ui-card` and
   `ui-meter` where the tool has its own versions of those.
4. Check the tool in the browser in light and dark mode, at desktop and phone
   width, with a real file. Bump the `?v=` numbers of every file you changed.
   `npm test` checks they match the service worker lists.

For the last batch, pass `--final`: shared skin layers are moved instead of
copied, and any leftover skin rules are deleted. (Pocket Everyday is done; this is
here for Pocket Dev.)

## Status

- **Pocket Everyday:** all 34 tools use `ui.css` (phase 1: Image Compressor and
  the six PDF tools; phase 2: the other 27). The old per-tool skins and the shared
  skin layers are gone from `styles.css`.
- **Pocket Dev:** next (phase 3).
- `templates/challenge-generator.html` is an unregistered, unreachable tool. Its
  old styles were removed; migrate it with the steps above if it's ever revived.
