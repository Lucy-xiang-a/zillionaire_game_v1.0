"use client";
import {useEffect,useState} from 'react';
import type {CashTransaction,Player} from '@/lib/game/engine';
import {cashTiming,rollingAmount} from '@/lib/game/cash-animation';
import {RECEIPT_STAGGER} from '@/lib/game/settlement';
const currency=(n:number)=>`¥${n.toLocaleString('zh-CN')}`;
function ReceiptLine({entry,player,speed,delay}:{entry:CashTransaction;player:Player;speed:1|2;delay:number}){
 const [display,setDisplay]=useState(entry.before);
 const [timing]=useState(()=>({duration:cashTiming(speed).duration,delay}));
 useEffect(()=>{
  let frame:number|null=null;
  const timer=setTimeout(()=>{
   const start=performance.now(),duration=timing.duration;
   const reduced=window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
   const tick=(now:number)=>{const progress=reduced?1:Math.min(1,(now-start)/duration);setDisplay(rollingAmount(entry.before,entry.after,progress));if(progress<1)frame=requestAnimationFrame(tick);};
   frame=requestAnimationFrame(tick);
  },timing.delay);
  return()=>{clearTimeout(timer);if(frame!==null)cancelAnimationFrame(frame);};
 },[entry.id,entry.before,entry.after,timing]);
 return <article className={`settlement-line ${entry.delta>0?'is-gain':'is-loss'}`}><div className="settlement-owner"><i style={{background:player.color}}/><b>{player.name}</b><span>{entry.reason}</span></div><strong className="settlement-delta">{entry.delta>0?'+':'−'}{Math.abs(entry.delta).toLocaleString('zh-CN')}</strong><div className="settlement-balance" aria-hidden="true">{currency(entry.before)} <span>→</span> {currency(display)}</div><span className="sr-only">本次结算后余额 {entry.after} 元</span></article>;
}
export default function SettlementReceipt({transactions,players,speed}:{transactions:CashTransaction[];players:Player[];speed:1|2}){
 if(!transactions.length)return null;
 return <section className="settlement-receipt" aria-label="本次实际结算"><h3>本次实际结算</h3>{transactions.map((entry,index)=><ReceiptLine key={entry.id} entry={entry} player={players.find(p=>p.id===entry.playerId)!} speed={speed} delay={index*RECEIPT_STAGGER}/>)}</section>;
}
