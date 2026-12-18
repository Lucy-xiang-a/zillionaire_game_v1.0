"use client";

import { loadBoardImage } from './board-images';
import { EVENT_DECKS } from './event-cards';

let pending: Promise<unknown> | undefined;
export function preloadGame() {
  if (pending) return pending;
  for (const path of ["/game/board-map.webp", "/game/board-paper.webp", EVENT_DECKS.news.backImage, EVENT_DECKS.chance.backImage]) {
    void loadBoardImage(path).catch(() => { /* The board can retry the request on entry. */ });
  }
  pending = Promise.all([import("@/components/game/game-screen"), import("@/components/game/board")])
    .catch(() => { pending = undefined; /* Actual navigation retains its own retry UI. */ });
  return pending;
}
