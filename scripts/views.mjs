import { products, modes, hvoy, origin, idOf, keyOf, quoteUrl, dayOf, beijing, listPlans } from './market.mjs';

const escape = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const money = (n) =>
  n == null ? '—' : `¥${n.toLocaleString('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
const count = (n) => n.toLocaleString('zh-CN');
const icons = {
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
const logo = (key) =>
  `<span class="logo ${key}"><img width="22" height="22" src="/assets/${key}.svg" alt=""></span>`;
const brand =
  '<a class="brand" href="/"><img width="34" height="34" src="/assets/mark.svg" alt="">AI 代充比价</a>';
const source = (plan, text = '看报价') =>
  `<a class="quote" href="${escape(quoteUrl(plan))}" target="_blank" rel="noopener noreferrer">${text} ${icon('out')}</a>`;
const nav = [
  ['/', '订阅比价', 'compare'],
  ['/history/', '历史走势', 'chart'],
  ['/guides/', '选购指南', 'guide'],
  ['/methodology/', '数据说明', 'info'],
];
const productLinks = Object.entries(products).map(([key, p]) => [`/${key}/`, p.name, key]);
function search(market) {
  return `<dialog id="finder" aria-label="搜索套餐"><div class="line">${icon('search')}<input type="search" placeholder="搜索产品、套餐，例如 Plus" aria-label="搜索套餐" autofocus><button aria-label="关闭搜索">Esc</button></div>
  <div class="results">${listPlans(market)
    .map(
      (p) =>
        `<a href="${idOf(p)}" data-tags="${products[p.productKey].name}">${logo(p.productKey)}${escape(p.planName)}<span>${money(p.minCny)} 起</span></a>`,
    )
    .join('')}<p hidden>没有匹配的套餐</p></div></dialog>`;
}
export function layout(path, title, description, content, market) {
  const active = nav.find(([url]) => url !== '/' && path.startsWith(url))?.[0] || '/';
  const current = productLinks.find(([url]) => path.startsWith(url))?.[0] || active;
  const link = ([url, text, name], dock = false) =>
    `<a href="${url}"${(dock ? active : current) === url ? ' aria-current="page"' : ''}>${name ? (products[name] ? logo(name) : icon(name)) : ''}${text}</a>`;
  return `<!doctype html><html lang="zh-CN"><head>
<meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>${escape(title)} | AI 代充比价</title><meta name="description" content="${escape(description)}">
<link rel="canonical" href="${origin}${path}"><link rel="icon" href="/assets/mark.svg" type="image/svg+xml">
<meta property="og:title" content="${escape(title)}"><meta property="og:description" content="${escape(description)}"><meta property="og:url" content="${origin}${path}">
<script>try{document.documentElement.dataset.theme=localStorage.getItem('theme')||'light'}catch{}</script>
<link rel="stylesheet" href="/assets/site.css"><script src="/assets/site.js" defer></script></head>
<body><header><div class="wrap header">${brand}<span class="stamp"><i></i><span>${market.vendorCount} 家商家 · </span><time datetime="${market.generatedAt}" title="北京时间 ${beijing(market.generatedAt)}">${beijing(market.generatedAt).slice(5)} 更新</time></span>
<button id="search" aria-label="搜索套餐" aria-haspopup="dialog">${icon('search')}<span>搜索套餐</span><kbd>⌘ K</kbd></button><button id="theme" type="button" aria-label="切换深浅主题">${icon('moon')}${icon('sun')}</button></div>
<div class="bar"><nav class="wrap" aria-label="产品导航">${link(['/', '全部'])}${productLinks.map((item) => link(item)).join('')}<span class="divider"></span>${nav
    .slice(1)
    .map((item) => link(item))
    .join('')}<a href="${hvoy}/recharge/">Hvoy AI ${icon('out')}</a></nav></div></header>
${search(market)}<nav class="dock" aria-label="快捷导航">${nav.map((item) => link(item, true)).join('')}</nav>
<main class="wrap"><p class="warning" hidden id="stale" data-time="${market.generatedAt}">这是 ${beijing(market.generatedAt)} 的历史快照，<a href="${hvoy}/recharge/">查看主站最新报价 ↗</a></p>${content}</main>
<footer class="wrap"><span>AI 代充比价 · 数据来自 <a href="${hvoy}/recharge/">Hvoy AI</a> · 北京时间</span><a href="/methodology/">统计口径与风险提示 ${icon('arrow')}</a></footer></body></html>`;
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
  ${sideList('报价商家最多', plans.toSorted((a, b) => b.vendorCount - a.vendorCount).slice(0, 5), (p) => `<span class="num">${p.vendorCount} 家</span>`)}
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
  const showTrend = recent.filter((d) => d.medians[keyOf(plan)]).length > 1;
  return `<tr data-min="${plan.minCny}" data-median="${plan.medianCny}" data-vendors="${plan.vendorCount}" data-diff="${premium(plan) ?? ''}">
  <th scope="row"><a class="plan" href="${idOf(plan)}">${escape(plan.planName)}<small>${plan.vendorCount} 家 · 中位 ${money(plan.medianCny)} · 较美区${difference(plan)}</small></a></th>
  <td class="minimum">${money(plan.minCny)}</td><td>${money(plan.medianCny)}</td><td>${money(plan.usPriceCny)}</td><td>${difference(plan)}</td>
  <td class="interval">${showTrend ? trend(plan, recent, true) : range(plan)}</td><td>${plan.vendorCount}<span class="sub"> / ${plan.offerCount}</span></td><td>${source(plan)}</td></tr>`;
}
function table(plans, history, category = false) {
  const key = plans[0].productKey;
  const sort = (field, text) => `<th><button data-sort="${field}">${text}</button></th>`;
  return `<section class="panel board">${category ? '' : `<div class="line board-title"><h2><a href="/${key}/">${logo(key)}${products[key].name} <small>${plans.length}</small></a></h2><a href="/${key}/">全部 ${plans.length} 个 ${icon('arrow')}</a></div>`}
  <table class="prices"><thead><tr><th>会员套餐</th>${sort('min', '最低月价')}${sort('median', '中位价')}<th>美区官方</th>${sort('diff', '中位比美区')}<th><a href="/methodology/">${history.length > 1 ? '14 天走势 / 区间' : '常见价格区间'} ${icon('info')}</a></th>${sort('vendors', '商家 / 报价')}<th>比价</th></tr></thead>
  <tbody>${plans.map((p) => row(p, history)).join('')}</tbody></table></section>`;
}
const directory = () =>
  `<section class="directory"><h2>按产品查看</h2>${Object.entries(products)
    .map(([key, p]) => `<a href="/${key}/">${logo(key)}${p.name} 代充价格 ${icon('arrow')}</a>`)
    .join('')}</section>`;
export function home(data, plans, history) {
  return `<div class="home-title line"><h1>AI 会员订阅代充比价</h1><span>${plans.length} 个套餐 · ${count(data.offerCount)} 条本人账号月付报价</span></div>
  <div class="market"><div>${['chatgpt', 'gemini', 'claude', 'grok-x']
    .map((key) =>
      table(
        plans.filter((p) => p.productKey === key),
        history,
      ),
    )
    .join('')}</div>${sidebar(plans, history)}</div>`;
}
const back = (url = '/', text = '价格总览') => `<a class="back" href="${url}">${icon('back')}${text}</a>`;
export function productPage(product, plans, history) {
  const key = product.productKey,
    name = products[key].name;
  const rail = `<aside class="rail"><h2>${name} 规格</h2><a href="/${key}/" aria-current="page">全部规格 <span>${plans.length}</span></a>${plans.map((p) => `<a href="${idOf(p)}">${escape(p.planName)}</a>`).join('')}</aside>`;
  const prices = plans.filter((p) => p.usPriceCny);
  return `<div class="category">${rail}<div><div class="heading"><div class="line">${logo(key)}<div><h1>${name} 会员订阅代充比价</h1><p>${plans.length} 种规格 · ${product.vendorCount} 家商家 · ${product.offerCount} 条本人账号月付报价</p></div></div></div>
  ${table(plans, history, true)}<section class="panel article"><h2>${name} 哪个套餐差价大？</h2>
  ${prices.map((p) => `<p><a href="${idOf(p)}">${escape(p.planName)}</a> 的中间 50% 商家报价为 ${money(p.p25Cny)}–${money(p.p75Cny)}，中位价较美区官方价${difference(p)}。</p>`).join('')}
  <p>点击套餐查看不同地区、开通方式的价格，或输入商家给你的报价进行比较。</p></section>
  <section class="panel article"><h2>常见问题</h2><details><summary>为什么同一套餐有多个价格？</summary><p>商家可能标注不同订阅地区，或采用卡密、代付等不同开通方式。先确认地区、期限和续费条件，再对比同一组价格。</p></details><details><summary>报价里包含成品号吗？</summary><p>不包含。这里只比较在你自己账号上开通的单月会员，不把成品号和多年优惠折算成月价。</p></details><details><summary>商家数为什么比报价数少？</summary><p>同一商家可能提供多种报价。计算套餐中位价时，每家商家只取其最低月报价。</p></details></section></div></div>`;
}
function breakdown(title, groups, name) {
  return `<section class="panel breakdown"><h2>${title}</h2><table><thead><tr><th>分类</th><th>商家</th><th>最低价</th><th>中位价</th></tr></thead><tbody>${groups
    .toSorted((a, b) => b.vendorCount - a.vendorCount)
    .map(
      (x) =>
        `<tr><th scope="row">${escape(name(x))}</th><td>${x.vendorCount} 家</td><td>${money(x.minCny)}</td><td>${money(x.medianCny)}</td></tr>`,
    )
    .join('')}</tbody></table></section>`;
}
function trend(plan, history, compact = false) {
  const points = history
    .filter((d) => keyOf(plan) in d.medians)
    .map((d) => ({ day: dayOf(d.generatedAt), price: d.medians[keyOf(plan)] }));
  const last = points.at(-1);
  if (points.length < 2)
    return `<p>首次记录于 ${last.day}，中位价 ${money(last.price)}。有第二天的报价后显示曲线。</p>`;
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
  return `<p>${points[0].day} 至 ${last.day} · ${points.length} 天有记录 · 最低 ${money(min)}，最高 ${money(max)}</p>
  <svg class="plot" viewBox="0 0 680 140" role="img" aria-label="每日中位价走势"><path d="${lines}" fill="none" stroke="currentColor" stroke-width="3"/>${points.map((d) => `<circle cx="${x(d)}" cy="${y(d)}" r="3.5" fill="currentColor"><title>${d.day} · ${money(d.price)}</title></circle>`).join('')}</svg>
  <details><summary>查看每日中位价</summary>${points
    .reverse()
    .map((d) => `<p>${d.day}　${money(d.price)}</p>`)
    .join('')}</details>`;
}
export function detail(market, plan, history) {
  const title = escape(plan.planName);
  return `${back(`/${plan.productKey}/`, `${products[plan.productKey].name} 全部套餐`)}<div class="heading"><div><h1 class="line">${logo(plan.productKey)}${title} 代充价格</h1><p>${plan.vendorCount} 家商家 · ${plan.offerCount} 条月付报价 · ${beijing(market.generatedAt)} 更新</p></div>${source(plan, '查看实时商家报价')}</div>
  <section class="panel summary">${[
    ['中位价', money(plan.medianCny)],
    ['最低报价', money(plan.minCny)],
    ['常见区间', range(plan)],
    ['美区官方价', money(plan.usPriceCny)],
  ]
    .map(([k, v]) => `<div><span>${k}</span><strong>${v}</strong></div>`)
    .join('')}</section>
  <section class="panel checker"><div><h2>这个报价贵吗？</h2><p>输入 ${title} 单月报价，与 ${plan.vendorCount} 家商家比较。</p></div><form data-low="${plan.p25Cny}" data-high="${plan.p75Cny}"><label class="input">¥<input type="number" min="0.01" max="99999999" step="0.01" required placeholder="每月价格" aria-label="单月报价（元）"></label><button>比一比</button></form><output aria-live="polite"></output></section>
  <div class="split">${breakdown('按标注地区', plan.regions, (x) => x.name)}${breakdown('按开通方式', plan.fulfillments, (x) => modes[x.mode])}</div>
  <p class="footnote">同一商家可出现在多个分组中。报价不等于成交价，低价不代表安全。不要向第三方发送密码、验证码或登录凭证。</p>
  <section class="panel article"><h2>${icon('chart')} 近 90 天中位价</h2>${trend(plan, history)}</section>${directory()}`;
}
export function historyPage(plans, history) {
  return `<div class="heading"><div><h1>历史价格走势</h1><p>按北京时间保留近 90 天每天最后一份中位价，缺失日期不补价。</p></div></div><div class="split">${plans.map((p) => `<section class="panel article"><h2><a class="line" href="${idOf(p)}">${logo(p.productKey)}${escape(p.planName)} ${icon('arrow')}</a></h2>${trend(p, history)}</section>`).join('')}</div>`;
}
export function article(title, sections) {
  return `<article class="panel article prose"><h1>${title}</h1>${sections.map(([q, a]) => `<h2>${q}</h2><p>${a}</p>`).join('')}${back()}</article>`;
}
