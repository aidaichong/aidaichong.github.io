import assert from 'node:assert/strict';

export const origin = 'https://aidaichong.github.io';
export const hvoy = 'https://www.hvoyai.com';
export const products = {
  chatgpt: { name: 'ChatGPT', plans: ['plus-monthly', 'go-monthly', 'pro-100', 'pro-200', 'pro-500'] },
  claude: { name: 'Claude', plans: ['pro-monthly', 'max-5x-monthly', 'max-20x-monthly'] },
  gemini: { name: 'Gemini', plans: ['ai-pro', 'web-v1-ai-ultra-100', 'ai-ultra'] },
  'grok-x': { name: 'Grok', plans: ['premium', 'super', 'ultra'] },
};
export const modes = {
  redeem_code: '卡密兑换',
  payment_link: '代付链接',
  session_token: '需登录凭证',
  account_id: '需账号 ID',
  account_password: '需账号密码',
  unknown: '商家未说明',
};
export const beijing = (iso) => new Date(Date.parse(iso) + 8 * 3600_000).toISOString().slice(0, 16).replace('T', ' ');
export const dayOf = (iso) => beijing(iso).slice(0, 10);
export const keyOf = (plan) => `${plan.productKey}/${plan.planKey}`;
export const idOf = (plan) =>
  keyOf(plan) === 'gemini/web-v1-ai-ultra-100' ? '/gemini/ai-ultra-100/' : `/${keyOf(plan)}/`;
export const quoteUrl = (plan) =>
  `${hvoy}/official-plans/${plan.productKey}/recharge/?plan=${plan.planId}&form=recharge`;

// Reject additional fields before persisting anything from the authenticated endpoint.
const counts = ['vendorCount', 'offerCount'];
const prices = ['minCny', 'p25Cny', 'medianCny', 'p75Cny', 'maxCny'];
const stats = [...counts, ...prices];
const validPrice = (v) => Number.isFinite(v) && v > 0 && v < 1e8;
function shape(row, fields) {
  assert(row && typeof row === 'object' && !Array.isArray(row));
  assert.deepEqual(Object.keys(row).sort(), [...fields].sort(), '快照字段与 v1 契约不符');
}
function unique(list, key) {
  assert(Array.isArray(list) && list.length > 0 && list.length <= 500);
  assert.equal(new Set(list.map((item) => item[key])).size, list.length, `重复的 ${key}`);
}
function checkCounts(row, children) {
  for (const key of counts) assert(Number.isSafeInteger(row[key]) && row[key] > 0);
  assert(row.offerCount >= row.vendorCount);
  if (!children) return;
  assert.equal(
    children.reduce((n, x) => n + x.offerCount, 0),
    row.offerCount,
  );
  assert(children.every((x) => x.vendorCount <= row.vendorCount));
  assert(children.reduce((n, x) => n + x.vendorCount, 0) >= row.vendorCount);
}
function checkStats(row) {
  checkCounts(row);
  let last = 0;
  for (const key of prices) {
    assert(validPrice(row[key]) && row[key] >= last, '价格分布无效');
    last = row[key];
  }
}
function label(text) {
  assert(typeof text === 'string' && text.trim() && text.length <= 120 && !/[<>\x00-\x1f]/.test(text));
}
export function validateMarket(data) {
  shape(data, ['schemaVersion', 'generatedAt', 'currency', ...counts, 'products']);
  assert(data.schemaVersion === 1 && data.currency === 'CNY');
  assert.equal(new Date(data.generatedAt).toISOString(), data.generatedAt);
  unique(data.products, 'productKey');
  assert.deepEqual(data.products.map((p) => p.productKey).sort(), Object.keys(products).sort());
  for (const product of data.products) {
    shape(product, ['productKey', ...counts, 'plans']);
    unique(product.plans, 'planKey');
    unique(product.plans, 'planId');
    for (const plan of product.plans) {
      shape(plan, ['planKey', 'planId', 'planName', 'usPriceCny', ...stats, 'regions', 'fulfillments']);
      assert(typeof plan.planKey === 'string' && /^[a-z0-9][a-z0-9-]{0,79}$/.test(plan.planKey));
      assert(typeof plan.planId === 'string' && /^[1-9]\d{0,17}$/.test(plan.planId));
      label(plan.planName);
      assert(plan.usPriceCny === null || validPrice(plan.usPriceCny));
      checkStats(plan);
      unique(plan.regions, 'code');
      unique(plan.fulfillments, 'mode');
      for (const region of plan.regions) {
        shape(region, ['code', 'name', ...stats]);
        assert(typeof region.code === 'string' && /^(?:[A-Z]{2})?$/.test(region.code));
        label(region.name);
        checkStats(region);
      }
      for (const group of plan.fulfillments) {
        shape(group, ['mode', ...stats]);
        assert(Object.hasOwn(modes, group.mode));
        checkStats(group);
      }
      checkCounts(plan, plan.regions);
      checkCounts(plan, plan.fulfillments);
    }
    checkCounts(product, product.plans);
  }
  checkCounts(data, data.products);
  return data;
}

export function listPlans(data) {
  return Object.entries(products).flatMap(([productKey, product]) => {
    const { plans } = data.products.find((p) => p.productKey === productKey);
    const rank = (key) => (product.plans.includes(key) ? product.plans.indexOf(key) : Infinity);
    return plans
      .map((p) => ({ ...p, productKey }))
      .sort((a, b) => rank(a.planKey) - rank(b.planKey) || a.planKey.localeCompare(b.planKey));
  });
}

// Each point is an observation, never an interpolated price or a count of SKU changes.
export function updateHistory(market, previous = []) {
  assert(Array.isArray(previous) && previous.length <= 90);
  const today = dayOf(market.generatedAt);
  let lastDay = '';
  for (const point of previous) {
    shape(
      point,
      Object.hasOwn(point, 'official') ? ['generatedAt', 'medians', 'official'] : ['generatedAt', 'medians'],
    );
    assert.equal(new Date(point.generatedAt).toISOString(), point.generatedAt);
    const date = dayOf(point.generatedAt);
    assert(date > lastDay && point.generatedAt <= market.generatedAt, '历史记录乱序或快照时间倒退');
    lastDay = date;
    assert(point.medians && Object.keys(point.medians).length > 0);
    for (const [key, value] of Object.entries(point.medians)) {
      assert(/^(chatgpt|claude|gemini|grok-x)\/[a-z0-9][a-z0-9-]{0,79}$/.test(key) && validPrice(value));
    }
    if (Object.hasOwn(point, 'official')) {
      assert(point.official && typeof point.official === 'object' && !Array.isArray(point.official));
      for (const [key, ref] of Object.entries(point.official)) {
        assert(Object.hasOwn(point.medians, key));
        shape(ref, ['us', 'floor', 'code', 'date']);
        assert(validPrice(ref.us));
        if (ref.floor === null) assert(ref.code === null && ref.date === null);
        else {
          assert(
            validPrice(ref.floor) && ref.floor <= ref.us && typeof ref.code === 'string' && /^[A-Z]{2}$/.test(ref.code),
          );
          assert(
            typeof ref.date === 'string' &&
              /^\d{4}-\d\d-\d\d$/.test(ref.date) &&
              dayOf(ref.date) === ref.date &&
              ref.date <= date,
          );
        }
      }
    }
  }
  const medians = Object.fromEntries(listPlans(market).map((plan) => [keyOf(plan), plan.medianCny]));
  const cutoff = Date.parse(today) - 89 * 86400_000;
  return [
    ...previous.filter((p) => dayOf(p.generatedAt) !== today && Date.parse(dayOf(p.generatedAt)) >= cutoff),
    { generatedAt: market.generatedAt, medians },
  ];
}
