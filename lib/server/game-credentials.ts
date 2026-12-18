import type { AccountRow, AccountStore } from "./account-store.ts";
import { PUBLIC_LOGIN } from "../game/public-login.ts";

const ITERATIONS = 100_000; // Cloudflare Workers PBKDF2 upper bound
const COOKIE_NAME = "zillionaire_game";
const GUEST_COOKIE = "zillionaire_guest";
const SESSION_SECONDS = 12 * 60 * 60;
const GUEST_SECONDS = 365 * 24 * 60 * 60;
const isToken = (token: string) => /^[0-9a-f]{64}$/.test(token);
const encoder = new TextEncoder();
const hex = (bytes: ArrayBuffer | Uint8Array) => Array.from(new Uint8Array(bytes as ArrayBuffer), n => n.toString(16).padStart(2,"0")).join("");
const random = (size: number) => hex(crypto.getRandomValues(new Uint8Array(size)));
const matches = (actual: string, expected: string) => {
  let difference = actual.length ^ expected.length;
  for (let i=0; i<expected.length; i++) difference |= actual.charCodeAt(i) ^ expected.charCodeAt(i);
  return difference === 0;
};
async function derive(password: string, salt: string) {
  const key = await crypto.subtle.importKey("raw", encoder.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bytes = Uint8Array.from(salt.match(/../g)!, pair => parseInt(pair,16));
  return hex(await crypto.subtle.deriveBits({name:"PBKDF2",hash:"SHA-256",salt:bytes,iterations:ITERATIONS},key,256));
}
const digest = async (token: string) => hex(await crypto.subtle.digest("SHA-256",encoder.encode(token)));
function readToken(cookie: string | null, name = COOKIE_NAME) {
  return cookie?.split(";").map(x=>x.trim()).find(x=>x.startsWith(name+"="))?.slice(name.length+1) ?? "";
}
function cookieFor(req: Request, value: string, timeout: number, name = COOKIE_NAME, path = "/") {
  return name+"="+value+"; Path="+path+"; HttpOnly; SameSite=Lax; Max-Age="+timeout+
    (new URL(req.url).protocol==="https:" ? "; Secure" : "");
}
function reply(body: object, code = 200, ...cookies: string[]) {
  const headers = new Headers({"Cache-Control":"private, no-store","Vary":"Cookie"});
  for (const cookie of cookies) headers.append("Set-Cookie",cookie);
  return Response.json(body,{status:code,headers});
}
const fail = (error: string, code: number) => reply({error},code);
const changed = () => fail("账号状态已更新，请重新登录后再试。",409);
export async function resolveGamePrincipal(store: AccountStore, siteUser: string | null, cookie: string | null) {
  const token = readToken(cookie);
  return isToken(token) ? store.principal(await digest(token),Date.now(),siteUser) : null;
}

const badLogin = () => fail("账号或当前密码不正确。",401);
const profileInfo = (row: AccountRow | null) => ({custom:true,username:row?.username ?? ""});
const guestInfo = {custom:true,username:PUBLIC_LOGIN.account,authenticated:true,guest:true};
const passwordMatches = async (row: AccountRow, password: string) =>
  matches(await derive(password,row.salt),row.verifier);

async function boundedJson(req: Request) {
  const max = 4096;
  if (Number(req.headers.get("Content-Length"))>max) return null;
  const reader = req.body?.getReader();
  if (!reader) return null;
  const buffer = new Uint8Array(max);
  let used = 0;
  try {
    while (true) {
      const item = await reader.read();
      if (item.done) break;
      if (used + item.value.length > max) { await reader.cancel(); return null; }
      buffer.set(item.value,used); used += item.value.length;
    }
    const value: unknown = JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(buffer.subarray(0,used)));
    return value !== null && typeof value === "object" && !Array.isArray(value) ? value as Record<string,unknown> : null;
  } catch { return null; } finally { reader.releaseLock(); }
}

export async function handleGameAccount(req: Request, siteUser: string | null, getStore: () => AccountStore) {
  if (req.method !== "GET" && req.method !== "POST") return fail("不支持此请求。",405);
  if (req.method==="POST") {
    if (req.headers.get("Origin")!==new URL(req.url).origin || req.headers.get("Sec-Fetch-Site")==="cross-site")
      return fail("请在游戏页面内进行此操作。",403);
    if (req.headers.get("Content-Type")?.split(";")[0].trim()!=="application/json") return fail("需要 JSON 请求。",415);
  }
  try {
    const store = getStore();
    const reqCookie = req.headers.get("Cookie");
    const payload = req.method==="POST" ? await boundedJson(req) : null;
    if (req.method==="POST" && !payload) return fail("提交的数据过大或格式不正确。",400);
    const principal = await resolveGamePrincipal(store,siteUser,reqCookie);
    if (!payload) {
      if (principal?.startsWith("guest:")) return reply(guestInfo);
      const owner = principal ?? siteUser;
      return reply({...profileInfo(owner ? await store.profile(owner) : null),authenticated:!!principal,
        ...(principal?.startsWith("playtest:") ? {guest:true} : {})});
    }
    const token = readToken(reqCookie);
    if (payload.action==="logout") {
      if (principal) await store.revoke(principal,await digest(token));
      return reply({...profileInfo(null),authenticated:false},200,cookieFor(req,"",0));
    }
    if (payload.action!=="login" && payload.action!=="change") return fail("未知的账号操作。",400);
    const username = typeof payload.username==="string" ? payload.username.trim() : "";
    const password = payload.password;
    if (!username || [...username].length>32 || /[\x00-\x1f\x7f]/u.test(username) ||
        typeof password!=="string" || password.length===0 || [...password].length>128) {
      return fail("请输入有效的账号（1 至 32 个字符）和密码。",400);
    }
    const now = Date.now();
    if (payload.action==="login") {
      if (username === PUBLIC_LOGIN.account && matches(password, PUBLIC_LOGIN.password)) {
        const previousGuestKey = readToken(reqCookie, GUEST_COOKIE);
        const guestKey = isToken(previousGuestKey) ? previousGuestKey : random(32);
        // The shared credentials grant entry. Only this browser's private key
        // can reopen its player identity after the session ends.
        const owner = "guest:" + await digest(guestKey);
        const fresh = random(32);
        await store.issueGuest(owner, await digest(fresh), now + SESSION_SECONDS * 1000);
        return reply(guestInfo, 200, cookieFor(req, fresh, SESSION_SECONDS),
          cookieFor(req, guestKey, GUEST_SECONDS, GUEST_COOKIE, "/api/game-account"));
      }
      // Existing private profiles remain bound to their verified Site identity.
      if (!siteUser) return badLogin();
      const account = await store.profile(siteUser);
      if (!account || username!==account.username || !await passwordMatches(account,password)) return badLogin();
      const fresh = random(32);
      if (!await store.issue(siteUser,account.revision,await digest(fresh),now,now+SESSION_SECONDS*1000)) return changed();
      return reply({custom:true,username,authenticated:true},200,cookieFor(req,fresh,SESSION_SECONDS));
    }
    if (!principal) return fail("登录已失效，请重新登录。",401);
    if (principal.startsWith("guest:") || principal.startsWith("playtest:")) {
      return fail("在线试玩统一使用 admin 登录，账号和密码不可修改。",403);
    }
    const owner = principal;
    const account = await store.profile(owner);
    if (!account || !await passwordMatches(account,password)) return badLogin();
    const publicInfo = profileInfo(account);
    const revision = account.revision;
    const newPassword = payload.newPassword === undefined ? "" : payload.newPassword;
    if (typeof newPassword!=="string" || (newPassword && ([...newPassword].length<8 || [...newPassword].length>128)))
      return fail("新密码的长度应为 8 至 128 个字符。",400);
    if (!newPassword && username===publicInfo.username) return reply({...publicInfo,authenticated:true});
    const salt = random(16);
    const next = {username,salt,verifier:await derive(newPassword||password,salt),revision:random(16)};
    if (!await store.change(owner,revision,next,await digest(token),now)) return changed();
    return reply({custom:true,username,authenticated:true});
  } catch (error) {
    if (error instanceof Error && /UNIQUE constraint failed: game_accounts.username/i.test(error.message))
      return fail("此游戏账号已被使用，请换一个名称。",409);
    return fail("暂时无法连接账号服务，请稍后重试。",503);
  }
}
