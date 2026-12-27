# Contributing to Pocket Tools

Thanks for helping! Pocket Tools is a set of free browser tools that run entirely on the user's device. Every contribution should keep it that way.

## Ground rules

- **On-device only.** Files and text are processed in the browser. No uploads, no backend calls with user data.
- **No third-party scripts or trackers.** Everything is served from pockettools.in, apart from the cookie-free Cloudflare Web Analytics beacon, and the Content Security Policy enforces it.
- **Works offline.** New files must be cached by the app's service worker (`npm run stamp` handles versions).
- **Phone first.** Check your change at phone width; `npm run test:layout` checks 13 widths for you.

## Reporting bugs and ideas

- Use **Report a problem** at the bottom of any tool: it fills in the tool and browser for you.
- Or [open an issue](https://github.com/infasmuhammed/Pocket-Tools/issues/new/choose) using a template.
- Please don't attach private files. A screenshot or a made-up example is enough.

## Making a change

```bash
git clone https://github.com/infasmuhammed/Pocket-Tools.git
cd Pocket-Tools
npm install
npx playwright install chromium   # for the browser tests
python3 -m http.server 8080       # then open http://localhost:8080/home/
```

There's no build step: edit the HTML, CSS and JavaScript directly.

Before you open a pull request:

```bash
npm run stamp          # always, after changing any file
npm test
npm run test:browser
npm run test:tools     # if you touched a tool
npm run test:layout    # if you touched layout or CSS
npm run test:a11y      # if you touched markup
```

CI runs all of these on every pull request, with the browser suites in Chromium, WebKit (Safari's engine) and Firefox. To try one locally: `BROWSER=webkit npm run test:tools`.

## Where things live

| Path | What's there |
|---|---|
| `apps/everyday/`, `apps/dev/`, `apps/qa/`, `apps/clean/`, `apps/seo/`, `apps/design/`, `apps/creator/`, `apps/student/`, `apps/shop/` | The nine apps: `templates/` (HTML), `js/tools/` (logic), `css/` |
| `tools/` | One landing page per tool, and `tools.json` (generated) |
| `shared/` | UI styles and scripts used by both apps |
| `tests/browser/tools/` | End-to-end tests for every tool, grouped by category |

See [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md) and [docs/UI.md](../docs/UI.md) for more.

## Adding a new tool

1. Add the template, script and styles in the right app, following an existing tool in the same category.
2. Register it in the app's `js/registry.js`, then run `npm run stamp` (this regenerates `tools/tools.json` and the landing pages).
   For search, give it a landing page at `tools/<slug>/index.html` (copy a similar tool's page), and add its "Good to know" facts and FAQs to `scripts/tool-page-extras.mjs`. Only state what the tool really does, with its real limits; `npm run stamp` writes them into the page.
   Pages for exact searches (like "compress image to 50kb") are listed in `scripts/search-pages.mjs` and built by `npm run stamp`. Each must open the tool with a real setting changed, through link settings such as `#/tool/image-compressor?target=50`: mark the control in the template with `data-link-setting="target"`, and add the page to `sitemap.xml`. After each push to `main`, `.github/workflows/indexnow.yml` waits for the deploy and tells IndexNow search engines (Bing and others) which sitemap pages changed; run `node scripts/indexnow.mjs --since <commit> --dry-run` to see the list. `npm run stamp` also keeps each page's `<lastmod>` in `sitemap.xml` current: when a page's content changes, its date becomes today (fingerprints live in `scripts/sitemap-dates.json`). A new page needs a `<url>` entry with any `<lastmod>`; stamp fills in the date.
3. Add an end-to-end test in `tests/browser/tools/` that uses the tool with a real input and checks the result.

By contributing, you agree that your contribution is licensed under the [MIT License](../LICENSE).
