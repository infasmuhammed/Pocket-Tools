# Pocket Tools — Architecture

A family of independent, offline-first PWAs published under one domain.

```
pocket-tools/
├── home/                       ← Landing website  (/ redirects here)
│   ├── index.html
│   └── css/styles.css
├── apps/                       ← All apps live here
│   ├── everyday/               ← Pocket Everyday  (live)
│   ├── dev/                   ← Pocket Dev       (live)
│   ├── qa/                     ← Pocket QA        (live)
│   ├── clean/                  ← Pocket Clean     (live)
│   ├── seo/                    ← Pocket SEO       (live)
│   ├── design/                 ← Pocket Design    (live)
│   ├── creator/                ← Pocket Creator   (live)
│   ├── student/                ← Pocket Student   (live)
│   └── shop/                   ← Pocket Shop      (live)
├── shared/                     ← Reusable core
│   ├── assets/                 (icons, images used by multiple apps)
│   ├── common-css/             (resets, buttons, typography, modals, toast)
│   └── common-js/              (UI helpers, file handlers, validators)
├── docs/
├── _headers                    ← Cloudflare headers (CSP, caching)
├── _redirects                  ← `/  /home/  301`
├── wrangler.jsonc              ← Cloudflare Workers Assets config
├── robots.txt
└── sitemap.xml
```

## URLs

| URL                          | Serves                       |
|------------------------------|------------------------------|
| `/`                          | 301 → `/home/`               |
| `/home/`                     | Landing page                 |
| `/apps/everyday/`            | Pocket Everyday app          |
| `/apps/dev/`                | Pocket Dev app               |
| `/apps/qa/`                 | Pocket QA app                |
| `/apps/clean/`              | Pocket Clean app             |
| `/apps/seo/`                | Pocket SEO app               |
| `/apps/design/`             | Pocket Design app            |
| `/apps/creator/`            | Pocket Creator app           |
| `/apps/student/`            | Pocket Student app           |
| `/apps/shop/`               | Pocket Shop app              |

## Per-app rules

Each app under `/apps/<name>/` is **self-contained**:

- Own `index.html`
- Own `manifest.json` with `scope: "/apps/<name>/"` and `start_url: "/apps/<name>/"`
- Own `sw.js` (scoped to `/apps/<name>/`)
- Own `css/`, `js/`, `templates/`, `assets/`, `lib/`

This guarantees:
- Each app installs as a **separate PWA** on the user's device.
- A change in one app **cannot break another**.
- Each app's service-worker cache is isolated → no cross-app eviction.

## Tools in two apps

Pocket QA includes 13 Pocket Dev tools. Edit them in `apps/dev`; `npm run stamp`
copies them (and `core.js`, `styles.css`, `tool-layouts.css`) to `apps/qa`, and
`npm test` fails if a copy differs. The list is in `scripts/sync-qa-tools.mjs`.
Pocket QA's own layout rules are in `apps/qa/css/qa-layouts.css`.

Pocket Clean has the same shell files, copied the same way. Its own code is in
`apps/clean/js/metadata.js` (pictures), `pdf-details.js` (PDFs),
`office-details.js` (Word, Excel, PowerPoint) and `media-details.js` (MP4, MOV,
M4A, MP3), which read and clean files, have no page code and also run in Node
for the tests. `media-details.js` works on files instead of bytes, so large
videos don't have to fit in memory. `cleaner.js` is the screen the four cleaners share, and `findings.js` shows what was found. `lib/qpdf.*` and
`js/pdf-repair.js` are copies from `apps/everyday`, made by the same script.

Pocket SEO uses the same shell files too. Each tool is one file in
`apps/seo/js/tools`, and exports its logic so `tests/seo-tools.test.mjs` can run it
in Node. The tools work only on pasted text and chosen files, because the Content
Security Policy blocks requests to other sites.

Pocket Design includes 5 Pocket Dev color tools, copied the same way as Pocket QA's
(`DESIGN_FROM_DEV` in `scripts/sync-qa-tools.mjs`). Its own five tools are in
`apps/design/js/tools`; `apps/design/js/files.js` makes the pictures, `.ico` and ZIP
files. `tests/design-tools.test.mjs` runs their logic in Node.

Pocket Creator has eight tools of its own in `apps/creator/js/tools`.
`apps/creator/js/pictures.js` opens and crops pictures, and `js/files.js` is copied
from Pocket Design by `scripts/sync-qa-tools.mjs`. `tests/creator-tools.test.mjs`
runs their logic in Node.

Pocket Student has eight tools of its own in `apps/student/js/tools`.
`apps/student/js/saved.js` keeps grades, cards and lists on the device and draws rows
people can edit; `js/files.js` is copied from Pocket Design by
`scripts/sync-qa-tools.mjs`. `tests/student-tools.test.mjs` runs their logic in Node.

Pocket Shop has nine tools of its own in `apps/shop/js/tools`. `money.js` reads amounts
and lists the way different countries write them, `barcode.js` and `qr.js` make the codes,
and `sheets.js` places labels on paper and writes the PDF: words as a 300 dpi picture, so
every language works, and bars as shapes on top, so they print sharp. `files.js` and
`saved.js` are copied by `scripts/sync-qa-tools.mjs`. `tests/shop-tools.test.mjs` runs
their logic in Node.

## Shared folder

Use `/shared/` for **truly reusable** code only:
- common CSS resets, button styles, typography
- icons used across apps
- utility JS (date helpers, file helpers, etc.)

Apps reference shared assets by absolute path: `/shared/common-css/buttons.css`.

## Deployment

Single Cloudflare Workers project (`wrangler.jsonc`) serves the entire directory.
`not_found_handling: "single-page-application"` falls back to root `index.html`.

```bash
npx wrangler deploy
```

## Adding a new app

1. `mkdir apps/<name>`
2. Copy a template into it (own `index.html`, `manifest.json`, `sw.js`)
3. Set manifest `scope` + `start_url` to `/apps/<name>/`
4. Flip its card on `home/index.html` from `.is-soon` to a real `<a href="/apps/<name>/">`
5. Add the URL to `sitemap.xml`
6. `npx wrangler deploy`
