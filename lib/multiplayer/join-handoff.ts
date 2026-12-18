import type { RoomView } from "./types";

let handoff: { view: RoomView; sentAt: number; receivedAt: number } | undefined;

export function stageJoin(view: RoomView, sentAt: number) {
  handoff = { view, sentAt, receivedAt: performance.now() };
}

export function takeJoin(roomId: string) {
  if (!handoff || handoff.view.id !== roomId) return undefined;
  const result = handoff;
  handoff = undefined;
  return performance.now() - result.receivedAt <= 10000 ? result : undefined;
}
