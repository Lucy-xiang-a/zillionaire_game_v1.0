import {createRoot} from 'react-dom/client';
import {useEffect,useState} from 'react';
import LoginScreen from '../components/entry/login-screen';
import LobbySetup from '../components/entry/lobby-setup';
import GameScreen from '../components/game/game-screen';
import {enterLobby} from '../lib/entry-session';
import PageTransition,{usePageReady} from './transition';
import {usePathname,useRouter} from './router';
import {navigatePage} from './navigation';
import {localRecords} from '../lib/game/local-records';
import {persistent} from './storage';
import '../app/globals.css';
import '../app/(lobby)/lobby.css';
function Login(){const router=useRouter();usePageReady('/',true);return <LoginScreen offlineDemo={{account:"admin",password:"admin123"}} onEnter={failure=>{enterLobby();if(!navigatePage('/modes',()=>router.push('/modes'),failure))failure();}}/>;}
function OfflineRecords(){const router=useRouter();usePageReady('/records',true);const rows=localRecords();return <main className="online-room"><button onClick={()=>router.push('/modes')}>返回大厅</button><h1>单人战绩 · 本机</h1><p>{rows.length} 场 · {rows.filter(r=>r.won).length} 胜</p>{rows.slice(0,10).map(r=><p key={r.id}>{new Date(r.ended).toLocaleString()} · {r.won?'获胜':'结束'}</p>)}</main>;}
function OfflineModes(){const router=useRouter();usePageReady('/modes',true);return <main className="online-room"><h1>选择游戏模式</h1><div className="mode-actions"><button onClick={()=>router.push('/setup')}>单人模式 · 开始 / 继续</button><button onClick={()=>router.push('/records')}>本机战绩</button><button onClick={()=>alert('离线版仅支持单人。多人联机请访问在线站点。')}>多人联机 · 需联网</button></div></main>;}
function App(){
 const path=usePathname(),[canSave,setCanSave]=useState(persistent);
 useEffect(()=>{const failed=()=>setCanSave(false);window.addEventListener('offline-storage-failed',failed);return()=>window.removeEventListener('offline-storage-failed',failed);},[]);
 return <><PageTransition>{path==='/game'?<GameScreen/>:<div className="lobby-stage">{path==='/records'?<OfflineRecords/>:path==='/modes'?<OfflineModes/>:path==='/setup'?<LobbySetup/>:<Login/>}</div>}</PageTransition>{!canSave&&<div role="status" style={{position:'fixed',zIndex:200,bottom:8,left:8,right:8,padding:12,background:'#fff0da',borderRadius:12,color:'#835123',fontSize:13}}>当前浏览器未允许本地保存：本次仍可游玩，关闭后无法自动恢复。</div>}</>;
}
createRoot(document.getElementById('root')!).render(<App/>);
