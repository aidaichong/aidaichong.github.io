import { dayOf, keyOf, listPlans } from './market.mjs';

const atlas = 'https://aiplanmap.github.io';
const prefix = 'window.planMap=';
const day = 86400_000;
// Only these known monthly products have comparable CNY quotes in the public catalog.
// Do not infer CNY prices from the separate USD/annual catalog.
const monthly = new Map([
  ['chatgpt/go-monthly', 'go'],
  ['chatgpt/plus-monthly', 'plus'],
  ['chatgpt/pro-100', 'pro-100'],
  ['chatgpt/pro-200', 'pro-200'],
  ['chatgpt/pro-500', 'pro-500'],
  ['claude/pro-monthly', 'pro'],
  ['claude/max-5x-monthly', 'max-5x'],
  ['claude/max-20x-monthly', 'ultra'],
  ['gemini/ai-plus', 'ai-plus'],
  ['gemini/ai-pro', 'ai-pro'],
  ['gemini/web-v1-ai-ultra-100', 'ai-ultra-100'],
  ['gemini/ai-ultra', 'ai-ultra'],
]);

export function displayName(plan) {
  if (plan.productKey === 'gemini' && /^Google AI /.test(plan.planName))
    return `Gemini ${plan.planName.slice('Google AI '.length)}（${plan.planName}）`;
  return plan.planName;
}

function fresh(date, reference) {
  if (typeof date !== 'string' || !/^\d{4}-\d\d-\d\d$/.test(date)) return false;
  const timestamp = Date.parse(date);
  return (
    Number.isFinite(timestamp) &&
    new Date(timestamp).toISOString().startsWith(date) &&
    reference >= timestamp &&
    reference - timestamp <= 3 * day
  );
}

function referenceFor(row, plan, reference) {
  const path = `/${plan.productKey}/${monthly.get(keyOf(plan))}/`;
  if (
    row.brand !== plan.productKey ||
    row.path !== path ||
    (row.period && row.period !== 'monthly') ||
    !Array.isArray(row.quotes) ||
    !row.quotes.length ||
    row.quotes.length > 500
  )
    return;
  const date = row.quotes[0]?.date;
  if (!fresh(date, reference)) return;
  const cheapest = new Map();
  for (const q of row.quotes) {
    // A partial, mixed-date or malformed plan cannot support a minimum-price claim.
    if (
      !q ||
      q.date !== date ||
      !fresh(q.fx, Date.parse(date)) ||
      typeof q.code !== 'string' ||
      !/^[A-Z]{2}$/.test(q.code) ||
      !['官网', 'App Store'].includes(q.channel) ||
      typeof q.region !== 'string' ||
      !/^[\p{L} ·（）()\-]{1,32}$/u.test(q.region) ||
      typeof q.local !== 'string' ||
      !/^[A-Z]{3} [\d.,]+$/.test(q.local) ||
      !Number.isFinite(q.price) ||
      q.price < 0.01 ||
      q.price >= 1e8 ||
      !['含税', '未含税', '税费未说明'].includes(q.tax)
    )
      return;
    if (!cheapest.has(q.code) || q.price < cheapest.get(q.code).price) cheapest.set(q.code, q);
  }
  const regions = [...cheapest.values()]
    .sort((a, b) => a.price - b.price)
    .map((q) => ({
      code: q.code,
      name: q.region,
      priceCny: Math.round(q.price * 100) / 100,
      native: q.local,
      channel: q.channel,
      fx: q.fx,
      tax: q.tax,
    }));
  const us = regions.find((r) => r.code === 'US');
  if (us && regions.length > 1) return { url: atlas + path, generatedAt: date, regions, cheapest: regions[0], us };
}

export function parseCatalog(text, market) {
  // The asset is a single assignment. Parse its JSON value only, never execute remote script.
  const source = text.trim();
  if (!source.startsWith(prefix) || source.length > 2_000_000) throw new Error('未知的官方价格格式');
  const { plans } = JSON.parse(source.slice(prefix.length).replace(/;$/, ''));
  if (!Array.isArray(plans) || plans.length > 500) throw new Error('缺少官方套餐');
  const reference = Date.parse(dayOf(market.generatedAt));
  const result = new Map();
  for (const plan of listPlans(market)) {
    if (!monthly.has(keyOf(plan))) continue;
    const rows = plans.filter((row) => row?.id === `${plan.productKey}-${plan.planKey}`);
    if (rows.length !== 1) continue;
    const official = referenceFor(rows[0], plan, reference);
    if (official) result.set(keyOf(plan), official);
  }
  return result;
}

export async function loadOfficial(market, request = fetch) {
  try {
    const response = await request(`${atlas}/assets/catalog.js`, {
      redirect: 'error',
      signal: AbortSignal.timeout(30_000),
    });
    if (!response.ok) throw new Error('官方快照不可用');
    const catalog = parseCatalog(await response.text(), market);
    console.log(`AIPlanMap：${catalog.size} 个套餐匹配到人民币官方月价`);
    return catalog;
  } catch {
    console.warn('AIPlanMap 暂不可用，仅显示行情自带的美区参考价。');
    return new Map();
  }
}
