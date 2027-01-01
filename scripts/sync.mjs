import { mkdir, writeFile, rename } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { hvoy, origin, validateMarket, updateHistory } from './market.mjs';
import { parseOffers } from './offers.mjs';

class ExportError extends Error {}

async function readExport(request, name, token) {
  let status;
  try {
    const res = await request(`${hvoy}/api/exports/v1/${name}`, {
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' },
      redirect: 'error',
      signal: AbortSignal.timeout(45_000),
    });
    status = res.status;
    if (status !== 200 || !/^application\/json(?:;|$)/i.test(res.headers.get('content-type'))) throw new Error();
    const chunks = [];
    let size = 0;
    for await (const chunk of res.body) {
      size += chunk.length;
      if (size > 32 * 1024 * 1024) throw new Error();
      chunks.push(chunk);
    }
    const text = Buffer.concat(chunks).toString('utf8');
    if (text.includes(token)) throw new Error();
    const data = JSON.parse(text);
    if (JSON.stringify(data).includes(token)) throw new Error();
    return data;
  } catch {
    // Never print headers, response bodies or JSON parse errors from authenticated requests.
    throw new ExportError(`${name} 同步失败${Number.isInteger(status) ? ` (HTTP ${status})` : ''}`);
  }
}

async function readHistory(request, first) {
  const res = await request(`${origin}/history.json`, {
    headers: { 'Cache-Control': 'no-cache' },
    redirect: 'error',
    signal: AbortSignal.timeout(30_000),
  });
  if (first && res.status === 404) return [];
  if (!res.ok || !res.headers.get('content-type')?.includes('application/json')) {
    throw new Error(`历史同步失败：HTTP ${res.status}，需要 JSON`);
  }
  const history = await res.json();
  if (!Array.isArray(history) || !history.length) throw new Error('已发布历史不可为空');
  return history;
}

export async function sync({ token, first = false, now, request = fetch }) {
  if (typeof token !== 'string' || !token || /[\s,]/.test(token)) throw new Error('缺少或无效的 EXPORT_DATA_API_KEY');
  const market = validateMarket(await readExport(request, 'recharge-market', token));
  const age = (now ?? Date.now()) - Date.parse(market.generatedAt);
  if (age < -300_000 || age > 8 * 3600_000) throw new Error('行情快照过期或时间超前');
  const history = updateHistory(market, await readHistory(request, first));
  let offers;
  try {
    const data = await readExport(request, 'recharge-offers', token);
    offers = parseOffers(data, market, now ?? Date.now());
    console.log(`商品快照 ${offers.generatedAt}，匹配 ${Object.keys(offers.groups).length} 档`);
  } catch (error) {
    const reason = error instanceof ExportError ? error.message : '商品快照校验失败';
    console.warn(`${reason}，仅发布聚合行情`);
  }
  return { market, history, offers };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const payload = await sync({ token: process.env.EXPORT_DATA_API_KEY, first: process.argv.includes('--first') });
  await mkdir('.preview', { recursive: true, mode: 0o700 });
  await writeFile('.preview/input.tmp', JSON.stringify(payload), { mode: 0o600 });
  await rename('.preview/input.tmp', '.preview/input.json');
  console.log(`同步 ${payload.market.generatedAt}，共 ${payload.market.offerCount} 条报价`);
}
