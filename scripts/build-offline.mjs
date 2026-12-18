import {build} from 'vite';
import react from '@vitejs/plugin-react';
import ts from 'typescript';
import {readFile,writeFile,mkdir,readdir} from 'node:fs/promises';
import path from 'node:path';
import {fileURLToPath} from 'node:url';
const root=path.resolve(path.dirname(fileURLToPath(import.meta.url)),'..');
const output=path.join(root,'dist-offline');
const assets={};
async function collect(dir){for(const item of await readdir(dir,{withFileTypes:true})){const p=path.join(dir,item.name);if(item.isDirectory())await collect(p);else if(/\.(webp|m4a|txt)$/.test(p)){const key='/'+path.relative(path.join(root,'public'),p).split(path.sep).join('/');const mime=p.endsWith('.webp')?'image/webp':p.endsWith('.m4a')?'audio/mp4':'text/plain;charset=utf-8';assets[key]=`data:${mime};base64,${(await readFile(p)).toString('base64')}`;}}}
await collect(path.join(root,'public/game'));await collect(path.join(root,'public/audio'));
const normalized=p=>p.replaceAll('\\','/');
const aliases=[
 ['@/lib/multiplayer/client','offline/multiplayer.ts'],
 ['next/navigation','offline/router.ts'],['next/dynamic','offline/dynamic.tsx'],
 ['@/lib/game-account-client','offline/account.ts'],['@/lib/page-navigation','offline/navigation.ts'],['@/components/page-transition','offline/transition.tsx'],
].map(([find,file])=>({find,replacement:path.join(root,file)}));
aliases.push({find:'@',replacement:root});
const result=await build({root,configFile:false,publicDir:false,plugins:[{
 name:'offline-runtime',enforce:'pre',
 resolveId(id){if(id==='virtual:offline-assets')return '\0offline-assets';},
 load(id){if(id==='\0offline-assets')return `import {resolveOfflineAsset} from '${normalized(path.join(root,'offline/assets.ts'))}';const assets=${JSON.stringify(assets)};export const offlineAsset=(url)=>resolveOfflineAsset(assets,url);`;},
 transform(code,id){
  const file=normalized(id.split('?')[0]);if(!file.startsWith(normalized(root)+'/')||file.includes('/node_modules/')||file.includes('/offline/')||!/[.](tsx?|jsx?)$/.test(file))return;
  let source=code;
  if(file.endsWith('/components/game/game-card.tsx'))source=source.replace('src={`${source}${attempt?`?card-retry=${attempt}`:\'\'}`}','src={source}');
  if(file.endsWith('/lib/game/board-health.ts'))source=source.replace('return attempt>0?`${path}?board-attempt=${attempt}`:path;','return path;');
  source=source.replace('href="/audio/piano-credits.txt"','href={offlineAsset("/audio/piano-credits.txt")} download="钢琴音源署名.txt"');
  let hasAssets=false;
  source=source.replace(/(`\/(?:game|audio)\/[^`]+`|["']\/(?:game|audio)\/[^"']+["'])/g,(value,_,index)=>{
   // The JSX credits expression above is already wrapped.
   if(source.slice(Math.max(0,index-13),index).endsWith('offlineAsset('))return value;
   hasAssets=true;return `offlineAsset(${value})`;
  });
  if(source.includes('offlineAsset('))hasAssets=true;
  if(hasAssets)source=`import {offlineAsset} from 'virtual:offline-assets';\n`+source;
  if(/\b(?:window\.)?localStorage\b/.test(source)){source=source.replace(/\b(?:window\.)?localStorage\b/g,'offlineStorage');source=`import {offlineStorage} from '${normalized(path.join(root,'offline/storage.ts'))}';\n`+source;}
  source=source.replace('修改游戏账号或密码后，在其他设备上也使用新资料登录。当前对局保存在此浏览器。','离线账号仅保存在当前浏览器，与网站账号独立。当前对局也保存在本机。');
  return source;
 }
},react()],define:{'process.env.NODE_ENV':JSON.stringify('production')},resolve:{alias:aliases},build:{write:false,minify:true,target:'es2022',lib:{entry:path.join(root,'offline/main.tsx'),name:'ZillionaireOffline',formats:['iife']},rollupOptions:{output:{inlineDynamicImports:true}},cssCodeSplit:false,reportCompressedSize:false}});
const outputs=(Array.isArray(result)?result:[result]).flatMap(x=>x.output);
const js=outputs.filter(x=>x.type==='chunk').map(x=>x.code).join('\n');
const css=outputs.filter(x=>x.type==='asset'&&x.fileName.endsWith('.css')).map(x=>String(x.source)).join('\n');
if(!js||!css)throw new Error('Missing offline scripts or styles');
const chunks=outputs.filter(x=>x.type==='chunk');
// Rolldown retains an inlined dynamic import's own filename in metadata.
// Reject other chunks, and inspect syntax rather than matching error-message strings.
let runtimeImports=false;
const syntax=ts.createSourceFile('offline.js',js,ts.ScriptTarget.ESNext,true,ts.ScriptKind.JS);
function inspect(node){if(ts.isImportDeclaration(node)||(ts.isCallExpression(node)&&node.expression.kind===ts.SyntaxKind.ImportKeyword))runtimeImports=true;ts.forEachChild(node,inspect);}
inspect(syntax);
if(chunks.length!==1||chunks.some(x=>x.imports.length||x.dynamicImports.some(name=>name!==x.fileName))||runtimeImports)throw new Error('Offline build has external chunks or runtime imports');
if(js.includes('/api/game-account'))throw new Error('Cloud account API leaked into offline build');
if(/url\(\s*["']?(?:https?:|\/)/i.test(css))throw new Error('Offline CSS has an external resource');
const html=`<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover"><meta name="color-scheme" content="light"><title>超级地产大亨 · 离线版</title><style>${css.replace(/<\/style/gi,'<\\/style')}</style></head><body class="antialiased"><div id="root"></div><script>${js.replace(/<\/script/gi,'<\\/script')}</script></body></html>`;
await mkdir(output,{recursive:true});await writeFile(path.join(output,'开始游戏.html'),html);
console.log(JSON.stringify({output:path.join(output,'开始游戏.html'),bytes:Buffer.byteLength(html),assets:Object.keys(assets).length,chunks:outputs.filter(x=>x.type==='chunk').length}));
