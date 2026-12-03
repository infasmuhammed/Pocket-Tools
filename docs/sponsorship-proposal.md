# Proposal: sponsor logos on tool pages

Status: **home page rows built** (see `docs/SPONSORS.md`). Slots on tool pages are still for discussion.

The home page now has a "Sponsored" strip with placeholder slots that link to
`/sponsor/`. This proposal is about the next step you raised: showing sponsor
logos near the top of every tool, both on the public tool pages
(`/tools/<tool>/`) and inside the apps.

## Constraints we should keep

- **No tracking.** Logos are static images served from pockettools.in with a
  plain link (`rel="sponsored noopener"`). No pixels, no third-party scripts, no
  cookies. The CSP already blocks anything else.
- **Never in the way.** A tool must still be usable at a glance. The logo row
  should be small and below the tool's title, not between the user and the
  file picker.
- **Works offline.** Inside the apps, logos must be precached or simply hidden
  when offline. No broken images.
- **Clearly labelled** as "Sponsored".

## Options

| | Where | Pros | Cons |
|---|---|---|---|
| A | Public tool pages only (`/tools/<tool>/`), under the hero | Search traffic lands here; no change to the apps; easy to add to the generator later | Fewer views than inside the apps |
| B | A + inside each app, a small strip at the top of every tool | Most views | Takes space in a focused tool; needs offline handling and a way to update logos without a new app release |
| C | A + inside the apps only on the home grid, not inside tools | Visible but never in the way of a task | Fewer views than B |

Suggested starting point: **A**, then **C** once there is a first sponsor.

## Open questions

1. Which option (A, B or C)?
2. How many slots per page: one, or a row of up to three?
3. Same sponsors on every tool, or per category (e.g. PDF tools vs developer tools)?
4. Pricing and how sponsors pay (GitHub Sponsors tiers are the simplest, since
   they handle invoices and payment).
5. Who approves a sponsor, and what is off-limits (gambling, crypto,
   data brokers, VPNs with poor privacy records)?

## How it would be built (once decided)

- A `shared/sponsors.json` list (name, logo path, URL, placements, start/end month).
- The tools-page generator and the home page read it; empty list = slots show
  "Your logo here" linking to `/sponsor/`.
- Logo files in `shared/sponsors/`, SVG or PNG, max 40 px tall.
