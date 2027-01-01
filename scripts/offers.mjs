import assert from 'node:assert/strict';
import { hvoy, keyOf, listPlans, modes, products } from './market.mjs';

const hour = 3600_000;
const fields = `publicOfferId publicVendorId vendorName title regionCode regionName fulfillmentMode deliveryType
  priceCny feeCny finalPriceCny finalPriceStatus paymentMethod paymentOptions inStock stockCheckedAt stockValidUntil
  durationDays warrantyDays warrantyType minQuantity isFirstPurchaseOnly supportsRenewal firstSeenAt priceChangedAt priceCheckedAt checkedAt`;

function shape(value, names) {
  assert(value && typeof value === 'object' && !Array.isArray(value));
  assert.deepEqual(Object.keys(value).sort(), names.split(/\s+/).sort(), '商品字段不匹配');
}
function timestamp(value) {
  assert(typeof value === 'string' && new Date(value).toISOString() === value);
  return Date.parse(value);
}
function fresh(generatedAt, now) {
  const age = now - timestamp(generatedAt);
  return age >= -300_000 && age < 8 * hour;
}
function cents(value) {
  const n = Math.round(value * 100);
  assert(n >= 0 && n < 1e10 && n / 100 === value);
  return n;
}
function validText(s, max) {
  return typeof s === 'string' && s.trim() && s.length <= max && !/[<>\x00-\x1f]/.test(s);
}
function checkOffer(o, generated, seen) {
  shape(o, fields);
  assert(typeof o.publicOfferId === 'string' && /^of_[\w-]{1,128}$/.test(o.publicOfferId));
  assert(typeof o.publicVendorId === 'string' && /^vd_[\w-]{1,128}$/.test(o.publicVendorId));
  assert(!seen.has(o.publicOfferId));
  seen.add(o.publicOfferId);
  assert(o.vendorName === null && validText(o.title, 256) && o.paymentOptions === null);
  assert(typeof o.regionCode === 'string' && /^(?:[A-Z]{2})?$/.test(o.regionCode));
  assert(o.regionCode ? validText(o.regionName, 60) : o.regionName === '未标注');
  assert(typeof o.fulfillmentMode === 'string' && Object.hasOwn(modes, o.fulfillmentMode));
  assert([null, 'automatic', 'manual'].includes(o.deliveryType));
  assert([null, 28, 29, 30, 31].includes(o.durationDays));
  assert([null, 1].includes(o.minQuantity) && [null, false].includes(o.isFirstPurchaseOnly));
  assert([null, true, false].includes(o.supportsRenewal));
  assert([null, 'subscription', 'none'].includes(o.warrantyType));
  assert(o.warrantyDays === null || (Number.isSafeInteger(o.warrantyDays) && o.warrantyDays >= 0));
  assert(o.warrantyType !== 'none' || !o.warrantyDays);
  const stock = timestamp(o.stockCheckedAt);
  const price = timestamp(o.priceCheckedAt);
  assert(o.inStock === true && timestamp(o.stockValidUntil) === stock + 12 * hour);
  assert(stock <= generated && generated - stock < 12 * hour);
  assert(price <= generated && generated - price < 24 * hour && o.checkedAt === o.priceCheckedAt);
  for (const time of [o.firstSeenAt, o.priceChangedAt]) if (time !== null) timestamp(time);
  const amount = cents(o.priceCny);
  assert(amount > 0);
  if (o.finalPriceStatus === 'confirmed') {
    assert(amount + cents(o.feeCny) === cents(o.finalPriceCny));
    assert([null, 'alipay', 'wechat', 'card', 'crypto'].includes(o.paymentMethod));
  } else {
    assert(
      o.finalPriceStatus === 'unknown' && o.feeCny === null && o.finalPriceCny === null && o.paymentMethod === null,
    );
  }
}

// Sort once before discarding the opaque identifiers. Store numbers are local to this plan only.
function project(offers) {
  const shops = new Map([...new Set(offers.map((o) => o.publicVendorId))].sort().map((id, i) => [id, i + 1]));
  return offers
    .toSorted(
      (a, b) =>
        Number(a.finalPriceCny === null) - Number(b.finalPriceCny === null) ||
        (a.finalPriceCny ?? a.priceCny) - (b.finalPriceCny ?? b.priceCny) ||
        b.priceCheckedAt.localeCompare(a.priceCheckedAt) ||
        (a.publicOfferId < b.publicOfferId ? -1 : 1),
    )
    .map((o) => ({
      shop: shops.get(o.publicVendorId),
      region: o.regionName,
      mode: modes[o.fulfillmentMode],
      delivery: o.deliveryType,
      price: cents(o.priceCny),
      fee: o.feeCny === null ? null : cents(o.feeCny),
      payment: o.paymentMethod,
      stockAt: o.stockCheckedAt,
      priceAt: o.priceCheckedAt,
      renewal: o.supportsRenewal,
      warranty: o.warrantyType,
      days: o.warrantyDays,
      duration: o.durationDays,
    }));
}

export function parseOffers(data, market, now) {
  shape(data, 'schemaVersion generatedAt currency products');
  assert(data.schemaVersion === 1 && data.currency === 'CNY' && fresh(data.generatedAt, now));
  assert(Array.isArray(data.products));
  assert.deepEqual(data.products.map((p) => p.productKey).sort(), Object.keys(products).sort());
  const plans = new Map(listPlans(market).map((p) => [keyOf(p), p.planId]));
  const seen = new Set();
  const groups = {};
  for (const product of data.products) {
    shape(product, 'productKey plans');
    assert(Array.isArray(product.plans) && product.plans.length);
    for (const field of ['planKey', 'planId'])
      assert(new Set(product.plans.map((p) => p[field])).size === product.plans.length);
    for (const p of product.plans) {
      shape(p, 'planKey planId planName inStockVendorCount inStockOfferCount offers');
      const key = keyOf({ productKey: product.productKey, planKey: p.planKey });
      if (typeof p.planKey !== 'string' || typeof p.planId !== 'string' || plans.get(key) !== p.planId) continue;
      assert(validText(p.planName, 120) && Array.isArray(p.offers) && p.offers.length === p.inStockOfferCount);
      for (const o of p.offers) checkOffer(o, Date.parse(data.generatedAt), seen);
      assert(new Set(p.offers.map((o) => o.publicVendorId)).size === p.inStockVendorCount);
      groups[key] = { planId: p.planId, items: project(p.offers) };
    }
  }
  assert(data.products.some((p) => p.plans.some((g) => g.offers?.length)));
  return { generatedAt: data.generatedAt, groups };
}

export async function loadOffers(market, env, request = fetch, clock = Date.now) {
  const token = env.RECHARGE_OFFERS_API_KEY;
  if (!token || /\s/.test(token) || [env.RECHARGE_MARKET_API_KEY, env.EXPORT_DATA_API_KEY].includes(token)) {
    console.warn('未配置独立的商品密钥，仅发布聚合行情');
    return;
  }
  let status;
  try {
    const res = await request(`${hvoy}/api/exports/v1/recharge-offers`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(45_000),
    });
    status = res.status;
    assert(status === 200 && /^application\/json(?:;|$)/i.test(res.headers.get('content-type')));
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      assert(size <= 32 * 1024 * 1024);
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    assert(!text.includes(token));
    const snapshot = parseOffers(JSON.parse(text), market, clock());
    assert(!JSON.stringify(snapshot).includes(token));
    console.log(`商品快照 ${snapshot.generatedAt}，匹配 ${Object.keys(snapshot.groups).length} 档`);
    return snapshot;
  } catch {
    // Neither parser errors nor upstream response bodies belong in Actions logs.
    console.warn(`商品快照不可用${Number.isInteger(status) ? ` (HTTP ${status})` : ''}，仅发布聚合行情`);
  }
}

export function offersFor(snapshot, plan, now) {
  if (!snapshot || !fresh(snapshot.generatedAt, now)) return;
  const group = snapshot.groups[keyOf(plan)];
  if (group?.planId !== plan.planId) return;
  return {
    generatedAt: snapshot.generatedAt,
    items: group.items.filter((o) => now - Date.parse(o.stockAt) < 24 * hour),
    now,
  };
}
