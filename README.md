<p align="center">
  <a href="https://pockettools.in"><img src="og-image.png" alt="Pocket Tools: free, private browser tools for everyday work and developers" width="720"></a>
</p>

<p align="center">
  <a href="https://pockettools.in"><strong>pockettools.in</strong></a> ·
  <a href="https://pockettools.in/tools/">All 61 tools</a> ·
  <a href="docs/SELF-HOSTING.md">Self-host</a> ·
  <a href="https://pockettools.in/sponsor/">Sponsor</a>
</p>

# Pocket Tools

Free browser tools that run entirely on your device. Your files are never
uploaded: PDFs, photos and text are processed by your browser, and the apps keep
working offline once installed. No sign-up, no ad networks, no tracking.

Two installable apps (PWAs):

### [Pocket Everyday](https://pockettools.in/apps/everyday/): 34 tools

| | |
|---|---|
| **Photos** | Image Compressor, Format Converter, Bulk Renamer, Social Media Resizer, Aspect Ratio Cropper, Photo → PDF, Color Picker, Text Watermark, Black & White, Receipt Enhancer, Signature to PNG |
| **Documents** | Merge PDF, Split PDF, Password Protect PDF, PDF Page Numberer, Rotate PDF, Remove PDF Password, Document ID Masker |
| **Text** | Word & Character Counter, Case Converter & Text Cleaner |
| **Money & Math** | Bill Splitter, Trip Expense Tracker, Discount Calculator, Loan / EMI Calculator, Percentage Change, Shopping List & Budget |
| **Time & more** | Pomodoro Timer, Days Between Dates, Timezone Matcher, Unit Converter, QR Code Generator, Team Generator, Random Decision Maker, Password Generator |

### [Pocket Dev](https://pockettools.in/apps/dev/): 27 tools

| | |
|---|---|
| **Formatters** | JSON, HTML, XML, CSS Minifier, Markdown Preview, CSV ⇄ JSON |
| **Encode & Crypto** | Regex Tester, Base64, URL Encoder, JWT Decoder, Hash Generator |
| **Colors & UI** | Image Color Extractor, Gradient Generator, HEX/RGB/HSL Converter, Contrast Checker, Palette Generator |
| **Data & Time** | Timestamp Converter, UUID, Lorem Ipsum, Dummy JSON, Semver Compare, Developer Case Converter |
| **Mobile & AI** | Mobile Density Converter, Flutter Color Helper, App Icon Sizes, JSONL Validator, Token Estimator |

## Privacy

- Everything runs in the browser. There is no backend that receives your files.
- No analytics, cookies or third-party scripts. A strict Content Security Policy
  allows scripts from pockettools.in only.
- Sponsors appear as clearly labelled logos served from pockettools.in, with no
  tracking. See the [privacy page](https://pockettools.in/privacy/).

## Run it locally

It's a static site with no build step. Serve the repository root with any
static server:

```bash
python3 -m http.server 8080
```

Then open http://localhost:8080/home/. Service workers (offline mode) work on
`localhost` and over HTTPS.

To self-host with Docker (nginx with the same headers and redirects as
production):

```bash
docker build -t pocket-tools .
docker run --rm -p 8080:8080 pocket-tools
```

More in [docs/SELF-HOSTING.md](docs/SELF-HOSTING.md).

## Development

```bash
npm install
npm test               # structure, version and unit tests
npm run test:browser   # opens every page and tool in Chromium
npm run test:a11y      # accessibility audit (axe), light and dark
npm run test:tools     # every tool end to end with real files, plus offline
npm run test:layout    # every page and tool at 13 widths (320-1920px): no overflow or overlap
npm run stamp          # regenerate ?v= tokens, service worker versions and generated pages
```

- **After changing any file, run `npm run stamp`.** Cache-busting tokens and
  service worker versions are content hashes (`scripts/stamp-versions.mjs`);
  `npm test` fails if they're stale.
- `npm run test:browser` needs Playwright's Chromium
  (`npx playwright install chromium`) or a local Google Chrome.
- Layout: `home/` (site), `apps/everyday/` and `apps/dev/` (the two PWAs),
  `tools/` (one landing page per tool), `shared/` (UI, search, sponsor and
  report scripts), `sponsor/` and `privacy/`.
- Deeper docs: [architecture](docs/ARCHITECTURE.md), [UI system](docs/UI.md),
  [sponsor slots](docs/SPONSORS.md).

`main` deploys to pockettools.in automatically (Cloudflare Workers static
assets). CI runs the tests, the browser smoke test and a Docker build on every
pull request.

## Contributing

Bug reports and ideas are welcome: use **Report a problem** at the bottom of any
tool, or [open an issue](https://github.com/infasmuhammed/Pocket-Tools/issues).
Please don't attach private files; a made-up example is enough.

Pull requests: keep tools working offline and on-device, add no third-party
scripts or trackers, and run `npm run stamp && npm test` before pushing.

## License

[MIT](LICENSE). Bundled libraries keep their own licenses; see
[THIRD_PARTY_NOTICES.md](THIRD_PARTY_NOTICES.md). The names "Pocket Tools",
"Pocket Everyday", "Pocket Dev" and their logos aren't covered by the MIT license.
