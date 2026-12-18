'use client';
import { useEffect, useState } from 'react';
import { onlineRequest } from '@/lib/multiplayer/client';
import { localRecords, type LocalRecord } from '@/lib/game/local-records';
import { usePageReady } from '../page-transition';
type Stats = {
    name: string;
    games: number;
    wins: number;
    exits: number;
    you: boolean;
};
export default function RecordsScreen() { const [local, setLocal] = useState<LocalRecord[]>([]), [online, setOnline] = useState<Stats[]>([]), [error, setError] = useState(''); usePageReady('/records', true); useEffect(() => { queueMicrotask(() => setLocal(localRecords())); void onlineRequest<{
    stats: Stats[];
}>({ op: 'stats' }).then(r => setOnline(r.stats)).catch(e => setError(e.message)); }, []); return <main className="online-room"><a href="/modes">‹ 返回模式大厅</a><h1>我的战绩</h1><section><h2>单人 · 本机记录</h2><p>{local.length} 场 · {local.filter(r => r.won).length} 胜 · 胜率 {local.length ? Math.round(local.filter(r => r.won).length / local.length * 100) : 0}%</p>{local.slice(0, 10).map(r => <p key={r.id}>{new Date(r.ended).toLocaleString()} · {r.won ? '获胜' : '结束'} · {r.rows[0]?.name} 第一</p>)}</section><section><h2>联机 · 同场好友排行榜</h2><p>仅展示与你完成过比赛的人；战绩包含其全部有效联机比赛。</p><div className="results-scroll"><table><thead><tr><th>名次</th><th>玩家</th><th>胜场</th><th>场次</th><th>胜率</th><th>退出</th></tr></thead><tbody>{online.map((r, i) => <tr key={i}><td>{i && r.wins === online[i - 1].wins && r.games === online[i - 1].games ? online.findIndex(p => p.wins === r.wins && p.games === r.games) + 1 : i + 1}</td><td>{r.name}{r.you ? '（你）' : ''}</td><td>{r.wins}</td><td>{r.games}</td><td>{Math.round(r.wins / r.games * 100)}%</td><td>{r.exits}</td></tr>)}</tbody></table></div>{!online.length && <p>完成第一场有效联机比赛后显示。</p>}{error && <p role="alert">{error}</p>}</section></main>; }
