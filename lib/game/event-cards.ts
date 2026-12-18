export type EventDeck = "news" | "chance";

export type EventEffect =
  | { kind: "cash"; amount: number }
  | { kind: "allPlayersCash"; amount: number }
  | { kind: "perProperty"; amount: number; cap: number }
  | { kind: "perInvestment"; amount: number; cap: number }
  | { kind: "mortgagedProperty"; amount: number; cap: number }
  | { kind: "conditionalPropertyCount"; atLeast: number; penalty: number; reward: number }
  | { kind: "conditionalInvestmentCount"; atLeast: number; penalty: number; reward: number }
  | { kind: "leaderPays"; amount: number; fallback: number }
  | { kind: "investmentOwners"; amount: number }
  | { kind: "lowCash"; threshold: number; lowAmount: number; highAmount: number }
  | { kind: "propertyLevels"; amount: number; cap: number }
  | { kind: "targetLevel"; delta: -1 | 1; requiresAssetId?: string };

export type EventCardDefinition = {
  id: string;
  deck: EventDeck;
  title: string;
  description: string;
  effect: EventEffect;
  source: "original" | "new";
  image?: string;
};

export type DeckState = {
  drawPile: string[];
  discard: string[];
};

export const EVENT_DECKS = {
  news: {
    x: 0.78,
    y: 0.48,
    label: "新闻",
    backImage: "/game/events/news-back.webp",
    accent: "#d84246",
  },
  chance: {
    x: 0.22,
    y: 0.48,
    label: "运气",
    backImage: "/game/events/lucky-back.webp",
    accent: "#d7b92f",
  },
} as const;

export const EVENT_CARDS: EventCardDefinition[] = [
  {
    id: "news-business-trouble",
    deck: "news",
    title: "经营调整",
    description: "拥有建筑公司时，选择一块自己的地产降低 1 级。",
    effect: { kind: "targetLevel", delta: -1, requiresAssetId: "construction" },
    source: "original",
    image: "/game/events/news-manage-badly.webp",
  },
  {
    id: "news-city-planning",
    deck: "news",
    title: "城市规划",
    description: "选择一块自己的地产免费提升 1 级。",
    effect: { kind: "targetLevel", delta: 1 },
    source: "new",
  },
  {
    id: "news-maintenance",
    deck: "news",
    title: "物业检修",
    description: "每块地产支付 100 元，最高 500 元。",
    effect: { kind: "perProperty", amount: -100, cap: 500 },
    source: "new",
  },
  {
    id: "news-interview",
    deck: "news",
    title: "城市专访",
    description: "获得 300 元。",
    effect: { kind: "cash", amount: 300 },
    source: "new",
  },
  {
    id: "news-investment-report",
    deck: "news",
    title: "投资快讯",
    description: "每个投资项目获得 250 元，最高 750 元。",
    effect: { kind: "perInvestment", amount: 250, cap: 750 },
    source: "new",
  },
  {
    id: "news-community-festival",
    deck: "news",
    title: "社区庆典",
    description: "所有玩家从银行获得 200 元。",
    effect: { kind: "allPlayersCash", amount: 200 },
    source: "new",
  },
  {
    id: "news-market-watch",
    deck: "news",
    title: "楼市观察",
    description: "每块地产获得 100 元，最高 600 元。",
    effect: { kind: "perProperty", amount: 100, cap: 600 },
    source: "new",
  },
  {
    id: "news-business-forum",
    deck: "news",
    title: "商业论坛",
    description: "拥有至少 3 块地产则支付 300 元，否则获得 100 元。",
    effect: { kind: "conditionalPropertyCount", atLeast: 3, penalty: 300, reward: 100 },
    source: "new",
  },
  {
    id: "news-hot-person",
    deck: "news",
    title: "热点人物",
    description: "你的现金为全场最高时支付 400 元，否则获得 200 元。",
    effect: { kind: "leaderPays", amount: 400, fallback: 200 },
    source: "new",
  },
  {
    id: "news-press-freedom",
    deck: "news",
    title: "新闻自由",
    description: "每块已抵押地产获得 150 元，最高 600 元。",
    effect: { kind: "mortgagedProperty", amount: 150, cap: 600 },
    source: "new",
  },
  {
    id: "news-industry-event",
    deck: "news",
    title: "产业活动",
    description: "所有拥有投资项目的玩家获得 100 元。",
    effect: { kind: "investmentOwners", amount: 100 },
    source: "new",
  },
  {
    id: "news-market-shock",
    deck: "news",
    title: "市场震荡",
    description: "拥有至少 2 个投资项目则支付 400 元，否则获得 250 元。",
    effect: { kind: "conditionalInvestmentCount", atLeast: 2, penalty: 400, reward: 250 },
    source: "new",
  },
  {
    id: "chance-jiuzhaigou",
    deck: "chance",
    title: "九寨沟旅行",
    description: "风景很美，支付 500 元。",
    effect: { kind: "cash", amount: -500 },
    source: "original",
    image: "/game/events/lucky-jiuzhaigou.webp",
  },
  {
    id: "chance-invoice",
    deck: "chance",
    title: "发票中奖",
    description: "获得 400 元。",
    effect: { kind: "cash", amount: 400 },
    source: "original",
    image: "/game/events/lucky-invoice.webp",
  },
  {
    id: "chance-bank-interest",
    deck: "chance",
    title: "银行利息",
    description: "获得 600 元。",
    effect: { kind: "cash", amount: 600 },
    source: "new",
  },
  {
    id: "chance-traffic",
    deck: "chance",
    title: "交通堵塞",
    description: "支付 200 元。",
    effect: { kind: "cash", amount: -200 },
    source: "new",
  },
  {
    id: "chance-renovation",
    deck: "chance",
    title: "老房翻新",
    description: "选择一块自己的地产免费提升 1 级。",
    effect: { kind: "targetLevel", delta: 1 },
    source: "new",
  },
  {
    id: "chance-dividend",
    deck: "chance",
    title: "投资分红",
    description: "每个投资项目获得 250 元，最高 750 元。",
    effect: { kind: "perInvestment", amount: 250, cap: 750 },
    source: "new",
  },
  {
    id: "chance-rent-refund",
    deck: "chance",
    title: "租金返还",
    description: "每块地产获得 100 元，最高 600 元。",
    effect: { kind: "perProperty", amount: 100, cap: 600 },
    source: "new",
  },
  {
    id: "chance-charity-dinner",
    deck: "chance",
    title: "慈善晚宴",
    description: "捐赠 300 元。",
    effect: { kind: "cash", amount: -300 },
    source: "new",
  },
  {
    id: "chance-red-envelope",
    deck: "chance",
    title: "幸运红包",
    description: "获得 800 元。",
    effect: { kind: "cash", amount: 800 },
    source: "new",
  },
  {
    id: "chance-emergency-aid",
    deck: "chance",
    title: "应急补助",
    description: "现金低于 1000 元时获得 500 元，否则获得 100 元。",
    effect: { kind: "lowCash", threshold: 1_000, lowAmount: 500, highAmount: 100 },
    source: "new",
  },
  {
    id: "chance-maintenance",
    deck: "chance",
    title: "房屋维护",
    description: "按全部地产当前总等级每级支付 100 元，最高 500 元。",
    effect: { kind: "propertyLevels", amount: -100, cap: 500 },
    source: "new",
  },
  {
    id: "chance-street-festival",
    deck: "chance",
    title: "街市庆典",
    description: "所有玩家从银行获得 150 元。",
    effect: { kind: "allPlayersCash", amount: 150 },
    source: "new",
  },
];

export const EVENT_CARDS_BY_ID = Object.fromEntries(
  EVENT_CARDS.map((card) => [card.id, card]),
) as Record<string, EventCardDefinition>;

function shuffle<T>(values: T[], random: () => number): T[] {
  const result = [...values];
  for (let index = result.length - 1; index > 0; index -= 1) {
    const other = Math.min(index, Math.floor(random() * (index + 1)));
    [result[index], result[other]] = [result[other], result[index]];
  }
  return result;
}

export function createDecks(random: () => number = Math.random): Record<EventDeck, DeckState> {
  return {
    news: {
      drawPile: shuffle(EVENT_CARDS.filter((card) => card.deck === "news").map((card) => card.id), random),
      discard: [],
    },
    chance: {
      drawPile: shuffle(EVENT_CARDS.filter((card) => card.deck === "chance").map((card) => card.id), random),
      discard: [],
    },
  };
}

function seededRandom(seed: number): () => number {
  let value = seed >>> 0;
  return () => {
    value = (value * 1_664_525 + 1_013_904_223) >>> 0;
    return value / 0x1_0000_0000;
  };
}

export function drawCardFromDeck(
  deckState: DeckState,
  slot: number,
  seed: number,
): { deckState: DeckState; cardId: string; recycled: boolean } {
  let drawPile = [...deckState.drawPile];
  let discard = [...deckState.discard];
  let recycled = false;
  if (drawPile.length === 0 && discard.length > 0) {
    drawPile = shuffle(discard, seededRandom(seed));
    discard = [];
    recycled = true;
  }
  if (drawPile.length === 0) throw new Error("The event deck has no cards.");
  const safeSlot = Math.min(drawPile.length - 1, Math.max(0, Math.floor(slot)));
  const [cardId] = drawPile.splice(safeSlot, 1);
  discard.push(cardId);
  return { deckState: { drawPile, discard }, cardId, recycled };
}

export function ensureDrawPile(deckState: DeckState, seed: number): DeckState {
  if (deckState.drawPile.length > 0 || deckState.discard.length === 0) {
    return {
      drawPile: [...deckState.drawPile],
      discard: [...deckState.discard],
    };
  }
  return {
    drawPile: shuffle(deckState.discard, seededRandom(seed)),
    discard: [],
  };
}
