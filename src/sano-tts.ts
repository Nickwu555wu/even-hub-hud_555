// 離線 sanoTTS 神經 TTS (v2.8.1, heart 英文 voice)
// v2.8.0 Amy (piperlite) 實機可念, 使用者換 heart 試聽。heart 是另一套
// snt_nano runtime (2.27M 參數, 24kHz): espeak-ng G2P wasm+data (3.6MB) +
// trellis_frontend (Misaki IPA 62-symbol 前端) + snt_nano_heart wasm (42KB) +
// heart 權重 f16 窄化打包 (front 1.64MB + model 2.93MB, 執行時還原 f32;
// 本地驗證 f16 還原合成與原 f32 波形相關性 >=0.9997), 全部切成 <=2MB
// base64 chunk 打包進 assets, dynamic import 逐塊載入, 不 fetch 外部檔案、
// 不靠網路白名單 (sanotts-web 預設從網路抓 voice, 這裡改成本地打包,
// 合成流程照其 _synthesizeNano)。
// Emscripten glue / trellis frontend vendor 成 ES module (src/sano/),
// wasm 以 instantiateWasm hook 餵 bytes, espeak data 以
// getPreloadedPackage 餵 ArrayBuffer。
// 載入總逾時 30 秒或任何失敗 -> 標記失敗, 由 main.ts 自動退 eSpeak,
// 不卡 UI、不沒聲音。載入期間先用 eSpeak 念, 不等 sanoTTS。
// 授權: sanoTTS / sanotts-web GPL-3.0 (builds on piper + espeak-ng, GPLv3),
// 見 THIRD_PARTY_LICENSES.md。

import heartMeta from './sano-heart-meta.json';

type StatusFn = (s: string) => void;
export type SanoAudio = { samples: Float32Array; sampleRate: number };

const CHUNKS: Record<string, Array<() => Promise<{ default: string }>>> = {
  'g2p-wasm': [() => import('./sano-chunks/g2p-wasm-0')],
  'g2p-data': [
    () => import('./sano-chunks/g2p-data-0'),
    () => import('./sano-chunks/g2p-data-1'),
    () => import('./sano-chunks/g2p-data-2'),
  ],
  'nano-wasm': [() => import('./sano-chunks/nano-wasm-0')],
  'heart-front': [
    () => import('./sano-chunks/heart-front-0'),
    () => import('./sano-chunks/heart-front-1'),
  ],
  'heart-dec': [
    () => import('./sano-chunks/heart-dec-0'),
    () => import('./sano-chunks/heart-dec-1'),
    () => import('./sano-chunks/heart-dec-2'),
  ],
};
const TOTAL_CHUNKS = Object.values(CHUNKS).reduce((a, c) => a + c.length, 0);
const LOAD_DEADLINE_MS = 30000;
const NANO_ARENA = 16 * 1024 * 1024; // snt_nano 工作記憶體 (同 sanotts-web)
const MAX_SECONDS = 20;

let nano: any = null;
let frontend: any = null; // trellis Misaki IPA frontend
let frontBytes: Uint8Array | null = null; // f32 還原後
let decBytes: Uint8Array | null = null;
let loadPromise: Promise<boolean> | null = null;
let failed = false;
let failReason = '';
const cache = new Map<string, SanoAudio>();

export function sanoReady(): boolean { return !!nano && !!frontend; }
export function sanoFailed(): boolean { return failed; }
export function sanoFailReason(): string { return failReason; }

const yieldMain = () => new Promise((r) => setTimeout(r, 0));

// base64 分段解碼 (每段 256K 字元讓出主執行緒, 避免 WebView 卡死)
async function decodeChunks(
  loaders: Array<() => Promise<{ default: string }>>,
  onChunk: () => void,
  deadline: number,
): Promise<Uint8Array> {
  const parts: Uint8Array[] = [];
  let total = 0;
  for (const load of loaders) {
    if (Date.now() > deadline) throw new Error('載入逾時(30秒)');
    const b64 = (await load()).default;
    const binLen = Math.floor(b64.length * 3 / 4);
    const bytes = new Uint8Array(binLen);
    let written = 0;
    for (let off = 0; off < b64.length; off += 262144) {
      const seg = atob(b64.slice(off, off + 262144));
      for (let i = 0; i < seg.length; i++) bytes[written++] = seg.charCodeAt(i);
      await yieldMain();
    }
    parts.push(bytes.subarray(0, written));
    total += written;
    onChunk();
  }
  const out = new Uint8Array(total);
  let pos = 0;
  for (const p of parts) { out.set(p, pos); pos += p.length; }
  return out;
}

// f16 窄化打包的權重還原 f32 (heart blob 為純 f32 陣列, 無 header)
async function widenF16(bytes: Uint8Array, floats: number): Promise<Uint8Array> {
  if (bytes.length !== 2 * floats) {
    throw new Error(`權重大小不符:${bytes.length}!=${2 * floats}`);
  }
  const out = new Uint8Array(4 * floats);
  const src = new DataView(bytes.buffer, bytes.byteOffset, 2 * floats);
  const dst = new DataView(out.buffer);
  for (let i = 0; i < floats; i++) {
    const b = src.getUint16(i * 2, true);
    const sign = (b & 0x8000) ? -1 : 1;
    const exp = (b >> 10) & 0x1f, frac = b & 0x3ff;
    let val: number;
    if (exp === 0) val = sign * Math.pow(2, -14) * (frac / 1024);
    else if (exp === 31) val = frac ? NaN : sign * Infinity;
    else val = sign * Math.pow(2, exp - 15) * (1 + frac / 1024);
    dst.setFloat32(i * 4, val, true);
    if (i % 262144 === 262143) await yieldMain();
  }
  return out;
}

function instantiateWasmFrom(bytes: Uint8Array) {
  return (imports: WebAssembly.Imports, cb: (instance: WebAssembly.Instance) => void) => {
    WebAssembly.instantiate(bytes as BufferSource, imports)
      .then((r) => cb(r.instance))
      .catch((e) => { throw e; });
    return {};
  };
}

async function doLoad(onStatus?: StatusFn): Promise<boolean> {
  const deadline = Date.now() + LOAD_DEADLINE_MS;
  let done = 0;
  const progress = () => {
    done++;
    onStatus?.(`sanoTTS載入 ${Math.round(done / TOTAL_CHUNKS * 100)}%`);
  };
  onStatus?.('sanoTTS載入 0%');
  const decoded: Record<string, Uint8Array> = {};
  for (const name of Object.keys(CHUNKS)) {
    decoded[name] = await decodeChunks(CHUNKS[name], progress, deadline);
  }
  if (Date.now() > deadline) throw new Error('載入逾時(30秒)');
  onStatus?.('sanoTTS載入模型中');
  frontBytes = await widenF16(decoded['heart-front'], heartMeta.front_floats);
  decBytes = await widenF16(decoded['heart-dec'], heartMeta.dec_floats);
  const [g2pMod, nanoMod, trellisMod] = await Promise.all([
    import('./sano/snt_g2p.js'),
    import('./sano/snt_nano_heart.js'),
    import('./sano/trellis_frontend.js'),
  ]);
  const dataBuf = decoded['g2p-data'].buffer as ArrayBuffer;
  const remaining = deadline - Date.now();
  if (remaining <= 0) throw new Error('載入逾時(30秒)');
  const [g, n] = await Promise.race([
    Promise.all([
      (g2pMod as any).default({
        instantiateWasm: instantiateWasmFrom(decoded['g2p-wasm']),
        getPreloadedPackage: () => dataBuf,
        locateFile: (p: string) => p,
      }),
      (nanoMod as any).default({
        instantiateWasm: instantiateWasmFrom(decoded['nano-wasm']),
        locateFile: (p: string) => p,
      }),
    ]),
    new Promise<never>((_, reject) =>
      setTimeout(() => reject(new Error('載入逾時(30秒)')), remaining)),
  ]);
  if (typeof g._snt_g2p_init !== 'function') throw new Error('G2P模組缺失');
  const rcInit = g._snt_g2p_init();
  if (rcInit !== 0) throw new Error(`G2P初始化失敗 rc=${rcInit}`);
  if (typeof n._snt_nano_wasm_synthesize !== 'function') throw new Error('nano模組缺失');
  // 權重格式不符會念出噪音而不是失敗, 先擋 (1 = f32, 同 sanotts-web)
  if (n._snt_nano_wasm_weight_format() !== 1) throw new Error('nano權重格式不符');
  const trellis = (trellisMod as any).default;
  if (!trellis || typeof trellis.createFrontend !== 'function') throw new Error('trellis前端缺失');
  frontend = trellis.createFrontend({ module: g });
  nano = n;
  onStatus?.('sanoTTS就緒');
  return true;
}

export function preloadSano(onStatus?: StatusFn): Promise<boolean> {
  if (sanoReady()) return Promise.resolve(true);
  if (failed) return Promise.resolve(false);
  if (!loadPromise) {
    loadPromise = doLoad(onStatus).catch((e: any) => {
      failed = true; // 本次開啟不再重試, 直接退 eSpeak
      failReason = e?.message || String(e || '未知');
      onStatus?.(`sanoTTS失敗:${failReason.slice(0, 36)}+eSpeak備援`);
      return false;
    });
  }
  return loadPromise;
}

function toHeap(mod: any, bytes: Uint8Array): number {
  const ptr = mod._malloc(bytes.length);
  mod.HEAPU8.set(bytes, ptr);
  return ptr;
}

export async function synthesizeSano(text: string): Promise<SanoAudio | null> {
  if (!nano || !frontend || !frontBytes || !decBytes) return null;
  const hit = cache.get(text);
  if (hit) return hit;
  // 讓 UI 先更新狀態, 再跑同步合成 (wasm 合成為同步運算)
  await yieldMain();
  try {
    const { ids } = frontend.textToIds(text);
    const ids32 = Int32Array.from(ids);
    const sampleRate = heartMeta.sample_rate || 24000;
    const outCap = sampleRate * MAX_SECONDS;
    // decoder 是 noise-fed, seed 由文字推導使同一句可重現 (同 sanotts-web)
    const textBytes = nano.lengthBytesUTF8(text) + 1;
    const textPtr = nano._malloc(textBytes);
    const seedPtr = nano._malloc(8);
    const frontPtr = toHeap(nano, frontBytes);
    const decPtr = toHeap(nano, decBytes);
    const idsPtr = toHeap(nano, new Uint8Array(ids32.buffer, 0, ids32.length * 4));
    const arenaPtr = nano._malloc(NANO_ARENA);
    const outPtr = nano._malloc(outCap * 4);
    try {
      nano.stringToUTF8(text, textPtr, textBytes);
      if (nano._snt_nano_wasm_seed_from_text(textPtr, seedPtr) !== 0) {
        failReason = '合成:seed推導失敗';
        return null;
      }
      const lo = nano.HEAPU32[seedPtr >> 2];
      const hi = nano.HEAPU32[(seedPtr >> 2) + 1];
      const n = nano._snt_nano_wasm_synthesize(
        frontPtr, decPtr, idsPtr, ids32.length, 0, lo, hi,
        arenaPtr, NANO_ARENA, outPtr, outCap);
      if (n <= 0) {
        const rc = typeof nano._snt_nano_wasm_last_rc === 'function'
          ? nano._snt_nano_wasm_last_rc() : 'n/a';
        failReason = `合成:回傳${n}(rc=${rc})`;
        return null;
      }
      const samples = new Float32Array(n);
      samples.set(nano.HEAPF32.subarray(outPtr >> 2, (outPtr >> 2) + n));
      const audio: SanoAudio = { samples, sampleRate };
      if (cache.size >= 60) cache.clear();
      cache.set(text, audio);
      return audio;
    } finally {
      [textPtr, seedPtr, frontPtr, decPtr, idsPtr, arenaPtr, outPtr]
        .forEach((ptr) => nano._free(ptr));
    }
  } catch (e: any) {
    failReason = `合成:${e?.message || e || '未知'}`;
    return null;
  }
}
