import { setTimeout as wait } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { origin } from './market.mjs';
import { digest, indexNowKey, parseState, stateFile } from './seo.mjs';

const keyLocation = `${origin}/${indexNowKey}.txt`;
const options = () => ({ redirect: 'error', signal: AbortSignal.timeout(10_000) });

// Pages/CDN propagation can lag the deployment result. Retry reads only, never the POST.
async function publishedChanges(expected, request) {
  const response = await request(`${origin}/${stateFile}?v=${expected}`, options());
  const text = await response.text();
  if (!response.ok || digest(text) !== expected) throw new Error('线上变更记录与本次构建不一致');
  const urls = [];
  for (const [path, page] of parseState(text)) {
    if (page.changed) urls.push(origin + path);
  }
  if (urls.length) {
    const key = await request(keyLocation, options());
    if (!key.ok || (await key.text()).trim() !== indexNowKey) throw new Error('线上 IndexNow 验证文件不匹配');
  }
  return urls;
}

export async function notify(expected, { request = fetch, retries = 0 } = {}) {
  if (process.env.INDEXNOW_ENABLED !== 'true') return 0;
  if (!/^[a-f0-9]{64}$/.test(expected)) throw new Error('缺少本次构建的变更记录摘要');
  let urlList;
  for (let i = 0; ; i++) {
    try {
      urlList = await publishedChanges(expected, request);
      break;
    } catch (error) {
      if (i >= retries) throw error;
      await wait(10_000);
    }
  }
  if (!urlList.length) return 0;
  const response = await request('https://api.indexnow.org/indexnow', {
    ...options(),
    method: 'POST',
    headers: { 'Content-Type': 'application/json; charset=utf-8' },
    body: JSON.stringify({ host: new URL(origin).hostname, key: indexNowKey, keyLocation, urlList }),
  });
  if (![200, 202].includes(response.status)) throw new Error(`IndexNow HTTP ${response.status}`);
  return urlList.length;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const count = await notify(process.env.INDEXNOW_EXPECTED, { retries: 2 });
    console.log(count ? `IndexNow 已提交 ${count} 个变更 URL。` : '没有需要提交的 URL。');
  } catch (error) {
    console.warn(`IndexNow 通知未完成：${error.message}`);
    process.exitCode = 1;
  }
}
