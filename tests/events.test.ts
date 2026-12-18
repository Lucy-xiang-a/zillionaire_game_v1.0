import assert from "node:assert/strict";
import test from "node:test";
import { BOARD } from "../lib/game/data.ts";
import { TILE_VISUALS } from "../lib/game/board-visuals.ts";
import {
  EVENT_CARDS,
  createDecks,
  drawCardFromDeck,
} from "../lib/game/event-cards.ts";
import {
  createGame,
  reduceGame,
  type GameAction,
} from "../lib/game/engine.ts";
import { pawnMotionPoint } from "../lib/game/motion.ts";
import {settlementTransactions,settlementDuration,RECEIPT_STAGGER} from '../lib/game/settlement.ts';
import {cashTiming} from '../lib/game/cash-animation.ts';

function eventGame(cardId: string) {
  const state = createGame({ opponentCount: 1 }, () => 0);
  const card = EVENT_CARDS.find((entry) => entry.id === cardId);
  assert.ok(card);
  state.phase = "event";
  state.event = { deck: card.deck, stage: "draw" };
  state.decks[card.deck].drawPile = [cardId];
  state.decks[card.deck].discard = [];
  return state;
}

function draw(state: ReturnType<typeof createGame>): ReturnType<typeof reduceGame> {
  return reduceGame(state, { type: "draw-event", slot: 0 });
}

test("both event decks contain twelve unique cards and preserve the three originals", () => {
  assert.equal(EVENT_CARDS.filter((card) => card.deck === "news").length, 12);
  assert.equal(EVENT_CARDS.filter((card) => card.deck === "chance").length, 12);
  assert.equal(new Set(EVENT_CARDS.map((card) => card.id)).size, 24);
  assert.deepEqual(
    EVENT_CARDS.filter((card) => card.source === "original").map((card) => card.id).sort(),
    ["chance-invoice", "chance-jiuzhaigou", "news-business-trouble"],
  );
});

test("deck shuffling preserves every card and drawing moves one card to discard", () => {
  const decks = createDecks(() => 0.37);
  assert.equal(new Set(decks.news.drawPile).size, 12);
  assert.equal(new Set(decks.chance.drawPile).size, 12);
  const drawn = drawCardFromDeck(decks.news, 4, 1);
  assert.equal(drawn.deckState.drawPile.length, 11);
  assert.equal(drawn.deckState.discard.length, 1);
  assert.equal(drawn.deckState.discard[0], drawn.cardId);
});

test("an exhausted deck recycles its discard pile", () => {
  const decks = createDecks(() => 0);
  const cardId = decks.chance.drawPile[0];
  const drawn = drawCardFromDeck({
    drawPile: [],
    discard: decks.chance.drawPile,
  }, 0, 9);
  assert.equal(drawn.recycled, true);
  assert.equal(drawn.deckState.drawPile.length, 11);
  assert.equal(drawn.deckState.discard.length, 1);
  assert.ok(decks.chance.drawPile.includes(cardId));
});

test("a fixed cash card reveals its result and allows the event to finish", () => {
  const drawn = draw(eventGame("news-interview"));
  assert.equal(drawn.players[0].cash, 15_300);
  assert.equal(drawn.cashTransactions[0].delta, 300);
  assert.equal(drawn.cashTransactions[0].category, "event");
  assert.equal(drawn.event?.stage, "revealed");
  assert.match(drawn.event?.resultText ?? "", /300/);
  const finished = reduceGame(drawn, { type: "finish-event" });
  assert.equal(finished.phase, "end");
  assert.equal(finished.event, undefined);
});

test("a target card waits for a legal property choice and clamps the level", () => {
  const state = eventGame("chance-renovation");
  state.holdings.shenyang = { ownerId: "player-1", level: 2, mortgaged: false };
  const drawn = draw(state);
  assert.equal(drawn.event?.stage, "target");
  assert.deepEqual(drawn.event?.targetAssetIds, ["shenyang"]);
  const resolved = reduceGame(drawn, {
    type: "choose-event-target",
    assetId: "shenyang",
  });
  assert.equal(resolved.holdings.shenyang.level, 3);
  assert.equal(resolved.event?.stage, "revealed");
});

test("an event fee that cannot be paid keeps the card result under the debt workflow", () => {
  const state = eventGame("chance-jiuzhaigou");
  state.players[0].cash = 100;
  const drawn = draw(state);
  assert.equal(drawn.phase, "debt");
  assert.equal(drawn.debt?.amount, 500);
  assert.equal(drawn.event?.stage, "revealed");
  assert.equal(
    reduceGame(drawn, { type: "finish-event" }),
    drawn,
  );
});

test("community cash cards credit every non-bankrupt player from the bank", () => {
  const drawn = draw(eventGame("news-community-festival"));
  assert.deepEqual(drawn.players.map((player) => player.cash), [15_200, 15_200]);
});

test("all forty board spaces have renderable and distinct visual signatures", () => {
  assert.equal(Object.keys(TILE_VISUALS).length, BOARD.length);
  const signatures = new Set(BOARD.map((tile) =>
    JSON.stringify(TILE_VISUALS[tile.id].parts)));
  assert.equal(signatures.size, 40);
  assert.ok(BOARD.every((tile) => TILE_VISUALS[tile.id].parts.length > 0));
});

test("the pawn motion path is continuous, elevates, and settles at the destination", () => {
  const middle = pawnMotionPoint({ x: 0, z: 0 }, { x: 2, z: 0 }, 0.5, true);
  assert.ok(middle.x > 0 && middle.x < 2);
  assert.ok(middle.y > 0.08);
  const end = pawnMotionPoint({ x: 0, z: 0 }, { x: 2, z: 0 }, 1, true);
  assert.equal(end.x, 2);
  assert.ok(end.y < 0.09);
  assert.equal(end.scaleY, 1);
});

test("invalid event commands leave the state unchanged", () => {
  const state = createGame({ opponentCount: 1 }, () => 0);
  const invalid: GameAction = { type: "finish-event" };
  assert.equal(reduceGame(state, invalid), state);
});

test("every one of the twenty-four cards resolves with a readable result", () => {
  for (const card of EVENT_CARDS) {
    const resolved = draw(eventGame(card.id));
    assert.ok(resolved.event?.resultText, card.id);
    assert.ok(Number.isFinite(resolved.players[0].cash), card.id);
    assert.ok(resolved.players[0].cash >= 0 || resolved.phase === "debt", card.id);
    for (const holding of Object.values(resolved.holdings)) {
      assert.ok(holding.level >= 0 && holding.level <= 3, card.id);
    }
  }
});

test('news and chance receipts use actual cash changes and omit restored history',()=>{
 for(const [id,amount] of [['news-interview',300],['chance-invoice',400]] as const){
  const before=eventGame(id),after=draw(before);
  const receipt=settlementTransactions(after.cashTransactions,before.cashSequence);
  assert.equal(receipt.length,1);assert.equal(receipt[0].delta,amount);
  assert.equal(receipt[0].after,after.players[0].cash);
  assert.deepEqual(settlementTransactions(after.cashTransactions,after.cashSequence),[],'reopening a saved result does not replay old transactions');
 }
 const before=eventGame('chance-maintenance');
 before.holdings.shenyang={ownerId:before.players[0].id,level:3,mortgaged:false};
 const after=draw(before),receipt=settlementTransactions(after.cashTransactions,before.cashSequence);
 assert.deepEqual(receipt.map(t=>t.delta),[-300]);
 assert.equal(receipt[0].before-receipt[0].after,300);
});

test('community receipts include all recipients and finish after every animated row at either speed',()=>{
 const before=eventGame('news-community-festival'),after=draw(before);
 const receipt=settlementTransactions([...after.cashTransactions].reverse(),before.cashSequence);
 assert.deepEqual(receipt.map(t=>t.playerId),after.players.map(p=>p.id));
 assert.ok(receipt.every(t=>t.delta===200));
 for(const speed of [1,2] as const){
  assert.ok(settlementDuration(receipt.length,speed)>(receipt.length-1)*RECEIPT_STAGGER+cashTiming(speed).duration);
  assert.equal(settlementDuration(0,speed),0);
 }
});

test('event debt shows only completed mortgage and fee transactions; upgrades do not create cash receipts',()=>{
 const before=eventGame('chance-jiuzhaigou');before.players[0].cash=100;
 before.holdings.shenyang={ownerId:before.players[0].id,level:0,mortgaged:false};
 const debt=draw(before);
 assert.equal(debt.phase,'debt');assert.deepEqual(settlementTransactions(debt.cashTransactions,before.cashSequence),[]);
 const paid=reduceGame(debt,{type:'mortgage',assetId:'shenyang'});
 const receipt=settlementTransactions(paid.cashTransactions,before.cashSequence);
 assert.equal(receipt.length,2);assert.ok(receipt[0].delta>0);assert.equal(receipt[1].delta,-500);
 assert.equal(receipt[0].after,receipt[1].before);assert.equal(receipt[1].after,paid.players[0].cash);
 const upgrade=eventGame('chance-renovation');upgrade.holdings.shenyang={ownerId:upgrade.players[0].id,level:1,mortgaged:false};
 const done=reduceGame(draw(upgrade),{type:'choose-event-target',assetId:'shenyang'});
 assert.equal(done.holdings.shenyang.level,2);assert.deepEqual(settlementTransactions(done.cashTransactions,upgrade.cashSequence),[]);
});
