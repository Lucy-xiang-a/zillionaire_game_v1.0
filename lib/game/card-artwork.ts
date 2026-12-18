export const nativeCardPath=(source:string)=>`/game/cards/${source.split('/').at(-1)!.replace(/\.webp$/,'.svg')}`;
export const mortgageCardImage=(assetId:string)=>`/game/mortgages/mortgage-${assetId}.webp`;

const imagePreloads=new Map<string,Promise<void>>();

/** Decode a card once so front/back switches can reveal cached pixels immediately. */
export function preloadCardImage(source:string):Promise<void>{
 if(typeof window==='undefined'||typeof Image==='undefined')return Promise.resolve();
 const cached=imagePreloads.get(source);
 if(cached)return cached;
 const image=new Image();
 image.decoding='async';
 const promise=new Promise<void>(resolve=>{
  const finish=()=>resolve();
  image.onload=finish;
  image.onerror=finish;
  image.src=source;
  if(image.complete)queueMicrotask(finish);
 });
 imagePreloads.set(source,promise);
 return promise;
}

export function preloadCardImages(sources:Array<string|null|undefined>):Promise<void[]>{
 return Promise.all(sources.filter((source):source is string=>Boolean(source)).map(preloadCardImage));
}
export function validateCardVector(svg:string){
 if(!svg.includes('<svg')||!svg.includes('<path')||/<(?:script|image|foreignObject)\b/i.test(svg)||/\bon\w+\s*=/i.test(svg))throw new Error('invalid card');
 return svg;
}
const vectorCache=new Map<string,Promise<string>>();
export function loadCardVector(path:string,request:typeof fetch=fetch){
 let promise=vectorCache.get(path);
 if(!promise){
  const controller=new AbortController();const timer=setTimeout(()=>controller.abort(),10000);
  promise=request(path,{credentials:'same-origin',signal:controller.signal}).then(async response=>{
   if(!response.ok)throw new Error('card unavailable');
   return validateCardVector(await response.text());
  }).catch(error=>{vectorCache.delete(path);throw error;}).finally(()=>clearTimeout(timer));
  if(vectorCache.size>=8)vectorCache.delete(vectorCache.keys().next().value!);
  vectorCache.set(path,promise);
 }
 return promise;
}
