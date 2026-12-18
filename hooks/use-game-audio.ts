"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { DEFAULT_AUDIO_SETTINGS, GameAudio, gameSoundChanges, normalizeAudioSettings, type AudioSettings } from "@/lib/game/audio";
import type { GameState } from "@/lib/game/engine";
import type { DiceMode } from "@/lib/game/motion";

import { AUDIO_PREFS_KEY as SETTINGS_KEY, takeGameAudio } from "@/lib/game/audio-handoff";
export function useGameAudio({ game, diceMode, diceCueId, animatedPosition, speed, active }: {
  game: GameState; diceMode: DiceMode; diceCueId?: string; animatedPosition: number | null; speed: 1 | 2; active: boolean;
}) {
  const [settings, setSettings] = useState<AudioSettings>({ ...DEFAULT_AUDIO_SETTINGS });
  const [loaded, setLoaded] = useState(false);
  const audio = useRef<GameAudio | null>(null);
  const previousGame = useRef(game), previousMode = useRef(diceMode);
  const cues = useRef<{ id: string; rolled: boolean; revealed: boolean } | null>(null);
  useEffect(() => {
    const engine = takeGameAudio(); audio.current = engine;
    let cancelled = false;
    let saved = { ...DEFAULT_AUDIO_SETTINGS };
    try { saved = normalizeAudioSettings(JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null")); } catch { /* Quiet defaults. */ }
    engine.configure(saved);
    queueMicrotask(() => { if (!cancelled) { setSettings(saved); setLoaded(true); } });
    const unlock = () => { if (document.visibilityState !== "hidden") void engine.unlock(); };
    const visibility = () => { if (document.visibilityState === "hidden") engine.suspend(); else void engine.resume(); };
    document.addEventListener("pointerdown", unlock, { capture: true, passive: true });
    document.addEventListener("keydown", unlock, { capture: true });
    document.addEventListener("visibilitychange", visibility);
    return () => {
      cancelled = true;
      document.removeEventListener("pointerdown", unlock, true); document.removeEventListener("keydown", unlock, true);
      document.removeEventListener("visibilitychange", visibility); engine.dispose(); audio.current = null;
    };
  }, []);
  useEffect(() => {
    if (!loaded) return;
    audio.current?.configure(settings);
    try { localStorage.setItem(SETTINGS_KEY, JSON.stringify(settings)); } catch { /* Gameplay remains available. */ }
  }, [settings, loaded]);
  useEffect(() => { audio.current?.setActive(active); }, [active]);
  useEffect(() => {
    if (active) gameSoundChanges(previousGame.current, game).forEach(sound => audio.current?.play(sound));
    previousGame.current = game;
  }, [game, active]);
  useEffect(() => {
    if (diceCueId) {
      if (cues.current?.id !== diceCueId) cues.current = { id: diceCueId, rolled: false, revealed: false };
      const cue = cues.current;
      if (diceMode === 'rolling' && !cue.rolled) {
        cue.rolled = true;
        if (active && !document.hidden) audio.current?.play('roll', speed);
      } else if (diceMode === 'result' && !cue.revealed) {
        cue.revealed = true;
        if (cue.rolled && active && !document.hidden) audio.current?.play('result', speed);
      }
      previousMode.current = diceMode;
      return;
    }
    if (active && diceMode !== previousMode.current && (diceMode === "rolling" || diceMode === "result")) audio.current?.play(diceMode === "rolling" ? "roll" : "result", speed);
    previousMode.current = diceMode;
  }, [diceMode, diceCueId, active, speed]);
  useEffect(() => {
    if (!active || game.phase !== "moving" || animatedPosition === null) return;
    const timer = window.setTimeout(() => audio.current?.play("hop"), (speed === 1 ? 560 : 280) * .9);
    return () => window.clearTimeout(timer);
  }, [animatedPosition, speed, active, game.phase]);
  const updateSettings = useCallback((patch: Partial<Omit<AudioSettings, "version">>) => {
    setSettings(current => normalizeAudioSettings({ ...current, ...patch }));
  }, []);
  const toggleMute = () => {
    const next = { ...settings, muted: !settings.muted };
    audio.current?.configure(next);
    if (!next.muted) void audio.current?.unlock();
    setSettings(next);
  };
  return { settings, updateSettings, toggleMute };
}
export type GameAudioControls = ReturnType<typeof useGameAudio>;
