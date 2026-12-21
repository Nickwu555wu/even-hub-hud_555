// 手機發音 TTS (自 main.ts 拆出, v2.9.0 P4; 邏輯不變)
import { preloadEspeak, synthesizeEspeak, espeakFailReason } from './espeak-tts';
import { preloadSano, synthesizeSano, sanoReady, sanoFailed, sanoFailReason } from './sano-tts';
import type { Vocab } from './config';

export { preloadEspeak, preloadSano };

let onStatusChange: (() => void) | null = null;
export function initTts(cb: () => void): void { onStatusChange = cb; }
export function getTtsStatus(): string { return ttsStatus; }
export function isTtsUnlocked(): boolean { return ttsUnlocked; }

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

export function setTtsStatus(s: string): void {
  if (ttsStatus === s) return;
  ttsStatus = s;
  const el = document.getElementById('tts-status');
  if (el) el.textContent = `TTS 狀態：${s}`;
  try { onStatusChange?.(); } catch (e) { /* 版面未就緒 */ }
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

export function speakCard(v: Vocab | undefined, enabled: boolean): void {
  if (!v || !enabled) return;
  speakParts(v.example ? [v.word.toLowerCase(), v.example] : [v.word.toLowerCase()]);
}
