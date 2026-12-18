export type MotionPoint = {
  x: number;
  y: number;
  z: number;
  rotation: number;
  scaleY: number;
};

export type DiceMode = "idle" | "presented" | "rolling" | "result" | "retracting";

/** Presentation clock only; the reducer remains the only source of game results. */
export type DicePresentation = { startedAt: number; speed: 1 | 2 };
export const DICE_TIMINGS = { rolling: 900, result: 400, retracting: 300 } as const;
export const DICE_ANGLES: Record<number, [number, number, number]> = {
  1: [0, 0, 0], 2: [-Math.PI / 2, 0, 0], 3: [0, 0, Math.PI / 2],
  4: [0, 0, -Math.PI / 2], 5: [Math.PI / 2, 0, 0], 6: [Math.PI, 0, 0],
};
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const smooth = (t: number) => { const p = clamp(t); return p * p * (3 - 2 * p); };

export function dicePhaseAt(elapsed: number, speed: 1 | 2): DiceMode {
  const time = Math.max(0, elapsed) * speed;
  return time < 900 ? "rolling" : time < 1300 ? "result" : time < 1600 ? "retracting" : "idle";
}

export function diceStageProgress(mode: DiceMode, clock: DicePresentation, now: number) {
  const elapsed = (now - clock.startedAt) * clock.speed;
  const offset = mode === "retracting" ? 1300 : mode === "result" ? 900 : 0;
  const duration = mode === "retracting" ? 300 : mode === "result" ? 400 : 900;
  return clamp((elapsed - offset) / duration);
}

/** Sampled by absolute time, so skipped frames cannot change the final face. */
export function diceRollPose(progress: number) {
  const t = clamp(progress);
  const turn = 1 - smooth(t / .86);
  const settle = t > .86 ? Math.sin((t - .86) / .14 * Math.PI * 2) * (1 - t) * .45 : 0;
  const envelope = Math.sin(Math.PI * t);
  return {
    rotation: [Math.PI * 8 * turn + settle, Math.PI * 4 * turn, Math.PI * 6 * turn - settle] as [number, number, number],
    align: smooth(t),
    lift: envelope * (.1 + .1 * Math.abs(Math.sin(t * Math.PI * 3))),
    offsetX: Math.sin(t * Math.PI * 2) * envelope * .10,
    scaleY: 1 - Math.abs(settle) * .8,
  };
}

function easeInOutCubic(value: number): number {
  const t = Math.min(1, Math.max(0, value));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function pawnMotionPoint(
  from: { x: number; z: number },
  to: { x: number; z: number },
  progress: number,
  active: boolean,
): MotionPoint {
  const t = easeInOutCubic(progress);
  const landing = t > 0.78 ? 1 - Math.sin(((t - 0.78) / 0.22) * Math.PI) * 0.08 : 1;
  return {
    x: from.x + (to.x - from.x) * t,
    z: from.z + (to.z - from.z) * t,
    y: 0.08 + Math.sin(t * Math.PI) * (active ? 0.22 : 0.08),
    rotation: Math.atan2(to.x - from.x, to.z - from.z),
    scaleY: landing,
  };
}
