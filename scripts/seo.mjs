import { createHash } from 'node:crypto';
import { copyFile, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { dayOf, idOf, listPlans, origin, products } from './market.mjs';

const site = 'AI 代充比价';
const siteId = `${origin}/#website`;
const bingToken = () => (/^[a-f0-9]{32}$/i.test(process.env.BING_SITE_AUTH ?? '') ? process.env.BING_SITE_AUTH : '');
const pagePath = /^\/(?:[a-z0-9][a-z0-9-]*\/)*$/i;

// Neither an offer feed nor a store: describe the observed sample, not a purchasable SKU.
function statistics(plan, url, description) {
  const metrics = [
    ['最低报价', plan?.minCny],
    ['中位价', plan?.medianCny],
  ];
  return {
    '@type': 'Dataset',
    name: `${plan?.planName ?? 'AI 会员'} 本人账号单月代充报价统计`,
    url,
    description,
    measurementTechnique: '同一套餐每家商家取最低单月报价，再按商家统计。',
    variableMeasured: metrics.map(([name, price]) =>
      price == null
        ? name
        : { '@type': 'PropertyValue', name, value: Math.round(price * 100) / 100, unitText: '人民币元/月' },
    ),
  };
}

export function seoHead({ path, title, description, market, plans = listPlans(market) }) {
  const url = `${origin}${path}`;
  const [, section, child] = path.split('/');
  const product = Object.hasOwn(products, section) ? products[section] : null;
  const detail = plans.find((p) => idOf(p) === path);
  const page = {
    '@type': 'WebPage',
    '@id': `${url}#page`,
    url,
    name: title,
    description,
    inLanguage: 'zh-CN',
    isPartOf: { '@id': siteId },
  };
  const graph = [{ '@type': 'WebSite', '@id': siteId, url: `${origin}/`, name: site, inLanguage: 'zh-CN' }, page];
  if (path !== '/') {
    const crumbs = [['首页', '/']];
    const parent = product?.name ?? { guides: '选购指南', compare: '套餐对比', regions: '地区报价' }[section];
    if (child && parent) crumbs.push([parent, `/${section}/`]);
    crumbs.push([detail?.planName ?? title, path]);
    page.breadcrumb = {
      '@type': 'BreadcrumbList',
      itemListElement: crumbs.map(([name, route], i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name,
        item: origin + route,
      })),
    };
  }
  if (detail) {
    page['@type'] = 'ItemPage';
    page.mainEntity = statistics(detail, url, description);
  } else if (path === '/' || path === '/history/' || (product && !child)) {
    const items = product ? plans.filter((p) => p.productKey === section) : plans;
    page['@type'] = 'CollectionPage';
    if (path === '/') page.hasPart = statistics(null, url, description);
    page.mainEntity = {
      '@type': 'ItemList',
      numberOfItems: items.length,
      itemListElement: items.map((p, i) => ({
        '@type': 'ListItem',
        position: i + 1,
        name: p.planName,
        url: origin + idOf(p),
      })),
    };
  }

  // HTML entities don't escape a script's raw-text contents. Use JSON escapes instead.
  const json = JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(
    /[<>&\u2028\u2029]/g,
    (c) => `\\u${c.charCodeAt(0).toString(16).padStart(4, '0')}`,
  );
  const token = bingToken();
  return `<meta property="og:site_name" content="${site}"><meta property="og:type" content="website">
<meta property="og:image" content="${origin}/assets/og.svg"><meta property="og:image:alt" content="${site} · 本人账号月付行情与官方价格">
<meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">
${path === '/' && token ? `<meta name="msvalidate.01" content="${token}">` : ''}
<script type="application/ld+json">${json}</script>`;
}

// Public proof of control, unique to aidaichong.github.io. Not an account/API credential.
export const indexNowKey = '7b3a20b3cfc348ec3a6666d818669720';
export const stateFile = 'indexnow-state.txt';
export const digest = (text) => createHash('sha256').update(text).digest('hex');

// Hash the site's rendered content, not the shared header/search results, theme or sync clock.
// Keep actual daily observations and the chart data, even when the current price is unchanged.
function fingerprint(html) {
  const title = html.match(/<title>(.*?)<\/title>/s)?.[1] ?? '';
  const description = html.match(/<meta name="description" content="([^"]*)"/)?.[1] ?? '';
  const body = html.match(/<main\b[^>]*>(.*?)<\/main>/s)?.[1] ?? html;
  const content = [title, description, body]
    .join('\n')
    .replace(/<dialog\b[^>]*>.*?<\/dialog>|<p\b[^>]*\bid="stale"[^>]*>.*?<\/p>/gs, '')
    .replace(/\s(?:class|style|data-theme|data-expiry)="[^"]*"/g, '')
    .replace(/\d{4}-\d\d-\d\d[T ]\d\d:\d\d(?::\d\d(?:\.\d+)?Z?)?/g, '')
    .replace(/(官方标?价快照[：· ]+)\d{4}-\d\d-\d\d/g, '$1')
    .replace(/\d{4}-\d\d-\d\d(?= (?:代充)?行情)/g, '')
    .replace(/\s+/g, ' ')
    .trim();
  return digest(content);
}

// Only public canonical paths, content hashes, last significant change and a notification bit.
export function parseState(text) {
  const pages = new Map();
  for (const line of text.trimEnd().split('\n')) {
    const [path, hash, date, changed, extra] = line.split('\t');
    if (
      !pagePath.test(path) ||
      pages.has(path) ||
      !/^[a-f0-9]{64}$/.test(hash) ||
      !/^(?:\d{4}-\d\d-\d\d|-)$/.test(date) ||
      !/^[01]$/.test(changed) ||
      extra !== undefined
    ) {
      throw new Error('无效的页面变更记录');
    }
    pages.set(path, { hash, date, changed: changed === '1' });
  }
  return pages;
}

async function previousState(out, live, request) {
  try {
    if (!live) return parseState(await readFile(join(out, stateFile), 'utf8'));
    const response = await request(`${origin}/${stateFile}?t=${Date.now()}`, {
      redirect: 'error',
      signal: AbortSignal.timeout(10_000),
      headers: { 'Cache-Control': 'no-cache' },
    });
    if (response.status === 404) return null; // First deployment with discovery enabled.
    if (!response.ok) throw new Error('读取变更记录失败');
    return parseState(await response.text());
  } catch (error) {
    if (!live && error.code === 'ENOENT') return null;
    console.warn('无法确认上一版变更记录，本次不推送 IndexNow，未知修改日期留空。');
    return undefined;
  }
}

export async function writeDiscovery(
  out,
  pages,
  market,
  { live = process.env.DISCOVERY_LIVE === '1', request = fetch } = {},
) {
  const previous = await previousState(out, live, request);
  const today = dayOf(live ? new Date().toISOString() : market.generatedAt);
  const urls = [],
    state = [];
  for (const [path, html] of pages) {
    if (!pagePath.test(path)) throw new Error('站点地图仅接受本站规范页面路径');
    const hash = fingerprint(html);
    const old = previous?.get(path);
    const date = old?.hash === hash ? old.date : previous === undefined ? '-' : today;
    const changed = previous && old?.hash !== hash;
    state.push(`${path}\t${hash}\t${date}\t${changed ? 1 : 0}`);
    urls.push(`<url><loc>${origin}${path}</loc>${date === '-' ? '' : `<lastmod>${date}</lastmod>`}</url>`);
  }
  await mkdir(join(out, 'assets'), { recursive: true });
  await copyFile(new URL('../assets/og.svg', import.meta.url), join(out, 'assets/og.svg'));
  await writeFile(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>\n`,
  );
  await writeFile(join(out, stateFile), `${state.join('\n')}\n`);
  await writeFile(join(out, `${indexNowKey}.txt`), indexNowKey);
  const token = bingToken();
  const authFile = join(out, 'BingSiteAuth.xml');
  if (token) {
    await writeFile(authFile, `<?xml version="1.0" encoding="UTF-8"?>\n<users><user>${token}</user></users>\n`);
  } else {
    await rm(authFile, { force: true });
    if (process.env.BING_SITE_AUTH) console.warn('跳过格式无效的 BING_SITE_AUTH。');
  }
}
