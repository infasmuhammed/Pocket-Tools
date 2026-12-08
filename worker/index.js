// pockettools.in Worker. Everything is a static file served from the assets
// binding, except /api/sponsor-checkout, which only runs because of
// "run_worker_first": ["/api/*"] in wrangler.jsonc.
//
// GET /api/sponsor-checkout?plan=<id>
//   Creates a Dodo Payments checkout session for that sponsor plan, with fields
//   for the company name, website and logo URL, then redirects to it.
//   If the DODO_API_KEY secret is missing or Dodo returns an error, it falls back
//   to the plan's plain checkout link, so booking never breaks.
import sponsors from '../sponsor/sponsors.json' with { type: 'json' };

const DODO_API = 'https://live.dodopayments.com';
const RETURN_URL = 'https://pockettools.in/sponsor/?booked=1';

const PLANS = new Map([
  ...sponsors.rows.map((row) => [row.id, { checkout: row.checkout, name: row.name, inTool: false }]),
  ...sponsors.inTool.packages.map((p) => [p.id, { checkout: p.checkout, name: p.name, inTool: true }]),
].filter(([, plan]) => plan.checkout));

function productId(checkout) {
  const match = /\/buy\/(pdt_[A-Za-z0-9]+)/.exec(checkout);
  return match ? match[1] : null;
}

function customFields(planId, plan) {
  const fields = [
    { key: 'company_name', label: 'Company or product name to show', field_type: 'text', required: true, placeholder: 'Acme Invoices' },
    { key: 'company_url', label: 'Website link', field_type: 'url', required: true, placeholder: 'https://acme.example' },
    { key: 'logo_url', label: 'Logo URL (square SVG or PNG, at least 128 x 128)', field_type: 'url', required: true, placeholder: 'https://acme.example/logo.svg' },
  ];
  if (planId === 'app') {
    fields.push({ key: 'placement', label: 'Which app?', field_type: 'dropdown', required: true, options: ['Pocket Everyday', 'Pocket Dev'] });
  } else if (planId === 'category') {
    fields.push({ key: 'placement', label: 'Which category? (e.g. PDF tools, developer formatters)', field_type: 'text', required: true });
  } else if (plan.inTool) {
    fields.push({ key: 'placement', label: 'Which tool? (e.g. Merge PDF, JSON Formatter)', field_type: 'text', required: true });
  }
  return fields;
}

function redirect(location, status = 302) {
  return new Response(null, {
    status,
    headers: { Location: location, 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex' },
  });
}

async function sponsorCheckout(request, url, env) {
  const planId = url.searchParams.get('plan') || '';
  const plan = PLANS.get(planId);
  if (!plan) return redirect('/sponsor/#pricing');

  // HEAD requests and link previews shouldn't open real checkout sessions.
  if (request.method !== 'GET') return redirect(plan.checkout);

  const id = productId(plan.checkout);
  if (!env.DODO_API_KEY || !id) return redirect(plan.checkout);

  try {
    const response = await fetch(`${env.DODO_API_BASE || DODO_API}/checkouts`, {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.DODO_API_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        product_cart: [{ product_id: id, quantity: 1 }],
        custom_fields: customFields(planId, plan),
        return_url: RETURN_URL,
        metadata: { plan: planId },
      }),
    });
    if (!response.ok) {
      console.error(`Dodo checkout session failed: HTTP ${response.status} ${(await response.text()).slice(0, 300)}`);
      return redirect(plan.checkout);
    }
    const session = await response.json();
    if (!session.checkout_url || !/^https:\/\//.test(session.checkout_url)) return redirect(plan.checkout);
    return redirect(session.checkout_url, 303);
  } catch (err) {
    console.error(`Dodo checkout session error: ${err && err.message}`);
    return redirect(plan.checkout);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/api/sponsor-checkout') return sponsorCheckout(request, url, env);
    return env.ASSETS.fetch(request);
  },
};
