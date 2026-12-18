"use client";
import {useCallback,useRef,useState,type CSSProperties} from 'react';
import GameCard from './game-card';
import {ASSETS} from '@/lib/game/data';
import {getUpgradeCost,type GameState} from '@/lib/game/engine';
import {fanPose} from '@/lib/game/fan';
import {useModalFocus} from '@/hooks/use-modal-focus';
import {useHorizontalSwipe} from '@/hooks/use-horizontal-swipe';
export default function OwnedDeeds({game,onClose,viewerId}:{game:GameState;onClose:()=>void;viewerId?:string}){
 const human=game.players.find(player=>viewerId?player.id===viewerId:player.controller==='human')!;
 const owned=Object.entries(game.holdings).filter(([,holding])=>holding.ownerId===human.id);
 const [page,setPage]=useState(0);const [selected,setSelected]=useState<string|null>(null);const [mortgage,setMortgage]=useState(false);
 const ref=useRef<HTMLElement>(null);const close=useCallback(()=>{if(selected){setSelected(null);setMortgage(false);}else onClose();},[onClose,selected]);
 useModalFocus(ref,true,close);
 const size=8,maxPage=Math.max(0,Math.ceil(owned.length/size)-1),currentPage=Math.min(page,maxPage);
 const cards=owned.slice(currentPage*size,currentPage*size+size);
 const toggleCard=(id:string)=>{setSelected(current=>current===id?null:id);setMortgage(false);};
 const swipe=useHorizontalSwipe(direction=>{setPage(current=>Math.max(0,Math.min(maxPage,current+(direction==='next'?1:-1))));setSelected(null);setMortgage(false);},maxPage>0);
 const holding=selected?game.holdings[selected]:null;
 const selectedAsset=selected?ASSETS[selected]:null;
 return <div className="deeds-overlay"><button className="modal-scrim" aria-label="关闭我的地契" onClick={onClose}/><section ref={ref} className={`deeds-panel ${selected?'has-selection':''}`} tabIndex={-1} role="dialog" aria-modal="true" aria-labelledby="deeds-title">
  <header className="modal-heading"><div><span>MY PROPERTY PORTFOLIO</span><h2 id="deeds-title">我的地契 <small>{owned.length} 张</small></h2></div><button onClick={onClose} aria-label="收起我的地契">收起 ×</button></header>
  {owned.length===0?<div className="empty-deeds"><span>▥</span><h3>还没有持有的地契</h3><p>购买地产或投资项目后，卡片会收进这里。</p></div>:<>
   <div className="deeds-reading">{selected&&holding?<><div className="deed-selected-reserved" aria-hidden="true"/><div className="deed-summary"><h3>{ASSETS[selected].name}</h3><p>{ASSETS[selected].kind==='property'?holding.level===0?'空地':`${holding.level}级地产`:'投资项目'}{holding.mortgaged?' · 已抵押':''}</p><dl className="deed-economics"><div><dt>售价</dt><dd>¥{ASSETS[selected].price.toLocaleString('zh-CN')}</dd></div>{selectedAsset?.kind==='property'&&<><div><dt>当前租金</dt><dd>¥{(holding.mortgaged?0:selectedAsset.rents[holding.level]).toLocaleString('zh-CN')}</dd></div><div><dt>升级费用</dt><dd>{holding.mortgaged?'抵押中':holding.level>=3?'已满级':getUpgradeCost(game,selected,human.id)===0?'免费':`¥${getUpgradeCost(game,selected,human.id).toLocaleString('zh-CN')}`}</dd></div><div><dt>下级租金</dt><dd>{holding.level>=3?'已满级':`¥${selectedAsset.rents[holding.level+1].toLocaleString('zh-CN')}`}</dd></div></>}</dl><p className="deed-return-hint">再点一下卡牌即可放回</p>{ASSETS[selected].mortgage!==null&&<button onClick={()=>setMortgage(v=>!v)}>{mortgage?'查看地契正面':'查看抵押卡面'}</button>}</div></>:<div className="deeds-invitation"><span>你的每一份城市资产</span><h3>轻点一张地契，向上展开查看</h3><p>保留原版卡面 · 等级与抵押状态单独显示</p></div>}</div>
   <div className="deeds-fan" {...swipe}>
    {cards.map(([id,entry],index)=>{const pose=fanPose(index,cards.length);return <button key={id} className={`deed-hand-card ${selected===id?'is-picked':''}`} style={{'--fan-x':`${pose.x}px`,'--fan-y':`${pose.y}px`,'--fan-angle':`${pose.angle}deg`,zIndex:index+1} as CSSProperties} aria-label={selected===id?`放回${ASSETS[id].name}地契`:`查看已有地契${ASSETS[id].name}`} aria-pressed={selected===id} onClick={()=>toggleCard(id)}><GameCard assetId={id} preview={selected!==id} mortgage={selected===id&&mortgage}/><span className="deed-hand-name">{ASSETS[id].name}<small>{entry.mortgaged?'已抵押':ASSETS[id].kind==='property'?`${entry.level}级`:'投资'}</small></span></button>;})}
   </div>
   <nav className="deeds-navigation" aria-label="地契翻页"><button disabled={currentPage===0} onClick={()=>{setPage(p=>p-1);setSelected(null);}}>‹ 上一组</button><span>{currentPage+1} / {maxPage+1} · 左右滑动换组</span><button disabled={currentPage===maxPage} onClick={()=>{setPage(p=>p+1);setSelected(null);}}>下一组 ›</button></nav>
   <div className="deeds-name-list">{cards.map(([id])=><button key={id} onClick={()=>toggleCard(id)}>{ASSETS[id].name}</button>)}</div>
  </>}
 </section></div>;
}
