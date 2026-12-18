export const PAGE_TRANSITION_TIMINGS = { exit: 120, enter: 160, progress: 400, timeout: 8_000 } as const;
export type TransitionPhase = "covering" | "waiting" | "revealing" | "idle" | "failed";
export type TransitionSnapshot = Readonly<{
  phase: TransitionPhase;
  destination: string | null;
  sequence: number;
  progress: boolean;
  error: string;
}>;
export const INITIAL_TRANSITION: TransitionSnapshot = {
  phase: "waiting", destination: null, sequence: 0, progress: false, error: "",
};
export interface TransitionClock {
  setTimeout(callback: () => void, delay: number): ReturnType<typeof setTimeout>;
  clearTimeout(timer: ReturnType<typeof setTimeout>): void;
}
type Navigation = () => void | Promise<void>;

// One owner for navigation, readiness and deadlines. No game state lives here.
export class PageTransitionController {
  private snapshot: TransitionSnapshot = INITIAL_TRANSITION;
  private listeners = new Set<() => void>();
  private timers = new Set<ReturnType<typeof setTimeout>>();
  private deadline: ReturnType<typeof setTimeout> | undefined;
  private currentPath: string | null = null;
  private available = false;
  private ready = false;
  private reducedMotion = false;
  private navigation: Navigation | undefined;
  private onFailure: (() => void) | undefined;

  private clock: TransitionClock;
  constructor(clock: TransitionClock = globalThis) { this.clock = clock; }
  getSnapshot = () => this.snapshot;
  subscribe = (listener: () => void) => { this.listeners.add(listener); return () => { this.listeners.delete(listener); }; };
  setReducedMotion(value: boolean) { this.reducedMotion = value; }
  private publish(patch: Partial<TransitionSnapshot>) {
    this.snapshot = { ...this.snapshot, ...patch };
    this.listeners.forEach(listener => listener());
  }
  private later(callback: () => void, delay: number) {
    const sequence = this.snapshot.sequence;
    const timer = this.clock.setTimeout(() => {
      this.timers.delete(timer);
      if (sequence === this.snapshot.sequence) callback();
    }, delay);
    this.timers.add(timer);
    return timer;
  }
  private clearTimers() {
    this.timers.forEach(timer => this.clock.clearTimeout(timer));
    this.timers.clear(); this.deadline = undefined;
  }
  private startDeadline() {
    if (this.deadline !== undefined) { this.clock.clearTimeout(this.deadline); this.timers.delete(this.deadline); }
    this.deadline = this.later(() => {
      // A mounted game can expose its existing slow/error/retry UI. A route
      // that never mounted gets a recoverable navigation error instead.
      if (this.available && this.currentPath === this.snapshot.destination) this.reveal();
      else this.fail();
    }, PAGE_TRANSITION_TIMINGS.timeout);
  }
  private wait() {
    this.publish({ phase: "waiting" });
    this.later(() => this.publish({ progress: true }), PAGE_TRANSITION_TIMINGS.progress);
    this.startDeadline();
    if (this.ready && this.currentPath === this.snapshot.destination) this.reveal();
  }
  begin(destination: string, navigate: Navigation, onFailure?: () => void) {
    if (this.snapshot.phase !== "idle") return false;
    this.clearTimers(); this.ready = false; this.available = false;
    this.navigation = navigate; this.onFailure = onFailure;
    this.publish({ destination, phase: "covering", sequence: this.snapshot.sequence + 1, progress: false, error: "" });
    this.later(() => {
      this.wait();
      const sequence = this.snapshot.sequence;
      try {
        const pending = navigate();
        if (pending) {
          void pending.catch(() => { if (sequence === this.snapshot.sequence) this.fail(); });
        }
      } catch { this.fail(); }
    }, this.reducedMotion ? 0 : PAGE_TRANSITION_TIMINGS.exit);
    return true;
  }
  redirect(destination: string, navigate: Navigation, onFailure?: () => void) {
    if (this.snapshot.destination === destination && ["covering", "waiting"].includes(this.snapshot.phase) && this.navigation) return false;
    this.clearTimers(); this.onFailure?.();
    this.publish({ phase: "idle" });
    return this.begin(destination, navigate, onFailure);
  }
  arrive(path: string) {
    if (path === this.currentPath && this.snapshot.destination !== null) return;
    this.currentPath = path;
    if (this.snapshot.destination === path && ["covering", "waiting"].includes(this.snapshot.phase)) return;
    this.clearTimers(); this.onFailure?.();
    this.navigation = undefined; this.onFailure = undefined;
    this.available = false; this.ready = false;
    this.publish({ destination: path, sequence: this.snapshot.sequence + 1, progress: false, error: "" });
    this.wait();
  }
  history(path: string) {
    // Cover before the router commits a history destination, including BFCache.
    this.clearTimers(); this.onFailure?.();
    // The browser URL is already authoritative at popstate. React may have
    // committed its cached route before this listener runs, so do not require
    // another pathname change to acknowledge an already mounted destination.
    this.currentPath = path; this.available = false; this.ready = false;
    this.navigation = undefined; this.onFailure = undefined;
    this.publish({ destination: path, sequence: this.snapshot.sequence + 1, progress: false, error: "" });
    this.wait();
  }
  markAvailable(path: string, sequence: number) {
    if (path !== this.currentPath || path !== this.snapshot.destination || sequence !== this.snapshot.sequence || this.available) return;
    this.available = true;
    if (this.snapshot.phase === "waiting") this.startDeadline();
  }
  markReady(path: string, sequence: number) {
    if (path !== this.currentPath || path !== this.snapshot.destination || sequence !== this.snapshot.sequence) return;
    this.available = true; this.ready = true;
    if (this.snapshot.phase === "waiting") this.reveal();
  }
  private reveal() {
    this.clearTimers();
    this.publish({ phase: "revealing", progress: false, error: "" });
    this.later(() => {
      this.navigation = undefined; this.onFailure = undefined;
      this.publish({ phase: "idle" });
    }, this.reducedMotion ? 80 : PAGE_TRANSITION_TIMINGS.enter);
  }
  private fail() {
    this.clearTimers(); this.onFailure?.();
    this.publish({ phase: "failed", progress: false, error: "页面暂时未能准备好，请重试。" });
  }
  retry() {
    if (this.snapshot.phase !== "failed" || !this.navigation) return false;
    const destination = this.snapshot.destination!, navigate = this.navigation, failed = this.onFailure;
    this.publish({ phase: "idle" });
    return this.begin(destination, navigate, failed);
  }
  cancel() {
    this.onFailure?.(); this.available = true; this.ready = true;
    this.clearTimers(); this.navigation = undefined; this.onFailure = undefined;
    this.publish({ destination: this.currentPath, sequence: this.snapshot.sequence + 1 });
    this.reveal();
  }
  isVisible(path: string) { return this.currentPath === path && this.snapshot.phase === "idle"; }
  dispose() { this.clearTimers(); this.listeners.clear(); }
}
