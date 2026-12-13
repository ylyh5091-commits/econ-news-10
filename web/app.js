const $ = (id) => document.getElementById(id);
const READ_KEY = 'read-articles';
const STALE_HOURS = 3;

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
  }).format(new Date(iso));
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
  $('refresh').disabled = true;
  $('date').textContent = new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'long',
  }).format(new Date());
  try {
    const res = await fetch('data/news.json', { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    render(await res.json());
  } catch (err) {
    console.error(err);
    $('status').textContent = '뉴스를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침을 눌러 주세요.';
  } finally {
    $('refresh').disabled = false;
  }
}

$('refresh').addEventListener('click', load);

// An installed app stays open in the background; refresh when the user comes back to it.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 5 * 60000) load();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
load();
