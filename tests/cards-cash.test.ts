import assert from 'node:assert/strict';
import test from 'node:test';
import {readFileSync,existsSync} from 'node:fs';
import {ASSETS} from '../lib/game/data.ts';
import {EVENT_CARDS,EVENT_DECKS} from '../lib/game/event-cards.ts';
import {unseenTransactions,rollingAmount} from '../lib/game/cash-animation.ts';
import {fanPose} from '../lib/game/fan.ts';
import {mortgageCardImage,nativeCardPath} from '../lib/game/card-artwork.ts';
import {MUSIC_ASSET,MUSIC_DURATION} from '../lib/game/audio.ts';
test('every original card has an independent vector with no raster dependency',()=>{
 const manifest=JSON.parse(readFileSync(new URL('../public/game/cards/manifest.json',import.meta.url),'utf8'));
 assert.equal(manifest.length,58);
 const originals=[...Object.values(ASSETS).map(asset=>asset.image),...EVENT_CARDS.flatMap(card=>card.image?[card.image]:[]),...Object.values(EVENT_DECKS).map(deck=>deck.backImage)];
 for(const source of originals){const name=source.split('/').at(-1)!.replace(/\.webp$/,'.svg');assert.ok(existsSync(new URL(`../public/game/cards/${name}`,import.meta.url)),name);}
 for(const entry of manifest){const svg=readFileSync(new URL(`../public${entry.path}`,import.meta.url),'utf8');assert.match(svg,/<svg[^>]+viewBox=/);assert.match(svg,/<path\b/);assert.doesNotMatch(svg,/<(?:image|script|foreignObject)\b|data:image|href=/i);assert.ok(entry.paths>100);}
 for(const asset of Object.values(ASSETS).filter(a=>a.mortgage!==null)){assert.ok(existsSync(new URL(`../public/game/cards/mortgage-${asset.id}.svg`,import.meta.url)),asset.id);}
});
test('money animation queues only newer transactions for its player in order',()=>{
 const changes=[{id:9,playerId:'human',delta:-100,before:15000,after:14900},{id:11,playerId:'other',delta:100,before:1000,after:1100},{id:10,playerId:'human',delta:300,before:14900,after:15200},{id:8,playerId:'human',delta:100,before:14900,after:15000}];
 assert.deepEqual(unseenTransactions(changes.map(t=>({...t,category:'event' as const,reason:'test'})),'human',8).map(t=>t.id),[9,10]);
 assert.deepEqual(unseenTransactions(changes.map(t=>({...t,category:'event' as const,reason:'test'})),'human',10),[]);
 for(const [from,to] of [[15000,14900],[14900,15200],[1,0]]){let prior=from;for(let i=0;i<=100;i++){const value=rollingAmount(from,to,i/100);assert.ok(value>=Math.min(from,to)&&value<=Math.max(from,to));assert.ok(to>=from?value>=prior:value<=prior);prior=value;}assert.equal(prior,to);}
 assert.equal(rollingAmount(15000,14900,0),15000);assert.equal(rollingAmount(15000,14900,1),14900);
});
test('hands remain symmetric and bounded for one through twelve cards',()=>{
 for(let count=1;count<=12;count++){for(let i=0;i<count;i++){const a=fanPose(i,count),b=fanPose(count-1-i,count);assert.ok(Math.abs(a.x+b.x)<1e-8);assert.ok(Math.abs(a.angle+b.angle)<1e-8);assert.ok(Math.abs(a.y-b.y)<1e-8);assert.ok(Math.abs(a.x)<70&&Math.abs(a.angle)<=23&&a.y>=0);}}
 assert.deepEqual(fanPose(0,1),{x:0,y:0,angle:0});
});

test('card vector delivery rejects sign-in HTML and retries a failed request',async()=>{
 const {loadCardVector}=await import('../lib/game/card-artwork.ts');
 const path='/test-card-retry.svg';let calls=0;
 const request:typeof fetch=async(_input,options)=>{calls++;assert.equal(options?.credentials,'same-origin');return new Response(calls===1?'<html>Sign in</html>':'<svg viewBox="0 0 1 1"><path d="M0 0"/></svg>',{status:200});};
 await assert.rejects(loadCardVector(path,request),/invalid card/);
 assert.match(await loadCardVector(path,request),/<svg/);
 assert.equal(calls,2);
 await loadCardVector(path,request);assert.equal(calls,2,'successful card can be reused');
});
test('failed vector status does not poison subsequent card loads',async()=>{
 const {loadCardVector,validateCardVector}=await import('../lib/game/card-artwork.ts');
 const path='/test-card-503.svg';let calls=0;
 const request:typeof fetch=async()=>{calls++;return new Response(calls===1?'Unavailable':'<svg><path d="M0 0"/></svg>',{status:calls===1?503:200});};
 await assert.rejects(loadCardVector(path,request),/card unavailable/);
 await loadCardVector(path,request);assert.equal(calls,2);
 assert.throws(()=>validateCardVector('<svg><script/><path d="M0 0"/></svg>'),/invalid card/);
 assert.equal(nativeCardPath('/game/mortgages/mortgage-yinchuan.webp'),'/game/cards/mortgage-yinchuan.svg');
});
test('cached WebP faces and the offline acoustic score are present',()=>{
 assert.equal(mortgageCardImage('tianjin'),'/game/mortgages/mortgage-tianjin.webp');
 assert.ok(existsSync(new URL('../public/game/properties/property-tianjin.webp',import.meta.url)));
 assert.ok(existsSync(new URL('../public/game/mortgages/mortgage-tianjin.webp',import.meta.url)));
 const music=readFileSync(new URL(`../public${MUSIC_ASSET}`,import.meta.url));
 assert.equal(music.subarray(4,8).toString(),'ftyp');
 assert.ok(music.includes(Buffer.from('mp4a')), 'mobile-compatible AAC audio track');
 assert.ok(music.length<1_500_000, 'stay within the mobile music transfer budget');
 const mvhd=music.indexOf(Buffer.from('mvhd'));
 assert.ok(mvhd>0 && music[mvhd+4]===0, 'movie header with a 32-bit timescale');
 assert.ok(Math.abs(music.readUInt32BE(mvhd+20)/music.readUInt32BE(mvhd+16)-MUSIC_DURATION)<.03);
});
