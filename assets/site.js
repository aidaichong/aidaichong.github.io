const root = document.documentElement;
const stale = document.querySelector('#stale');
if (Date.now() - Date.parse(stale.dataset.time) > 8 * 3600_000) {
  stale.hidden = false;
  document.querySelector('.stamp').classList.add('old');
}
document.querySelector('#theme').addEventListener('click', () => {
  root.dataset.theme = root.dataset.theme === 'dark' ? 'light' : 'dark';
  try {
    localStorage.setItem('theme', root.dataset.theme);
  } catch {
    /* private browsing */
  }
});

const finder = document.querySelector('#finder');
const input = finder.querySelector('input');
const results = [...finder.querySelectorAll('a')];
function filter() {
  const words = input.value.trim().toLowerCase().split(/\s+/);
  for (const link of results) {
    const text = `${link.dataset.tags} ${link.textContent}`.toLowerCase();
    link.hidden = !words.every((word) => text.includes(word));
  }
  finder.querySelector('p').hidden = results.some((link) => !link.hidden);
}
function openSearch() {
  input.value = '';
  filter();
  finder.showModal();
  input.focus();
}
document.querySelector('#search').addEventListener('click', openSearch);
finder.querySelector('button').addEventListener('click', () => finder.close());
finder.addEventListener('click', (e) => {
  if (e.target === finder) finder.close();
});
input.addEventListener('input', filter);
input.addEventListener('keydown', (e) => {
  if (e.isComposing) return;
  if (e.key === 'Escape') {
    e.preventDefault();
    finder.close();
  }
  if (e.key === 'Enter') results.find((link) => !link.hidden)?.click();
});
document.addEventListener('keydown', (e) => {
  if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
    e.preventDefault();
    openSearch();
  }
});
const selected = document.querySelector('.bar [aria-current]');
if (selected) selected.parentElement.scrollLeft = Math.max(0, selected.offsetLeft - innerWidth / 2);

for (const table of document.querySelectorAll('.prices')) {
  const body = table.tBodies[0];
  table.addEventListener('click', (e) => {
    const button = e.target.closest('[data-sort]');
    if (!button) {
      if (e.target.closest('a') || window.getSelection()?.toString()) return;
      e.target.closest('tbody tr')?.querySelector('.plan').click();
      return;
    }
    const key = button.dataset.sort;
    const cell = button.closest('th');
    const direction = cell.ariaSort === 'ascending' || (!cell.ariaSort && key === 'vendors') ? -1 : 1;
    for (const th of table.querySelectorAll('[aria-sort]')) th.removeAttribute('aria-sort');
    cell.ariaSort = direction > 0 ? 'ascending' : 'descending';
    const rows = [...body.rows].sort((a, b) => {
      const x = a.dataset[key],
        y = b.dataset[key];
      if (x === '' || y === '') return Number(x === '') - Number(y === '');
      return direction * (Number(x) - Number(y));
    });
    body.append(...rows);
  });
}
const form = document.querySelector('.checker form');
form?.addEventListener('submit', (e) => {
  e.preventDefault();
  const price = form.querySelector('input').valueAsNumber;
  const low = Number(form.dataset.low),
    high = Number(form.dataset.high);
  const verdict =
    price < low
      ? '低于常见区间，请核实订阅期限和开通方式'
      : price > high
        ? '高于常见区间，可比较相同地区和服务条件的其他报价'
        : '在常见区间内，仍需核实交付条件';
  document.querySelector('.checker output').textContent = `¥${price.toFixed(2)} ${verdict}。`;
});
