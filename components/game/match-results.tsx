'use client';
import { matchRanking } from '@/lib/game/results';
import type { GameState } from '@/lib/game/engine';
export default function MatchResults({ game, eliminated = [] }: {
    game: GameState;
    eliminated?: string[];
}) { return <section className="match-results"><h2>本局排行榜</h2><div className="results-scroll"><table><thead><tr><th>名次</th><th>玩家</th><th>现金</th><th>净资产</th><th>地产</th></tr></thead><tbody>{matchRanking(game, eliminated).map(p => <tr key={p.id}><td>{p.rank}</td><td><i style={{ color: p.color }}>●</i> {p.name}{p.bankrupt ? ' · 破产' : ''}</td><td>¥{p.cash.toLocaleString()}</td><td>¥{p.netWorth.toLocaleString()}</td><td>{p.properties}</td></tr>)}</tbody></table></div></section>; }
