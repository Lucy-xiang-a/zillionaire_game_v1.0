"use client";
import { useEffect, useState } from "react";
import { nextPlaybackBoundary, onlineDiceMode, onlinePawnStep, type RollPlayback } from "@/lib/multiplayer/timing";
import type { DiceMode } from "@/lib/game/motion";

type Sample = { playback: RollPlayback; mode: DiceMode; position: number | null };

// The WebGL scene samples every frame. React only needs phase and tile boundary
// updates for the turn panel and sound cues.
export function useOnlineMotion(playback: RollPlayback | undefined, phase: string) {
  const [sample, setSample] = useState<Sample | null>(null);
  useEffect(() => {
    if (!playback) return;
    let timer: ReturnType<typeof setTimeout>;
    const tick = () => {
      const now = performance.now();
      setSample({ playback, mode: onlineDiceMode(playback, now), position: onlinePawnStep(playback, now).target });
      const next = nextPlaybackBoundary(playback, now);
      if (next !== null) timer = setTimeout(tick, Math.max(1, next - performance.now()));
    };
    timer = setTimeout(tick, 0);
    const visible = () => {
      clearTimeout(timer);
      if (!document.hidden) tick();
    };
    document.addEventListener('visibilitychange', visible);
    return () => {
      clearTimeout(timer);
      document.removeEventListener('visibilitychange', visible);
    };
  }, [playback]);
  if (sample && playback === sample.playback) return sample;
  if (playback) return {
    mode: onlineDiceMode(playback, playback.receivedAt),
    position: onlinePawnStep(playback, playback.receivedAt).target,
  };
  return { mode: phase === "roll" ? "presented" : "idle", position: null } as const;
}
