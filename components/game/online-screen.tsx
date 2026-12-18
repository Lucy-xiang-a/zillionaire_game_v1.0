'use client';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter, useSearchParams } from 'next/navigation';
import { onlineRequest, deviceId, OnlineRequestError } from '@/lib/multiplayer/client';
import { estimateServerTime, onlinePollDelay, projectRoll, type RollPlayback } from '@/lib/multiplayer/timing';
import { purchaseIntent } from '@/lib/multiplayer/rules';
import { BOARD } from '@/lib/game/data';
import { takeJoin } from '@/lib/multiplayer/join-handoff';
import { preloadGame } from '@/lib/game/preload';
import type { RoomView, RoomCommand, RoomSync } from '@/lib/multiplayer/types';
import type { GameAction, GameState } from '@/lib/game/engine';
import FriendRoom from './friend-room';
import { usePageReady } from '../page-transition';
import GameScreen from './game-screen';
import { navigatePage } from '@/lib/page-navigation';

type Snapshot = { view: RoomView; serverOffset: number; playback?: RollPlayback };
type Pending = { type: 'roll' | 'buy'; id: string; syncing: boolean };

function useServerClock(offset: number) {
    const [tick, setTick] = useState(() => Date.now());
    useEffect(() => {
        const timer = setInterval(() => setTick(Date.now()), 1000);
        return () => clearInterval(timer);
    }, []);
    return tick + offset;
}

function RoomLobby({ snapshot, ...props }: {
    snapshot: Snapshot;
} & Omit<React.ComponentProps<typeof FriendRoom>, 'view' | 'now'>) {
    const now = useServerClock(snapshot.serverOffset);
    return <FriendRoom {...props} view={snapshot.view} now={now}/>;
}

function RoomStatus({ snapshot, busy, error, onBack, onClaim, onLeave }: {
    snapshot: Snapshot;
    busy: boolean;
    error: string;
    onBack: () => void;
    onClaim: () => void;
    onLeave: () => void;
}) {
    const { view } = snapshot;
    const now = useServerClock(snapshot.serverOffset);
    const member = view.members.find(m => m.seatId === view.viewerSeatId);
    const remaining = Math.ceil((view.deadline - now) / 1000);
    const playing = view.status === 'playing';
    return <div className={`online-status ${playing && remaining <= 30 ? 'is-urgent' : ''}`} role="status">
        <span>房间 {view.code} · {error || (view.pausedAt ? '全员离线后暂停，正在恢复' : busy ? '正在提交…' : '已连接')}{playing && remaining > 0 ? ` · 决策剩余 ${remaining}秒` : ''}</span>
        <span>{view.members.filter(m => m.left || m.takeover).map(m => `${m.name}：${m.left ? '已退出 / 电脑接替' : '临时托管'}`).join(' · ')}</span>
        <button onClick={onBack}>大厅</button>
        {!view.canControl && !member?.left && <button onClick={onClaim}>在此设备操作</button>}
        <button onClick={onLeave}>退出房间</button>
    </div>;
}

export default function OnlineScreen() {
    const params = useSearchParams(), roomId = params.get('room');
    const router = useRouter();
    const [received, setReceived] = useState<Snapshot | null>(null);
    const [error, setError] = useState('');
    const [busy, setBusy] = useState(false);
    const [pending, setPending] = useState<Pending | null>(null);
    const [syncRttMs, setSyncRttMs] = useState<number>();
    const [catchingUp, setCatchingUp] = useState(false);
    const [openAt, setOpenAt] = useState<number | null>(null);
    const lastSync = useRef(0);
    const current = useRef<Snapshot | null>(null);
    const locked = useRef(false);
    const activeCommand = useRef<Pending | null>(null);
    const retryPurchase = useRef<Pick<RoomCommand, 'id' | 'purchase'> | null>(null);
    const confirmAfter = useRef(0);
    const wakeSync = useRef<() => void>(() => {});
    const snapshot = received?.view.id === roomId ? received : null;
    const view = snapshot?.view;
    const connectionError = roomId ? error : '没有找到房间。';
    usePageReady('/online', Boolean(view ? !view.game : connectionError));

    const connected = useCallback((at: number) => {
        if (lastSync.current && at - lastSync.current > 3000) setCatchingUp(true);
        lastSync.current = at;
        setError('');
    }, []);

    const accept = useCallback((incoming: RoomView, sentAt: number, at = performance.now()) => {
        if (incoming.id !== roomId) return;
        const previous = current.current?.view.id === roomId ? current.current : null;
        if (previous && (incoming.revision < previous.view.revision ||
            (incoming.revision === previous.view.revision && incoming.serverNow <= previous.view.serverNow))) return;
        const serverAtReceipt = estimateServerTime(incoming.serverNow, at - sentAt);
        const sameGame = previous?.view.game && incoming.gameRevision !== undefined &&
            previous.view.gameRevision === incoming.gameRevision && (incoming.game || incoming.gameUnchanged);
        const game = sameGame ? previous.view.game : incoming.game;
        if (incoming.gameUnchanged && !game) return;
        const roll = game?.phase === 'moving' ? incoming.timeline : undefined;
        const existing = previous?.playback;
        const playback = roll
            ? existing && existing.roll.id === roll.id && existing.roll.start === roll.start
                ? existing
                : projectRoll(roll, serverAtReceipt, at, existing?.roll.id === roll.id ? existing.previewId : activeCommand.current?.type === 'roll' &&
                    previous?.view.game?.phase === 'roll' && previous.view.turn === incoming.turn &&
                    previous.view.viewerSeatId === game?.players[game.currentPlayerIndex]?.id
                    ? activeCommand.current.id : undefined)
            : undefined;
        const next = {
            view: { ...incoming, game },
            serverOffset: serverAtReceipt + (performance.now() - at) - Date.now(),
            playback,
        };
        current.current = next;
        setReceived(next);
        connected(at);
    }, [connected, roomId]);

    useEffect(() => {
        if (!roomId) return;
        void preloadGame();
        const controller = new AbortController();
        let polling = false;
        let timer: ReturnType<typeof setTimeout>;
        let failures = 0;
        let renderedSampleAt = -Infinity;
        const handoff = takeJoin(roomId);
        if (handoff) accept(handoff.view, handoff.sentAt, handoff.receivedAt);
        async function poll() {
            if (controller.signal.aborted || polling || document.hidden) return;
            polling = true;
            const start = performance.now();
            const plannedArrival = current.current?.playback?.arrivesAt;
            let remainingOnServer: number | undefined;
            try {
                if (!locked.current) {
                    const candidate = current.current?.view;
                    const previous = candidate?.id === roomId ? candidate : undefined;
                    const result = await onlineRequest<RoomSync>({
                        op: 'sync', roomId, revision: previous?.revision,
                        gameRevision: previous?.game ? previous.gameRevision : undefined,
                    }, controller.signal);
                    if (controller.signal.aborted) return;
                    const at = performance.now();
                    if ('unchanged' in result) connected(at);
                    else accept(result, start, at);
                    if (current.current?.playback) remainingOnServer = current.current.playback.roll.end - result.serverNow;
                    if (confirmAfter.current && start >= confirmAfter.current) {
                        confirmAfter.current = 0;
                        activeCommand.current = null;
                        setPending(null);
                    }
                    if (at - renderedSampleAt >= 1500) {
                        renderedSampleAt = at;
                        setSyncRttMs(Math.round(at - start));
                    }
                    failures = 0;
                }
            } catch (e) {
                if (!controller.signal.aborted) setError(e instanceof Error ? e.message : '连接失败');
                failures++;
            } finally {
                polling = false;
                if (!controller.signal.aborted && !document.hidden) {
                    const snapshot = current.current;
                    const elapsed = performance.now() - start;
                    const untilArrival = snapshot?.playback ? snapshot.playback.arrivesAt - performance.now() : null;
                    const crossedArrivalInFlight = plannedArrival !== undefined && start < plannedArrival &&
                        untilArrival !== null && untilArrival <= 0;
                    const delay = confirmAfter.current && start < confirmAfter.current ? 0
                        : failures ? Math.min(8000, 500 * 2 ** failures)
                        : locked.current ? 100
                        : crossedArrivalInFlight && (remainingOnServer ?? 0) <= 0 ? 0
                        : onlinePollDelay(snapshot?.view.status, untilArrival !== null && untilArrival <= 0 &&
                            remainingOnServer !== undefined && remainingOnServer > 0 ? remainingOnServer : untilArrival, elapsed);
                    timer = setTimeout(poll, delay);
                }
            }
        }
        void poll();
        const visible = () => { clearTimeout(timer); void poll(); };
        wakeSync.current = visible;
        document.addEventListener('visibilitychange', visible);
        return () => {
            controller.abort();
            clearTimeout(timer);
            wakeSync.current = () => {};
            document.removeEventListener('visibilitychange', visible);
        };
    }, [accept, connected, roomId]);

    useEffect(() => {
        if (!catchingUp) return;
        const timer = setTimeout(() => setCatchingUp(false), 400);
        return () => clearTimeout(timer);
    }, [catchingUp]);

    const notBefore = view?.notBefore;
    const serverOffset = snapshot?.serverOffset ?? 0;
    const alreadyOpen = Boolean(view && view.serverNow >= view.notBefore);
    useEffect(() => {
        if (notBefore === undefined || alreadyOpen) return;
        const timer = setTimeout(() => setOpenAt(notBefore), Math.max(0, notBefore - (Date.now() + serverOffset)));
        return () => clearTimeout(timer);
    }, [notBefore, serverOffset, alreadyOpen]);

    const send = useCallback(async (data: Partial<RoomCommand>) => {
        const previous = current.current?.view;
        if (!previous || previous.id !== roomId || locked.current || confirmAfter.current) return;
        const me = previous.members.find(m => m.seatId === previous.viewerSeatId);
        if (!me) return;
        const rolling = data.type === 'roll';
        const buying = data.type === 'buy';
        const player = previous.game?.players[previous.game.currentPlayerIndex];
        const assetId = buying && player ? BOARD[player.position].assetId : undefined;
        const purchase = assetId ? purchaseIntent(previous, assetId) : undefined;
        if (buying && !purchase) return;
        const retry = retryPurchase.current;
        const id = purchase && retry && JSON.stringify(retry.purchase) === JSON.stringify(purchase)
            ? retry.id : crypto.randomUUID();
        const feedback = rolling || buying ? { type: rolling ? 'roll' : 'buy', id, syncing: false } as const : null;
        locked.current = true;
        setBusy(true);
        activeCommand.current = feedback;
        setPending(feedback);
        const previewTimer = rolling && feedback ? setTimeout(() => {
            if (activeCommand.current?.id !== id) return;
            const waiting = { ...feedback, syncing: true };
            activeCommand.current = waiting;
            setPending(waiting);
        }, 2400) : undefined;
        const start = performance.now();
        try {
            const result = await onlineRequest<RoomView & { left?: boolean }>({
                op: 'command', roomId: previous.id,
                command: { ...data, id, revision: previous.revision, device: deviceId(), epoch: me.epoch, ...(purchase ? { purchase } : {}) },
            });
            if (buying) retryPurchase.current = null;
            if (result.left || data.type === 'leave') {
                navigatePage('/modes', () => router.push('/modes'));
                return;
            }
            accept(result, start);
        } catch (e) {
            if (e instanceof OnlineRequestError && e.view) {
                accept(e.view, start);
                if (buying) retryPurchase.current = null;
            } else if (feedback) {
                confirmAfter.current = performance.now();
                activeCommand.current = { ...feedback, syncing: true };
                setPending(activeCommand.current);
                if (purchase) retryPurchase.current = { id, purchase };
            }
            setError(confirmAfter.current ? '正在核对操作结果…' : e instanceof Error ? e.message : '操作提交失败');
        } finally {
            clearTimeout(previewTimer);
            locked.current = false;
            setBusy(false);
            if (!confirmAfter.current) {
                activeCommand.current = null;
                setPending(null);
            }
            if (confirmAfter.current || buying) wakeSync.current();
        }
    }, [accept, roomId, router]);

    const sendAction = useCallback((action: GameAction) => { void send(action); }, [send]);
    const publicGame = view?.game;
    const game = useMemo(() => publicGame ? {
        ...publicGame,
        decks: {
            news: { drawPile: Array.from({ length: publicGame.deckCounts.news }, (_, i) => `hidden-${i}`), discard: [] },
            chance: { drawPile: Array.from({ length: publicGame.deckCounts.chance }, (_, i) => `hidden-${i}`), discard: [] },
        },
    } as GameState : undefined, [publicGame]);
    if (!snapshot || !view)
        return <main className="online-room"><h1>正在连接好友房间…</h1><p role="alert">{connectionError}</p><a href="/modes">返回大厅</a></main>;
    const me = view.members.find(m => m.seatId === view.viewerSeatId)!;
    const activeSeat = view.members.find(m => m.seatId === game?.players[game.currentPlayerIndex]?.id);
    const canAct = Boolean(game && game.phase !== 'moving' && view.canControl && !me.takeover && !me.left &&
        game.players[game.currentPlayerIndex].id === me.seatId && (alreadyOpen || openAt === notBefore) && !busy && !pending && !error);
    const back = () => navigatePage('/modes', () => router.push('/modes', { scroll: false }));
    const leave = () => {
        const message = view.status === 'waiting' ? '确定退出这个好友房间？' : '离开后本局将永久交给电脑，确定退出？';
        if (confirm(message)) void send({ type: 'leave' });
    };
    if (!game)
        return <RoomLobby key={view.id} snapshot={snapshot} me={me} busy={busy}
            error={error} send={send} onBack={back} onLeave={leave}/>;
    return <>
        <RoomStatus snapshot={snapshot} error={error} busy={busy} onBack={back} onLeave={leave} onClaim={() => void send({ type: 'claim' })}/>
        <GameScreen remote={{ game, viewerSeatId: me.seatId, canAct, send: sendAction,
            activeTurnDelegated: Boolean(activeSeat?.takeover || activeSeat?.left),
            rollRequest: pending?.type === 'roll' ? pending : undefined,
            purchasePending: pending?.type === 'buy' ? pending.syncing ? 'syncing' : 'sending' : undefined,
            syncRttMs,
            playback: snapshot.playback, eventDraw: view.eventDraw, audioActive: !catchingUp, serverOffset, eliminated: view.eliminated }}/>
        {view.status === 'finished' && <div className="online-status online-result-actions">
            {view.isHost && <button onClick={() => send({ type: 'rematch' })}>再来一局</button>}
            <button onClick={() => navigatePage('/records', () => router.push('/records'))}>查看战绩</button>
        </div>}
    </>;
}
