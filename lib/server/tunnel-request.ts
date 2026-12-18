import { env } from "cloudflare:workers";
import { tunnelBrowserUrl } from "@/lib/multiplayer/invitation";

export function tunnelBrowserRequest(request: Request) {
  if (!env.ZILLIONAIRE_TUNNEL_KEY || request.method !== "POST" || !request.headers.has("CF-Connecting-IP")) return request;
  const url = tunnelBrowserUrl(request.url, request.headers.get("Origin"));
  return url ? new Request(url, request) : request;
}
