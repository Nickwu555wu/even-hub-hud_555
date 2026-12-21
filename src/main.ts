import './style.css';
import {
  config, setConfig, wrongCounts, DEFAULT_VOCAB, DEFAULT_CONFIG,
  validateAndSanitizeConfig, loadConfig, saveConfig, saveWrongCounts, bumpXp
} from './config';
import type { Vocab } from './config';
import { byId, textPx, wrapSafe, parseCSVLine, displayWord, fmtClock, escHtml } from './text';
import {
  initTts, setTtsStatus, getTtsStatus, isTtsUnlocked,
  speakCard as speakCardTts, preloadEspeak, preloadSano
} from './tts';
import {
  initVocab, vocabState, dayIndex, seenWords, parseVocabItems, drawRandomList,
  fetchVocabFeed, reviewList, currentCard, SOURCE_LABEL
} from './vocab';
import { VOCAB_BANK } from './vocab-bank';
import {
  initFeeds, setNewsIndex, liveNews, newsIndex, weatherTemp, weatherDesc,
  weeklyWeather, weatherPlace, quotes, stockSource, WEEKDAYS_ZH,
  fetchWeather, fetchNews, fetchQuotes, translateCurrentNews
} from './feeds';

import {
  waitForEvenAppBridge,
  TextContainerProperty,
  CreateStartUpPageContainer,
  RebuildPageContainer,
  TextContainerUpgrade,
  OsEventTypeList
} from '@evenrealities/even_hub_sdk';

function speakCard(v: Vocab | undefined): void { speakCardTts(v, config.ttsEnabled); }

type PageType = 'REVIEW' | 'QUIZ' | 'TODAY' | 'NEWS' | 'WEATHER' | 'TOOLS';
const PAGES: PageType[] = ['REVIEW', 'QUIZ', 'TODAY', 'NEWS', 'WEATHER', 'TOOLS'];
const MENU_LABELS: Record<PageType, string> = {
  REVIEW: '複習', QUIZ: '測驗', TODAY: '今日', NEWS: '新聞', WEATHER: '天氣', TOOLS: '工具'
};
let pageIndex = 0;
let focused = false; // false=選單模式(滑動切選單), true=進入頁面(滑動做頁面操作)
let batteryLevel: number | null = null;

// 測驗
type QuizState = { word: Vocab; options: string[]; answer: number; selected: number; answered: boolean; correct: boolean };
let quiz: QuizState | null = null;
let quizScore = 0;
let quizTotal = 0;

// 工具
const TOOL_MODES = ['計時 60秒', '計時 90秒', '計時 120秒', '碼錶'];
let toolMode = 1;
let toolRunning = false;
let toolSeconds = 90;
let toolFlash = false;
let toolTimer: any = null;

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
// Pip-Boy 版面內容 (v2.2.2)
// header 56 (STATS+日期天氣) / 選單88+內容488 高184 / 底部 48 (只留跑馬燈) = 288
// 內容內寬 (px): 全屏 576-2*(padding4+border2)=564, 選單預覽 488-12=476; 留 8px 餘裕
function contentPx(): number { return focused ? 556 : 468; }
// ==========================================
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
  const right = `複習 ${vocabState.index % list.length + 1}/${list.length}`;
  const mid = config.ttsEnabled ? `TTS:${getTtsStatus()}` : '';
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
      vocabState.index = (vocabState.index + dir + list.length) % list.length;
      speakCard(list[vocabState.index]);
      resetVocabTimer();
    } else if (curPage === 'NEWS') {
      setNewsIndex((newsIndex + dir + liveNews.length) % liveNews.length);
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
      vocabState.index = (vocabState.index + 1) % list.length;
      bumpXp();
      speakCard(list[vocabState.index]);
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
      setNewsIndex((newsIndex + 1) % liveNews.length);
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
      vocabState.index = (vocabState.index + 1) % list.length;
      speakCard(list[vocabState.index]); // 換卡自動念單字+例句 (面板可關)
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
        setNewsIndex((newsIndex + 1) % liveNews.length);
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
    if (!isTtsUnlocked() && config.ttsEnabled) speakCard(currentCard());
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
        vocabState.index = 0;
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
        setConfig(validated);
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
    setConfig({ ...DEFAULT_CONFIG, vocabList: [...DEFAULT_VOCAB] });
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
  initTts(() => { void updateViews(); });
  initVocab(() => { void updateViews(); });
  initFeeds({
    onUpdate: () => { void updateViews(); },
    onContentUpdate: () => { void updateViews([ALL_PARTS[2]]); },
    getBridge: () => bridge
  });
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
