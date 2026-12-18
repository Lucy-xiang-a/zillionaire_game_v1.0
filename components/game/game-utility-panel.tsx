"use client";

import { useRef, type ReactNode } from "react";
import { House, Music2, ScrollText, Settings2, SlidersHorizontal, Volume2, X, ChevronRight } from "lucide-react";
import { useModalFocus } from "@/hooks/use-modal-focus";
import type { GameAudioControls } from "@/hooks/use-game-audio";
import type { GameState } from "@/lib/game/engine";
import { useDrawerDismiss } from "@/hooks/use-drawer-dismiss";
import AccountSettings from "./account-settings";
import { UserRound } from "lucide-react";

export type UtilityPanel = "menu" | "logs" | "sound" | "settings" | "account";
const titles = { menu: "游戏菜单", logs: "本局记录", sound: "声音设置", settings: "对局设置", account: "账号设置" };
type Props = {
  panel: UtilityPanel; onPanelChange: (panel: UtilityPanel) => void; onClose: () => void;
  game: GameState; audio: GameAudioControls; lowPower: boolean; onLowPowerChange: (value: boolean) => void;
  onNewGame: () => void; diagnostics: ReactNode; difficulty: string;
};
export default function GameUtilityPanel({ panel, onPanelChange, onClose, game, audio, lowPower, onLowPowerChange, onNewGame, diagnostics, difficulty }: Props) {
  const ref = useRef<HTMLElement>(null);
  const drawer = useDrawerDismiss(onClose, !game.event);
  useModalFocus(ref, !game.event, onClose);
  const settings = audio.settings;
  if (game.event) return null;
  return <div className="utility-overlay">
    <button className="modal-scrim" aria-label="关闭游戏面板" onClick={onClose}/>
    <section ref={ref} className={`utility-panel sheet-draggable ${drawer.dragging?'is-dragging':''}`} style={drawer.style} role="dialog" aria-modal="true" aria-labelledby="utility-title" tabIndex={-1}>
      <div className="sheet-drag-handle" aria-hidden="true" {...drawer.handleProps}><span/></div>
      <header className="modal-heading"><div><span>让每一回合，都刚刚好</span><h2 id="utility-title">{titles[panel]}</h2></div><button onClick={onClose} aria-label="关闭面板"><X size={21}/></button></header>
      {panel === "menu" ? <div className="utility-menu">
        <button onClick={()=>onPanelChange("logs")}><ScrollText/><span>本局记录<small>查看刚刚发生的事</small></span><ChevronRight/></button>
        <button onClick={()=>onPanelChange("sound")}><SlidersHorizontal/><span>声音设置<small>音乐、音效与静音</small></span><ChevronRight/></button>
        <button onClick={()=>onPanelChange("settings")}><Settings2/><span>对局设置<small>对局信息与显示选项</small></span><ChevronRight/></button>
        <button onClick={()=>onPanelChange("account")}><UserRound/><span>账号设置<small>修改账号、密码或退出登录</small></span><ChevronRight/></button>
        <button onClick={onNewGame}><House/><span>新对局<small>设置玩家与电脑难度</small></span><ChevronRight/></button>
      </div> : <>
        <nav className="utility-tabs" aria-label="切换工具">{(["logs","sound","settings","account"] as const).map(tab=><button key={tab} aria-pressed={panel===tab} onClick={()=>onPanelChange(tab)}>{titles[tab]}</button>)}</nav>
        {panel === "account" && <AccountSettings/>}
        {panel === "logs" && <><p className="utility-description">共 {game.logs.length} 条 · 最新记录在上方</p><ol className="game-log-list">{game.logs.map((entry,index)=><li key={`${index}-${entry}`}><span>{String(game.logs.length-index).padStart(2,"0")}</span><p>{entry}</p></li>)}</ol></>}
        {panel === "sound" && <div className="sound-settings">
          <div className="setting-row"><div><strong>总声音</strong><p>一键控制音乐和音效</p></div><button className="setting-switch" role="switch" aria-label="总声音" aria-checked={!settings.muted} onClick={audio.toggleMute}><span/></button></div>
          <section className="sound-channel"><div className="setting-row"><div><strong><Music2 size={17}/>背景音乐</strong><p>街角好买卖 · 轻快钢琴摇摆曲</p></div><button className="setting-switch" role="switch" aria-label="背景音乐" aria-checked={settings.musicEnabled} onClick={()=>audio.updateSettings({musicEnabled:!settings.musicEnabled})}><span/></button></div><label className="audio-volume"><span>音乐音量 <b>{Math.round(settings.musicVolume*100)}%</b></span><input type="range" min="0" max="100" value={Math.round(settings.musicVolume*100)} onChange={event=>audio.updateSettings({musicVolume:Number(event.target.value)/100})} aria-label="音乐音量"/></label></section>
          <section className="sound-channel"><div className="setting-row"><div><strong><Volume2 size={17}/>游戏音效</strong><p>骰子、跳跃、买地与升级</p></div><button className="setting-switch" role="switch" aria-label="游戏音效" aria-checked={settings.sfxEnabled} onClick={()=>audio.updateSettings({sfxEnabled:!settings.sfxEnabled})}><span/></button></div><label className="audio-volume"><span>音效音量 <b>{Math.round(settings.sfxVolume*100)}%</b></span><input type="range" min="0" max="100" value={Math.round(settings.sfxVolume*100)} onChange={event=>audio.updateSettings({sfxVolume:Number(event.target.value)/100})} aria-label="音效音量"/></label></section>
          <p className="utility-description">声音设置会自动保存。切换到后台时暂停播放。 <a href="/audio/piano-credits.txt" target="_blank" rel="noopener noreferrer">钢琴音源署名</a></p>
        </div>}
        {panel === "settings" && <div className="match-settings"><div className="match-summary"><span>当前对局</span><strong>1 位真人 + {game.players.length-1} 位电脑</strong><p>{difficulty}难度 · 本地自动存档</p></div><div className="setting-row"><div><strong>低性能模式</strong><p>减少阴影和特效，适合手机</p></div><button className="setting-switch" role="switch" aria-label="低性能模式" aria-checked={lowPower} onClick={()=>onLowPowerChange(!lowPower)}><span/></button></div><button className="primary-button" onClick={onNewGame}><House size={18}/>开始新对局</button>{diagnostics}</div>}
      </>}
    </section>
  </div>;
}
