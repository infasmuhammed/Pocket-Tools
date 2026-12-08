// worker/index.js: /api/sponsor-checkout opens a Dodo checkout session with
// sponsor fields, and falls back to the plain checkout link on any problem.
import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../worker/index.js';
import sponsors from '../sponsor/sponsors.json' with { type: 'json' };

const ASSETS = { fetch: async () => new Response('asset', { status: 200 }) };
const topCheckout = sponsors.rows.find((r) => r.id === 'top').checkout;
const call = (path, env = {}, method = 'GET') =>
  worker.fetch(new Request(`https://pockettools.in${path}`, { method }), { ASSETS, ...env });

function mockFetch(handler) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => { calls.push({ url, init }); return handler(url, init); };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('other paths are served from assets', async () => {
  const res = await call('/home/');
  assert.equal(await res.text(), 'asset');
});

test('unknown plan goes back to pricing', async () => {
  const res = await call('/api/sponsor-checkout?plan=nope', { DODO_API_KEY: 'k' });
  assert.equal(res.status, 302);
  assert.equal(res.headers.get('Location'), '/sponsor/#pricing');
});

test('without an API key it uses the plain checkout link', async () => {
  const res = await call('/api/sponsor-checkout?plan=top');
  assert.equal(res.headers.get('Location'), topCheckout);
});

test('HEAD never creates a session', async () => {
  const m = mockFetch(() => { throw new Error('should not be called'); });
  try {
    const res = await call('/api/sponsor-checkout?plan=top', { DODO_API_KEY: 'k' }, 'HEAD');
    assert.equal(res.headers.get('Location'), topCheckout);
    assert.equal(m.calls.length, 0);
  } finally { m.restore(); }
});

test('creates a session with sponsor fields and redirects to it', async () => {
  const m = mockFetch(() => Response.json({ session_id: 'cks_1', checkout_url: 'https://checkout.dodopayments.com/session/cks_1' }));
  try {
    const res = await call('/api/sponsor-checkout?plan=top', { DODO_API_KEY: 'secret' });
    assert.equal(res.status, 303);
    assert.equal(res.headers.get('Location'), 'https://checkout.dodopayments.com/session/cks_1');
    assert.equal(res.headers.get('Cache-Control'), 'no-store');
    const [{ url, init }] = m.calls;
    assert.equal(url, 'https://live.dodopayments.com/checkouts');
    assert.equal(init.headers.Authorization, 'Bearer secret');
    const body = JSON.parse(init.body);
    assert.deepEqual(body.product_cart, [{ product_id: /\/buy\/(pdt_\w+)/.exec(topCheckout)[1], quantity: 1 }]);
    assert.deepEqual(body.custom_fields.map((f) => f.key), ['company_name', 'company_url', 'logo_url']);
    assert.ok(body.custom_fields.every((f) => f.required));
    assert.equal(body.return_url, 'https://pockettools.in/sponsor/?booked=1');
  } finally { m.restore(); }
});

test('in-tool plans also ask where to show the logo', async () => {
  const m = mockFetch(() => Response.json({ session_id: 'cks_2', checkout_url: 'https://checkout.dodopayments.com/session/cks_2' }));
  try {
    await call('/api/sponsor-checkout?plan=app', { DODO_API_KEY: 'k' });
    await call('/api/sponsor-checkout?plan=tool', { DODO_API_KEY: 'k' });
    const [app, tool] = m.calls.map((c) => JSON.parse(c.init.body).custom_fields.at(-1));
    assert.equal(app.key, 'placement');
    assert.equal(app.field_type, 'dropdown');
    assert.deepEqual(app.options, ['Pocket Everyday', 'Pocket Dev']);
    assert.equal(tool.key, 'placement');
    assert.equal(tool.field_type, 'text');
  } finally { m.restore(); }
});

test('a Dodo error falls back to the plain checkout link', async () => {
  const m = mockFetch(() => new Response('bad', { status: 422 }));
  const log = console.error; console.error = () => {};
  try {
    const res = await call('/api/sponsor-checkout?plan=top', { DODO_API_KEY: 'k' });
    assert.equal(res.headers.get('Location'), topCheckout);
  } finally { m.restore(); console.error = log; }
});
