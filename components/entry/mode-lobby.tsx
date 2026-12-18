"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { Popover } from "@base-ui/react/popover";
import { EntryCard, EntryBrand } from "./entry-card";
import { usePageReady, usePageVisible } from "../page-transition";
import { navigatePage } from "@/lib/page-navigation";
import { onlineRequest } from "@/lib/multiplayer/client";
import { stageJoin } from "@/lib/multiplayer/join-handoff";
import type { RoomView } from "@/lib/multiplayer/types";
import { readSavedGame, SAVE_KEY } from "@/lib/game/setup-preferences";
import { preloadGame } from "@/lib/game/preload";
import { primeGameAudio } from "@/lib/game/audio-handoff";
import styles from "./mode-lobby.module.css";

function ModePopup({ title, children, busy }: { title: string; children: ReactNode; busy?: boolean }) {
  const titleRef = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    titleRef.current?.focus({ preventScroll: true });
  }, [title]);

  return (
    <Popover.Portal>
      <Popover.Backdrop className={styles.backdrop} />
      <Popover.Positioner className={styles.positioner} side="bottom" sideOffset={10} collisionPadding={12} positionMethod="fixed">
        <Popover.Popup className={styles.popup} initialFocus={titleRef} aria-busy={busy || undefined}>
          <header className={styles.popupHeader}>
            <Popover.Title ref={titleRef} tabIndex={-1}>{title}</Popover.Title>
            <Popover.Close type="button" className={styles.close} disabled={busy} aria-label="关闭弹窗">×</Popover.Close>
          </header>
          <div key={title} className={styles.popupBody}>{children}</div>
        </Popover.Popup>
      </Popover.Positioner>
    </Popover.Portal>
  );
}

const normalizeCode = (value: string) => value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
const playerName = "玩家";
const onlinePath = (roomId: string) => "/online?room=" + encodeURIComponent(roomId);

export default function ModeLobby() {
  const router = useRouter();
  const visible = usePageVisible("/modes");
  const [hasSave, setHasSave] = useState<boolean | null>(null);
  const [room, setRoom] = useState<string | null>(null);
  const [multiOpen, setMultiOpen] = useState(false);
  const [showJoin, setShowJoin] = useState(false);
  const [code, setCode] = useState("");
  const [error, setError] = useState("");
  const [busy, setBusy] = useState<"create" | "join" | null>(null);
  const pending = useRef(false);
  usePageReady("/modes", hasSave !== null);

  useEffect(() => {
    function refreshSave() {
      const saved = readSavedGame();
      setHasSave(Boolean(saved && saved.phase !== "finished"));
    }
    function onStorage(event: StorageEvent) {
      if (event.key === SAVE_KEY || event.key === null) refreshSave();
    }
    refreshSave();
    window.addEventListener("storage", onStorage);
    return () => window.removeEventListener("storage", onStorage);
  }, [visible]);

  useEffect(() => {
    if (!visible) return;
    let live = true;
    try {
      const invite = normalizeCode(sessionStorage.getItem("zillionaire:invite") ?? "");
      if (invite) {
        void preloadGame();
        queueMicrotask(() => {
          if (!live) return;
          try { sessionStorage.removeItem("zillionaire:invite"); } catch { /* The room code is already available. */ }
          setCode(invite);
          setError("");
          setShowJoin(true);
          setMultiOpen(true);
        });
      }
    } catch { /* A room code can still be entered manually. */ }

    void onlineRequest<{ roomId: string | null; scope: string }>({ op: "active" }).then(result => {
      if (!live) return;
      setRoom(result.roomId);
      if (result.scope) {
        try { localStorage.setItem("zillionaire:stats-scope", result.scope); } catch { /* Optional local stats scope. */ }
      }
    }).catch(() => { /* Creating and joining have their own connection feedback. */ });
    return () => { live = false; };
  }, [visible]);

  function go(path: string) {
    return navigatePage(path.split("?")[0], () => router.push(path, { scroll: false }));
  }

  function resume() {
    const saved = readSavedGame();
    if (!saved || saved.phase === "finished") {
      setHasSave(false);
      go("/setup");
      return;
    }
    primeGameAudio();
    void preloadGame();
    go("/game");
  }

  async function enter(op: "create" | "join") {
    if (pending.current || (op === "join" && code.length !== 8)) return;
    pending.current = true;
    setBusy(op);
    setError("");
    void preloadGame();
    try {
      const sentAt = performance.now();
      const result = await onlineRequest<{ roomId: string } | RoomView>({ op, name: playerName, code });
      const roomId = "roomId" in result ? result.roomId : result.id;
      if (!roomId) throw new Error("未能进入房间，请重试。");
      if ("viewerSeatId" in result) stageJoin(result, sentAt);
      setRoom(roomId);
      if (go(onlinePath(roomId))) setMultiOpen(false);
    } catch (cause) {
      setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "连接失败，请检查网络后重试。");
    } finally {
      pending.current = false;
      setBusy(null);
    }
  }

  function updateCode(value: string) {
    setCode(normalizeCode(value));
    setError("");
  }

  function submitJoin(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    void enter("join");
  }

  return (
    <EntryCard labelId="setup-title">
      <EntryBrand kind="setup" title="选择游戏模式" subtitle="独自经营，或邀请好友同桌竞技" />
      <div className={styles.choices}>
        {hasSave ? (
          <Popover.Root modal>
            <Popover.Trigger className={"setup-primary " + styles.modeButton}>单人模式</Popover.Trigger>
            <ModePopup title="单人模式">
              <Popover.Close type="button" className={"setup-primary " + styles.option} onClick={resume}>继续上次对局</Popover.Close>
              <Popover.Close type="button" className={"setup-secondary " + styles.option} onClick={() => go("/setup")}>新开一局</Popover.Close>
            </ModePopup>
          </Popover.Root>
        ) : <button type="button" className={"setup-primary " + styles.modeButton}
          disabled={hasSave === null} onClick={() => go("/setup")}>单人模式</button>}

        <Popover.Root modal open={multiOpen} triggerId="multiplayer-mode" onOpenChange={(open, details) => {
          if (!open && pending.current) { details.cancel(); return; }
          if (open) { void preloadGame(); setShowJoin(false); setError(""); }
          setMultiOpen(open);
        }}>
          <Popover.Trigger id="multiplayer-mode" className={"setup-primary " + styles.modeButton}>多人模式</Popover.Trigger>
          <ModePopup title={showJoin ? "加入房间" : "多人模式"} busy={!!busy}>
            {showJoin ? (
              <form className={styles.joinForm} onSubmit={submitJoin}>
                <label htmlFor="join-room-code">房间码</label>
                <input id="join-room-code" value={code} placeholder="输入 8 位房间码"
                  autoComplete="off" autoCapitalize="characters" spellCheck={false} inputMode="text"
                  disabled={!!busy} aria-invalid={!!error} aria-describedby={error ? "join-room-error" : undefined}
                  onChange={event => updateCode(event.target.value)}
                  onPaste={event => {
                    event.preventDefault();
                    updateCode(event.clipboardData.getData("text"));
                  }}/>
                <p id="join-room-error" className={styles.joinError} role="alert">{error}</p>
                <div className={styles.joinActions}>
                  <button type="button" className="setup-secondary" disabled={!!busy}
                    onClick={() => { setError(""); setShowJoin(false); }}>返回</button>
                  <button type="submit" className="setup-primary" disabled={!!busy || code.length !== 8}>
                    {busy === "join" ? "正在加入…" : "加入房间"}
                  </button>
                </div>
              </form>
            ) : <>
              <button type="button" className={"setup-primary " + styles.option}
                disabled={!!busy} onClick={() => void enter("create")}>{busy === "create" ? "正在创建…" : "创建房间"}</button>
              <button type="button" className={"setup-secondary " + styles.option}
                disabled={!!busy} onClick={() => { setError(""); setShowJoin(true); }}>加入房间</button>
              {error && <p className={styles.error} role="alert">{error}</p>}
            </>}
          </ModePopup>
        </Popover.Root>

        {room && <button type="button" className={"setup-secondary " + styles.secondary}
          onClick={() => { void preloadGame(); go(onlinePath(room)); }}>返回联机房间</button>}
        <button type="button" className={"setup-secondary " + styles.secondary}
          onClick={() => go("/records")}>我的战绩与好友榜</button>
      </div>
    </EntryCard>
  );
}
