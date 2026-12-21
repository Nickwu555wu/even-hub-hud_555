// 文字量測/斷行與小工具 (自 main.ts 拆出, v2.9.0 P4)
export function byId<T extends HTMLElement = HTMLElement>(id: string): T {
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
export function textPx(s: string): number { let w = 0; for (const ch of s) w += charPx(ch); return w; }
function isCJK(ch: string): boolean { return charPx(ch) === 20 && (ch.codePointAt(0) || 0) >= 0x2e80; }

export function wrapSafe(text: string, maxPx: number = 556, maxLines: number = 2): string[] {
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

export function parseCSVLine(text: string): string[] {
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

// 單字顯示大小寫: 字庫存全大寫 (TECHNOLOGY), 顯示轉正常格式 (Technology);
// 已是正常大小寫的收藏/BBC 片語不動, 縮寫保留
const KEEP_CAPS = new Set(['AI', 'ETF', 'MRT', 'BBC', 'TOEIC', 'USA', 'UK', 'TV', 'PC', 'ID', 'OK', 'GPS', 'USB', 'Wi-Fi']);
export function displayWord(word: string): string {
  if (!word || word !== word.toUpperCase() || !/[A-ZÀ-Þ]/.test(word)) return word;
  return word.split(/(\s+|-)/).map((part) => {
    if (!part || /^[\s-]+$/.test(part) || KEEP_CAPS.has(part)) return part;
    const lower = part.toLowerCase();
    return lower.charAt(0).toUpperCase() + lower.slice(1);
  }).join('');
}

export function fmtClock(sec: number): string {
  const m = Math.floor(sec / 60); const s = sec % 60;
  return `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function escHtml(t: string): string {
  return t.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}
