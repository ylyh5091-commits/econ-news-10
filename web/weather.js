// The weather card. The city is picked by hand, so the app never asks for the phone's location.
const CITY_KEY = 'weather-city';
const CITIES = {
  서울: [37.57, 126.98], 인천: [37.46, 126.71], 수원: [37.26, 127.03], 춘천: [37.88, 127.73],
  강릉: [37.75, 128.88], 청주: [36.64, 127.49], 세종: [36.48, 127.29], 대전: [36.35, 127.38],
  전주: [35.82, 127.15], 광주: [35.16, 126.85], 대구: [35.87, 128.6], 포항: [36.02, 129.34],
  울산: [35.54, 129.31], 부산: [35.18, 129.08], 창원: [35.23, 128.68], 제주: [33.5, 126.53],
};

const SUN = '<g class="sun"><circle cx="32" cy="32" r="12"/><path d="M32 8v6M32 50v6M8 32h6M50 32h6M15 15l4.3 4.3M44.7 44.7 49 49M15 49l4.3-4.3M44.7 19.3 49 15"/></g>';
const MOON = '<path class="moon" d="M41 46A19 19 0 0 1 30 12a20 20 0 1 0 20 28 19 19 0 0 1-9 6z"/>';
const CLOUD = '<path class="cloud" d="M20 50a10 10 0 0 1-1-20 14 14 0 0 1 27-2 11 11 0 0 1 0 22z"/>';
const small = (shape) => `<g transform="translate(22 -4) scale(0.7)">${shape}</g>`;
const high = (shape) => `<g transform="translate(0 -10)">${shape}</g>`;
const fall = (name, path) => `<g class="${name}">${[20, 32, 44].map((x) => `<path d="M${x} 46${path}"/>`).join('')}</g>`;
const SKY = {
  clear: (day) => (day ? SUN : MOON),
  partly: (day) => small(day ? SUN : MOON) + CLOUD,
  cloudy: () => CLOUD,
  fog: () => high(CLOUD) + '<path class="fog" d="M12 48h40M18 56h28"/>',
  rain: () => high(CLOUD) + fall('rain', 'l-3 9'),
  snow: () => high(CLOUD) + fall('snow', 'v0.1'),
  storm: () => high(CLOUD) + '<path class="bolt" d="M34 38 25 50h7l-3 11 11-14h-7l4-9z"/>',
};

// WMO weather codes
function kindOf(code) {
  if (code <= 1) return 'clear';
  if (code === 2) return 'partly';
  if (code === 3) return 'cloudy';
  if (code <= 48) return 'fog';
  if (code >= 95) return 'storm';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  return 'rain';
}

// One line that helps before going out; the most urgent thing wins.
function tipFor(w) {
  const now = kindOf(w.current.weather_code);
  if (now === 'storm') return '천둥번개가 쳐요. 실내가 안전해요';
  if (now === 'rain') return '지금 비가 와요. 우산 챙기세요';
  if (now === 'snow') return '지금 눈이 와요. 길 미끄럼 조심하세요';

  const from = w.hourly.time.findIndex((t) => t > w.current.time);
  const wet = w.hourly.precipitation_probability.findIndex((p, i) => i >= from && i < from + 12 && p >= 50);
  if (from >= 0 && wet >= 0) {
    const hour = Number(w.hourly.time[wet].slice(11, 13));
    const when = `${hour < 12 ? '오전' : '오후'} ${hour % 12 || 12}시쯤`;
    const kind = kindOf(w.hourly.weather_code[wet]);
    const what = kind === 'snow' ? '눈' : kind !== 'rain' && w.hourly.temperature_2m[wet] <= 2 ? '비나 눈' : '비';
    return `${when} ${what} 올 수 있어요. 우산 챙기세요`;
  }
  const [max, min] = [w.daily.temperature_2m_max[0], w.daily.temperature_2m_min[0]];
  if (min <= -10) return '많이 추워요. 단단히 입으세요';
  if (max >= 33) return '무척 더워요. 물 자주 드세요';
  if (now === 'fog') return '안개가 꼈어요. 운전 조심하세요';
  if (max - min >= 12) return '일교차가 커요. 겉옷 챙기세요';
  if (min <= 0) return '쌀쌀해요. 따뜻하게 입으세요';
  return now === 'cloudy' ? '흐리지만 비 걱정은 없어요' : '나들이하기 좋은 하늘이에요';
}

const weather = { city: '서울', shown: '', at: 0 };

async function loadWeather() {
  const { city } = weather;
  if (weather.shown === city && Date.now() - weather.at < 15 * 60000) return;
  const [latitude, longitude] = CITIES[city];
  const query = new URLSearchParams({
    latitude, longitude, timezone: 'Asia/Seoul', forecast_days: 2,
    current: 'temperature_2m,weather_code,is_day',
    hourly: 'temperature_2m,precipitation_probability,weather_code',
    daily: 'temperature_2m_max,temperature_2m_min',
  });
  try {
    const res = await fetch(`https://api.open-meteo.com/v1/forecast?${query}`);
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const w = await res.json();
    if (city !== weather.city) return; // another city was picked meanwhile
    const degrees = (t) => `${Math.round(t) || 0}°`; // "|| 0" turns -0 into 0
    $('sky').innerHTML = SKY[kindOf(w.current.weather_code)](w.current.is_day === 1);
    $('temp').textContent = degrees(w.current.temperature_2m);
    $('tip').textContent = tipFor(w);
    $('range').textContent = `최저 ${degrees(w.daily.temperature_2m_min[0])} 최고 ${degrees(w.daily.temperature_2m_max[0])}`;
    Object.assign(weather, { shown: city, at: Date.now() });
    $('weather').hidden = false;
  } catch (err) {
    console.error(err);
    if (city !== weather.city) return;
    if (weather.shown) {
      weather.city = weather.shown; // keep what is on screen true to its label
      $('city').value = weather.shown;
      toast('날씨를 불러오지 못했습니다. 잠시 뒤 다시 골라 주세요.');
    } else {
      $('weather').hidden = true; // the news works without it
    }
  }
}

try { if (CITIES[localStorage.getItem(CITY_KEY)]) weather.city = localStorage.getItem(CITY_KEY); } catch { /* private mode */ }
$('city').append(...Object.keys(CITIES).map((name) => new Option(name)));
$('city').value = weather.city;
$('city').addEventListener('change', () => {
  weather.city = $('city').value;
  try { localStorage.setItem(CITY_KEY, weather.city); } catch { /* private mode */ }
  loadWeather();
});
$('refresh').addEventListener('click', loadWeather);
document.addEventListener('visibilitychange', () => { if (!document.hidden) loadWeather(); });
loadWeather();
