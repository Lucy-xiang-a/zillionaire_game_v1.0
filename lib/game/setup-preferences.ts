import type { AIDifficulty, GameState } from "./engine";
import { normalizeGameState } from "./storage.ts";
export const SAVE_KEY = "zillionaire:local-game";
export const SETTINGS_KEY = "zillionaire:new-game-settings";
export type SetupState = {color?:import("./seats").PawnColor;humanName:string; opponentCount:number; aiDifficulty:AIDifficulty};
export const DEFAULT_SETUP: SetupState = {color:"red",humanName:"玩家",opponentCount:3,aiDifficulty:"standard"};
export const difficultyLabels: Record<AIDifficulty,string> = {easy:"入门",standard:"标准",hard:"挑战"};
export function readSavedGame(): GameState | null {
  try {
    const value = localStorage.getItem(SAVE_KEY);
    return value ? normalizeGameState(JSON.parse(value), secureRandom) : null;
  } catch {
    return null;
  }
}

export function setupFromSave(game: GameState): SetupState {
  return {color:(["red","green","blue","yellow"] as const)[["#e95745","#42956d","#4486da","#e5b748"].indexOf(game.players[0].color)]??"red",humanName:game.players[0].name,opponentCount:game.players.length-1,
    aiDifficulty:game.players.find(p=>p.controller==="ai")?.aiDifficulty??"standard"};
}
export function readSetupPreferences(): SetupState {
  try {
    const v = JSON.parse(localStorage.getItem(SETTINGS_KEY) ?? "null");
    if (!v || typeof v !== "object") return DEFAULT_SETUP;
    return {color: ["red","green","blue","yellow"].includes(v.color)?v.color:"red",humanName: typeof v.humanName==="string" ? v.humanName : DEFAULT_SETUP.humanName,
      opponentCount:Math.min(3,Math.max(1,Math.trunc(Number(v.opponentCount))||3)),
      aiDifficulty:Object.hasOwn(difficultyLabels,v.aiDifficulty) ? v.aiDifficulty : "standard"};
  } catch { return DEFAULT_SETUP; }
}
export function secureRandom() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 0x1_0000_0000;
}
