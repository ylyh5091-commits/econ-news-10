// Key market figures above the stocks and rates news, from data/figures.json (see collect.ps1).
const won = (v) => `${v.toLocaleString('ko-KR', { maximumFractionDigits: 1 })}원`;
const fixed = (digits) => (v) => v.toLocaleString('ko-KR', { minimumFractionDigits: digits, maximumFractionDigits: digits });
const percent = (digits) => (v) => `${v.toFixed(digits)}%`;
const FIGURE_GROUPS = [
  { name: '시장', big: true, show: { kospi: fixed(2), kosdaq: fixed(2), dollar: won, gold: won } },
  { name: '금리·채권', show: { base: percent(2), bond: percent(2), bond10: percent(2), corporate: percent(2) } },
  // The Fed sets a quarter-point range; the value is its upper end.
  { name: '물가·경기', period: true, show: { prices: percent(1), growth: percent(1), jobless: percent(1), fed: (v) => `${(v - 0.25).toFixed(2)}~${v.toFixed(2)}` } },
];

const POLICY = ['base', 'fed'];

// 20261211, 202611 or 2026Q3
function formatPeriod(day) {
  if (day.includes('Q')) return `${day.slice(5)}분기`;
  const month = `${Number(day.slice(4, 6))}월`;
  return day.length === 8 ? `${month} ${Number(day.slice(6))}일` : month;
}

function makeSpark(points, trend) {
  const values = points.map((p) => p.value);
  const low = Math.min(...values);
  const range = Math.max(...values) - low || 1;
  const at = values.map((v, i) => [2 + (i * 56) / (values.length - 1), 19 - ((v - low) / range) * 16]);
  const [x, y] = at[at.length - 1];
  return `<svg class="spark ${trend}" viewBox="0 0 62 22" width="62" height="22" aria-hidden="true"><polyline points="${at.map((p) => p.map((n) => n.toFixed(1)).join()).join(' ')}"/><circle cx="${x}" cy="${y.toFixed(1)}" r="2.6"/></svg>`;
}

function makeFigure(item, format, group) {
  const last = item.points[item.points.length - 1];
  // Policy rates move a few times a year, so a move stays marked while it is among the last ten days.
  const before = POLICY.includes(item.id) ? item.points[0] : item.points[item.points.length - 2];
  const change = before ? Number((last.value - before.value).toFixed(3)) : 0;
  const trend = change > 0 ? 'up' : change < 0 ? 'down' : 'flat';
  const size = Math.abs(change).toLocaleString('ko-KR', { maximumFractionDigits: 2 });
  const el = document.createElement('div');
  el.className = 'figure';
  const add = (tag, className, text) => {
    const part = document.createElement(tag);
    part.className = className;
    part.textContent = text;
    el.append(part);
    return part;
  };
  add('dt', 'name', item.name);
  if (group.big && item.points.length > 2) el.insertAdjacentHTML('beforeend', makeSpark(item.points, trend));
  add('dd', 'value', format(last.value));
  const note = add('dd', `change ${trend}`, '');
  if (trend === 'flat') {
    note.textContent = before ? '변동 없음' : '';
  } else {
    note.innerHTML = `<span aria-hidden="true">${trend === 'up' ? '▲' : '▼'}</span><span class="sr">${trend === 'up' ? '오름' : '내림'}</span> `;
    note.append(group.big ? `${size} (${Math.abs((change / before.value) * 100).toFixed(2)}%)` : size);
  }
  if (group.period) add('dd', 'period', formatPeriod(last.day));
  return el;
}

function renderFigures(figures) {
  const byId = Object.fromEntries(figures.items.map((item) => [item.id, item]));
  const blocks = FIGURE_GROUPS.map((group) => {
    const list = document.createElement('dl');
    list.className = group.big ? 'big' : 'small';
    list.setAttribute('aria-label', group.name);
    for (const [id, format] of Object.entries(group.show)) {
      if (byId[id]) list.append(makeFigure(byId[id], format, group));
    }
    const title = document.createElement('h2');
    title.textContent = group.name;
    return list.children.length ? [title, list] : [];
  }).flat();
  const day = (id) => byId[id] && formatPeriod(byId[id].points[byId[id].points.length - 1].day);
  const notes = [];
  if (day('kospi')) notes.push(`${day('kospi')} 마감 기준, 하루 전과 비교(물가·경기는 지난 발표와 비교)`);
  if (day('gold')) notes.push(`금은 ${day('gold')} 국제 시세를 원으로 바꾼 값으로 금은방 가격과 다름`);
  const note = document.createElement('p');
  note.className = 'note';
  note.textContent = `${notes.join(' · ')} · 자료: 한국은행 ECOS, 뉴욕 연방준비은행, currency-api`;
  $('figures').replaceChildren(...blocks, note);
}

let figuresLoaded = false;
async function showFigures(on) {
  $('figures').hidden = !on || !figuresLoaded;
  if (!on) return;
  try {
    const res = await fetch('data/figures.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    renderFigures(await res.json());
    figuresLoaded = true;
    $('figures').hidden = current !== 'market';
  } catch (err) {
    console.error(err); // the news works without the figures
  }
}
