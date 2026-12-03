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

1. Create an account with a merchant of record such as Dodo Payments (what
   BentoPDF uses) or Paddle, and complete verification. A merchant of record
   charges the sponsor, issues the invoice and handles sales tax/VAT/GST.
   - Your site needs the pages these providers ask for: `/sponsor/terms/`
     (terms and refund policy) and `/privacy/` already exist.
2. Create one **monthly subscription** product per row: "Top row" and
   "Second row", at the prices in `sponsors.json`.
3. Add three custom checkout fields: **Name to show**, **Link**, **Logo URL**
   (square SVG or PNG, at least 128 × 128).
4. Put each product's checkout link in `rows[].checkout`, set `contact` to the
   email sponsors should write to, run the build, and deploy.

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

## When a subscription is cancelled

Leave the logo up until the end of the paid month, then remove the entry and
its logo file, rebuild and deploy. A full row automatically shows "Fully booked"
with a waitlist button; an opening shows "Your logo here" again.

## Changing prices or rows

Edit `rows[]` (name, summary, slots, price). Give active sponsors at least 30
days' notice before a price change (promised in the terms).
