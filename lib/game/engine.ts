import { ASSETS, BOARD, type TileType } from "./data.ts";
import { PAWN_COLORS, type PawnColor } from './seats.ts';
import {
  EVENT_CARDS_BY_ID,
  createDecks,
  drawCardFromDeck,
  ensureDrawPile,
  type DeckState,
  type EventDeck,
  type EventEffect,
} from "./event-cards.ts";

export const GAME_STATE_VERSION = 5;
export type AIDifficulty = "easy" | "standard" | "hard";
export type PlayerController = "human" | "ai";
export type GameConfig = {
  color?: PawnColor;
  seats?: {id:string;name:string;color:string;controller:PlayerController;aiDifficulty?:AIDifficulty}[];
  humanName?: string;
  opponentCount?: number;
  aiDifficulty?: AIDifficulty;
};
export type Player = {
  id: string;
  name: string;
  color: string;
  controller: PlayerController;
  aiDifficulty?: AIDifficulty;
  position: number;
  cash: number;
  skipTurns: number;
  bankrupt: boolean;
  /** Only set by being sent to prison; cleared when the next active turn begins. */
  jailRestricted: boolean;
};
export type Holding = { ownerId: string; level: number; mortgaged: boolean };
export type Debt = { debtorId: string; creditorId: string | null; amount: number; reason: string };
export type CashCategory =
  | "start"
  | "park"
  | "investmentReward"
  | "rent"
  | "tax"
  | "purchase"
  | "upgrade"
  | "mortgage"
  | "redeem"
  | "bankruptcy"
  | "event"
  | "television";
export type CashTransaction = {
  id: number;
  playerId: string;
  before: number;
  delta: number;
  after: number;
  category: CashCategory;
  reason: string;
  sourceTileIndex?: number;
};
export type PendingEvent = {
  deck: EventDeck;
  stage: "draw" | "target" | "revealed";
  cardId?: string;
  targetAssetIds?: string[];
  resultText?: string;
};
export type ArrivalEvent = {
  id: number;
  playerId: string;
  tileIndex: number;
  tileType: TileType;
};
export type GameState = {
  schemaVersion: typeof GAME_STATE_VERSION;
  players: Player[];
  holdings: Record<string, Holding>;
  currentPlayerIndex: number;
  phase: "roll" | "moving" | "decision" | "event" | "end" | "debt" | "finished";
  dice: number | null;
  movementPath: number[];
  logs: string[];
  winnerId: string | null;
  debt?: Debt;
  decks: Record<EventDeck, DeckState>;
  event?: PendingEvent;
  arrivalSequence: number;
  lastArrival?: ArrivalEvent;
  cashSequence: number;
  cashTransactions: CashTransaction[];
};
export type GameAction =
  | { type: "roll"; value: number }
  | { type: "arrive" }
  | { type: "buy" }
  | { type: "upgrade" }
  | { type: "end-turn" }
  | { type: "mortgage"; assetId: string }
  | { type: "redeem"; assetId: string }
  | { type: "bankrupt" }
  | { type: "draw-event"; slot: number }
  | { type: "choose-event-target"; assetId: string }
  | { type: "finish-event" };

export type OwnedAsset = {
  assetId: string;
  asset: (typeof ASSETS)[string];
  holding: Holding;
};

export const currentPlayer = (state: GameState): Player => state.players[state.currentPlayerIndex];

export function getPurchaseOption(state: GameState): (typeof ASSETS)[string] | null {
  const player = currentPlayer(state);
  const tile = BOARD[player.position];
  const asset = tile.assetId ? ASSETS[tile.assetId] : undefined;
  if (!asset || state.holdings[asset.id] || player.cash < asset.price) return null;
  return asset;
}

export function getUpgradeOption(state: GameState): OwnedAsset | null {
  const player = currentPlayer(state);
  const assetId = BOARD[player.position].assetId;
  const asset = assetId ? ASSETS[assetId] : undefined;
  const holding = assetId ? state.holdings[assetId] : undefined;
  if (
    !asset ||
    asset.kind !== "property" ||
    !holding ||
    holding.ownerId !== player.id ||
    holding.mortgaged ||
    holding.level >= 3
  ) return null;
  return { assetId: asset.id, asset, holding };
}

export function getUpgradeCost(state: GameState, assetId: string, playerId = currentPlayer(state).id): number {
  const asset = ASSETS[assetId];
  const holding = state.holdings[assetId];
  if (!asset || asset.kind !== "property" || !holding) return 0;
  if (
    holding.level === 0 &&
    state.holdings.construction?.ownerId === playerId &&
    !state.holdings.construction.mortgaged
  ) return 0;
  return asset.upgradeCost;
}

export function getMortgageOptions(state: GameState, playerId = currentPlayer(state).id): OwnedAsset[] {
  return Object.entries(state.holdings)
    .filter(([assetId, holding]) =>
      holding.ownerId === playerId &&
      !holding.mortgaged &&
      ASSETS[assetId]?.kind === "property" &&
      ASSETS[assetId].mortgage !== null)
    .map(([assetId, holding]) => ({ assetId, asset: ASSETS[assetId], holding }));
}

export function getRedeemOptions(state: GameState, playerId = currentPlayer(state).id): OwnedAsset[] {
  return Object.entries(state.holdings)
    .filter(([assetId, holding]) =>
      holding.ownerId === playerId &&
      holding.mortgaged &&
      ASSETS[assetId]?.kind === "property" &&
      ASSETS[assetId].mortgage !== null)
    .map(([assetId, holding]) => ({ assetId, asset: ASSETS[assetId], holding }));
}

export function netWorth(state: GameState, playerId: string): number {
  const player = state.players.find((candidate) => candidate.id === playerId);
  if (!player) return 0;
  return player.cash + Object.entries(state.holdings).reduce((sum, [id, holding]) => {
    if (holding.ownerId !== playerId) return sum;
    const asset = ASSETS[id];
    if (!asset) return sum;
    return sum + asset.price + holding.level * asset.upgradeCost - (holding.mortgaged ? asset.mortgage ?? 0 : 0);
  }, 0);
}

export function createGame(
  config: GameConfig = {},
  random: () => number = Math.random,
): GameState {
  const opponentCount = Math.min(3, Math.max(1, Math.floor(config.opponentCount ?? 3) || 3));
  const count = opponentCount + 1;
  const difficulty = config.aiDifficulty ?? "standard";
  const humanName = config.humanName?.trim().slice(0, 12) || "玩家";
  const selected = PAWN_COLORS.find(c=>c.id===config.color)??PAWN_COLORS[0];
  const palette = [selected,...PAWN_COLORS.filter(c=>c.id!==selected.id)];
  const colors = palette.map(c=>c.value);
  const names = [humanName, ...palette.slice(1).map(c=>`电脑·${c.label}`)];
  return {
    schemaVersion: GAME_STATE_VERSION,
    players: Array.from({ length: config.seats?.length??count }, (_, index) => ({
      id: `player-${index + 1}`,
      name: names[index],
      color: colors[index],
      controller: index === 0 ? "human" : "ai",
      ...(index === 0 ? {} : { aiDifficulty: difficulty }),
      ...config.seats?.[index],
      position: 0,
      cash: 15_000,
      skipTurns: 0,
      bankrupt: false,
      jailRestricted: false,
    })),
    holdings: {},
    currentPlayerIndex: 0,
    phase: "roll",
    dice: null,
    movementPath: [],
    logs: ["游戏开始：每位玩家获得 15000 元。"],
    winnerId: null,
    decks: createDecks(random),
    arrivalSequence: 0,
    cashSequence: 0,
    cashTransactions: [],
  };
}

function log(state: GameState, message: string): void {
  state.logs = [message, ...state.logs].slice(0, 80);
}

function winner(state: GameState): void {
  const alive = state.players.filter((player) => !player.bankrupt);
  const won = alive.find((player) => player.cash >= 50_000) ?? (alive.length === 1 ? alive[0] : undefined);
  if (!won) return;
  state.winnerId = won.id;
  if (!state.event) state.phase = "finished";
  log(state, `${won.name}获胜！${won.cash >= 50_000 ? "现金达到 50000 元。" : "其他玩家均已破产。"}`);
}

function applyCashChange(
  state: GameState,
  player: Player,
  delta: number,
  category: CashCategory,
  reason: string,
  sourceTileIndex?: number,
): void {
  if (delta === 0) return;
  const before = player.cash;
  player.cash = Math.max(0, player.cash + delta);
  const appliedDelta = player.cash - before;
  if (appliedDelta === 0) return;
  state.cashSequence += 1;
  state.cashTransactions = [
    {
      id: state.cashSequence,
      playerId: player.id,
      before,
      delta: appliedDelta,
      after: player.cash,
      category,
      reason,
      ...(sourceTileIndex === undefined ? {} : { sourceTileIndex }),
    },
    ...state.cashTransactions,
  ].slice(0, 80);
}

function giveReward(state: GameState, player: Player, amount: number, reason: string): void {
  if (amount <= 0) return;
  if (player.jailRestricted) {
    log(state, `${player.name}在监狱期间不能获得${reason}。`);
    return;
  }
  applyCashChange(
    state,
    player,
    amount,
    reason === "经过起点奖励"
      ? "start"
      : reason === "公园拾金"
        ? "park"
        : reason === "投资项目奖励"
          ? "investmentReward"
          : "event",
    reason,
    player.position,
  );
  log(state, `${player.name}获得${reason} ${amount} 元。`);
}

function settleDebt(state: GameState): void {
  const debt = state.debt;
  if (!debt) return;
  const debtor = state.players.find((player) => player.id === debt.debtorId)!;
  if (debtor.cash < debt.amount) return;
  applyCashChange(state, debtor, -debt.amount, debt.reason === "税金" ? "tax" : debt.creditorId ? "rent" : "event", debt.reason);
  if (debt.creditorId) {
    const creditor = state.players.find((player) => player.id === debt.creditorId)!;
    applyCashChange(state, creditor, debt.amount, "rent", `${debt.reason}收入`, debtor.position);
  }
  log(state, `${debtor.name}支付${debt.reason} ${debt.amount} 元。`);
  delete state.debt;
  state.phase = state.event ? "event" : "end";
  winner(state);
}

function charge(
  state: GameState,
  player: Player,
  amount: number,
  reason: string,
  creditorId: string | null = null,
): void {
  if (amount <= 0) return;
  state.debt = { debtorId: player.id, creditorId, amount, reason };
  state.phase = "debt";
  settleDebt(state);
  if (state.debt) log(state, `${player.name}需支付${reason} ${amount} 元，现金不足，请抵押地产。`);
}

function ownedIds(state: GameState, playerId: string, kind?: "property" | "investment"): string[] {
  return Object.keys(state.holdings).filter((id) =>
    state.holdings[id].ownerId === playerId && (!kind || ASSETS[id]?.kind === kind));
}

function rent(state: GameState, assetId: string, payerId: string): number {
  const asset = ASSETS[assetId];
  const holding = state.holdings[assetId];
  if (asset.kind === "property") return asset.rents[holding.level] ?? 0;
  if (assetId === "nuclear") {
    const maxLevel = Math.max(0, ...ownedIds(state, payerId, "property").map((id) => state.holdings[id].level));
    return 500 + (maxLevel >= 3 ? 1_000 : maxLevel >= 2 ? 500 : 0);
  }
  if (assetId === "wastewater") {
    return 500 + Math.floor(ownedIds(state, payerId, "property").length / 5) * 500;
  }
  if (["continental-transport", "aviation-transport", "ocean-transport"].includes(assetId)) {
    const transports = ["continental-transport", "aviation-transport", "ocean-transport"]
      .filter((id) => state.holdings[id]?.ownerId === holding.ownerId).length;
    return [0, 500, 1_000, 2_000][transports];
  }
  return 0;
}

function arrive(state: GameState): void {
  const player = currentPlayer(state);
  for (const position of state.movementPath) {
    if (BOARD[position].type === "start") giveReward(state, player, 3_000, "经过起点奖励");
  }
  const destination = state.movementPath.at(-1);
  if (destination !== undefined) player.position = destination;
  state.movementPath = [];
  state.phase = "end";
  const tile = BOARD[player.position];
  state.arrivalSequence += 1;
  state.lastArrival = {
    id: state.arrivalSequence,
    playerId: player.id,
    tileIndex: player.position,
    tileType: tile.type,
  };
  log(state, `${player.name}到达${tile.name}。`);

  if (tile.type === "property" || tile.type === "investment") {
    const assetId = tile.assetId!;
    const asset = ASSETS[assetId];
    const holding = state.holdings[assetId];
    if (!holding || holding.ownerId === player.id) {
      state.phase = "decision";
    } else {
      const owner = state.players.find((candidate) => candidate.id === holding.ownerId)!;
      if (holding.mortgaged) log(state, `${asset.name}已抵押，本次免租。`);
      else if (owner.jailRestricted) log(state, `${owner.name}在监狱期间不能收租。`);
      else {
        const amount = rent(state, assetId, player.id);
        if (amount) charge(state, player, amount, `${asset.name}租金`, owner.id);
        else if (asset.kind === "investment") log(state, `${asset.name}的被动效果存在规则冲突，暂不结算。`);
      }
    }
  } else if (tile.type === "park") giveReward(state, player, 300, "公园拾金");
  else if (tile.type === "tax") {
    const properties = ownedIds(state, player.id, "property").length;
    const investments = ownedIds(state, player.id, "investment").length;
    charge(state, player, properties * 300 + (investments >= 2 ? 1_000 : 0), "税金");
  } else if (tile.type === "reward") {
    giveReward(state, player, ownedIds(state, player.id, "investment").length * 500, "投资项目奖励");
  } else if (tile.type === "chance" || tile.type === "news") {
    if (tile.type === "news") {
      const television = state.holdings.television;
      const televisionOwner = television
        ? state.players.find((candidate) => candidate.id === television.ownerId)
        : undefined;
      if (televisionOwner && !televisionOwner.bankrupt && !televisionOwner.jailRestricted) {
        applyCashChange(state, televisionOwner, 200, "television", "电视台新闻奖励", player.position);
        log(state, `${televisionOwner.name}通过电视台获得 200 元。`);
      }
    }
    state.decks[tile.type] = ensureDrawPile(state.decks[tile.type], state.arrivalSequence * 131);
    state.phase = "event";
    state.event = { deck: tile.type, stage: "draw" };
    log(state, `${tile.name}牌堆已打开，请抽一张牌。`);
  } else if (tile.type === "go-to-prison") {
    const prison = BOARD.findIndex((candidate) => candidate.type === "prison");
    if (prison >= 0) player.position = prison;
    player.skipTurns = 1;
    player.jailRestricted = true;
    log(state, `${player.name}进入监狱，下次行动停留一轮，期间不能收租或获得奖励。`);
  } else if (tile.type === "prison") {
    log(state, `${player.name}探访监狱，无须停留一轮，仍可正常收租和获得奖励。`);
  }
  if (!state.debt && state.phase !== "event") winner(state);
}

function eventTargetOptions(state: GameState, effect: EventEffect, player: Player): string[] {
  if (effect.kind !== "targetLevel") return [];
  if (effect.requiresAssetId && !state.holdings[effect.requiresAssetId]) return [];
  return ownedIds(state, player.id, "property").filter((assetId) => {
    const holding = state.holdings[assetId];
    if (effect.delta < 0) return holding.level > 0;
    return holding.level < 3 && !holding.mortgaged;
  });
}

function applyEventEffect(state: GameState, cardId: string): void {
  const event = state.event;
  const card = EVENT_CARDS_BY_ID[cardId];
  const player = currentPlayer(state);
  if (!event || !card) return;
  const effect = card.effect;

  if (effect.kind === "targetLevel") {
    const options = eventTargetOptions(state, effect, player);
    if (options.length === 0) {
      event.stage = "revealed";
      event.resultText = effect.requiresAssetId && !state.holdings[effect.requiresAssetId]
        ? "条件不满足，没有可执行的地产变化。"
        : "没有符合条件的地产，本次无变化。";
      return;
    }
    event.stage = "target";
    event.targetAssetIds = options;
    event.resultText = effect.delta > 0 ? "请选择要免费升级的地产。" : "请选择要降低一级的地产。";
    return;
  }

  let gain = 0;
  let loss = 0;
  let text = "";
  const properties = ownedIds(state, player.id, "property").length;
  const investments = ownedIds(state, player.id, "investment").length;

  switch (effect.kind) {
    case "cash":
      if (effect.amount >= 0) gain = effect.amount;
      else loss = Math.abs(effect.amount);
      break;
    case "allPlayersCash":
      for (const candidate of state.players.filter((entry) => !entry.bankrupt)) {
        giveReward(state, candidate, effect.amount, "社区事件奖励");
      }
      text = `所有玩家各获得 ${effect.amount} 元。`;
      break;
    case "perProperty":
      gain = effect.amount > 0 ? Math.min(effect.cap, effect.amount * properties) : 0;
      loss = effect.amount < 0 ? Math.min(effect.cap, Math.abs(effect.amount) * properties) : 0;
      break;
    case "perInvestment":
      gain = effect.amount > 0 ? Math.min(effect.cap, effect.amount * investments) : 0;
      loss = effect.amount < 0 ? Math.min(effect.cap, Math.abs(effect.amount) * investments) : 0;
      break;
    case "mortgagedProperty": {
      const mortgaged = Object.values(state.holdings).filter((holding) =>
        holding.ownerId === player.id && holding.mortgaged).length;
      gain = Math.min(effect.cap, effect.amount * mortgaged);
      break;
    }
    case "conditionalPropertyCount":
      gain = properties >= effect.atLeast ? 0 : effect.reward;
      loss = properties >= effect.atLeast ? effect.penalty : 0;
      break;
    case "conditionalInvestmentCount":
      gain = investments >= effect.atLeast ? 0 : effect.reward;
      loss = investments >= effect.atLeast ? effect.penalty : 0;
      break;
    case "leaderPays": {
      const highest = Math.max(...state.players.filter((candidate) => !candidate.bankrupt).map((candidate) => candidate.cash));
      gain = player.cash >= highest ? 0 : effect.fallback;
      loss = player.cash >= highest ? effect.amount : 0;
      break;
    }
    case "investmentOwners":
      for (const candidate of state.players.filter((entry) =>
        !entry.bankrupt && ownedIds(state, entry.id, "investment").length > 0)) {
        giveReward(state, candidate, effect.amount, "产业活动奖励");
      }
      text = `拥有投资项目的玩家各获得 ${effect.amount} 元。`;
      break;
    case "lowCash":
      gain = player.cash < effect.threshold ? effect.lowAmount : effect.highAmount;
      break;
    case "propertyLevels": {
      const levels = ownedIds(state, player.id, "property")
        .reduce((sum, assetId) => sum + state.holdings[assetId].level, 0);
      if (effect.amount >= 0) gain = Math.min(effect.cap, effect.amount * levels);
      else loss = Math.min(effect.cap, Math.abs(effect.amount) * levels);
      break;
    }
  }

  if (gain > 0) giveReward(state, player, gain, card.title);
  if (loss > 0) charge(state, player, loss, card.title);
  event.stage = "revealed";
  event.resultText ||= gain > 0
    ? `获得 ${gain} 元。`
    : loss > 0
      ? `支付 ${loss} 元。`
      : text || "本次没有资金变化。";
}

function nextTurn(state: GameState): void {
  winner(state);
  if (state.phase === "finished") return;
  delete state.event;
  for (let attempts = 0; attempts < state.players.length * 2; attempts++) {
    state.currentPlayerIndex = (state.currentPlayerIndex + 1) % state.players.length;
    const next = currentPlayer(state);
    if (next.bankrupt) continue;
    if (next.skipTurns > 0) {
      next.skipTurns -= 1;
      log(state, `${next.name}在监狱停留，本轮跳过行动。`);
      continue;
    }
    next.jailRestricted = false;
    state.phase = "roll";
    state.dice = null;
    state.movementPath = [];
    log(state, `轮到${next.name}。`);
    return;
  }
}

/** Invalid or out-of-turn commands return the original state unchanged. */
export function reduceGame(state: GameState, action: GameAction): GameState {
  if (state.phase === "finished") return state;
  const allowedAssetAction = ["roll", "decision", "end", "debt"].includes(state.phase);
  if (action.type === "roll" && (state.phase !== "roll" || !Number.isInteger(action.value) || action.value < 1 || action.value > 6)) return state;
  if (action.type === "arrive" && state.phase !== "moving") return state;
  if ((action.type === "buy" || action.type === "upgrade") && state.phase !== "decision") return state;
  if (action.type === "end-turn" && state.phase !== "decision" && state.phase !== "end") return state;
  if ((action.type === "mortgage" || action.type === "redeem") && (!allowedAssetAction || (action.type === "redeem" && state.phase === "debt"))) return state;
  if (action.type === "bankrupt" && state.phase !== "debt") return state;
  if (action.type === "draw-event" && (state.phase !== "event" || state.event?.stage !== "draw")) return state;
  if (action.type === "choose-event-target" && (state.phase !== "event" || state.event?.stage !== "target")) return state;
  if (action.type === "finish-event" && (state.phase !== "event" || state.event?.stage !== "revealed" || state.debt)) return state;

  const next: GameState = {
    ...state,
    players: state.players.map((player) => ({ ...player })),
    holdings: Object.fromEntries(Object.entries(state.holdings).map(([id, holding]) => [id, { ...holding }])),
    decks: {
      news: { drawPile: [...state.decks.news.drawPile], discard: [...state.decks.news.discard] },
      chance: { drawPile: [...state.decks.chance.drawPile], discard: [...state.decks.chance.discard] },
    },
    movementPath: [...state.movementPath],
    logs: [...state.logs],
    ...(state.debt ? { debt: { ...state.debt } } : {}),
    ...(state.event
      ? {
          event: {
            ...state.event,
            ...(state.event.targetAssetIds ? { targetAssetIds: [...state.event.targetAssetIds] } : {}),
          },
        }
      : {}),
  };
  const player = currentPlayer(next);

  if (action.type === "roll") {
    next.dice = action.value;
    next.movementPath = Array.from({ length: action.value }, (_, step) => (player.position + step + 1) % BOARD.length);
    next.phase = "moving";
    log(next, `${player.name}掷出 ${action.value} 点。`);
  } else if (action.type === "arrive") {
    arrive(next);
  } else if (action.type === "end-turn") {
    nextTurn(next);
  } else if (action.type === "draw-event") {
    const event = next.event!;
    const deck = next.decks[event.deck];
    const drawn = drawCardFromDeck(deck, action.slot, next.arrivalSequence * 97 + action.slot + 1);
    next.decks[event.deck] = drawn.deckState;
    event.cardId = drawn.cardId;
    const card = EVENT_CARDS_BY_ID[event.cardId];
    log(next, `${player.name}抽到「${card.title}」。`);
    applyEventEffect(next, event.cardId);
    winner(next);
  } else if (action.type === "choose-event-target") {
    const event = next.event!;
    const card = event.cardId ? EVENT_CARDS_BY_ID[event.cardId] : undefined;
    if (!card || card.effect.kind !== "targetLevel" || !event.targetAssetIds?.includes(action.assetId)) return state;
    const holding = next.holdings[action.assetId];
    if (!holding || holding.ownerId !== player.id) return state;
    holding.level = Math.max(0, Math.min(3, holding.level + card.effect.delta));
    if (!holding.mortgaged && holding.level > 0) {
      log(next, `${ASSETS[action.assetId].name}变为 ${holding.level} 级。`);
    }
    event.stage = "revealed";
    event.resultText = `${ASSETS[action.assetId].name}变为 ${holding.level} 级。`;
    event.targetAssetIds = [];
    winner(next);
  } else if (action.type === "finish-event") {
    const card = next.event?.cardId ? EVENT_CARDS_BY_ID[next.event.cardId] : undefined;
    log(next, `「${card?.title ?? "事件"}」结算完成。`);
    delete next.event;
    next.phase = "end";
    winner(next);
  } else if (action.type === "buy" || action.type === "upgrade") {
    const id = BOARD[player.position].assetId;
    const asset = id ? ASSETS[id] : undefined;
    if (!id || !asset) return state;
    const holding = next.holdings[id];
    if (action.type === "buy") {
      if (holding || player.cash < asset.price) return state;
      applyCashChange(next, player, -asset.price, "purchase", `购买${asset.name}`, player.position);
      next.holdings[id] = { ownerId: player.id, level: 0, mortgaged: false };
      log(next, `${player.name}以 ${asset.price} 元购买${asset.name}。`);
    } else {
      const upgradeCost = getUpgradeCost(next, id, player.id);
      if (
        !holding ||
        holding.ownerId !== player.id ||
        holding.mortgaged ||
        asset.kind !== "property" ||
        holding.level >= 3 ||
        player.cash < upgradeCost
      ) return state;
      applyCashChange(
        next,
        player,
        -upgradeCost,
        "upgrade",
        upgradeCost === 0 ? `免费升级${asset.name}` : `升级${asset.name}`,
        player.position,
      );
      holding.level += 1;
      log(next, upgradeCost === 0
        ? `${player.name}免费将${asset.name}升级至 ${holding.level} 级。`
        : `${player.name}支付 ${upgradeCost} 元，将${asset.name}升级至 ${holding.level} 级。`);
    }
    next.phase = "end";
  } else if (action.type === "mortgage" || action.type === "redeem") {
    const asset = ASSETS[action.assetId];
    const holding = next.holdings[action.assetId];
    if (!asset || !holding || holding.ownerId !== player.id || asset.kind !== "property" || asset.mortgage === null) return state;
    if (action.type === "mortgage") {
      if (holding.mortgaged) return state;
      holding.mortgaged = true;
      applyCashChange(next, player, asset.mortgage, "mortgage", `抵押${asset.name}`, player.position);
      log(next, `${player.name}抵押${asset.name}，获得 ${asset.mortgage} 元。`);
      if (next.debt) settleDebt(next);
    } else {
      const cost = asset.mortgage + Math.round(asset.price * 0.1);
      if (!holding.mortgaged || player.cash < cost) return state;
      holding.mortgaged = false;
      applyCashChange(next, player, -cost, "redeem", `赎回${asset.name}`, player.position);
      log(next, `${player.name}支付 ${cost} 元赎回${asset.name}。`);
    }
    if (!next.debt) winner(next);
  } else if (action.type === "bankrupt") {
    if (!next.debt || next.debt.debtorId !== player.id || player.cash >= next.debt.amount) return state;
    const canMortgage = ownedIds(next, player.id, "property").some((id) =>
      !next.holdings[id].mortgaged && ASSETS[id].mortgage !== null);
    if (canMortgage) return state;
    for (const id of ownedIds(next, player.id)) delete next.holdings[id];
    player.bankrupt = true;
    applyCashChange(next, player, -player.cash, "bankruptcy", "破产清算");
    delete next.debt;
    delete next.event;
    log(next, `${player.name}无力偿付，宣告破产，全部地契归还银行。`);
    next.phase = "end";
    winner(next);
    if (!next.winnerId) nextTurn(next);
  }
  return next;
}
