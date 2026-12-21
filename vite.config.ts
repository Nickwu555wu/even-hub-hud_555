import { defineConfig } from 'vite';

// eSpeak 引擎 (mespeak) 以 dynamic import 打包成 assets lazy chunk,
// 開插件背景載入, 不卡 HUD 版面 (v2.6.0)。
export default defineConfig({
  build: {
    chunkSizeWarningLimit: 6000
  }
});
