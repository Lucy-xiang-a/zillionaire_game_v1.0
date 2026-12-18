export type AccountInfo = { custom: boolean; username: string; authenticated: boolean; guest?: boolean };
type RequestData =
  | { action: "login"; username: string; password: string }
  | { action: "change"; username: string; password: string; newPassword: string }
  | { action: "logout" };
export const REMEMBERED_ACCOUNT = "zillionaire:remembered-account";
export async function gameAccount(data?: RequestData, signal?: AbortSignal): Promise<AccountInfo> {
  const response = await fetch("/api/game-account", {
    method: data ? "POST" : "GET", cache: "no-store", credentials: "same-origin", signal,
    ...(data ? { headers: { "Content-Type": "application/json" }, body: JSON.stringify(data) } : {}),
  });
  const raw: unknown = await response.json().catch(() => null);
  const result = raw && typeof raw === "object" && !Array.isArray(raw)
    ? raw as Record<string, unknown>
    : {};
  if (!response.ok || typeof result.authenticated !== "boolean" || typeof result.username !== "string" || typeof result.custom !== "boolean") {
    throw new Error(typeof result.error === "string" ? result.error : "未能连接游戏账号，请稍后再试。");
  }
  return { authenticated: result.authenticated, username: result.username, custom: result.custom, guest: result.guest === true };
}
export function rememberAccount(name: string | null) {
  try {
    if (name) localStorage.setItem(REMEMBERED_ACCOUNT, name);
    else localStorage.removeItem(REMEMBERED_ACCOUNT);
  } catch { /* The sign-in does not depend on remembering the username. */ }
}
