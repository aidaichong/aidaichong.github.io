import { mkdir, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { hvoy, origin, validateMarket, updateHistory } from './market.mjs';
import { loadOffers } from './offers.mjs';

async function readJson(url, headers = {}, allowMissing = false) {
  const res = await fetch(url, { headers, redirect: 'error', signal: AbortSignal.timeout(30_000) });
  if (allowMissing && res.status === 404) return null;
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`同步失败：${url} HTTP ${res.status}，需要 JSON`);
  }
  return res.json();
}

export async function sync({ token, first = false, now = Date.now(), read = readJson }) {
  if (!token || /\s/.test(token)) throw new Error('缺少或无效的 RECHARGE_MARKET_API_KEY');
  const market = validateMarket(
    await read(`${hvoy}/api/exports/v1/recharge-market`, { Authorization: `Bearer ${token}` }),
  );
  const age = now - Date.parse(market.generatedAt);
  if (age < -300_000 || age > 8 * 3600_000) throw new Error('行情快照过期或时间超前');
  const history = await read(`${origin}/history.json`, { 'Cache-Control': 'no-cache' }, first);
  if (first && history === null) return { market, history: updateHistory(market) };
  if (!Array.isArray(history) || !history.length) throw new Error('已发布历史不可为空');
  return { market, history: updateHistory(market, history) };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = await sync({ token: process.env.RECHARGE_MARKET_API_KEY, first: process.argv.includes('--first') });
  payload.offers = await loadOffers(payload.market, process.env);
  await mkdir('.preview', { recursive: true, mode: 0o700 });
  await writeFile('.preview/input.tmp', JSON.stringify(payload), { mode: 0o600 });
  await rename('.preview/input.tmp', '.preview/input.json');
  console.log(`同步 ${payload.market.generatedAt}，共 ${payload.market.offerCount} 条报价`);
}
