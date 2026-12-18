import { BOARD } from "./data.ts";
import {
  EVENT_CARDS_BY_ID,
  createDecks,
  type DeckState,
  type EventDeck,
} from "./event-cards.ts";
import {
  GAME_STATE_VERSION,
  type AIDifficulty,
  type CashCategory,
  type CashTransaction,
  type GameState,
  type Holding,
  type Player,
} from "./engine.ts";

const phases = new Set(["roll", "moving", "decision", "event", "end", "debt", "finished"]);
const difficulties = new Set<AIDifficulty>(["easy", "standard", "hard"]);

function record(value: unknown): Record<string, unknown> | null {
  return value !== null && typeof value === "object" && !Array.isArray(value)
    ? value as Record<string, unknown>
    : null;
}

function validDifficulty(value: unknown): AIDifficulty {
  return typeof value === "string" && difficulties.has(value as AIDifficulty)
    ? value as AIDifficulty
    : "standard";
}

/**
 * Accepts saves made by the first local-multiplayer version and upgrades them
 * to one human seat plus AI opponents. Malformed saves are rejected intact.
 */
export function normalizeGameState(
  value: unknown,
  random: () => number = Math.random,
): GameState | null {
  const state = record(value);
  if (!state || !Array.isArray(state.players)) return null;
  if (state.players.length < 2 || state.players.length > 4) return null;

  const isCurrentSchema = state.schemaVersion === GAME_STATE_VERSION;
  const players: Player[] = [];
  for (const [index, rawPlayer] of state.players.entries()) {
    const player = record(rawPlayer);
    if (
      !player ||
      typeof player.name !== "string" ||
      typeof player.color !== "string" ||
      !Number.isInteger(player.position) ||
      (player.position as number) < 0 ||
      (player.position as number) >= BOARD.length ||
      typeof player.cash !== "number" ||
      !Number.isFinite(player.cash)
    ) return null;

    const controller = isCurrentSchema &&
      (player.controller === "human" || player.controller === "ai")
      ? player.controller
      : index === 0 ? "human" : "ai";
    players.push({
      id: typeof player.id === "string" ? player.id : `player-${index + 1}`,
      name: player.name,
      color: player.color,
      controller,
      ...(controller === "ai" ? { aiDifficulty: validDifficulty(player.aiDifficulty) } : {}),
      position: player.position as number,
      cash: player.cash,
      skipTurns: Number.isInteger(player.skipTurns) ? player.skipTurns as number : 0,
      bankrupt: player.bankrupt === true,
      jailRestricted: player.jailRestricted === true,
    });
  }

  const holdings: Record<string, Holding> = {};
  const rawHoldings = record(state.holdings);
  if (rawHoldings) {
    for (const [assetId, rawHolding] of Object.entries(rawHoldings)) {
      const holding = record(rawHolding);
      if (
        holding &&
        typeof holding.ownerId === "string" &&
        Number.isInteger(holding.level) &&
        (holding.level as number) >= 0 &&
        (holding.level as number) <= 3
      ) {
        holdings[assetId] = {
          ownerId: holding.ownerId,
          level: holding.level as number,
          mortgaged: holding.mortgaged === true,
        };
      }
    }
  }

  const rawDebt = record(state.debt);
  const debt =
    rawDebt &&
    typeof rawDebt.debtorId === "string" &&
    typeof rawDebt.amount === "number" &&
    Number.isFinite(rawDebt.amount) &&
    rawDebt.amount > 0 &&
    typeof rawDebt.reason === "string"
      ? {
          debtorId: rawDebt.debtorId,
          creditorId: typeof rawDebt.creditorId === "string" ? rawDebt.creditorId : null,
          amount: rawDebt.amount,
          reason: rawDebt.reason,
        }
      : undefined;

  const rawDecks = record(state.decks);
  const createDeckFromSave = (deck: EventDeck): DeckState => {
    const savedDeck = record(rawDecks?.[deck]);
    if (!savedDeck) return createDecks(random)[deck];
    const drawPile = Array.isArray(savedDeck.drawPile)
      ? savedDeck.drawPile.filter((id): id is string =>
          typeof id === "string" && EVENT_CARDS_BY_ID[id]?.deck === deck)
      : [];
    const discard = Array.isArray(savedDeck.discard)
      ? savedDeck.discard.filter((id): id is string =>
          typeof id === "string" && EVENT_CARDS_BY_ID[id]?.deck === deck)
      : [];
    return drawPile.length + discard.length > 0 ? { drawPile, discard } : createDecks(random)[deck];
  };
  const decks = {
    news: createDeckFromSave("news"),
    chance: createDeckFromSave("chance"),
  };

  const rawEvent = record(state.event);
  const eventDeck: EventDeck | null =
    rawEvent?.deck === "news" || rawEvent?.deck === "chance" ? rawEvent.deck : null;
  const eventCardId =
    typeof rawEvent?.cardId === "string" && EVENT_CARDS_BY_ID[rawEvent.cardId]
      ? rawEvent.cardId
      : undefined;
  const eventStage: "draw" | "target" | "revealed" =
    rawEvent?.stage === "draw" || rawEvent?.stage === "target" || rawEvent?.stage === "revealed"
      ? rawEvent.stage
      : "draw";
  const event =
    eventDeck
      ? {
          deck: eventDeck,
          stage: eventStage,
          ...(eventCardId ? { cardId: eventCardId } : {}),
          ...(Array.isArray(rawEvent?.targetAssetIds)
            ? {
                targetAssetIds: rawEvent.targetAssetIds.filter(
                  (assetId): assetId is string => typeof assetId === "string",
                ),
              }
            : {}),
          ...(typeof rawEvent?.resultText === "string" ? { resultText: rawEvent.resultText } : {}),
        }
      : undefined;

  const rawArrival = record(state.lastArrival);
  const lastArrival =
    rawArrival &&
    Number.isInteger(rawArrival.id) &&
    Number.isInteger(rawArrival.tileIndex) &&
    typeof rawArrival.playerId === "string" &&
    BOARD[rawArrival.tileIndex as number]
      ? {
          id: rawArrival.id as number,
          playerId: rawArrival.playerId,
          tileIndex: rawArrival.tileIndex as number,
          tileType: BOARD[rawArrival.tileIndex as number].type,
        }
      : undefined;
  const cashCategories = new Set<CashCategory>([
    "start", "park", "investmentReward", "rent", "tax", "purchase",
    "upgrade", "mortgage", "redeem", "bankruptcy", "event", "television",
  ]);
  const cashTransactions: CashTransaction[] = Array.isArray(state.cashTransactions)
    ? state.cashTransactions.flatMap((rawTransaction) => {
        const transaction = record(rawTransaction);
        if (
          !transaction ||
          !Number.isInteger(transaction.id) ||
          typeof transaction.playerId !== "string" ||
          typeof transaction.before !== "number" ||
          typeof transaction.delta !== "number" ||
          typeof transaction.after !== "number" ||
          typeof transaction.category !== "string" ||
          !cashCategories.has(transaction.category as CashCategory) ||
          typeof transaction.reason !== "string"
        ) return [];
        return [{
          id: transaction.id as number,
          playerId: transaction.playerId,
          before: transaction.before,
          delta: transaction.delta,
          after: transaction.after,
          category: transaction.category as CashCategory,
          reason: transaction.reason,
          ...(Number.isInteger(transaction.sourceTileIndex)
            ? { sourceTileIndex: transaction.sourceTileIndex as number }
            : {}),
        }];
      }).slice(0, 80)
    : [];

  const phase = typeof state.phase === "string" && phases.has(state.phase)
    ? state.phase as GameState["phase"]
    : "roll";
  const currentPlayerIndex =
    Number.isInteger(state.currentPlayerIndex) &&
    (state.currentPlayerIndex as number) >= 0 &&
    (state.currentPlayerIndex as number) < players.length
      ? state.currentPlayerIndex as number
      : 0;
  const dice =
    Number.isInteger(state.dice) &&
    (state.dice as number) >= 1 &&
    (state.dice as number) <= 6
      ? state.dice as number
      : null;
  const movementPath = Array.isArray(state.movementPath)
    ? state.movementPath.filter((position): position is number =>
        Number.isInteger(position) && position >= 0 && position < BOARD.length)
    : [];

  return {
    schemaVersion: GAME_STATE_VERSION,
    players,
    holdings,
    currentPlayerIndex,
    phase,
    dice,
    movementPath,
    logs: Array.isArray(state.logs)
      ? state.logs.filter((entry): entry is string => typeof entry === "string").slice(0, 80)
      : [],
    winnerId: typeof state.winnerId === "string" ? state.winnerId : null,
    ...(debt ? { debt } : {}),
    decks,
    ...(event ? { event } : {}),
    arrivalSequence: Number.isInteger(state.arrivalSequence)
      ? Math.max(0, state.arrivalSequence as number)
      : 0,
    ...(lastArrival ? { lastArrival } : {}),
    cashSequence: Math.max(
      Number.isInteger(state.cashSequence) ? state.cashSequence as number : 0,
      ...cashTransactions.map((transaction) => transaction.id),
    ),
    cashTransactions,
  };
}
