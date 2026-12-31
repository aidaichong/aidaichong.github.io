import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import { explorePages, guideLinks, relatedComparisons } from '../scripts/explore.mjs';
import { idOf, keyOf, listPlans, updateHistory } from '../scripts/market.mjs';

const market = JSON.parse(await readFile(new URL('../data/market.json', import.meta.url), 'utf8'));
const ph = { code: 'PH', name: '菲律宾', priceCny: 103.77, native: 'PHP 999', channel: 'App Store' };
const us = { code: 'US', name: '美国', priceCny: 133.24, native: 'USD 20', channel: '官网' };
function pagesFor(plans, history = updateHistory(market)) {
  const pages = new Map();
  const titles = new Set();
  explorePages(market, plans, history, (path, title, description, html) => {
    assert(!pages.has(path), `重复路径 ${path}`);
    assert(!titles.has(title), `重复标题 ${title}`);
    assert(description);
    assert.equal(html.match(/<h1[ >]/g)?.length, 1, path);
    assert.doesNotMatch(html, /<main|<script|NaN|undefined|¥null|javascript:/i);
    titles.add(title);
    pages.set(path, html);
  });
  assert(!pages.has('/guides/'));
  const known = new Set([...pages.keys(), ...plans.map(idOf), '/guides/', '/methodology/', '/history/']);
  for (const html of [...pages.values(), guideLinks(), ...plans.map((p) => relatedComparisons(p, plans))]) {
    for (const [, href] of html.matchAll(/href="([^"]+)"/g)) assert(known.has(href), `无效链接 ${href}`);
  }
  return pages;
}

test('static comparisons use real plan keys, offer other combinations and compare only jointly observed days', () => {
  const plans = listPlans(market);
  const history = [
    { generatedAt: '2026-12-01T00:00:00.000Z', medians: { 'chatgpt/plus-monthly': 90 } },
    ...[100, 130].map((price, i) => ({
      generatedAt: `2026-12-0${i + 2}T00:00:00.000Z`,
      medians: { 'chatgpt/plus-monthly': price, 'claude/pro-monthly': 120 },
    })),
  ];
  const pages = pagesFor(plans, history);
  const recommendations = relatedComparisons(
    plans.find((p) => p.planKey === 'plus-monthly'),
    plans,
  );
  assert.equal(recommendations.match(/-vs-/g).length, 3);
  assert.match(
    relatedComparisons(
      plans.find((p) => p.productKey === 'grok-x'),
      plans,
    ),
    /href="\/compare\/"/,
  );
  const compare = pages.get('/compare/chatgpt-plus-vs-claude-pro/');
  assert.match(compare, /2 个共同记录日中，ChatGPT Plus 的代充中位价有 1 天低于 Claude Pro/);
  assert.match(compare, /切换套餐组合/);
  assert.match(compare, /href="\/compare\/chatgpt-go-vs-plus\/"/);
  assert.match(compare, /同地区代充中位价/);
  const ultra = plans.find((p) => p.planKey === 'web-v1-ai-ultra-100');
  const gemini = pages.get('/compare/gemini-pro-vs-ultra-100/');
  assert(gemini.includes(`href="${idOf(ultra)}"`));
  assert.match(gemini, /Gemini/);
  for (const { productKey } of market.products) assert(pages.has(`/${productKey}/cheapest/`));
  assert.equal([...pages.keys()].filter((path) => path.startsWith('/compare/') && path !== '/compare/').length, 7);
  const guides = [...pages.keys()].filter((path) => path.startsWith('/guides/'));
  assert.equal(guides.length, 5);
  for (const path of guides) assert(guideLinks().includes(`href="${path}"`));
});

test('distinguish overall and local medians; local references never leak into other regions', () => {
  const p = listPlans(market).find((p) => keyOf(p) === 'chatgpt/plus-monthly');
  p.medianCny = 118.48;
  p.regions.find((r) => r.code === 'PH').medianCny = 119.44;
  p.official = { cheapest: ph, us, regions: [us, ph], generatedAt: market.generatedAt };
  const pages = pagesFor([p]);
  const product = pages.get('/chatgpt/cheapest/');
  assert.match(product, /菲律宾 · PHP 999 · App Store/);
  assert.match(product, /高 ¥14\.71/);
  assert.match(product, /低 ¥14\.76/);
  const local = pages.get('/regions/ph/');
  assert.match(local, /高 ¥15\.67/);
  assert.doesNotMatch(local, /118\.48|133\.24/);
  assert.match(pages.get('/regions/eg/'), /暂无同区参考/);
  assert.doesNotMatch(pages.get('/regions/eg/'), /103\.77|133\.24/);
  assert(!pages.has('/regions/in/'));
  assert(!pages.has('/compare/chatgpt-plus-vs-claude-pro/'));
});

test('without official coverage fall back to the market US reference or omit the difference entirely', () => {
  const p = listPlans(market)[0];
  p.official = { us: null, regions: [] };
  p.usPriceCny = 123.45;
  p.medianCny = 123.45;
  p.regions = p.regions.filter((r) => !r.code);
  const fallback = pagesFor([p]);
  assert.match(fallback.get('/chatgpt/cheapest/'), /¥123\.45[\s\S]*持平/);
  assert.doesNotMatch(fallback.get('/chatgpt/cheapest/'), /<h3>官方低价区/);
  assert.match(fallback.get('/regions/'), /暂无符合条件/);
  p.usPriceCny = null;
  delete p.official;
  const missing = pagesFor([p]);
  assert.match(missing.get('/chatgpt/cheapest/'), /暂无官方参考/);
  assert.doesNotMatch(missing.get('/chatgpt/cheapest/'), /持平|比美区官方|¥0\.00/);
});

test('escape untrusted plan, region and official source text in static HTML', () => {
  const plans = listPlans(market);
  const p = plans[0];
  p.planName = 'A & B <script>alert(0)</script>';
  p.regions.find((r) => r.code === 'PH').name = '<script>region</script>';
  p.official = { url: 'javascript:bad', cheapest: { ...ph, channel: '"><script>bad</script>' }, regions: [] };
  const pages = pagesFor(plans);
  assert.match(pages.get('/chatgpt/cheapest/'), /A &amp; B &lt;script&gt;/);
  assert.match(pages.get('/chatgpt/cheapest/'), /&quot;&gt;&lt;script&gt;bad/);
  assert.match(pages.get('/regions/ph/'), /&lt;script&gt;region/);
});
