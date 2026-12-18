import { env } from "cloudflare:workers";
import { headers } from "next/headers";
import { getChatGPTUser } from "@/app/chatgpt-auth";
import { accountStore } from "./account-store";
import { resolveGamePrincipal } from "./game-credentials";

export function getGameAccountStore() {
  if (!env.DB) throw new Error("Game profile storage unavailable");
  return accountStore(env.DB);
}
export async function gameSessionPrincipal() {
  const identity = await getChatGPTUser();
  const cookie = (await headers()).get("cookie");
  return resolveGamePrincipal(getGameAccountStore(),identity?.userId ?? null,cookie);
}
export async function hasGameSession() {
  return !!(await gameSessionPrincipal());
}
