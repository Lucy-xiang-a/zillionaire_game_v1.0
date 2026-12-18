import { ASSETS, BOARD } from "./data.ts";
import type { GameState } from "./engine.ts";

export const UNOWNED_BORDER = "#929a98";
export const PAWN_BODY_SCALE = 0.66;
export const BUILDING_PARCEL = { x: 0.48, z: -0.48, width: 0.26, depth: 0.26 } as const;

export type ArtworkRegion = { x: number; y: number; width: number; height: number; turns: number };
const columns: Record<string, [number, number]> = {
  "0.085": [0.030, 0.137], "0.180": [0.139, 0.222], "0.265": [0.224, 0.306],
  "0.363": [0.308, 0.417], "0.462": [0.419, 0.502], "0.546": [0.504, 0.588],
  "0.645": [0.592, 0.699], "0.743": [0.701, 0.783], "0.827": [0.785, 0.869],
  "0.924": [0.872, 0.978],
};
const rows: Record<string, [number, number]> = {
  "0.090": [0.020, 0.161], "0.220": [0.165, 0.274], "0.330": [0.277, 0.386],
  "0.348": [0.277, 0.418], "0.441": [0.389, 0.497], "0.552": [0.500, 0.607],
  "0.646": [0.577, 0.716], "0.662": [0.610, 0.716], "0.775": [0.719, 0.823],
  "0.903": [0.825, 0.975],
};

/** Both copies of each event space sample exactly the same original artwork. */
export function tileArtwork(index: number): ArtworkRegion {
  const requested = BOARD[index];
  const tile = requested.type === "news"
    ? BOARD.find((entry) => entry.id === "news-south")!
    : requested.type === "chance"
      ? BOARD.find((entry) => entry.id === "chance-west")!
      : requested;
  const [left, right] = columns[tile.x.toFixed(3)];
  const [top, bottom] = rows[tile.y.toFixed(3)];
  const turns = tile.y < 0.42 ? (tile.x === 0.085 ? 3 : tile.x === 0.924 ? 1 : 2)
    : tile.x === 0.085 && tile.y < 0.825 ? 3
      : tile.x === 0.924 && tile.y < 0.825 ? 1 : 0;
  return { x: left, y: top, width: right - left, height: bottom - top, turns };
}

export function artworkUV(region: ArtworkRegion, u: number, v: number): [number, number] {
  let x = u;
  let y = 1 - v;
  for (let i = 0; i < region.turns; i++) [x, y] = [y, 1 - x];
  return [region.x + x * region.width, 1 - region.y - y * region.height];
}

export function tileOwnership(game: GameState, index: number) {
  const tile = BOARD[index];
  const holding = tile.assetId ? game.holdings[tile.assetId] : undefined;
  const owner = holding ? game.players.find((player) => player.id === holding.ownerId) : undefined;
  const ownerLabel = owner ? owner.controller === "human" && game.players.filter(p=>p.controller==="human").length===1 ? "你" : owner.name.replace(/^电脑·/, "") : "待售";
  const levelLabel = tile.assetId && ASSETS[tile.assetId].kind === "property" && holding
    ? holding.level === 0 ? "空地" : `${holding.level}级` : "";
  return {
    holding, owner, ownerLabel, levelLabel,
    border: owner?.color ?? UNOWNED_BORDER,
    label: owner ? `${ownerLabel}${levelLabel ? ` · ${levelLabel}` : ""}${holding?.mortgaged ? " · 抵押" : ""}` : tile.assetId ? "待售" : "",
  };
}

/** Visual-only squash: the position and duration used by the camera never change. */
export function pawnSquash(progress: number, active: boolean) {
  const t = Math.max(0, Math.min(1, progress));
  let y = 1;
  if (active && t > 0 && t < 1) {
    y = t < 0.13 ? 1 - 0.20 * Math.sin(t / 0.13 * Math.PI)
      : t < 0.76 ? 1 + 0.16 * Math.sin((t - 0.13) / 0.63 * Math.PI)
        : 1 - 0.25 * Math.sin((t - 0.76) / 0.24 * Math.PI * 2) * (1 - (t - 0.76) / 0.24);
  }
  const x = 1 / Math.sqrt(y);
  return { x, y, z: x };
}

// Face order and orientations match the existing settled dice result.
export const DICE_FACE_VALUES = [3, 4, 1, 6, 2, 5] as const;
export const DICE_POINTS: Record<number, [number, number][]> = {
  1: [[0, 0]], 2: [[-1, -1], [1, 1]], 3: [[-1, -1], [0, 0], [1, 1]],
  4: [[-1, -1], [1, -1], [-1, 1], [1, 1]],
  5: [[-1, -1], [1, -1], [0, 0], [-1, 1], [1, 1]],
  6: [[-1, -1], [-1, 0], [-1, 1], [1, -1], [1, 0], [1, 1]],
};
