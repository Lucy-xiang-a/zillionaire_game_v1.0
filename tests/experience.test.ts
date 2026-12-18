import assert from "node:assert/strict";
import test from "node:test";
import { Quaternion, Euler, Vector3 } from "three";
import { dicePhaseAt, diceRollPose, diceStageProgress, DICE_ANGLES } from "../lib/game/motion.ts";
import { DICE_FACE_VALUES, pawnSquash } from "../lib/game/presentation.ts";
import { DEFAULT_AUDIO_SETTINGS, GameAudio, gameSoundChanges, MUSIC_BARS, MUSIC_BPM, MUSIC_DURATION, normalizeAudioSettings } from "../lib/game/audio.ts";
import { createGame, reduceGame } from "../lib/game/engine.ts";
import { classifyHorizontalSwipe, shouldDismissDrawer } from "../lib/game/gestures.ts";
import { eventFanCardOpacity, eventFanIndexes } from "../lib/game/event-presentation.ts";
import { DEFAULT_GAME_SPEED } from "../lib/game/ui-runtime.ts";

test("dice keeps its stage boundaries at both speeds, including a delayed frame", () => {
  for (const speed of [1,2] as const) {
    for (const [time, mode] of [[0,"rolling"],[899,"rolling"],[900,"result"],[1299,"result"],[1300,"retracting"],[1599,"retracting"],[1600,"idle"],[9900,"idle"]] as const) {
      assert.equal(dicePhaseAt(time/speed,speed),mode);
    }
    const clock={startedAt:100,speed};
    assert.equal(diceStageProgress("rolling",clock,100+450/speed),.5);
    assert.equal(diceStageProgress("result",clock,100+1100/speed),.5);
    assert.equal(diceStageProgress("retracting",clock,100+1450/speed),.5);
  }
});
test("time-sampled tumbling settles on all six original upward faces without a late spin", () => {
  const normals=[[1,0,0],[-1,0,0],[0,1,0],[0,-1,0],[0,0,1],[0,0,-1]];
  const pose=diceRollPose(1);
  for (let value=1;value<=6;value++) {
    const final=new Quaternion().setFromEuler(new Euler(...DICE_ANGLES[value]));
    final.multiply(new Quaternion().setFromEuler(new Euler(...pose.rotation)));
    const up=normals.findIndex(normal=>new Vector3(...normal).applyQuaternion(final).y>.999999);
    assert.equal(DICE_FACE_VALUES[up],value);
  }
  assert.equal(pose.align,1);
  assert.ok(Math.abs(pose.lift)<1e-12);
  assert.equal(pose.scaleY,1);
  for (let step=1;step<=1000;step++) {
    const before=diceRollPose((step-1)/1000),after=diceRollPose(step/1000);
    assert.ok(Math.abs(after.rotation[0]-before.rotation[0])<.06);
    assert.ok(Number.isFinite(after.lift));
  }
  assert.ok(diceRollPose(.5).lift>.05);
});
test("stronger squash is bounded, volume preserving, and rests exactly", () => {
  let minimum=1,maximum=1;
  for(let i=0;i<=1000;i++) {
    const shape=pawnSquash(i/1000,true);
    minimum=Math.min(minimum,shape.y); maximum=Math.max(maximum,shape.y);
    assert.ok(Math.abs(shape.x*shape.y*shape.z-1)<1e-12);
    assert.ok(shape.x<=1.119);
  }
  assert.ok(minimum<.81&&minimum>=.7999);
  assert.ok(maximum>.159+1&&maximum<=1.1601);
  assert.deepEqual(pawnSquash(1,true),{x:1,y:1,z:1});
});
test("audio preferences migrate mute and volume, validate values, and keep channels separate", () => {
  assert.deepEqual(normalizeAudioSettings(null),DEFAULT_AUDIO_SETTINGS);
  const legacy=normalizeAudioSettings({enabled:false,volume:.46});
  assert.equal(legacy.muted,true); assert.equal(legacy.sfxVolume,.46); assert.equal(legacy.musicVolume,.12);
  const settings=normalizeAudioSettings({musicEnabled:false,musicVolume:2,sfxVolume:NaN,muted:true});
  assert.equal(settings.musicEnabled,false); assert.equal(settings.musicVolume,1); assert.equal(settings.sfxVolume,.28);
  assert.equal(settings.muted,true);
});
test("the piano swing loops after its 32-bar, four-beat AABA phrase", () => {
  assert.equal(MUSIC_BPM,112);
  assert.equal(MUSIC_BARS,32);
  assert.equal(MUSIC_DURATION,480/7);
});
test("new games start at one-times speed and event reveal converges to one card", () => {
  assert.equal(DEFAULT_GAME_SPEED,1);
  assert.deepEqual(eventFanIndexes("fan",null,4),[0,1,2,3]);
  assert.deepEqual(eventFanIndexes("lift",2,4),[0,1,2,3]);
  assert.deepEqual(eventFanIndexes("flip",2,4),[2]);
  assert.deepEqual(eventFanIndexes("shown",2,4),[2]);
  assert.equal(eventFanCardOpacity("lift",2,0),.16);
  assert.equal(eventFanCardOpacity("flip",2,2),1);
});
test("touch gestures lock axes, ignore vertical movement, and support drawer dismissal", () => {
  const start={x:100,y:100,time:0};
  assert.equal(classifyHorizontalSwipe(start,{x:140,y:103,time:300}).direction,null);
  assert.equal(classifyHorizontalSwipe(start,{x:44,y:104,time:300}).direction,"next");
  assert.equal(classifyHorizontalSwipe(start,{x:155,y:102,time:300}).direction,"previous");
  assert.equal(classifyHorizontalSwipe(start,{x:80,y:170,time:300}).direction,null);
  assert.equal(shouldDismissDrawer(100,400),true);
  assert.equal(shouldDismissDrawer(48,60),true);
  assert.equal(shouldDismissDrawer(40,800),false);
  assert.equal(shouldDismissDrawer(-80,100),false);
});
test("money and asset cues cover payment, mortgage and redemption without stacking cash", () => {
  const initial=createGame({opponentCount:1});
  const landed=reduceGame(reduceGame(initial,{type:"roll",value:1}),{type:"arrive"});
  const owned=reduceGame(landed,{type:"buy"});
  const mortgaged=reduceGame(owned,{type:"mortgage",assetId:"shenyang"});
  const redeemed=reduceGame(mortgaged,{type:"redeem",assetId:"shenyang"});
  assert.deepEqual(gameSoundChanges(landed,owned),["purchase"]);
  assert.deepEqual(gameSoundChanges(owned,mortgaged),["mortgage"]);
  assert.deepEqual(gameSoundChanges(mortgaged,redeemed),["redeem"]);
  const changed=structuredClone(initial);
  changed.cashSequence=1;
  changed.cashTransactions=[{id:1,playerId:initial.players[0].id,before:15000,after:14700,delta:-300,reason:"税款",category:"tax"}];
  assert.deepEqual(gameSoundChanges(initial,changed),["payment"]);
  assert.deepEqual(gameSoundChanges(changed,changed),[]);
});

test("music uses one cached loop, suspends in background, and never doubles on settings changes", async () => {
  const original=Object.getOwnPropertyDescriptor(globalThis,"window");
  let contexts=0,decodes=0,starts=0,stops=0;
  const sources:{stop:()=>void}[]=[];
  const parameter=()=>({value:0,setValueAtTime(){},linearRampToValueAtTime(){},exponentialRampToValueAtTime(){},setTargetAtTime(){}});
  const gain=()=>({gain:parameter(),connect(){},disconnect(){}});
  const oscillator=()=>({type:"sine",frequency:parameter(),onended:null,connect(){},disconnect(){},start(){},stop(){}});
  class Context {
    destination={}; state="suspended"; currentTime=0;
    constructor(){contexts++;}
    createGain=gain; createOscillator=oscillator;
    async decodeAudioData(){decodes++;return {duration:MUSIC_DURATION};}
    createBufferSource(){const source={buffer:null,loop:false,connect(){},disconnect(){},start(){starts++;},stop(){stops++;}};sources.push(source);return source;}
    async resume(){this.state="running";}
    async suspend(){this.state="suspended";}
    async close(){this.state="closed";}
  }
  Object.defineProperty(globalThis,"window",{configurable:true,value:{AudioContext:Context,fetch:async()=>new Response(new ArrayBuffer(8),{status:200}),innerHeight:800}});
  const flush=()=>new Promise(resolve=>setImmediate(resolve));
  try {
    const audio=new GameAudio(); audio.setActive(false);
    assert.equal(contexts,0);
    await audio.unlock(); await flush(); assert.equal(starts,0);
    audio.setActive(true); await flush(); assert.equal(starts,1); assert.equal(decodes,1);
    audio.configure({...DEFAULT_AUDIO_SETTINGS,musicVolume:.4}); await flush(); assert.equal(starts,1);
    audio.suspend(); await audio.resume(); await flush(); assert.equal(starts,1);
    audio.configure({...DEFAULT_AUDIO_SETTINGS,musicEnabled:false}); assert.equal(stops,1);
    audio.configure(DEFAULT_AUDIO_SETTINGS); await flush(); assert.equal(starts,2); assert.equal(decodes,1);
    audio.configure({...DEFAULT_AUDIO_SETTINGS,muted:true}); assert.equal(stops,2);
    audio.setActive(false); audio.dispose(); await flush(); assert.equal(contexts,1); assert.equal(sources.length,2);
  } finally {
    if(original)Object.defineProperty(globalThis,"window",original);else Reflect.deleteProperty(globalThis,"window");
  }
});
