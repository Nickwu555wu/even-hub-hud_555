// 離線 eSpeak TTS (v2.6.0)
// Kitten 神經 TTS 28MB 在 Even WebView 載入逾時, 改 meSpeak (eSpeak asm.js
// 編譯版, 引擎+config+en-us voice 約 5.6MB 未壓縮 / gzip 約 1MB),
// 全部打包進 assets lazy chunk, 不 fetch 外部檔案、不靠網路白名單。
// 授權: meSpeak 與 eSpeak 皆為 GNU GPL (見 THIRD_PARTY_LICENSES.md)。
// 合成為同步運算 (實測 Node 約 0.3 秒/句), 先讓出主執行緒再跑, 避免卡 UI。

type StatusFn = (s: string) => void;
export type EspeakAudio = { samples: Float32Array; sampleRate: number };

let engine: any = null;
let loadPromise: Promise<boolean> | null = null;
let failReason = '';
const cache = new Map<string, EspeakAudio>();

export function espeakFailReason(): string { return failReason; }
export function espeakReady(): boolean { return !!engine; }

async function loadEngine(onStatus?: StatusFn): Promise<boolean> {
  if (engine) return true;
  if (!loadPromise) {
    loadPromise = (async () => {
      try {
        onStatus?.('eSpeak載入中');
        const [mod, config, voice] = await Promise.all([
          import('mespeak'),
          import('mespeak/src/mespeak_config.json'),
          import('mespeak/voices/en/en-us.json')
        ]);
        const m: any = (mod as any).default || mod;
        m.loadConfig((config as any).default || config);
        m.loadVoice((voice as any).default || voice);
        if (!m.isConfigLoaded()) throw new Error('config未載入');
        engine = m;
        failReason = '';
        onStatus?.('eSpeak就緒');
        return true;
      } catch (e: any) {
        failReason = `載入:${e?.message || e || '未知'}`;
        loadPromise = null; // 允許下次重試
        return false;
      }
    })();
  }
  // 逾時保護: 15 秒未載完先回報失敗, 不卡住發音流程 (背景載入繼續)
  const timeout = new Promise<boolean>((resolve) =>
    setTimeout(() => {
      if (!engine) failReason = '載入逾時(15秒)';
      resolve(!!engine);
    }, 15000));
  return Promise.race([loadPromise, timeout]);
}

export function preloadEspeak(onStatus?: StatusFn): Promise<boolean> {
  return loadEngine(onStatus);
}

function wavToSamples(data: number[] | Uint8Array): EspeakAudio | null {
  const bytes = data instanceof Uint8Array ? data : Uint8Array.from(data);
  if (bytes.length < 44) return null;
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // 找 fmt / data chunk (不假設固定 44 byte header)
  let sampleRate = 22050;
  let dataOff = -1;
  let dataLen = 0;
  for (let off = 12; off + 8 <= bytes.length;) {
    const id = String.fromCharCode(bytes[off], bytes[off + 1], bytes[off + 2], bytes[off + 3]);
    const size = view.getUint32(off + 4, true);
    if (id === 'fmt ') sampleRate = view.getUint32(off + 12, true);
    if (id === 'data') { dataOff = off + 8; dataLen = Math.min(size, bytes.length - dataOff); break; }
    off += 8 + size + (size % 2);
  }
  if (dataOff < 0 || dataLen < 2) return null;
  const n = Math.floor(dataLen / 2);
  const samples = new Float32Array(n);
  for (let i = 0; i < n; i++) samples[i] = view.getInt16(dataOff + i * 2, true) / 32768;
  return { samples, sampleRate };
}

export async function synthesizeEspeak(text: string, onStatus?: StatusFn): Promise<EspeakAudio | null> {
  const hit = cache.get(text);
  if (hit) return hit;
  if (!(await loadEngine(onStatus))) return null;
  // 讓 UI 先更新狀態, 再跑同步合成
  await new Promise((r) => setTimeout(r, 0));
  try {
    const data = engine.speak(text, {
      rawdata: 'array',
      voice: 'en/en-us',
      speed: 145, // wpm, 略慢適合跟讀 (eSpeak 預設 175)
      pitch: 50,
      amplitude: 100
    });
    if (!data) { failReason = '合成:無輸出'; return null; }
    const audio = wavToSamples(data);
    if (!audio) { failReason = '合成:WAV解析失敗'; return null; }
    failReason = '';
    if (cache.size >= 60) cache.clear();
    cache.set(text, audio);
    return audio;
  } catch (e: any) {
    failReason = `合成:${e?.message || e || '未知'}`;
    return null;
  }
}
