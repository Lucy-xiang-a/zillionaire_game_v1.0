// A local demo entrance, not an authentication boundary. Sites controls access.
const SESSION_KEY = "zillionaire:entered";
let entered = false;
export function enterLobby() {
  entered = true;
  try { sessionStorage.setItem(SESSION_KEY, "1"); } catch { /* Private browsing can use memory. */ }
}
export function hasEnteredLobby() {
  try { return entered || sessionStorage.getItem(SESSION_KEY) === "1"; } catch { return entered; }
}
export const SIGNED_OUT_KEY = "zillionaire:last-signout";
export function leaveLobby(broadcast = true) {
  entered = false;
  try { sessionStorage.removeItem(SESSION_KEY); } catch { /* memory fallback */ }
  if (broadcast) {
    try { localStorage.setItem(SIGNED_OUT_KEY, crypto.randomUUID()); } catch { /* optional cross-tab notice */ }
  }
}
