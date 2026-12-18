"use client";

import { PageTransitionController } from "./page-transition";

export const pageTransition = new PageTransitionController();
const HANDOFF_KEY = "zillionaire:page-handoff";

export function navigatePage(destination: string, navigate: () => void | Promise<void>, onFailure?: () => void) {
  return pageTransition.begin(destination, navigate, onFailure);
}

export function replaceWithLogin(onFailure?: () => void) {
  return pageTransition.redirect("/", () => {
    try { sessionStorage.setItem(HANDOFF_KEY, JSON.stringify({ path: "/", at: Date.now() })); } catch { /* Optional visual handoff. */ }
    window.location.replace("/");
  }, () => { clearPageHandoff(); onFailure?.(); });
}

export function clearPageHandoff() {
  // The server-rendered cover is already present before hydration. The marker
  // is deliberately one-shot and contains no credentials or match data.
  try { sessionStorage.removeItem(HANDOFF_KEY); } catch { /* Optional. */ }
}
