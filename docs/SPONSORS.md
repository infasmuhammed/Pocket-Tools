# Sponsor slots

Companies pay a monthly fee to show their logo, name and link in the
"Sponsored" rows on the pockettools.in home page. No ad networks, no tracking:
logos are images served from pockettools.in with a `rel="sponsored"` link.

Everything comes from one file, `sponsor/sponsors.json`. After editing it, run:

```bash
node scripts/build-sponsors.mjs
```

That updates the home page rows, the prices and Book buttons on `/sponsor/`, and
the contact links on `/sponsor/`, `/sponsor/terms/` and `/privacy/`. `npm test`
fails if you forget to run it. Then commit and merge: Cloudflare deploys `main`.

## One-time setup (payment provider)

Payments go through Dodo Payments (merchant of record: it charges the sponsor,
issues the invoice and handles sales tax/VAT/GST).

1. In Dodo (live mode), one **monthly subscription** product per plan, at the
   prices in `sponsors.json`. Done: see the `checkout` links.
2. Each plan's `checkout` is its plain Dodo link
   (`https://checkout.dodopayments.com/buy/pdt_...`).
3. The Book buttons on `/sponsor/` go to `/api/sponsor-checkout?plan=<id>`
   (`worker/index.js`). It creates a Dodo checkout session that also asks for
   the **company name**, **website link** and **logo URL**, plus the app,
   category or tool for in-tool plans, then returns the buyer to
   `/sponsor/?booked=1`.
4. That needs a Dodo API key as a Worker secret named `DODO_API_KEY`:
   create the key in Dodo under **Developer → API keys** (live mode), then add it in
   Cloudflare under **Workers & Pages → pockettools → Settings → Variables and
   Secrets → Add → Secret**. Without it (or if Dodo errors) the button falls
   back to the plain link, which works but doesn't ask for the sponsor fields.
5. The sponsor's answers are on the payment/subscription in Dodo
   (`custom_field_responses`), with their email.

Until a row has a checkout link, its button says "Ask to book" and goes to the
contact address (or a GitHub issue if `contact` is empty).

## When someone books

1. Check the sponsor against `/sponsor/terms/` (no gambling, adult content,
   crypto trading, malware, misleading products). If you decline, refund in full.
2. Download their logo into `sponsor/logos/` (we host it ourselves so visitors'
   browsers never contact another site). Keep it square, ideally SVG.
3. Add an entry to `sponsors`:

   ```json
   {
     "name": "Acme Invoices",
     "url": "https://acme.example/?utm_source=pockettools",
     "logo": "/sponsor/logos/acme.svg",
     "row": "top",
     "since": "2026-12"
   }
   ```

4. Run `node scripts/build-sponsors.mjs`, commit, merge. Aim to be live within
   two working days (the promise on `/sponsor/`).

The build refuses bad data: unknown row, a row over capacity, a non-https link,
or a logo file that doesn't exist.

## In-tool sponsors (premium)

A slim "Sponsored" line under the tool's title in Pocket Everyday and Pocket Dev
(`shared/js/tool-sponsors.js`). At most **3 sponsors in any one tool**.

| Package | Shown in | Limit | Price (`inTool.packages`) |
|---|---|---|---|
| `app` | every tool of one app | 1 per app | $449/month |
| `category` | every tool in one category | 2 per category | $199/month |
| `tool` | one tool | while the tool has room | $79/month |

Add active ones to `toolSponsors`:

```json
{ "name": "Acme PDF", "url": "https://acme.example/", "logo": "/sponsor/logos/acme.svg",
  "package": "category", "app": "everyday", "category": "documents" }
```

- `category` is the category id from `tools/tools.json` (e.g. `documents`,
  `photos`, `format`, `encode`); `tool` is a tool id (e.g. `merge-pdf`).
- The build writes `apps/everyday/sponsors.json` and `apps/dev/sponsors.json`
  and refuses anything over a limit (a 2nd app-wide sponsor, a 3rd in a
  category, a 4th in any tool).
- Order in the line: app-wide, then category, then single tool.
- The apps cache this file: visitors see changes the next time they open the
  app online.

### Placeholders (open spots)

While a tool has fewer than 3 sponsors, its line shows a quiet dashed
"Your logo here" chip (or "+ Your logo" after real sponsors) linking to
`/sponsor/?app=…&tool=…#in-tool`. That page names the tool and highlights the
single-tool and category packages (`sponsor/sponsor-page.js`). Visitors can
hide the chip with its ×; that's remembered in their browser
(`localStorage`, key `pt-sponsor-placeholder-hidden`). Real sponsor logos can't
be hidden.

Each app's home screen shows a "Sponsor Pocket Everyday/Dev" card under the
tool grid while that app's app-wide slot is open (`appWideOpen` in the
generated file). It disappears once an `app` package sponsor is added.

## When a subscription is cancelled

Leave the logo up until the end of the paid month, then remove the entry and
its logo file, rebuild and deploy. A full row automatically shows "Fully booked"
with a waitlist button; an opening shows "Your logo here" again.

## Changing prices or rows

Edit `rows[]` (name, summary, slots, price). Give active sponsors at least 30
days' notice before a price change (promised in the terms).
