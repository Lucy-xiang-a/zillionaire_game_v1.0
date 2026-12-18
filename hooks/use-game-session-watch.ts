"use client";
import { useEffect } from "react";
import { SIGNED_OUT_KEY, leaveLobby } from "@/lib/entry-session";
import { gameAccount } from "@/lib/game-account-client";
import { replaceWithLogin } from "@/lib/page-navigation";

// Also cover a restored history snapshot or another tab signing out.
export function useGameSessionWatch() {
  useEffect(() => {
    const controller = new AbortController();
    const exit = () => { leaveLobby(false); replaceWithLogin(); };
    const storage = (e: StorageEvent) => { if (e.key === SIGNED_OUT_KEY) exit(); };
    const verify = () => {
      if (document.hidden) return;
      void gameAccount(undefined, controller.signal).then(info => {
        if (!info.authenticated && !controller.signal.aborted) exit();
      }).catch(() => { /* A transient offline state does not stop a local match. */ });
    };
    const restore = (e: PageTransitionEvent) => { if (e.persisted) verify(); };
    window.addEventListener("storage", storage);
    window.addEventListener("pageshow", restore);
    document.addEventListener("visibilitychange", verify);
    return () => {
      controller.abort(); window.removeEventListener("storage", storage);
      window.removeEventListener("pageshow", restore);
      document.removeEventListener("visibilitychange", verify);
    };
  }, []);
}
