import './style.css';
import { VOCAB_BANK } from './vocab-bank';
import { SEED_PRIORITY } from './vocab-seed';
import { preloadEspeak, synthesizeEspeak, espeakFailReason } from './espeak-tts';
import { preloadSano, synthesizeSano, sanoReady, sanoFailed, sanoFailReason } from './sano-tts';

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerUpgrade,
  OsEventTypeList
} from '@evenrealities/even_hub_sdk';

const STORAGE_KEY = 'even_hud_555_config_v140';
const QUIZ_KEY = 'even_hud_555_quiz_v210';
const XP_KEY = 'even_hud_555_xp_v210';
const FEED_KEY = 'even_hud_555_vocab_feed_v240';

export type VocabSource = 'favorite' | 'bbc' | 'review' | 'import' | 'bank';
export type Vocab = {
  word: string;
  pos: string;
  meaning: string;
  example: string;
  exampleZh?: string;
  source?: VocabSource;
};

type Quote = { price: number | null; change: number | null; tradeTime: string; isLive: boolean };
type NewsItem = { title: string; summary: string; summaryZh: string; time: string };

type AppConfig = {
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

const DEFAULT_VOCAB: Vocab[] = [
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

const DEFAULT_CONFIG: AppConfig = {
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

let config: AppConfig = { ...DEFAULT_CONFIG };
let liveNews: NewsItem[] = [{ title: 'Connecting to live news...', summary: '', summaryZh: '', time: '--:--' }];

type PageType = 'REVIEW' | 'QUIZ' | 'TODAY' | 'NEWS' | 'WEATHER' | 'TOOLS';
const PAGES: PageType[] = ['REVIEW', 'QUIZ', 'TODAY', 'NEWS', 'WEATHER', 'TOOLS'];
const MENU_LABELS: Record<PageType, string> = {
  REVIEW: '複習', QUIZ: '測驗', TODAY: '今日', NEWS: '新聞', WEATHER: '天氣', TOOLS: '工具'
};
let pageIndex = 0;
let focused = false; // false=選單模式(滑動切選單), true=進入頁面(滑動做頁面操作)
let vocabIndex = 0;
let newsIndex = 0;
let batteryLevel: number | null = null;

// 天氣
let weatherTemp: number | null = null;
let weatherDesc = '';
let weeklyWeather: string[] = [];
let weatherPlace = '台北';

// 測驗
type QuizState = { word: Vocab; options: string[]; answer: number; selected: number; answered: boolean; correct: boolean };
let quiz: QuizState | null = null;
let quizScore = 0;
let quizTotal = 0;
let wrongCounts: Record<string, number> = {};

// 工具
const TOOL_MODES = ['計時 60秒', '計時 90秒', '計時 120秒', '碼錶'];
let toolMode = 1;
let toolRunning = false;
let toolSeconds = 90;
let toolFlash = false;
let toolTimer: any = null;

const quotes: Record<string, Quote> = {
  '0050': { price: null, change: null, tradeTime: '--', isLive: false },
  '00631L': { price: null, change: null, tradeTime: '--', isLive: false }
};
let stockSource = 'TWSE';
let lastQuoteTimestamp = 0;

let bridge: any = null;
let isGlassesStarted = false;
let isEventSubscribed = false;
let isUpdatingGlasses = false;
let hasPendingUpdate = false;
let lastActionTimestamp = 0;
let lastEventDebug = '-'; // 除錯: 最後收到的眼鏡事件 (顯示在 header)

let vocabTimer: any = null;
let stockTimer: any = null;
let newsTimer: any = null;
let weatherTimer: any = null;
let clockTimer: any = null;

// ==========================================
// 手機發音 (TTS)
// Even Hub SDK 無音訊輸出/TTS API, 眼鏡也無喇叭, 發音只能在手機 WebView 播。
// 線上 TTS 音檔被 Even App 擋、speechSynthesis 缺失、Kitten 神經 TTS 28MB
// 載入逾時, v2.6.0 改 eSpeak 小引擎全部離線合成但太機械。
// v2.7.0 試 Piper 小模型 (21.5MB) 實機載入不行, v2.8.0 改 sanoTTS Amy,
// v2.8.1 換 heart voice (snt_nano, 約 8.2MB 打包): 就緒後全部單字用
// sanoTTS 念, 載入期間/失敗 (30 秒逾時) 自動退 eSpeak, 不等、不沒聲音。
// 單字與例句分開合成播放, 中間停頓約 600ms (v2.8.1, 原本連在一起念)。
// 首次需點手機面板解鎖 AudioContext。
// ==========================================
let ttsStatus = 'sanoTTS待載入';
let ttsUnlocked = false;

function setTtsStatus(s: string): void {
  if (ttsStatus === s) return;
  ttsStatus = s;
  const el = document.getElementById('tts-status');
  if (el) el.textContent = `TTS 狀態：${s}`;
  try { void updateViews(); } catch (e) { /* 版面未就緒 */ }
}

let audioCtx: AudioContext | null = null;
let currentSource: AudioBufferSourceNode | null = null;
let speakSeq = 0; // 換卡競態: 只播最後一次請求

async function playSamples(samples: Float32Array, sampleRate: number, seq: number, engine = 'eSpeak'): Promise<boolean> {
  try {
    if (!audioCtx) audioCtx = new (window.AudioContext || (window as any).webkitAudioContext)();
    if (audioCtx.state === 'suspended') await audioCtx.resume();
    if (audioCtx.state !== 'running') { setTtsStatus('被拒:需點面板解鎖'); return false; }
    if (seq !== speakSeq) return true; // 已換卡, 不播舊的
    if (currentSource) { try { currentSource.stop(); } catch (e) { /* ignore */ } }
    const buffer = audioCtx.createBuffer(1, samples.length, sampleRate);
    buffer.copyToChannel(samples as Float32Array<ArrayBuffer>, 0);
    const src = audioCtx.createBufferSource();
    src.buffer = buffer;
    src.connect(audioCtx.destination);
    currentSource = src;
    // 等播完才 resolve, 單字/例句才能接停頓依序播; 換卡 stop() 也會觸發
    // onended, 之後靠 seq 檢查擋掉舊卡後續段落。timeout 是 onended 沒來
    // 的保險 (buffer 時長 + 500ms)。
    const ended = new Promise<void>((resolve) => {
      src.onended = () => resolve();
      setTimeout(resolve, buffer.duration * 1000 + 500);
    });
    src.start();
    ttsUnlocked = true;
    // sanoTTS 失敗退 eSpeak 時保留失敗原因顯示, 不被播放狀態蓋掉
    if (engine === 'eSpeak' && sanoFailed()) {
      setTtsStatus(`sanoTTS失敗:${sanoFailReason().slice(0, 28)}+eSpeak備援♪`);
    } else {
      setTtsStatus(`♪播放中(${engine})`);
    }
    await ended;
    return true;
  } catch (e: any) {
    setTtsStatus(`${engine}失敗:播放-${e?.message || '未知'}`);
    return false;
  }
}

type SpeakAudio = { samples: Float32Array; sampleRate: number; engine: string };

// 合成一段文字: sanoTTS 就緒用 sanoTTS; 載入期間/失敗先用 eSpeak 念,
// 不等 (v2.8.0)。sanoTTS 合成失敗該段也退 eSpeak。
async function synthPart(text: string): Promise<SpeakAudio | null> {
  if (sanoReady()) {
    const audio = await synthesizeSano(text);
    if (audio) return { ...audio, engine: 'sanoTTS' };
    setTtsStatus(`sanoTTS失敗:${sanoFailReason().slice(0, 36)}+eSpeak備援`);
  } else if (!sanoFailed()) {
    void preloadSano(setTtsStatus); // 背景載入, 本次先 eSpeak
  }
  const audio = await synthesizeEspeak(text, (s) => {
    // sanoTTS 載入中/失敗狀態優先顯示, 不被 eSpeak 狀態蓋掉
    if (!sanoReady() && !sanoFailed()) return;
    if (sanoFailed()) { setTtsStatus(`sanoTTS失敗:${sanoFailReason().slice(0, 36)}+eSpeak備援`); return; }
    setTtsStatus(s);
  });
  if (!audio) {
    const r = espeakFailReason();
    setTtsStatus(r ? `eSpeak失敗:${r.slice(0, 60)}` : 'eSpeak失敗:未知');
    return null;
  }
  return { ...audio, engine: 'eSpeak' };
}

const SPEAK_PAUSE_MS = 600; // 單字與例句之間的停頓 (v2.8.1)

// 依序播各段 (單字 -> 停頓 -> 例句), eSpeak 備援同樣分開念。
// 換卡競態: seq 變了就停, 不播舊卡的後續段落。
function speakParts(parts: string[]): void {
  const texts = parts.map((t) => t.trim()).filter(Boolean);
  if (!texts.length) return;
  const seq = ++speakSeq;
  void (async () => {
    let next: Promise<SpeakAudio | null> | null = synthPart(texts[0]);
    for (let i = 0; i < texts.length; i++) {
      const audio = await next;
      if (seq !== speakSeq || !audio) return;
      const playing = playSamples(audio.samples, audio.sampleRate, seq, audio.engine);
      // 播放期間先合成下一段 (WebAudio 播放不受同步合成阻塞), 接得順
      next = i + 1 < texts.length ? synthPart(texts[i + 1]) : null;
      await playing;
      if (seq !== speakSeq) return;
      if (i + 1 < texts.length) {
        await new Promise((r) => setTimeout(r, SPEAK_PAUSE_MS));
        if (seq !== speakSeq) return;
      }
    }
  })();
}

function speakCard(v: Vocab | undefined): void {
  if (!v || !config.ttsEnabled) return;
  speakParts(v.example ? [v.word.toLowerCase(), v.example] : [v.word.toLowerCase()]);
}

function byId<T extends HTMLElement = HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`Missing #${id}`);
  return el as T;
}

// ==========================================
// 像素寬度斷行: G2 字體是比例字體 (非等寬), 舊版用「字元單位」估算
// (英文 1 單位=約16px) 嚴重高估寬度, 例句提早換行。改用官方
// @evenrealities/pretext 量測的實際字寬 (px): 英文小寫約 11px、
// 空格 5px、CJK/─/★/♪ 20px。內寬 = 容器寬 - 2*(padding 4 + border 2):
// 全屏 576-12=564px, 選單預覽 488-12=476px (留 8px kerning 餘裕)。
// ==========================================
const ASCII_PX: Record<string, number> = {
  ' ': 5, '!': 4, '"': 6, '#': 15, '$': 13, '%': 14, '&': 16, "'": 4, '(': 7, ')': 7,
  '*': 8, '+': 10, ',': 5, '-': 10, '.': 5, '/': 8, ':': 4, ';': 5, '<': 10, '=': 10,
  '>': 10, '?': 12, '@': 17, '[': 7, '\\': 8, ']': 7, '^': 10, '_': 9, '`': 4,
  '{': 9, '|': 4, '}': 9, '~': 16
};
function charPx(ch: string): number {
  const code = ch.codePointAt(0) || 0;
  if (code < 128) {
    if (ASCII_PX[ch] !== undefined) return ASCII_PX[ch];
    if (ch >= '0' && ch <= '9') return 12;
    if (ch === 'M' || ch === 'W' || ch === 'm' || ch === 'w') return 16;
    if (ch === 'i' || ch === 'l' || ch === 'I') return 5;
    if (ch >= 'A' && ch <= 'Z') return 12;
    return 11; // 小寫字母
  }
  if ((code >= 0x4e00 && code <= 0x9fff) || (code >= 0x3400 && code <= 0x4dbf) ||
      (code >= 0x3000 && code <= 0x303f) || (code >= 0xff00 && code <= 0xffef) ||
      ch === '─' || ch === '★' || ch === '♪') return 20;
  return 12;
}
function textPx(s: string): number { let w = 0; for (const ch of s) w += charPx(ch); return w; }
function isCJK(ch: string): boolean { return charPx(ch) === 20 && (ch.codePointAt(0) || 0) >= 0x2e80; }

function wrapSafe(text: string, maxPx: number = 556, maxLines: number = 2): string[] {
  const trimmed = (text || '').trim();
  if (!trimmed) return [];
  const tokens: string[] = [];
  let i = 0;
  while (i < trimmed.length) {
    const ch = trimmed[i];
    if (ch === ' ') { i++; continue; }
    if (isCJK(ch)) { tokens.push(ch); i++; continue; }
    let j = i;
    while (j < trimmed.length && trimmed[j] !== ' ' && !isCJK(trimmed[j])) j++;
    tokens.push(trimmed.slice(i, j));
    i = j;
  }
  const lines: string[] = [];
  let cur = ''; let curPx = 0;
  const pushLine = () => { if (cur) lines.push(cur); cur = ''; curPx = 0; };
  for (const tok of tokens) {
    if (lines.length >= maxLines) break;
    const tokPx = textPx(tok);
    if (tokPx > maxPx) {
      if (cur) pushLine();
      if (lines.length >= maxLines) break;
      let part = ''; let partPx = 0;
      for (const ch of tok) {
        const w = charPx(ch);
        if (partPx + w > maxPx) {
          lines.push(part);
          if (lines.length >= maxLines) break;
          part = ch; partPx = w;
        } else { part += ch; partPx += w; }
      }
      if (lines.length < maxLines && part) { cur = part; curPx = partPx; }
      continue;
    }
    const sepPx = cur && !isCJK(tok) && !isCJK(cur.slice(-1)) ? 5 : 0;
    if (curPx + sepPx + tokPx <= maxPx) {
      if (sepPx) { cur += ' '; curPx += 5; }
      cur += tok; curPx += tokPx;
    } else {
      pushLine();
      if (lines.length >= maxLines) break;
      cur = tok; curPx = tokPx;
    }
  }
  if (cur && lines.length < maxLines) lines.push(cur);
  return lines;
}

function parseCSVLine(text: string): string[] {
  const result: string[] = [];
  let cur = ''; let inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      if (inQuotes && text[i + 1] === '"') { cur += '"'; i++; } else inQuotes = !inQuotes;
    } else if (c === ',' && !inQuotes) { result.push(cur.trim()); cur = ''; }
    else cur += c;
  }
  result.push(cur.trim());
  return result;
}

// ==========================================
// 設定驗證與存取 (沿用既有機制, 匯入單字支援 exampleZh)
// ==========================================
function validateAndSanitizeConfig(raw: any): AppConfig | null {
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

function loadConfig(): void {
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
    wrongCounts = JSON.parse(localStorage.getItem(QUIZ_KEY) || '{}');
  } catch (e) { console.warn('Config load fallback:', e); }
}

function saveConfig(): void {
  try { localStorage.setItem(STORAGE_KEY, JSON.stringify(config)); }
  catch (e) { console.warn('Config save error:', e); }
}

function saveWrongCounts(): void {
  try { localStorage.setItem(QUIZ_KEY, JSON.stringify(wrongCounts)); } catch (e) { /* ignore */ }
}

// XP: 今日複習張數 / 30
function xpToday(): number {
  try {
    const raw = JSON.parse(localStorage.getItem(XP_KEY) || '{}');
    return raw.date === taipeiDateStr(0) ? Number(raw.count || 0) : 0;
  } catch (e) { return 0; }
}
function bumpXp(): void {
  try {
    localStorage.setItem(XP_KEY, JSON.stringify({ date: taipeiDateStr(0), count: xpToday() + 1 }));
  } catch (e) { /* ignore */ }
}

// ==========================================
// 內建字庫每日輪替: 起始日存 localStorage, 每天自動往下走 30 個
// 字庫來源 NGSL 1.2 (CC BY-SA 4.0), 已依初級日常會話排序
// ==========================================
const START_KEY = 'even_hud_555_start_v210';
function dayIndex(): number {
  try {
    let start = localStorage.getItem(START_KEY);
    if (!start) { start = taipeiDateStr(0); localStorage.setItem(START_KEY, start); }
    const diff = Math.floor((Date.parse(taipeiDateStr(0)) - Date.parse(start)) / 86400000);
    return Math.max(0, diff);
  } catch (e) { return 0; }
}
function todayWords(): Vocab[] {
  const start = (dayIndex() * 30) % VOCAB_BANK.length;
  const out: Vocab[] = [];
  for (let i = 0; i < 30; i++) out.push(VOCAB_BANK[(start + i) % VOCAB_BANK.length]);
  return out;
}
function seenWords(): Vocab[] {
  const n = Math.min(VOCAB_BANK.length, (dayIndex() + 1) * 30);
  return VOCAB_BANK.slice(0, n);
}
// 輪播清單: 收藏+BBC+到期複習優先 (feed 快取或內嵌種子, 面板匯入清單最優先),
// 不足補 4,000 字庫隨機, 總數照面板 30/40/50
let randomList: Vocab[] = [];
let feedList: Vocab[] = []; // 公開 JSON feed 抓到的每日清單 (快取於 localStorage)
const SOURCE_RANK: Record<string, number> = { favorite: 0, review: 1, bbc: 2, import: 0, bank: 3 };
function parseVocabItems(raw: any): Vocab[] {
  const items = Array.isArray(raw) ? raw : Array.isArray(raw?.items) ? raw.items : [];
  const out: Vocab[] = [];
  for (const item of items) {
    const meaning = item?.meaning ?? item?.zh;
    if (item && typeof item.word === 'string' && typeof meaning === 'string' && item.word.trim()) {
      out.push({
        word: item.word.trim(), pos: String(item.pos || 'n.').trim(),
        meaning: String(meaning).trim(), example: String(item.example || '').trim(),
        exampleZh: String(item.exampleZh || '').trim(),
        source: (['favorite', 'bbc', 'review', 'import', 'bank'].includes(item.source) ? item.source : 'import') as VocabSource
      });
    }
  }
  return out;
}
function priorityWords(): Vocab[] {
  // 面板匯入清單 (排除內建預設字, 避免舊設定 32 字佔滿) 最優先
  const defaultWords = new Set(DEFAULT_VOCAB.map((v) => v.word.toLowerCase()));
  const imported = config.vocabList.filter((v) => !defaultWords.has(v.word.toLowerCase()));
  const daily = feedList.length > 0 ? feedList : SEED_PRIORITY;
  const merged = [...imported, ...daily];
  const seen = new Set<string>();
  return merged
    .filter((v) => { const k = v.word.toLowerCase(); if (seen.has(k)) return false; seen.add(k); return true; })
    .sort((a, b) => (SOURCE_RANK[a.source || 'import'] ?? 0) - (SOURCE_RANK[b.source || 'import'] ?? 0));
}
function drawRandomList(): void {
  const priority = priorityWords();
  const have = new Set(priority.map((v) => v.word.toLowerCase()));
  const pool = VOCAB_BANK.filter((v) => !have.has(v.word.toLowerCase()));
  for (let i = pool.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [pool[i], pool[j]] = [pool[j], pool[i]];
  }
  const fill = pool.slice(0, Math.max(0, config.randomCount - priority.length))
    .map((v) => ({ ...v, source: 'bank' as VocabSource }));
  randomList = [...priority, ...fill].slice(0, config.randomCount);
  vocabIndex = 0;
}
// 開啟時自動抓公開 JSON 清單 (免 token); 失敗用 localStorage 快取, 再不行用內嵌種子
async function fetchVocabFeed(): Promise<void> {
  try {
    const cached = localStorage.getItem(FEED_KEY);
    if (cached) feedList = parseVocabItems(JSON.parse(cached));
  } catch (e) { /* ignore */ }
  if (feedList.length > 0) { drawRandomList(); updateViews(); }
  if (!config.vocabFeedUrl) return;
  try {
    const res = await fetch(config.vocabFeedUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = parseVocabItems(await res.json());
    if (items.length === 0) throw new Error('empty feed');
    feedList = items;
    try { localStorage.setItem(FEED_KEY, JSON.stringify(items)); } catch (e) { /* ignore */ }
    drawRandomList();
    updateViews();
  } catch (e) {
    console.warn('Vocab feed fetch failed, using cache/seed:', e);
  }
}
function reviewList(): Vocab[] {
  if (randomList.length === 0) drawRandomList();
  return randomList;
}
function currentCard(): Vocab {
  const list = reviewList();
  return list[vocabIndex % list.length] || list[0];
}
const SOURCE_LABEL: Record<string, string> = { favorite: '★收藏', review: '到期複習', bbc: 'BBC本集', import: '★匯入', bank: '字庫' };

// 單字顯示大小寫: 字庫存全大寫 (TECHNOLOGY), 顯示轉正常格式 (Technology);
// 已是正常大小寫的收藏/BBC 片語不動, 縮寫保留
const KEEP_CAPS = new Set(['AI', 'ETF', 'MRT', 'BBC', 'TOEIC', 'USA', 'UK', 'TV', 'PC', 'ID', 'OK', 'GPS', 'USB', 'Wi-Fi']);
function displayWord(word: string): string {
  if (!word || word !== word.toUpperCase() || !/[A-ZÀ-Þ]/.test(word)) return word;
  return word.split(/(\s+|-)/).map((part) => {
    if (!part || /^[\s-]+$/.test(part) || KEEP_CAPS.has(part)) return part;
    const lower = part.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join('');
}

// ==========================================
// Pip-Boy 版面內容 (v2.2.2)
// header 56 (STATS+日期天氣) / 選單88+內容488 高184 / 底部 48 (只留跑馬燈) = 288
// 內容內寬 (px): 全屏 576-2*(padding4+border2)=564, 選單預覽 488-12=476; 留 8px 餘裕
function contentPx(): number { return focused ? 556 : 468; }
// ==========================================
const WEEKDAYS_ZH = ['日', '一', '二', '三', '四', '五', '六'];
const EN_TEACHERS: Record<number, string> = { 1: 'Melanie', 3: 'Rafa', 5: 'Tala' };
const GYM_PLAN: Record<number, string> = { 1: '推日', 3: '拉日', 5: '教練課' };
const DINNERS = ['雞胸蔬菜鍋', '雞胸番茄蛋鍋', '雞胸味噌豆腐鍋', '雞胸咖哩蔬菜鍋', '雞胸泡菜豆腐鍋', '雞胸蔬菜鍋', '外食半飯去皮'];

function getHeaderContent(): string {
  const now = new Date();
  const hp = batteryLevel !== null ? `${Math.round(batteryLevel)}` : '--';
  const dateStr = `${now.getMonth() + 1}/${now.getDate()}(${WEEKDAYS_ZH[now.getDay()]})`;
  const timeStr = now.toTimeString().slice(0, 5);
  const wx = weatherTemp !== null ? `${weatherDesc}${Math.round(weatherTemp)}C` : '--C';
  const xp = Math.min((dayIndex() + 1) * 30, VOCAB_BANK.length);
  const tail = ` LVL 1 ─ HP ${hp}/100 ─ XP ${xp}/${VOCAB_BANK.length}`;
  // 目標寬 540px (內寬 568 留餘裕, 避免 XP 被擠到第二行)
  const dashes = '─'.repeat(Math.max(2, Math.floor((540 - textPx('STATS ') - textPx(tail)) / 20)));
  return `STATS ${dashes}${tail}\n${dateStr} ${timeStr}  ${wx}  EV:${lastEventDebug}`;
}

function getMenuContent(): string {
  const cur = PAGES[pageIndex];
  return PAGES.map((p) => p === cur ? `[${MENU_LABELS[p]}]` : ` ${MENU_LABELS[p]} `).join('\n');
}

function getTodayLines(): string[] {
  const dow = new Date().getDay();
  const a = quotes['0050'];
  const pA = a.price !== null ? a.price.toFixed(2) : '--.--';
  const cA = a.change !== null ? `${a.change > 0 ? '+' : ''}${a.change.toFixed(1)}%` : '--%';
  return [
    EN_TEACHERS[dow] ? `英文 21:00 ${EN_TEACHERS[dow]}` : '英文 今日無課',
    GYM_PLAN[dow] ? `訓練 中午 ${GYM_PLAN[dow]}` : '訓練 今日休息',
    `晚餐 ${DINNERS[dow]}`,
    `0050 ${pA} ${cA} ${stockSource}`,
    'Vault-Tec 提醒: 開口說英文'
  ];
}

function newQuiz(): void {
  const list = seenWords().length >= 10 ? seenWords() : VOCAB_BANK.slice(0, 30);
  // 答錯權重: 錯越多越容易被抽到
  const weights = list.map((v) => 1 + (wrongCounts[v.word] || 0) * 3);
  const totalW = weights.reduce((s, w) => s + w, 0);
  let r = Math.random() * totalW;
  let idx = 0;
  for (let i = 0; i < list.length; i++) { r -= weights[i]; if (r <= 0) { idx = i; break; } }
  const word = list[idx];
  const others = list.filter((v) => v.word !== word.word && v.meaning !== word.meaning)
    .sort(() => Math.random() - 0.5).slice(0, 2);
  const options = [word.meaning, ...others.map((v) => v.meaning)].sort(() => Math.random() - 0.5);
  quiz = { word, options, answer: options.indexOf(word.meaning), selected: 0, answered: false, correct: false };
}

function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60); const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function getContentContent(): string {
  const curPage = PAGES[pageIndex];
  const head = focused && curPage !== 'REVIEW' ? [`─ ${MENU_LABELS[curPage]} ─`] : [];
  // 內容欄 488px (無圖、無下方分頁), 每行上限 contentPx() 單位
  if (curPage === 'TODAY') return [...head, ...getTodayLines()].join('\n');

  if (curPage === 'REVIEW') {
    // 單字+中文置中, 例句(英文+中文翻譯)直接顯示在單字下方, 不用跑馬燈; 收藏字加 ★
    const list = reviewList();
    const v = currentCard();
    const u = contentPx();
    const star = v.source === 'favorite' || v.source === 'import' ? '★ ' : '';
    const lines = [
      `${star}${displayWord(v.word)}`,
      `${v.pos} ${v.meaning}`,
      ...wrapSafe(v.example, u, 2),
      ...wrapSafe(v.exampleZh || '', u, 2)
    ];
    return lines.slice(0, 6).join('\n');
  }

  if (curPage === 'QUIZ') {
    if (!quiz) newQuiz();
    const q = quiz!;
    const lines = [`${displayWord(q.word.word)} 是什麼意思? ${quizScore}/${quizTotal}`];
    q.options.forEach((opt, i) => {
      let mark = i === q.selected ? '>' : ' ';
      if (q.answered && i === q.answer) mark = 'O';
      if (q.answered && i === q.selected && !q.correct) mark = 'X';
      lines.push(`${mark} ${String.fromCharCode(65 + i)}. ${opt}`);
    });
    if (q.answered) lines.push(q.correct ? `答對了!${' ♪'} 點一下下一題` : `答錯, 是 ${q.word.meaning}${' ♪'}`);
    return [...head, ...lines].join('\n');
  }

  if (curPage === 'WEATHER') {
    if (weeklyWeather.length === 0) return [...head, `${weatherPlace}天氣`, '暫時抓不到', '點一下重試'].join('\n');
    return [...head, `${weatherPlace} 一週天氣`, ...weeklyWeather].join('\n');
  }

  if (curPage === 'TOOLS') {
    const lines = TOOL_MODES.map((m, i) => `${i === toolMode ? '[' : ' '}${m}${i === toolMode ? ']' : ''}`);
    const state = toolFlash ? '時間到! 時間到!' : toolRunning ? '進行中 點一下暫停' : '點一下開始';
    return [...head, ...lines, `${fmtClock(toolSeconds)} ${state}`].join('\n');
  }

  const item = liveNews[newsIndex] || { title: 'No news', summary: '', summaryZh: '', time: '--:--' };
  const title = wrapSafe(item.title, contentPx(), 2);
  const sum = wrapSafe(item.summaryZh || item.summary || '', contentPx(), 2);
  return [...head, `新聞 ${newsIndex + 1}/${liveNews.length}  TechCrunch ${item.time}`, ...title, ...sum, '單擊下一則 雙擊返回選單'].join('\n');
}

function getBottomContent(): string {
  // 底部列: 左來源、右複習進度 (右下角), 中間 TTS 狀態; 不重複單擊提示
  const list = reviewList();
  const v = currentCard();
  const src = SOURCE_LABEL[v?.source || 'bank'] || '字庫';
  const right = `複習 ${vocabIndex % list.length + 1}/${list.length}`;
  const mid = config.ttsEnabled ? `TTS:${ttsStatus}` : '';
  const left = mid ? `${src}  ${mid}` : src;
  const pad = Math.max(1, Math.floor((556 - textPx(left) - textPx(right)) / 5));
  return left + ' '.repeat(pad) + right;
}

// ==========================================
// BLE 更新佇列 (最新狀態優先, 可只更新部分容器)
// ==========================================
type Part = [number, string, () => string];
const ALL_PARTS: Part[] = [
  [1, 'header', getHeaderContent],
  [2, 'menu', getMenuContent],
  [3, 'content', getContentContent],
  [4, 'btm_hud', getBottomContent]
];

function currentParts(): Part[] {
  // 獨立全屏視窗時無選單容器 (id2), 只更新 header/content/bottom
  return focused ? [ALL_PARTS[0], ALL_PARTS[2], ALL_PARTS[3]] : ALL_PARTS;
}
function escHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

async function updateViews(parts: Part[] = currentParts(), lowPriority = false) {
  const curPage = PAGES[pageIndex];
  byId('page-indicator').textContent = `PAGE: ${curPage}${focused ? ' (進入)' : ''}`;
  byId('qv-title').textContent = MENU_LABELS[curPage];
  // 手機預覽照眼鏡版面並排: header / 左選單+右內容 / bottom (不再直向串接)
  byId('qv-body').innerHTML =
    `<div class="qv-head">${escHtml(getHeaderContent())}</div>` +
    (focused
      ? `<div class="qv-main"><div class="qv-content">${escHtml(getContentContent())}</div></div>`
      : `<div class="qv-main"><div class="qv-menu">${escHtml(getMenuContent())}</div>` +
        `<div class="qv-content">${escHtml(getContentContent())}</div></div>`) +
    `<div class="qv-foot">${escHtml(getBottomContent())}</div>`;

  if (!bridge) return;
  if (isUpdatingGlasses) { if (!lowPriority) hasPendingUpdate = true; return; }
  isUpdatingGlasses = true;
  hasPendingUpdate = false;
  try {
    for (const [id, name, fn] of parts) {
      await bridge.textContainerUpgrade(new TextContainerUpgrade({ containerID: id, containerName: name, content: fn() }));
    }
  } catch (e) {
    console.error('BLE upgrade failed:', e);
  } finally {
    isUpdatingGlasses = false;
    if (hasPendingUpdate) updateViews();
  }
}

function throttleAction(action: () => void) {
  const now = Date.now();
  if (now - lastActionTimestamp < 150) return;
  lastActionTimestamp = now;
  action();
}

// ==========================================
// 手勢操作: 選單模式滑動切選單/點進入; 頁面模式滑動操作/雙擊跳出
// ==========================================
function handleSwipe(dir: 1 | -1) {
  throttleAction(() => {
    if (!focused) {
      pageIndex = (pageIndex + dir + PAGES.length) % PAGES.length;
      updateViews();
      return;
    }
    const curPage = PAGES[pageIndex];
    if (curPage === 'QUIZ' && quiz && !quiz.answered) {
      quiz.selected = (quiz.selected + dir + quiz.options.length) % quiz.options.length;
    } else if (curPage === 'TOOLS' && !toolRunning) {
      toolMode = (toolMode + dir + TOOL_MODES.length) % TOOL_MODES.length;
      toolSeconds = [60, 90, 120, 0][toolMode];
      toolFlash = false;
    } else if (curPage === 'REVIEW') {
      const list = reviewList();
      vocabIndex = (vocabIndex + dir + list.length) % list.length;
      speakCard(list[vocabIndex]);
      resetVocabTimer();
    } else if (curPage === 'NEWS') {
      newsIndex = (newsIndex + dir + liveNews.length) % liveNews.length;
      translateCurrentNews();
    }
    updateViews();
  });
}

function handleClick() {
  throttleAction(() => {
    if (!focused) {
      focused = true;
      if (PAGES[pageIndex] === 'QUIZ' && !quiz) newQuiz();
      if (PAGES[pageIndex] === 'REVIEW') {
        drawRandomList(); // 每次進複習重新隨機抽
        speakCard(currentCard());
        resetVocabTimer();
      }
      syncG2Layout(); // 切換為獨立全屏視窗版面
      updateViews();
      return;
    }
    const curPage = PAGES[pageIndex];
    if (curPage === 'REVIEW') {
      const list = reviewList();
      vocabIndex = (vocabIndex + 1) % list.length;
      bumpXp();
      speakCard(list[vocabIndex]);
      resetVocabTimer(); // 手動下一張重置輪播計時
    } else if (curPage === 'QUIZ') {
      if (!quiz) newQuiz();
      else if (!quiz.answered) {
        quiz.answered = true;
        quiz.correct = quiz.selected === quiz.answer;
        quizTotal++;
        if (quiz.correct) {
          quizScore++;
          if (wrongCounts[quiz.word.word]) { wrongCounts[quiz.word.word]--; saveWrongCounts(); }
        } else {
          wrongCounts[quiz.word.word] = (wrongCounts[quiz.word.word] || 0) + 1;
          saveWrongCounts();
        }
        speakCard(quiz.word);
      } else newQuiz();
    } else if (curPage === 'NEWS') {
      newsIndex = (newsIndex + 1) % liveNews.length;
      translateCurrentNews();
    } else if (curPage === 'WEATHER') {
      fetchWeather();
    } else if (curPage === 'TOOLS') {
      toggleTool();
    } else if (curPage === 'TODAY') {
      fetchQuotes(); fetchWeather();
    }
    updateViews();
  });
}

function handleDoubleClick() {
  if (focused) {
    // 頁面內雙擊返回選單
    focused = false;
    syncG2Layout(); // 切回左選單右預覽版面
    updateViews();
    return;
  }
  // 選單模式雙擊跳出插件 (mode 1 = 系統退出確認, 官方要求根頁面用 mode 1)
  if (bridge && typeof bridge.shutDownPageContainer === 'function') {
    bridge.shutDownPageContainer(1);
  }
}

// 工具計時
function toggleTool() {
  toolFlash = false;
  if (toolRunning) {
    toolRunning = false;
    if (toolTimer) clearInterval(toolTimer);
    return;
  }
  if (toolMode < 3 && toolSeconds <= 0) toolSeconds = [60, 90, 120][toolMode];
  if (toolMode === 3 && toolSeconds > 0 && !toolRunning) { /* 碼錶續跑 */ }
  toolRunning = true;
  if (toolTimer) clearInterval(toolTimer);
  toolTimer = setInterval(() => {
    if (toolMode < 3) {
      toolSeconds--;
      if (toolSeconds <= 0) {
        toolSeconds = 0;
        toolRunning = false;
        clearInterval(toolTimer);
        // 結束閃爍提示 (眼鏡無喇叭)
        let n = 0;
        const flash = setInterval(() => {
          toolFlash = !toolFlash;
          updateViews([ALL_PARTS[2]]);
          if (++n >= 6) { clearInterval(flash); toolFlash = false; updateViews([ALL_PARTS[2]]); }
        }, 500);
      }
    } else {
      toolSeconds++;
    }
    if (PAGES[pageIndex] === 'TOOLS') updateViews([ALL_PARTS[2]]);
  }, 1000);
}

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

async function fetchWeather() {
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

async function translateCurrentNews() {
  const item = liveNews[newsIndex];
  if (!item || item.summaryZh || !item.summary) return;
  const zh = await translateZh(item.summary);
  if (zh) { item.summaryZh = zh; updateViews([ALL_PARTS[2]]); }
}

async function fetchNews() {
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
function taipeiDateStr(offsetDays: number): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit'
  }).formatToParts(new Date(Date.now() + offsetDays * 86400000));
  const get = (t: string) => parts.find((p) => p.type === t)?.value || '';
  return `${get('year')}-${get('month')}-${get('day')}`;
}

async function fetchQuotes() {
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

// ==========================================
// G2 容器: header / menu / content / bottom 四個文字容器
// ==========================================
function buildTextContainers() {
  // 高度: header 56 + 主區 184 + bottom 48 (靜態來源列) = 288
  // 選單模式: 選單 88 + 內容 488; 獨立全屏視窗: 內容 576 滿版 (無選單容器)
  const base = { borderWidth: 1, borderColor: 12, paddingLength: 4 };
  const header = new TextContainerProperty({
    ...base, borderWidth: 0, xPosition: 0, yPosition: 0, width: 576, height: 56,
    containerID: 1, containerName: 'header', content: getHeaderContent(), isEventCapture: 0
  });
  const bottom = new TextContainerProperty({
    // 底部靜態列滿版: x=0 width=576 padding=0
    ...base, borderWidth: 0, paddingLength: 0, xPosition: 0, yPosition: 240, width: 576, height: 48,
    containerID: 4, containerName: 'btm_hud', content: getBottomContent(), isEventCapture: 0
  });
  if (focused) {
    return [
      header,
      new TextContainerProperty({
        ...base, borderWidth: 2,
        xPosition: 0, yPosition: 56, width: 576, height: 184,
        containerID: 3, containerName: 'content', content: getContentContent(), isEventCapture: 1
      }),
      bottom
    ];
  }
  return [
    header,
    new TextContainerProperty({
      ...base, xPosition: 0, yPosition: 56, width: 88, height: 184,
      containerID: 2, containerName: 'menu', content: getMenuContent(), isEventCapture: 0
    }),
    new TextContainerProperty({
      // 唯一事件捕捉容器: text 容器單擊/雙擊走 sysEvent, 捲動邊界走 textEvent
      ...base, borderWidth: 2,
      xPosition: 88, yPosition: 56, width: 488, height: 184,
      containerID: 3, containerName: 'content', content: getContentContent(), isEventCapture: 1
    }),
    bottom
  ];
}

async function syncG2Layout() {
  if (!bridge) return;
  const textObject = buildTextContainers();
  try {
    if (!isGlassesStarted) {
      await bridge.createStartUpPageContainer(
        new CreateStartUpPageContainer({ containerTotalNum: textObject.length, textObject })
      );
      isGlassesStarted = true;
    } else if (typeof bridge.rebuildPageContainer === 'function') {
      await bridge.rebuildPageContainer(
        new RebuildPageContainer({ containerTotalNum: textObject.length, textObject })
      );
    } else {
      updateViews();
      return;
    }
  } catch (e) {
    console.warn('G2 sync layout error:', e);
  }
}

function subscribeEvents() {
  if (isEventSubscribed || !bridge || typeof bridge.onEvenHubEvent !== 'function') return;
  bridge.onEvenHubEvent((event: any) => {
    // 官方路由 (hub.evenrealities.com/docs/build/device-apis):
    // text 容器捕捉時, 單擊/雙擊走 sysEvent, 捲動到邊界走 textEvent。
    // 關鍵: CLICK_EVENT=0 是零值, host 會省略 eventType 欄位!
    // sysEvent/listEvent 存在但 eventType 缺失 = CLICK_EVENT, 必須用 ?? 補預設,
    // 舊版把 undefined 當無事件跳過, 單擊就被吞掉 (實機單擊沒反應根因)。
    const norm = (raw: any) => raw === undefined || raw === null
      ? undefined
      : typeof raw === 'number' ? raw : OsEventTypeList.fromJson(raw);
    const dispatch = (type: number | undefined) => {
      if (type === OsEventTypeList.CLICK_EVENT) handleClick();
      else if (type === OsEventTypeList.DOUBLE_CLICK_EVENT) handleDoubleClick();
      else if (type === OsEventTypeList.SCROLL_TOP_EVENT) handleSwipe(-1);
      else if (type === OsEventTypeList.SCROLL_BOTTOM_EVENT) handleSwipe(1);
      // 長按不做事 (操作規格: 上下滑/單擊/雙擊跳出)
    };
    try {
      if (event?.listEvent) {
        const type = norm(event.listEvent.eventType) ?? OsEventTypeList.CLICK_EVENT;
        lastEventDebug = `list/${type}`;
        dispatch(type);
      } else if (event?.textEvent) {
        const type = norm(event.textEvent.eventType);
        lastEventDebug = `text/${type ?? '?'}`;
        dispatch(type);
      } else if (event?.sysEvent) {
        const type = norm(event.sysEvent.eventType) ?? OsEventTypeList.CLICK_EVENT;
        lastEventDebug = `sys/${type}`;
        // 前景/背景/IMU 等系統事件不當點擊 (type>=4 且非長按時 dispatch 自然忽略)
        dispatch(type);
      } else if (event?.jsonData) {
        const jd = event.jsonData;
        const type = norm(jd.eventType ?? jd.Event_Type ?? jd.type);
        lastEventDebug = `raw/${type ?? '?'}`;
        dispatch(type);
      } else {
        lastEventDebug = 'none';
      }
    } catch (e) {
      console.warn('Event handle error:', e);
    }
    updateViews([ALL_PARTS[0]], true); // 更新 header 的 EV 除錯顯示
  });
  isEventSubscribed = true;
}

async function initGlassesBridge() {
  try {
    bridge = await waitForEvenAppBridge();
    // 先訂閱事件再做版面/電量等 await, 避免任一步卡住導致點擊永遠沒註冊
    subscribeEvents();
    await syncG2Layout();

    // 眼鏡電量 (HP): SDK DeviceInfo.status.batteryLevel + 變更事件
    try {
      if (typeof bridge.getDeviceInfo === 'function') {
        const info = await bridge.getDeviceInfo();
        const lvl = info?.status?.batteryLevel;
        if (typeof lvl === 'number' && isFinite(lvl)) batteryLevel = lvl;
      }
      if (typeof bridge.onDeviceStatusChanged === 'function') {
        bridge.onDeviceStatusChanged((status: any) => {
          const lvl = status?.batteryLevel;
          if (typeof lvl === 'number' && isFinite(lvl)) {
            batteryLevel = lvl;
            updateViews([ALL_PARTS[0]]);
          }
        });
      }
    } catch (e) { console.warn('Battery read failed:', e); }
    updateViews([ALL_PARTS[0]]);

    subscribeEvents();
  } catch (e) {
    console.error('Bridge initialization error:', e);
  }
}

// ==========================================
// 計時器: 時鐘、資料更新
// ==========================================
// 單字輪播: 複習頁 (含選單預覽) 依面板「單字輪播週期」自動換卡
function startVocabTimer() {
  if (vocabTimer) clearInterval(vocabTimer);
  if (config.vocabInterval <= 0) return;
  vocabTimer = setInterval(() => {
    if (PAGES[pageIndex] === 'REVIEW') {
      const list = reviewList();
      vocabIndex = (vocabIndex + 1) % list.length;
      speakCard(list[vocabIndex]); // 換卡自動念單字+例句 (面板可關)
      updateViews([ALL_PARTS[2], ALL_PARTS[3]]);
    }
  }, config.vocabInterval);
}
function resetVocabTimer() { startVocabTimer(); }

function applyTimers() {
  if (vocabTimer) clearInterval(vocabTimer);
  if (stockTimer) clearInterval(stockTimer);
  if (newsTimer) clearInterval(newsTimer);
  if (weatherTimer) clearInterval(weatherTimer);
  if (clockTimer) clearInterval(clockTimer);

  weatherTimer = setInterval(fetchWeather, 1800000);
  clockTimer = setInterval(() => updateViews([ALL_PARTS[0]]), 30000);

  startVocabTimer();
  if (config.stockInterval > 0) stockTimer = setInterval(fetchQuotes, config.stockInterval);
  if (config.newsInterval > 0) {
    newsTimer = setInterval(() => {
      if (PAGES[pageIndex] === 'NEWS' && !focused) {
        newsIndex = (newsIndex + 1) % liveNews.length;
        translateCurrentNews();
        updateViews([ALL_PARTS[2]]);
      }
    }, config.newsInterval);
  }
}

// ==========================================
// 手機 UI 設定 (沿用既有面板)
// ==========================================
function setupUI() {
  byId('btn-page').onclick = () => throttleAction(() => {
    if (focused) { handleDoubleClick(); return; } // 返回選單
    pageIndex = (pageIndex + 1) % PAGES.length;
    updateViews();
  });
  byId('btn-next').onclick = () => handleClick();
  byId('btn-prev').onclick = () => handleSwipe(-1);
  // 手機面板手勢解鎖發音 (autoplay policy 需 user activation); 點測試直接念目前卡
  byId('btn-tts-test').onclick = () => { config.ttsEnabled = true; speakCard(currentCard()); };
  document.addEventListener('pointerdown', () => {
    if (config.ttsEnabled) { void preloadEspeak(setTtsStatus); void preloadSano(setTtsStatus); }
    if (!ttsUnlocked && config.ttsEnabled) speakCard(currentCard());
  }, { once: true });

  const vSel = byId<HTMLSelectElement>('cfg-vocab-interval');
  const sSel = byId<HTMLSelectElement>('cfg-stock-interval');
  const nSel = byId<HTMLSelectElement>('cfg-news-interval');
  const bSel = byId<HTMLSelectElement>('cfg-border-mode');
  const rSel = byId<HTMLSelectElement>('cfg-random-count');
  const tSel = byId<HTMLSelectElement>('cfg-tts');
  const feedInput = byId<HTMLInputElement>('cfg-vocab-feed-url');
  const twseInput = byId<HTMLInputElement>('cfg-twse-url');
  const newsInput = byId<HTMLInputElement>('cfg-news-url');

  vSel.value = String(config.vocabInterval);
  sSel.value = String(config.stockInterval);
  nSel.value = String(config.newsInterval);
  bSel.value = String(config.borderMode);
  rSel.value = String(config.randomCount);
  tSel.value = config.ttsEnabled ? '1' : '0';
  feedInput.value = config.vocabFeedUrl;
  twseInput.value = config.twseApiUrl;
  newsInput.value = config.newsApiUrl;

  vSel.onchange = () => { config.vocabInterval = Number(vSel.value); saveConfig(); applyTimers(); };
  sSel.onchange = () => { config.stockInterval = Number(sSel.value); saveConfig(); applyTimers(); };
  nSel.onchange = () => { config.newsInterval = Number(nSel.value); saveConfig(); applyTimers(); };
  bSel.onchange = () => { config.borderMode = Number(bSel.value); saveConfig(); syncG2Layout(); };
  tSel.onchange = () => { config.ttsEnabled = tSel.value === '1'; saveConfig(); updateViews(); };
  rSel.onchange = () => {
    config.randomCount = Number(rSel.value);
    saveConfig();
    drawRandomList(); // 改設定重新隨機抽
    resetVocabTimer();
    updateViews();
  };

  byId('btn-save-api').onclick = () => {
    const tUrl = twseInput.value.trim();
    const nUrl = newsInput.value.trim();
    const fUrl = feedInput.value.trim();
    if (tUrl.startsWith('http') && nUrl.startsWith('http') && (fUrl === '' || fUrl.startsWith('http'))) {
      config.twseApiUrl = tUrl;
      config.newsApiUrl = nUrl;
      config.vocabFeedUrl = fUrl;
      fetchVocabFeed();
      saveConfig();
      byId('api-status').textContent = '已保存！';
      fetchQuotes();
      fetchNews();
    } else {
      byId('api-status').textContent = 'URL 必須以 http 開頭';
    }
  };

  byId('btn-test-api').onclick = async () => {
    byId('api-status').textContent = '連線測試中...';
    try {
      await Promise.all([fetchQuotes(), fetchNews()]);
      byId('api-status').textContent = '連線測試正常';
    } catch (e) {
      byId('api-status').textContent = '測試失敗';
    }
  };

  byId('btn-import-vocab').onclick = () => {
    const raw = byId<HTMLTextAreaElement>('vocab-input').value.trim();
    const msg = byId('vocab-msg');
    if (!raw) return;
    try {
      const list: Vocab[] = [];
      if (raw.startsWith('[') && raw.endsWith(']')) {
        const json = JSON.parse(raw);
        list.push(...parseVocabItems(json));
      } else {
        for (const line of raw.split('\n')) {
          const parts = parseCSVLine(line);
          if (parts.length >= 2 && parts[0]) {
            list.push({
              word: parts[0], pos: parts[1] || 'n.',
              meaning: parts[2] || parts[1], example: parts[3] || '', exampleZh: parts[4] || '', source: 'import'
            });
          }
        }
      }
      if (list.length > 0) {
        config.vocabList = list;
        drawRandomList(); // 匯入清單優先進輪播
        vocabIndex = 0;
        quiz = null;
        saveConfig();
        msg.textContent = `成功匯入 ${list.length} 筆單字！`;
        byId<HTMLTextAreaElement>('vocab-input').value = '';
        updateViews();
      }
    } catch (e) {
      msg.textContent = '單字解析錯誤';
    }
  };

  byId('btn-export-vocab').onclick = () => {
    byId<HTMLTextAreaElement>('vocab-input').value = JSON.stringify(config.vocabList, null, 2);
    byId('vocab-msg').textContent = '已匯出單字 JSON';
  };

  byId('btn-export-all').onclick = () => {
    byId<HTMLTextAreaElement>('backup-input').value = JSON.stringify(config, null, 2);
    byId('backup-msg').textContent = '全域設定已匯出';
  };

  byId('btn-import-all').onclick = () => {
    const raw = byId<HTMLTextAreaElement>('backup-input').value.trim();
    const msg = byId('backup-msg');
    if (!raw) return;
    try {
      const validated = validateAndSanitizeConfig(JSON.parse(raw));
      if (validated) {
        config = validated;
        saveConfig();
        vSel.value = String(config.vocabInterval);
        sSel.value = String(config.stockInterval);
        nSel.value = String(config.newsInterval);
        bSel.value = String(config.borderMode);
        rSel.value = String(config.randomCount);
        tSel.value = config.ttsEnabled ? '1' : '0';
        feedInput.value = config.vocabFeedUrl;
        drawRandomList();
        twseInput.value = config.twseApiUrl;
        newsInput.value = config.newsApiUrl;
        applyTimers();
        syncG2Layout();
        updateViews();
        msg.textContent = '全域設定驗證通過並還原！';
      } else {
        msg.textContent = 'JSON 格式或欄位驗證未通過';
      }
    } catch (e) {
      msg.textContent = 'JSON 語法錯誤';
    }
  };

  byId('btn-reset-all').onclick = () => {
    config = { ...DEFAULT_CONFIG, vocabList: [...DEFAULT_VOCAB] };
    saveConfig();
    vSel.value = '15000';
    sSel.value = '60000';
    nSel.value = '30000';
    bSel.value = '1';
    rSel.value = '30';
    tSel.value = '1';
    feedInput.value = config.vocabFeedUrl;
    drawRandomList();
    twseInput.value = config.twseApiUrl;
    newsInput.value = config.newsApiUrl;
    applyTimers();
    syncG2Layout();
    updateViews();
    byId('backup-msg').textContent = '已重置為預設值';
  };
}

async function start() {
  loadConfig();
  setupUI();
  applyTimers();
  updateViews();
  await initGlassesBridge();
  fetchVocabFeed(); // 開啟自動抓每日單字清單 (失敗用快取/種子)
  // TTS 背景載入: 開插件先完成 HUD 版面/選單, 不卡 UI。
  // sanoTTS 載入期間先 eSpeak 念, 就緒後自動切 sanoTTS (v2.8.0)
  if (config.ttsEnabled) setTimeout(() => {
    void preloadEspeak(setTtsStatus);
    void preloadSano(setTtsStatus);
  }, 500);
  await fetchWeather();
  await fetchQuotes();
  await fetchNews();
}

window.addEventListener('DOMContentLoaded', start);
