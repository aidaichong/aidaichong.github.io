import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm, stat } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { origin, validateMarket, updateHistory, dayOf, listPlans, keyOf, idOf } from '../scripts/market.mjs';
import { sync } from '../scripts/sync.mjs';
import { build } from '../scripts/build.mjs';
import { home } from '../scripts/views.mjs';

const market = JSON.parse(await readFile('data/market.json', 'utf8'));
const at = Date.parse(market.generatedAt);
const shifted = (ms) => ({ ...market, generatedAt: new Date(at + ms).toISOString() });
const day = 86400_000;

test('validate v1 only, reject unexpected private fields and malformed or incomplete markets', () => {
  assert.equal(validateMarket(market), market);
  for (const mutate of [
    (m) => {
      m.schemaVersion = 2;
    },
    (m) => {
      m.products.pop();
    },
    (m) => {
      m.offerCount++;
    },
    (m, p) => {
      p.planKey = '../leak';
    },
    (m, p) => {
      p.medianCny = 0;
    },
    (m, p) => {
      p.regions[0].vendorId = 'secret';
    },
    (m, p) => {
      p.planId = 123;
    },
    (m, p) => {
      p.fulfillments[0].offerCount++;
    },
    (m, p) => {
      p.regions[0].name = '<script>';
    },
  ]) {
    const copy = structuredClone(market);
    mutate(copy, copy.products[0].plans[0]);
    assert.throws(() => validateMarket(copy));
  }
});

test('keep one sample per Beijing day, never backfill gaps, reject rollbacks and prune after 90 calendar days', () => {
  assert.equal(dayOf('2026-09-03T16:00:00.000Z'), '2026-09-04');
  const first = updateHistory(shifted(-90 * day));
  const prior = updateHistory(shifted(-2 * day), first);
  const current = updateHistory(market, prior);
  assert.equal(current.length, 2);
  assert.equal(current[0].generatedAt, shifted(-2 * day).generatedAt);
  assert.equal(updateHistory(shifted(1000), current).length, 2);
  assert.throws(() => updateHistory(shifted(-day), current));
  assert.throws(() => updateHistory(market, [{ ...current[0], private: true }]));
  const plans = listPlans(market);
  assert.doesNotMatch(home(market, plans, updateHistory(market)), /class="spark /);
  const past = updateHistory(shifted(-day));
  past[0].medians[keyOf(plans[0])] *= 2;
  assert.match(home(market, plans, updateHistory(market, past)), /-50\.0%/);
});

test('only the two fixed export endpoints receive the same key; first does not discard valid history', async () => {
  const calls = [];
  const request = async (url, { headers, redirect }) => {
    calls.push([url, headers, redirect]);
    if (url.endsWith('/recharge-offers')) return new Response(null, { status: 503 });
    return Response.json(url.startsWith(origin) ? updateHistory(shifted(-day)) : market);
  };
  const input = await sync({ token: 'test-token', first: true, now: at, request });
  assert.equal(input.history.length, 2);
  const auth = { Authorization: 'Bearer test-token', Accept: 'application/json' };
  assert.deepEqual(calls, [
    ['https://www.hvoyai.com/api/exports/v1/recharge-market', auth, 'error'],
    [`${origin}/history.json`, { 'Cache-Control': 'no-cache' }, 'error'],
    ['https://www.hvoyai.com/api/exports/v1/recharge-offers', auth, 'error'],
  ]);
});

test('missing credential, old snapshot, malformed history and HTTP failures stop publication', async () => {
  const options = {
    token: 'testing',
    now: at,
    request: async (url) =>
      url.endsWith('/recharge-market') ? Response.json(market) : new Response(null, { status: 404 }),
  };
  assert.equal((await sync({ ...options, first: true })).history.length, 1);
  await assert.rejects(sync(options));
  for (const token of [undefined, '', ' ', 'a,b', 'key\n']) {
    await assert.rejects(sync({ ...options, token }), /EXPORT_DATA_API_KEY/);
  }
  await assert.rejects(
    sync({ ...options, request: async () => Response.json({ ...market, planName: options.token }) }),
    /recharge-market 同步失败/,
  );
  await assert.rejects(sync({ ...options, now: at + day, first: true }));
  await assert.rejects(sync({ ...options, now: at - day, first: true }));
  await assert.rejects(
    sync({
      ...options,
      first: true,
      request: async () => {
        throw new Error('network failure');
      },
    }),
  );
});

test('every page, asset and deep link resolves; only daily aggregate history is published as JSON', async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'aidaichong-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  const n = await build({ market }, out);
  const plans = listPlans(market);
  // Five buying pages, seven comparison pairs + index, six regions + index and five guides.
  assert.equal(n, 4 + market.products.length + plans.length + 25);
  const files = await readdir(out, { recursive: true });
  assert.deepEqual(
    files.filter((f) => f.endsWith('.json')),
    ['history.json'],
  );
  const legacy = 'gemini/web-v1-ai-ultra-100/index.html';
  const redirect = await readFile(join(out, legacy), 'utf8');
  assert.match(redirect, /http-equiv="refresh" content="0;url=\/gemini\/ai-ultra-100\/"/);
  const analytics = 'https://hm.baidu.com/hm.js?4e5ec7fe4eede5a8e274d399cb034a1a';
  assert(!redirect.includes(analytics));
  const pages = files.filter((f) => f.endsWith('.html') && f !== legacy);
  assert.equal(pages.length, n);
  const sitemap = await readFile(join(out, 'sitemap.xml'), 'utf8');
  assert(!sitemap.includes('web-v1-ai-ultra-100'));
  const titles = new Set();
  for (const file of pages) {
    const path = '/' + file.replace(/index\.html$/, '');
    const html = await readFile(join(out, file), 'utf8');
    assert(html.includes(`rel="canonical" href="${origin}${path}"`));
    assert.equal(html.split(analytics).length - 1, 1, path);
    assert(html.includes(`location.origin === '${origin}'`));
    assert(sitemap.includes(`<loc>${origin}${path}</loc>`));
    assert.equal(html.match(/<h1[ >]/g)?.length, 1);
    const title = html.match(/<title>([^<]+)<\/title>/)[1];
    assert(!titles.has(title), title);
    titles.add(title);
    if (path.startsWith('/gemini/')) assert.match(title, /Gemini/);
    const schemas = [...html.matchAll(/<script type="application\/ld\+json">(.*?)<\/script>/gs)];
    assert(schemas.length > 0);
    for (const [, json] of schemas) assert.equal(JSON.parse(json)['@context'], 'https://schema.org');
    assert.doesNotMatch(
      html,
      /Authorization|Bearer |EXPORT_DATA_API_KEY|__recharge-redirect|vendorId|purchaseUrl|undefined|NaN/,
    );
    for (const [, url] of html.matchAll(/(?:src|href)="(\/[^"?]*)"/g)) {
      assert((await stat(join(out, url, url.endsWith('/') ? 'index.html' : ''))).isFile());
    }
  }
  for (const plan of plans) {
    const html = await readFile(join(out, idOf(plan), 'index.html'), 'utf8');
    assert(html.includes(`/official-plans/${plan.productKey}/recharge/?plan=${plan.planId}&amp;form=recharge`));
  }
});
