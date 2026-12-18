import { env } from "cloudflare:workers";
import { quickTunnelOrigin } from "@/lib/multiplayer/invitation";

export const dynamic = "force-dynamic";
const leaseMs = 75000;
const response = (data: object, status = 200) => Response.json(data, {
  status, headers: { "Cache-Control": "no-store" },
});

async function launchId(key: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(key));
  return Array.from(new Uint8Array(bytes), byte => byte.toString(16).padStart(2, "0")).join("");
}

export async function GET(request: Request) {
  const address = new URL(request.url);
  const key = env.ZILLIONAIRE_TUNNEL_KEY;
  if (!key) {
    const local = ["localhost", "127.0.0.1", "[::1]"].includes(address.hostname);
    return response({ mode: local ? "local" : "site", origin: local ? null : address.origin });
  }
  const row = await env.DB?.prepare("SELECT origin, expires FROM local_tunnel_invite WHERE slot=1 AND launch=?")
    .bind(await launchId(key)).first<{ origin: string; expires: number }>();
  const validFor = Math.max(0, (row?.expires ?? 0) - Date.now());
  return response({ mode: "tunnel", origin: validFor ? quickTunnelOrigin(row?.origin) : null, validFor });
}

export async function POST(request: Request) {
  const key = env.ZILLIONAIRE_TUNNEL_KEY;
  if (!key || !env.DB) return response({ error: "未启用本地隧道登记" }, 404);
  const credential = request.headers.get("Authorization");
  if (!credential?.startsWith("Bearer ")) return response({ error: "无法登记隧道" }, 403);
  const launch = await launchId(key);
  const candidate = await launchId(credential.slice(7));
  let mismatch = 0;
  for (let i = 0; i < launch.length; i++) mismatch |= launch.charCodeAt(i) ^ candidate.charCodeAt(i);
  if (mismatch) return response({ error: "无法登记隧道" }, 403);
  const payload = await request.json().catch(() => null) as { origin?: unknown } | null;
  const origin = quickTunnelOrigin(payload?.origin);
  if (!origin) return response({ error: "隧道地址不正确" }, 400);
  await env.DB.prepare(`INSERT INTO local_tunnel_invite (slot, launch, origin, expires) VALUES (1,?,?,?)
    ON CONFLICT(slot) DO UPDATE SET launch=excluded.launch, origin=excluded.origin, expires=excluded.expires`)
    .bind(launch, origin, Date.now() + leaseMs).run();
  return response({ registered: true });
}
