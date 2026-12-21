// 天氣/新聞/行情資料抓取 (自 main.ts 拆出, v2.9.0 P4)
import { config, taipeiDateStr } from './config';

export const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];

type FeedDeps = { onUpdate: () => void; onContentUpdate: () => void; getBridge: () => any };
let deps: FeedDeps | null = null;
export function initFeeds(d: FeedDeps): void { deps = d; }
function updateViews(): void { deps?.onUpdate(); }
function updateContent(): void { deps?.onContentUpdate(); }
export function setNewsIndex(i: number): void { newsIndex = i; }

type Quote = { price: number | null; change: number | null; tradeTime: string; isLive: boolean };
type NewsItem = { title: string; summary: string; summaryZh: string; time: string };
export let liveNews: NewsItem[] = [{ title: 'Connecting to live news...', summary: '', summaryZh: '', time: '--:--' }];
export let newsIndex = 0;

// 天氣
export let weatherTemp: number | null = null;
export let weatherDesc = '';
export let weeklyWeather: string[] = [];
export let weatherPlace = '台北';

export const quotes: Record<string, Quote> = {
  '0050': { price: null, change: null, tradeTime: '--', isLive: false },
  '00631L': { price: null, change: null, tradeTime: '--', isLive: false }
};
export let stockSource = 'TWSE';
let lastQuoteTimestamp = 0;

// ==========================================
// 天氣: 手機定位 (SDK getAppLocation) -> 瀏覽器定位 -> 台北預設
// ==========================================
function weatherCodeDesc(code: number): string {
  if (code === 0) return '晴';
  if (code <= 2) return '多雲';
  if (code === 3) return '陰';
  if (code === 45 || code === 48) return '霧';
  if (code >= 51 && code <= 57) return '毛毛雨';
  if (code >= 61 && code <= 67) return '雨';
  if (code >= 80 && code <= 82) return '陣雨';
  if (code >= 95) return '雷雨';
  return '多雲';
}

async function getCoords(): Promise<{ lat: number; lon: number; place: string }> {
  try {
    const bridge = deps?.getBridge();
    if (bridge && typeof bridge.getAppLocation === 'function') {
      const loc = await bridge.getAppLocation({ timeoutMs: 5000 });
      if (loc && isFinite(loc.latitude) && isFinite(loc.longitude)) {
        return { lat: loc.latitude, lon: loc.longitude, place: '目前位置' };
      }
    }
  } catch (e) { console.warn('SDK location failed:', e); }
  try {
    const pos = await new Promise<GeolocationPosition>((resolve, reject) => {
      if (!navigator.geolocation) reject(new Error('no geolocation'));
      else navigator.geolocation.getCurrentPosition(resolve, reject, { timeout: 5000 });
    });
    return { lat: pos.coords.latitude, lon: pos.coords.longitude, place: '目前位置' };
  } catch (e) { /* fall through */ }
  return { lat: 25.03, lon: 121.56, place: '台北' };
}

export async function fetchWeather() {
  try {
    const { lat, lon, place } = await getCoords();
    weatherPlace = place;
    const url = `https://api.open-meteo.com/v1/forecast?latitude=${lat}&longitude=${lon}` +
      `&current=temperature_2m,weather_code&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max` +
      `&timezone=Asia%2FTaipei&forecast_days=7`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    const temp = Number(data?.current?.temperature_2m);
    if (!isFinite(temp)) throw new Error('No weather data');
    weatherTemp = temp;
    weatherDesc = weatherCodeDesc(Number(data.current.weather_code));
    const d = data.daily;
    weeklyWeather = (d.time as string[]).slice(0, 4).map((date: string, i: number) => {
      const dow = WEEKDAYS_ZH[new Date(date + 'T00:00:00').getDay()];
      return `${date.slice(5)}(${dow}) ${weatherCodeDesc(Number(d.weather_code[i]))} ` +
        `${Math.round(d.temperature_2m_min[i])}-${Math.round(d.temperature_2m_max[i])}C 雨${d.precipitation_probability_max?.[i] ?? '--'}%`;
    });
  } catch (e) {
    console.warn('Weather fetch failed:', e);
    weatherTemp = null;
    weatherDesc = '';
    weeklyWeather = [];
  }
  updateViews();
}


// ==========================================
// 新聞: rss2json TechCrunch AI + 中文摘要翻譯
// 翻譯: Google gtx 免費端點優先, MyMemory 備援, 都失敗顯示英文摘要
// ==========================================
async function translateZh(text: string): Promise<string> {
  const clean = text.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
  if (!clean) return '';
  try {
    const url = `https://translate.googleapis.com/translate_a/single?client=gtx&sl=en&tl=zh-TW&dt=t&q=${encodeURIComponent(clean)}`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const out = (data[0] as any[]).map((seg) => seg[0]).join('');
      if (out) return out;
    }
  } catch (e) { /* try next */ }
  try {
    const url = `https://api.mymemory.translated.net/get?q=${encodeURIComponent(clean)}&langpair=en|zh-TW`;
    const res = await fetch(url);
    if (res.ok) {
      const data = await res.json();
      const out = String(data?.responseData?.translatedText || '');
      if (out && !out.includes('MYMEMORY WARNING')) return out;
    }
  } catch (e) { /* give up */ }
  return '';
}

export async function translateCurrentNews() {
  const item = liveNews[newsIndex];
  if (!item || item.summaryZh || !item.summary) return;
  const zh = await translateZh(item.summary);
  if (zh) { item.summaryZh = zh; updateContent(); }
}

export async function fetchNews() {
  try {
    const res = await fetch(config.newsApiUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    if (data && Array.isArray(data.items) && data.items.length > 0) {
      liveNews = data.items.slice(0, 8).map((it: any) => ({
        title: String(it.title || 'Untitled').trim(),
        summary: String(it.description || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300),
        summaryZh: '',
        time: it.pubDate ? it.pubDate.split(' ')[1]?.substring(0, 5) || 'LIVE' : 'LIVE'
      }));
      newsIndex = 0;
      updateViews();
      translateCurrentNews();
      return;
    }
    throw new Error('No items in rss2json');
  } catch (e) {
    console.warn('News RSS fetch failed:', e);
    liveNews = [{ title: '新聞暫時抓不到，點一下重試', summary: '', summaryZh: '', time: '--:--' }];
    newsIndex = 0;
    updateViews();
  }
}


// ==========================================
// 行情: TWSE 直連為主, FinMind 日收盤備援 (沿用既有邏輯)
// ==========================================
export async function fetchQuotes() {
  try {
    const url = `${config.twseApiUrl}?ex_ch=tse_0050.tw|tse_00631L.tw&json=1&delay=0&_=${Date.now()}`;
    const res = await fetch(url, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const data = await res.json();
    let validRecords = 0;
    let hasPrice = false;
    const fetched: Record<string, Quote> = {};
    if (Array.isArray(data.msgArray) && data.msgArray.length > 0) {
      for (const item of data.msgArray) {
        const symbol = String(item.c);
        if (symbol in quotes) {
          const y = (item.y && item.y !== '-') ? Number(item.y) : null;
          const z = (item.z && item.z !== '-') ? Number(item.z) : null;
          const price = z ?? y;
          if (price !== null) hasPrice = true;
          fetched[symbol] = {
            price,
            change: (price !== null && y !== null && y !== 0) ? ((price - y) / y) * 100 : null,
            tradeTime: item.t || '--',
            isLive: z !== null
          };
          validRecords++;
        }
      }
    }
    if (validRecords > 0 && hasPrice) {
      for (const [symbol, q] of Object.entries(fetched)) quotes[symbol] = q;
      stockSource = 'TWSE';
      lastQuoteTimestamp = Date.now();
      updateViews();
      return;
    }
    throw new Error('No valid TWSE records');
  } catch (e) {
    console.warn('TWSE direct failed, trying FinMind:', e);
  }

  try {
    const startDate = taipeiDateStr(-7);
    const endDate = taipeiDateStr(0);
    const results = await Promise.all(
      ['0050', '00631L'].map(async (symbol) => {
        const url = `https://api.finmindtrade.com/api/v4/data?dataset=TaiwanStockPrice&data_id=${symbol}&start_date=${startDate}&end_date=${endDate}`;
        const res = await fetch(url, { cache: 'no-store' });
        if (!res.ok) throw new Error(`FinMind HTTP ${res.status}`);
        const data = await res.json();
        const rows = Array.isArray(data?.data) ? data.data : [];
        if (rows.length === 0) throw new Error(`No FinMind data for ${symbol}`);
        const latest = [...rows].sort((a: any, b: any) => String(a.date).localeCompare(String(b.date))).pop();
        const close = Number(latest.close);
        const spread = Number(latest.spread);
        if (!isFinite(close)) throw new Error(`Bad FinMind close for ${symbol}`);
        const prevClose = close - spread;
        return {
          symbol, price: close,
          change: isFinite(spread) && prevClose !== 0 ? (spread / prevClose) * 100 : null,
          date: String(latest.date || endDate)
        };
      })
    );
    for (const r of results) {
      quotes[r.symbol] = { price: r.price, change: r.change, tradeTime: r.date, isLive: false };
    }
    stockSource = 'FINMIND';
    lastQuoteTimestamp = Date.now();
  } catch (e) {
    console.warn('FinMind fetch failed:', e);
  }
  updateViews();
}

