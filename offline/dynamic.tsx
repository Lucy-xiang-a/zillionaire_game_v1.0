import {lazy,Suspense,type ComponentType,type ReactNode} from 'react';
export default function dynamic<T extends object>(load:()=>Promise<{default:ComponentType<T>}>,options?:{ssr?:boolean;loading?:()=>ReactNode}){
 const View=lazy(load);
 return function OfflineDynamic(props:T){return <Suspense fallback={options?.loading?.()??null}><View {...props}/></Suspense>;};
}
