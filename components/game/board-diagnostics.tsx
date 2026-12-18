"use client";
import {useState} from 'react';
import {boardPhaseLabels,boardStageLabels,GAME_BUILD,type BoardDiagnostics} from '@/lib/game/board-health';
export default function BoardDiagnosticsPanel({diagnostics,syncRttMs}:{diagnostics:BoardDiagnostics|null;syncRttMs?:number}){
 const [message,setMessage]=useState('');
 const report=diagnostics?`游戏版本：${diagnostics.build}\n显示模式：${boardPhaseLabels[diagnostics.phase]}\n加载阶段：${boardStageLabels[diagnostics.stage]}\n首帧：${Math.round(diagnostics.elapsedMs)} ms\n活动帧率：${diagnostics.activeFps === undefined ? '等待掷骰或走棋' : `${diagnostics.activeFps} FPS · 慢帧 ${diagnostics.slowFramePercent}%（超过 20.8 ms）`}\n同步往返：${syncRttMs === undefined ? '暂无数据' : `${syncRttMs} ms`}\n尝试次数：${diagnostics.attempt+1}\n图形环境：${diagnostics.context||'尚未创建'}\n地图纹理：${diagnostics.atlas||'尚未完成'}\n失败原因：${diagnostics.error||'无'}\n屏幕：${diagnostics.viewport}\n浏览器：${diagnostics.browser}`:`游戏版本：${GAME_BUILD}\n等待棋盘启动`;
 const copy=async()=>{try{await navigator.clipboard.writeText(report);setMessage('诊断信息已复制');}catch{setMessage('可长按下方文字复制');}};
 return <details className="board-diagnostics"><summary>棋盘加载诊断</summary><p>遇到显示问题时，可复制这些信息反馈。</p><textarea readOnly value={report} aria-label="棋盘诊断信息"/><button type="button" onClick={copy}>复制诊断信息</button><span role="status">{message}</span></details>;
}
