"use client";
import { useEffect, useState } from "react";
import { ASSETS } from "@/lib/game/data";
import { EVENT_CARDS_BY_ID, EVENT_DECKS } from "@/lib/game/event-cards";
import { mortgageCardImage, preloadCardImages } from "@/lib/game/card-artwork";

type Props={assetId?:string;eventId?:string;back?:"news"|"chance";mortgage?:boolean;preview?:boolean};
export {nativeCardPath} from "@/lib/game/card-artwork";
function CardFace({source,title,active}:{source:string;title:string;active:boolean}){
 const [attempt,setAttempt]=useState(0),[failed,setFailed]=useState(false),[ready,setReady]=useState(false);
 useEffect(()=>{if(!failed||attempt>=2)return;const timer=setTimeout(()=>{setFailed(false);setAttempt(n=>n+1);},700*(attempt+1));return()=>clearTimeout(timer);},[attempt,failed]);
 return <div className={`native-card-face ${active?'is-active':''}`} aria-hidden={!active}>
  {!ready&&<div className="native-card-skeleton" aria-hidden="true"><strong>{title}</strong><span/></div>}
  <img key={`${source}-${attempt}`} className={`native-card-original ${failed?'is-unavailable':''}`} src={`${source}${attempt?`?card-retry=${attempt}`:''}`} alt="" draggable={false} loading="eager" decoding="async" onLoad={()=>setReady(true)} onError={()=>{setReady(false);setFailed(true);}}/>
 </div>;
}
export default function GameCard({assetId,eventId,back,mortgage=false,preview=false}:Props){
 const asset=assetId?ASSETS[assetId]:undefined;
 const event=eventId?EVENT_CARDS_BY_ID[eventId]:undefined;
 const frontSource=back?EVENT_DECKS[back].backImage:asset?.image??event?.image;
 const mortgageSource=!back&&asset?.kind==="property"&&asset.mortgage!==null?mortgageCardImage(asset.id):null;
 const source=mortgage&&mortgageSource?mortgageSource:frontSource;
 const title=back?`${EVENT_DECKS[back].label}卡牌背`:asset?.name??event?.title??'卡片';
 useEffect(()=>{
  void preloadCardImages([frontSource,mortgageSource]);
 },[frontSource,mortgageSource]);
 const description=asset?`，售价${asset.price}元${asset.kind==='property'?`，空地至三级租金${asset.rents.join('、')}元，升级费用${asset.upgradeCost}元`:''}，${asset.description??''}`:event?.description??'';
 return <figure className={`native-card ${preview?'is-preview':''} ${back?'is-card-back':''}`} aria-label={`${title}${mortgage?'抵押':''}卡面`}>
  {source?<>
   <CardFace key={frontSource!} source={frontSource!} title={title} active={!mortgage||!mortgageSource}/>
   {mortgageSource&&<CardFace key={mortgageSource} source={mortgageSource} title={`${asset?.name??title}抵押`} active={mortgage}/>}
  </>:<div className={`card-semantic ${event?.deck??back??''}`}>
   <div className="card-original-header"><span>{event?.deck==='news'?'新闻卡':'运气卡'}</span><strong>{title}</strong></div>
   <div className="card-original-emblem">{event?.deck==='news'?'✉':'♣'}</div><p>{event?.description}</p>
  </div>}
  <figcaption className="sr-only">{title}{description}</figcaption>
 </figure>;
}
