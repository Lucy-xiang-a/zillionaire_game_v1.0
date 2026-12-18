import type { GameState } from './engine.ts';
import { matchRanking } from './results.ts';
export type LocalRecord = {
    id: string;
    ended: number;
    won: boolean;
    rows: ReturnType<typeof matchRanking>;
};
export function recordsKey() { return 'zillionaire:single-results:' + (localStorage.getItem('zillionaire:stats-scope') ?? 'offline'); }
export function localRecords(): LocalRecord[] { try {
    return JSON.parse(localStorage.getItem(recordsKey()) ?? '[]');
}
catch {
    return [];
} }
export function beginLocalMatch() { const id = crypto.randomUUID(); localStorage.setItem('zillionaire:single-match-id', id); localStorage.setItem('zillionaire:single-eliminated', '[]'); return id; }
export function finishLocalMatch(game: GameState) { if (game.phase !== 'finished')
    return; const id = localStorage.getItem('zillionaire:single-match-id'); if (!id)
    return; const rows = localRecords(); if (rows.some(r => r.id === id))
    return; const human = game.players.find(p => p.controller === 'human'); rows.unshift({ id, ended: Date.now(), won: human?.id === game.winnerId, rows: matchRanking(game, JSON.parse(localStorage.getItem('zillionaire:single-eliminated') ?? '[]')) }); localStorage.setItem(recordsKey(), JSON.stringify(rows)); }
