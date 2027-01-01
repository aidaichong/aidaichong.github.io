import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { join } from 'node:path';
import { tmpdir } from 'node:os';
import { build } from '../scripts/build.mjs';
import { keyOf, listPlans } from '../scripts/market.mjs';
import { parseOffers, offersFor, loadOffers } from '../scripts/offers.mjs';
import { floorLink, offerPanel, selectOffers } from '../assets/offers.js';

const market = JSON.parse(await readFile('data/market.json', 'utf8'));
const plan = listPlans(market)[0];
const now = Date.now();
const hour = 3600_000;
const iso = (hours) => new Date(now + hours * hour).toISOString();
function item(n, price = 102.25, fee = 0, shop = n, stockAt = -1, priceAt = -1) {
  return {
    publicOfferId: `of_test${n}`,
    publicVendorId: `vd_test${shop}`,
    vendorName: null,
    title: 'sample-not-for-output',
    regionCode: 'US',
    regionName: '美国',
    fulfillmentMode: 'payment_link',
    deliveryType: 'automatic',
    priceCny: price,
    feeCny: fee,
    finalPriceCny: fee === null ? null : Math.round((price + fee) * 100) / 100,
    finalPriceStatus: fee === null ? 'unknown' : 'confirmed',
    paymentMethod: fee === null ? null : 'card',
    paymentOptions: null,
    inStock: true,
    stockCheckedAt: iso(stockAt),
    stockValidUntil: iso(stockAt + 12),
    durationDays: null,
    warrantyDays: null,
    warrantyType: null,
    minQuantity: null,
    isFirstPurchaseOnly: null,
    supportsRenewal: null,
    firstSeenAt: null,
    priceChangedAt: null,
    priceCheckedAt: iso(priceAt),
    checkedAt: iso(priceAt),
  };
}
function sample(offers = [item(1)]) {
  return {
    schemaVersion: 1,
    generatedAt: iso(0),
    currency: 'CNY',
    products: market.products.map(({ productKey, plans }) => ({
      productKey,
      plans: plans.map(({ planKey, planName, planId }) => {
        const rows = productKey === plan.productKey && planKey === plan.planKey ? offers : [];
        return {
          planKey,
          planName,
          planId,
          offers: rows,
          inStockOfferCount: rows.length,
          inStockVendorCount: new Set(rows.map((r) => r.publicVendorId)).size,
        };
      }),
    })),
  };
}
const snapshot = (items) => offersFor(parseOffers(sample(items), market, now), plan, now);
const group = (data) =>
  data.products.find((p) => p.productKey === plan.productKey).plans.find((p) => p.planKey === plan.planKey);

test('use only the independent secret on the fixed endpoint; redact failures and reject reflected keys', async (t) => {
  const token = 'synthetic-token';
  const env = { RECHARGE_OFFERS_API_KEY: token };
  const warn = t.mock.method(console, 'warn', () => {});
  const response = (body, status = 200, type = 'application/json; charset=utf-8') =>
    new Response(body, { status, headers: { 'content-type': type } });
  const read = t.mock.fn(async (url, opts) => {
    assert.equal(url, 'https://www.hvoyai.com/api/exports/v1/recharge-offers');
    assert.equal(opts.redirect, 'error');
    assert.deepEqual(opts.headers, { Authorization: `Bearer ${token}`, Accept: 'application/json' });
    return response(JSON.stringify(sample()));
  });
  for (const invalid of [
    {},
    { RECHARGE_OFFERS_API_KEY: ' ' },
    { ...env, EXPORT_DATA_API_KEY: token },
    { ...env, RECHARGE_MARKET_API_KEY: token },
  ]) {
    assert.equal(await loadOffers(market, invalid, read), undefined);
  }
  assert.equal(read.mock.callCount(), 0);
  assert.ok(await loadOffers(market, env, read));
  for (const fail of [
    () => response(token, 401),
    () => response('secret-body', 503),
    () => response(JSON.stringify(sample()), 200, 'text/html'),
    () => response('{secret-body'),
    () => response(JSON.stringify(sample([{ ...item(1), title: token }]))),
    () => {
      throw Error(token);
    },
  ]) {
    assert.equal(await loadOffers(market, env, fail), undefined);
  }
  assert.doesNotMatch(JSON.stringify(warn.mock.calls.map((c) => c.arguments)), /synthetic-token|secret-body/);
});

test('validate money in cents, null fees, stock consistency, uniqueness and public fields', () => {
  assert.equal(snapshot([item(1, 9.99, 0.02)]).items[0].fee, 2);
  for (const invalid of [
    { feeCny: null },
    { finalPriceCny: 102.26 },
    { priceCny: 1.001 },
    { feeCny: -1 },
    { finalPriceStatus: 'unknown' },
    { paymentMethod: 'url' },
    { vendorName: 'private' },
    { purchaseUrl: 'private' },
    { inStock: false },
    { stockValidUntil: iso(12) },
    { regionName: '<script>' },
    { isFirstPurchaseOnly: true },
    { durationDays: 1 },
    { checkedAt: iso(0) },
    { stockCheckedAt: iso(-12), stockValidUntil: iso(0) },
  ]) {
    assert.throws(() => snapshot([{ ...item(1), ...invalid }]));
  }
  assert.throws(() => snapshot([item(1), item(1)]));
  assert.throws(() => snapshot([]));
  for (const field of ['inStockVendorCount', 'inStockOfferCount']) {
    const input = sample();
    group(input)[field]++;
    assert.throws(() => parseOffers(input, market, now));
  }
});

test('match by raw plan key and string id independently of market time; enforce snapshot age again at build', () => {
  const data = sample();
  assert.notEqual(data.generatedAt, market.generatedAt);
  const full = parseOffers(data, market, now);
  assert.equal(offersFor(full, listPlans(market)[1], now).items.length, 0);
  assert.equal(offersFor(full, plan, now + 8 * hour), undefined);
  assert.throws(() => parseOffers(data, market, now + 8 * hour));
  assert.throws(() => parseOffers(data, market, now - 300001));
  assert.ok(parseOffers(data, market, now - 300000));
  for (const id of [Number(plan.planId), '9876543210']) {
    group(data).planId = id;
    const partial = parseOffers(data, market, now);
    assert.equal(partial.groups[keyOf(plan)], undefined);
    assert.ok(partial.groups[keyOf(listPlans(market)[1])]);
  }
});

test('full filtered catalog determines totals before pagination, with separate merchant median and unknown group', () => {
  const special = {
    ...item(4, 103, 2, 1),
    regionCode: 'JP',
    regionName: '日本',
    warrantyDays: 7,
    supportsRenewal: true,
  };
  const { items } = snapshot([item(1, 1, null), item(2, 100, 0, 1), item(3, 200), special]);
  const result = selectOffers(items, now);
  assert.deepEqual(
    result.live.map((x) => x.price),
    [10000, 10300, 20000, 100],
  );
  assert.deepEqual([result.shops, result.confirmed, result.low, result.median], [2, 3, 10000, 15000]);
  assert.equal(selectOffers(items, now, { unique: true }).live.length, 2);
  assert.equal(selectOffers(items, now, { confirmed: true }).live.length, 3);
  assert.equal(selectOffers(items, now, { free: true }).live.length, 2);
  assert.equal(selectOffers(items, now, { mode: '卡密兑换' }).live.length, 0);
  assert.equal(
    selectOffers(items, now, { unique: true, region: '日本', delivery: '自动发货', renewal: true, warranty: true }).low,
    10500,
  );
  const unknown = snapshot([item(1, 2, null)]);
  assert.equal(floorLink(unknown, '/'), '');
  assert.match(offerPanel(unknown, ''), /标价 ¥2.00 · 手续费未知/);
  const all = offerPanel(snapshot(Array.from({ length: 25 }, (_, i) => item(i))), '');
  assert.match(all, /25 件有货/);
  assert.equal(all.match(/<li>/g).length, 12);
});

test('stock crosses 6/12/24 hours independently of price expiry, including cached minimum and duplicate merchants', () => {
  const s = snapshot([item(1, 10, 0, 1, -1, -23), item(2, 20, 0, 1), item(3, 30, 0, 3, -8)]);
  assert.match(offerPanel(s, ''), /最近核验有货/);
  assert.doesNotMatch(offerPanel({ ...s, now: now + 5 * hour }, ''), /最近核验有货/);
  assert.match(offerPanel({ ...s, now: now + 5 * hour }, ''), /有货记录/);
  const first = selectOffers(s.items, now + hour, { unique: true });
  assert.equal(first.low, 2000);
  assert.equal(first.live[0].price, 2000);
  assert.equal(selectOffers(s.items, now + 4 * hour).pending.length, 1);
  assert.equal(selectOffers(s.items, now + 11 * hour).shops, 0);
  assert.equal(selectOffers(s.items, now + 11 * hour).pending.length, 3);
  assert.equal(selectOffers(s.items, now + 23 * hour).pending.length, 0);
  assert.match(floorLink(s, '/'), /到手 ¥10.00/);
  assert.match(floorLink({ ...s, now: now + hour }, '/'), /到手 ¥20.00/);
  assert.equal(floorLink({ ...s, now: now + 11 * hour }, '/'), '');
});

test('publish only the display fields, escape labels, preserve market and history on failure', async (t) => {
  const dir = await mkdtemp(join(tmpdir(), 'offer-site-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const html = (path) => readFile(join(dir, path), 'utf8');
  const offers = parseOffers(sample([item(1)]), market, now);
  offers.groups[keyOf(plan)].items[0].region = '</script><script>bad()</script>';
  await build({ market, offers }, dir);
  const detail = await html('chatgpt/plus-monthly/index.html');
  assert.match(detail, /有货商品与到手价/);
  assert.match(detail, /到手 ¥102.25/);
  assert.match(detail, /&lt;script&gt;bad/);
  assert.doesNotMatch(
    detail,
    /of_test|vd_test|<script>bad|sample-not-for-output|publicOfferId|publicVendorId|recharge-offers|RECHARGE_OFFERS_API_KEY/,
  );
  assert.match(await html('index.html'), /plus-monthly\/#offers/);
  assert.deepEqual(
    (await readdir(dir, { recursive: true })).filter((f) => f.endsWith('.json')),
    ['history.json'],
  );
  const history = await html('history.json');
  await build({ market }, dir);
  assert.equal(await html('history.json'), history);
  assert.doesNotMatch(await html('chatgpt/plus-monthly/index.html'), /有货商品与到手价|offers.js/);
});
