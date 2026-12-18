import { GameAudio, normalizeAudioSettings } from "./audio";

export const AUDIO_PREFS_KEY = "zillionaire:audio-settings";
let primed: GameAudio | null = null;
let expiry: ReturnType<typeof setTimeout> | undefined;

// Mobile Safari needs the AudioContext unlocked inside the actual Start tap.
// Keep it silent until the game owns it, including if navigation is interrupted.
export function primeGameAudio() {
  if (primed) return;
  const engine = new GameAudio();
  engine.setActive(false);
  try { engine.configure(normalizeAudioSettings(JSON.parse(localStorage.getItem(AUDIO_PREFS_KEY) ?? "null"))); } catch { /* Use defaults. */ }
  primed = engine;
  void engine.unlock();
  expiry = setTimeout(() => { engine.dispose(); primed = null; }, 30000);
}
export function takeGameAudio() {
  clearTimeout(expiry);
  const engine = primed ?? new GameAudio();
  primed = null;
  return engine;
}
