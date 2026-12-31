import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { runInNewContext } from 'node:vm';
import { decision, planFaq } from '../scripts/decision.mjs';

const ph = { code: 'PH', name: '菲律宾', priceCny: 103.77, native: 'PHP 999', channel: 'App Store' };
const us = { code: 'US', name: '美国', priceCny: 134.2, native: 'USD 20', channel: '官网' };
const plan = {
  productKey: 'chatgpt',
  planKey: 'plus-monthly',
  planName: 'ChatGPT Plus',
  usPriceCny: 137,
  minCny: 108.9,
  p25Cny: 112.24,
  medianCny: 118.48,
  p75Cny: 123.36,
  vendorCount: 138,
  offerCount: 264,
  regions: [
    { code: '', name: '未标注', minCny: 108.9, medianCny: 118.22, p25Cny: 111, p75Cny: 124, vendorCount: 83 },
    { code: 'PH', name: '菲律宾', minCny: 108.91, medianCny: 119.44, p25Cny: 113.34, p75Cny: 124.54, vendorCount: 92 },
  ],
  fulfillments: [{ mode: 'session_token', vendorCount: 138, minCny: 108.9, medianCny: 118.48 }],
  official: {
    cheapest: ph,
    us,
    regions: [us, ph],
    generatedAt: '2026-12-30T22:00:00.000Z',
    url: 'https://aiplanmap.github.io/chatgpt/plus/',
  },
};

test('decision compares monthly prices, matching only the same region and using its median', () => {
  const copy = structuredClone(plan);
  const html = decision(plan);
  assert.deepEqual(plan, copy);
  assert.match(html, /中位价为 ¥118\.48，.*菲律宾.*高 ¥14\.71，.*美区.*低 ¥15\.72/);
  assert.match(html, /菲律宾 · App Store · PHP 999/);
  assert.match(html, /常见 ¥112\.24–¥123\.36 · 最低 ¥108\.90/);
  assert.match(html, /官方标价快照：2026-12-31/);
  assert.match(html, /<th scope="row">菲律宾<\/th>.*¥103\.77.*¥108\.91.*¥119\.44.*高 ¥15\.67.*92 家/);
  assert.match(html, /<th scope="row">未标注<\/th><td [^>]*>—<\/td>/);
  assert.match(html, /登录凭证可被用于访问账号/);
  assert.doesNotMatch(html, /¥137\.00|成本|真伪|NaN|undefined/);
});

test('visible source notes preserve channel tax, exchange dates and the catalog alias', () => {
  const cheapest = { ...ph, tax: '含税', fx: '2026-12-30' };
  const american = { ...us, tax: '未含税', fx: '2026-12-29' };
  const official = { ...plan.official, cheapest, us: american, url: 'https://aiplanmap.github.io/claude/ultra/' };
  const html = decision({
    ...plan,
    productKey: 'claude',
    planName: 'Claude Max 20x',
    planKey: 'max-20x-monthly',
    official,
  });
  const summary = html.split('</section>')[0];
  assert.match(summary, /href="https:\/\/aiplanmap.github.io\/claude\/ultra\/".*>AIPlanMap/);
  assert.match(summary, /菲律宾 App Store 含税 汇率日期 2026-12-30；美区 官网 未含税 汇率日期 2026-12-29/);
  assert.match(summary, /Claude Max 20x 在 AIPlanMap 标注为 Claude Ultra/);
  const gemini = decision({ ...plan, productKey: 'gemini', planName: 'Google AI Pro' });
  assert.match(gemini, /Gemini.*Google AI Pro/);
  assert.doesNotMatch(gemini, /Claude Ultra/);
});

test('missing coverage never invents a lowest official price or a US quote', () => {
  const fallback = { ...plan, official: undefined };
  assert.match(decision(fallback), /美区官方参考价.*低 ¥18\.52/);
  assert.doesNotMatch(decision(fallback) + planFaq(fallback), /最低官方|菲律宾官方|USD 20/);
  const noUS = { ...plan, usPriceCny: null, official: { cheapest: ph, us: null, regions: [ph] } };
  assert.match(decision(noUS), /最低官方标价/);
  assert.doesNotMatch(decision(noUS) + planFaq(noUS), /美区官方/);
  const none = { ...fallback, usPriceCny: null, p25Cny: 118.48, p75Cny: 118.48 };
  assert.match(decision(none), /暂无官方价格参考/);
  assert.doesNotMatch(decision(none) + planFaq(none), /price-ruler|美区|NaN|undefined|¥0\.00/);
  assert.equal(planFaq(none).match(/<details>/g).length, 3);
});

test('FAQPage mirrors visible questions and cannot terminate its own script', () => {
  const malicious = { ...ph, channel: '</script><script>bad()</script>', name: '甲&乙"' };
  const sample = { ...plan, official: { cheapest: malicious, regions: [malicious], url: 'javascript:bad()' } };
  const faq = planFaq(sample);
  const data = JSON.parse(faq.match(/<script type="application\/ld\+json">(.*)<\/script>/)[1]);
  assert.equal(data['@type'], 'FAQPage');
  assert.deepEqual(
    data.mainEntity.map((q) => q.name),
    Array.from(faq.matchAll(/<summary>(.*?)<\/summary>/g), (m) => m[1]),
  );
  assert.equal(data.mainEntity.length, 4);
  assert.match(faq, /&lt;\/script&gt;/);
  assert.doesNotMatch(decision(sample) + faq, /<script>bad|href="javascript:/);
});

const checker = await readFile(new URL('../assets/decision.js', import.meta.url), 'utf8');
test('checker uses the selected sample and exact cents, and clears stale results', () => {
  const events = {};
  const listen = (type, handler) => {
    events[type] = handler;
  };
  const output = {
    append(el) {
      this.textContent += el.textContent;
    },
  };
  const input = { validity: { valid: true }, valueAsNumber: 112.24, addEventListener: listen };
  const region = { value: '', selectedOptions: [{ dataset: {} }], addEventListener: listen };
  const form = {
    dataset: { low: '112.24', high: '123.36', count: '138', us: '134.2', floor: '103.77', country: '菲律宾' },
    addEventListener: listen,
    querySelector: (s) => (s === 'input' ? input : region),
    closest: () => ({ querySelector: () => output }),
  };
  runInNewContext(checker, { document: { querySelectorAll: () => [form], createElement: () => ({}) } });
  events.submit({ preventDefault() {} });
  assert.match(output.textContent, /138 家商家.*在常见区间内/);
  assert.match(output.textContent, /美区.*低 ¥21\.96（16\.4%）/);
  region.value = 'PH';
  region.selectedOptions = [
    { text: '菲律宾', dataset: { low: '113.34', high: '124.54', count: '92', official: '103.77' } },
  ];
  events.change();
  assert.match(output.textContent, /菲律宾 · 92 家商家.*低于常见区间/);
  assert.match(output.textContent, /菲律宾官方标价.*高 ¥8\.47/);
  input.valueAsNumber = 103.76;
  events.input();
  assert.match(output.textContent, /低 ¥0\.01.*\n?请核实：报价低于已收录最低官方标价/);
  input.valueAsNumber = 125;
  events.input();
  assert.match(output.textContent, /高于常见区间/);
  assert.doesNotMatch(output.textContent, /请核实/);
  input.validity.valid = false;
  events.input();
  assert.equal(output.textContent, '');
});
