"use client";
import { useEffect, useRef, type RefObject } from 'react';
export function useModalFocus(ref:RefObject<HTMLElement|null>,active:boolean,onClose?:()=>void){
 const closeRef=useRef(onClose);
 useEffect(()=>{closeRef.current=onClose;},[onClose]);
 useEffect(()=>{
  if(!active)return;
  const previous=document.activeElement as HTMLElement|null;
  const prior=document.body.style.overflow;document.body.style.overflow='hidden';
  const panel=ref.current;panel?.querySelector<HTMLElement>('button:not(:disabled),[tabindex="0"]')?.focus();
  const key=(event:KeyboardEvent)=>{
   if(event.key==='Escape'&&closeRef.current){event.preventDefault();closeRef.current();}
   if(event.key!=='Tab'||!panel)return;
   const controls=[...panel.querySelectorAll<HTMLElement>('button:not(:disabled),input:not(:disabled),select,[tabindex="0"]')].filter(el=>el.getClientRects().length>0);
   const first=controls[0],last=controls.at(-1);
   if(!first){event.preventDefault();panel.focus();return;}
   if(!controls.includes(document.activeElement as HTMLElement)){event.preventDefault();(event.shiftKey?last:first)?.focus();return;}
   if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
   else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
  };document.addEventListener('keydown',key);
  return()=>{document.body.style.overflow=prior;document.removeEventListener('keydown',key);previous?.focus();};
 },[ref,active]);
}
