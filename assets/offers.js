const hour = 3600_000;
const batch = 12;
const money = (n) => (n == null ? '—' : `¥${(n / 100).toFixed(2)}`);
const escape = (text) =>
  String(text).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;');
const time = (iso) => new Date(Date.parse(iso) + 8 * hour).toISOString().slice(0, 16).replace('T', ' ');
const delivery = { automatic: '自动发货', manual: '人工发货' };
const payment = { alipay: '支付宝', wechat: '微信支付', card: '银行卡', crypto: '加密货币' };
const total = (o) => o.price + o.fee;
const validUntil = (o) => Math.min(Date.parse(o.stockAt) + 12 * hour, Date.parse(o.priceAt) + 24 * hour);

// Input is sorted by verified total first, then by list price for unverified quotes.
export function selectOffers(items, now, filters = {}) {
  const live = [],
    pending = [],
    shops = new Set(),
    prices = new Map();
  let confirmed = 0;
  // Keep old price records out of the ranking and behind all current quotes before deduplication.
  const current = [],
    expired = [];
  for (const o of items) (now - Date.parse(o.priceAt) >= 24 * hour ? expired : current).push(o);
  for (const o of [...current, ...expired]) {
    const age = now - Date.parse(o.stockAt);
    if (age >= 24 * hour || age < -300_000 || Date.parse(o.priceAt) > now + 300_000) continue;
    const available = age < 12 * hour;
    const verified = o.fee !== null && now < validUntil(o);
    if (
      (filters.region && filters.region !== o.region) ||
      (filters.mode && filters.mode !== o.mode) ||
      (filters.delivery && filters.delivery !== delivery[o.delivery]) ||
      (filters.renewal && !o.renewal) ||
      (filters.warranty && o.warranty !== 'subscription' && !(o.days > 0)) ||
      (filters.confirmed && !verified) ||
      (filters.free && (!verified || o.fee !== 0))
    )
      continue;
    if (!available) {
      pending.push(o);
      continue;
    }
    if (filters.unique && shops.has(o.shop)) continue;
    shops.add(o.shop);
    live.push(o);
    if (verified) {
      confirmed++;
      if (!prices.has(o.shop)) prices.set(o.shop, total(o));
    }
  }
  const amounts = [...prices.values()];
  const mid = Math.floor(amounts.length / 2);
  const median = amounts.length ? Math.round((amounts[mid] + amounts[Math.ceil(amounts.length / 2) - 1]) / 2) : null;
  const shopCount = shops.size;
  pending.sort((a, b) => b.stockAt.localeCompare(a.stockAt));
  const stale = filters.unique
    ? pending.filter((o) => {
        if (shops.has(o.shop)) return false;
        shops.add(o.shop);
        return true;
      })
    : pending;
  return { live, pending: stale, shops: shopCount, confirmed, low: amounts[0], median };
}

// Only transmit changes of minimum when a cheaper offer expires, never the full catalog on the homepage.
export function floorLink(snapshot, path) {
  if (!snapshot) return '';
  const steps = [];
  let until = snapshot.now;
  for (const o of snapshot.items) {
    if (o.fee === null || validUntil(o) <= until) continue;
    until = validUntil(o);
    steps.push([new Date(until).toISOString(), total(o)]);
  }
  if (!steps.length) return '';
  return `<a class="offer-low" href="${path}#offers" data-expiry="${escape(JSON.stringify(steps))}" title="有货商品最低已确认到手价，含手续费">到手 ${money(steps[0][1])}</a>`;
}

function row(o, now, pending) {
  const stock = pending ? '库存待确认' : now - Date.parse(o.stockAt) < 6 * hour ? '最近核验有货' : '有货记录';
  const expired = now - Date.parse(o.priceAt) >= 24 * hour;
  const verified = !pending && !expired && o.fee !== null;
  const warranty =
    o.warranty === 'none' ? '无质保' : o.warranty === 'subscription' ? '保订阅' : o.days > 0 ? '质保' : '质保未说明';
  const renewal = o.renewal === null ? '续费未说明' : o.renewal ? '可续费' : '不可续费';
  const fee = o.fee === null ? '手续费未知' : o.fee === 0 ? '免手续费' : `手续费 ${money(o.fee)}`;
  return `<li><div><strong>${escape(o.region)} · ${escape(o.mode)}</strong><small>商家 ${o.shop} · ${delivery[o.delivery] ?? '发货方式未说明'}</small></div>
    <div><strong>${verified ? `到手 ${money(total(o))}` : expired ? '价格待核验' : '到手价待确认'}</strong>
    <small>${expired ? '不计入比价' : `标价 ${money(o.price)}${pending ? '' : ` · ${fee}`}`}</small></div>
    <div>${verified ? (payment[o.payment] ?? '支付渠道未说明') : '—'}<small>${renewal} · ${warranty}${o.days ? ` ${o.days} 天` : ''}${o.duration ? ` · 订阅 ${o.duration} 天` : ''}</small></div>
    <div>${stock}<small>库存 ${time(o.stockAt)}<br>核价 ${time(o.priceAt)}</small></div></li>`;
}

function results(items, now, filters, limit) {
  const { live, pending, shops, confirmed, low, median } = selectOffers(items, now, filters);
  const rows = [...live, ...pending].slice(0, limit);
  const left = live.length + pending.length - rows.length;
  const count = `${shops} 家商家 · ${live.length} 件有货 · ${confirmed} 件已确认到手价`;
  const stats = `<div class="offer-stats" aria-live="polite"><span>${count}${pending.length ? ` · ${pending.length} 件库存待确认` : ''}</span>
    <span>最低到手 <b>${money(low)}</b></span><span>商家到手中位价 <b>${money(median)}</b></span></div>`;
  const empty = Object.values(filters).some(Boolean)
    ? '没有匹配的商品，请调整筛选条件。'
    : '暂无符合时效的商品，请到主站核实最新报价。';
  const list = rows.map((o, i) => row(o, now, i >= live.length)).join('');
  return { html: stats + (list ? `<ul>${list}</ul>` : `<p>${empty}</p>`), left };
}

export function offerPanel(snapshot, link) {
  if (!snapshot) return '';
  const { items, now, generatedAt } = snapshot;
  const select = (name, text, labels) =>
    `<select aria-label="${text}" name="${name}"><option value="">全部${text}</option>${[...new Set(labels)].map((x) => `<option>${escape(x)}</option>`).join('')}</select>`;
  const checks = {
    confirmed: '已确认到手价',
    free: '免手续费',
    renewal: '可续费',
    warranty: '有明确质保',
    unique: '每家仅看一条',
  };
  const { html, left } = results(items, now, {}, batch);
  return `<section id="offers" class="panel offers"><div class="offer-heading"><h2>有货商品与到手价</h2>${link}</div>
    <p>商品快照 ${time(generatedAt)}（北京时间） · 本人账号单月，按已确认到手价从低到高排列。<span class="old-offers" hidden>快照已超过 8 小时，请向商家重新确认。</span></p>
    ${
      items.length
        ? `<form hidden>${select(
            'region',
            '地区',
            items.map((o) => o.region),
          )}${select(
            'mode',
            '开通方式',
            items.map((o) => o.mode),
          )}${select('delivery', '发货方式', Object.values(delivery))}
      ${Object.entries(checks)
        .map(([name, text]) => `<label><input type="checkbox" name="${name}">${text}</label>`)
        .join('')}<button type="button">重置</button></form>`
        : ''
    }
    <div class="offer-results">${html}</div><button class="offer-more" type="button" hidden>查看更多</button>
    <noscript>以上为快照生成后构建时的记录${left ? '，仅列前 12 件' : ''}，请到主站核实最新库存。</noscript>
    <p>统计随筛选更新。到手价含所示渠道手续费，中位价每家只取最低已确认价；未确认的标价不参与计算。商家编号只用于本页区分。自动发货不等于自动充值。</p>
    <script type="application/json" data-generated="${generatedAt}">${JSON.stringify(items).replaceAll('<', '\\u003c')}</script></section>`;
}

function mount() {
  const floors = [...document.querySelectorAll('.offer-low')].map((a) => [a, JSON.parse(a.dataset.expiry)]);
  const panel = document.querySelector('#offers');
  const data = panel?.querySelector('script');
  const items = data ? JSON.parse(data.textContent) : [];
  const form = panel?.querySelector('form');
  const more = panel?.querySelector('.offer-more');
  let limit = batch,
    timer;
  function refresh() {
    clearTimeout(timer);
    const now = Date.now();
    let next = Infinity;
    const schedule = (t) => {
      if (t > now && t < next) next = t;
    };
    for (const [a, steps] of floors) {
      const step = steps.find(([end]) => Date.parse(end) > now);
      a.hidden = !step;
      if (step) {
        a.textContent = `到手 ${money(step[1])}`;
        schedule(Date.parse(step[0]));
      }
    }
    if (panel) {
      const staleAt = Date.parse(data.dataset.generated) + 8 * hour;
      panel.querySelector('.old-offers').hidden = now < staleAt;
      schedule(staleAt);
      for (const o of items) {
        for (const h of [0, 6, 12, 24]) schedule(Date.parse(o.stockAt) + h * hour);
        schedule(Date.parse(o.priceAt));
        schedule(Date.parse(o.priceAt) + 24 * hour);
      }
      const filters = form ? Object.fromEntries(new FormData(form)) : {};
      const { html, left } = results(items, now, filters, limit);
      panel.querySelector('.offer-results').innerHTML = html;
      more.hidden = !left;
      more.textContent = `查看更多（剩余 ${left} 件）`;
    }
    if (Number.isFinite(next)) timer = setTimeout(refresh, Math.min(next - Date.now() + 1, 2147483647));
  }
  if (form) {
    form.hidden = false;
    form.addEventListener('change', () => {
      limit = batch;
      refresh();
    });
    form.querySelector('button').addEventListener('click', () => {
      form.reset();
      limit = batch;
      refresh();
    });
    more.addEventListener('click', () => {
      limit += batch;
      refresh();
    });
  }
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) refresh();
  });
  window.addEventListener('pageshow', refresh);
  refresh();
}
if (typeof document !== 'undefined') mount();
