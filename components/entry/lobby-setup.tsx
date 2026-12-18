"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import { useRouter } from "next/navigation";
import SetupForm from "@/components/entry/setup-form";
import { EntryBrand, EntryCard } from "@/components/entry/entry-card";
import { hasEnteredLobby } from "@/lib/entry-session";
import { navigatePage } from "@/lib/page-navigation";
import { usePageReady, usePageVisible } from "@/components/page-transition";
import { preloadGame } from "@/lib/game/preload";
import { useGameSessionWatch } from "@/hooks/use-game-session-watch";
import {beginLocalMatch} from "@/lib/game/local-records";
import { createGame } from "@/lib/game/engine";
import { DEFAULT_SETUP, SAVE_KEY, SETTINGS_KEY, readSavedGame, readSetupPreferences, secureRandom, setupFromSave } from "@/lib/game/setup-preferences";
import { primeGameAudio } from "@/lib/game/audio-handoff";

export default function LobbySetup() {
  useGameSessionWatch();
  const router = useRouter();
  const [setup, setSetup] = useState(DEFAULT_SETUP);
  const [hasSave, setHasSave] = useState(false);
  const [ready, setReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [confirmReplace, setConfirmReplace] = useState(false);
  const visible = usePageVisible("/setup");
  usePageReady("/setup", ready);
  const formRef = useRef<HTMLFormElement>(null);
  const leaving = useRef(false);
  useEffect(() => {
    if (!hasEnteredLobby()) { router.replace("/"); return; }
    const restored = readSavedGame();
    const preferences = restored ? setupFromSave(restored) : readSetupPreferences();
    const saved = Boolean(restored && restored.phase !== "finished");
    let live = true;
    queueMicrotask(() => {
      if (!live) return;
      setSetup(preferences); setHasSave(saved); setReady(true);
    });
    return () => { live = false; };
  }, [router]);
  useEffect(() => {
    if (ready && visible && !formRef.current?.contains(document.activeElement)) {
      const title = document.getElementById("setup-title");
      title?.setAttribute("tabindex", "-1");
      title?.focus({preventScroll:true});
    }
  }, [ready, visible]);
  useEffect(() => {
    if (!visible) return;
    router.prefetch("/game");
    // Do not evaluate Three.js while the setup page is fading in.
    if (typeof window.requestIdleCallback === "function") {
      const id = window.requestIdleCallback(() => { void preloadGame(); }, {timeout: 1200});
      return () => window.cancelIdleCallback(id);
    }
    const timer = window.setTimeout(() => { void preloadGame(); }, 200);
    return () => window.clearTimeout(timer);
  }, [visible, router]);
  function play() {
    leaving.current = true; setBusy(true);
    primeGameAudio();
    void preloadGame();
    const started = navigatePage("/game", () => router.push("/game", {scroll: false}), () => {
      leaving.current = false; setBusy(false);
    });
    if (!started) { leaving.current = false; setBusy(false); }
  }
  function startNewGame() {
    if (!ready || leaving.current) return;
    setError("");
    const config = {...setup, humanName:setup.humanName.trim().slice(0,12)||"玩家"};
    try {
      localStorage.setItem(SAVE_KEY, JSON.stringify(createGame(config, secureRandom)));beginLocalMatch();
    } catch { setError("当前浏览器无法保存对局，请允许本网站使用本地存储后重试。"); return; }
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(config)); } catch { /* The game is already saved. */ }
    play();
  }
  function start(event: FormEvent) {
    event.preventDefault();
    if (!ready || leaving.current || confirmReplace) return;
    const saved = readSavedGame();
    if (saved && saved.phase !== "finished") {
      setConfirmReplace(true);
      return;
    }
    startNewGame();
  }

  return <EntryCard labelId="setup-title">
    <EntryBrand kind="setup" title="开始新对局" subtitle="选好棋子，对手由你决定"/>
    <div className="lobby-setup-content">
      <SetupForm standalone setup={setup} setSetup={setSetup} formRef={formRef} busy={busy || !ready}
        onSubmit={start} onResume={ready && hasSave ? () => { if (!leaving.current) play(); } : undefined}
        replaceSave={confirmReplace ? { cancel: () => setConfirmReplace(false), confirm: startNewGame } : undefined}/>
      {error && <p role="alert">{error}</p>}
    </div>
  </EntryCard>;
}
