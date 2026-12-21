import { mkdir, readFile, writeFile, copyFile, rm } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { join } from 'node:path';
import { dayOf, idOf, listPlans, origin, products, updateHistory, validateMarket } from './market.mjs';
import { article, detail, historyPage, home, layout, productPage } from './views.mjs';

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
    '比美区低多少？',
    '差额比例 =（商家中位价 ÷ 同档美区官方月价 − 1）× 100%。美区价为可用官方渠道的最低月价折算值，不是所有地区的结算价。无可比官方价时不计算。',
  ],
  [
    '历史走势',
    '同一天保留最后一份中位价，最多展示最近 90 个自然日。报价表有至少两天记录时，显示近 14 天已有记录的首尾变化及走势；否则显示常见区间。缺少记录的日期不补零，也不推算。',
  ],
  [
    '风险与交易',
    '价格来自商家公开报价，不是支付或履约记录。本站不经手交易，不按价格评定商家信用。看报价会前往主站对应的套餐列表，实际支付金额以商家结算页为准。',
  ],
];

export async function build(input, out) {
  const market = validateMarket(input.market);
  const plans = listPlans(market);
  const history = updateHistory(market, input.history);
  const pages = new Map();
  function page(path, title, description, content) {
    pages.set(path, layout(path, title, description, content, market));
  }
  page(
    '/',
    'AI 会员代充价格对比 - ChatGPT、Claude、Gemini、Grok',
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
      `${plan.planName} 代充多少钱？月付价格与历史走势`,
      `${plan.planName} 本人账号代充有 ${plan.vendorCount} 家商家，最低 ¥${plan.minCny.toFixed(2)}，中位价 ¥${plan.medianCny.toFixed(2)}。对比各地区、开通方式与官方价格。`,
      detail(market, plan, history),
    );
  }
  page('/history/', 'AI 会员历史价格走势', '各套餐近 90 天代充中位价及每日记录。', historyPage(plans, history));
  page(
    '/guides/',
    'AI 会员代充选购指南',
    '如何判断报价，核对订阅条件、账号安全和售后服务。',
    article('AI 会员代充选购指南', guides),
  );
  page(
    '/methodology/',
    '数据说明与风险提示',
    '了解报价样本、商家去重、中位价、常见区间和历史价格的计算方法。',
    article('数据说明与风险提示', methodology),
  );

  await mkdir(join(out, 'assets'), { recursive: true });
  for (const name of ['mark.svg', 'site.css', 'site.js', ...Object.keys(products).map((key) => `${key}.svg`)]) {
    await copyFile(`assets/${name}`, join(out, 'assets', name));
  }
  for (const [path, html] of pages) {
    const folder = join(out, path);
    await mkdir(folder, { recursive: true });
    await writeFile(join(folder, 'index.html'), html);
  }
  const urls = [...pages.keys()].map(
    (p) => `<url><loc>${origin}${p}</loc><lastmod>${dayOf(market.generatedAt)}</lastmod></url>`,
  );
  await writeFile(
    join(out, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls.join('\n')}\n</urlset>`,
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
  console.log(`生成 ${await build(input, 'dist')} 页 · ${input.market.generatedAt}`);
}
