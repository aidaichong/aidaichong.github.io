import assert from 'node:assert/strict';
import { mkdtemp, readFile, readdir, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { dayOf, idOf, listPlans, origin } from '../scripts/market.mjs';
import { digest, indexNowKey, parseState, seoHead, stateFile, writeDiscovery } from '../scripts/seo.mjs';
import { notify } from '../scripts/notify.mjs';

const market = JSON.parse(await readFile(new URL('../data/market.json', import.meta.url), 'utf8'));
const plans = listPlans(market);
const head = (path, title = '会员比价', description = '公开月付统计') => seoHead({ path, title, description, market });
const graph = (tags) => JSON.parse(tags.match(/<script type="application\/ld\+json">(.*?)<\/script>/s)[1])['@graph'];
const page = (tags) => graph(tags).find((x) => x['@id'].endsWith('#page'));
const read = (out, name) => readFile(join(out, name), 'utf8');
async function temp(t) {
  const out = await mkdtemp(join(tmpdir(), 'aidaichong-seo-'));
  t.after(() => rm(out, { recursive: true, force: true }));
  return out;
}
function env(t, name, value) {
  const old = process.env[name];
  t.after(() => (old === undefined ? delete process.env[name] : (process.env[name] = old)));
  process.env[name] = value;
}

test('structured data represents the catalog and visible statistics, never a fictitious seller or offer', () => {
  const home = head('/');
  assert.equal(graph(home).find((x) => x['@type'] === 'WebSite').url, `${origin}/`);
  assert.equal(page(home)['@type'], 'CollectionPage');
  assert.equal(page(home).mainEntity.numberOfItems, plans.length);
  assert.equal(page(home).hasPart['@type'], 'Dataset');
  assert.ok(home.includes(`property="og:image" content="${origin}/assets/og.svg"`));
  assert.match(home, /property="og:type" content="website"/);
  assert.match(home, /property="og:site_name" content="AI 代充比价"/);
  const catalog = page(head('/chatgpt/')).mainEntity;
  assert.equal(catalog['@type'], 'ItemList');
  assert.deepEqual(
    catalog.itemListElement.map((i) => i.url),
    plans.filter((p) => p.productKey === 'chatgpt').map((p) => origin + idOf(p)),
  );
  const plan = plans[0];
  const detail = head(idOf(plan));
  assert.deepEqual(
    page(detail).breadcrumb.itemListElement.map((i) => i.item),
    [`${origin}/`, `${origin}/${plan.productKey}/`, origin + idOf(plan)],
  );
  assert.equal(page(detail).mainEntity['@type'], 'Dataset');
  assert.deepEqual(
    page(detail).mainEntity.variableMeasured.map((v) => v.value),
    [plan.minCny, plan.medianCny].map((p) => Math.round(p * 100) / 100),
  );
  assert.doesNotMatch(detail, /AggregateOffer|"Offer"|offerCount|seller|vendorId|planId/);
  assert.equal(page(head('/chatgpt/cheapest/')).mainEntity, undefined);
  assert.equal(page(head('/regions/us/')).breadcrumb.itemListElement[1].item, `${origin}/regions/`);
});

test('JSON-LD round-trips raw text without allowing script breakout, markup or an extra h1', () => {
  const unsafe = '</script><h1 onclick="bad()">A & B</h1>\u2028\u2029';
  const tags = head('/guides/', unsafe, unsafe);
  assert.equal(page(tags).name, unsafe);
  assert.equal(page(tags).description, unsafe);
  assert.equal(tags.match(/<\/script>/g).length, 1);
  assert.doesNotMatch(tags, /<h1|& B|[\u2028\u2029]/);
});

test('discovery publishes a public root proof, OG asset and optional site-specific Bing token only', async (t) => {
  const out = await temp(t);
  const pages = new Map([['/', '<main>会员比价</main>']]);
  const token = 'AB'.repeat(16);
  env(t, 'BING_SITE_AUTH', token);
  await writeDiscovery(out, pages, market, { live: false });
  assert.match(indexNowKey, /^[A-Za-z0-9-]{8,128}$/);
  assert.equal(await read(out, `${indexNowKey}.txt`), indexNowKey);
  assert.match(await read(out, 'assets/og.svg'), /viewBox="0 0 1200 630"/);
  assert.ok((await read(out, 'BingSiteAuth.xml')).includes(`<user>${token}</user>`));
  assert.ok(head('/').includes(`name="msvalidate.01" content="${token}"`));
  assert.doesNotMatch(head('/guides/'), /msvalidate/);
  process.env.BING_SITE_AUTH = '"><script>not-a-verification-token</script>';
  await writeDiscovery(out, pages, market, { live: false });
  assert.doesNotMatch(head('/'), /msvalidate|not-a-verification-token/);
  assert.ok(!(await readdir(out)).some((f) => /BingSiteAuth|\.json$/.test(f)));
  await assert.rejects(writeDiscovery(out, new Map([['//elsewhere.example/', '']]), market, { live: false }));
});

test('per-page lastmod ignores shared UI and clocks but tracks prices, copy, new routes and historical data', async (t) => {
  const out = await temp(t);
  function render(date, value, title = '比价') {
    return `<title>${title}</title><script>theme=${date}</script><header>${date}</header>
      <dialog id="finder">其他套餐 ${date}</dialog><main class="wrap"><p hidden id="stale">${date}</p>
      <h1 data-theme="${date}">报价 ${value}</h1><p>${date} 11:59 更新</p>
      <p>官方标价快照：${date}。${date} 行情</p><small>官方价快照 · ${date}</small></main>`;
  }
  const yesterday = dayOf(market.generatedAt);
  const later = { generatedAt: new Date(Date.parse(market.generatedAt) + 86400000).toISOString() };
  const today = dayOf(later.generatedAt);
  const pages = new Map([
    ['/', render(yesterday, 10)],
    ['/guides/', render(yesterday, 10)],
    ['/history/', `<main>${yesterday} ¥10</main>`],
    ['/chatgpt/', render(yesterday, 10)],
  ]);
  await writeDiscovery(out, pages, market, { live: false });
  const first = parseState(await read(out, stateFile));
  assert.ok([...first.values()].every((p) => !p.changed && p.date === yesterday));
  pages.set('/', render(today, 11));
  pages.set('/guides/', render(today, 10));
  pages.set('/history/', `<main>${yesterday} ¥10 ${today} ¥10</main>`);
  pages.set('/chatgpt/', render(today, 10, '新标题'));
  pages.set('/guides/start/', '<main>新指南</main>');
  await writeDiscovery(out, pages, later, { live: false });
  const next = parseState(await read(out, stateFile));
  const sitemap = await read(out, 'sitemap.xml');
  for (const [path, page] of next) {
    const changed = path !== '/guides/';
    assert.equal(page.changed, changed);
    assert.ok(sitemap.includes(`<loc>${origin}${path}</loc><lastmod>${changed ? today : yesterday}</lastmod>`));
  }
  assert.equal(next.size, pages.size);
  await writeDiscovery(out, pages, later, { live: false });
  assert.ok([...parseState(await read(out, stateFile)).values()].every((p) => !p.changed));
});

test('CI uses only published state; first deployment or an unavailable baseline never causes a bulk submission', async (t) => {
  const out = await temp(t);
  const pages = new Map([
    ['/', '<main>10</main>'],
    ['/guides/', '<main>静态指南</main>'],
  ]);
  const publish = (status, body) =>
    writeDiscovery(out, pages, market, {
      live: true,
      request: async (url, options) => {
        assert.equal(new URL(url).origin, origin);
        assert.equal(options.redirect, 'error');
        return new Response(body, { status });
      },
    });
  await publish(404, '');
  const deployed = await read(out, stateFile);
  assert.ok([...parseState(deployed).values()].every((p) => !p.changed));
  pages.set('/', '<main>11</main>');
  await publish(200, deployed);
  assert.equal(parseState(await read(out, stateFile)).get('/').changed, true);
  await publish(200, deployed); // the previous build was not deployed
  assert.equal(parseState(await read(out, stateFile)).get('/').changed, true);
  for (const status of [503, 200]) {
    await publish(status, 'invalid');
    assert.ok([...parseState(await read(out, stateFile)).values()].every((p) => !p.changed));
    assert.doesNotMatch(await read(out, 'sitemap.xml'), /lastmod/);
  }
});

test('post-deploy notification requires opt-in, exact published digest and key; sends only changed local URLs', async (t) => {
  env(t, 'INDEXNOW_ENABLED', 'false');
  const state = `/\t${digest('a')}\t2026-12-25\t1\n/guides/\t${digest('b')}\t2026-12-24\t0\n`;
  let live = state,
    key = indexNowKey,
    status = 202;
  const calls = [];
  const request = async (url, options) => {
    calls.push([url, options]);
    assert.equal(options.redirect, 'error');
    if (url.startsWith(`${origin}/${stateFile}?`)) return new Response(live);
    if (url === `${origin}/${indexNowKey}.txt`) return new Response(key);
    assert.equal(url, 'https://api.indexnow.org/indexnow');
    assert.equal(options.method, 'POST');
    assert.deepEqual(JSON.parse(options.body), {
      host: new URL(origin).hostname,
      key: indexNowKey,
      keyLocation: `${origin}/${indexNowKey}.txt`,
      urlList: [`${origin}/`],
    });
    return new Response('', { status });
  };
  const send = () => notify(digest(live), { request });
  assert.equal(await send(), 0);
  assert.equal(calls.length, 0);
  process.env.INDEXNOW_ENABLED = 'true';
  await assert.rejects(notify('', { request }));
  await assert.rejects(notify(digest('different deployment'), { request }));
  key = 'wrong';
  await assert.rejects(send());
  key = indexNowKey;
  live = state.replace('/', '//external.example/');
  await assert.rejects(send());
  live = state.replace('\t1\n', '\t0\n');
  assert.equal(await send(), 0);
  assert.ok(calls.every(([, options]) => !options.method));
  live = state;
  assert.equal(await send(), 1);
  status = 429;
  await assert.rejects(send(), /HTTP 429/);
  assert.equal(calls.filter(([, options]) => options.method === 'POST').length, 2);
});
