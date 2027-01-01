import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { dayOf, idOf, keyOf, listPlans, origin, products, updateHistory, validateMarket } from './market.mjs';
import { article, detail, historyPage, home, layout, productPage } from './views.mjs';

import { displayName, loadOfficial } from './official.mjs';
import { offersFor } from './offers.mjs';
import { explorePages, guideLinks } from './explore.mjs';
import { writeDiscovery } from './seo.mjs';

const guides = [
  [
    '先确认：给自己的账号开会员，还是买一个账号？',
    '本人账号代充指在你现有账号上开通订阅。成品号则是商家交付另一账号，找回权限、聊天记录和续费条件都不同。本站不把成品号、共享席位或多年套餐折算进单月价。',
  ],
  [
    '怎样判断报价是否合理？',
    '选择产品和套餐，在详情页输入单月报价。常见区间涵盖中间一半商家的最低报价。明显偏低时，先核对是否为短期试用、是否需要多件起购、会员能否覆盖整个计费周期。',
  ],
  [
    '为什么要看地区和开通方式？',
    '不同地区的定价、税费、支付条件可能不同。没有地区标注不等于美区。先看同一地区的中位价，再核对开通方式。商家标为卡密兑换，不意味着兑换过程中一定不需要登录。',
  ],
  [
    '付款前核对什么？',
    '优先选择官方订阅。核对结算币种、手续费、失败退款、自动续费和售后期限。不向他人发送密码、验证码、会话令牌或浏览器 Cookie。第三方开通可能违反服务条款或导致账号受限。',
  ],
  [
    '开通后在哪里核实？',
    '从产品官网或官方应用进入自己的订阅管理页，核对套餐、到期时间和续费设置。发现陌生登录时，在官方安全设置退出其他设备、修改密码并打开多因素验证。',
  ],
];
const methodology = [
  [
    '样本与时间',
    '数据来自 <a href="https://www.hvoyai.com/recharge/">Hvoy AI 的第三方代充报价</a>。只统计公开列表中本人账号的单月商品。更新时间是本批行情生成时间，不代表每条商品都在这一刻重新核价。金额为人民币，时间为北京时间。',
  ],
  [
    '商家数和报价数为什么不能相加？',
    '一家商家可以同时提供多个套餐、多个地区和多种开通方式。首页按全部产品去重，套餐页按本套餐去重，地区与开通方式在各自分组内去重。报价数则逐条计算。',
  ],
  [
    '最低价、中位价与常见区间',
    '同一组内先取每家商家的最低月价，然后从低到高排列。最低价是其中最小值；中位价是第 50 百分位，常见区间是第 25 至第 75 百分位。按 (商家数 − 1) × 分位数定位，落在两项之间时线性插值。短线上的点是中位价。商家较少时区间可能很窄。',
  ],
  [
    '最低月价和到手价为什么不同？',
    '最低月价取自整体行情。到手价只比较支持单件购买、已核验有货且能确认手续费的商品，按核价时的支付渠道计算。商品样本更少，不替代行情和历史中位价。库存核验满 6 小时只显示有货记录，满 12 小时不计入有货或比价，满 24 小时移除。核价满 24 小时也不再计入到手价。下单前请复核库存和结算金额。',
  ],
  [
    '比美区低多少？',
    '差额比例 =（商家中位价 ÷ 同档美区官方月价 − 1）× 100%。美区价为可用官方渠道的最低月价折算值，不是所有地区的结算价。无可比官方价时不计算。',
  ],
  [
    '官方标价能直接作为购买价格吗？',
    '不能。按同一月付档位和地区代码，取 <a href="https://aiplanmap.github.io/">AIPlanMap</a> 人民币快照中官网或 App Store 较低的标价，沿用来源的汇率和税费说明。美国渠道也按此计算；标价日期与代充快照可能不同。若没有匹配或官方快照超过 3 个自然日，则只保留行情自带的美区参考价。不会用年付折算或其他套餐的汇率补价。',
  ],
  [
    '同地区差额代表什么？',
    '将商家标注地区的代充中位价减去当地的官方参考月价。没有地区标注就不计算。开通渠道、税费、付款资格、首月优惠与续费条件可能不同，差额不是商家利润，低于标价也不能判定商品真假。',
  ],
  [
    '历史走势',
    '同一天保留最后一份中位价，最多展示最近 90 个自然日。报价表有至少两天记录时，显示近 14 天已有记录的首尾变化及走势；否则显示常见区间。缺少记录的日期不补零，也不推算。详情页的每日明细只列当日观察到的官方参考价，未开始采集的日期不回填。',
  ],
  [
    '风险与交易',
    '价格来自商家公开报价，不是支付或履约记录。本站不经手交易，不按价格评定商家信用。看报价会前往主站对应的套餐列表，实际支付金额以商家结算页为准。',
  ],
];

export async function build(input, out, catalog = new Map()) {
  const market = validateMarket(input.market);
  const now = Date.now();
  const plans = listPlans(market).map((p) => {
    const official = catalog.get(keyOf(p));
    const offers = offersFor(input.offers, p, now);
    return { ...p, official, offers, usPriceCny: official?.us.priceCny ?? p.usPriceCny };
  });
  const history = updateHistory(market, input.history);
  history.at(-1).official = Object.fromEntries(
    plans
      .filter((p) => p.usPriceCny)
      .map((p) => [
        keyOf(p),
        {
          us: p.usPriceCny,
          floor: p.official?.cheapest.priceCny ?? null,
          code: p.official?.cheapest.code ?? null,
          date: p.official?.generatedAt ?? null,
        },
      ]),
  );
  const pages = new Map();
  const titles = new Map();
  function page(path, title, description, content) {
    if (pages.has(path)) throw new Error(`重复页面路径 ${path}`);
    titles.set(path, title);
    pages.set(path, layout(path, title, description, content, market, plans));
  }
  page(
    '/',
    'AI 会员代充比价与官方价格查询 - ChatGPT、Claude、Gemini、Grok',
    `对比 ${market.vendorCount} 家商家的 ${market.offerCount} 条代充报价，查看会员月付最低价、中位价、常见区间与美区官方价格。`,
    home(market, plans, history),
  );
  for (const product of market.products) {
    const { productKey } = product;
    const name = products[productKey].name;
    const subset = plans.filter((p) => p.productKey === productKey);
    page(
      `/${productKey}/`,
      `${name} 会员代充价格 · ${subset.length} 个套餐`,
      `比较 ${product.vendorCount} 家商家的 ${name} 本人账号月付价格，查看各套餐价格分布和美区差价。`,
      productPage(product, subset, history),
    );
  }
  for (const plan of plans) {
    page(
      idOf(plan),
      `${displayName(plan)} 代充多少钱？月付行情与官方价格对比`,
      `${displayName(plan)} 本人账号代充有 ${plan.vendorCount} 家商家，最低 ¥${plan.minCny.toFixed(2)}，中位价 ¥${plan.medianCny.toFixed(2)}。对比各地区、开通方式与官方价格。`,
      detail(market, plan, history, plans),
    );
  }
  page('/history/', 'AI 会员历史价格走势', '各套餐近 90 天代充中位价及每日记录。', historyPage(plans, history));
  page(
    '/guides/',
    'AI 会员代充选购指南',
    '如何判断报价，核对订阅条件、账号安全和售后服务。',
    article('AI 会员代充选购指南', guides) + guideLinks(),
  );
  page(
    '/methodology/',
    '数据说明与风险提示',
    '了解报价样本、商家去重、中位价、常见区间和历史价格的计算方法。',
    article('数据说明与风险提示', methodology),
  );

  explorePages(market, plans, history, page);
  await mkdir(join(out, 'assets'), { recursive: true });
  for (const name of [
    'mark.svg',
    'site.css',
    'site.js',
    'explore.css',
    'decision.css',
    'decision.js',
    'offers.css',
    'offers.js',
    ...Object.keys(products).map((key) => `${key}.svg`),
  ]) {
    await copyFile(`assets/${name}`, join(out, 'assets', name));
  }
  for (const [path, html] of pages) {
    const folder = join(out, path);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'index.html'), html);
  }
  // Keep the historical key for the data feed, but publish just one searchable URL.
  const ultra = plans.find((p) => keyOf(p) === 'gemini/web-v1-ai-ultra-100');
  if (ultra) {
    const legacy = join(out, keyOf(ultra));
    const path = idOf(ultra);
    await mkdir(legacy, { recursive: true });
    await writeFile(
      join(legacy, 'index.html'),
      `<!doctype html><html lang="zh-CN"><meta charset="utf-8"><title>Gemini Ultra 100 页面已迁移</title><link rel="canonical" href="${origin}${path}"><meta http-equiv="refresh" content="0;url=${path}"><a href="${path}">前往 Gemini Ultra 100 代充价格</a></html>`,
    );
  }
  await writeDiscovery(out, pages, market);
  const index = [...titles].map(([path, title]) => `- [${title.replace(/[\[\]\r\n]/g, ' ')}](${origin}${path})`);
  await writeFile(
    join(out, 'llms.txt'),
    `# AI 代充比价\n\n> ${dayOf(market.generatedAt)} 本人账号单月公开报价，非成交价。仅将官方标价用于比较，不代表购买资格。\n\n## 页面\n\n${index.join('\n')}\n`,
  );
  await writeFile(join(out, 'robots.txt'), `User-agent: *\nAllow: /\nSitemap: ${origin}/sitemap.xml\n`);
  await writeFile(join(out, 'history.json'), JSON.stringify(history));
  await writeFile(join(out, '.nojekyll'), '');
  return pages.size;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const input = process.argv.includes('--synced')
    ? JSON.parse(await readFile('.preview/input.json', 'utf8'))
    : { market: JSON.parse(await readFile('data/market.json', 'utf8')) };
  validateMarket(input.market);
  await rm('dist', { recursive: true, force: true });
  const catalog = process.argv.includes('--synced') ? await loadOfficial(input.market) : new Map();
  console.log(`生成 ${await build(input, 'dist', catalog)} 页 · ${input.market.generatedAt}`);
}
