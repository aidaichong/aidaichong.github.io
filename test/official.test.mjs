import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { loadOfficial, parseCatalog } from '../scripts/official.mjs';
import { updateHistory, validateMarket } from '../scripts/market.mjs';
import { build } from '../scripts/build.mjs';

const market = JSON.parse(await readFile('data/market.json', 'utf8'));
const key = 'chatgpt/plus-monthly';
const date = '2026-12-20';
const quote = {
  date,
  fx: date,
  tax: '含税',
  channel: '官网',
  code: 'US',
  region: '美国',
  local: 'USD 20',
  price: 133.242,
};
const row = {
  brand: 'chatgpt',
  id: 'chatgpt-plus-monthly',
  path: '/chatgpt/plus/',
  quotes: [
    quote,
    { ...quote, code: 'PH', region: '菲律宾', local: 'PHP 1,100', price: 113.91 },
    { ...quote, code: 'PH', region: '菲律宾', channel: 'App Store', local: 'PHP 999', price: 103.771 },
  ],
};
const asset = (...plans) => `window.planMap=${JSON.stringify({ plans })};\n`;

test('read public CNY data only as JSON and match monthly IDs, channels, path and region', async () => {
  const catalog = await loadOfficial(market, async (url, options) => {
    assert.equal(url, 'https://aiplanmap.github.io/assets/catalog.js');
    assert.equal(options.redirect, 'error');
    assert(!options.headers);
    return new Response(asset(row));
  });
  assert.equal(catalog.size, 1);
  const ref = catalog.get(key);
  assert.equal(ref.regions.length, 2);
  assert.equal(ref.cheapest.channel, 'App Store');
  assert.equal(ref.cheapest.priceCny, 103.77);
  assert.equal(ref.us.priceCny, 133.24);
  assert.equal(ref.generatedAt, date);
  assert.throws(() => parseCatalog(`${asset(row)}alert('no')`, market));
  assert.equal((await loadOfficial(market, async () => new Response('', { status: 503 }))).size, 0);
});

test('stale, mixed, misidentified, duplicate and unsafe quotes never produce a floor', () => {
  for (const changes of [{ path: '/chatgpt/go/' }, { period: 'annual' }, { id: 'other' }, { brand: 'other' }])
    assert.equal(parseCatalog(asset({ ...row, ...changes }), market).size, 0);
  for (const changes of [
    { date: '2026-12-19' },
    { fx: '2026-12-22' },
    { price: -1 },
    { code: 'ZZZ' },
    { local: '<script>' },
    { channel: 'unknown' },
  ]) {
    const changed = structuredClone(row);
    Object.assign(changed.quotes[1], changes);
    assert.equal(parseCatalog(asset(changed), market).size, 0);
  }
  assert.equal(parseCatalog(asset(row, row), market).size, 0);
  assert.equal(parseCatalog(asset(row), { ...market, generatedAt: '2026-12-30T08:00:00.000Z' }).size, 0);
});

test('old day remains untouched, subsequent builds retain same-day official comparisons only on observed days', async (t) => {
  const out = await mkdtemp(join(tmpdir(), 'price-reference-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  const snapshot = (delta) => ({
    ...market,
    generatedAt: new Date(Date.parse(market.generatedAt) + delta * 86400_000).toISOString(),
  });
  const history = updateHistory(snapshot(-1));
  await build({ market, history }, out, parseCatalog(asset(row), market));
  validateMarket(market);
  const points = JSON.parse(await readFile(join(out, 'history.json'), 'utf8'));
  assert(!points[0].official);
  assert.deepEqual(points[1].official[key], { us: 133.24, floor: 103.77, date, code: 'PH' });
  const html = await readFile(join(out, key, 'index.html'), 'utf8');
  assert.match(html, /PH ¥103\.77/);
  assert.match(html, /比美区官方参考价低 ¥14\.76/);
  assert.match(html, /AIPlanMap/);
  assert.equal(updateHistory(snapshot(1), points)[1].official[key].floor, 103.77);
  assert.equal(updateHistory(market, points).length, 2);
  for (const changes of [{ us: 0 }, { code: '<>' }, { floor: 300 }, { date: '2027-01-01' }, { private: true }]) {
    const copy = structuredClone(points);
    Object.assign(copy[1].official[key], changes);
    assert.throws(() => updateHistory(snapshot(1), copy));
  }
});
