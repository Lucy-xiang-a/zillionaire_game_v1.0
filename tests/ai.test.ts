import assert from "node:assert/strict";
import test from "node:test";
import { chooseAIAction } from "../lib/game/ai.ts";
import { BOARD } from "../lib/game/data.ts";
import {
  createGame,
  currentPlayer,
  reduceGame,
  type AIDifficulty,
  type GameState,
} from "../lib/game/engine.ts";

function aiState(difficulty: AIDifficulty = "standard"): GameState {
  const state = createGame({ opponentCount: 1, aiDifficulty: difficulty });
  state.currentPlayerIndex = 1;
  return state;
}

test("AI rolls and ends an entire turn before returning control to the human", () => {
  let state = aiState();
  for (let step = 0; step < 12; step += 1) {
    if (state.phase === "moving") {
      state = reduceGame(state, { type: "arrive" });
      continue;
    }
    const decision = chooseAIAction(state, () => 0.2);
    assert.ok(decision);
    state = reduceGame(state, decision.action);
    if (state.currentPlayerIndex === 0) break;
  }
  assert.equal(state.currentPlayerIndex, 0);
  assert.equal(currentPlayer(state).controller, "human");
});

test("challenge difficulty buys when entry-level AI preserves the same cash", () => {
  const easy = aiState("easy");
  easy.phase = "decision";
  easy.players[1].position = BOARD.findIndex((tile) => tile.id === "shenyang");
  easy.players[1].cash = 3_000;
  assert.equal(chooseAIAction(easy, () => 0)?.action.type, "end-turn");

  const hard = aiState("hard");
  hard.phase = "decision";
  hard.players[1].position = easy.players[1].position;
  hard.players[1].cash = 3_000;
  assert.equal(chooseAIAction(hard, () => 0)?.action.type, "buy");
});

test("entry-level AI can decline an affordable purchase while standard AI proceeds", () => {
  const easy = aiState("easy");
  easy.phase = "decision";
  easy.players[1].position = BOARD.findIndex((tile) => tile.id === "shenyang");
  easy.players[1].cash = 4_400;
  assert.equal(chooseAIAction(easy, () => 0.9)?.action.type, "end-turn");

  const standard = aiState("standard");
  standard.phase = "decision";
  standard.players[1].position = easy.players[1].position;
  standard.players[1].cash = 4_400;
  assert.equal(chooseAIAction(standard, () => 0.9)?.action.type, "buy");
});

test("challenge difficulty uses a deeper cash reserve for upgrades", () => {
  const easy = aiState("easy");
  easy.phase = "decision";
  easy.players[1].position = BOARD.findIndex((tile) => tile.id === "shenyang");
  easy.holdings.shenyang = { ownerId: "player-2", level: 0, mortgaged: false };
  easy.players[1].cash = 4_000;
  assert.equal(chooseAIAction(easy, () => 0)?.action.type, "end-turn");

  const hard = aiState("hard");
  hard.phase = "decision";
  hard.players[1].position = easy.players[1].position;
  hard.holdings.shenyang = { ownerId: "player-2", level: 0, mortgaged: false };
  hard.players[1].cash = 3_000;
  assert.equal(chooseAIAction(hard, () => 0)?.action.type, "upgrade");
});

test("AI can purchase construction and television after their rules are confirmed", () => {
  const state = aiState("hard");
  state.phase = "decision";
  state.players[1].position = BOARD.findIndex((tile) => tile.id === "construction");
  state.players[1].cash = 50_000;
  const decision = chooseAIAction(state, () => 0);
  assert.equal(decision?.action.type, "buy");

  const television = aiState("hard");
  television.phase = "decision";
  television.players[1].position = BOARD.findIndex((tile) => tile.id === "television");
  television.players[1].cash = 50_000;
  assert.equal(chooseAIAction(television, () => 0)?.action.type, "buy");
});

test("AI mortgages the property with the lowest rent-to-mortgage ratio first", () => {
  const state = aiState();
  state.phase = "debt";
  state.debt = {
    debtorId: "player-2",
    creditorId: null,
    amount: 2_000,
    reason: "税金",
  };
  state.holdings.dalian = { ownerId: "player-2", level: 0, mortgaged: false };
  state.holdings.yinchuan = { ownerId: "player-2", level: 0, mortgaged: false };
  const decision = chooseAIAction(state);
  assert.deepEqual(decision?.action, { type: "mortgage", assetId: "yinchuan" });
});

test("AI bankrupts when no mortgage can cover the debt", () => {
  const state = aiState();
  state.phase = "debt";
  state.debt = {
    debtorId: "player-2",
    creditorId: null,
    amount: 3_000,
    reason: "税金",
  };
  assert.equal(chooseAIAction(state)?.action.type, "bankrupt");
});

test("AI redeems a mortgage only when its cash reserve remains safe", () => {
  const state = aiState();
  state.players[1].cash = 5_000;
  state.holdings.shenyang = { ownerId: "player-2", level: 0, mortgaged: true };
  const decision = chooseAIAction(state);
  assert.deepEqual(decision?.action, { type: "redeem", assetId: "shenyang" });
});

test("AI draws and resolves a news or luck event without manual input", () => {
  const state = aiState();
  state.phase = "moving";
  state.movementPath = [BOARD.findIndex((tile) => tile.type === "chance")];
  const arrived = reduceGame(state, { type: "arrive" });
  assert.equal(arrived.phase, "event");
  assert.equal(arrived.event?.stage, "draw");
  const drawn = chooseAIAction(arrived, () => 0);
  assert.equal(drawn?.action.type, "draw-event");
  const afterDraw = reduceGame(arrived, drawn!.action);
  assert.ok(afterDraw.event?.cardId);
  assert.ok(afterDraw.event?.resultText);
});
