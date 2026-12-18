import { netWorth, type GameState } from './engine.ts';
export function matchRanking(game: GameState, eliminated: string[] = []) {
    const rows = game.players.map(p => ({ ...p, netWorth: netWorth(game, p.id), properties: Object.values(game.holdings).filter(h => h.ownerId === p.id).length }));
    rows.sort((a, b) => a.id === game.winnerId ? -1 : b.id === game.winnerId ? 1 : Number(a.bankrupt) - Number(b.bankrupt) || (a.bankrupt ? eliminated.indexOf(b.id) - eliminated.indexOf(a.id) : b.netWorth - a.netWorth || b.cash - a.cash));
    return rows.map((p, i) => ({ ...p, rank: i > 0 && !p.bankrupt && p.id !== game.winnerId && !rows[i - 1].bankrupt && rows[i - 1].id !== game.winnerId && p.netWorth === rows[i - 1].netWorth && p.cash === rows[i - 1].cash ? rows.findIndex(q => q.netWorth === p.netWorth && q.cash === p.cash && !q.bankrupt && q.id !== game.winnerId) + 1 : i + 1 }));
}
