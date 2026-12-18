import { dicePhaseAt, DICE_TIMINGS } from "../game/motion.ts";
import type { Timeline } from "./types.ts";

export const ONLINE_STEP_MS = 600;
export const ONLINE_HOP_MS = 560;
export const ONLINE_LANDING_PAUSE_MS = 80;
export const ONLINE_ROLL_LEAD_MS = 220;
export const ONLINE_DICE_MS = DICE_TIMINGS.rolling + DICE_TIMINGS.result + DICE_TIMINGS.retracting;

export type RollPlayback = {
  roll: Timeline;
  startedAt: number;
  movingAt: number;
  arrivesAt: number;
  receivedAt: number;
  previewId?: string;
};

export function onlineArrivalTime(move: number, steps: number) {
  return move + (steps ? (steps - 1) * ONLINE_STEP_MS + ONLINE_HOP_MS : 0) + ONLINE_LANDING_PAUSE_MS;
}

export function estimateServerTime(serverNow: number, roundTripMs: number) {
  // Bound the estimate since a slow request may have spent most of its time on the server.
  return serverNow + Math.max(0, Math.min(120, roundTripMs / 2));
}

export function onlinePollDelay(status: string | undefined, untilArrival: number | null, elapsed = 0) {
  if (status !== "playing") return Math.max(50, (status === "finished" ? 1000 : 600) - elapsed);
  if (untilArrival === null || untilArrival <= 0) return Math.max(50, 200 - elapsed);
  return Math.min(untilArrival, Math.max(50, 500 - elapsed));
}

export function projectRoll(roll: Timeline, serverAtReceipt: number, clientAtReceipt: number, previewId?: string): RollPlayback {
  return {
    roll,
    startedAt: clientAtReceipt + (roll.start - serverAtReceipt),
    movingAt: clientAtReceipt + (roll.move - serverAtReceipt),
    arrivesAt: clientAtReceipt + (roll.end - serverAtReceipt),
    receivedAt: clientAtReceipt,
    previewId,
  };
}

export function onlineDiceMode(playback: RollPlayback, now: number) {
  if (now < playback.startedAt) return playback.previewId ? "rolling" : "presented";
  return dicePhaseAt(now - playback.startedAt, 1);
}

export function onlineDiceHandoffMs(playback: RollPlayback, now: number) {
  if (now < playback.startedAt || now >= playback.movingAt) return 0;
  if (!playback.previewId && (now - playback.startedAt <= 34 || onlineDiceMode(playback, now) !== 'rolling')) return 0;
  return Math.min(120, playback.movingAt - now);
}

export function onlinePawnStep(playback: RollPlayback, now: number) {
  const { path, from } = playback.roll;
  const elapsed = now - playback.movingAt;
  if (elapsed < 0 || !path.length) return { from, to: from, progress: 1, target: null };
  const step = Math.min(path.length - 1, Math.floor(elapsed / ONLINE_STEP_MS));
  return {
    from: step === 0 ? from : path[step - 1],
    to: path[step],
    progress: Math.min(1, (elapsed - step * ONLINE_STEP_MS) / ONLINE_HOP_MS),
    target: path[step],
  };
}

export function nextPlaybackBoundary(playback: RollPlayback, now: number) {
  const elapsed = now - playback.movingAt;
  if (now < playback.startedAt) return playback.startedAt;
  if (now < playback.startedAt + DICE_TIMINGS.rolling) return playback.startedAt + DICE_TIMINGS.rolling;
  if (now < playback.movingAt - DICE_TIMINGS.retracting) return playback.movingAt - DICE_TIMINGS.retracting;
  if (elapsed < 0) return playback.movingAt;
  const next = Math.floor(elapsed / ONLINE_STEP_MS) + 1;
  return next < playback.roll.path.length ? playback.movingAt + next * ONLINE_STEP_MS : null;
}
