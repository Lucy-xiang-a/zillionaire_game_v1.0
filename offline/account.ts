import {offlineStorage,persistent} from './storage.ts';
export type AccountInfo={custom:boolean;username:string;authenticated:boolean};
type RequestData={action:'login';username:string;password:string}|{action:'change';username:string;password:string;newPassword:string}|{action:'logout'};
type RecordData={username:string;salt:string;hash:string};
export const REMEMBERED_ACCOUNT='zillionaire:remembered-account';
let authenticated=false;
function record():RecordData|null {
 try {
  const value:unknown=JSON.parse(offlineStorage.getItem('account')??'null');
  if(!value||typeof value!=='object')return null;
  const candidate=value as Partial<RecordData>;
  return typeof candidate.username==='string'&&candidate.username.length>0&&typeof candidate.salt==='string'&&typeof candidate.hash==='string'&&/^[a-f0-9]{64}$/.test(candidate.hash)?candidate as RecordData:null;
 }catch{return null;}
}
async function derive(password:string,salt:string){
 const key=await crypto.subtle.importKey('raw',new TextEncoder().encode(password),'PBKDF2',false,['deriveBits']);
 const bits=await crypto.subtle.deriveBits({name:'PBKDF2',hash:'SHA-256',salt:new TextEncoder().encode(salt),iterations:100000},key,256);
 return Array.from(new Uint8Array(bits),n=>n.toString(16).padStart(2,'0')).join('');
}
export async function gameAccount(data?:RequestData,_signal?:AbortSignal):Promise<AccountInfo>{
 _signal?.throwIfAborted();
 let r=record();
 if(data?.action==='logout')authenticated=false;
 if(data?.action==='login'||data?.action==='change'){
  const valid=r?await derive(data.password,r.salt)===r.hash:data.password==='admin123';
  if(!valid||(data.action==='login'&&data.username!==(r?.username??'admin')))throw new Error('账号或密码不正确。');
  if(data.action==='login')authenticated=true;
  else {
   if(!authenticated)throw new Error('请先登录。');
   if(!persistent)throw new Error('浏览器未允许保存本地资料，暂不能修改账号。');
   if(!data.username.trim()||data.username.length>32)throw new Error('请输入1至32位账号。');
   if(data.newPassword&&(data.newPassword.length<8||data.newPassword.length>128))throw new Error('新密码需要8至128位。');
   const salt=crypto.randomUUID();
   const previous=offlineStorage.getItem('account');
   r={username:data.username.trim(),salt,hash:await derive(data.newPassword||data.password,salt)};
   offlineStorage.setItem('account',JSON.stringify(r));
   if(!persistent){if(previous)offlineStorage.setItem('account',previous);else offlineStorage.removeItem('account');throw new Error('资料未能持久保存，请允许浏览器保存本地数据。');}
  }
 }
 return {custom:!!r,username:r?.username??'admin',authenticated};
}
export function rememberAccount(name:string|null){if(name)offlineStorage.setItem(REMEMBERED_ACCOUNT,name);else offlineStorage.removeItem(REMEMBERED_ACCOUNT);}
