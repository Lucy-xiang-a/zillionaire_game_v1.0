"use client";

import { useEffect, useRef, useState, type CSSProperties, type FormEvent } from "react";
import { PAWN_COLORS } from "@/lib/game/seats";
import { difficultyLabels } from "@/lib/game/setup-preferences";
import { roomStartBlocker } from "@/lib/multiplayer/rules";
import type { RoomCommand, RoomView } from "@/lib/multiplayer/types";
import { roomInvitation } from "@/lib/multiplayer/invitation";
import { useRoomInvitation } from "@/hooks/use-room-invitation";
import styles from "./friend-room.module.css";

type Seat = RoomView["members"][number];
type Send = (command: Partial<RoomCommand>) => Promise<void>;

function SeatCard({ seat, view, now, disabled, editing, onEdit, send }: {
  seat: Seat; view: RoomView; now: number; disabled: boolean; editing: boolean;
  onEdit: () => void; send: Send;
}) {
  const own = seat.seatId === view.viewerSeatId;
  const computer = seat.epoch === 0;
  const editable = own || (view.isHost && computer);
  const colorName = PAWN_COLORS.find(color => color.value === seat.color)?.label;
  const status = seat.left ? "已退出" : seat.takeover ? "电脑托管" :
    !computer && now - seat.seen >= 60000 ? "离线" : computer || seat.ready ? "已准备" : "待准备";

  function saveName(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const name = String(new FormData(event.currentTarget).get("nickname") ?? "").trim() || "玩家";
    if (name !== seat.name) void send({ type: "name", name });
  }

  const overview = <>
    <span className={styles.seatNameRow}>
      <span className={styles.seatDot} aria-hidden="true" />
      <strong className={styles.seatName} title={seat.name}>{seat.name}</strong>
      {editable && view.status === "waiting" && <span className={styles.editSeat} aria-hidden="true">{editing ? "收起" : "编辑"}</span>}
    </span>
    <span className={styles.seatMeta}>
      <span>{own ? "你" : colorName}</span>
      <span className={(status === "已准备" ? styles.ready : "")}>{status}</span>
    </span>
  </>;

  return (
    <article className={styles.seat}
      style={{ "--seat-color": seat.color } as CSSProperties} aria-label={own ? "你的座位" : seat.name}>
      {editable ? (
        <button type="button" className={styles.seatToggle}
          aria-expanded={editing} aria-label={own ? "编辑你的座位" : "编辑" + seat.name}
          onClick={onEdit} disabled={view.status !== "waiting"}>
          {overview}
        </button>
      ) : <div className={styles.seatOverview}>{overview}</div>}
      {editable && editing && view.status === "waiting" && <div className={styles.seatEditor}>
        {own && <form onSubmit={saveName} className={styles.nicknameForm}>
          <label htmlFor="room-nickname">昵称</label>
          <input id="room-nickname" name="nickname" key={seat.name} defaultValue={seat.name} maxLength={12}
            autoComplete="nickname" disabled={disabled}/>
          <button type="submit" className={styles.secondary} disabled={disabled}>保存昵称</button>
        </form>}
        <div className={styles.colors} role="group" aria-label="棋子颜色">
          {PAWN_COLORS.map(color => (
            <button type="button" key={color.id}
              aria-pressed={seat.color === color.value} aria-label={color.label}
              style={{ "--pawn-color": color.value } as CSSProperties}
              disabled={disabled || view.members.some(member => member.seatId !== seat.seatId && member.color === color.value)}
              onClick={() => void send({ type: "color", color: color.value, seatId: seat.seatId })}>{color.label}</button>
          ))}
        </div>
      </div>}
    </article>
  );
}

export default function FriendRoom({ view, me, now, busy, error, send, onBack, onLeave }: {
  view: RoomView; me: Seat; now: number; busy: boolean; error: string;
  send: Send; onBack: () => void; onLeave: () => void;
}) {
  const [editing, setEditing] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [inviteLink, setInviteLink] = useState("");
  const invite = useRoomInvitation();
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => {
    if (copyTimer.current) clearTimeout(copyTimer.current);
  }, []);

  async function copyInvitation() {
    if (!invite?.origin || (invite.expiresAt !== undefined && performance.now() >= invite.expiresAt)) {
      setInviteLink("");
      setCopied(false);
      return;
    }
    const link = roomInvitation(invite.origin, view.code);
    try {
      await navigator.clipboard.writeText(link);
      setInviteLink("");
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
      setInviteLink(link);
    }
  }

  const waiting = view.status === "waiting";
  const controlsDisabled = busy || !waiting || !view.canControl;
  const blocker = roomStartBlocker(view.members);
  const hint = !waiting ? "此房间已过期，请返回大厅新建。" :
    !view.canControl ? "请先选择「在此设备操作」。" :
    view.isHost ? blocker ?? "所有玩家已准备，可以开始对局。" :
    me.ready ? "已准备，等待房主开始。" : "准备后，房主可以开始对局。";

  return (
    <main className={styles.room} aria-labelledby="friend-room-title">
      <header className={styles.header}>
        <div className={styles.heading}>
          <h1 id="friend-room-title">好友房间</h1>
          <div className={styles.navigation}>
            <button type="button" className={styles.secondary} onClick={onBack}>返回大厅</button>
            <button type="button" className={styles.quiet} onClick={onLeave} disabled={busy}>退出房间</button>
          </div>
        </div>
        <div className={styles.invite}>
          <div className={styles.roomCode}>
            <span>房间码</span>
            <strong>{view.code}</strong>
          </div>
          <div className={styles.inviteActions}>
            <span className={styles.seatCount}>{view.members.length}/4 席</span>
            <button type="button" className={styles.secondary} disabled={!invite?.origin} onClick={() => void copyInvitation()}>
              {copied && invite?.origin ? "已复制" : invite?.origin ? "复制邀请链接" : invite?.mode === "local" ? "请通过一键隧道分享" : "正在生成好友链接"}
            </button>
            <span className={styles.screenReader} role="status">{copied ? "邀请链接已复制" : ""}</span>
          </div>
          {invite?.mode === "tunnel" && !invite.origin && <small role="status">房间码可保留。若一直未就绪，请检查一键隧道窗口。</small>}
          {invite?.origin && inviteLink === roomInvitation(invite.origin, view.code) && <label className={styles.copyFallback}>
            <span>长按或选中链接复制</span>
            <input value={inviteLink} readOnly onFocus={event => event.currentTarget.select()} />
          </label>}
        </div>
        {error && <p className={styles.error} role="alert">{error}</p>}
        {!view.canControl && !me.left && <button type="button" className={styles.secondary}
          onClick={() => void send({ type: "claim" })} disabled={busy}>在此设备操作</button>}
      </header>

      <section className={styles.seats} aria-label="玩家座位">
        {view.members.map(seat => (
          <SeatCard key={seat.seatId} seat={seat} view={view} now={now} disabled={controlsDisabled}
            editing={editing === seat.seatId} send={send}
            onEdit={() => setEditing(previous => previous === seat.seatId ? null : seat.seatId)}/>
        ))}
        {Array.from({ length: 4 - view.members.length }, (_, index) => (
          <div className={styles.emptySeat} key={index}>等待好友</div>
        ))}
      </section>

      {view.isHost && waiting && <details className={styles.hostSettings}>
        <summary>房主设置 <span>电脑与难度</span></summary>
        <div className={styles.hostOptions}>
          <button type="button" className={styles.secondary} disabled={controlsDisabled || view.members.length >= 4}
            onClick={() => void send({ type: "add-ai" })}>添加电脑</button>
          <label className={styles.difficulty}>
            <span>电脑难度</span>
            <select value={view.difficulty} disabled={controlsDisabled}
              onChange={event => void send({ type: "difficulty", difficulty: event.target.value as RoomView["difficulty"] })}>
              {Object.entries(difficultyLabels).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
            </select>
          </label>
          {view.members.filter(seat => seat.epoch === 0).map(seat => (
            <button type="button" key={seat.seatId} className={styles.secondary} disabled={controlsDisabled}
              onClick={() => void send({ type: "remove-ai", seatId: seat.seatId })}>移除{seat.name}</button>
          ))}
        </div>
      </details>}

      <footer className={styles.dock} aria-label="开局操作">
        <div className={styles.dockInner}>
          <p role="status">{busy ? "正在提交…" : hint}</p>
          <div className={styles.actions}>
            <button type="button" disabled={controlsDisabled} className={me.ready ? "setup-secondary" : "setup-primary"}
              onClick={() => void send({ type: "ready", ready: !me.ready })}>{me.ready ? "取消准备" : "我准备好了"}</button>
            {view.isHost && <button type="button" className="setup-primary" disabled={controlsDisabled || !!blocker}
              onClick={() => void send({ type: "start" })}>开始对局</button>}
          </div>
        </div>
      </footer>
    </main>
  );
}
