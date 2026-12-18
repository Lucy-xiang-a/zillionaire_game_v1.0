import {useEffect,useLayoutEffect,useSyncExternalStore,type ReactNode} from 'react';
import {pageTransition} from './navigation';
import {usePathname} from './router';
import styles from '../components/page-transition.module.css';
export function usePageTransition(){return useSyncExternalStore(pageTransition.subscribe,pageTransition.getSnapshot);}
export function usePageVisible(path:string){const state=usePageTransition();return state.phase==='idle'&&state.destination===path;}
export function usePageReady(path:string,ready:boolean,available=ready){const state=usePageTransition();useEffect(()=>{if(available)pageTransition.markAvailable(path,state.sequence);if(ready)pageTransition.markReady(path,state.sequence);},[path,ready,available,state.sequence]);}
export default function PageTransition({children}:{children:ReactNode}){
 const path=usePathname(),state=usePageTransition(),blocked=state.phase!=='idle';
 useLayoutEffect(()=>pageTransition.arrive(path),[path]);
 useEffect(()=>{const q=matchMedia('(prefers-reduced-motion: reduce)');const change=()=>pageTransition.setReducedMotion(q.matches);change();q.addEventListener('change',change);return()=>q.removeEventListener('change',change);},[]);
 return <><div className={styles.content} inert={blocked} aria-busy={blocked||undefined}>{children}</div><div className={styles.cover} data-phase={state.phase} aria-hidden={state.phase!=='failed'}>{state.progress&&<div className={styles.progress} role="status" aria-label="正在切换页面"><span/></div>}{state.phase==='failed'&&<section className={styles.failure}><p>{state.error}</p><button onClick={()=>{if(!pageTransition.retry())location.reload();}}>重试</button><button onClick={()=>pageTransition.cancel()}>返回</button></section>}</div></>;
}
