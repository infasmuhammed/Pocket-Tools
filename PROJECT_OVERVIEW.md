# Pocket Tools: Complete Project Context

Use this document as the starting context for a new ChatGPT or coding-agent conversation. It describes what Pocket Tools is, why it exists, how it works, what is currently implemented, and the important state of the repository.

## Paste-Ready Introduction

I am building **Pocket Tools**, a free, open-source family of private, offline-first browser tools at **https://pockettools.in**.

The core promise is:

- Free to use
- No account or login
- No uploads for supported tools
- No tracking cookies or external API calls (page visits are counted with cookie-free Cloudflare Web Analytics)
- Files, text, and calculations are processed locally in the browser
- Installable as separate Progressive Web Apps
- Works offline after the app has been loaded and cached
- Open source and self-hostable

The project currently has:

1. A main marketing and tool-directory website
2. Pocket Everyday, an installable PWA for files, PDFs, images, text, money, dates, and daily utilities
3. Pocket Dev, an installable PWA for code, data, colors, encoding, mobile development, and AI dataset helpers
   Pocket QA, an installable PWA for testers (`apps/qa`), was added on 23 December 2026
   Pocket Clean, an installable PWA that shows and removes hidden details in files (`apps/clean`), was added on 24 December 2026
   Pocket SEO, an installable PWA for link previews, structured data, slugs, robots.txt and sitemaps (`apps/seo`), was added on 27 December 2026
   Pocket Design, an installable PWA for icons, colors, shadows and text sizes (`apps/design`), was added on 27 December 2026
   Pocket Creator, an installable PWA for captions, hashtags, thumbnails, carousels, chapters and subtitles (`apps/creator`), was added on 27 December 2026
   Pocket Student, an installable PWA for grades, flashcards, study plans, exam timing, citations, reading aloud and printable paper (`apps/student`), was added on 27 December 2026
   Pocket Shop, an installable PWA for prices, sales tax, price tags, barcodes, signs, cash counts, restocking and chat links (`apps/shop`), was added on 27 December 2026
4. Individual SEO landing pages that deep-link into exact tools

This is a static, client-side project built with vanilla HTML, CSS, and JavaScript. There is no backend, database, authentication system, framework, bundler, or server-side file processing. It is deployed as static assets through Cloudflare Workers.

When helping with this project, preserve its privacy-first and offline-first nature. Read the current working tree before editing because it contains a large amount of uncommitted work that must not be reverted.

## What We Are Building

Pocket Tools is a focused alternative to common online utility websites that are crowded with ads, require accounts, send files to unknown servers, or stop working without an internet connection.

The product is designed to feel like a small toolkit people can keep in their pocket:

- Open the exact tool needed
- Complete the task quickly
- Keep sensitive files and text on the device
- Install only the focused app that is useful
- Continue using cached tools offline

Instead of putting every possible tool into one huge PWA, Pocket Tools is a **family of independent apps under one domain**. Each app has its own scope, manifest, service worker, assets, and cache. This keeps each PWA focused and reduces the chance that a change in one app breaks another.

## Why We Are Building It

The project exists to solve several recurring problems:

- People often need simple utilities but do not want to upload personal PDFs, IDs, receipts, images, code, JWTs, or datasets.
- Most utility websites are overloaded with advertising, popups, tracking, account walls, or paywalls.
- Many tools depend on a server even when the browser is capable of doing the work locally.
- Developers frequently need small formatting, encoding, color, and data helpers without opening a large application.
- Mobile users benefit from installable, responsive tools that continue working offline.

The differentiator is not only the number of tools. It is the combination of **privacy, offline use, focused UX, open source code, and no unnecessary server dependency**.

## Public Product Surfaces

### 1. Main Website

- Public URL: `https://pockettools.in/home/`
- Root `/` redirects to `/home/`
- Source: `home/`

The main website explains the project, links to the two live apps, lists available tools, shows planned future apps, answers trust questions, links to GitHub, and includes a support link.

Its public message is:

> Private tools for everyday work and developers. Free. Offline. Private. Open source.

The landing page has a dark, warm, glass-like visual style with pointer-light reflections on desktop, responsive layouts, reduced-motion handling, and links into the apps and individual tool pages.

### 2. Pocket Everyday

- Public URL: `https://pockettools.in/apps/everyday/`
- Source: `apps/everyday/`
- Independent installable PWA

Pocket Everyday is for daily tasks involving:

- Images and photos
- PDFs and documents
- Text
- Money and calculations
- Dates, time, and focus
- Security
- Groups, trips, and decisions
- General utilities

The current source registry contains **35 active Everyday tools**.

### 3. Pocket Dev

- Public URL: `https://pockettools.in/apps/dev/`
- Source: `apps/dev/`
- Independent installable PWA

Pocket Dev is for developers and technical workflows involving:

- Colors and UI
- Formatters
- Encoding and crypto helpers
- Data and time
- Mobile development
- AI and machine-learning datasets

The current source registry contains **27 active Developer tools**.

### 4. Individual Tool Landing Pages

- Public pattern: `https://pockettools.in/tools/<tool-slug>/`
- Source: `tools/`
- Shared stylesheet: `tools/tool-page.css`

These are static SEO-focused pages for individual tools. They explain what a tool does, how to use it, answer FAQs, contain structured data, and deep-link into the exact tool inside Pocket Everyday or Pocket Dev.

They do not implement the actual tool. The actual functionality lives inside the PWAs.

The working tree currently contains **63 tool landing pages**, plus the exact-search pages built from `scripts/search-pages.mjs`.

### 5. More Apps

All planned apps are live. The long-term model is to keep each future app separate, focused, installable, fast, and offline-friendly.

## Current Tool Catalog

### Pocket Everyday: 35 Current Source Tools

#### Photos

- **Image Compressor + Converter**: batch resize, compress, target-size optimization, and format conversion
- **Image Format Converter**: batch convert PNG, JPEG, WebP, and AVIF when supported
- **Bulk Photo Renamer**: rename photo batches and download them as a ZIP
- **Social Media Resizer**: prepare images for social posts, stories, and thumbnails
- **Aspect Ratio Cropper**: crop images to presets such as 1:1, 4:5, 16:9, or a custom ratio
- **Photo to PDF**: combine photos into one PDF
- **Image Color Picker**: pick HEX and RGB colors from an image
- **Text Watermark**: add configurable text watermarks to images
- **Black & White**: convert images with black-and-white presets
- **Receipt Enhancer**: clean blurry, faded, shadowed, or low-contrast receipts and export images or PDF
- **Signature to PNG**: draw or clean an uploaded signature and export a transparent PNG

#### Documents

- **Merge PDF**: combine and organize multiple PDFs with visual page previews and rotation
- **Split PDF**: visually select and extract PDF pages
- **Password Protect PDF**: add local PDF password protection
- **PDF Page Numberer**: add configurable page numbers
- **Rotate PDF**: preview and rotate pages by 90, 180, or 270 degrees
- **Remove PDF Password**: unlock a PDF when the current password is known
- **Document ID Masker**: mask ID numbers, passport details, signatures, QR codes, and other sensitive image details

#### Text

- **Word & Character Counter**: live word, character, reading-time, and speaking-time statistics
- **Case Converter & Text Cleaner**: change text case, clean text, and show live statistics

#### Money and Math

- **Bill Splitter**: split equally, by shares, by percentage, or by manual amounts
- **Trip Expense Tracker / Pocket Split**: store trip members and expenses, calculate balances, and create settlement summaries
- **Discount Calculator**: calculate final price and savings
- **EMI Calculator**: estimate monthly loan payments, total interest, and repayment
- **Percentage Change**: calculate increase or decrease between two values
- **Shopping List & Budget**: create shopping lists, estimate costs, and stay within a budget

#### Time

- **Pomodoro Timer**: configurable work, break, and long-break focus timer
- **Days Between Dates**: calculate date differences and share summaries
- **Timezone Matcher**: compare cities, time zones, and overlapping hours

#### Security

- **Password Generator**: create secure passwords and EFF-word-list passphrases

#### Fun and Groups

- **Challenge Generator**: generate offline group, travel, truth, dare, and mixed challenges
- **Team Generator**: split people into fair teams using multiple modes
- **Random Decision Maker**: wheel spin, random pick, finalists, shuffle, and elimination modes

#### Utilities

- **Unit Converter**: convert length, weight, temperature, time, data, and other measurements
- **QR Code Generator**: create QR codes for links, Wi-Fi, contacts, events, location, and other formats

### Pocket Dev: 27 Tools

#### Colors and UI

- **Image Color Extractor**: extract colors, OKLCH values, Display P3 values, and Tailwind-style palettes from local images
- **Gradient Generator**: visually build CSS gradients
- **HEX RGB HSL Converter**: convert colors between common formats
- **Contrast Checker**: evaluate WCAG contrast and readability
- **Palette Generator**: generate interface palettes from a seed color

#### Formatters

- **JSON Formatter**: validate, format, minify, and sort JSON
- **HTML Formatter**: pretty-print or minify HTML
- **CSS Minifier**: minify CSS locally
- **XML Formatter**: format compact XML
- **Markdown Preview**: safely preview Markdown
- **CSV JSON Converter**: convert CSV and JSON arrays

#### Encode and Crypto

- **Regex Tester**: test patterns, flags, matches, and capture groups in a worker with timeout handling
- **Base64 Encoder Decoder**: encode and decode UTF-8 text
- **URL Encoder Decoder**: encode, decode, and parse URLs
- **JWT Decoder**: decode JWT headers and payloads without verification
- **Hash Generator**: generate SHA hashes using Web Crypto

#### Data and Time

- **Timestamp Converter**: convert Unix, ISO, local, and UTC time
- **UUID Generator**: generate UUID v4 and short IDs
- **Lorem Ipsum Generator**: generate placeholder copy
- **Dummy JSON Generator**: create fake users, products, and events
- **Semver Compare**: compare semantic version numbers
- **Developer Case Converter**: convert names among camelCase, PascalCase, snake_case, kebab-case, and similar formats

#### Mobile

- **Mobile Density Converter**: convert dp, pt, px, and common density buckets
- **Flutter Color Helper**: generate Flutter, Android, and iOS color code
- **App Icon Sizes**: show PWA, iOS, Android, favicon, and store icon requirements

#### AI and ML

- **JSONL Validator**: validate JSON Lines datasets and common prompt or message shapes
- **Token Estimator**: estimate tokens, words, characters, context use, and page count

## Product and UX Principles

The product should continue to follow these principles:

- **Local-first processing**: do work in the browser whenever technically possible.
- **No surprise uploads**: do not send a user's file, text, code, token, or identifier to a server.
- **Focused workflows**: each tool should make one job clear and quick.
- **Mobile-friendly**: tools must be practical on phones as well as desktop.
- **Offline-friendly**: new tools and required assets should be included in the relevant service-worker cache.
- **Installable**: Pocket Everyday and Pocket Dev must remain separate PWAs.
- **Accessible**: preserve keyboard focus styles, labels, semantic controls, ARIA status areas, and reduced-motion support.
- **Transparent**: communicate what runs locally and where browser support may vary.
- **No unnecessary dependencies**: prefer browser APIs and existing local libraries.

## Current User Experience

Both apps share a broadly consistent interaction model:

- Responsive card-based home screen
- Hero explaining the app
- Search across tool names and descriptions
- Category filters
- Recently used tools saved locally
- Hash-based routes such as `#/tool/json-formatter`
- Back button that restores the home scroll position
- Light and dark themes with saved preference
- Theme transition animation when supported
- PWA install button using `beforeinstallprompt`
- Toast messages for success and errors
- Tool templates loaded only when needed
- Offline caching through service workers

Pocket Everyday tools generally have richer, standalone ES-module implementations. Many current templates also receive a generated "What is this tool?" and "How to use" section from the router.

Pocket Dev uses a consistent dashboard design with reusable panels, fields, output blocks, copy buttons, metrics, examples, and result cards.

## Technical Architecture

### Stack

- Vanilla HTML
- Vanilla CSS
- Vanilla JavaScript
- ES modules in Pocket Everyday
- Browser APIs
- Service workers
- Web App Manifests
- Cloudflare Workers static assets deployment

There is no:

- React, Vue, Svelte, Angular, or other frontend framework
- Build pipeline or bundler
- Backend API
- Database
- Authentication
- Server-side processing
- Tracking cookies, ad networks or user-level tracking (only cookie-free Cloudflare Web Analytics page counts)

### Repository Structure

```text
Pocket Tools/
├── home/                       Main marketing and directory website
├── apps/
│   ├── everyday/               Pocket Everyday PWA
│   │   ├── index.html
│   │   ├── manifest.json
│   │   ├── sw.js
│   │   ├── css/styles.css
│   │   ├── js/
│   │   │   ├── app.js
│   │   │   ├── router.js
│   │   │   ├── registry.js
│   │   │   ├── core/
│   │   │   └── tools/
│   │   ├── templates/
│   │   ├── lib/
│   │   └── assets/
│   └── dev/                    Pocket Dev PWA
│       ├── index.html
│       ├── manifest.json
│       ├── sw.js
│       ├── css/styles.css
│       ├── js/app.js           App shell: registry, routing, home, theme, install
│       ├── js/core.js          Shared helpers used by the shell and every tool
│       ├── js/tools/           One ES module per tool (lazy-loaded)
│       ├── js/regex-worker.js
│       ├── js/color-worker.js
│       ├── templates/
│       └── assets/
├── tools/                      Individual static SEO pages
├── shared/                     Reserved reusable shared assets/helpers
├── docs/ARCHITECTURE.md
├── scripts/test-color-converter.cjs
├── tests/                      Node tests (npm test)
├── sw.js                       Root shell service worker
├── _headers                    Cloudflare security and cache headers
├── _redirects                  Friendly redirects
├── sitemap.xml
├── robots.txt
├── wrangler.jsonc
└── package.json
```

The `shared/` folder is currently mostly a placeholder. Most working code remains self-contained inside each app.

### Pocket Everyday Architecture

Pocket Everyday is organized around a registry and router:

- `apps/everyday/js/registry.js` is the source of truth for current tool IDs, names, descriptions, categories, and icons.
- `apps/everyday/js/app.js` renders search, categories, recent tools, themes, installation, and the home grid.
- `apps/everyday/js/router.js` handles `#/tool/<id>` routes, validates tool IDs, loads templates, dynamically imports tool modules, and calls each module's `init()`.
- `apps/everyday/templates/<tool-id>.html` contains a tool's static interface.
- `apps/everyday/js/tools/<tool-id>.js` contains that tool's behavior.
- `apps/everyday/js/core/` provides UI, file, numeric validation, and lazy library loading helpers.

Tool IDs are whitelisted before template or module loading to prevent arbitrary path traversal.

### Site-wide pieces

- `shared/js/command-palette.js` + `shared/css/site.css`: the ⌘K / Ctrl+K (or `/`) tool search, only on the site home page (search box above the tools list) and on each app's home screen (icon in the Back button's slot, hidden while a tool is open). Tool pages, `/tools/` and `/sponsor/` don't load it. `site.css` also styles the all-tools page, support banner, sponsor slots and quotes.
- `tools/tools.json` and `tools/index.html` (the "All tools" page) are generated by `node scripts/build-tools-index.mjs` from both app registries. Re-run it after adding, renaming or removing a tool; `npm test` fails if they are stale. The same script writes each tool page's "Good to know" section and extra FAQs from `scripts/tool-page-extras.mjs`, between `tool-extras` marker comments, and rebuilds the page's FAQPage data from the questions shown on it.
- Exact-search pages (`tools/compress-image-to-50kb/`, `tools/jpg-to-pdf/` …) are generated by `node scripts/build-search-pages.mjs` from `scripts/search-pages.mjs`, which also adds a "Popular searches" block to each parent tool page. Their buttons open Pocket Everyday with link settings (`#/tool/<id>?name=value`): the router's `applyPresets` sets only controls marked `data-link-setting="<name>"`, and only to values they accept.
- `apps/everyday/js/core/currency.js`: shared currency for the money tools. Defaults to the visitor's currency from their browser language, with a picker that is remembered.
- `/sponsor/`, `/sponsor/terms/`, `/privacy/`: sponsor slots (monthly logo sponsorship, no donations), sponsorship terms and refund policy, and the site privacy policy. Sponsor rows, prices, Book buttons and contact links are generated from `sponsor/sponsors.json` by `node scripts/build-sponsors.mjs`; see `docs/SPONSORS.md`.
- `Dockerfile` + `docker/`: self-hosting image (nginx). See `docs/SELF-HOSTING.md`.

### Pocket Dev Architecture

Pocket Dev follows the same pattern as Pocket Everyday: a small shell plus one lazily loaded module per tool.

- `apps/dev/js/app.js` is the app shell: the tool registry (`TOOLS`), routing, home grid, recent tools, theme, install prompt and service worker registration.
- `apps/dev/js/core.js` holds the shared helpers (DOM, copy, color math, formatters, sanitizer, workers). Every file imports it as `./core.js?v=…` / `../core.js?v=…` with the same token; the URL must be identical everywhere or the browser loads a second, separate copy.
- `apps/dev/js/tools/<tool-id>.js` default-exports the tool's `init(root)` function. A tool route loads the template and the module together, then calls `init`.
- `apps/dev/templates/<tool-id>.html` contains each tool's static interface.
- `apps/dev/js/regex-worker.js` isolates regex execution and allows timeout handling.
- `apps/dev/js/color-worker.js` performs color extraction work away from the main UI thread.

HTML and Markdown previews go through one allowlist sanitizer, `sanitizePreviewHtml` in `core.js`. It returns a DocumentFragment built with `createElement`, so the cleaned output is never re-parsed from a string.

### Routing

The apps use hash routes:

```text
/apps/everyday/#/tool/merge-pdf
/apps/everyday/#/tool/pocket-split
/apps/dev/#/tool/json-formatter
/apps/dev/#/tool/contrast-checker
```

This allows one app shell to load many tools while retaining simple static hosting and offline navigation.

### Offline and PWA Model

There are three service-worker layers:

- Root `sw.js` for the landing shell and selected app routes
- `apps/everyday/sw.js` scoped to Pocket Everyday
- `apps/dev/sw.js` scoped to Pocket Dev

Each app has its own manifest and PWA scope, so the apps can be installed separately.

The app service workers:

- Precache the app shell, templates, scripts, assets, and required local libraries
- Use cached content for offline use
- Refresh cached content in the background
- Keep runtime caches bounded
- Provide an offline fallback page when required

When adding or removing a tool, the relevant service-worker precache list and cache version must be updated carefully.

### Browser APIs Used

The project uses browser capabilities rather than a server:

- Canvas for image processing, previews, cropping, masks, watermarks, signatures, gradients, and QR exports
- File, Blob, ArrayBuffer, FileReader, and object URLs for local file handling
- Clipboard APIs with fallbacks
- Web Share API where supported
- Web Crypto for hashes, random values, UUIDs, passwords, and local PDF password helpers
- Web Workers for regex and image-color processing
- Intl APIs for dates, time zones, and number formatting
- Local storage for preferences and selected stateful tools
- Session storage for route return position
- Service workers and Cache Storage for offline use
- WebAssembly through qpdf for PDF password protection and removal

### Local Libraries

Heavy libraries are stored locally and loaded only when needed:

- `pdf-lib` for creating and modifying PDFs
- `pdf.js` and its worker for reading and previewing PDFs
- `pdfjs/cmaps` and `pdfjs/standard_fonts` from the same PDF.js release, which PDF.js fetches only for PDFs that need them (many Chinese, Japanese and Korean fonts, and the standard 14 fonts when not embedded). Update them together with `pdf.min.mjs`.
- `qpdf` WebAssembly for PDF encryption and decryption
- `qrcode` for QR generation
- EFF large word list for passphrase generation

The browser is not expected to fetch these libraries from a CDN.

## Privacy and Security Model

The privacy promise is supported by the architecture, not only marketing copy:

- Tools process supported files locally in the browser.
- The apps do not contain a backend upload endpoint.
- Content Security Policy limits scripts, styles, images, workers, connections, forms, objects, and framing.
- `connect-src` allows only the site itself and the Cloudflare Web Analytics visit counter, so tool code can't call other external APIs.
- Cloudflare headers deny framing, reduce referrer leakage, and disable unnecessary device permissions.
- PDF files receive extension, MIME, size, and magic-byte validation.
- Tool routes use known IDs rather than arbitrary paths.
- User text is generally inserted with `textContent` or escaped before HTML use.
- Markdown preview and developer output handling are designed to avoid executing arbitrary pasted code.

Some tools require browser-specific capabilities. For example, HEIC decoding, clipboard image writes, sharing, AVIF export, and PWA install prompts vary across browsers.

## Local Data and Persistence

There is no server-side account or synchronization.

The apps may store:

- Theme choice
- Recently used tool IDs
- Home scroll return position
- Pomodoro settings and state
- Recent grocery lists
- Trip Expense Tracker state
- Team Generator state
- Challenge Generator state
- Some tool-specific preferences

Files are generally held in browser memory for the current session and downloaded back to the user after processing.

## SEO and Discoverability

The main website and individual tool pages include:

- Canonical URLs
- Meta descriptions and keywords
- Open Graph metadata
- Twitter card metadata
- JSON-LD for applications and FAQs
- `robots.txt`
- `sitemap.xml`
- Semantic headings and visible FAQs

Individual tool landing pages are intentionally lightweight and descriptive. They exist to help search engines and people discover an exact tool, then direct the user into the functional PWA route.

## Deployment and Development

### Deployment

The repository is deployed as a single Cloudflare Workers static-assets project:

```bash
npx wrangler deploy
```

Current Cloudflare configuration:

- Worker name: `pockettools`
- Assets directory: repository root
- Observability enabled
- Node.js compatibility flag enabled
- No custom Worker code or backend logic

### Local Development

Because this is a static project, it can be served with a basic local HTTP server. Use an HTTP origin rather than opening files directly so modules, service workers, and fetch-loaded templates work correctly.

Be careful during local testing: previously installed service workers can show an older cached app shell. A fresh origin, unregistered service workers, or cleared site data may be required to verify the current source.

### Tests

The current automated test command is:

```bash
npm test
```

It runs:

- `tests/money.test.mjs`: EMI, discount, percentage change, bill splitter and trip expense calculations (including that every split adds up to the bill exactly).
- `tests/app-structure.test.mjs`: every Dev tool has a module and template, all files import `core.js` by the same URL, service worker precache lists match the `?v=` versions the apps actually load, and no page allows inline scripts.
- `scripts/test-color-converter.cjs`: the color parser.

`package.json` uses `"type": "module"` so the tests can import the app's ES modules directly. PDF tools are not covered; they would need a browser test setup.

## Current Repository State

This section is especially important for a new coding chat.

- Git repository: `https://github.com/infasmuhammed/Pocket-Tools.git`
- Current branch: `main`
- Current HEAD: `f17ded8` (`Add initial implementation of Pocket Tools web app`)
- The working tree contains a very large amount of uncommitted work.
- At the time of this overview, 113 tracked files differ from HEAD and there are 11 untracked top-level status entries.
- The diff is roughly 29,000 added lines and 4,000 deleted lines.
- Do not reset, clean, checkout, or revert the working tree unless explicitly asked.
- Treat the current files on disk as the source of truth for ongoing work, not only the last Git commit.

The current source excluding vendored libraries and image assets is roughly 44,000 lines across the main website and apps.

## Important Current Inconsistencies

These should be understood before future changes:

### Tool Count Mismatch

The main site and deployed marketing copy currently say:

- 37 Pocket Everyday tools
- 27 Pocket Dev tools
- 64 tools total

The current working-tree registries contain:

- 35 Pocket Everyday tools
- 27 Pocket Dev tools
- 62 tools total

This happened because the current work removes five older Everyday tools:

- Extract PDF Text
- Whitespace Remover
- Duplicate Remover
- Reading Time
- Stopwatch

And adds three newer Everyday tools:

- Trip Expense Tracker / Pocket Split
- Challenge Generator
- Team Generator

So the Everyday source moved from 38 to 35, while some marketing and cached/deployed surfaces still say or show 37.

The desired final catalog and public number need to be decided and synchronized.

### Tool Landing Pages and Sitemap

The current `tools/` directory and sitemap still reflect part of the older catalog:

- A Stopwatch landing page still exists even though Stopwatch was removed from the current Everyday registry.
- Pocket Split, Challenge Generator, and Team Generator do not yet have dedicated `tools/<slug>/` landing-page directories.
- The home page links directly to Challenge Generator and Team Generator inside the app, but Pocket Split is not currently represented in the same directory section.
- The sitemap contains 63 URLs: the home page, two apps, and 60 individual tool pages.

The registry, home directory, landing pages, sitemap, service workers, and advertised counts should be synchronized as one task.

### Service-Worker Cache Drift

Some root-shell precache URLs use older query-string versions than the current app HTML files. Local browser verification also demonstrated that an older service worker can continue showing a previous Everyday catalog.

When changing app files:

- Run `npm run stamp`: it sets every `?v=` token and the service-worker versions from file contents (`scripts/stamp-versions.mjs`); `npm test` fails if you forget
- Verify on a clean origin or after clearing service workers and caches
- Test both online and offline behavior

### Documentation Drift

`docs/ARCHITECTURE.md` describes the intended architecture well, but parts are older than the current repository:

- It describes some shared CSS files that do not currently exist.
- It mentions planned QA and Design apps but not the full planned set shown on the current home page.
- It says Cloudflare uses SPA not-found handling, while the current `wrangler.jsonc` sets `not_found_handling` to `none`.

### Maintainability and Test Coverage

- `apps/everyday/css/styles.css` is currently over 11,000 lines.
- `apps/dev/css/styles.css` is currently over 3,600 lines.
- Version numbers (`?v=`) and service-worker versions are generated from file contents by `npm run stamp`.

This does not prevent the apps from working, but future work should avoid making these files harder to maintain without a clear reason.

## Verification Performed for This Overview

The following checks passed against the current working tree:

- `npm test`
- Application JavaScript syntax checks
- Every current Pocket Everyday registry entry has a matching template and JavaScript module
- Every Pocket Dev registry entry has a matching template
- Every current sitemap URL maps to an existing local page
- The main site, Everyday app, Dev app, and a representative individual tool page were inspected in a browser
- The public deployed home page currently markets 64 tools across the two live apps

## Rules for Future Work

When changing this project:

1. Read the current working tree and preserve existing uncommitted changes.
2. Keep processing local unless the user explicitly changes the product direction.
3. Do not introduce external APIs, trackers, CDNs, uploads, or accounts casually.
4. Keep Pocket Everyday and Pocket Dev independently installable.
5. Use the existing visual and interaction patterns.
6. Preserve mobile responsiveness, keyboard access, focus states, and reduced-motion support.
7. Validate files and handle browser capability differences clearly.
8. Add cleanup logic for tool event listeners, object URLs, workers, timers, and large in-memory data where needed.
9. Update all catalog surfaces together when adding or removing a tool.
10. Test with service workers and offline caches, not only a normal online reload.

## Checklist for Adding or Removing a Pocket Everyday Tool

Typically update:

- `apps/everyday/js/registry.js`
- `apps/everyday/templates/<tool-id>.html`
- `apps/everyday/js/tools/<tool-id>.js`
- `apps/everyday/sw.js`
- `home/index.html`
- `tools/<public-slug>/index.html`
- `sitemap.xml`
- Root `sw.js` if the tool is intentionally part of the shell precache
- Public tool counts and metadata

Then verify:

- Search and category filtering
- Exact hash route
- Back navigation and scroll restoration
- Light and dark themes
- Mobile layout
- Empty, error, and unsupported-browser states
- Offline loading
- Clean service-worker update behavior

## Checklist for Adding or Removing a Pocket Dev Tool

Typically update:

- Tool registry (`TOOLS`) in `apps/dev/js/app.js`
- `apps/dev/templates/<tool-id>.html`
- `apps/dev/js/tools/<tool-id>.js`, default-exporting `init(root)` and importing helpers from `../core.js?v=…` (same URL as the other tools)
- `apps/dev/sw.js` (precache the template and `js/tools/<tool-id>.js?v=0`)
- Run `npm run stamp`, then `npm test`
- `home/index.html`
- `tools/<public-slug>/index.html`
- `sitemap.xml`
- Public tool counts and metadata

Then perform the same navigation, responsive, accessibility, and offline checks.

## Suggested Opening Message for a New Chat

Paste this document, then add:

> Please read this full Pocket Tools project overview first. Treat the current working tree as the source of truth and do not revert existing changes. Preserve the privacy-first, local-only, offline PWA architecture. Before implementing my next task, inspect the relevant current files and explain any catalog, service-worker, SEO, or offline implications of the change.

Then describe the specific task you want the new chat to perform.
