import assert from "node:assert/strict";
import { existsSync } from "node:fs";
import test from "node:test";
import { ASSETS, BOARD } from "../lib/game/data.ts";
import {
  createGame,
  currentPlayer,
  netWorth,
  reduceGame,
  type GameState,
} from "../lib/game/engine.ts";
import { normalizeGameState } from "../lib/game/storage.ts";

function move(state: GameState, value: number): GameState {
  return reduceGame(reduceGame(state, { type: "roll", value }), { type: "arrive" });
}

test("the transcribed board contains forty consecutive, uniquely identified spaces", () => {
  assert.equal(BOARD.length, 40);
  assert.equal(new Set(BOARD.map((tile) => tile.id)).size, 40);
  assert.deepEqual(
    BOARD.map((tile) => tile.type).filter((type) => type === "property"),
    Array(23).fill("property"),
  );
  assert.deepEqual(
    BOARD.map((tile) => tile.type).filter((type) => type === "investment"),
    Array(7).fill("investment"),
  );
  assert.equal(BOARD.findIndex((tile) => tile.type === "go-to-prison"), 10);
  assert.equal(BOARD.findIndex((tile) => tile.type === "prison"), 23);
});

test("four players start at the documented cash amount", () => {
  const state = createGame({ humanName: "测试玩家", opponentCount: 3 });
  assert.equal(state.players.length, 4);
  assert.ok(state.players.every((player) => player.cash === 15_000));
  assert.equal(state.players[0].controller, "human");
  assert.deepEqual(state.players.slice(1).map((player) => player.controller), ["ai", "ai", "ai"]);
  assert.equal(state.phase, "roll");
});

test("buying the first landed property removes its price and records a valid owner", () => {
  const landed = move(createGame({ opponentCount: 1 }), 1);
  assert.equal(BOARD[currentPlayer(landed).position].id, "shenyang");
  assert.equal(landed.phase, "decision");

  const purchased = reduceGame(landed, { type: "buy" });
  assert.equal(currentPlayer(purchased).cash, 12_600);
  assert.deepEqual(purchased.holdings.shenyang, {
    ownerId: "player-1",
    level: 0,
    mortgaged: false,
  });
  assert.equal(netWorth(purchased, "player-1"), 15_000);
  assert.equal(purchased.cashTransactions[0].category, "purchase");
  assert.equal(purchased.cashTransactions[0].delta, -2_400);
});

test("passing Start from the final tile grants exactly one reward", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = BOARD.length - 1;
  const landed = move(state, 1);
  assert.equal(currentPlayer(landed).position, 0);
  assert.equal(currentPlayer(landed).cash, 18_000);
  assert.equal(landed.cashTransactions[0].category, "start");
  assert.equal(landed.cashTransactions[0].delta, 3_000);
});

test("the go-to-prison space relocates the player and applies one skipped turn", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = 8;
  const landed = move(state, 2);
  const player = currentPlayer(landed);
  assert.equal(player.position, 23);
  assert.equal(player.skipTurns, 1);
  assert.equal(player.jailRestricted, true);
});

test("a normal prison visit still allows rent collection", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = 22;
  state.holdings.shenyang = { ownerId: "player-1", level: 3, mortgaged: false };
  const visited = move(state, 1);
  assert.equal(visited.players[0].position, 23);
  assert.equal(visited.players[0].skipTurns, 0);
  assert.equal(visited.players[0].jailRestricted, false);

  const next = reduceGame(visited, { type: "end-turn" });
  const paid = move(next, 1);
  assert.deepEqual(paid.players.map((player) => player.cash), [21_500, 8_500]);
});

test("passing the prison tile does not restrict its owner's rent", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = 22;
  state.holdings.shenyang = { ownerId: "player-1", level: 3, mortgaged: false };
  const passed = move(state, 2);
  assert.equal(passed.players[0].position, 24);
  assert.equal(passed.players[0].jailRestricted, false);
  const paid = move(reduceGame(passed, { type: "end-turn" }), 1);
  assert.equal(paid.players[0].cash, 21_500);
});

test("being sent to prison prevents rent until the next active turn", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = 8;
  state.holdings.shenyang = { ownerId: "player-1", level: 3, mortgaged: false };
  const jailed = move(state, 2);
  const unpaid = move(reduceGame(jailed, { type: "end-turn" }), 1);
  assert.deepEqual(unpaid.players.map((player) => player.cash), [15_000, 15_000]);
  const skipped = reduceGame(unpaid, { type: "end-turn" });
  assert.equal(skipped.currentPlayerIndex, 1);
  assert.equal(skipped.players[0].skipTurns, 0);
  assert.equal(skipped.players[0].jailRestricted, true);
  const released = reduceGame(move(skipped, 1), { type: "end-turn" });
  assert.equal(released.currentPlayerIndex, 0);
  assert.equal(released.players[0].jailRestricted, false);
});

test("investment projects retain their price but are excluded from mortgage actions", () => {
  const state = createGame({ opponentCount: 1 });
  state.players[0].position = 3;
  state.phase = "decision";
  state.holdings.nuclear = { ownerId: "player-1", level: 0, mortgaged: false };
  state.players[0].cash = 11_500;
  assert.equal(ASSETS.nuclear.mortgage, null);
  assert.equal(
    reduceGame(state, { type: "mortgage", assetId: "nuclear" }),
    state,
  );
});

test("the previous multiplayer save migrates to one human player and AI opponents", () => {
  const legacy = createGame({ opponentCount: 3 });
  const raw = JSON.parse(JSON.stringify(legacy)) as Record<string, unknown>;
  delete raw.schemaVersion;
  delete raw.decks;
  for (const player of raw.players as Record<string, unknown>[]) {
    delete player.controller;
    delete player.aiDifficulty;
  }

  const migrated = normalizeGameState(raw);
  assert.ok(migrated);
  assert.equal(migrated.schemaVersion, 5);
  assert.equal(migrated.players[0].controller, "human");
  assert.ok(migrated.players.slice(1).every((player) =>
    player.controller === "ai" && player.aiDifficulty === "standard"));
  assert.equal(migrated.decks.news.drawPile.length, 12);
  assert.equal(migrated.decks.chance.drawPile.length, 12);
  assert.deepEqual(migrated.cashTransactions, []);
});

test("construction company makes every owned vacant-to-level-one upgrade free", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  state.phase = "decision";
  state.players[0].position = BOARD.findIndex((tile) => tile.id === "shenyang");
  state.players[0].cash = 500;
  state.holdings.construction = { ownerId: "player-1", level: 0, mortgaged: false };
  state.holdings.shenyang = { ownerId: "player-1", level: 0, mortgaged: false };
  const upgraded = reduceGame(state, { type: "upgrade" });
  assert.equal(upgraded.holdings.shenyang.level, 1);
  assert.equal(upgraded.players[0].cash, 500);
  assert.equal(upgraded.cashTransactions.length, 0);
  assert.match(upgraded.logs[0], /免费/);

  upgraded.players[0].cash = 2_000;
  upgraded.phase = "decision";
  const secondLevel = reduceGame(upgraded, { type: "upgrade" });
  assert.equal(secondLevel.holdings.shenyang.level, 2);
  assert.equal(secondLevel.players[0].cash, 1_000);
});

test("television pays its owner whenever any player reaches a news space", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  state.phase = "moving";
  state.movementPath = [BOARD.findIndex((tile) => tile.type === "news")];
  state.holdings.television = { ownerId: "player-2", level: 0, mortgaged: false };
  const arrived = reduceGame(state, { type: "arrive" });
  assert.equal(arrived.players[1].cash, 15_200);
  assert.equal(arrived.cashTransactions[0].category, "television");
  assert.equal(arrived.cashTransactions[0].delta, 200);
});

test("television does not pay an owner who is in prison", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  state.phase = "moving";
  state.movementPath = [BOARD.findIndex((tile) => tile.type === "news")];
  state.holdings.television = { ownerId: "player-2", level: 0, mortgaged: false };
  state.players[1].jailRestricted = true;
  const arrived = reduceGame(state, { type: "arrive" });
  assert.equal(arrived.players[1].cash, 15_000);
  assert.equal(arrived.cashTransactions.length, 0);
});

test("special-space names match the printed map", () => {
  assert.equal(BOARD.find((tile) => tile.id === "investment-reward")?.name, "证券中心");
  assert.equal(BOARD.find((tile) => tile.id === "tax")?.name, "税务中心");
});

test("rent payments record matching debit and credit transactions", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  state.phase = "moving";
  state.movementPath = [1];
  state.holdings.shenyang = { ownerId: "player-2", level: 3, mortgaged: false };
  const arrived = reduceGame(state, { type: "arrive" });
  assert.deepEqual(arrived.players.map((player) => player.cash), [8_500, 21_500]);
  assert.deepEqual(
    arrived.cashTransactions.map((transaction) => [transaction.playerId, transaction.delta, transaction.category]),
    [["player-2", 6_500, "rent"], ["player-1", -6_500, "rent"]],
  );
});

test("tax and mortgage actions also emit cash transactions", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  state.holdings.shenyang = { ownerId: "player-1", level: 0, mortgaged: false };
  state.holdings.tianjin = { ownerId: "player-1", level: 0, mortgaged: false };
  state.holdings.beijing = { ownerId: "player-1", level: 0, mortgaged: false };
  state.holdings.nuclear = { ownerId: "player-1", level: 0, mortgaged: false };
  state.holdings.television = { ownerId: "player-1", level: 0, mortgaged: false };
  state.phase = "moving";
  state.movementPath = [BOARD.findIndex((tile) => tile.type === "tax")];
  const taxed = reduceGame(state, { type: "arrive" });
  assert.equal(taxed.cashTransactions[0].delta, -1_900);
  assert.equal(taxed.cashTransactions[0].category, "tax");

  const mortgaged = reduceGame(
    { ...taxed, phase: "roll" },
    { type: "mortgage", assetId: "shenyang" },
  );
  assert.equal(mortgaged.cashTransactions[0].category, "mortgage");
  assert.equal(mortgaged.cashTransactions[0].delta, 1_200);
});

test("every property and investment has a dedicated 3D tile-card texture", () => {
  const assets = Object.values(ASSETS);
  assert.equal(assets.length, 30);
  assert.ok(assets.every((asset) => existsSync(`public${asset.tileImage}`)));
  assert.equal(new Set(assets.map((asset) => asset.tileImage)).size, assets.length);
});
