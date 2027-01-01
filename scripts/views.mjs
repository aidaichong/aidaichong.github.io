import { products, hvoy, origin, idOf, keyOf, quoteUrl, dayOf, beijing, listPlans } from './market.mjs';

import { decision, planFaq } from './decision.mjs';
import { floorLink, offerPanel } from '../assets/offers.js';
import { displayName } from './official.mjs';
import { relatedComparisons } from './explore.mjs';
import { seoHead } from './seo.mjs';

const escape = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const money = (n) =>
  n == null ? '—' : `¥${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const count = (n) => n.toLocaleString('zh-CN');
const icons = {
  tag: 'M3 3h9l9 9-9 9-9-9ZM8 8h.1',
  vs: 'M4 7h16l-4-4M20 17H4l4 4',
  arrow: 'M5 12h14m-6-6 6 6-6 6',
  out: 'M6 18 18 6M6 6h12v12',
  search: 'M21 21l-5.2-5.2M18 10a8 8 0 1 1-16 0 8 8 0 1 1 16 0Z',
  compare: 'M4 4h16v16H4ZM4 10h16M10 10v10',
  guide: 'M12 6Q7 3 2 5v14q5-2 10 1 5-3 10-1V5q-5-2-10 1v14',
  moon: 'M21 13a9 9 0 1 1-10-10 7.2 7.2 0 0 0 10 10Z',
  sun: 'M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.4 1.4m11.2 11.2L19 19M5 19l1.4-1.4M17.6 6.4 19 5M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0Z',
  info: 'M12 11v5m0-9v.2M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z',
  back: 'M20 12H4m7 7-7-7 7-7',
  chart: 'M4 4v16h16M8 15l4-6 4 3 5-7',
};
const icon = (name) =>
  `<svg class="icon icon-${name}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="${icons[name]}"/></svg>`;
const logo = (key) => `<span class="logo ${key}"><img width="22" height="22" src="/assets/${key}.svg" alt=""></span>`;
const brand = '<a class="brand" href="/"><img width="34" height="34" src="/assets/mark.svg" alt="">AI 代充比价</a>';
const source = (plan, text = '看报价') =>
  `<a class="quote" href="${escape(quoteUrl(plan) + '&utm_source=aidaichong.github.io&utm_medium=referral')}" target="_blank" rel="noopener noreferrer">${text} ${icon('out')}</a>`;
const nav = [
  ['/', '订阅比价', 'compare'],
  ['/cheapest/', '低价怎么买', 'tag'],
  ['/compare/', '套餐对比', 'vs'],
  ['/guides/', '选购指南', 'guide'],
];
const productLinks = Object.entries(products).map(([key, p]) => [`/${key}/`, p.name, key]);
function search(plans) {
  return `<dialog id="finder" aria-label="搜索套餐"><div class="line">${icon('search')}<input type="search" placeholder="搜索产品、套餐，例如 Plus" aria-label="搜索套餐" autofocus><button aria-label="关闭搜索">Esc</button></div>
  <div class="results">${plans
    .map(
      (p) =>
        `<a href="${idOf(p)}" data-tags="${products[p.productKey].name}">${logo(p.productKey)}${escape(displayName(p))}<span>${money(p.minCny)} 起</span></a>`,
    )
    .join('')}<p hidden>没有匹配的套餐</p></div></dialog>`;
}
export function layout(path, title, description, content, market, plans = listPlans(market)) {
  const menu = [...nav, ['/history/', '历史走势', 'chart'], ['/regions/', '地区报价', 'info']];
  const product = productLinks.find(([url]) => path.startsWith(url))?.[0];
  const current = path.endsWith('/cheapest/')
    ? '/cheapest/'
    : (product ?? menu.find(([url]) => url === path || (url !== '/' && path.startsWith(url)))?.[0]);
  const active = current === '/cheapest/' ? current : product ? '/' : current;
  const isPlan = plans.some((p) => idOf(p) === path);
  const seoPlans = plans.map((p) => ({ ...p, planName: displayName(p) }));
  const link = ([url, text, name], dock = false) =>
    `<a href="${url}"${(dock ? active : current) === url ? ' aria-current="page"' : ''}>${name ? (products[name] ? logo(name) : icon(name)) : ''}${text}</a>`;
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} | AI 代充比价</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${origin}${path}"><link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${origin}${path}">
${seoHead({ path, title, description, market, plans: seoPlans })}
<script>try{document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'}catch{}</script>
<script>
if (location.origin === '${origin}') {
  window._hmt = window._hmt || [];
  const hm = document.createElement('script');
  hm.async = true;
  hm.src = 'https://hm.baidu.com/hm.js?4e5ec7fe4eede5a8e274d399cb034a1a';
  document.head.appendChild(hm);
}
</script>
<link rel="stylesheet" href="/assets/site.css"><script src="/assets/site.js" defer></script>
${isPlan ? '<link rel="stylesheet" href="/assets/decision.css"><script src="/assets/decision.js" defer></script>' : ''}
${content.includes('id="offers"') || content.includes('class="offer-low"') ? '<link rel="stylesheet" href="/assets/offers.css"><script type="module" src="/assets/offers.js"></script>' : ''}
${isPlan || ['/guides/', '/compare/', '/regions/'].some((prefix) => path.startsWith(prefix)) || path.endsWith('/cheapest/') ? '<link rel="stylesheet" href="/assets/explore.css">' : ''}</head>
<body><header><div class="wrap header">${brand}<span class="stamp"><i></i><span>${market.vendorCount} 家商家 · </span><time datetime="${market.generatedAt}" title="北京时间 ${beijing(market.generatedAt)}">${beijing(market.generatedAt).slice(5)} 更新</time></span>
<button id="search" aria-label="搜索套餐" aria-haspopup="dialog">${icon('search')}<span>搜索套餐</span><kbd>⌘ K</kbd></button><button id="theme" type="button" aria-label="切换深浅主题">${icon('moon')}${icon('sun')}</button></div>
<div class="bar"><nav class="wrap" aria-label="产品导航">${link(['/', '全部'])}${productLinks.map((item) => link(item)).join('')}<span class="divider"></span>${menu
    .slice(1)
    .map((item) => link(item))
    .join('')}<a href="${hvoy}/recharge/">Hvoy AI ${icon('out')}</a></nav></div></header>
${search(plans)}<nav class="dock" aria-label="快捷导航">${nav.map((item) => link(item, true)).join('')}</nav>
<main class="wrap"><p class="warning" hidden id="stale" data-time="${market.generatedAt}">这是 ${beijing(market.generatedAt)} 的历史快照，<a href="${hvoy}/recharge/">查看主站最新报价 ↗</a></p>${content}</main>
<footer class="wrap"><span>AI 代充比价 · 数据来自 <a href="${hvoy}/recharge/">Hvoy AI</a> · 官方参考 <a href="https://aiplanmap.github.io/">AIPlanMap</a> · 北京时间</span><a href="/history/">历史行情</a><a href="/regions/">地区报价</a><a href="/methodology/">统计口径与风险提示 ${icon('arrow')}</a></footer></body></html>`;
}

const premium = (plan) => (plan.usPriceCny ? 100 * (plan.medianCny / plan.usPriceCny - 1) : null);
function difference(plan) {
  const n = premium(plan);
  if (n === null) return '<span class="sub">暂无美区价</span>';
  if (Math.abs(n) < 0.05) return '<span class="sub">与美区持平</span>';
  return `<span class="delta ${n < 0 ? 'less' : 'more'}">${n < 0 ? '低' : '高'} ${Math.abs(n).toFixed(1)}%</span>`;
}
function sideList(title, plans, value) {
  return `<section><h2>${title}</h2>${plans.map((p) => `<a href="${idOf(p)}"><span>${escape(p.planName)}</span>${value(p)}</a>`).join('')}</section>`;
}
function sidebar(plans, history) {
  const ranked = plans.filter((p) => p.usPriceCny).sort((a, b) => premium(a) - premium(b));
  const yesterday = history.at(-2);
  const changes = yesterday
    ? plans.filter((p) => yesterday.medians[keyOf(p)] && p.medianCny !== yesterday.medians[keyOf(p)])
    : [];
  const price = (p) => `<span class="num">${money(p.medianCny)} ${difference(p)}</span>`;
  return `<aside class="sidebar"><div class="line"><h2>行情速览</h2><a href="/history/">历史 ${icon('arrow')}</a></div>
  ${changes.length ? sideList(`较 ${dayOf(yesterday.generatedAt).slice(5)} 中位价变化`, changes, (p) => `<span class="num ${p.medianCny < yesterday.medians[keyOf(p)] ? 'less' : 'more'}">${money(yesterday.medians[keyOf(p)])} → ${money(p.medianCny)}</span>`) : ''}
  ${sideList('中位价低于美区', ranked.filter((p) => premium(p) < 0).slice(0, 5), price)}
  ${sideList(
    '中位价高于美区',
    ranked
      .filter((p) => premium(p) > 0)
      .reverse()
      .slice(0, 5),
    price,
  )}
  <section><h2>选购与比价</h2><a href="/cheapest/">哪些地区的官方标价更低？ ${icon('arrow')}</a><a href="/compare/">对比不同套餐的月费 ${icon('arrow')}</a><a href="/regions/">按地区查询代充报价 ${icon('arrow')}</a><a href="/guides/recharge-safety/">卡密与代付链接怎么核实？ ${icon('arrow')}</a></section>
  <p>只统计本人账号单月代充。地区、开通方式与购买条件可能不同，低价不等于有保障。</p><a href="/methodology/">如何计算价格？ ${icon('arrow')}</a></aside>`;
}
function range(plan) {
  const width = plan.p75Cny - plan.p25Cny;
  const pos = width ? ((plan.medianCny - plan.p25Cny) / width) * 100 : 50;
  return `<span class="range" title="中间 50% 商家报价，圆点为中位价">${money(plan.p25Cny)}<i style="--pos:${pos.toFixed(1)}%"></i>${money(plan.p75Cny)}</span>`;
}
function row(plan, history) {
  const recent = history.filter(
    (d) => Date.parse(dayOf(history.at(-1).generatedAt)) - Date.parse(dayOf(d.generatedAt)) < 14 * 86400_000,
  );
  const floor = plan.official?.cheapest;
  const low = floor
    ? `<small title="已收录的最低官方月价 · ${escape(floor.channel)}">${escape(floor.name)} ${money(floor.priceCny)}</small>`
    : '';
  const gap = floor && Math.round(plan.medianCny * 100) - Math.round(floor.priceCny * 100);
  const vsLow = floor
    ? `<small>较低价区${gap === 0 ? '持平' : ` ${gap < 0 ? '−' : '+'}${money(Math.abs(gap) / 100)}`}</small>`
    : '';
  const showTrend = recent.filter((d) => d.medians[keyOf(plan)]).length > 1;
  return `<tr data-min="${plan.minCny}" data-median="${plan.medianCny}" data-vendors="${plan.vendorCount}" data-diff="${premium(plan) ?? ''}">
  <th scope="row"><a class="plan" href="${idOf(plan)}">${escape(plan.planName)}<small>${plan.vendorCount} 家 · 中位 ${money(plan.medianCny)} · ${Math.abs(premium(plan) ?? 0) >= 0.05 ? '较美区' : ''}${difference(plan)}</small>${floor ? `<small>官方低价 · ${escape(floor.name)} ${money(floor.priceCny)}</small>` : ''}</a></th>
  <td class="minimum">${money(plan.minCny)}${floorLink(plan.offers, idOf(plan))}</td><td>${money(plan.medianCny)}</td><td class="reference">${money(plan.usPriceCny)}${low}</td><td class="reference">${difference(plan)}${vsLow}</td>
  <td class="interval">${showTrend ? trend(plan, recent, true) : range(plan)}</td><td>${plan.vendorCount}<span class="sub"> / ${plan.offerCount}</span></td><td>${source(plan)}</td></tr>`;
}
function table(plans, history, category = false) {
  const key = plans[0].productKey;
  const sort = (field, text) => `<th><button data-sort="${field}">${text}</button></th>`;
  return `<section class="panel board">${category ? '' : `<div class="line board-title"><h2><a href="/${key}/">${logo(key)}${products[key].name} <small>${plans.length}</small></a></h2><a href="/${key}/">全部 ${plans.length} 个 ${icon('arrow')}</a></div>`}
  <table class="prices"><thead><tr><th>会员套餐</th>${sort('min', '最低月价')}${sort('median', '中位价')}<th>${plans.some((p) => p.official) ? '美区 / 官方低价' : '美区官方'}</th>${sort('diff', '中位比美区')}<th><a href="/methodology/">${history.length > 1 ? '14 天走势 / 区间' : '常见价格区间'} ${icon('info')}</a></th>${sort('vendors', '商家 / 报价')}<th>比价</th></tr></thead>
  <tbody>${plans.map((p) => row(p, history)).join('')}</tbody></table></section>`;
}
const directory = () =>
  `<section class="directory"><h2>按产品查看</h2>${Object.entries(products)
    .map(([key, p]) => `<a href="/${key}/">${logo(key)}${p.name} 代充价格 ${icon('arrow')}</a>`)
    .join('')}</section>`;
export function home(data, plans, history) {
  return `<div class="home-title line"><h1>AI 会员代充与官方价格对比</h1><span>${plans.length} 个套餐 · ${count(data.offerCount)} 条本人账号月付报价</span></div>
  <div class="market"><div>${['chatgpt', 'gemini', 'claude', 'grok-x']
    .map((key) =>
      table(
        plans.filter((p) => p.productKey === key),
        history,
      ),
    )
    .join(
      '',
    )}<p class="footnote">官方低价指已收录的同档月付标价，不代表所有账号都可以购买。<a href="/methodology/">查看数据说明</a></p></div>${sidebar(plans, history)}</div>`;
}
const back = (url = '/', text = '价格总览') => `<a class="back" href="${url}">${icon('back')}${text}</a>`;
export function productPage(product, plans, history) {
  const key = product.productKey,
    name = products[key].name;
  const rail = `<aside class="rail"><h2>${name} 规格</h2><a href="/${key}/" aria-current="page">全部规格 <span>${plans.length}</span></a>${plans.map((p) => `<a href="${idOf(p)}">${escape(p.planName)}</a>`).join('')}</aside>`;
  const prices = plans.filter((p) => p.usPriceCny);
  const featured = prices.toSorted((a, b) => Math.abs(premium(b)) - Math.abs(premium(a)))[0];
  const guides = {
    chatgpt: [
      '个人直充和团队席位价格能一起比吗？',
      '不能。团队席位由管理员管理，并不等于个人订阅。要保留原账号和续费权限，请先确认交付类型。',
      'chatgpt-account-types',
    ],
    claude: [
      'Claude 续费比美区贵，升级会更省吗？',
      '先算同档续费差额，再确认升级生效日期和原订阅能否抵扣。不同档的差价不能当成同档代充费。',
      'claude-renewal',
    ],
    gemini: [
      'Gemini 代充和 Google AI 月费如何对应？',
      '按 Google 账号内的订阅档位核实，特别要区分 Ultra 100、Ultra 200 与家庭组邀请，再比较同区同档价格。',
      'region-pricing',
    ],
    'grok-x': [
      'Grok 续费应该对照哪个价格？',
      '在原购买入口核对账号、档位和实际扣款周期。即使名称相近，也不要把另一渠道的促销价当成下一期月费。',
      'monthly-cost',
    ],
  };
  const [question, answer, guide] = guides[key];
  return `<div class="category">${rail}<div><div class="heading"><div class="line">${logo(key)}<div><h1>${name} 会员订阅代充比价</h1><p>${plans.length} 种规格 · ${product.vendorCount} 家商家 · ${product.offerCount} 条本人账号月付报价</p></div></div></div>
  ${table(plans, history, true)}<p class="market-links"><a href="/${key}/cheapest/">${name} 怎么买更便宜？ ${icon('arrow')}</a><a href="/compare/">套餐对比 ${icon('arrow')}</a></p><section class="panel article"><h2>${name} 哪个套餐差价大？</h2>
  ${prices.map((p) => `<p><a href="${idOf(p)}">${escape(p.planName)}</a> 的中间 50% 商家报价为 ${money(p.p25Cny)}–${money(p.p75Cny)}，中位价${Math.abs(premium(p)) < 0.05 ? '与美区持平' : `比美区${difference(p)}`}。</p>`).join('')}
  <p>点击套餐查看不同地区、开通方式的价格，或输入商家给你的报价进行比较。</p></section>
  <section class="panel article"><h2>${name} 选购问答</h2><details><summary>${question}</summary><p>${answer} <a href="/guides/${guide}/">查看详细说明</a></p></details>
  ${featured ? `<details><summary>${name} 哪个套餐和美区月费的相对差距最大？</summary><p><a href="${idOf(featured)}">${escape(featured.planName)}</a> 的代充中位价为 ${money(featured.medianCny)}，美区官方参考价为 ${money(featured.usPriceCny)}，两者相差 ${money(Math.abs(featured.medianCny - featured.usPriceCny))}。这里只比较有美区报价的套餐。</p></details>` : ''}</section></div></div>`;
}
function dailyPrices(points) {
  const rows = points
    .toReversed()
    .map(
      ({ day, price, ref }) =>
        `<tr><th scope="row">${day}</th><td>${money(price)}</td><td>${money(ref?.us)}</td><td>${ref?.floor ? `${ref.code} ${money(ref.floor)}<small>标价 ${ref.date}</small>` : '—'}</td></tr>`,
    );
  return `<details class="daily"><summary>每日明细 · 代充中位与官方参考价</summary><p>按当日观察记录。地区代码指已收录最低官方月价所在地区，未收录不补价。</p><table><thead><tr><th>记录日</th><th>代充中位</th><th>美区官方</th><th>官方低价</th></tr></thead><tbody>${rows.join('')}</tbody></table></details>`;
}
function trend(plan, history, compact = false) {
  const points = history
    .filter((d) => keyOf(plan) in d.medians)
    .map((d) => ({ day: dayOf(d.generatedAt), price: d.medians[keyOf(plan)], ref: d.official?.[keyOf(plan)] }));
  const last = points.at(-1);
  if (points.length < 2)
    return `<p>首次记录于 ${last.day}，中位价 ${money(last.price)}。有第二天的报价后显示曲线。</p>${dailyPrices(points)}`;
  const min = Math.min(...points.map((x) => x.price)),
    max = Math.max(...points.map((x) => x.price));
  const start = Date.parse(points[0].day),
    span = Date.parse(last.day) - start;
  const x = (d) => 10 + (660 * (Date.parse(d.day) - start)) / span;
  const y = (d) => (min === max ? 70 : 120 - (100 * (d.price - min)) / (max - min));
  const lines = points
    .map((d, i) => {
      const consecutive = i && Date.parse(d.day) - Date.parse(points[i - 1].day) === 86400_000;
      return `${consecutive ? 'L' : 'M'}${x(d)},${y(d)}`;
    })
    .join(' ');
  if (compact) {
    const change = (last.price / points[0].price - 1) * 100;
    return `<a class="spark ${change < 0 ? 'less' : change > 0 ? 'more' : 'sub'}" href="${idOf(plan)}" title="${points[0].day} 至 ${last.day} 中位价变化">${change > 0 ? '+' : ''}${change.toFixed(1)}%<svg viewBox="0 0 680 140"><path d="${lines}" fill="none" stroke="currentColor" stroke-width="10"/>${points.map((p) => `<circle cx="${x(p)}" cy="${y(p)}" r="10" fill="currentColor"/>`).join('')}</svg></a>`;
  }
  const startPrice = points[0].price;
  const change = Math.round(last.price * 100) - Math.round(startPrice * 100);
  const movement =
    change === 0 ? '与首日持平' : `较首日${change < 0 ? '下降' : '上涨'} ${money(Math.abs(change) / 100)}`;
  return `<p>${points[0].day} 至 ${last.day} · ${points.length} 天有记录 · 最低 ${money(min)}，最高 ${money(max)}。最近一次为 ${money(last.price)}，${movement}。</p>
  <div class="plot-box"><svg class="plot" viewBox="0 0 680 140" tabindex="0" role="img" aria-label="每日代充中位价走势，可用方向键查看明细"><path d="${lines}" fill="none" stroke="currentColor" vector-effect="non-scaling-stroke" stroke-width="2"/>${points.map((d) => `<circle cx="${x(d)}" cy="${y(d)}" r="4" fill="currentColor"><title>${d.day} · ${money(d.price)}</title></circle>`).join('')}<line y1="0" y2="140" stroke="currentColor" stroke-width="1" visibility="hidden"/></svg><output aria-live="polite"></output></div>
  ${dailyPrices(points)}`;
}
export function detail(market, plan, history, plans) {
  const title = escape(displayName(plan));
  return `${back(`/${plan.productKey}/`, `${products[plan.productKey].name} 全部套餐`)}<div class="heading"><div><h1 class="line">${logo(plan.productKey)}${title} 代充价格</h1><p>${plan.vendorCount} 家商家 · ${plan.offerCount} 条月付报价 · ${beijing(market.generatedAt)} 更新</p></div>${source(plan, '查看商家报价')}</div>
  ${decision(plan, offerPanel(plan.offers, source(plan, '到主站核对本套餐')))}
  <section class="panel article"><h2>${icon('chart')} 近 90 天代充中位价</h2>${trend(plan, history)}</section>
  ${relatedComparisons(plan, plans)}${planFaq(plan)}${directory()}`;
}
export function historyPage(plans, history) {
  return `<div class="heading"><div><h1>历史价格走势</h1><p>按北京时间保留近 90 天每天最后一份中位价，缺失日期不补价。</p></div></div><div class="split">${plans.map((p) => `<section class="panel article"><h2><a class="line" href="${idOf(p)}">${logo(p.productKey)}${escape(p.planName)} ${icon('arrow')}</a></h2>${trend(p, history)}</section>`).join('')}</div>`;
}
export function article(title, sections) {
  return `<article class="panel article prose"><h1>${title}</h1>${sections.map(([q, a]) => `<h2>${q}</h2><p>${a}</p>`).join('')}${back()}</article>`;
}
