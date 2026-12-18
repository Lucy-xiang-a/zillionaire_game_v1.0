"use client";

import {
  useCallback,
  useRef,
  type PointerEvent as ReactPointerEvent,
  type MouseEvent as ReactMouseEvent,
} from "react";
import {
  classifyHorizontalSwipe,
  type GesturePoint,
  type SwipeDirection,
} from "@/lib/game/gestures";

export function useHorizontalSwipe(
  onSwipe: (direction: SwipeDirection) => void,
  enabled = true,
) {
  const start = useRef<GesturePoint | null>(null);
  const pointerId = useRef<number | null>(null);
  const suppressClick = useRef(false);

  const clear = useCallback(() => {
    start.current = null;
    pointerId.current = null;
  }, []);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
    start.current = { x: event.clientX, y: event.clientY, time: performance.now() };
    pointerId.current = event.pointerId;
    suppressClick.current = false;
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [enabled]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const origin = start.current;
    if (!origin || pointerId.current !== event.pointerId) return;
    const result = classifyHorizontalSwipe(origin, {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    });
    if (result.axis === "horizontal" && Math.abs(result.distanceX) >= 8) {
      event.preventDefault();
    }
  }, []);

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const origin = start.current;
    if (!origin || pointerId.current !== event.pointerId) return;
    const result = classifyHorizontalSwipe(origin, {
      x: event.clientX,
      y: event.clientY,
      time: performance.now(),
    });
    if (result.direction) {
      suppressClick.current = true;
      onSwipe(result.direction);
    }
    clear();
  }, [clear, onSwipe]);

  const onPointerCancel = useCallback(() => clear(), [clear]);

  const onClickCapture = useCallback((event: ReactMouseEvent<HTMLElement>) => {
    if (!suppressClick.current) return;
    suppressClick.current = false;
    event.preventDefault();
    event.stopPropagation();
  }, []);

  return {
    onPointerDown,
    onPointerMove,
    onPointerUp,
    onPointerCancel,
    onClickCapture,
  };
}
