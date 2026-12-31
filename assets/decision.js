for (const form of document.querySelectorAll('.checker form')) {
  const input = form.querySelector('input');
  const region = form.querySelector('select');
  const output = form.closest('.checker').querySelector('output');
  const cents = (amount) => Math.round(Number(amount) * 100);
  const money = (n) => `¥${(n / 100).toFixed(2)}`;
  const us = cents(form.dataset.us);
  const floor = cents(form.dataset.floor);

  function compare() {
    output.textContent = '';
    if (!input.validity.valid) return;
    const quote = cents(input.valueAsNumber);
    const option = region.selectedOptions[0];
    const official = cents(option.dataset.official);
    const group = option.dataset.count ? option.dataset : form.dataset;
    const low = cents(group.low),
      high = cents(group.high);
    const scope = !region.value
      ? '全部地区'
      : option.dataset.count
        ? option.text
        : `${option.text}暂无代充样本，以下对比全部地区`;
    const position = quote < low ? '低于常见区间' : quote > high ? '高于常见区间' : '在常见区间内';
    const lines = [
      Number(group.count) > 1
        ? `${scope} · ${group.count} 家商家：${money(quote)} ${position}（中间 50% 为 ${money(low)}–${money(high)}）。`
        : `${scope} · 仅 1 家商家：报价 ${money(low)}，样本不足以判断常见区间。`,
    ];

    function difference(label, price) {
      const diff = quote - price;
      const percent = ((Math.abs(diff) * 100) / price).toFixed(1);
      const change = diff
        ? `${diff < 0 ? '低' : '高'} ${money(Math.abs(diff))}（${percent === '0.0' ? '不足 0.1' : percent}%）`
        : '持平';
      lines.push(`相较${label} ${money(price)}，你的报价${change}。`);
    }
    if (us) difference('美区官方参考价', us);
    if (region.value) {
      if (!official) lines.push(`${option.text}暂无官方标价，无法计算同地区差额。`);
      else if (region.value !== 'US' || !us) difference(`${option.text}官方标价`, official);
    } else if (floor && floor !== us) difference(`已收录最低官方标价（${form.dataset.country}）`, floor);
    output.textContent = lines.join('\n');

    const reason =
      floor && quote < floor
        ? `低于已收录最低官方标价 ${money(floor)}`
        : quote < official
          ? '低于所选地区官方标价'
          : quote < low
            ? Number(group.count) > 1
              ? '低于常见区间下限'
              : '低于本组唯一样本'
            : '';
    if (reason) {
      const caution = document.createElement('strong');
      caution.textContent = `请核实：报价${reason}。确认是本人账号完整月付，而非共享账号、试用或限时优惠，并核对退款条件。`;
      output.append(caution);
    }
  }

  form.addEventListener('submit', (event) => {
    event.preventDefault();
    compare();
  });
  input.addEventListener('input', compare);
  region.addEventListener('change', compare);
}
