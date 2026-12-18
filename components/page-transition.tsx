"use client";

import { useEffect, useLayoutEffect, useSyncExternalStore, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { INITIAL_TRANSITION } from "@/lib/page-transition";
import { clearPageHandoff, pageTransition } from "@/lib/page-navigation";
import styles from "./page-transition.module.css";

const serverSnapshot = () => INITIAL_TRANSITION;
export function usePageTransition() {
  return useSyncExternalStore(pageTransition.subscribe, pageTransition.getSnapshot, serverSnapshot);
}
export function usePageVisible(path: string) {
  const transition = usePageTransition();
  return transition.phase === "idle" && transition.destination === path;
}
export function usePageReady(path: string, ready: boolean, available = ready) {
  const transition = usePageTransition();
  useEffect(() => {
    if (available) pageTransition.markAvailable(path, transition.sequence);
    if (ready) pageTransition.markReady(path, transition.sequence);
  }, [path, ready, available, transition.sequence]);
}

export default function PageTransition({ children }: { children: ReactNode }) {
  const path = usePathname();
  const transition = usePageTransition();
  const blocked = transition.phase !== "idle";
  useLayoutEffect(() => { pageTransition.arrive(path); }, [path]);
  useEffect(() => {
    clearPageHandoff();
    const query = matchMedia("(prefers-reduced-motion: reduce)");
    const motion = () => pageTransition.setReducedMotion(query.matches);
    motion(); query.addEventListener("change", motion);
    const history = () => pageTransition.history(window.location.pathname);
    const restore = (event: PageTransitionEvent) => {
      if (event.persisted) { clearPageHandoff(); pageTransition.history(window.location.pathname); pageTransition.arrive(window.location.pathname); }
    };
    window.addEventListener("popstate", history);
    window.addEventListener("pageshow", restore);
    return () => {
      query.removeEventListener("change", motion);
      window.removeEventListener("popstate", history); window.removeEventListener("pageshow", restore);
    };
  }, []);
  return <>
    <div className={styles.content} inert={blocked} aria-busy={blocked || undefined}>{children}</div>
    <div className={styles.cover} data-phase={transition.phase} aria-hidden={transition.phase !== "failed"}>
      {transition.progress && <div className={styles.progress} role="status" aria-label="正在切换页面"><span /></div>}
      {transition.phase === "failed" && <section className={styles.failure} role="alert">
        <p>{transition.error}</p>
        <button onClick={() => { if (!pageTransition.retry()) window.location.reload(); }}>重试</button>
        <button onClick={() => pageTransition.cancel()}>返回页面</button>
      </section>}
    </div>
    <span className={styles.announcement} role="status" aria-live="polite">{transition.progress ? "正在准备页面" : ""}</span>
  </>;
}
