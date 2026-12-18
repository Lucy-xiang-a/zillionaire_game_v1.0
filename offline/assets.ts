/** The file build must never fall back to a network or relative file request. */
export function resolveOfflineAsset(assets:Record<string,string>,url:string):string {
 if(url.startsWith('data:')||url.startsWith('blob:'))return url;
 const embedded=assets[url.split('?')[0]];
 if(!embedded)throw new Error(`离线素材未嵌入：${url}`);
 return embedded;
}
