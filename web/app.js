const $ = (id) => document.getElementById(id);
const READ_KEY = 'read-articles';
const SEEN_KEY = 'seen-articles';
const STALE_HOURS = 3;
const PRIVATE_KEY = 'show-private-tabs';

const VIEWS = {
  order: '많이 본 순',
  scoring: '각 신문 순위의 1위는 10점, 10위는 1점이고, 여러 신문에 오른 같은 소식은 점수를 더합니다. 점수가 같으면 최신 기사가 먼저입니다. 신문사가 조회수 자체는 공개하지 않아 실제 조회수 합계와는 다를 수 있습니다.',
};

const FEEDS = {
  economy: {
    ...VIEWS,
    file: 'data/news.json',
    about: '경제지가 공개하는 ‘경제 많이 본 뉴스’ 순위를 합칩니다.',
  },
  market: {
    ...VIEWS,
    file: 'data/market.json',
    about: '서울경제의 증권·금융과 머니투데이의 증권·금융·국제 많이 본 순위에서 주식, 금리, 환율 기사를 골라 합칩니다. 코인 기사는 뺍니다. 기사 모음일 뿐 투자 권유가 아닙니다.',
  },
  chips: {
    ...VIEWS,
    file: 'data/chips.json',
    about: 'IT 전문지의 많이 본 순위와 경제지의 산업·증권 많이 본 순위에서, 제목에 반도체 관련 말이 있는 기사만 골라 합칩니다. 기사 옆 순위는 다른 분야 기사까지 포함한 그 신문의 순위입니다.',
  },
  pharma: {
    ...VIEWS,
    file: 'data/pharma.json',
    about: '제약·바이오 전문지인 약업신문, 히트뉴스, 메디파나뉴스, 바이오스펙테이터가 공개하는 많이 본 순위를 합칩니다.',
  },
  food: {
    ...VIEWS,
    file: 'data/food.json',
    order: '대형 회사 먼저',
    about: '식품 전문지와 경제지의 많이 본 순위에서 식품·음료·외식 기사를 골라 합칩니다. 오리온, CJ, 풀무원 같은 대형 회사 소식을 먼저 보여주고, 10개가 안 되면 다른 식품 소식으로 채웁니다.',
  },
  electronics: {
    ...VIEWS,
    file: 'data/electronics.json',
    about: '전자신문 전자, 지디넷코리아 홈/모바일, 전기신문과 산업지의 많이 본 순위에서 가전·스마트폰·배터리·전력기기 기사를 골라 합칩니다. 반도체 기사는 반도체 탭에 있습니다.',
  },
  graphic: {
    private: true,
    file: 'data/graphic.json',
    order: '최신순',
    about: '연합뉴스와 이투데이의 그래픽 뉴스 코너에서 정치·경제·사회·문화 소식을 모읍니다. 스포츠는 뺍니다.',
    scoring: '두 곳 모두 그래픽 뉴스의 조회수 순위를 공개하지 않아, 많이 본 순서가 아닙니다. 두 곳이 함께 다룬 주제를 먼저 보여주고, 나머지는 최신순입니다.',
  },
  infographic: {
    private: true,
    file: 'data/infographic.json',
    order: '최신순',
    about: '뉴시스의 그래픽 뉴스와 정부 정책브리핑의 카드뉴스를 모읍니다. 스포츠와 행사 홍보는 뺍니다.',
    scoring: '조회수 순위가 공개되지 않아 많이 본 순서가 아닙니다. 두 곳이 함께 다룬 주제를 먼저 보여주고, 나머지는 최신순입니다.',
  },
};
const hash = location.hash.slice(1);
const loaded = {}; // last list per tab, so switching back is instant

// Private tabs and the button that shares the app stay hidden until the owner taps the title
// five times on this device. This only keeps them out of sight: the site is public, so its
// address can still be passed on and the data files opened directly.
let showPrivate = false;
try { showPrivate = localStorage.getItem(PRIVATE_KEY) === '1'; } catch { /* private mode */ }
const visibleFeeds = () => Object.keys(FEEDS).filter((name) => showPrivate || !FEEDS[name].private);
let current = visibleFeeds().includes(hash) ? hash : 'economy';

function loadRead() {
  try { return JSON.parse(localStorage.getItem(READ_KEY)) || []; } catch { return []; }
}

function markRead(url, link) {
  link.classList.add('read');
  const urls = [url, ...loadRead().filter((u) => u !== url)].slice(0, 200);
  try { localStorage.setItem(READ_KEY, JSON.stringify(urls)); } catch { /* private mode */ }
}

// Articles that were not in the list this device saw last time. The marks stay until a newer
// list arrives, so refreshing does not wipe them. Nothing is marked on the first visit.
function findNew(feed, news) {
  let all = {};
  try { all = JSON.parse(localStorage.getItem(SEEN_KEY)) || {}; } catch { /* private mode */ }
  const last = all[feed];
  if (last && news.updated <= last.updated) return last.fresh;
  const urls = (item) => item.places.map((p) => p.url);
  const fresh = last ? news.items.filter((item) => !urls(item).some((u) => last.urls.includes(u))).map((item) => item.url) : [];
  const known = [...new Set([...news.items.flatMap(urls), ...(last ? last.urls : [])])].slice(0, 150);
  all[feed] = { updated: news.updated, urls: known, fresh };
  try { localStorage.setItem(SEEN_KEY, JSON.stringify(all)); } catch { /* private mode */ }
  return fresh;
}

let toastTimer;
function toast(text) {
  $('toast').textContent = text;
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => { $('toast').textContent = ''; }, 2500);
}

// The phone's share sheet; on browsers without one, copy the link.
async function share(title, url) {
  try {
    if (navigator.share) {
      await navigator.share({ title, url });
    } else {
      await navigator.clipboard.writeText(`${title}\n${url}`);
      toast('링크를 복사했습니다.');
    }
  } catch (err) {
    if (err.name !== 'AbortError') toast('공유하지 못했습니다. 기사를 열어 주소를 복사해 주세요.');
  }
}

function formatTime(iso) {
  return new Intl.DateTimeFormat('ko-KR', {
    timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', hour: 'numeric', minute: '2-digit',
  }).format(new Date(iso)).replaceAll(' ', '\u00a0'); // keep the time on one line
}

// "어제 오후 3:35" for recent articles, the date for older ones
function formatPublished(iso) {
  const day = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Seoul' }).format(d);
  const date = new Date(iso);
  const label = { [day(new Date())]: '오늘', [day(new Date(Date.now() - 86400000))]: '어제' }[day(date)];
  if (!label) return formatTime(iso);
  const time = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', hour: 'numeric', minute: '2-digit' }).format(date);
  return `${label} ${time}`.replaceAll(' ', '\u00a0');
}

function makeLink(url, text) {
  const a = document.createElement('a');
  a.href = url;
  a.target = '_blank';
  a.rel = 'noopener';
  a.textContent = text;
  return a;
}

function makeItem(item, read, newUrls, tag) {
  const el = document.createElement(tag);
  el.className = 'story';
  el.style.setProperty('--share', `${(11 - item.rank) * 10}%`); // bar length in style.css

  const rank = document.createElement('span');
  rank.className = 'rank';
  rank.textContent = item.rank;

  const title = makeLink(item.url, item.title);
  title.className = 'title';
  if (read.includes(item.url)) title.classList.add('read');
  title.addEventListener('click', () => markRead(item.url, title));

  const meta = document.createElement('p');
  meta.className = 'meta';
  if (newUrls.includes(item.url)) {
    const badge = document.createElement('span');
    badge.className = 'new';
    badge.textContent = 'NEW';
    meta.append(badge, ' ');
  }
  item.places.forEach((p, i) => {
    if (i > 0) meta.append(', ');
    const label = p.rank ? `${p.source} ${p.rank}위` : p.source;
    // The first paper is the one the title already links to.
    meta.append(i === 0 ? label : makeLink(p.url, label));
  });
  meta.append(` · ${formatPublished(item.published)}`);

  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'share';
  button.setAttribute('aria-label', `공유: ${item.title}`);
  button.innerHTML = '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M12 15V4M8 7.5 12 3.5l4 4M6 11.5H5V20h14v-8.5h-1"/></svg>';
  button.addEventListener('click', () => share(item.title, item.url));

  el.append(rank, title, meta, button);
  return el;
}

function render(news) {
  $('period').textContent = news.days === 1 ? '어제와 오늘 나온 기사입니다.' : `최근 ${news.days}일 사이에 나온 기사입니다. 새 기사가 10개보다 적으면 기간을 하루씩 넓힙니다.`;
  const read = loadRead();
  const newUrls = findNew(current, news);
  const [first, ...rest] = news.items;
  $('lead').replaceChildren(makeItem(first, read, newUrls, 'article'));
  $('list').replaceChildren(...rest.map((item) => makeItem(item, read, newUrls, 'li')));

  const hours = (Date.now() - new Date(news.updated)) / 3600000;
  $('status').textContent = hours > STALE_HOURS
    ? `${formatTime(news.updated)}에 모은 순위입니다. 그 뒤로 새 순위를 받지 못했습니다.`
    : `${formatTime(news.updated)} 기준 · ${FEEDS[current].order}`;

  // since: the paper could not be read this time, so its last list (at most a day old) is used.
  const names = (list) => list.map((s) => s.name).join(', ');
  const fresh = news.sources.filter((s) => s.ok);
  const older = news.sources.filter((s) => !s.ok && s.since);
  const missing = news.sources.filter((s) => !s.ok && !s.since);
  const lines = [];
  if (fresh.length) lines.push(`이번 순위에 쓴 신문: ${names(fresh)}.`);
  if (older.length) lines.push(`이번에 받지 못해 앞서 받은 순위를 쓴 신문: ${older.map((s) => `${s.name}(${formatTime(s.since)})`).join(', ')}.`);
  if (missing.length) lines.push(`가져오지 못한 신문: ${names(missing)}.`);
  $('sources').textContent = lines.join(' ');

  $('effort').textContent = `이 10개를 고르려고 언론사 코너 ${fresh.length + older.length}곳을 살펴봤습니다.`;
  $('thanks').hidden = false;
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
    loaded[feed] = news;
    if (feed === current) render(news);
  } catch (err) {
    console.error(err);
    if (feed === current) $('status').textContent = '뉴스를 불러오지 못했습니다. 인터넷 연결을 확인하고 새로고침을 눌러 주세요.';
  } finally {
    if (feed === current) $('refresh').disabled = false;
  }
}

// The pistachio after the last story: opening it shows the maker's note (written in index.html).
function openNut(open) {
  $('nut').setAttribute('aria-expanded', open);
  $('note-text').hidden = !open;
}

function showTab(feed) {
  current = feed;
  openNut(false);
  $('thanks').hidden = true;
  $('share-app').hidden = !showPrivate;
  for (const name of Object.keys(FEEDS)) {
    const tab = $(`tab-${name}`);
    tab.hidden = !visibleFeeds().includes(name);
    tab.setAttribute('aria-selected', name === feed);
    tab.tabIndex = name === feed ? 0 : -1;
  }
  $(`tab-${feed}`).scrollIntoView({ block: 'nearest', inline: 'center' });
  $('panel').setAttribute('aria-labelledby', `tab-${feed}`);
  $('about').textContent = FEEDS[feed].about;
  $('scoring').textContent = FEEDS[feed].scoring;
  if (loaded[feed]) {
    render(loaded[feed]);
  } else {
    $('lead').replaceChildren();
    $('list').replaceChildren();
    $('period').textContent = '';
    $('sources').textContent = '';
    $('status').textContent = '뉴스를 불러오는 중입니다.';
  }
  load();
}

function openTab(name) {
  history.replaceState(null, '', name === 'economy' ? location.pathname : `#${name}`);
  showTab(name);
  scrollTo(0, 0);
}

for (const name of Object.keys(FEEDS)) $(`tab-${name}`).addEventListener('click', () => openTab(name));

let taps = [];
document.querySelector('h1').addEventListener('click', () => {
  taps = [...taps.filter((t) => Date.now() - t < 3000), Date.now()];
  if (taps.length < 5) return;
  taps = [];
  showPrivate = !showPrivate;
  try { localStorage.setItem(PRIVATE_KEY, showPrivate ? '1' : '0'); } catch { /* private mode */ }
  openTab(showPrivate ? 'graphic' : 'economy');
});
document.querySelector('[role="tablist"]').addEventListener('keydown', (e) => {
  if (e.key !== 'ArrowLeft' && e.key !== 'ArrowRight') return;
  const names = visibleFeeds();
  const step = e.key === 'ArrowRight' ? 1 : names.length - 1;
  const other = $(`tab-${names[(names.indexOf(current) + step) % names.length]}`);
  other.click();
  other.focus();
});
$('refresh').addEventListener('click', load);
$('nut').addEventListener('click', () => {
  openNut($('note-text').hidden);
  $('note').scrollIntoView({ block: 'nearest' }); // the note may open below the screen
});
$('share-app').addEventListener('click', () => share('오늘의 뉴스 10', location.origin + location.pathname));

// An installed app stays open in the background; refresh when the user comes back to it.
let hiddenAt = 0;
document.addEventListener('visibilitychange', () => {
  if (document.hidden) hiddenAt = Date.now();
  else if (Date.now() - hiddenAt > 5 * 60000) load();
});

if ('serviceWorker' in navigator) navigator.serviceWorker.register('sw.js').catch(console.error);
showTab(current);
