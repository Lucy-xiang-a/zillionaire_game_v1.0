import { useSyncExternalStore } from 'react';
let path='/';
const listeners=new Set<()=>void>();
export function routeTo(next:string) {path=next;listeners.forEach(f=>f());}
export function usePathname(){return useSyncExternalStore(callback=>{listeners.add(callback);return()=>{listeners.delete(callback);};},()=>path);}
const router={push:routeTo,replace:routeTo,prefetch:(path:string)=>{void path;}};
export function useRouter(){return router;}
