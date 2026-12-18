"use client";
import {useCallback,useEffect,useRef,useState} from 'react';
import type {CashTransaction,Player} from '@/lib/game/engine';
import {cashTiming,rollingAmount,unseenTransactions} from '@/lib/game/cash-animation';
const currency=(value:number)=>`¥${value.toLocaleString('zh-CN')}`;
export default function AnimatedCash({player,transactions,speed=1,paused=false}:{player:Player;transactions:CashTransaction[];speed?:1|2;paused?:boolean}){
 const [display,setDisplay]=useState(player.cash),[badge,setBadge]=useState<CashTransaction|null>(null);
 const shown=useRef(player.cash),target=useRef(player.cash),speedRef=useRef(speed);
 const queue=useRef<CashTransaction[]>([]),active=useRef<CashTransaction|null>(null);
 const lastId=useRef(Math.max(0,...transactions.filter(t=>t.playerId===player.id).map(t=>t.id)));
 const busy=useRef(false),generation=useRef(0),frame=useRef<number|null>(null),timer=useRef<number|null>(null);
 useEffect(()=>{target.current=player.cash;speedRef.current=speed;},[player.cash,speed]);
 const stop=useCallback((requeue:boolean)=>{
  generation.current++;if(frame.current!==null)cancelAnimationFrame(frame.current);if(timer.current!==null)clearTimeout(timer.current);
  frame.current=null;timer.current=null;
  if(requeue&&active.current)queue.current.unshift(active.current);
  active.current=null;busy.current=false;
 },[]);
 useEffect(()=>{
  let cancelled=false;
  const pending=requestAnimationFrame(()=>{
  if(cancelled)return;
  if(!transactions.length){stop(false);queue.current=[];lastId.current=0;shown.current=player.cash;setDisplay(player.cash);setBadge(null);return;}
  const additions=unseenTransactions(transactions,player.id,lastId.current);
  if(additions.length){lastId.current=additions.at(-1)!.id;queue.current.push(...additions);}
  if(paused){stop(true);setBadge(null);return;}
  if(busy.current)return;
  const token=generation.current;
  const next=()=>{
   if(token!==generation.current)return;
   const entry=queue.current.shift();
   if(!entry){active.current=null;busy.current=false;shown.current=target.current;setDisplay(target.current);setBadge(null);return;}
   active.current=entry;busy.current=true;setBadge(entry);
   const from=shown.current,started=performance.now(),timing=cashTiming(speedRef.current);
   const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   const tick=(now:number)=>{
    if(token!==generation.current)return;
    const progress=reduced?1:Math.min(1,(now-started)/timing.duration);
    shown.current=rollingAmount(from,entry.after,progress);setDisplay(shown.current);
    if(progress<1)frame.current=requestAnimationFrame(tick);
    else timer.current=window.setTimeout(()=>{active.current=null;next();},timing.hold);
   };frame.current=requestAnimationFrame(tick);
  };next();
  });
  return()=>{cancelled=true;cancelAnimationFrame(pending);};
 },[player.cash,player.id,transactions,paused,stop]);
 useEffect(()=>()=>stop(true),[stop]);
 return <span className="cash-display"><strong aria-label={`${player.name}余额 ${player.cash}元`}>{currency(display)}</strong><span className="cash-change-slot" aria-live="polite">{badge&&<span key={badge.id} title={badge.reason} className={`cash-change ${badge.delta>0?'is-gain':'is-loss'}`}>{badge.delta>0?'+':'−'}{Math.abs(badge.delta).toLocaleString('zh-CN')}</span>}</span></span>;
}
