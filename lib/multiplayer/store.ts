import type { env as workerEnv } from "cloudflare:workers";
import type { Room } from "./types.ts";
import { matchRanking } from "../game/results.ts";
export function indexedUsers(room: Room) {
    return room.status === 'waiting' || room.status === 'playing'
        ? room.members.flatMap(member => member.userId && !member.left ? [member.userId] : []).sort()
        : [];
}

export async function commitRoom(store: NonNullable<typeof workerEnv.DB>, room: Room, rev: number, userId: string, commandId: string, previousUsers?: string[]) {
    const stamp = crypto.randomUUID(), next = rev + 1;
    const guard = 'EXISTS(SELECT 1 FROM online_rooms WHERE id=? AND stamp=?)';
    const statements = [store.prepare('UPDATE online_rooms SET revision=?,stamp=?,data=? WHERE id=? AND revision=?').bind(next, stamp, JSON.stringify(room), room.id, rev)];
    if (commandId)
        statements.push(store.prepare(`INSERT INTO online_receipts(id,room_id,user_id,revision) SELECT ?,?,?,? WHERE ${guard}`).bind(`${userId}:${commandId}`, room.id, userId, next, room.id, stamp));
    const users = indexedUsers(room);
    if (!previousUsers || previousUsers.length !== users.length || users.some((id, index) => id !== previousUsers[index])) {
        statements.push(store.prepare(`DELETE FROM online_seats WHERE room_id=? AND ${guard}`).bind(room.id, room.id, stamp));
        for (const id of users)
            statements.push(store.prepare(`INSERT INTO online_seats(user_id,room_id) SELECT ?,? WHERE ${guard}`).bind(id, room.id, room.id, stamp));
    }
    if (room.status === 'finished' && room.game) {
        const result = { id: room.matchId, ended: Date.now(), rows: matchRanking(room.game, room.eliminated), members: room.members.map(m => ({ seatId: m.seatId, name: m.name, left: m.left, takeover: m.takeover })) };
        statements.push(store.prepare(`INSERT OR IGNORE INTO online_results(id,data,ended) SELECT ?,?,? WHERE ${guard}`).bind(room.matchId, JSON.stringify(result), result.ended, room.id, stamp));
        if (room.members.filter(m => m.userId).length >= 2)
            for (const member of room.members.filter(m => m.userId))
                statements.push(store.prepare(`INSERT OR IGNORE INTO online_participants(id,match_id,user_id,name,won,exited) SELECT ?,?,?,?,?,? WHERE ${guard}`).bind(`${room.matchId}:${member.userId}`, room.matchId, member.userId, member.name, Number(!member.left && room.game.winnerId === member.seatId), Number(member.left), room.id, stamp));
    }
    const result = await store.batch(statements);
    return result[0].meta.changes === 1;
}
