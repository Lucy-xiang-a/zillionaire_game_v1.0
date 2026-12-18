export const BOARD_START_TIMEOUT=8000;
export const BOARD_FRAME_TIMEOUT=5000;
export const GAME_BUILD='2026.11.21-multiplayer';
export type BoardPhase='loading'|'slow'|'ready'|'stalled'|'error'|'context-lost';
export type BoardStage='canvas'|'assets'|'drawing'|'ready'|'failed';
export type BoardDiagnostics={build:string;phase:BoardPhase;stage:BoardStage;attempt:number;elapsedMs:number;error:string;context:string;atlas:string;browser:string;viewport:string;activeFps?:number;slowFramePercent?:number};
export function boardHealthAt(startedAt:number,lastFrameAt:number|null,now:number,visible:boolean):'loading'|'slow'|'ready'|'stalled'{
 if(!visible)return lastFrameAt===null?'loading':'ready';
 if(lastFrameAt===null)return now-startedAt>=BOARD_START_TIMEOUT?'slow':'loading';
 return now-lastFrameAt>=BOARD_FRAME_TIMEOUT?'stalled':'ready';
}
export function boardNeedsFallback(startedAt:number,lastFrameAt:number|null,now:number,visible:boolean){
 const health=boardHealthAt(startedAt,lastFrameAt,now,visible);return health==='slow'||health==='stalled';
}
export function boardTexturePath(path:string,attempt=0){return attempt>0?`${path}?board-attempt=${attempt}`:path;}

export const COMPACT_BOARD_WIDTH = 600;

export function boardPixelRatio(width: number, height: number, deviceRatio: number, lowPower: boolean) {
  if (width > COMPACT_BOARD_WIDTH) {
    return Math.max(1, Math.min(deviceRatio, lowPower ? 1.5 : 2));
  }

  // A small, high-density screen can render sharper than the old fixed cap
  // while keeping the total drawing buffer bounded.
  const pixelBudget = lowPower ? 1_000_000 : 1_600_000;
  const budgetRatio = Math.sqrt(pixelBudget / Math.max(1, width * height));
  return Math.max(1, Math.min(deviceRatio, 2.5, budgetRatio));
}
export const boardPhaseLabels:Record<BoardPhase,string>={loading:'正在加载立体棋盘',slow:'立体棋盘加载较慢',ready:'立体棋盘已就绪',stalled:'正在恢复立体显示',error:'立体棋盘暂不可用','context-lost':'立体画布已中断'};
export const boardStageLabels:Record<BoardStage,string>={canvas:'创建立体画布',assets:'载入地图纹理',drawing:'绘制首帧',ready:'显示正常',failed:'本次启动未完成'};
