"use client";

import { useEffect, useRef, type PointerEvent, type ReactNode } from "react";
import styles from "./entry-card.module.css";

export function EntryCard({labelId, children}: {labelId: string; children: ReactNode}) {
  const paper = useRef<HTMLDivElement>(null);
  const frame = useRef(0);
  const pointer = useRef({x: 0, y: 0});
  const tiltMedia = useRef<MediaQueryList | null>(null);

  function rest() {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    paper.current?.style.removeProperty("transform");
  }

  useEffect(() => {
    const query = matchMedia("(min-width: 701px) and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)");
    tiltMedia.current = query;
    query.addEventListener("change", rest);
    window.addEventListener("blur", rest);
    return () => {
      cancelAnimationFrame(frame.current);
      query.removeEventListener("change", rest);
      window.removeEventListener("blur", rest);
    };
  }, []);

  function tilt(event: PointerEvent<HTMLElement>) {
    if (event.pointerType !== "mouse" || !tiltMedia.current?.matches) return;
    pointer.current.x = event.clientX;
    pointer.current.y = event.clientY;
    if (frame.current) return;
    const stage = event.currentTarget;
    frame.current = requestAnimationFrame(() => {
      frame.current = 0;
      const bounds = stage.getBoundingClientRect();
      const u = (pointer.current.x - bounds.left) / bounds.width - .5;
      const v = (pointer.current.y - bounds.top) / bounds.height - .5;
      if (paper.current) paper.current.style.transform =
        `rotateX(${(-v * 3.8).toFixed(2)}deg) rotateY(${(u * 4.8).toFixed(2)}deg)`;
    });
  }

  return <main className={styles.screen} aria-labelledby={labelId}
    onPointerMove={tilt} onPointerLeave={rest} onPointerCancel={rest}>
    <div className={styles.paper} ref={paper} data-entry-paper>{children}</div>
  </main>;
}

export function EntryBrand({kind, title, subtitle}: {kind: "login" | "setup"; title: string; subtitle: string}) {
  const isLogin = kind === "login";
  const Heading = isLogin ? "h1" : "h2";
  return <header className={styles.brand}>
    <span className={styles.mark} aria-hidden="true">
      {isLogin ? <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinejoin="round">
        <path d="M3.7 13.2 16 3.4l12.3 9.8v14.1a1.7 1.7 0 0 1-1.7 1.7H5.4a1.7 1.7 0 0 1-1.7-1.7z" />
        <path d="M12.6 28.7V16.1h6.8v12.6" /></svg>
        : <svg viewBox="0 0 32 32" fill="none">
          <rect x="3" y="3" width="26" height="26" rx="6" stroke="currentColor" strokeWidth="2.6"/>
          {[[10,10],[22,10],[16,16],[10,22],[22,22]].map(([x,y])=>
            <circle key={`${x}-${y}`} cx={x} cy={y} r="1.9" fill="currentColor"/>)}
        </svg>}
    </span>
    <Heading id={isLogin ? "entry-title" : "setup-title"}>{title}</Heading>
    <p>{subtitle}</p>
  </header>;
}
