import { env } from 'cloudflare:workers';
import { gameSessionPrincipal } from './game-account-session';
import { advanceRoom, makeRoom, matchesPurchase, publicRoom, roomCommand } from '../multiplayer/rules';
import { commitRoom, indexedUsers } from '../multiplayer/store';
import { PAWN_COLORS } from '../game/seats';
import type { Room, RoomCommand } from '../multiplayer/types';
type Row = {
    id: string;
    revision: number;
    data: string;
};
const db = () => { if (!env.DB)
    throw Error('房间数据库不可用'); return env.DB; };
const response = (body: unknown, status = 200) => Response.json(body, { status, headers: { 'Cache-Control': 'private, no-store', 'Vary': 'Cookie' } });
async function identity() { const user = await gameSessionPrincipal(); if (!user)
    throw Error('请重新登录'); return user; }
export async function multiplayerApi(req: Request) {
    try {
        const user = await identity(), store = db();
        if (req.method !== 'POST' || req.headers.get('Origin') !== new URL(req.url).origin || req.headers.get('Content-Type')?.split(';')[0] !== 'application/json')
            return response({ error: '请求来源或格式无效' }, 403);
        const raw = await req.text();
        if (raw.length > 4096)
            return response({ error: '请求过大' }, 413);
        const p = JSON.parse(raw), device = typeof p.device === 'string' ? p.device.slice(0, 100) : '';
        if (!device)
            return response({ error: '缺少设备标识' }, 400);
        if (p.op === 'stats') {
            const stats = await store.prepare(`SELECT p.user_id AS userId,MAX(p.name) AS name,COUNT(*) AS games,SUM(p.won) AS wins,SUM(p.exited) AS exits FROM online_participants p WHERE p.user_id=? OR p.user_id IN (SELECT b.user_id FROM online_participants a JOIN online_participants b ON a.match_id=b.match_id WHERE a.user_id=?) GROUP BY p.user_id ORDER BY wins DESC,CAST(SUM(p.won) AS REAL)/COUNT(*) DESC,games DESC`).bind(user, user).all();
            const recent = await store.prepare('SELECT r.data FROM online_results r JOIN online_participants p ON p.match_id=r.id WHERE p.user_id=? ORDER BY r.ended DESC LIMIT 10').bind(user).all<{
                data: string;
            }>();
            return response({ stats: stats.results.map(({ userId, ...row }) => ({ ...row, you: userId === user })), recent: recent.results.map(r => JSON.parse(r.data)) });
        }
        if (p.op === 'create') {
            const existing = await store.prepare('SELECT room_id FROM online_seats WHERE user_id=?').bind(user).first<{
                room_id: string;
            }>();
            if (existing)
                return response({ roomId: existing.room_id });
            for(let retry=0;retry<5;retry++){
                const room=makeRoom(user,String(p.name??'玩家'),device,Date.now());
                try{
                    await store.batch([store.prepare('INSERT INTO online_rooms(id,code,revision,stamp,data) VALUES(?,?,0,?,?)').bind(room.id,room.code,crypto.randomUUID(),JSON.stringify(room)),store.prepare('INSERT INTO online_seats(user_id,room_id) VALUES(?,?)').bind(user,room.id)]);
                    return response({roomId:room.id});
                }catch(error){
                    const active=await store.prepare('SELECT room_id FROM online_seats WHERE user_id=?').bind(user).first<{room_id:string}>();
                    if(active)return response({roomId:active.room_id});
                    if(!await store.prepare('SELECT id FROM online_rooms WHERE code=?').bind(room.code).first())throw error;
                }
            }
            return response({error:'暂时无法分配房间码，请重试'},503);
        }
        if (p.op === 'active') {
            const row = await store.prepare('SELECT room_id FROM online_seats WHERE user_id=?').bind(user).first<{
                room_id: string;
            }>();
            return response({ roomId: row?.room_id ?? null, scope: await crypto.subtle.digest('SHA-256', new TextEncoder().encode(user)).then(b => Array.from(new Uint8Array(b), x => x.toString(16).padStart(2, '0')).join('')) });
        }
        for (let attempt = 0; attempt < 4; attempt++) {
            const row = await store.prepare(p.op === 'join' ? 'SELECT id,revision,data FROM online_rooms WHERE code=?' : 'SELECT id,revision,data FROM online_rooms WHERE id=?').bind(p.op === 'join' ? String(p.code).toUpperCase() : String(p.roomId)).first<Row>();
            if (!row)
                return response({ error: '房间不存在或房间码错误' }, 404);
            const room = JSON.parse(row.data) as Room, now = Date.now();
            const previousUsers = indexedUsers(room);
            advanceRoom(room, now);
            const member = room.members.find(m => m.userId === user);
            if (p.op === 'join' && !member) {
                if (room.status !== 'waiting' || room.members.length >= 4)
                    return response({ error: '房间已开始、过期或已满' }, 409);
                const color = PAWN_COLORS.find(c => !room.members.some(m => m.color === c.value))!;
                room.members.push({ ...makeRoom(user, String(p.name ?? '玩家'), device, now).members[0], color: color.value });
                room.members.forEach(m => { if (m.userId)
                    m.ready = false; });
                room.activity = now;
            }
            else if (!member)
                return response({ error: '你不在此房间' }, 403);
            const me = room.members.find(m => m.userId === user)!;
            if (!me.left && now - me.seen >= 15000)
                me.seen = now;
            if (p.op === 'command') {
                const cmd = p.command as RoomCommand;
                if (!cmd || typeof cmd.id !== 'string' || cmd.id.length > 100 || cmd.device !== device)
                    return response({ error: '命令无效' }, 400);
                const receipt = await store.prepare('SELECT revision FROM online_receipts WHERE id=? AND room_id=? AND user_id=?').bind(`${user}:${cmd.id}`, room.id, user).first();
                if (receipt)
                    return response(publicRoom(JSON.parse(row.data), row.revision, user, device, Date.now()));
                const currentPurchase = cmd.type === 'buy' && matchesPurchase(room, cmd.purchase);
                if ((cmd.type === 'buy' && cmd.purchase !== undefined && !currentPurchase) ||
                    (cmd.revision !== row.revision && !(currentPurchase && Number.isInteger(cmd.revision) && cmd.revision < row.revision)))
                    return response({ error: '状态已更新，请重试', view: publicRoom(JSON.parse(row.data), row.revision, user, device, Date.now()) }, 409);
                roomCommand(room, user, cmd, now);
            }
            if (p.op === 'sync' && JSON.stringify(room) === row.data) {
                if (p.revision === row.revision) return response({ unchanged: true, revision: row.revision, serverNow: Date.now() });
                return response(publicRoom(room, row.revision, user, device, Date.now(), p.gameRevision));
            }
            if (!['join', 'sync', 'command'].includes(p.op))
                return response({ error: '未知请求' }, 400);
            const changed = await commitRoom(store, room, row.revision, user, p.op === 'command' ? p.command.id : '', previousUsers);
            if (changed) {
                if (p.op === 'command' && p.command.type === 'leave' && room.status === 'waiting')
                    return response({ left: true });
                return response(publicRoom(room, row.revision + 1, user, device, Date.now(),
                    p.op === 'sync' ? p.gameRevision : undefined));
            }
            if (p.op === 'command' && !(p.command.type === 'buy' && p.command.purchase))
                return response({ error: '其他操作已更新房间，请重试' }, 409);
        }
        return response({ error: '房间繁忙，请重试' }, 409);
    }
    catch (e) {
        const message=e instanceof Error?e.message:'房间服务暂不可用';
        return response({error:/SQLITE|D1_ERROR|constraint|UNIQUE/i.test(message)?'房间状态已变化，请返回大厅后重试':message},message==='请重新登录'?401:400);
    }
}
