const $ = (id) => document.getElementById(id);
const READ_KEY = 'read-articles';
const STALE_HOURS = 3;

const FEEDS = {
  economy: {
    file: 'data/news.json',
    about: '경제지가 공개하는 ‘경제 많이 본 뉴스’ 순위를 합칩니다.',
  },
  chips: {
    file: 'data/chips.json',
    about: 'IT 전문지의 많이 본 순위와 경제지의 산업·증권 많이 본 순위에서, 제목에 반도체 관련 말이 있는 기사만 골라 합칩니다. 기사 옆 순위는 다른 분야 기사까지 포함한 그 신문의 순위입니다.',
  },
  pharma: {
    file: 'data/pharma.json',
    about: '제약·바이오 전문지인 약업신문, 히트뉴스, 메디파나뉴스, 바이오스펙테이터가 공개하는 많이 본 순위를 합칩니다.',
  },
};
const hash = location.hash.slice(1);
let current = Object.hasOwn(FEEDS, hash) ? hash : 'economy';

function loadRead() {
  try { return JSON.parse(localStorage.getItem(READ_KEY)) || []; } catch { return []; }
}

function markRead(url, link) {
  link.classList.add('read');
  const urls = [url, ...loadRead().filter((u) => u !== url)].slice(0, 200);
  try { localStorage.setItem(READ_KEY, JSON.stringify(urls)); } catch { /* private mode */ }
}

function formatTime(iso) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(iso)).replaceAll(' ', '\u00a0'); // keep the time on one line
}

function makeLink(url, text) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = text;
  return a;
}

function makeItem(item, read) {
  const li = document.createElement('li');

  const rank = document.createElement('span');
  rank.className = 'rank';
  rank.textContent = item.rank;

  const title = makeLink(item.url, item.title);
  title.className = 'title';
  if (read.includes(item.url)) title.classList.add('read');
  title.addEventListener('click', () => markRead(item.url, title));

  const meta = document.createElement('p');
  meta.className = 'meta';
  item.places.forEach((p, i) => {
    if (i > 0) meta.append(', ');
    const label = `${p.source} ${p.rank}위`;
    // The first paper is the one the title already links to.
    meta.append(i === 0 ? label : makeLink(p.url, label));
  });
  meta.append(` · ${formatTime(item.published)}`);

  li.append(rank, title, meta);
  return li;
}

function render(news) {
  $('period').textContent = news.days === 1 ? '어제와 오늘 나온 기사입니다.' : `최근 ${news.days}일 사이에 나온 기사입니다. 새 기사가 10개보다 적으면 기간을 하루씩 넓힙니다.`;
  const read = loadRead();
  $('list').replaceChildren(...news.items.map((item) => makeItem(item, read)));

  const hours = (Date.now() - new Date(news.updated)) / 3600000;
  $('status').textContent = hours > STALE_HOURS
    ? `${formatTime(news.updated)}에 모은 순위입니다. 그 뒤로 새 순위를 받지 못했습니다.`
    : `${formatTime(news.updated)} 기준`;

  const names = (ok) => news.sources.filter((s) => s.ok === ok).map((s) => s.name).join(', ');
  const failed = names(false);
  $('sources').textContent = `이번 순위에 쓴 신문: ${names(true)}.` + (failed ? ` 가져오지 못한 신문: ${failed}.` : '');
}

async function load() {
  const feed = current;
  $('refresh').disabled = true;
  $('date').textContent = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date());
  try {
    const res = await fetch(FEEDS[feed].file, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const news = await res.json();
    if (feed === current) render(news);
  } catch (err) {
    console.error(err);
    if (feed === current) $('status').textContent = '뉴스를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침을 눌러 주세요.';
  } finally {
    if (feed === current) $('refresh').disabled = false;
  }
}

function showTab(feed) {
  current = feed;
  for (const name of Object.keys(FEEDS)) {
    const tab = $(`tab-${name}`);
    tab.setAttribute('aria-selected', name === feed);
    tab.tabIndex = name === feed ? 0 : -1;
  }
  $(`tab-${feed}`).scrollIntoView({ block: 'nearest', inline: 'nearest' });
  $('panel').setAttribute('aria-labelledby', `tab-${feed}`);
  $('about').textContent = FEEDS[feed].about;
  $('list').replaceChildren();
  $('period').textContent = '';
  $('sources').textContent = '';
  $('status').textContent = '뉴스를 불러오는 중입니다.';
  load();
}

for (const name of Object.keys(FEEDS)) {
  $(`tab-${name}`).addEventListener('click', () => {
    history.replaceState(null, '', name === 'economy' ? location.pathname : `#${name}`);
    showTab(name);
    scrollTo(0, 0);
  });
}
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const names = Object.keys(FEEDS);
  const step = e.key === 'ArrowRight' ? 1 : names.length - 1;
  const other = $(`tab-${names[(names.indexOf(current) + step) % names.length]}`);
  other.click();
  other.focus();
});
$('refresh').addEventListener('click', load);

// An installed app stays open in the background; refresh when the user comes back to it.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 5 * 60000) load();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
showTab(current);
