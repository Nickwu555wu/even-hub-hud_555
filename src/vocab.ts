// 單字輪播清單與每日 feed (自 main.ts 拆出, v2.9.0 P4)
import { VOCAB_BANK } from './vocab-bank';
import { SEED_PRIORITY } from './vocab-seed';
import { config, DEFAULT_VOCAB, taipeiDateStr } from './config';
import type { Vocab, VocabSource } from './config';

const FEED_KEY = 'even_hud_555_vocab_feed_v240';
export const vocabState = { index: 0 };
let onUpdate: (() => void) | null = null;
export function initVocab(cb: () => void): void { onUpdate = cb; }

// ==========================================
// 內建字庫每日輪替: 起始日存 localStorage, 每天自動往下走 30 個
// 字庫來源 NGSL 1.2 (CC BY-SA 4.0), 已依初級日常會話排序
// ==========================================
const START_KEY = 'even_hud_555_start_v210';
export function dayIndex(): number {
  try {
    let start = localStorage.getItem(START_KEY);
    if (!start) { start = taipeiDateStr(0); localStorage.setItem(START_KEY, start); }
    const diff = Math.floor((Date.parse(taipeiDateStr(0)) - Date.parse(start)) / 86400000);
    return Math.max(0, diff);
  } catch (e) { return 0; }
}
export function todayWords(): Vocab[] {
  const start = (dayIndex() * 30) % VOCAB_BANK.length;
  const out: Vocab[] = [];
  for (let i = 0; i < 30; i++) out.push(VOCAB_BANK[(start + i) % VOCAB_BANK.length]);
  return out;
}
export function seenWords(): Vocab[] {
  const n = Math.min(VOCAB_BANK.length, (dayIndex() + 1) * 30);
  return VOCAB_BANK.slice(0, n);
}
// 輪播清單: 收藏+BBC+到期複習優先 (feed 快取或內嵌種子, 面板匯入清單最優先),
// 不足補 4,000 字庫隨機, 總數照面板 30/40/50
let randomList: Vocab[] = [];
let feedList: Vocab[] = []; // 公開 JSON feed 抓到的每日清單 (快取於 localStorage)
const SOURCE_RANK: Record<string, number> = { favorite: 0, review: 1, bbc: 2, import: 0, bank: 3 };
export function parseVocabItems(raw: any): Vocab[] {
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
export function drawRandomList(): void {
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
  vocabState.index = 0;
}
// 開啟時自動抓公開 JSON 清單 (免 token); 失敗用 localStorage 快取, 再不行用內嵌種子
export async function fetchVocabFeed(): Promise<void> {
  try {
    const cached = localStorage.getItem(FEED_KEY);
    if (cached) feedList = parseVocabItems(JSON.parse(cached));
  } catch (e) { /* ignore */ }
  if (feedList.length > 0) { drawRandomList(); onUpdate?.(); }
  if (!config.vocabFeedUrl) return;
  try {
    const res = await fetch(config.vocabFeedUrl, { cache: 'no-store' });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    const items = parseVocabItems(await res.json());
    if (items.length === 0) throw new Error('empty feed');
    feedList = items;
    try { localStorage.setItem(FEED_KEY, JSON.stringify(items)); } catch (e) { /* ignore */ }
    drawRandomList();
    onUpdate?.();
  } catch (e) {
    console.warn('Vocab feed fetch failed, using cache/seed:', e);
  }
}
export function reviewList(): Vocab[] {
  if (randomList.length === 0) drawRandomList();
  return randomList;
}
export function currentCard(): Vocab {
  const list = reviewList();
  return list[vocabState.index % list.length] || list[0];
}
export const SOURCE_LABEL: Record<string, string> = { favorite: '★收藏', review: '到期複習', bbc: 'BBC本集', import: '★匯入', bank: '字庫' };
