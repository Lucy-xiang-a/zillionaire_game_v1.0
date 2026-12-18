"use client";
import { useEffect, useRef, useState, type FormEvent } from "react";
import {onlineRequest,deviceId} from "@/lib/multiplayer/client";
import type {RoomView} from "@/lib/multiplayer/types";
import { LogOut } from "lucide-react";
import { gameAccount, REMEMBERED_ACCOUNT, rememberAccount, type AccountInfo } from "@/lib/game-account-client";
import { leaveLobby } from "@/lib/entry-session";
import { replaceWithLogin } from "@/lib/page-navigation";
import styles from "./account-settings.module.css";

export default function AccountSettings() {
  const [profile, setProfile] = useState<AccountInfo | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const [pending, setPending] = useState<"change"|"logout"|null>(null);
  const [attempt, setAttempt] = useState(0);
  const lock = useRef(false);
  useEffect(() => {
    const controller = new AbortController();
    void gameAccount(undefined, controller.signal).then(info => {
      if (!info.authenticated) { leaveLobby(false); replaceWithLogin(); return; }
      setProfile(info); setName(info.username); setError("");
    }).catch(() => { if (!controller.signal.aborted) setError("未能读取账号，请重试。"); });
    return () => controller.abort();
  }, [attempt]);
  function failed(cause: unknown) {
    setError(cause instanceof Error && !(cause instanceof TypeError) ? cause.message : "网络未连接，请稍后重试。");
  }
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!profile || lock.current) return;
    setNotice(""); setError("");
    const form = event.currentTarget;
    const fields = new FormData(form), username = name.trim();
    const password = String(fields.get("currentPassword") ?? ""), newPassword = String(fields.get("newPassword") ?? "");
    if (!username) { setError("请输入游戏账号。"); return; }
    if (newPassword !== fields.get("confirmation")) { setError("两次输入的新密码不一致。"); return; }
    if (!newPassword && username === profile.username) { setError("请先修改账号或填写新密码。"); return; }
    lock.current = true; setPending("change");
    try {
      const updated = await gameAccount({action:"change", username, password, newPassword});
      try { if (localStorage.getItem(REMEMBERED_ACCOUNT) === profile.username) rememberAccount(updated.username); } catch { /* Optional. */ }
      setProfile(updated); setName(updated.username);
      form.reset();
      setNotice("账号资料已更新。下次登录请使用新资料。");
    } catch (e) { failed(e); } finally { lock.current = false; setPending(null); }
  }
  async function logout() {
    if (lock.current) return;
    lock.current = true; setPending("logout"); setNotice(""); setError("");
    try {
      const active=await onlineRequest<{roomId:string|null}>({op:'active'});
      if(active.roomId){
        const room=await onlineRequest<RoomView>({op:'sync',roomId:active.roomId});
        if(room.status==='playing'||room.status==='waiting'){
          if(!confirm('退出登录将离开联机房间；进行中的座位永久交给电脑。确定退出？')){lock.current=false;setPending(null);return;}
          const me=room.members.find(m=>m.seatId===room.viewerSeatId)!;
          if(!room.canControl)throw Error('请先在联机房间选择“在此设备操作”，再退出登录。');
          await onlineRequest({op:'command',roomId:room.id,command:{id:crypto.randomUUID(),device:deviceId(),epoch:me.epoch,revision:room.revision,type:'leave'}});
        }
      }
      await gameAccount({action:"logout"});
      leaveLobby();
      // Discard cached protected routes and stop the game's timers and audio.
      replaceWithLogin(() => { lock.current = false; setPending(null); });
    } catch (e) { failed(e); lock.current = false; setPending(null); }
  }
  return <section className={styles.account}>
    {profile?.guest
      ? <p className={styles.intro}>在线试玩统一使用 admin 登录。联机身份和单人存档保存在此浏览器。</p>
      : <p className={styles.intro}>修改游戏账号或密码后，在其他设备上也使用新资料登录。当前对局保存在此浏览器。</p>}
    {profile?.guest ? null : profile ? <form onSubmit={save} className={styles.form} onInput={() => { setError(""); setNotice(""); }}>
      <label className="setup-field">账号<input autoComplete="username" autoCapitalize="none" spellCheck={false} required maxLength={32} value={name} onChange={e=>setName(e.target.value)}/></label>
      <label className="setup-field">当前密码<input type="password" name="currentPassword" autoComplete="current-password" required maxLength={128}/></label>
      <label className="setup-field">新密码<input type="password" name="newPassword" autoComplete="new-password" minLength={8} maxLength={128} placeholder="至少 8 位；仅改账号可留空"/></label>
      <label className="setup-field">确认新密码<input type="password" name="confirmation" autoComplete="new-password" maxLength={128}/></label>
      <button className="primary-button" disabled={pending !== null} type="submit">{pending === "change" ? "正在保存…" : "保存更改"}</button>
    </form> : !error ? <p role="status">正在读取账号…</p> : <button className="secondary-button" onClick={()=>setAttempt(n=>n+1)}>重新读取</button>}
    {error && <p role="alert" className={styles.error}>{error}</p>}
    {notice && <p role="status" className={styles.success}>{notice}</p>}
    <div className={styles.leave}>
      <span>退出后仍可继续本机存档</span>
      <button type="button" className="secondary-button" disabled={pending !== null} onClick={logout}><LogOut size={17}/>{pending === "logout" ? "正在退出…" : "退出登录"}</button>
    </div>
  </section>;
}
