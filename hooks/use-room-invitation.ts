"use client";
import { useEffect, useState } from "react";
import { quickTunnelOrigin } from "@/lib/multiplayer/invitation";

type Invite = { mode: "site" | "tunnel" | "local"; origin: string | null; expiresAt?: number };

export function useRoomInvitation() {
  const [invite, setInvite] = useState<Invite | null>(null);
  useEffect(() => {
    const lifetime = new AbortController();
    let timer: ReturnType<typeof setTimeout>;
    async function refresh() {
      if (lifetime.signal.aborted) return;
      let interval = 3000;
      try {
        const result = await fetch("/api/tunnel-invite", {
          cache: "no-store",
          signal: AbortSignal.any([lifetime.signal, AbortSignal.timeout(4000)]),
        });
        if (!result.ok) throw new Error("获取邀请地址失败");
        const reply = await result.json() as { mode: Invite["mode"]; origin: string | null; validFor?: number };
        if (lifetime.signal.aborted) return;
        if (reply.mode !== "tunnel") {
          setInvite({ mode: reply.mode, origin: reply.mode === "site" ? location.origin : null });
          return;
        }
        const origin = quickTunnelOrigin(reply.origin);
        setInvite({ mode: "tunnel", origin, expiresAt: performance.now() + (reply.validFor ?? 0) });
        interval = origin ? 10000 : 1200;
      } catch { /* Retain only the last lease while the origin is reachable. */ }
      if (!lifetime.signal.aborted) timer = setTimeout(refresh, interval);
    }
    void refresh();
    return () => { lifetime.abort(); clearTimeout(timer); };
  }, []);
  return invite;
}
