// 設定型別、預設值、驗證與 localStorage 存取 (自 main.ts 拆出, v2.9.0 P4)
const STORAGE_KEY = 'even_hud_555_config_v140';
const QUIZ_KEY = 'even_hud_555_quiz_v210';
const XP_KEY = 'even_hud_555_xp_v210';

export type VocabSource = 'favorite' | 'bbc' | 'review' | 'import' | 'bank';
export type Vocab = {
  word: string;
  pos: string;
  meaning: string;
  example: string;
  exampleZh?: string;
  source?: VocabSource;
};

export type AppConfig = {
  vocabInterval: number;
  stockInterval: number;
  newsInterval: number;
  borderMode: number;
  randomCount: number;
  twseApiUrl: string;
  newsApiUrl: string;
  vocabFeedUrl: string; // 公開 JSON 清單 URL (免 token), 預設 GitHub vocab-feed.json; 空=用預設
  ttsEnabled: boolean;
  vocabList: Vocab[];
};

export const DEFAULT_VOCAB: Vocab[] = [
  { word: 'SCHEDULE', pos: 'n.', meaning: '行程', example: 'I have a busy schedule today.', exampleZh: '我今天行程很滿。' },
  { word: 'GROCERIES', pos: 'n.', meaning: '雜貨', example: 'We buy groceries on Saturday morning.', exampleZh: '我們週六早上買雜貨。' },
  { word: 'COMMUTE', pos: 'v.', meaning: '通勤', example: 'I commute to work by MRT every day.', exampleZh: '我每天搭捷運通勤。' },
  { word: 'LAUNDRY', pos: 'n.', meaning: '洗衣', example: 'I do the laundry on Sunday.', exampleZh: '我週日洗衣服。' },
  { word: 'APPOINTMENT', pos: 'n.', meaning: '預約', example: 'I have a dentist appointment tomorrow.', exampleZh: '我明天預約了牙醫。' },
  { word: 'REMINDER', pos: 'n.', meaning: '提醒', example: 'Set a reminder to pay the bill.', exampleZh: '設定提醒繳帳單。' },
  { word: 'ROUTINE', pos: 'n.', meaning: '日常作息', example: 'I follow the same routine every weekday.', exampleZh: '我平日作息都一樣。' },
  { word: 'ERRAND', pos: 'n.', meaning: '雜事', example: 'I have a few errands to run today.', exampleZh: '我今天有幾件雜事要辦。' },
  { word: 'DELIVERY', pos: 'n.', meaning: '外送', example: 'The delivery will arrive this afternoon.', exampleZh: '外送下午會到。' },
  { word: 'RECEIPT', pos: 'n.', meaning: '收據', example: 'Please keep the receipt for the refund.', exampleZh: '請保留收據以便退款。' },
  { word: 'CHARGE', pos: 'v.', meaning: '充電', example: 'I need to charge my phone tonight.', exampleZh: '我今晚要幫手機充電。' },
  { word: 'RESERVATION', pos: 'n.', meaning: '訂位', example: 'I made a reservation for dinner tonight.', exampleZh: '我訂了今晚的晚餐位子。' },
  { word: 'SUBSCRIPTION', pos: 'n.', meaning: '訂閱', example: 'My subscription renews every month.', exampleZh: '我的訂閱每月自動續訂。' },
  { word: 'INSURANCE', pos: 'n.', meaning: '保險', example: 'I need to renew my insurance this month.', exampleZh: '我這個月要續保險。' },
  { word: 'RENEW', pos: 'v.', meaning: '續約', example: 'Please renew the contract before Friday.', exampleZh: '請在週五前續約。' },
  { word: 'EXPIRE', pos: 'v.', meaning: '到期', example: 'My points will expire next month.', exampleZh: '我的點數下個月到期。' },
  { word: 'BUDGET', pos: 'n.', meaning: '預算', example: 'We need to stay within the budget.', exampleZh: '我們要控制在預算內。' },
  { word: 'EXPENSE', pos: 'n.', meaning: '支出', example: 'Rent is my biggest expense.', exampleZh: '房租是我最大的支出。' },
  { word: 'TRANSFER', pos: 'v.', meaning: '轉帳', example: 'I transfer money to my savings account.', exampleZh: '我把錢轉到儲蓄帳戶。' },
  { word: 'BALANCE', pos: 'n.', meaning: '餘額', example: 'Check your balance before you pay.', exampleZh: '付款前先看餘額。' },
  { word: 'REFUND', pos: 'n.', meaning: '退款', example: 'Can I get a refund for this?', exampleZh: '這個可以退款嗎？' },
  { word: 'WARRANTY', pos: 'n.', meaning: '保固', example: 'The warranty covers two years.', exampleZh: '保固有兩年。' },
  { word: 'DEADLINE', pos: 'n.', meaning: '截止日', example: 'The deadline is next Monday.', exampleZh: '截止日是下週一。' },
  { word: 'CONFIRM', pos: 'v.', meaning: '確認', example: 'Please confirm your booking.', exampleZh: '請確認你的預訂。' },
  { word: 'WORKOUT', pos: 'n.', meaning: '訓練', example: 'I have a workout at noon today.', exampleZh: '我今天中午要訓練。' },
  { word: 'PROTEIN', pos: 'n.', meaning: '蛋白質', example: 'Chicken breast is high in protein.', exampleZh: '雞胸肉蛋白質很高。' },
  { word: 'TIRED', pos: 'adj.', meaning: '累的', example: 'I feel tired after work.', exampleZh: '下班後我覺得很累。' },
  { word: 'SLEEPY', pos: 'adj.', meaning: '想睡的', example: 'I get sleepy after lunch.', exampleZh: '午餐後我會想睡。' },
  { word: 'PRACTICE', pos: 'v.', meaning: '練習', example: 'I practice English every day.', exampleZh: '我每天練習英文。' },
  { word: 'CONFIDENT', pos: 'adj.', meaning: '有自信的', example: 'Speak slowly and stay confident.', exampleZh: '慢慢說，保持自信。' },
  { word: 'IMPEDANCE', pos: 'n.', meaning: '阻抗', example: 'Impedance matching prevents reflections.', exampleZh: '阻抗匹配可避免反射。' },
  { word: 'BANDWIDTH', pos: 'n.', meaning: '頻寬', example: 'This link has enough bandwidth.', exampleZh: '這條鏈路頻寬足夠。' }
];

export const DEFAULT_CONFIG: AppConfig = {
  vocabInterval: 15000,
  stockInterval: 60000,
  newsInterval: 30000,
  borderMode: 1,
  randomCount: 30,
  twseApiUrl: 'https://mis.twse.com.tw/stock/api/getStockInfo.jsp',
  newsApiUrl: 'https://api.rss2json.com/v1/api.json?rss_url=https%3A%2F%2Ftechcrunch.com%2Fcategory%2Fartificial-intelligence%2Ffeed%2F',
  vocabFeedUrl: 'https://raw.githubusercontent.com/Nickwu555wu/even-hub-hud_555/main/vocab-feed.json',
  ttsEnabled: true,
  vocabList: [...DEFAULT_VOCAB]
};


export let config: AppConfig = { ...DEFAULT_CONFIG };
export function setConfig(c: AppConfig): void { config = c; }
export const wrongCounts: Record<string, number> = {};

export function taipeiDateStr(offsetDays: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(Date.now() + offsetDays * 86400000));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

// ==========================================
// 設定驗證與存取 (沿用既有機制, 匯入單字支援 exampleZh)
// ==========================================
export function validateAndSanitizeConfig(raw: any): AppConfig | null {
  if (!raw || typeof raw !== 'object') return null;
  const validVocab: Vocab[] = [];
  if (Array.isArray(raw.vocabList) && raw.vocabList.length > 0) {
    for (const item of raw.vocabList) {
      const meaning = item?.meaning ?? item?.zh;
      if (item && typeof item.word === 'string' && typeof meaning === 'string') {
        validVocab.push({
          word: String(item.word).trim(),
          pos: String(item.pos || 'n.').trim(),
          meaning: String(meaning).trim(),
          example: String(item.example || '').trim(),
          exampleZh: String(item.exampleZh || '').trim(),
          source: (['favorite', 'bbc', 'review', 'import', 'bank'].includes(item.source) ? item.source : 'import') as VocabSource
        });
      }
    }
  }
  if (validVocab.length === 0) return null;
  return {
    vocabInterval: typeof raw.vocabInterval === 'number' && raw.vocabInterval >= 0 ? raw.vocabInterval : 15000,
    stockInterval: typeof raw.stockInterval === 'number' && raw.stockInterval >= 10000 ? raw.stockInterval : 60000,
    newsInterval: typeof raw.newsInterval === 'number' && raw.newsInterval >= 0 ? raw.newsInterval : 30000,
    borderMode: raw.borderMode === 0 ? 0 : 1,
    randomCount: [30, 40, 50].includes(raw.randomCount) ? raw.randomCount : 30,
    twseApiUrl: typeof raw.twseApiUrl === 'string' && raw.twseApiUrl.startsWith('http') ? raw.twseApiUrl : DEFAULT_CONFIG.twseApiUrl,
    newsApiUrl: typeof raw.newsApiUrl === 'string' && raw.newsApiUrl.startsWith('http') ? raw.newsApiUrl : DEFAULT_CONFIG.newsApiUrl,
    vocabFeedUrl: typeof raw.vocabFeedUrl === 'string' && raw.vocabFeedUrl.startsWith('http') ? raw.vocabFeedUrl : DEFAULT_CONFIG.vocabFeedUrl,
    ttsEnabled: raw.ttsEnabled !== false,
    vocabList: validVocab
  };
}

export function loadConfig(): void {
  try {
    const rawStr = localStorage.getItem(STORAGE_KEY);
    if (rawStr) {
      const validated = validateAndSanitizeConfig(JSON.parse(rawStr));
      if (validated) {
        config = validated;
        if (config.newsApiUrl.includes('news.google.com')) {
          config.newsApiUrl = DEFAULT_CONFIG.newsApiUrl;
          saveConfig();
        }
        // 舊字庫少於 30 個時補上新版日常字 (不重複)
        if (config.vocabList.length < 30) {
          const have = new Set(config.vocabList.map((v) => v.word));
          for (const v of DEFAULT_VOCAB) if (!have.has(v.word)) config.vocabList.push(v);
          saveConfig();
        }
      }
    }
    const savedWrong = JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}');
    for (const k of Object.keys(wrongCounts)) delete wrongCounts[k];
    Object.assign(wrongCounts, savedWrong);
  } catch (e) { console.warn('Config load fallback:', e); }
}

export function saveConfig(): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); }
  catch (e) { console.warn('Config save error:', e); }
}

export function saveWrongCounts(): void {
  try { localStorage.setItem(QUIZ_KEY, JSON.stringify(wrongCounts)); } catch (e) { /* ignore */ }
}

// XP: 今日複習張數 / 30
export function xpToday(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(XP_KEY) || '{}');
    return raw.date === taipeiDateStr(0) ? Number(raw.count || 0) : 0;
  } catch (e) { return 0; }
}
export function bumpXp(): void {
  try {
    localStorage.setItem(XP_KEY, JSON.stringify({ date: taipeiDateStr(0), count: xpToday() + 1 }));
  } catch (e) { /* ignore */ }
}

