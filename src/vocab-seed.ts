// 今日優先清單種子 (2026-12-15): 收藏/眼鏡清單 6 字 + 今日 BBC 本集 8 字
// 每日同步產出同格式 JSON 後, 可經面板「單字清單 JSON URL」自動更新; 抓不到時用這份種子+快取+字庫
import type { Vocab } from './config';

export const SEED_PRIORITY: Vocab[] = [
  { word: 'hot-desking', pos: 'n.', meaning: '彈性座位制', example: 'We use hot-desking in our office.', exampleZh: '我們辦公室用彈性座位制。', source: 'favorite' },
  { word: 'ever since', pos: 'phr.', meaning: '自從那時起一直', example: 'I have lived here ever since 2020.', exampleZh: '我從 2020 年起一直住在這裡。', source: 'favorite' },
  { word: 'on a temporary basis', pos: 'phr.', meaning: '暫時地', example: 'I am working here on a temporary basis.', exampleZh: '我在這裡暫時工作。', source: 'favorite' },
  { word: 'capsule hotel', pos: 'n.', meaning: '膠囊旅館', example: 'I stayed in a capsule hotel in Japan.', exampleZh: '我在日本住過膠囊旅館。', source: 'favorite' },
  { word: 'claustrophobic', pos: 'adj.', meaning: '有幽閉恐懼的', example: 'I feel claustrophobic in small rooms.', exampleZh: '我在小房間裡會覺得幽閉恐懼。', source: 'favorite' },
  { word: 'Where are you from', pos: 'phr.', meaning: '你來自哪裡', example: 'Where are you from? I am from Taiwan.', exampleZh: '你來自哪裡？我來自台灣。', source: 'favorite' },
  { word: 'catch forty winks', pos: 'phr.', meaning: '小睡一下', example: 'I caught forty winks after lunch.', exampleZh: '我午餐後小睡了一下。', source: 'bbc' },
  { word: 'take a nap', pos: 'phr.', meaning: '小睡、打盹', example: 'I take a nap on Sunday afternoon.', exampleZh: '我星期天下午會小睡一下。', source: 'bbc' },
  { word: 'take in', pos: 'phr.', meaning: '理解、吸收（資訊）', example: 'It is hard to take in new information when I am tired.', exampleZh: '我累的時候，很難吸收新資訊。', source: 'bbc' },
  { word: 'sleep on it', pos: 'phr.', meaning: '考慮一晚再做決定', example: 'Let me sleep on it and tell you tomorrow.', exampleZh: '讓我考慮一晚，明天再告訴你。', source: 'bbc' },
  { word: 'deprivation', pos: 'n.', meaning: '缺乏、不足', example: 'Sleep deprivation makes me tired at work.', exampleZh: '睡眠不足讓我工作時很累。', source: 'bbc' },
  { word: 'fight-or-flight response', pos: 'n.', meaning: '戰或逃反應', example: 'Stress can start the fight-or-flight response.', exampleZh: '壓力會啟動戰或逃反應。', source: 'bbc' },
  { word: 'knock-on effect', pos: 'n.', meaning: '連鎖效應、間接影響', example: 'Lack of sleep has a knock-on effect on my work.', exampleZh: '睡眠不足會連帶影響我的工作。', source: 'bbc' },
  { word: 'concentrate', pos: 'v.', meaning: '專心、集中注意力', example: 'I cannot concentrate in a noisy room.', exampleZh: '在吵鬧的房間裡我無法專心。', source: 'bbc' }
];
