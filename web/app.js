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
    about: '서울경제의 증권·금융과 머니투데이의 증권·금융·국제 많이 본 순위에서 주식, 금리, 환율 기사를 골라 합칩니다. 코인 기사는 뺍니다. 위쪽 수치는 하루 한 번 나오는 한국은행 통계와 국제 금 시세로, 실시간이 아니며 투자 권유도 아닙니다. 소비자물가는 1년 전보다 오른 비율, 성장률은 바로 앞 분기보다 커진 비율, 회사채는 신용등급 AA- 기준입니다.',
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
  ai: {
    ...VIEWS,
    file: 'data/ai.json',
    about: '전자신문 AI·SW와 통신, 머니투데이 IT/과학, 지디넷코리아 컴퓨팅·인터넷과 경제지 산업면의 많이 본 순위에서 AI·소프트웨어·보안·통신·플랫폼 기사를 골라 합칩니다. 반도체와 전자제품 기사는 각 탭에 있습니다.',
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
// One of these falls out each time the pistachio is opened, like a fortune cookie.
const CHEERS = [
  '오늘의 나, 생각보다 잘하고 있어요 🌿',
  '좋은 일은 꼭 예고 없이 찾아와요 🎁',
  '잠깐 하늘 한 번 보고 갈까요? ☁️',
  '작은 한 걸음도 분명히 앞으로예요 👣',
  '웃을 준비 됐나요? 오늘이 먼저 웃네요 😊',
  '어제보다 딱 한 뼘만 가벼워지기 🎈',
  '당신이 있어 든든한 사람이 꼭 있어요 🤝',
  '숨 한 번 크게, 어깨는 툭 내려놓기 🍃',
  '서두르지 않아도 꽃은 제때 펴요 🌷',
  '오늘 할 일 하나 끝냈다면 이미 성공 🎉',
  '물 한 잔이면 기분도 새로고침 💧',
  '걱정은 반으로, 간식은 두 배로 🍪',
  '지금 이 순간도 나중엔 좋은 추억 📷',
  '괜찮아요, 다시 하면 더 잘될 거예요 🌤️',
  '당신의 다정함은 생각보다 멀리 가요 💌',
  '햇살처럼, 존재만으로 충분해요 ☀️',
  '느려도 멈추지 않으면 도착해요 🐢',
  '오늘도 나에게 박수 세 번, 짝짝짝 👏',
  '맛있는 한 끼가 오늘을 구할 거예요 🍚',
  '마음에도 창문 활짝, 환기 시간이에요 🪟',
  '운은 움직이는 사람 편이래요 🍀',
  '잘 쉬는 것도 실력이에요 🛋️',
  '고마운 사람에게 안부 한 줄 어때요? 📱',
  '비 온 뒤 공기처럼 산뜻한 하루 되기 🌈',
  '내일의 내가 오늘의 나를 고마워할 거예요 🙌',
  '좋아하는 노래 한 곡이면 충분한 날 🎧',
  '당신의 속도가 가장 좋은 속도예요 🚲',
  '새싹도 처음엔 아주 작았어요 🌱',
  '오늘의 행운은 이미 주머니 속에 ✨',
  '껍질이 단단할수록 속은 더 고소해요 💚',
];
// Days worth remembering: shown under the title on the day (by name the day before), and in the
// day's first pistachio. Keys are month-day; LUNAR_DAYS are dates in the Korean lunar calendar.
const DAYS = {
  '1-1': ['새해 첫날', '올 한 해도 고소하게, 새해 복 많이 받으세요 🌅'],
  '3-1': ['삼일절', '그날의 만세를 기억합니다 🇰🇷'],
  '4-3': ['제주 4·3 추념일', '동백꽃처럼 잊지 않겠습니다'],
  '4-5': ['식목일', '마음에도 나무 한 그루 심어요 🌳'],
  '4-16': ['세월호 참사 기억의 날', '잊지 않겠습니다 🎗️'],
  '4-19': ['4·19혁명 기념일', '용기 낸 사람들을 기억합니다'],
  '5-1': ['노동절', '오늘도 애쓴 당신, 고맙습니다 💪'],
  '5-5': ['어린이날', '오늘은 모두 조금 더 신나게 🎈'],
  '5-8': ['어버이날', '전화 한 통이 제일 큰 선물이에요 🌹'],
  '5-15': ['스승의 날', '고마운 선생님 한 분 떠올려 봐요 ✏️'],
  '5-18': ['5·18민주화운동 기념일', '오월의 광주를 기억합니다'],
  '5-21': ['부부의 날', '둘이 하나 되는 날, 손 한 번 꼭 잡아요 💑'],
  '6-6': ['현충일', '오전 10시, 1분의 묵념으로 기억합니다'],
  '6-10': ['6·10민주항쟁 기념일', '함께 외친 목소리를 기억합니다'],
  '6-25': ['6·25전쟁일', '지켜 낸 분들을 기억합니다'],
  '7-17': ['제헌절', '우리 헌법이 태어난 날이에요 📜'],
  '8-14': ['일본군 ‘위안부’ 피해자 기림의 날', '할머니들의 용기를 기억합니다'],
  '8-15': ['광복절', '빛을 되찾은 날을 기억합니다 🇰🇷'],
  '10-1': ['국군의 날', '지켜 주는 분들, 고맙습니다'],
  '10-3': ['개천절', '하늘이 열린 날, 하늘 한 번 보기 ☁️'],
  '10-9': ['한글날', '오늘은 예쁜 우리말로 안부를 전해요 ✍️'],
  '10-25': ['독도의 날', '우리 땅 독도를 기억해요 🌊'],
  '11-17': ['순국선열의 날', '이름 모를 분들까지 기억합니다'],
  '12-25': ['성탄절', '따뜻한 하루 보내세요 🎄'],
};
const LUNAR_DAYS = {
  '1-1': ['설날', '새해 복 많이 받으세요 🌕'],
  '1-15': ['정월대보름', '보름달에 소원 하나 빌어요 🌕'],
  '4-8': ['부처님 오신 날', '마음에 등불 하나 켜요 🪷'],
  '5-5': ['단오', '시원한 바람 같은 하루 되세요 🍃'],
  '8-15': ['추석', '더도 말고 덜도 말고 오늘만 같아라 🌕'],
};
function findDay(date) {
  const key = (locale, calendar) => {
    const format = new Intl.DateTimeFormat(locale, { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
    if (format.resolvedOptions().calendar !== calendar) return ''; // this browser lacks the calendar
    const part = (type) => format.formatToParts(date).find((p) => p.type === type)?.value;
    return `${part('month')}-${part('day')}`;
  };
  return LUNAR_DAYS[key('en-u-ca-dangi', 'dangi')] || DAYS[key('en-US', 'gregory')];
}
function showDay(now = new Date()) {
  const today = findDay(now);
  const next = findDay(new Date(now.getTime() + 86400000));
  const line = today ? `오늘은 ${today[0]} · ${today[1]}` : next ? `내일은 ${next[0]}, 잊지 마세요` : '';
  $('day').textContent = line;
  $('day').hidden = !line;
}

// Today's date; a tap switches between the solar and the Korean lunar calendar.
let lunar = false;
function lunarDate(date) {
  const format = new Intl.DateTimeFormat('en-u-ca-dangi', { timeZone: 'Asia/Seoul', month: 'numeric', day: 'numeric' });
  if (format.resolvedOptions().calendar !== 'dangi') return ''; // this browser lacks the calendar
  const part = (type) => format.formatToParts(date).find((p) => p.type === type).value;
  const month = part('month'); // a leap month reads like "4bis"
  return `음력 ${/bis/.test(month) ? '윤' : ''}${parseInt(month, 10)}월 ${part('day')}일`;
}
function showDate(now = new Date()) {
  const solar = new Intl.DateTimeFormat('ko-KR', { timeZone: 'Asia/Seoul', month: 'long', day: 'numeric', weekday: 'short' }).format(now);
  const other = lunarDate(now);
  $('date').disabled = !other;
  $('date-text').textContent = lunar && other ? other : solar;
  $('date-to').textContent = lunar ? '양력' : '음력';
  $('date-to').hidden = !other;
}
$('date').addEventListener('click', () => {
  lunar = !lunar;
  showDate();
});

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

  $('thanks').hidden = false;
}

async function load() {
  const feed = current;
  $('refresh').disabled = true;
  showDate();
  showDay();
  showFigures(feed === 'market');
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

// How many were opened today on this device
let nuts = { day: '', count: 0 };
try { nuts = JSON.parse(localStorage.getItem('nuts')) || nuts; } catch { /* private mode */ }
function countNut() {
  const day = new Date().toDateString();
  nuts = { day, count: nuts.day === day ? nuts.count + 1 : 1 };
  try { localStorage.setItem('nuts', JSON.stringify(nuts)); } catch { /* private mode */ }
  return nuts.count;
}

// The pistachio after the last story: opening it shows the maker's note (written in index.html).
function openNut(open) {
  $('nut').setAttribute('aria-expanded', open);
  if (open) {
    const count = countNut();
    const day = count === 1 && findDay(new Date());
    // Starts at a different one each day, then goes on in order, also after the app is reopened.
    $('cheer').textContent = day ? day[1] : CHEERS[(Math.floor(Date.now() / 86400000) * 7 + count) % CHEERS.length];
    $('tap').textContent = `한 알 더 까기 · 오늘 ${count}알째`;
  } else {
    $('tap').textContent = '톡! 까 보기';
  }
  $('note-text').hidden = !open;
  $('reply').textContent = '';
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
// Every tap opens a nut: an open one closes first, then cracks again with the next line.
let reopening = false;
$('nut').addEventListener('click', () => {
  if (reopening) return;
  if ($('note-text').hidden) {
    openNut(true);
    // The note opens below the nut, so bring both into view.
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches;
    $('nut').scrollIntoView({ block: 'start', behavior: calm ? 'auto' : 'smooth' });
    return;
  }
  reopening = true;
  const feed = current;
  $('note').style.minHeight = `${$('note').offsetHeight}px`; // keeps the page from jumping
  openNut(false);
  setTimeout(() => {
    reopening = false;
    $('note').style.minHeight = '';
    if (feed === current) openNut(true);
  }, 320);
});
// A thank-you stays on this screen: nothing is sent, so the reply does not claim to have received it.
$('love').addEventListener('click', () => {
  $('reply').textContent = '천천히 쓰세요. 내일 또 까 둘게요!';
  if (matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  for (let i = 0; i < 12; i++) {
    const heart = document.createElement('i');
    heart.textContent = ['💚', '💛', '💗'][i % 3];
    heart.setAttribute('aria-hidden', 'true');
    heart.style.setProperty('--x', `${(i - 5.5) * 20 + Math.random() * 16 - 8}px`);
    heart.style.setProperty('--y', `${-90 - Math.random() * 90}px`);
    heart.style.animationDelay = `${Math.random() * 0.25}s`;
    heart.addEventListener('animationend', () => heart.remove());
    $('love').append(heart);
  }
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
