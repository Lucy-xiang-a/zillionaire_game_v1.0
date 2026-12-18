"use client";
import {useCallback,useEffect,useMemo,useRef,useState,type CSSProperties} from 'react';
import {EVENT_CARDS_BY_ID,EVENT_DECKS} from '@/lib/game/event-cards';
import {ASSETS} from '@/lib/game/data';
import {currentPlayer,getMortgageOptions,type GameState} from '@/lib/game/engine';
import {fanPose} from '@/lib/game/fan';
import {eventFanCardOpacity,eventFanIndexes} from '@/lib/game/event-presentation';
import {useModalFocus} from '@/hooks/use-modal-focus';
import GameCard from './game-card';
import SettlementReceipt from './settlement-receipt';
import {settlementTransactions,settlementDuration} from '@/lib/game/settlement';
import {preloadCardImages} from '@/lib/game/card-artwork';
import type {TurnAudience} from '@/lib/game/turn-audience';

type Props={onlineDraw?:{slot:number;start:number;arrival:number};serverOffset?:number;canAct?:boolean;turn:TurnAudience;game:GameState;speed?:1|2;onDraw:(slot:number)=>void;onChooseTarget:(id:string)=>void;onFinish:()=>void;onBusyChange:(busy:boolean)=>void;drawRequest:{id:number;slot:number}|null;onMortgage:(id:string)=>void;onBankrupt:()=>void};
export default function EventDrawer(props:Props){
 if(!props.game.event)return null;
 return <EventSession key={`${props.game.arrivalSequence}-${props.game.players[props.game.currentPlayerIndex].id}`} {...props}/>;
}
function EventSession({onlineDraw,serverOffset=0,canAct,turn,game,speed=1,onDraw,onChooseTarget,onFinish,onBusyChange,drawRequest,onMortgage,onBankrupt}:Props){
 const event=game.event!;const player=currentPlayer(game),readOnly=turn!=='you'||canAct===false,deck=EVENT_DECKS[event.deck];
 const actor=turn==='ai'?'电脑':turn==='takeover'?'托管电脑':turn==='friend'?player.name:null;
 const drawPrompt=actor?`${actor}正在选择一张牌`:readOnly?'正在同步你的回合…':'轻点任意一张牌，从牌扇中抽出';
 const finishPrompt=actor?`等待${actor}确认`:readOnly?'正在同步你的回合…':'收起卡牌，继续回合';
 const [fan]=useState(()=>[...(game.decks[event.deck].drawPile.length?game.decks[event.deck].drawPile:game.decks[event.deck].discard)]);
 const [phase,setPhase]=useState<'fan'|'lift'|'flip'|'shown'>(event.stage==='draw'?'fan':'shown');
 const [picked,setPicked]=useState<number|null>(null);const lock=useRef(event.stage!=='draw');
 const timers=useRef<number[]>([]);const panel=useRef<HTMLElement>(null);const lastRequest=useRef(drawRequest?.id??-1);
 const [receiptStart]=useState(game.cashSequence),[completedReceipt,setCompletedReceipt]=useState(0);
 const [freshDraw]=useState(event.stage==='draw');
 const receipt=useMemo(()=>settlementTransactions(game.cashTransactions,receiptStart),[game.cashTransactions,receiptStart]);
 const newestReceipt=receipt.at(-1)?.id??0;
 const card=event.cardId?EVENT_CARDS_BY_ID[event.cardId]:undefined;
 useModalFocus(panel,true);
 useEffect(()=>{if(!onlineDraw||!freshDraw||onlineDraw.arrival!==game.arrivalSequence)return;const tick=()=>{const elapsed=Date.now()+serverOffset-onlineDraw.start;lock.current=true;setPicked(onlineDraw.slot);setPhase(elapsed<300?'lift':elapsed<1050?'flip':'shown');};const timer=setInterval(tick,30);return()=>clearInterval(timer);},[onlineDraw,serverOffset,freshDraw,game.arrivalSequence]);
 useEffect(()=>{if(onlineDraw||canAct===undefined||event.stage==='draw'||lock.current)return;const frame=requestAnimationFrame(()=>{lock.current=true;setPicked(null);setPhase('shown');});return()=>cancelAnimationFrame(frame);},[canAct,event.stage,onlineDraw]);
 useEffect(()=>{if(canAct===undefined||event.stage!=='draw'||!lock.current)return;const timer=setTimeout(()=>{lock.current=false;setPicked(null);setPhase('fan');onBusyChange(false);},3000);return()=>clearTimeout(timer);},[canAct,event.stage,onBusyChange]);
 useEffect(()=>{void preloadCardImages(fan.map(id=>EVENT_CARDS_BY_ID[id]?.image));},[fan]);
 const draw=useCallback((slot:number)=>{
  if(lock.current||slot<0||slot>=fan.length)return;
  lock.current=true;setPicked(slot);setPhase('lift');onBusyChange(true);
  if(canAct!==undefined){onDraw(slot);return;}
  timers.current.push(window.setTimeout(()=>{onDraw(slot);setPhase('flip');},300));
  timers.current.push(window.setTimeout(()=>{setPhase('shown');},1050));
 },[fan.length,onBusyChange,onDraw,canAct]);
 useEffect(()=>{if(drawRequest&&drawRequest.id!==lastRequest.current){lastRequest.current=drawRequest.id;draw(drawRequest.slot);}},[drawRequest,draw]);
 useEffect(()=>()=>{timers.current.forEach(clearTimeout);onBusyChange(false);},[onBusyChange]);
 const ready=phase==='shown';const mortgages=getMortgageOptions(game);
 const receiptRunning=ready&&newestReceipt>completedReceipt;
 useEffect(()=>{
  if(!ready)return;
  if(newestReceipt<=completedReceipt){onBusyChange(false);return;}
  const duration=settlementDuration(receipt.length,speed);
  onBusyChange(true);
  const timer=setTimeout(()=>{setCompletedReceipt(newestReceipt);onBusyChange(false);},duration);
  return()=>clearTimeout(timer);
 },[ready,newestReceipt,completedReceipt,speed,onBusyChange]);
 const result=game.phase==='debt'&&game.debt?`待支付 ${game.debt.amount.toLocaleString('zh-CN')} 元，筹款后完成结算。`:freshDraw&&ready&&event.stage==='revealed'&&card?.effect.kind!=='targetLevel'&&!receipt.length?'本次没有实际资金变化。':event.resultText;
 const visibleFanIndexes=new Set(eventFanIndexes(phase,picked,fan.length));
 return <div className="event-modal"><div className="event-modal-backdrop"/><section ref={panel} className={`event-drawer event-${event.deck} phase-${phase}`} data-event-phase={phase} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="event-title" aria-busy={!['fan','shown'].includes(phase)}>
  <header className="event-drawer-heading"><div><span>{event.deck==='news'?'CITY NEWS':'FORTUNE & LUCK'}</span><h2 id="event-title">{phase==='fan'?`抽取一张${deck.label}卡`:ready?card?.title:'好运揭晓中'}</h2></div><strong>{phase==='fan'?`剩余 ${fan.length} 张`:player.name}</strong></header>
  <p className="event-instruction">{phase==='fan'?drawPrompt:(ready?'卡牌已揭晓，请查看本次结果':'向上抽出 · 翻面揭晓')}</p>
  <div className="event-card-stage">
   <div className="card-fan">
    {fan.map((id,index)=>{if(!visibleFanIndexes.has(index))return null;const pose=fanPose(index,fan.length);const selected=index===picked;return <button key={id} className={`fan-card ${selected?'is-picked':''}`} style={{'--fan-x':`${pose.x}px`,'--fan-y':`${pose.y}px`,'--fan-angle':`${pose.angle}deg`,opacity:eventFanCardOpacity(phase,picked,index),zIndex:selected?50:index+1} as CSSProperties} aria-label={`抽取第 ${index+1} 张${deck.label}卡`} disabled={readOnly||phase!=='fan'} onClick={()=>draw(index)}>
      <span className="card-flip-inner"><span className="card-side card-side-back"><GameCard back={event.deck} preview/></span><span className="card-side card-side-front">{selected&&card&&<GameCard eventId={card.id}/>}</span></span>
     </button>;})}
   </div>
   {picked===null&&ready&&card&&<div className="restored-event-card"><GameCard eventId={card.id}/></div>}
  </div>
  <div className={`event-result ${ready?'is-visible':''}`} aria-hidden={!ready}><p>{card?.description}</p><strong>{result}</strong></div>
  {ready&&<SettlementReceipt transactions={receipt} players={game.players} speed={speed}/>}
  {ready&&event.stage==='target'&&<div className="event-targets">{(event.targetAssetIds??[]).map(id=><button key={id} disabled={readOnly} onClick={()=>onChooseTarget(id)}><strong>{ASSETS[id].name}</strong><span>{game.holdings[id].level}级</span></button>)}</div>}
  {ready&&game.phase==='debt'&&<div className="event-debt-actions"><p>请先完成债务结算</p>{mortgages.map(({assetId,asset})=><button key={assetId} disabled={readOnly} onClick={()=>onMortgage(assetId)}>抵押{asset.name} · ¥{asset.mortgage}</button>)}{mortgages.length===0&&<button disabled={readOnly} onClick={onBankrupt}>宣告破产</button>}</div>}
  {ready&&event.stage==='revealed'&&game.phase!=='debt'&&<button className="event-finish" disabled={readOnly||receiptRunning} onClick={onFinish}>{receiptRunning?'金额结算中…':finishPrompt}</button>}
 </section></div>;
}
