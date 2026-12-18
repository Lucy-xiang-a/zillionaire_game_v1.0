export function quickTunnelOrigin(input: unknown) {
  if (typeof input !== "string") return null;
  const match = /^https:\/\/[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.trycloudflare\.com\/?$/.exec(input);
  return match ? new URL(match[0]).origin : null;
}

export function roomInvitation(origin: string, code: string) {
  const url = new URL("/", origin);
  url.searchParams.set("room", code);
  return url.href;
}

// Cloudflared terminates HTTPS before forwarding to the HTTP loopback server.
export function tunnelBrowserUrl(requestUrl: string, origin: string | null) {
  const target = new URL(requestUrl);
  if (target.protocol !== "http:" || quickTunnelOrigin(origin) !== origin || !origin) return null;
  target.protocol = "https:";
  return target.origin === origin ? target : null;
}
