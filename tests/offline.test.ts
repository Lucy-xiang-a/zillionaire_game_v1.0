import assert from 'node:assert/strict';
import test from 'node:test';
import {resolveOfflineAsset} from '../offline/assets.ts';
import {existsSync} from 'node:fs';
import {ASSETS} from '../lib/game/data.ts';
import {EVENT_CARDS,EVENT_DECKS} from '../lib/game/event-cards.ts';

test('every canonical board, deed, mortgage, event and music resource is available for embedding',()=>{
 const paths=['/game/board-map.webp','/game/board-paper.webp','/audio/market-stroll.m4a','/audio/piano-credits.txt'];
 for(const asset of Object.values(ASSETS)){
  paths.push(asset.image,asset.tileImage);
  if(asset.kind==='property'&&asset.mortgage!==null)paths.push(`/game/mortgages/mortgage-${asset.id}.webp`);
 }
 paths.push(...Object.values(EVENT_DECKS).map(deck=>deck.backImage),...EVENT_CARDS.flatMap(card=>card.image?[card.image]:[]));
 for(const path of paths){assert.ok(/\.(webp|m4a|txt)$/.test(path),path);assert.ok(existsSync(new URL(`../public${path}`,import.meta.url)),path);}
});

test('offline assets resolve retries locally, preserve data URLs and reject network fallbacks',()=>{
 const data='data:image/webp;base64,AAAA';
 assert.equal(resolveOfflineAsset({'/game/card.webp':data},'/game/card.webp?card-retry=1'),data);
 assert.equal(resolveOfflineAsset({},data),data);
 assert.throws(()=>resolveOfflineAsset({},'/game/missing.webp'),/未嵌入/);
 assert.throws(()=>resolveOfflineAsset({},'https://example.com/music.m4a'),/未嵌入/);
});

test('offline account is local, persists salted verification and has no default back door after change',async()=>{
 const raw=new Map<string,string>();
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem:(key:string)=>raw.get(key)??null,setItem:(key:string,value:string)=>raw.set(key,value),removeItem:(key:string)=>raw.delete(key)}});
 try {
  const {gameAccount}=await import('../offline/account.ts');
  assert.deepEqual(await gameAccount(),{custom:false,username:'admin',authenticated:false});
  raw.set('zillionaire-offline:account','{}');
  assert.equal((await gameAccount()).custom,false);
  raw.delete('zillionaire-offline:account');
  await assert.rejects(gameAccount(undefined,AbortSignal.abort()));
  await assert.rejects(gameAccount({action:'login',username:'admin',password:'wrong'}));
  assert.equal((await gameAccount({action:'login',username:'admin',password:'admin123'})).authenticated,true);
  await assert.rejects(gameAccount({action:'change',username:'小玩家',password:'admin123',newPassword:'short'}));
  const changed=await gameAccount({action:'change',username:'小玩家',password:'admin123',newPassword:'new-password-123'});
  assert.equal(changed.custom,true);
  const saved=raw.get('zillionaire-offline:account')!;
  assert.ok(saved.includes('salt')&&saved.includes('hash'));
  assert.ok(!saved.includes('new-password-123'));
  assert.equal((await gameAccount({action:'logout'})).authenticated,false);
  await assert.rejects(gameAccount({action:'login',username:'admin',password:'admin123'}));
  await assert.rejects(gameAccount({action:'login',username:'小玩家',password:'admin123'}));
  assert.equal((await gameAccount({action:'login',username:'小玩家',password:'new-password-123'})).authenticated,true);
  assert.equal(raw.has('zillionaire:local-game'),false);
 } finally {if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');}
});

test('offline storage keeps a playable memory save when the browser refuses persistence',async()=>{
 const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage');
 const originalWindow=Object.getOwnPropertyDescriptor(globalThis,'window');
 Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{getItem(){throw new Error('blocked');},setItem(){throw new Error('blocked');},removeItem(){throw new Error('blocked');}}});
 const events=new EventTarget();let notified=false;
 events.addEventListener('offline-storage-failed',()=>{notified=true;});
 Object.defineProperty(globalThis,'window',{configurable:true,value:events});
 try {
  const storage=await import('../offline/storage.ts');
  storage.offlineStorage.setItem('test-save','retained');
  assert.equal(storage.persistent,false);
  assert.equal(storage.offlineStorage.getItem('test-save'),'retained');
  assert.equal(notified,true);
  const {gameAccount}=await import('../offline/account.ts');
  await assert.rejects(gameAccount({action:'change',username:'new-name',password:'new-password-123',newPassword:''}),/本地资料/);
 }finally{
  if(original)Object.defineProperty(globalThis,'localStorage',original);else Reflect.deleteProperty(globalThis,'localStorage');
  if(originalWindow)Object.defineProperty(globalThis,'window',originalWindow);else Reflect.deleteProperty(globalThis,'window');
 }
});
