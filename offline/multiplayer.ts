export function deviceId(){return 'offline';}
export async function onlineRequest<T>(payload:Record<string,unknown>):Promise<T>{if(payload.op==='active')return {roomId:null} as T;throw Error('多人联机需访问在线站点；离线版仅支持单人。');}
