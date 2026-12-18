import type { GameState } from "./engine.ts";

export type GameSound = "roll" | "result" | "hop" | "purchase" | "upgrade" | "card" | "cash" | "payment" | "mortgage" | "redeem";
export type AudioSettings = {
  version: 2; muted: boolean; musicEnabled: boolean; sfxEnabled: boolean; musicVolume: number; sfxVolume: number;
};
export const DEFAULT_AUDIO_SETTINGS: AudioSettings = {
  version: 2, muted: false, musicEnabled: true, sfxEnabled: true, musicVolume: .12, sfxVolume: .28,
};
const volume = (value: unknown, fallback: number) => typeof value === "number" && Number.isFinite(value) ? Math.max(0, Math.min(1, value)) : fallback;
export function normalizeAudioSettings(value: unknown): AudioSettings {
  if (!value || typeof value !== "object") return { ...DEFAULT_AUDIO_SETTINGS };
  const stored = value as Partial<AudioSettings> & { enabled?: boolean; volume?: number };
  return {
    version: 2,
    muted: typeof stored.muted === "boolean" ? stored.muted : stored.enabled === false,
    musicEnabled: typeof stored.musicEnabled === "boolean" ? stored.musicEnabled : true,
    sfxEnabled: typeof stored.sfxEnabled === "boolean" ? stored.sfxEnabled : true,
    musicVolume: volume(stored.musicVolume, .12),
    sfxVolume: volume(stored.sfxVolume, volume(stored.volume, .28)),
  };
}

/** One principal cue per successful action; amounts and free upgrades use the real ledger. */
export function gameSoundChanges(previous: GameState, next: GameState): GameSound[] {
  const sounds = new Set<GameSound>();
  for (const [id, holding] of Object.entries(next.holdings)) {
    const before = previous.holdings[id];
    if (!before || before.ownerId !== holding.ownerId) sounds.add("purchase");
    else if (holding.level > before.level) sounds.add("upgrade");
    else if (!before.mortgaged && holding.mortgaged) sounds.add("mortgage");
    else if (before.mortgaged && !holding.mortgaged) sounds.add("redeem");
  }
  if (next.event?.cardId && next.event.cardId !== previous.event?.cardId) sounds.add("card");
  for (const cue of ["card", "upgrade", "purchase", "mortgage", "redeem"] as const) if (sounds.has(cue)) return [cue];
  const transactions = next.cashTransactions.filter(entry => entry.id > previous.cashSequence);
  if (transactions.some(entry => entry.delta < 0)) return ["payment"];
  if (transactions.some(entry => entry.delta > 0)) return ["cash"];
  return [];
}

export const MUSIC_BPM = 112;
export const MUSIC_BARS = 32;
export const MUSIC_DURATION = MUSIC_BARS * 4 * 60 / MUSIC_BPM;
export const MUSIC_ASSET = "/audio/market-stroll.m4a";

type AudioWindow = Window & { webkitAudioContext?: typeof AudioContext };

async function decodeMusic(context: AudioContext): Promise<AudioBuffer | null> {
  try {
    const request = window.fetch.bind(window);
    const response = await request(MUSIC_ASSET, {
      credentials: "same-origin",
      cache: "force-cache",
    });
    if (!response.ok) return null;
    return await context.decodeAudioData(await response.arrayBuffer());
  } catch {
    return null;
  }
}

export class GameAudio {
  private context: AudioContext | null = null;
  private master: GainNode | null = null;
  private musicBus: GainNode | null = null;
  private sfxBus: GainNode | null = null;
  private settings = { ...DEFAULT_AUDIO_SETTINGS };
  private active = true;
  private unlocked = false;
  private disposed = false;
  private musicBuffer: Promise<AudioBuffer | null> | null = null;
  private music: AudioBufferSourceNode | null = null;
  private musicOffset = 0;
  private musicStartedAt = 0;
  private lastPlay = new Map<GameSound, number>();
  private voices = new Set<OscillatorNode>();

  configure(settings: AudioSettings | boolean, legacyVolume = .28) {
    this.settings = typeof settings === "boolean" ? { ...this.settings, muted: !settings, sfxVolume: volume(legacyVolume, .28) } : normalizeAudioSettings(settings);
    const context = this.context, s = this.settings;
    if (context) {
      this.master?.gain.setTargetAtTime(s.muted ? 0 : 1, context.currentTime, .02);
      this.musicBus?.gain.setTargetAtTime(s.musicEnabled ? s.musicVolume : 0, context.currentTime, .08);
      this.sfxBus?.gain.setTargetAtTime(s.sfxEnabled ? s.sfxVolume : 0, context.currentTime, .02);
    }
    if (s.muted || !s.sfxEnabled || s.sfxVolume === 0) this.stopVoices();
    if (s.muted || !s.musicEnabled || s.musicVolume === 0) this.stopMusic();
    else void this.startMusic();
  }
  setActive(active: boolean) {
    this.active = active;
    if (!active) { this.stopMusic(); this.stopVoices(); }
    else void this.startMusic();
  }
  async unlock() {
    if (this.disposed || this.settings.muted || typeof window === "undefined") return;
    try {
      if (!this.context) {
        const Context = window.AudioContext ?? (window as AudioWindow).webkitAudioContext;
        if (!Context) return;
        this.context = new Context({ latencyHint: "interactive" });
        this.master = this.context.createGain();
        this.musicBus = this.context.createGain(); this.sfxBus = this.context.createGain();
        this.musicBus.connect(this.master); this.sfxBus.connect(this.master); this.master.connect(this.context.destination);
        this.configure(this.settings);
      }
      this.unlocked = true;
      await this.context.resume();
      if (!this.disposed) void this.startMusic();
    } catch { /* A later user gesture can retry browser autoplay restrictions. */ }
  }
  async resume() {
    if (!this.unlocked || this.disposed || this.settings.muted || !this.active) return;
    try { await this.context?.resume(); void this.startMusic(); } catch { /* Retry on next gesture. */ }
  }
  private async startMusic() {
    const context = this.context, s = this.settings;
    if (!context || context.state !== "running" || !this.active || this.disposed || s.muted || !s.musicEnabled || !s.musicVolume || this.music) return;
    this.musicBuffer ??= decodeMusic(context);
    const buffer = await this.musicBuffer;
    if (!buffer || this.music || this.disposed || !this.active || this.context !== context || context.state !== "running" || this.settings.muted || !this.settings.musicEnabled || !this.settings.musicVolume) return;
    const source = context.createBufferSource(); source.buffer = buffer; source.loop = true;
    source.connect(this.musicBus!); this.music = source;
    this.musicStartedAt = context.currentTime;
    source.start(0, this.musicOffset % buffer.duration);
  }
  private stopMusic() {
    if (!this.music) return;
    this.musicOffset = (this.musicOffset + (this.context?.currentTime ?? 0) - this.musicStartedAt) % MUSIC_DURATION;
    this.music.stop(); this.music.disconnect(); this.music = null;
  }
  private stopVoices() {
    for (const voice of this.voices) { try { voice.stop(); } catch { /* Already ended. */ } }
    this.voices.clear();
  }
  suspend() { this.stopVoices(); void this.context?.suspend().catch(() => {}); }
  dispose() {
    this.disposed = true; this.stopMusic(); this.stopVoices();
    void this.context?.close().catch(() => {}); this.context = null;
  }
  play(sound: GameSound, speed: 1 | 2 = 1) {
    const context = this.context, s = this.settings;
    if (!this.active || s.muted || !s.sfxEnabled || !s.sfxVolume || !context || !this.sfxBus || context.state !== "running") return;
    const now = context.currentTime;
    if (now - (this.lastPlay.get(sound) ?? -10) < (sound === "hop" ? .12 : .16)) return;
    this.lastPlay.set(sound, now);
    const tone = (frequency: number, delay: number, duration: number, strength = .13, end = frequency, type: OscillatorType = "sine") => {
      if (this.voices.size >= 24) return;
      const oscillator = context.createOscillator(), envelope = context.createGain(), start = now + delay;
      oscillator.type = type; oscillator.frequency.setValueAtTime(frequency, start);
      oscillator.frequency.exponentialRampToValueAtTime(end, start + duration);
      envelope.gain.setValueAtTime(.0001, start);
      envelope.gain.exponentialRampToValueAtTime(strength, start + .006);
      envelope.gain.exponentialRampToValueAtTime(.0001, start + duration);
      oscillator.connect(envelope); envelope.connect(this.sfxBus!); this.voices.add(oscillator);
      oscillator.onended = () => { this.voices.delete(oscillator); oscillator.disconnect(); envelope.disconnect(); };
      oscillator.start(start); oscillator.stop(start + duration + .02);
    };
    if (sound === "hop") { tone(360, 0, .09, .13, 180); tone(690, .025, .07, .035, 450); }
    if (sound === "roll") [0, .055, .13, .23, .36, .51, .68, .83].forEach((delay, i) => tone(430 + i % 3 * 95, delay / speed, .045, .10 - i * .006, 120, "triangle"));
    if (sound === "result") { tone(660, 0, .13, .10); tone(990, .06, .17, .085); }
    if (sound === "purchase" || sound === "cash") { tone(1047, 0, .16, .10); tone(1319, .075, .18, .09); tone(1568, .14, .26, .08); }
    if (sound === "upgrade") [523, 659, 784, 1047].forEach((frequency, i) => tone(frequency, i * .065, .18, .11));
    if (sound === "card") { tone(620, 0, .085, .08, 980, "triangle"); tone(1175, .06, .16, .08); }
    if (sound === "payment") { tone(510, 0, .14, .09, 330); tone(330, .08, .16, .07, 220); }
    if (sound === "mortgage") { tone(392, 0, .14, .09); tone(294, .09, .2, .07); }
    if (sound === "redeem") { tone(440, 0, .13, .09); tone(660, .09, .22, .08); }
  }
}
