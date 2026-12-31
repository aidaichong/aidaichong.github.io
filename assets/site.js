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

for (const plot of document.querySelectorAll('.plot')) {
  const points = [...plot.querySelectorAll('circle')];
  const cursor = plot.querySelector('line');
  const tip = plot.nextElementSibling;
  let index = points.length - 1;
  function show(i) {
    index = Math.max(0, Math.min(points.length - 1, i));
    const x = points[index].cx.baseVal.value;
    cursor.setAttribute('visibility', 'visible');
    cursor.setAttribute('x1', x);
    cursor.setAttribute('x2', x);
    tip.style.setProperty('--x', `${(100 * x) / plot.viewBox.baseVal.width}%`);
    tip.textContent = points[index].textContent;
  }
  function hide() {
    cursor.setAttribute('visibility', 'hidden');
    tip.textContent = '';
  }
  plot.addEventListener('pointermove', (e) => {
    const bounds = plot.getBoundingClientRect();
    const x = ((e.clientX - bounds.left) * plot.viewBox.baseVal.width) / bounds.width;
    const distance = (point) => Math.abs(point.cx.baseVal.value - x);
    show(points.reduce((nearest, point, i) => (distance(point) < distance(points[nearest]) ? i : nearest), 0));
  });
  plot.addEventListener('focus', () => show(index));
  plot.addEventListener('keydown', (e) => {
    if (e.key === 'ArrowLeft' || e.key === 'ArrowRight') {
      e.preventDefault();
      show(index + (e.key === 'ArrowLeft' ? -1 : 1));
    }
  });
  plot.addEventListener('pointerleave', hide);
  plot.addEventListener('blur', hide);
}
