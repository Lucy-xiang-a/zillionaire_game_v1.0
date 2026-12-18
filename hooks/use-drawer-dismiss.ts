"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
  type PointerEvent as ReactPointerEvent,
} from "react";
import { shouldDismissDrawer } from "@/lib/game/gestures";

type DragState = {
  pointerId: number;
  startX: number;
  startY: number;
  startedAt: number;
  axis: "undecided" | "vertical" | "horizontal";
};

export function useDrawerDismiss(onDismiss: () => void, enabled = true) {
  const drag = useRef<DragState | null>(null);
  const timer = useRef<number | null>(null);
  const [distance, setDistance] = useState(0);
  const [dismissing, setDismissing] = useState(false);

  useEffect(() => () => {
    if (timer.current !== null) window.clearTimeout(timer.current);
  }, []);

  const onPointerDown = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    if (!enabled || (event.pointerType === "mouse" && event.button !== 0)) return;
    drag.current = {
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
      startedAt: performance.now(),
      axis: "undecided",
    };
    setDismissing(false);
    setDistance(0);
    event.currentTarget.setPointerCapture?.(event.pointerId);
  }, [enabled]);

  const onPointerMove = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId || dismissing) return;
    const distanceX = event.clientX - current.startX;
    const distanceY = event.clientY - current.startY;
    if (current.axis === "undecided") {
      const absoluteX = Math.abs(distanceX);
      const absoluteY = Math.abs(distanceY);
      if (Math.max(absoluteX, absoluteY) < 6) return;
      current.axis = absoluteY >= absoluteX ? "vertical" : "horizontal";
    }
    if (current.axis !== "vertical") return;
    event.preventDefault();
    setDistance(Math.max(0, distanceY));
  }, [dismissing]);

  const onPointerUp = useCallback((event: ReactPointerEvent<HTMLElement>) => {
    const current = drag.current;
    if (!current || current.pointerId !== event.pointerId) return;
    const duration = performance.now() - current.startedAt;
    const distanceY = event.clientY - current.startY;
    drag.current = null;
    if (current.axis === "vertical" && shouldDismissDrawer(distanceY, duration)) {
      setDismissing(true);
      setDistance(window.innerHeight);
      timer.current = window.setTimeout(() => {
        setDistance(0);
        setDismissing(false);
        onDismiss();
      }, 180);
      return;
    }
    setDistance(0);
  }, [onDismiss]);

  const onPointerCancel = useCallback(() => {
    drag.current = null;
    setDistance(0);
  }, []);

  const style: CSSProperties | undefined = distance > 0
    ? {
        transform: `translate3d(0, ${distance}px, 0)`,
        transition: dismissing ? "transform 180ms cubic-bezier(.22,.72,.22,1), opacity 180ms ease" : "none",
        opacity: dismissing ? 0 : Math.max(0.35, 1 - distance / Math.max(1, window.innerHeight)),
      }
    : undefined;

  return {
    handleProps: {
      onPointerDown,
      onPointerMove,
      onPointerUp,
      onPointerCancel,
    },
    style,
    dragging: distance > 0 && !dismissing,
  };
}
