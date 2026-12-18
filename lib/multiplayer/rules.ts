import { createGame, currentPlayer, getPurchaseOption, reduceGame, type GameAction } from '../game/engine.ts';
import { chooseAIAction } from '../game/ai.ts';
import { settlementDuration } from '../game/settlement.ts';
import { PAWN_COLORS } from '../game/seats.ts';
import { ONLINE_DICE_MS, ONLINE_ROLL_LEAD_MS, onlineArrivalTime } from './timing.ts';
import type { PurchaseIntent, Room, RoomCommand, RoomView } from './types.ts';
export const random = () => crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
export function roomStartBlocker(members: readonly Pick<Room['members'][number], 'epoch' | 'ready'>[]) {
    if (members.length < 2)
        return '添加一位电脑或邀请一位好友即可开局';
    if (members.length > 4)
        return '房间最多 4 席';
    const unready = members.filter(member => member.epoch !== 0 && !member.ready).length;
    return unready ? `还有 ${unready} 位玩家未准备` : null;
}

export function makeRoom(userId: string, name: string, device: string, now: number): Room {
    const id = crypto.randomUUID();
    return { id, code: Array.from({ length: 8 }, () => 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'[Math.floor(random() * 32)]).join(''), host: userId, status: 'waiting', members: [{ seatId: crypto.randomUUID(), userId, name: name.trim().slice(0, 12) || '玩家', color: PAWN_COLORS[0].value, ready: false, joined: now, seen: now, device, epoch: 1, left: false, takeover: false }], difficulty: 'standard', turn: 1, deadline: 0, notBefore: 0, activity: now, eliminated: [], matchId: crypto.randomUUID() };
}
export function publicRoom(room: Room, revision: number, userId: string, device: string, now: number, knownGameRevision?: number): RoomView {
    const me = room.members.find(m => m.userId === userId);
    if (!me)
        throw Error('你不在此房间');
    const { game, members, host, ...rest } = room;
    const gameUnchanged = Boolean(game && room.gameRevision !== undefined && room.gameRevision === knownGameRevision);
    const visible = game && !gameUnchanged ? (({ decks, ...g }) => ({ ...g, deckCounts: { news: decks.news.drawPile.length || decks.news.discard.length, chance: decks.chance.drawPile.length || decks.chance.discard.length } }))(game) : undefined;
    const publicMembers = members.map(({ seatId, name, color, ready, joined, seen, epoch, left, takeover }) =>
        ({ seatId, name, color, ready, joined, seen, epoch, left, takeover }));
    return { ...rest, isHost: host === userId, revision, serverNow: now, viewerSeatId: me.seatId, canControl: !me.left && me.device === device, members: publicMembers, game: visible, ...(gameUnchanged ? { gameUnchanged: true } : {}) };
}
function stage(room: Room) { const g = room.game!; return `${room.turn}:${g.phase}:${g.event?.stage ?? ''}`; }

export function purchaseIntent(room: Pick<RoomView, 'matchId' | 'turn' | 'gameRevision' | 'game'>, assetId: string): PurchaseIntent | undefined {
    if (room.game?.phase !== 'decision') return undefined;
    return { matchId: room.matchId, turn: room.turn, arrival: room.game.arrivalSequence, gameRevision: room.gameRevision, assetId };
}

export function matchesPurchase(room: Room, intent: PurchaseIntent | undefined) {
    return Boolean(intent && room.status === 'playing' && room.game?.phase === 'decision' &&
        room.matchId === intent.matchId && room.turn === intent.turn && room.gameRevision === intent.gameRevision &&
        room.game.arrivalSequence === intent.arrival && getPurchaseOption(room.game)?.id === intent.assetId);
}

function apply(room: Room, action: GameAction, now: number) {
    const before = room.game!, key = stage(room), oldPlayer = currentPlayer(before).id;
    room.game = reduceGame(before, action);
    if (room.game === before)
        throw Error('当前不能执行此操作');
    room.gameRevision = (room.gameRevision ?? 0) + 1;
    const game = room.game;
    if (action.type === 'draw-event')
        room.eventDraw = { slot: action.slot, start: now, arrival: game.arrivalSequence };
    for (const p of game.players)
        if (p.bankrupt && !room.eliminated.includes(p.id))
            room.eliminated.push(p.id);
    if (action.type === 'roll') {
        const start = now + ONLINE_ROLL_LEAD_MS, move = start + ONLINE_DICE_MS;
        room.timeline = { id: crypto.randomUUID(), start, move, end: onlineArrivalTime(move, game.movementPath.length), from: before.players[before.currentPlayerIndex].position, path: game.movementPath, dice: action.value };
        room.notBefore = room.timeline.end;
    }
    if (currentPlayer(game).id !== oldPlayer) {
        room.turn++;
        const next = room.members.find(m => m.seatId === currentPlayer(game).id)!;
        if (!next.left && now - next.seen < 60000)
            next.takeover = false;
    }
    if (action.type !== 'roll') {
        const next = room.members.find(m => m.seatId === currentPlayer(game).id);
        const aiWait = next && (!next.userId || next.left || next.takeover) ? 1200 : 0;
        const humanAssetDecision = next?.userId && !next.takeover && !next.left &&
            (action.type === 'buy' || (action.type === 'arrive' && game.phase === 'decision'));
        const presentation = humanAssetDecision ? 0 : (action.type === 'draw-event' ? 1050 : 0)
            + settlementDuration(game.cashSequence - before.cashSequence, 1);
        room.notBefore = now + Math.max(aiWait, presentation);
    }
    if (stage(room) !== key)
        room.deadline = room.notBefore + 120000;
    if (game.phase === 'finished') {
        room.status = 'finished';
        room.timeline = undefined;
    }
}
export function advanceRoom(room: Room, now: number) {
    if (room.status === 'waiting') {
        if (now - room.activity >= 1800000)
            room.status = 'expired';
    }
    if(room.status==='finished'){
        const online=room.members.filter(m=>m.userId&&!m.left&&now-m.seen<60000).sort((a,b)=>a.joined-b.joined);
        if(online.length&&!online.some(m=>m.userId===room.host))room.host=online[0].userId!;
        return;
    }
    if (room.status !== 'playing' && room.status !== 'waiting')
        return;
    const humans = room.members.filter(m => m.userId && !m.left), online = humans.filter(m => now - m.seen < 60000);
    if (online.length === 0) {
        room.pausedAt ??= Math.max(...humans.map(m => m.seen), room.activity) + 60000;
        if (now - room.pausedAt >= 86400000)
            room.status = 'expired';
        return;
    }
    if (room.pausedAt) {
        const delay = now - room.pausedAt;
        room.deadline += delay;
        room.notBefore += delay;
        if (room.timeline) {
            room.timeline.start += delay;
            room.timeline.move += delay;
            room.timeline.end += delay;
        }
        delete room.pausedAt;
    }
    if (!online.some(m => m.userId === room.host))
        room.host = online.sort((a, b) => a.joined - b.joined)[0].userId!;
    if (room.status !== 'playing' || !room.game)
        return;
    if (now < room.notBefore)
        return;
    if (room.game.phase === 'moving') {
        apply(room, { type: 'arrive' }, now);
        return;
    }
    const member = room.members.find(m => m.seatId === currentPlayer(room.game!).id)!;
    if (member.userId && (now - member.seen >= 60000 || now >= room.deadline))
        member.takeover = true;
    if (!member.userId || member.left || member.takeover) {
        const ai = structuredClone(room.game);
        ai.players[ai.currentPlayerIndex].controller = 'ai';
        ai.players[ai.currentPlayerIndex].aiDifficulty = member.userId ? 'standard' : room.difficulty;
        const decision = chooseAIAction(ai, random);
        if (decision)
            apply(room, decision.action, now);
    }
}
export function roomCommand(room: Room, userId: string, cmd: RoomCommand, now: number) {
    const me = room.members.find(m => m.userId === userId);
    if (!me)
        throw Error('你不在此房间');
    if (cmd.type === 'claim') {
        if (me.left)
            throw Error('已退出此局');
        me.device = cmd.device;
        me.epoch++;
        return;
    }
    if (me.device !== cmd.device || cmd.epoch !== me.epoch)
        throw Error('请先选择在此设备操作');
    if (cmd.type === 'leave') {
        if (room.status === 'waiting') {
            room.members = room.members.filter(m => m !== me);
            room.members.forEach(m => m.ready = false);
        }
        else {
            me.left = true;
            me.takeover = true;
        }
        const successor=room.members.filter(m=>m.userId&&!m.left&&m!==me&&now-m.seen<60000).sort((a,b)=>a.joined-b.joined)[0];
        if(room.host===userId&&successor)room.host=successor.userId!;
        room.activity = now;
        return;
    }
    if (me.left)
        throw Error('你已退出此局');
    if (cmd.type === 'rematch' && room.status === 'finished') {
        if (room.host !== userId)
            throw Error('只有房主可发起新局');
        room.members = room.members.filter(m => !m.left);
        room.members.forEach(m => { m.ready = !m.userId; m.takeover = false; });
        room.status = 'waiting';
        delete room.game;
        delete room.timeline;
        room.resultSaved = false;
        room.eliminated = [];
        room.turn = 1;
        room.matchId = crypto.randomUUID();
        room.activity = now;
        return;
    }
    if (room.status === 'waiting') {
        const host = room.host === userId;
        if (cmd.type === 'ready') {
            me.ready = Boolean(cmd.ready);
            room.activity = now;
            return;
        }
        if (cmd.type === 'color') {
            const target = cmd.seatId ? room.members.find(m => m.seatId === cmd.seatId) : me;
            if (!target || target !== me && (!host || target.userId))
                throw Error('不能修改他人颜色');
            if (!PAWN_COLORS.some(c => c.value === cmd.color) || room.members.some(m => m !== target && m.color === cmd.color))
                throw Error('此颜色已被占用');
            target.color = cmd.color!;
            if (!target.userId)
                target.name = `电脑·${PAWN_COLORS.find(c => c.value === cmd.color)!.label}`;
        }
        else if (cmd.type === 'name') {
            me.name = cmd.name?.trim().slice(0, 12) || '玩家';
        }
        else if (cmd.type === 'add-ai' && host) {
            if (room.members.length >= 4)
                throw Error('房间已满');
            const color = PAWN_COLORS.find(c => !room.members.some(m => m.color === c.value))!;
            room.members.push({ seatId: crypto.randomUUID(), userId: null, name: `电脑·${color.label}`, color: color.value, ready: true, joined: now, seen: now, device: '', epoch: 0, left: false, takeover: false });
        }
        else if (cmd.type === 'remove-ai' && host) {
            room.members = room.members.filter(m => m.userId || m.seatId !== cmd.seatId);
        }
        else if (cmd.type === 'difficulty' && host && ['easy', 'standard', 'hard'].includes(cmd.difficulty!)) {
            room.difficulty = cmd.difficulty!;
        }
        else if (cmd.type === 'start' && host) {
            const blocker = roomStartBlocker(room.members);
            if (blocker)
                throw Error(blocker);
            const order = [...room.members];
            for (let i = order.length - 1; i > 0; i--) {
                const j = Math.floor(random() * (i + 1));
                [order[i], order[j]] = [order[j], order[i]];
            }
            room.game = createGame({ seats: order.map(m => ({ id: m.seatId, name: m.name, color: m.color, controller: m.userId ? 'human' : 'ai', aiDifficulty: room.difficulty })) }, random);
            room.gameRevision = (room.gameRevision ?? 0) + 1;
            room.status = 'playing';
            room.notBefore = now + 1200;
            room.deadline = now + 121200;
        }
        else
            throw Error('当前房间操作不可用');
        if (room.status === 'waiting')
            room.members.forEach(m => { if (m.userId)
                m.ready = false; });
        room.activity = now;
        return;
    }
    if (room.status !== 'playing' || !room.game)
        throw Error('对局不可操作');
    if (me.seatId !== currentPlayer(room.game).id || me.takeover || now < room.notBefore)
        throw Error('请等待你的操作阶段');
    const allowed = ['roll', 'buy', 'upgrade', 'end-turn', 'mortgage', 'redeem', 'bankrupt', 'draw-event', 'choose-event-target', 'finish-event'];
    if (!allowed.includes(cmd.type))
        throw Error('未知行动');
    if (cmd.type === 'roll')
        apply(room, { type: 'roll', value: Math.floor(random() * 6) + 1 }, now);
    else if (cmd.type === 'draw-event')
        apply(room, { type: 'draw-event', slot: Math.trunc(cmd.slot ?? -1) }, now);
    else if (['mortgage', 'redeem', 'choose-event-target'].includes(cmd.type))
        apply(room, { type: cmd.type, assetId: cmd.assetId ?? '' } as GameAction, now);
    else
        apply(room, { type: cmd.type } as GameAction, now);
}
