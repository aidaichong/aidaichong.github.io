import { dayOf, modes } from './market.mjs';
import { displayName } from './official.mjs';

const escape = (s) =>
  String(s).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const currency = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (n) => `¥${currency.format(n)}`;
const interval = (p) => `${money(p.p25Cny)}–${money(p.p75Cny)}`;
const byVendors = (a, b) => b.vendorCount - a.vendorCount;
const source = (r) => [r.channel, r.native].filter(Boolean).join(' · ');
const advice = {
  redeem_code: '核对兑换入口、有效期和适用账号',
  payment_link: '核对收款方、链接域名和自动续费',
  session_token: '登录凭证可被用于访问账号，勿提供',
  account_id: '核对账号 ID，不附带验证码',
  account_password: '交出密码可能失去账号控制权，勿提供',
  unknown: '付款前问清是否需要登录你的账号',
};

const hasPrice = (r) => Number.isFinite(r?.priceCny) && r.priceCny > 0;
function references(plan) {
  const official = plan.official;
  const cheapest = hasPrice(official?.cheapest) ? official.cheapest : null;
  const us = hasPrice(official?.us)
    ? official.us
    : plan.usPriceCny
      ? { code: 'US', name: '美国', priceCny: plan.usPriceCny }
      : null;
  const prices = new Map((official?.regions ?? []).filter(hasPrice).map((r) => [r.code, r]));
  if (cheapest) prices.set(cheapest.code, cheapest);
  if (us) prices.set('US', us);
  return { cheapest, us, prices };
}

function delta(price, official) {
  const diff = Math.round(price * 100) - Math.round(official * 100);
  return diff ? `${diff < 0 ? '低' : '高'} ${money(Math.abs(diff) / 100)}` : '持平';
}

function conclusion(plan, { cheapest, us }) {
  const comparisons = [];
  const versus = (label, r) => {
    const change = delta(plan.medianCny, r.priceCny);
    return `${change === '持平' ? '与' : '比'}${label}${change}`;
  };
  if (cheapest && !(us && cheapest.code === 'US'))
    comparisons.push(versus(`已收录的最低官方标价（${cheapest.name}）`, cheapest));
  if (us) comparisons.push(versus('美区官方参考价', us));
  if (!comparisons.length) comparisons.push(`最低报价为 ${money(plan.minCny)}`);
  return `${displayName(plan)} 本人账号单月代充中位价为 ${money(plan.medianCny)}，${comparisons.join('，')}。`;
}

// One price axis, with separate marker lanes even when two references coincide.
function ruler(plan, { cheapest, us }) {
  const values = [plan.p25Cny, plan.p75Cny, cheapest?.priceCny, us?.priceCny].filter(Number.isFinite);
  const min = Math.min(...values),
    max = Math.max(...values);
  if (min === max || plan.vendorCount < 2) return '';
  const percent = (span) => `${((span / (max - min)) * 100).toFixed(3)}%`;
  const pos = (n) => percent(n - min);
  const mark = (type, n, text) =>
    `<span class="pin ${type}" style="--x:${pos(n)}" tabindex="0" role="img" aria-label="${escape(text)}"><i></i><span>${escape(text)}</span></span>`;
  return `<div class="price-ruler" role="group" aria-label="月价标尺，横向色带为代充常见区间">
    ${money(min)}<div class="price-track">
      ${cheapest ? mark('floor-pin', cheapest.priceCny, `${cheapest.name}官方 ${money(cheapest.priceCny)}`) : ''}
      ${mark('median-pin', plan.medianCny, `代充中位 ${money(plan.medianCny)} · 常见 ${interval(plan)}`)}
      ${us ? mark('us-pin', us.priceCny, `美区参考 ${money(us.priceCny)}`) : ''}
      <span class="price-band" style="left:${pos(plan.p25Cny)};right:${percent(max - plan.p75Cny)}"></span>
    </div>${money(max)}</div>`;
}

function atlasLink(official, label) {
  return /^https:\/\/aiplanmap\.github\.io\//.test(official?.url)
    ? `<a href="${escape(official.url)}" target="_blank" rel="noopener noreferrer">${label} ↗</a>`
    : '';
}

function referenceNote(plan, { cheapest, us }) {
  if (!cheapest && !us) return '暂无官方价格参考，仅展示本人账号单月代充报价。';
  const date = plan.official?.generatedAt;
  const snapshot = Number.isFinite(Date.parse(date)) ? `官方标价快照：${dayOf(date)}。` : '';
  const link = atlasLink(plan.official, 'AIPlanMap');
  const alias =
    link && plan.productKey === 'claude' && plan.planKey === 'max-20x-monthly'
      ? 'Claude Max 20x 在 AIPlanMap 标注为 Claude Ultra。'
      : '';
  const sources = [cheapest, us].filter((r, i) => r && (r.tax || r.fx) && (!i || r.code !== cheapest?.code));
  const sharedFx = sources.length === 2 && sources[0].fx && sources[0].fx === sources[1].fx;
  const terms = sources.map((r) =>
    [r.code === 'US' ? '美区' : r.name, r.channel, r.tax, !sharedFx && r.fx ? `汇率日期 ${r.fx}` : '']
      .filter(Boolean)
      .join(' '),
  );
  if (sharedFx) terms.push(`汇率日期 ${sources[0].fx}`);
  return `${link ? `来源：${link} · ` : ''}${snapshot}${terms.length ? `${escape(terms.join('；'))}。` : ''}${alias}实际支付金额及订阅资格以官方结算页为准。`;
}

function summary(plan, refs) {
  const { cheapest, us } = refs;
  const item = (type, label, value, detail) =>
    `<div class="${type}"><dt><i></i>${label}</dt><dd>${money(value)}<small> / 月</small></dd><dd>${escape(detail)}</dd></div>`;
  const note =
    plan.vendorCount > 1 ? `常见 ${interval(plan)} · 最低 ${money(plan.minCny)}` : '仅一家商家，无法判断常见区间';
  return `<section class="panel decision-summary" aria-label="单月价格对照">
    <p>${escape(conclusion(plan, refs))}</p>
    <dl class="price-keys">
      ${cheapest ? item('floor-pin', '已收录最低官方标价', cheapest.priceCny, [cheapest.name, source(cheapest)].filter(Boolean).join(' · ')) : ''}
      ${item('median-pin', `代充中位价 · ${plan.vendorCount} 家`, plan.medianCny, note)}
      ${us ? item('us-pin', '美区官方参考价', us.priceCny, source(us) || '来自代充行情快照') : ''}
    </dl>
    ${ruler(plan, refs)}
    <p class="sub">${referenceNote(plan, refs)}</p>
  </section>`;
}

function checker(plan, { cheapest, us, prices }, groups) {
  const sample = (r) => `data-low="${r.p25Cny}" data-high="${r.p75Cny}" data-count="${r.vendorCount}"`;
  const option = (r, stats) =>
    `<option value="${escape(r.code)}" data-official="${prices.get(r.code)?.priceCny ?? ''}" ${stats ? sample(stats) : ''}>${escape(r.name)}</option>`;
  const offered = new Set(groups.map((r) => r.code));
  const other = [...prices.values()].filter((r) => !offered.has(r.code));
  return `<section class="panel checker"><div><h2>这个报价贵吗？</h2><p>输入本人账号的单月报价，可按商家标注地区比较。</p></div>
    <form ${sample(plan)} data-us="${us?.priceCny ?? ''}" data-floor="${cheapest?.priceCny ?? ''}" data-country="${escape(cheapest?.name ?? '')}">
      <label class="input">¥<input type="number" min="0.01" max="99999999" step="0.01" required inputmode="decimal" placeholder="每月价格" aria-label="单月报价（元）"></label>
      <select aria-label="商家标注地区"><option value="">不限地区</option>${groups
        .filter((r) => r.code)
        .map((r) => option(r, r))
        .join('')}
      ${other.length ? `<optgroup label="仅有官方标价">${other.map((r) => option(r)).join('')}</optgroup>` : ''}</select>
      <button type="submit">比一比</button>
    </form><output aria-live="polite"></output></section>`;
}

function officialList(official) {
  if (!hasPrice(official?.cheapest) || !official.regions?.length) return '';
  const top = official.regions
    .filter(hasPrice)
    .sort((a, b) => a.priceCny - b.priceCny)
    .slice(0, 5);
  if (!top.length) return '';
  const link = atlasLink(official, '查看完整官方地区价格');
  return `<details><summary>已收录官方标价最低的 ${top.length} 个地区</summary>${top.map((r) => `<p>${escape(r.name)} · ${money(r.priceCny)} · ${escape(source(r))}</p>`).join('')}${link}</details>`;
}

function regionTable(plan, { prices }, groups) {
  const columns = ['标注地区', '官方标价', '代充最低', '代充中位', '中位较官方', '商家'];
  const row = (r) => {
    const ref = r.code && prices.get(r.code);
    const cells = [
      ref ? `${money(ref.priceCny)}<small>${escape(ref.channel || '美区参考')}</small>` : '—',
      money(r.minCny),
      money(r.medianCny),
      ref ? delta(r.medianCny, ref.priceCny) : '—',
      `${r.vendorCount} 家`,
    ];
    return `<tr><th scope="row">${escape(r.name)}</th>${cells.map((cell, i) => `<td data-label="${columns[i + 1]}">${cell}</td>`).join('')}</tr>`;
  };
  return `<section class="panel breakdown decision-regions"><h2>同地区官方标价与代充月价</h2>
    <table><thead><tr>${columns.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${groups.map(row).join('')}</tbody></table>
    <p class="sub">按商家标注的地区匹配。未标注或未收录的地区不计算差额。</p>${officialList(plan.official)}</section>`;
}

function methods(plan) {
  const row = (r) =>
    `<tr><th scope="row">${modes[r.mode]}<small>${advice[r.mode]}</small></th><td>${r.vendorCount} 家</td><td>${money(r.minCny)}</td><td>${money(r.medianCny)}</td></tr>`;
  return `<section class="panel breakdown decision-methods"><h2>开通方式与账号风险</h2>
    <table><thead><tr><th>方式与注意事项</th><th>商家</th><th>最低月价</th><th>中位月价</th></tr></thead>
    <tbody>${plan.fulfillments.toSorted(byVendors).map(row).join('')}</tbody></table></section>`;
}

export function decision(plan, offers = '') {
  const refs = references(plan);
  const groups = plan.regions.toSorted(byVendors);
  return `${summary(plan, refs)}${checker(plan, refs, groups)}${offers}
    <div class="split decision-tables">${regionTable(plan, refs, groups)}${methods(plan)}</div>
    <p class="footnote">每组按商家最低月报价统计，同一商家可出现在多个分组中。常见区间为中间 50%（P25–P75），样本少时参考有限。报价不等于成交价。不要向第三方发送密码、验证码或登录凭证。</p>`;
}

export function planFaq(plan) {
  const title = displayName(plan);
  const { cheapest, us } = references(plan);
  const ref = cheapest ?? us;
  const group = plan.fulfillments.toSorted(byVendors)[0];
  const questions = [
    [
      `${title} 本人账号代充一个月多少钱？`,
      `在 ${plan.offerCount} 条月付报价中，按 ${plan.vendorCount} 家商家各自的最低价计算，中位价为 ${money(plan.medianCny)}${plan.vendorCount > 1 ? `，中间 50% 的报价为 ${interval(plan)}` : ''}。`,
    ],
  ];
  if (ref)
    questions.push([
      `${title} 的${cheapest ? '已收录最低官方标价' : '美区官方参考价'}是多少？`,
      `${ref.name}${source(ref) ? `（${source(ref)}）` : ''}月价折合 ${money(ref.priceCny)}，代充中位价与之相比${delta(plan.medianCny, ref.priceCny)}。地区标价不代表你的账号符合该地区的购买条件。`,
    ]);
  questions.push(
    [
      `${title} 报价低于 ${money(cheapest?.priceCny ?? plan.minCny)} 要核实什么？`,
      `这是本次收录的${cheapest ? '最低官方月价' : '最低代充月报价'}，不是安全门槛。先确认是否在本人账号开通完整一个月，排除共享账号、试用或仅首月优惠，再问清续费和退款条件。`,
    ],
    [
      `${title} 哪种开通方式的商家最多？`,
      `按开通方式分组，${modes[group.mode]}有 ${group.vendorCount} 家商家，月报价中位数为 ${money(group.medianCny)}。${advice[group.mode]}。`,
    ],
  );
  const schema = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity: questions.map(([name, text]) => ({
      '@type': 'Question',
      name,
      acceptedAnswer: { '@type': 'Answer', text },
    })),
  };
  return `<section class="panel article decision-faq"><h2>${escape(title)} 代充常见问题</h2>${questions.map(([q, a]) => `<details><summary>${escape(q)}</summary><p>${escape(a)}</p></details>`).join('')}</section>
    <script type="application/ld+json">${JSON.stringify(schema).replaceAll('<', '\\u003c')}</script>`;
}
