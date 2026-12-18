export type SwipeDirection = "next" | "previous";

export type GesturePoint = {
  x: number;
  y: number;
  time: number;
};

export type SwipeResult = {
  direction: SwipeDirection | null;
  axis: "horizontal" | "vertical" | "undecided";
  distanceX: number;
  distanceY: number;
  velocityX: number;
};

const AXIS_LOCK_DISTANCE = 8;
export const HORIZONTAL_SWIPE_DISTANCE = 44;
export const DRAWER_DISMISS_DISTANCE = 96;
export const DRAWER_DISMISS_VELOCITY = 0.65;

export function classifyHorizontalSwipe(
  start: GesturePoint,
  end: GesturePoint,
): SwipeResult {
  const distanceX = end.x - start.x;
  const distanceY = end.y - start.y;
  const duration = Math.max(1, end.time - start.time);
  const velocityX = distanceX / duration;
  const horizontalDistance = Math.abs(distanceX);
  const verticalDistance = Math.abs(distanceY);
  const axis =
    horizontalDistance < AXIS_LOCK_DISTANCE && verticalDistance < AXIS_LOCK_DISTANCE
      ? "undecided"
      : horizontalDistance > verticalDistance
        ? "horizontal"
        : "vertical";
  const direction =
    axis === "horizontal" && horizontalDistance >= HORIZONTAL_SWIPE_DISTANCE
      ? distanceX < 0
        ? "next"
        : "previous"
      : null;

  return { direction, axis, distanceX, distanceY, velocityX };
}

export function shouldDismissDrawer(
  distanceY: number,
  duration: number,
): boolean {
  if (distanceY < 0) return false;
  if (distanceY >= DRAWER_DISMISS_DISTANCE) return true;
  const velocity = distanceY / Math.max(1, duration);
  return distanceY >= 36 && velocity >= DRAWER_DISMISS_VELOCITY;
}
