import assert from "node:assert/strict";
import test from "node:test";
import { ASSETS, BOARD } from "../lib/game/data.ts";
import { createGame, reduceGame } from "../lib/game/engine.ts";
import { pawnMotionPoint } from "../lib/game/motion.ts";
import { artworkUV, tileArtwork, tileOwnership, UNOWNED_BORDER, pawnSquash, PAWN_BODY_SCALE, BUILDING_PARCEL, DICE_FACE_VALUES, DICE_POINTS } from "../lib/game/presentation.ts";
import { gameSoundChanges } from "../lib/game/audio.ts";
import { turnAudience } from "../lib/game/turn-audience.ts";

test("online turn labels distinguish a friend, the local player, and actual computer control", () => {
  const human = { id: "seat-2", controller: "human" } as const;
  assert.equal(turnAudience(human, "seat-1"), "friend");
  assert.equal(turnAudience(human, "seat-2"), "you");
  assert.equal(turnAudience(human, "seat-1", true), "takeover");
  assert.equal(turnAudience(human, "seat-2", true), "takeover");
  assert.equal(turnAudience({ id: "seat-3", controller: "ai" }, "seat-1"), "ai");
});

test("all original tile crops and rotated UVs stay inside the source map", () => {
  for (let index = 0; index < BOARD.length; index++) {
    const region = tileArtwork(index);
    assert.ok(region.width > 0.07 && region.height > 0.1);
    for (const u of [0, .5, 1]) for (const v of [0, .5, 1]) {
      const [x, y] = artworkUV(region, u, v);
      assert.ok(x > 0 && x < 1 && y > 0 && y < 1);
    }
  }
});
test("the two news spaces and two chance spaces share identical source art", () => {
  for (const type of ["news", "chance"]) {
    const indices = BOARD.flatMap((tile, index) => tile.type === type ? [index] : []);
    assert.equal(indices.length, 2);
    assert.deepEqual(tileArtwork(indices[0]), tileArtwork(indices[1]));
  }
});
test("unowned tiles are grey, purchases use player colors and mortgages retain ownership", () => {
  const initial = createGame({opponentCount: 3});
  BOARD.forEach((_, index) => assert.equal(tileOwnership(initial, index).border, UNOWNED_BORDER));
  const landed = reduceGame(reduceGame(initial, {type:"roll",value:1}), {type:"arrive"});
  const owned = reduceGame(landed, {type:"buy"});
  assert.equal(tileOwnership(owned,1).border, owned.players[0].color);
  assert.equal(tileOwnership(owned,1).label, "你 · 空地");
  const mortgaged = reduceGame(owned,{type:"mortgage",assetId:"shenyang"});
  assert.equal(tileOwnership(mortgaged,1).border, owned.players[0].color);
  assert.match(tileOwnership(mortgaged,1).label,/抵押/);
  for (let player = 1; player < 4; player++) {
    owned.holdings.shenyang = {ownerId:owned.players[player].id,level:player,mortgaged:false};
    assert.equal(tileOwnership(owned,1).border,owned.players[player].color);
    assert.match(tileOwnership(owned,1).label,new RegExp(`${player}级`));
  }
});
test("four pawns can traverse every edge past every fully built parcel without intersecting", () => {
  const offsets = [[-.14,-.12],[.16,-.12],[-.14,.16],[.16,.16]];
  for (let fromIndex = 0; fromIndex < BOARD.length; fromIndex++) {
    const nextIndex = (fromIndex + 1) % BOARD.length;
    for (const [dx,dz] of offsets) for (let frame = 0; frame <= 80; frame++) {
      const progress=frame/80;
      const from={x:(BOARD[fromIndex].x-.5)*14+dx,z:(BOARD[fromIndex].y-.5)*10.5+dz};
      const to={x:(BOARD[nextIndex].x-.5)*14+dx,z:(BOARD[nextIndex].y-.5)*10.5+dz};
      const point=pawnMotionPoint(from,to,progress,true);
      const radius=.19*PAWN_BODY_SCALE*1.08*pawnSquash(progress,true).x;
      for (const tile of BOARD.filter(tile => tile.assetId && ASSETS[tile.assetId].kind === "property")) {
        const x=(tile.x-.5)*14+BUILDING_PARCEL.x;
        const z=(tile.y-.5)*10.5+BUILDING_PARCEL.z;
        const gapX=Math.max(0,Math.abs(point.x-x)-BUILDING_PARCEL.width/2);
        const gapZ=Math.max(0,Math.abs(point.z-z)-BUILDING_PARCEL.depth/2);
        assert.ok(Math.hypot(gapX,gapZ)>radius,`tile ${fromIndex}, frame ${frame}: pawn touches ${tile.name}`);
      }
    }
  }
});
test("squash preserves volume, returns to rest, and does not change the movement path", () => {
  for (const active of [true,false]) {
    assert.deepEqual(pawnSquash(0,active),{x:1,y:1,z:1});
    assert.deepEqual(pawnSquash(1,active),{x:1,y:1,z:1});
    for(let step=0;step<=100;step++) {
      const shape=pawnSquash(step/100,active);
      assert.ok(Math.abs(shape.x*shape.y*shape.z-1)<1e-10);
      assert.ok(shape.y>.75 && shape.y<1.2);
    }
  }
});
test("every settled dice face retains its result and number of white pips", () => {
  assert.deepEqual([...DICE_FACE_VALUES].sort(),[1,2,3,4,5,6]);
  for(let value=1;value<=6;value++) {
    assert.equal(DICE_POINTS[value].length,value);
    assert.equal(new Set(DICE_POINTS[value].map(point=>point.join(","))).size,value);
  }
});
test("purchase and free-upgrade sounds fire only for successful changes", () => {
  const initial=createGame({opponentCount:1});
  const landed=reduceGame(reduceGame(initial,{type:"roll",value:1}),{type:"arrive"});
  const owned=reduceGame(landed,{type:"buy"});
  assert.deepEqual(gameSoundChanges(landed,owned),["purchase"]);
  assert.deepEqual(gameSoundChanges(owned,reduceGame(owned,{type:"buy"})),[]);
  owned.holdings.construction={ownerId:owned.players[0].id,level:0,mortgaged:false};
  owned.phase="decision";
  const upgraded=reduceGame(owned,{type:"upgrade"});
  assert.equal(upgraded.players[0].cash,owned.players[0].cash);
  assert.deepEqual(gameSoundChanges(owned,upgraded),["upgrade"]);
  assert.deepEqual(gameSoundChanges(upgraded,upgraded),[]);
});

test("audio waits for a gesture, limits repeated cues, and immediately respects mute and zero volume", async () => {
  const { GameAudio } = await import("../lib/game/audio.ts");
  const originalWindow = Object.getOwnPropertyDescriptor(globalThis,"window");
  const oscillators: { stopped: boolean; onended?: () => void }[] = [];
  let contexts=0;
  const parameter=()=>({value:0,setValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
  class MockAudioContext {
    state="suspended";
    currentTime=0;
    destination={};
    constructor() { contexts++; }
    createGain() { return {gain:parameter(),connect(){},disconnect(){}}; }
    createOscillator() {
      const voice={stopped:false,onended:undefined as (()=>void)|undefined,type:"sine",frequency:parameter(),connect(){},disconnect(){},start(){},stop(){this.stopped=true;}};
      oscillators.push(voice);
      return voice;
    }
    async resume(){this.state="running";}
    async suspend(){this.state="suspended";}
    async close(){this.state="closed";}
  }
  Object.defineProperty(globalThis,"window",{configurable:true,value:{AudioContext:MockAudioContext}});
  try {
    const engine=new GameAudio();
    engine.play("purchase");
    assert.equal(contexts,0,"no audio context before a gesture");
    await engine.unlock();
    assert.equal(contexts,1);
    engine.play("hop");
    const first=oscillators.length;
    engine.play("hop");
    assert.equal(oscillators.length,first,"duplicate hop was limited");
    engine.configure(false,.28);
    assert.ok(oscillators.every(voice=>voice.stopped));
    engine.play("purchase");
    assert.equal(oscillators.length,first);
    engine.configure(true,0);
    engine.play("upgrade");
    assert.equal(oscillators.length,first);
    engine.configure(true,.28);
    engine.play("purchase");
    assert.equal(oscillators.length,first+3);
    engine.suspend();
    engine.play("upgrade");
    assert.equal(oscillators.length,first+3);
    engine.dispose();
  } finally {
    if(originalWindow)Object.defineProperty(globalThis,"window",originalWindow);else Reflect.deleteProperty(globalThis,"window");
  }
});

test('the board recovers a stalled start or a stopped renderer without degrading hidden tabs',async()=>{
 const {boardNeedsFallback,BOARD_START_TIMEOUT,BOARD_FRAME_TIMEOUT}=await import('../lib/game/board-health.ts');
 assert.equal(boardNeedsFallback(1000,null,1000+BOARD_START_TIMEOUT-1,true),false);
 assert.equal(boardNeedsFallback(1000,null,1000+BOARD_START_TIMEOUT,true),true);
 assert.equal(boardNeedsFallback(1000,4000,4000+BOARD_FRAME_TIMEOUT-1,true),false);
 assert.equal(boardNeedsFallback(1000,4000,4000+BOARD_FRAME_TIMEOUT,true),true);
 assert.equal(boardNeedsFallback(1000,null,999999,false),false);
 assert.equal(boardNeedsFallback(1000,4000,999999,false),false);
 assert.equal(boardNeedsFallback(1000,999999,1000000,true),false);
});

test('a slow or stalled renderer can become ready again when frames resume',async()=>{
 const {boardHealthAt,boardTexturePath}=await import('../lib/game/board-health.ts');
 assert.equal(boardHealthAt(0,null,9000,true),'slow');
 assert.equal(boardHealthAt(0,12000,12010,true),'ready','a late first frame is accepted');
 assert.equal(boardHealthAt(0,12000,18000,true),'stalled');
 assert.equal(boardHealthAt(0,18020,18030,true),'ready','a resumed renderer is accepted');
 assert.equal(boardHealthAt(0,null,18000,false),'loading','hidden startup is not marked slow');
 assert.equal(boardHealthAt(0,1,18000,false),'ready','background throttling is not a renderer fault');
 assert.equal(boardTexturePath('/game/board-map.webp',0),'/game/board-map.webp');
 assert.notEqual(boardTexturePath('/game/board-map.webp',1),boardTexturePath('/game/board-map.webp',2),'a failed loader cache can be retried');
});

test("narrow high-DPR boards render sharply within the low-power pixel budget", async () => {
  const { boardPixelRatio } = await import("../lib/game/board-health.ts");
  assert.equal(boardPixelRatio(360, 390, 3, true), 2.5);
  assert.equal(boardPixelRatio(360, 390, 1, true), 1);
  const largePhoneRatio = boardPixelRatio(540, 600, 3, true);
  assert.ok(largePhoneRatio > 1.5);
  assert.ok(540 * 600 * largePhoneRatio ** 2 <= 1_000_001);
  assert.equal(boardPixelRatio(1080, 720, 2, false), 2);
  assert.equal(boardPixelRatio(1080, 720, 3, true), 1.5);
});
