import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { readFileSync } from 'node:fs';
import { commitRoom, indexedUsers } from '../lib/multiplayer/store.ts';
import { makeRoom } from '../lib/multiplayer/rules.ts';
import { createGame } from '../lib/game/engine.ts';
// Execute production SQL against SQLite, including actual transaction rollback.
function database() {
    const sql = new DatabaseSync(':memory:');
    sql.exec(readFileSync(new URL('../drizzle/0001_flashy_sentinels.sql', import.meta.url), 'utf8'));
    function prepare(query: string) { return { bind: (...args: unknown[]) => ({ query, args }) }; }
    const store = { prepare, async batch(statements: {
            query: string;
            args: unknown[];
        }[]) { sql.exec('BEGIN'); try {
            const result = statements.map(s => ({ meta: { changes: Number(sql.prepare(s.query).run(...s.args as (string | number | null)[]).changes) } }));
            sql.exec('COMMIT');
            return result;
        }
        catch (e) {
            sql.exec('ROLLBACK');
            throw e;
        } } };
    const room = makeRoom('one', '玩家', 'device', 1000);
    sql.prepare('INSERT INTO online_rooms(id,code,revision,stamp,data) VALUES(?,?,0,?,?)').run(room.id, room.code, 'initial', JSON.stringify(room));
    return { sql, store: store as never, room };
}
test('stale CAS does not write receipts, release seats or commit a result', async () => { const { sql, store, room } = database(); assert.equal(await commitRoom(store, room, 0, 'one', 'first'), true); assert.equal(await commitRoom(store, room, 0, 'one', 'stale'), false); assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_receipts').get()!.n, 1); assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_seats').get()!.n, 1); sql.close(); });
test('seat collision rolls back the room version and all side effects', async () => { const { sql, store, room } = database(); sql.prepare('INSERT INTO online_seats(user_id,room_id) VALUES(?,?)').run('one', 'different'); await assert.rejects(commitRoom(store, room, 0, 'one', 'collision')); assert.equal(sql.prepare('SELECT revision FROM online_rooms').get()!.revision, 0); assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_receipts').get()!.n, 0); sql.close(); });
test('game commands keep an unchanged seat index and still record their receipt atomically', async () => {
    const { sql, store, room } = database();
    sql.prepare('INSERT INTO online_seats(user_id,room_id) VALUES(?,?)').run('one', room.id);
    sql.exec("CREATE TRIGGER keep_seat BEFORE DELETE ON online_seats BEGIN SELECT RAISE(ABORT, 'seat should not be rewritten'); END");
    const users = indexedUsers(room);
    room.status = 'playing';
    assert.equal(await commitRoom(store, room, 0, 'one', 'buy', users), true);
    assert.equal(await commitRoom(store, room, 0, 'one', 'another-buy', users), false);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_receipts').get()!.n, 1);
    sql.exec('DROP TRIGGER keep_seat');
    room.members[0].left = true;
    assert.equal(await commitRoom(store, room, 1, 'one', 'leave', users), true);
    assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_seats').get()!.n, 0);
    sql.close();
});
test('completed result and participant records remain unique after repeated syncs', async () => { const { sql, store, room } = database(); room.members.push({ ...makeRoom('two', '好友', 'second', 1000).members[0], color: '#42956d' }); room.game = createGame({ seats: room.members.map(m => ({ id: m.seatId, name: m.name, color: m.color, controller: 'human' })) }); room.game.phase = 'finished'; room.game.winnerId = room.members[0].seatId; room.status = 'finished'; assert.equal(await commitRoom(store, room, 0, 'one', 'a'), true); assert.equal(await commitRoom(store, room, 1, 'one', 'b'), true); assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_results').get()!.n, 1); assert.equal(sql.prepare('SELECT COUNT(*) n FROM online_participants').get()!.n, 2); assert.equal(sql.prepare('SELECT SUM(won) n FROM online_participants').get()!.n, 1); sql.close(); });
test('an explicit leaver receives an exit and no win even when the replacement wins', async () => { const { sql, store, room } = database(); room.members.push({ ...makeRoom('two', '好友', 'second', 1000).members[0], color: '#42956d' }); room.members[0].left = true; room.game = createGame(); room.game.winnerId = room.members[0].seatId; room.status = 'finished'; await commitRoom(store, room, 0, 'one', 'end'); const result = sql.prepare('SELECT won,exited FROM online_participants WHERE user_id=?').get('one'); assert.equal(result!.won, 0); assert.equal(result!.exited, 1); sql.close(); });
