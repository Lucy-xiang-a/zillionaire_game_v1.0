import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { pbkdf2Sync, randomBytes } from "node:crypto";
import { DatabaseSync, type SQLInputValue } from "node:sqlite";
import { accountStore } from "../lib/server/account-store.ts";
import { handleGameAccount, resolveGamePrincipal } from "../lib/server/game-credentials.ts";

// Exercise the production queries and migrations against SQLite rather than a
// mocked credential map. This adapts only the D1 statement/batch transport.
function fixture() {
  const sqlite = new DatabaseSync(":memory:");
  sqlite.exec(readFileSync(new URL("../drizzle/0000_game_accounts.sql",import.meta.url),"utf8"));
  sqlite.exec(readFileSync(new URL("../drizzle/0002_playtest_accounts.sql",import.meta.url),"utf8"));
  for (const userId of ["site-a","site-b"]) {
    const salt=randomBytes(16), verifier=pbkdf2Sync("admin123",salt,100000,32,"sha256").toString("hex");
    sqlite.prepare("INSERT INTO game_accounts(site_user,username,salt,verifier,revision) VALUES(?,?,?,?,?)")
      .run(userId,"private-admin",salt.toString("hex"),verifier,randomBytes(16).toString("hex"));
  }
  const db = {
    prepare(query: string) {
      const s = sqlite.prepare(query);
      return { bind(...values: SQLInputValue[]) {
        return {
          first: () => s.get(...values) ?? null,
          run: () => ({meta:{changes:Number(s.run(...values).changes)}}),
        };
      }};
    },
    batch(stmts: {run:()=>unknown}[]) {
      sqlite.exec("BEGIN");
      try { const result=stmts.map(s=>s.run()); sqlite.exec("COMMIT"); return result; }
      catch(e) { sqlite.exec("ROLLBACK"); throw e; }
    },
  };
  const store = accountStore(db as unknown as Parameters<typeof accountStore>[0]);
  const url = "https://table.example/api/game-account";
  const call = (body?: object, cookie = "", owner: string|null = "site-a", origin = "https://table.example") =>
    handleGameAccount(new Request(url,{method:body?"POST":"GET",
      headers:{Origin:origin,"Content-Type":"application/json",Cookie:cookie},body:body&&JSON.stringify(body)}),owner,()=>store);
  return {call,sqlite,store};
}
const initial = {action:"login",username:"private-admin",password:"admin123"};
const shared = {action:"login",username:"admin",password:"admin123"};
const authResult = async (response: Promise<Response>) => ((await (await response).json()) as {authenticated:boolean}).authenticated;
const cookieOf = (res:Response) => res.headers.getSetCookie()[0].split(";")[0];

test("the shared login gives different browsers independent guest identities", async t=>{
  const {call,store,sqlite}=fixture(); t.after(()=>sqlite.close());
  // A private account with the same credentials must still remain separate.
  sqlite.exec("UPDATE game_accounts SET username='admin' WHERE site_user='site-a'");
  const loginA=await call(shared,"",null);
  const loginB=await call(shared,"","site-a");
  assert.deepEqual(await loginA.json(),{custom:true,username:"admin",authenticated:true,guest:true});
  const first=cookieOf(loginA), second=cookieOf(loginB);
  const a=await resolveGamePrincipal(store,null,first);
  const b=await resolveGamePrincipal(store,null,second);
  assert.match(a ?? "",/^guest:[a-f0-9]{64}$/);
  assert.match(b ?? "",/^guest:[a-f0-9]{64}$/);
  assert.notEqual(a,b);
  assert.deepEqual(await (await call(undefined,first,null)).json(),{custom:true,username:"admin",authenticated:true,guest:true});
  assert.equal((await call({action:"change",username:"different",password:"admin123"},first,null)).status,403);
  const salt=randomBytes(16);
  sqlite.prepare("INSERT INTO game_accounts(site_user,username,salt,verifier,revision) VALUES(?,?,?,?,?)")
    .run("playtest:test01","test01",salt.toString("hex"),pbkdf2Sync("old-test-password",salt,100000,32,"sha256").toString("hex"),"legacy");
  assert.equal((await call({action:"login",username:"test01",password:"old-test-password"},"",null)).status,401);
});

test("signing in again in the same browser retains the guest seat identity",async t=>{
  const {call,store,sqlite}=fixture(); t.after(()=>sqlite.close());
  const login=await call(shared,"",null);
  const token=cookieOf(login);
  const guestCookie=login.headers.getSetCookie().find(value=>value.startsWith("zillionaire_guest="))!;
  assert.match(guestCookie,/Path=\/api\/game-account; HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  const key=guestCookie.split(";")[0];
  const identity=await resolveGamePrincipal(store,null,token);
  assert.ok(identity);
  assert.equal((await call({action:"logout"},token,null)).status,200);
  assert.equal(await resolveGamePrincipal(store,null,token),null);
  assert.equal(await authResult(call(undefined,key,null)),false);
  assert.equal((await call({...shared,password:"wrong"},key,null)).status,401);
  const next=cookieOf(await call(shared,key,null));
  assert.equal(await resolveGamePrincipal(store,null,next),identity);
});

test("anonymous profile discloses no account; writes require a same-origin, bounded request",async(t)=>{
  const {call,sqlite}=fixture();t.after(()=>sqlite.close());
  assert.deepEqual(await (await call(undefined,"",null)).json(),{custom:true,username:"",authenticated:false});
  assert.equal((await call(initial,"",null)).status,401);
  assert.equal((await call(initial,"","new-site-user")).status,401);
  assert.deepEqual(await (await call(undefined,"","new-site-user")).json(),{custom:true,username:"",authenticated:false});
  const profile = await call();
  assert.deepEqual(await profile.json(),{custom:true,username:"private-admin",authenticated:false});
  assert.match(profile.headers.get("cache-control")!,/no-store/);
  assert.equal((await call(initial,"","site-a","https://other.example")).status,403);
  assert.equal((await call({...initial,username:"a".repeat(4100)})).status,400);
  assert.equal((await call({...initial,password:"wrong"})).status,401);
  assert.equal((await call({...initial,action:"change",username:"first-change"})).status,401);
  const login = await call(initial);
  assert.match(login.headers.get("Set-Cookie")!, /HttpOnly; SameSite=Lax; Max-Age=\d+; Secure/);
  const cookie = cookieOf(login);
  assert.equal(await authResult(call(undefined,cookie)),true);
  assert.equal(await authResult(call(undefined,cookie,"site-b")),false);
  assert.equal((await call({action:"change",username:"new",password:"wrong"},cookie)).status,401);
  assert.equal((await call({action:"change",username:"new",password:"admin123",newPassword:"short"},cookie)).status,400);
  assert.equal((await call({action:"change",username:"x".repeat(33),password:"admin123"},cookie)).status,400);
});

test("renames and password-only updates persist per owner across devices and revoke old sessions",async(t)=>{
  const {call,sqlite}=fixture();t.after(()=>sqlite.close());
  const first = cookieOf(await call(initial)), other = cookieOf(await call(initial));
  const change={action:"change",username:"  银杏  ",password:"admin123"};
  assert.deepEqual(await (await call(change,first)).json(),{custom:true,username:"银杏",authenticated:true});
  assert.equal(await authResult(call(undefined,first)),true);
  assert.equal(await authResult(call(undefined,other)),false);
  assert.equal((await call(initial)).status,401);
  const second=cookieOf(await call({...initial,username:"银杏"}));
  const previous=sqlite.prepare("SELECT * FROM game_accounts WHERE site_user='site-a'").get()!;
  const result=await call({...change,newPassword:"piano-morning-26"},second);
  assert.equal(result.status,200);
  const next=sqlite.prepare("SELECT * FROM game_accounts WHERE site_user='site-a'").get()!;
  assert.match(next.verifier as string,/^[\da-f]{64}$/);
  assert.match(next.salt as string,/^[\da-f]{32}$/);
  assert.notEqual(previous.salt,next.salt);
  assert.notEqual(previous.verifier,next.verifier);
  assert.equal(await authResult(call(undefined,first)),false);
  assert.equal((await call({...initial,username:"银杏"})).status,401);
  const replacement = await call({...initial,username:"银杏",password:"piano-morning-26"});
  assert.equal(replacement.status,200);
  const logout = await call({action:"logout"},second);
  assert.match(logout.headers.get("Set-Cookie")!,/Max-Age=0/);
  assert.equal(await authResult(call(undefined,second)),false);
  assert.equal(await authResult(call(undefined,cookieOf(replacement))),true);
  assert.equal((await call(initial,"","site-b")).status,200);
});

test("two concurrent edits cannot erase the winner's session or resurrect the old credential",async(t)=>{
  const {call,store,sqlite}=fixture();t.after(()=>sqlite.close());
  const a=cookieOf(await call(initial)), b=cookieOf(await call(initial));
  const changes= ["first","second"].map(username=>({action:"change",username,password:"admin123",newPassword:"newpiano123"}));
  const outcomes=await Promise.all(changes.map((body,i)=>call(body,[a,b][i])));
  assert.deepEqual(outcomes.map(r=>r.status).sort(),[200,409]);
  const winner=outcomes.findIndex(x=>x.ok);
  assert.deepEqual(await (await call(undefined,[a,b][winner])).json(),{custom:true,username:changes[winner].username,authenticated:true});
  const now=Date.now();
  assert.equal(await store.issue("site-a","initial","0".repeat(64),now,now+1000),false);
  sqlite.exec("UPDATE game_sessions SET expires=0");
  assert.equal(await authResult(call(undefined,[a,b][winner])),false);
});
