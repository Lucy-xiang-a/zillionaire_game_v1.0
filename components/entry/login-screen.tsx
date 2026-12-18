"use client";

import { useEffect, useRef, useState, type FormEvent } from "react";
import styles from "./login-screen.module.css";
import { EntryBrand, EntryCard } from "./entry-card";
import { gameAccount, rememberAccount, REMEMBERED_ACCOUNT, type AccountInfo } from "@/lib/game-account-client";
import { PUBLIC_LOGIN } from "@/lib/game/public-login";

export interface LoginScreenProps {
  onEnter: (onFailure: () => void) => void;
  offlineDemo?: {account: string; password: string};
}

export function LoginScreen({ onEnter, offlineDemo }: LoginScreenProps) {
  const isOffline = Boolean(offlineDemo);
  const account = useRef<HTMLInputElement>(null);
  const password = useRef<HTMLInputElement>(null);
  const remember = useRef<HTMLInputElement>(null);
  const demoNote = useRef<HTMLElement>(null);
  const entering = useRef(false);
  const [error, setError] = useState("");
  const [info, setInfo] = useState<AccountInfo | null>(null);
  const [waiting, setWaiting] = useState(false);
  const [showPassword, setShowPassword] = useState(false);

  useEffect(() => {
    try {
      const savedName = localStorage.getItem(REMEMBERED_ACCOUNT);
      if (savedName && (isOffline || savedName === PUBLIC_LOGIN.account) && account.current && remember.current) {
        if (!account.current.value) account.current.value = savedName;
        remember.current.checked = true;
      }
    } catch { /* Remembering the name is optional. */ }
    const controller = new AbortController();
    void gameAccount(undefined, controller.signal).then(profile => {
      setInfo(profile);
      if (profile.custom && account.current && !account.current.value && (isOffline || profile.username === PUBLIC_LOGIN.account)) {
        account.current.value = profile.username;
      }
    }).catch(() => {});
    return () => controller.abort();
  }, [isOffline]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (entering.current) return;
    const username = account.current?.value.trim() ?? "";
    entering.current = true; setWaiting(true); setError("");
    try {
      const profile = await gameAccount({action:"login", username, password:password.current?.value ?? ""});
      if (!profile.authenticated) throw new Error("登录未完成，请重试。");
      rememberAccount(remember.current?.checked ? profile.username : null);
      onEnter(() => { entering.current = false; setWaiting(false); });
    } catch (cause) {
      entering.current = false; setWaiting(false);
      setError(cause instanceof TypeError ? "网络未连接，请稍后再试。" : cause instanceof Error ? cause.message : "登录未完成，请重试。");
      password.current?.focus();
    }
  }

  return (
    <EntryCard labelId="entry-title">
      <EntryBrand kind="login" title="超级地产大亨" subtitle="开启你的财富之旅"/>
      <div className={styles.actions}>

        <form className={styles.form} onSubmit={submit}
          onInput={() => { if (error) setError(""); }}>
          <div className={styles.field}>
            <label htmlFor="entry-account">游戏账号</label>
            <input id="entry-account" name="username" ref={account} type="text" autoCapitalize="none"
              autoCorrect="off" spellCheck={false} autoComplete="username" required
              maxLength={32} placeholder={offlineDemo ? "输入大亨账号" : "admin"}
              aria-describedby={error ? "entry-error" : undefined} />
          </div>
          <div className={styles.field}>
            <label htmlFor="entry-password">登录密码</label>
            <div className={styles.password}>
              <input id="entry-password" name="password" ref={password} type={showPassword ? "text" : "password"}
                autoCapitalize="none" autoCorrect="off" autoComplete="current-password" spellCheck={false}
                required maxLength={128} placeholder="••••••••"
                aria-describedby={error ? "entry-error" : undefined} />
              <button type="button" className={styles.eye} aria-label={showPassword ? "隐藏密码" : "显示密码"}
                aria-pressed={showPassword} onClick={() => setShowPassword(!showPassword)}>
                <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" aria-hidden="true">
                  <path d="M2 12s3.7-6.1 10-6.1S22 12 22 12s-3.7 6.1-10 6.1S2 12 2 12Z" />
                  <circle cx="12" cy="12" r="2.5" />{showPassword && <path d="m3.4 3.4 17.2 17.2" />}
                </svg>
              </button>
            </div>
          </div>
          <div className={styles.options}>
            <label><input ref={remember} type="checkbox" onChange={event => {
              if (!event.target.checked) {
                rememberAccount(null);
              }
            }} />记住我</label>
            <button type="button" onClick={() => {
              demoNote.current?.focus({ preventScroll: true });
              demoNote.current?.scrollIntoView({ block: "nearest" });
            }}>{offlineDemo && !info?.custom ? "演示账号" : "账号说明"}</button>
          </div>
          <aside ref={demoNote} tabIndex={-1} aria-label="账号提示" className={styles.demo}>
            <p className={styles.demoTitle}>{offlineDemo ? (info?.custom ? "本机账号" : "首次体验") : "好友试玩"}</p>
            {offlineDemo ? (info && !info.custom
              ? <dl><div><dt>测试用户</dt><dd>{offlineDemo.account}</dd></div>
                <div><dt>测试密码</dt><dd>{offlineDemo.password}</dd></div></dl>
              : <p>{info ? "请在游戏内「账号设置」里修改账号、密码或退出登录。" : "使用本机游戏账号登录。"}</p>)
              : <dl><div><dt>统一账号</dt><dd>{PUBLIC_LOGIN.account}</dd></div>
                <div><dt>登录密码</dt><dd>{PUBLIC_LOGIN.password}</dd></div></dl>}
          </aside>
          {error && <p id="entry-error" className={styles.error} role="alert">
            {error}
          </p>}
          <button className={styles.enter} type="submit" disabled={waiting} aria-busy={waiting}>{waiting ? "正在进入…" : "进入游戏"}</button>
        </form>
      </div>
    </EntryCard>
  );
}

export default LoginScreen;
