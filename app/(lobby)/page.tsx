"use client";
import { useRouter } from "next/navigation";
import LoginScreen from "@/components/entry/login-screen";
import { enterLobby } from "@/lib/entry-session";
import { navigatePage } from "@/lib/page-navigation";
import { usePageReady } from "@/components/page-transition";

export default function Entry() {
  const router = useRouter();
  usePageReady("/", true);
  return <LoginScreen onEnter={onFailure => {
    enterLobby();
    // Protected routes must not cache the pre-login redirect.
    router.prefetch("/modes");
    const code=new URLSearchParams(location.search).get("room");
    if(code)sessionStorage.setItem("zillionaire:invite",code);
    if (!navigatePage("/modes", () => router.push("/modes", {scroll: false}), onFailure)) onFailure();
  }}/>;
}
