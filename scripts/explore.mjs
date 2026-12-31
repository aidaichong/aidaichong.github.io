import { dayOf, idOf, keyOf, modes, products } from './market.mjs';
import { displayName } from './official.mjs';

const escape = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const valid = (price) => Number.isFinite(price) && price > 0;
const currency = new Intl.NumberFormat('zh-CN', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
const money = (price) => `¥${currency.format(price)}`;
const name = (p) => escape(displayName(p));
const planLink = (p) => `<a href="${escape(idOf(p))}">${name(p)}</a>`;
const cents = (price) => Math.round(price * 100);
function difference(value, reference) {
  const gap = cents(value) - cents(reference);
  return gap === 0 ? '持平' : `${gap > 0 ? '高' : '低'} ${money(Math.abs(gap) / 100)}`;
}

const lowest = (p) => (valid(p.official?.cheapest?.priceCny) ? p.official.cheapest : null);
function us(p) {
  if (valid(p.official?.us?.priceCny)) return p.official.us;
  return valid(p.usPriceCny) ? { code: 'US', name: '美国', priceCny: p.usPriceCny } : null;
}
function local(p, code) {
  if (code === 'US' && us(p)) return us(p);
  return [...(p.official?.regions ?? []), lowest(p)].find((r) => r?.code === code && valid(r.priceCny));
}
function officialPrice(row, withName = true) {
  const details = [withName && row.name, row.native, row.channel].filter(Boolean).map(escape);
  return `${money(row.priceCny)}${details.length ? `<small>${details.join(' · ')}</small>` : ''}`;
}
function officialDate(p) {
  const iso = p.official?.generatedAt;
  return Number.isFinite(Date.parse(iso)) ? `<small>官方价快照 · ${dayOf(iso)}</small>` : '';
}
function links(items, current) {
  return `<div class="xp-links">${items.map(([path, label]) => `<a href="${path}"${path === current ? ' aria-current="page"' : ''}>${escape(label)}</a>`).join('')}</div>`;
}
function heading(title, intro) {
  return `<div class="heading"><div><h1>${escape(title)}</h1><p>${escape(intro)}</p></div></div>`;
}
const related = [
  ['/cheapest/', '低价怎么买'],
  ['/compare/', '套餐对比'],
  ['/regions/', '地区报价'],
  ['/guides/', '选购指南'],
  ['/methodology/', '数据说明'],
];

const plus = 'chatgpt/plus-monthly';
const pro = 'claude/pro-monthly';
const gemini = 'gemini/ai-pro';
const pairs = [
  [
    'chatgpt-plus-vs-claude-pro',
    plus,
    pro,
    '两款都能完成你的日常任务时，先按自己能用的付款方式比价。把同一份长文交给两边试读，核对引用能否在原文找到，再决定是否值得为减少返工多付月费。',
  ],
  [
    'chatgpt-plus-vs-gemini-pro',
    plus,
    gemini,
    '如果已经为网盘付费，先查当前账号实际可用的存储权益。只有能取消的旧账单才算节省；家庭成员仍在使用的空间，不要重复抵扣。',
  ],
  [
    'claude-pro-vs-gemini-pro',
    pro,
    gemini,
    '用一份脱敏文档测试从导入到导出的完整流程。若需要同事协作，先确认单位允许使用个人订阅；个人月价不能直接当成团队席位预算。',
  ],
  [
    'chatgpt-go-vs-plus',
    'chatgpt/go-monthly',
    plus,
    '轻度使用先列出一周里必须完成的任务，在自己账号的升级页核对工具和限制。如果低档已经够用，只偶尔遇到排队，不必按最高峰的需求全年续费。',
  ],
  [
    'chatgpt-plus-vs-pro-100',
    plus,
    'chatgpt/pro-100',
    '记录一周内因额度不足而中断的付费工作，估计每月损失的工时。只有新档位确实解除这项限制，且节省的工时价值超过月差价，升级才有经济意义。',
  ],
  [
    'claude-pro-vs-max-5x',
    pro,
    'claude/max-5x-monthly',
    '先区分是对话太长，还是一段时间内用量见顶。把长项目拆成独立任务再试；不要从档位名推算固定可发消息数，也不要把个人订阅当成 API 余额。',
  ],
  [
    'gemini-pro-vs-ultra-100',
    gemini,
    'gemini/web-v1-ai-ultra-100',
    '有短期制作项目时，先在当地订阅页核对需要的工具、可用地区、额度重置日和到期安排。把升级月差价除以预计交付件数，看单件预算能否覆盖。',
  ],
];
function comparisons(plans) {
  const byKey = new Map(plans.map((p) => [keyOf(p), p]));
  return pairs.flatMap(([slug, left, right, tip]) => {
    const a = byKey.get(left),
      b = byKey.get(right);
    if (!a || !b) return [];
    return [{ a, b, tip, path: `/compare/${slug}/`, title: `${displayName(a)} vs ${displayName(b)}` }];
  });
}
function pairLinks(pairs) {
  return pairs
    .map(
      ({ a, b, path, title }) =>
        `<a class="xp-choice" href="${path}"><strong>${escape(title)}</strong><span>代充中位 ${money(a.medianCny)} / ${money(b.medianCny)}</span></a>`,
    )
    .join('');
}
export function relatedComparisons(plan, plans) {
  const key = keyOf(plan);
  const matches = comparisons(plans)
    .filter(({ a, b }) => keyOf(a) === key || keyOf(b) === key)
    .slice(0, 3);
  const all = '<a href="/compare/">查看全部套餐对比 →</a>';
  if (!matches.length) return `<p class="xp-related">${all}</p>`;
  return `<section class="panel article xp-related"><h2>常一起比较的套餐</h2><div class="xp-options">${pairLinks(matches)}</div><p>${all}</p></section>`;
}
function table(label, columns, rows) {
  return `<table class="xp-table" aria-label="${label}"><thead><tr>${columns.map((c) => `<th scope="col">${c}</th>`).join('')}</tr></thead><tbody>${rows.map(([label, a, b]) => `<tr><th scope="row">${label}</th><td>${a}</td><td>${b}</td></tr>`).join('')}</tbody></table>`;
}
function comparison({ a, b, path, title, tip }, all, history, topics) {
  const common = a.regions.flatMap((r) => {
    const other = r.code && b.regions.find((s) => s.code === r.code);
    if (!other) return [];
    const topic = topics.find((t) => t.code === r.code);
    const region = topic ? `<a href="${topic.path}">${escape(r.name)}</a>` : escape(r.name);
    return [[region, ...[r, other].map((v) => `${money(v.medianCny)}<small>${v.vendorCount} 家</small>`)]];
  });
  const rows = [
    ['代充中位', (p) => `<strong>${money(p.medianCny)}</strong><small>${p.vendorCount} 家商家</small>`],
    ['代充最低', (p) => money(p.minCny)],
    ['常见区间', (p) => `${money(p.p25Cny)} – ${money(p.p75Cny)}`],
    ['美区官方', (p) => (us(p) ? officialPrice(us(p), false) + officialDate(p) : '暂无参考')],
    ['中位比美区', (p) => (us(p) ? difference(p.medianCny, us(p).priceCny) : '—')],
    [
      '商家最多的开通方式',
      (p) => {
        const first = p.fulfillments.toSorted((x, y) => y.vendorCount - x.vendorCount)[0];
        return `${modes[first.mode]}<small>${first.vendorCount} 家</small>`;
      },
    ],
  ];
  if (lowest(a) || lowest(b))
    rows.splice(3, 0, ['官方低价区', (p) => (lowest(p) ? officialPrice(lowest(p)) : '暂无参考')]);
  const columns = ['本人单月', planLink(a), planLink(b)];
  const days = history.filter((d) => valid(d.medians[keyOf(a)]) && valid(d.medians[keyOf(b)]));
  const lowerDays = days.filter((d) => d.medians[keyOf(a)] < d.medians[keyOf(b)]).length;
  const alternatives = all.filter((pair) => pair.path !== path);
  return `${heading(title, `按本人账号单月代充中位价，${displayName(b)} 比 ${displayName(a)}${difference(b.medianCny, a.medianCny)}。`)}
    ${alternatives.length ? `<details class="xp-switch"><summary>切换套餐组合</summary><div class="xp-options">${pairLinks(alternatives)}</div></details>` : ''}
    <section class="panel">${table(
      '月付价格与开通方式',
      columns,
      rows.map(([label, value]) => [label, value(a), value(b)]),
    )}</section>
    <section class="panel article"><h2>这笔差价值得付吗？</h2><p>${tip}</p>
    ${days.length > 1 ? `<p>${dayOf(days[0].generatedAt)} 至 ${dayOf(days.at(-1).generatedAt)} 的 ${days.length} 个共同记录日中，${name(a)} 的代充中位价有 ${lowerDays} 天低于 ${name(b)}。<a href="/history/">核对历史走势</a></p>` : ''}
    <p>对比的是月费，不是同等权益。<a href="/${a.productKey}/cheapest/">${products[a.productKey].name} 购买条件</a>${a.productKey === b.productKey ? '' : ` · <a href="/${b.productKey}/cheapest/">${products[b.productKey].name} 购买条件</a>`}</p></section>
    ${common.length ? `<section class="panel"><h2 class="xp-label">同地区代充中位价</h2>${table('双方都有标注的地区', ['标注地区', name(a), name(b)], common)}</section>` : ''}
    <p class="sub">只对照双方都有报价的标注地区；未标注的不归入美区。商家很少时，单条报价就可能决定中位价。<a href="/guides/recharge-safety/">核对开通方式</a></p>`;
}

function lowRegions(p) {
  if (!lowest(p)) return '';
  const byCode = new Map();
  for (const row of [lowest(p), ...(p.official.regions ?? [])]) {
    if (valid(row.priceCny) && (!byCode.has(row.code) || row.priceCny < byCode.get(row.code).priceCny))
      byCode.set(row.code, row);
  }
  const regions = [...byCode.values()].sort((a, b) => a.priceCny - b.priceCny).slice(0, 3);
  return `<div><h3>官方低价区</h3>${regions.map((r) => `<p>${officialPrice(r)}</p>`).join('')}${officialDate(p)}</div>`;
}
function buyingRow(p) {
  const low = lowest(p),
    american = us(p);
  const refs = [];
  if (low && (!american || low.code !== 'US')) refs.push([low.name, low.priceCny]);
  if (american) refs.push(['美区', american.priceCny]);
  const deltas = refs.map(
    ([region, price]) => `<p>比${escape(region)}官方 <strong>${difference(p.medianCny, price)}</strong></p>`,
  );
  const tip = refs.some(([, price]) => cents(price) <= cents(p.medianCny))
    ? '若符合购买条件，先核对官方含税价。'
    : '先核对是否仅限首月、是否另收手续费。';
  return `<section class="panel xp-row"><div><h2>${planLink(p)}</h2><p>代充中位 <strong>${money(p.medianCny)}</strong></p><small>最低 ${money(p.minCny)} · ${p.vendorCount} 家</small></div>
    ${lowRegions(p)}
    <div><h3>美区官方参考</h3>${american ? officialPrice(american, false) : '暂无美区价'}${!low && p.official?.us ? officialDate(p) : ''}</div>
    <div><h3>代充中位价差</h3>${deltas.length ? `${deltas.join('')}<small>${tip}</small>` : '暂无官方参考，先核对结算页'}</div></section>`;
}
function buyingIndex(groups) {
  return groups
    .map(([key, plans]) => {
      const rows = plans.map((p) => {
        const low = lowest(p),
          american = us(p);
        return [
          `${planLink(p)}${low ? `<small>${escape(low.name)}官方 ${money(low.priceCny)}</small>` : ''}`,
          `<strong>${money(p.medianCny)}</strong><small>最低 ${money(p.minCny)}</small>`,
          american
            ? `${difference(p.medianCny, american.priceCny)}<small>美区 ${money(american.priceCny)}</small>`
            : '暂无美区价',
        ];
      });
      return `<section class="panel"><h2 class="xp-label"><a href="/${key}/cheapest/">${products[key].name} 官方价与购买条件 →</a></h2>
      ${table('代充中位与美区月价', ['套餐', '代充中位', '比美区官方'], rows)}</section>`;
    })
    .join('');
}
const conditions = {
  chatgpt:
    '先核对账号内显示的是 Go、Plus 还是具体的 Pro 档位。已有订阅时，先问清本次是续期、立即升级还是到期后重开，避免为同一段时间付两次钱。',
  claude:
    '续费时请商家明确写出 Pro 或 Max 的具体档位。价差为正时，先查自己能否直接续费，再判断代办服务是否值得额外付费。',
  gemini:
    '核对 Google 账号中的订阅名称与档位，尤其要分清两种 Ultra。若报价是家庭邀请，先查谁能管理成员和续费，不要直接与个人直充比价。',
  'grok-x': '先确认订单绑定的登录账号、产品入口和完整档位名称。若需要保留原有订阅，查清新订单是否与原账单分开扣费。',
};

const regionNotes = {
  PH: '看到菲律宾比索标价时，先确认是商店原币金额，还是商家已经折算好的人民币总价。若需预付整张礼品卡，剩余余额不能当作本月现金优惠。',
  EG: '埃及区报价若只写“首月”，应单独问第二个月的计费币种和金额。核对结算页的本币金额，再把支付机构收取的换汇费用计入总价。',
  CL: '比价时请商家写明智利比索的币种代码 CLP。只看到 $ 符号不能当作美元计价，也不要用一个 Pro 档位的报价去推算另一个档位。',
  JP: '先向商家确认日元报价是否含税，再看付款渠道的最终扣款。若礼品卡余额无法覆盖税费，补购的最小面额也会影响本次现金支出。',
  US: '本站的美区官方参考与标注美国的代充是两组数据。自付请查看最终税费；商家只写美元计费而没有说明地区时，不能据此认定为美区订单。',
  IN: '先核对印度卢比报价对应的确切档位和期限。若商家以试用或新用户优惠为前提，老账号续费要另问正常月价，不能按首月价估算全年。',
};
function regionTopics(plans) {
  return Object.entries(regionNotes).flatMap(([code, note]) => {
    const rows = plans
      .flatMap((p) => {
        const r = p.regions.find((r) => r.code === code && r.vendorCount > 0 && valid(r.medianCny));
        return r ? [{ p, r, official: local(p, code) }] : [];
      })
      .sort((a, b) => b.r.vendorCount - a.r.vendorCount);
    return rows.length ? [{ code, note, rows, title: rows[0].r.name, path: `/regions/${code.toLowerCase()}/` }] : [];
  });
}
function regionRow({ p, r, official }) {
  return `<section class="panel xp-row"><div><h2>${planLink(p)}</h2><small>${r.vendorCount} 家商家 · ${r.offerCount} 条报价</small></div>
    <div><h3>同区官方价</h3>${official ? officialPrice(official, false) + officialDate(p) : '暂无同区参考'}</div>
    <div><h3>同区代充中位</h3><strong>${money(r.medianCny)}</strong><small>最低 ${money(r.minCny)}</small></div>
    <div><h3>中位比同区官方</h3>${official ? `<strong>${difference(r.medianCny, official.priceCny)}</strong>` : '无法计算'}${r.vendorCount === 1 ? '<small>仅一家，不代表普遍水平</small>' : ''}</div></section>`;
}

const guides = [
  {
    slug: 'chatgpt-account-types',
    title: 'ChatGPT 直充、成品号、团队席位和拼车有什么区别？',
    description: '同样写着「一个月」，你买到的是自己账号上的订阅，还是别人可以收回的访问权限？',
    body: (plans) => {
      const p = plans.find((p) => keyOf(p) === plus);
      return `<h2>先问交付后用哪个邮箱登录</h2><p>本人直充是在原账号上开通订阅。成品号则交付另一个账号，即使可以改密码，也要考虑原邮箱、第三方登录和找回渠道是否仍由别人控制。旧账号的聊天和设置不会因为拿到新账号就自动迁移。</p>
        <h2>收到邀请，还是收到一组登录信息？</h2><p>团队席位通常由管理员邀请，自己能登录不等于自己能续费。问清退出后能否保留工作区资料、谁能移除成员。拼车若指多人共用一个账号，聊天、文件和使用额度都可能互相影响；不要上传客户材料或个人证件。</p>
        <h2>把交付条件写进订单</h2><p>可以这样问：“是否在我原有的个人账号开通？是否需要加入工作区？从哪天起算，到哪天结束？中途失效按剩余天数退款还是换账号？”若只能换号，就不能把它当作原账号续费。</p>
        ${p ? `<p>${planLink(p)} 本人月付中位 ${money(p.medianCny)}，常见区间 ${money(p.p25Cny)}–${money(p.p75Cny)}。这个区间不适用于成品号和共享席位。</p>` : ''}
        <p><a href="/guides/recharge-safety/">下一步：核对卡密与登录要求</a></p>`;
    },
  },
  {
    slug: 'claude-renewal',
    title: 'Claude Pro 和 Max 续费，代充比官方贵还值得买吗？',
    description: '把能自己支付的实际账单作为基准，再判断 Pro、Max 各档多付的钱换来了什么。',
    body: (
      plans,
    ) => `<h2>先看同一档的差价</h2><p>报价可能包含代办服务或支付成本，但仅凭差额无法知道商家的成本和利润。下列数字以美区月价作参照；如果你的账号在其他地区结算，请换成自己能看到的含税价。</p>
      ${plans
        .filter((p) => p.productKey === 'claude')
        .map(
          (p) =>
            `<p>${planLink(p)}：代充中位 ${money(p.medianCny)}，${us(p) ? `比美区官方 ${money(us(p).priceCny)} ${difference(p.medianCny, us(p).priceCny)}` : '未收录美区月价'}。最低报价 ${money(p.minCny)}，需另查开通条件。</p>`,
        )
        .join('')}
      <h2>续费和升级分开算</h2><p>在当前扣款渠道查下次续费时间。若本周期还剩十天，先问升级是补差价、立即重新计费，还是下周期生效。把已付但不能抵扣的剩余时间也算进去，再对照新档位实际能解决的限制。</p>
      <h2>什么情况下先不下单？</h2><p>原订阅还会自动扣款、商家不能保证在原账号开通，或售后只保首次登录时，先解决这些问题。若能自己支付且价格更低，没有必要仅为了“代办”交出登录凭证。<a href="/compare/">对照不同档位的月费</a></p>`,
  },
  {
    slug: 'region-pricing',
    title: '低价区代充为什么便宜？用同地区标价拆开算',
    description: '区分地区定价、支付成本和渠道报价，避免把不同地区的两笔差价都算成商家利润。',
    body: (plans, topics) => {
      const sample = topics.flatMap((t) => t.rows).find(({ r, official }) => r.code !== 'US' && official);
      return `<h2>先确定比较的是哪两笔钱</h2><p>地区、币种和购买渠道都会影响订阅标价。美区官价减去某地代充价，回答的是两种路径相差多少；当地代充价减去当地官价，才是在同一地区比较。两次计算不能混用。</p>
        ${sample ? `<p>以${escape(sample.r.name)}的 ${planLink(sample.p)} 为例：当地官方折合 ${money(sample.official.priceCny)}，标注该区的 ${sample.r.vendorCount} 家商家中位 ${money(sample.r.medianCny)}，比当地官方${difference(sample.r.medianCny, sample.official.priceCny)}。全地区代充中位 ${money(sample.p.medianCny)} 不是本区样本。</p>` : '<p>若只有美区参考、没有当地官方价，宁可把当地差额留空。未标注地区的低价也不能反推出实际开通地。</p>'}
        <h2>礼品卡面额不等于订阅价格</h2><p>假设月费折合 103 元，只能买到 120 元面额的卡，另付 5 元手续费。首笔支出是 125 元，剩下的 17 元只有能继续使用才有价值。如果以后不在该区续费，做预算时不要预先扣除这笔余额。</p>
        <h2>付款资格比汇率更重要</h2><p>查看官方对居住地、支付方式、商店地区和订阅迁移的要求。不符合条件就剔除这条路线；不要提供虚假地址或让陌生人接管账号。<a href="/regions/">逐区查看有报价的套餐</a></p>`;
    },
  },
  {
    slug: 'recharge-safety',
    title: '卡密、代付链接和 Session Token：代充前怎么保护账号？',
    description: '看兑换的最后一步要交出什么，而不是只看商品标题上的「免密」或「自动到账」。',
    body: () => `<h2>卡密能证明什么？</h2><p>卡密可能只是商家系统里的订单凭证，并非平台官方礼品卡。付款前要求说明兑换入口、有效期和失败退款条件。若兑换页仍索要登录凭证，就不能把它当成单纯输入兑换码的流程。</p>
      <h2>代付链接看收款和授权范围</h2><p>从官方应用或自行打开的官网核实订单，不要只相信页面的图标。核对产品、收款主体、币种和是否授权后续扣款。不要转发带个人信息或登录状态的完整链接，遇到远程控制、安装扩展或粘贴脚本的要求就停止。</p>
      <h2>免密码不等于没有登录权限</h2><p>Session Token、Cookie 等会话凭证可能让他人在有效期内以你的身份操作。不要交出这些内容，也不要发送验证码、恢复码或邮箱密码。如果商家说只需要账号 ID，要求对方说明具体字段，不能用整页登录信息代替。</p>
      <h2>已经泄露怎么办？</h2><p>从可信设备进入官方安全设置，撤销陌生会话和授权，修改相关密码并开启多因素验证。检查邮箱找回方式、付款记录和自动续订；发现异常扣款及时联系官方支持与支付机构，保留脱敏订单记录。<a href="/guides/chatgpt-account-types/">辨别账号交付类型</a></p>`,
  },
  {
    slug: 'monthly-cost',
    title: '首月优惠、手续费、续费价：怎么算会员实际月费？',
    description: '用三个月的付款清单比较首购与续费，识别最低报价里没写明的限制。',
    body: () => `<h2>先写出每次实际扣款</h2><p>假设方案甲首月 89 元，之后每月 139 元，每次付款另收 3 元；方案乙每月 120 元且无附加费。只用一个月时，甲付 92 元，比乙省 28 元。若连续使用三个月，甲要付 92 + 142 + 142 = 376 元，乙只需 360 元，反而少付 16 元。</p>
      <h2>不要把天数差当作折扣</h2><p>写着“月卡”的商品可能按固定天数，也可能按自然计费周期。让商家写明开通日、截止日和失效后的处理方式。若一份报价只保 20 天，可先除以 20 算出每天的保障成本，但不能据此假定剩下的天数一定可以续上。</p>
      <h2>用历史中位价做预算，不替商家承诺未来</h2><p>在<a href="/history/">历史行情</a>里看同一套餐多个记录日的价格，取偏高的一天做续费预算。下单前再次确认是否限新客、是否必须多件起购，以及支付手续费在哪一步收取。</p>
      <p>最后在日历记下下次扣款日前的提醒，保留取消续订的确认信息。<a href="/cheapest/">按产品查看单月报价</a></p>`,
  },
];

export function guideLinks() {
  return `<section class="panel article prose xp-reading"><h2>按购买问题选读</h2>${guides.map(({ slug, title, description }) => `<a class="xp-choice" href="/guides/${slug}/"><strong>${title}</strong><span>${description}</span></a>`).join('')}</section>`;
}

export function explorePages(market, plans, history, page) {
  function emit(path, title, description, html) {
    page(
      path,
      title,
      description,
      `<div class="explore">${html}${links(related.filter(([url]) => url !== path))}</div>`,
    );
  }
  const pairs = comparisons(plans);
  const topics = regionTopics(plans);
  const groups = Object.entries(Object.groupBy(plans, (p) => p.productKey));
  const productLinks = [
    ['/cheapest/', '全部产品'],
    ...groups.map(([key]) => [`/${key}/cheapest/`, products[key].name]),
  ];
  const date = dayOf(market.generatedAt);
  const compareTitle = 'AI 会员套餐对比';
  const compareIntro = '跨产品比较月费，或核对同一产品升级要多付多少钱。每组都可查看官方参考与本人账号代充价。';
  emit(
    '/compare/',
    compareTitle,
    compareIntro,
    `${heading(compareTitle, compareIntro)}${[true, false]
      .map((cross) => {
        const subset = pairs.filter(({ a, b }) => (a.productKey !== b.productKey) === cross);
        return subset.length
          ? `<section class="panel article"><h2>${cross ? '跨产品选购' : '同产品升级'}</h2><div class="xp-options">${pairLinks(subset)}</div></section>`
          : '';
      })
      .join('')}${pairs.length ? '' : '<p>本期暂无报价齐全的套餐组合。</p>'}`,
  );
  for (const pair of pairs) {
    emit(
      pair.path,
      `${pair.title} 价格对比`,
      `比较 ${pair.title} 的月费、代充中位价与同地区报价，了解两档价格差和选购条件。`,
      comparison(pair, pairs, history, topics),
    );
  }
  const title = 'AI 会员怎么买最便宜？';
  const intro = '先比较本人账号代充中位价与美区官方月价，再选产品核对可用地区、渠道和续费条件。';
  emit(
    '/cheapest/',
    title,
    intro,
    `${heading(title, intro)}${links(productLinks, '/cheapest/')}<div class="xp-options">${buyingIndex(groups)}</div>
    <p class="sub">${date} 行情 · 最低报价不代表最终扣款，未计入个人税费或汇率差异。<a href="/guides/monthly-cost/">计算实际月费</a></p>`,
  );
  for (const [key, subset] of groups) {
    const path = `/${key}/cheapest/`;
    const title = `${products[key].name} 会员怎么买最便宜？`;
    emit(
      path,
      title,
      `${products[key].name} 各档官方月价与本人代充价差，核对开通条件和续费成本。`,
      `${heading(title, conditions[key])}${links(productLinks, path)}
      ${subset.map(buyingRow).join('')}<p class="sub">${date} 代充行情 · ${subset.some(lowest) ? '低价区仅列已收录的官方渠道，最多展示三个地区。' : ''}跨地区价差不等于商家利润，只有满足地区、付款和续费条件才可比较。<a href="/guides/region-pricing/">查看计算示例</a></p>`,
    );
  }
  const regionTitle = '按地区查 AI 会员代充价';
  const regionIntro = '只选有明确地区标注的报价。进入地区专题，对照同一套餐的当地官方价和代充中位价。';
  emit(
    '/regions/',
    regionTitle,
    regionIntro,
    `${heading(regionTitle, regionIntro)}<div class="xp-options">${topics.map(({ path, title, rows }) => `<a class="panel article xp-choice" href="${path}"><strong>${escape(title)} · ${rows.length} 个套餐</strong><span>样本最多：${name(rows[0].p)} · ${rows[0].r.vendorCount} 家商家</span></a>`).join('')}</div>
    ${topics.length ? '' : '<p>本期暂无符合条件的地区样本。</p>'}<p><a href="/guides/region-pricing/">地区差价怎么算？</a></p>`,
  );
  for (const { path, title, note, rows } of topics) {
    const headingText = `${title} AI 会员代充价格与官方月价`;
    emit(
      path,
      headingText,
      `${title}有 ${rows.length} 个套餐可查本地代充最低价和中位价。${note}`,
      `${heading(headingText, note)}
      ${links(
        topics.map((t) => [t.path, t.title]),
        path,
      )}${rows.map(regionRow).join('')}
      <p class="sub">${date} 行情 · 按本区商家数排序，地区由商家标注，未核实实际扣款地或开通渠道。<a href="/guides/region-pricing/">怎样核对当地价格？</a></p>`,
    );
  }
  for (const { slug, title, description, body } of guides) {
    emit(
      `/guides/${slug}/`,
      title,
      description,
      `<article class="panel article prose"><h1>${title}</h1><p>${description}</p>${body(plans, topics)}</article>`,
    );
  }
}
