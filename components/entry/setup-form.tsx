"use client";
import {PAWN_COLORS} from "@/lib/game/seats";
import type { FormEvent, RefObject } from "react";
import type { AIDifficulty } from "@/lib/game/engine";
import { difficultyLabels, type SetupState } from "@/lib/game/setup-preferences";
type Props = {
  setup:SetupState;
  setSetup:(setup:SetupState)=>void;
  onSubmit:(event:FormEvent)=>void;
  onResume?:()=>void;
  formRef?:RefObject<HTMLFormElement|null>;
  standalone?:boolean;
  busy?:boolean;
  replaceSave?: { cancel: () => void; confirm: () => void };
};
export default function SetupForm({setup,setSetup,onSubmit,onResume,formRef,standalone,busy,replaceSave}:Props) {
  return (
<form
  ref={formRef}
  className="setup-card"
  role={standalone ? undefined : "dialog"}
  aria-modal={standalone ? undefined : true}
  aria-labelledby="setup-title"
  onSubmit={onSubmit}
>
  {!standalone && <>
  <span className="setup-mark" aria-hidden="true">财</span>
  <p className="setup-kicker">单人桌游</p>
  <h2 id="setup-title">开始一局新游戏</h2>
  <p className="setup-copy">选择喜欢的棋子颜色，电脑会自动完成其余玩家的回合。</p>
  </>}

  <label className="setup-field">
    <span>你的名字</span>
    <input
      maxLength={12}
      value={setup.humanName}
      onChange={(event) => setSetup({ ...setup, humanName: event.target.value })}
    />
  </label>

  <fieldset><legend>棋子颜色</legend><div className="pawn-picker">{PAWN_COLORS.map(c=><button type="button" key={c.id} aria-pressed={(setup.color??"red")===c.id} style={{background:c.value}} onClick={()=>setSetup({...setup,color:c.id})}>{c.label}</button>)}</div></fieldset>
  <fieldset>
    <legend>电脑数量</legend>
    <div className="option-row">
      {[1, 2, 3].map((count) => (
        <button
          type="button"
          aria-pressed={setup.opponentCount === count} className={setup.opponentCount === count ? "is-selected" : ""}
          key={count}
          onClick={() => setSetup({ ...setup, opponentCount: count })}
        >
          {count} 位
        </button>
      ))}
    </div>
  </fieldset>

  <fieldset>
    <legend>AI 难度</legend>
    <div className="option-row difficulty-options">
      {(Object.keys(difficultyLabels) as AIDifficulty[]).map((difficulty) => (
        <button
          type="button"
          aria-pressed={setup.aiDifficulty === difficulty} className={setup.aiDifficulty === difficulty ? "is-selected" : ""}
          key={difficulty}
          onClick={() => setSetup({ ...setup, aiDifficulty: difficulty })}
        >
          {difficultyLabels[difficulty]}
        </button>
      ))}
    </div>
  </fieldset>

  {replaceSave ? <div className="setup-replace-save">
    <p id="replace-save-description" role="status">开新局会覆盖未完成的存档。确定开始吗？</p>
    <div className="setup-actions">
      <button type="button" className="setup-secondary" onClick={replaceSave.cancel} disabled={busy} autoFocus>取消</button>
      <button type="button" className="setup-primary" onClick={replaceSave.confirm}
        aria-describedby="replace-save-description" disabled={busy}>{busy ? "正在进入…" : "确认开局"}</button>
    </div>
  </div> : <div className="setup-actions">
    {onResume && (
      <button type="button" className="setup-secondary" onClick={onResume} disabled={busy}>
        {standalone ? "继续上次对局" : "返回对局"}
      </button>
    )}
    <button type="submit" disabled={busy} className="setup-primary">{busy ? "正在进入…" : "开始游戏"}</button>
  </div>}
</form>
  );
}
