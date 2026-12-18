import test from 'node:test';
import assert from 'node:assert/strict';
import { makeRoom, matchesPurchase, publicRoom, purchaseIntent, roomCommand, advanceRoom } from '../lib/multiplayer/rules.ts';
import { createGame, getPurchaseOption } from '../lib/game/engine.ts';
import { matchRanking } from '../lib/game/results.ts';
import {EVENT_CARDS} from '../lib/game/event-cards.ts';
import { diceStageProgress } from '../lib/game/motion.ts';
import { estimateServerTime, nextPlaybackBoundary, onlineArrivalTime, onlineDiceHandoffMs, onlineDiceMode, onlinePawnStep, onlinePollDelay, ONLINE_HOP_MS, ONLINE_ROLL_LEAD_MS, ONLINE_STEP_MS, projectRoll } from '../lib/multiplayer/timing.ts';
import { quickTunnelOrigin, roomInvitation, tunnelBrowserUrl } from '../lib/multiplayer/invitation.ts';
import type { Room, RoomCommand } from '../lib/multiplayer/types.ts';
const now = 1000000;
function prepared() { const r = makeRoom('a', '甲', 'd1', now); const b = makeRoom('b', '乙', 'd2', now).members[0]; b.color = '#42956d'; r.members.push(b); return r; }
function cmd(r: Room, user: string, type: string, extra: Partial<RoomCommand> = {}, time = now) { const m = r.members.find(m => m.userId === user)!; roomCommand(r, user, { id: crypto.randomUUID(), revision: 0, device: m.device, epoch: m.epoch, type, ...extra }, time); }
function started() { const r = prepared(); cmd(r, 'a', 'ready', { ready: true }); cmd(r, 'b', 'ready', { ready: true }); cmd(r, 'a', 'start'); return r; }
test('single color allocation stays unique for all four selections and AI counts', () => { for (const color of ['red', 'green', 'blue', 'yellow'] as const)
    for (const opponentCount of [1, 2, 3]) {
        const g = createGame({ color, opponentCount });
        assert.equal(g.players.length, opponentCount + 1);
        assert.equal(new Set(g.players.map(p => p.color)).size, g.players.length);
        assert.equal(g.players[0].controller, 'human');
    } });
test('rooms use eight unambiguous characters and hide identities and deck order', () => { const r = started(), v = publicRoom(r, 3, 'a', 'd1', now); assert.match(r.code, /^[A-HJ-NP-Z2-9]{8}$/); assert.equal(v.members.some(m => 'userId' in m || 'device' in m), false); assert.equal('host' in v, false); assert.equal('decks' in v.game!, false); assert.equal(v.game?.deckCounts.news, 12); });
test('a heartbeat can omit the game, while the next roll returns a fresh authoritative snapshot', () => {
    const room = started(), start = publicRoom(room, 3, 'a', 'd1', now);
    room.members[0].seen += 15000;
    const heartbeat = publicRoom(room, 4, 'a', 'd1', now + 15000, start.gameRevision);
    assert.equal(heartbeat.gameUnchanged, true);
    assert.equal(heartbeat.game, undefined);
    assert.equal(heartbeat.members[0].seen, now + 15000);
    const active = room.members.find(member => member.seatId === room.game!.players[0].id)!;
    cmd(room, active.userId!, 'roll', {}, now + 16000);
    const rolled = publicRoom(room, 5, 'a', 'd1', now + 16000, start.gameRevision);
    assert.equal(rolled.gameUnchanged, undefined);
    assert.equal(rolled.gameRevision, start.gameRevision! + 1);
    assert.equal(rolled.game?.dice, room.timeline?.dice);
    assert.equal('decks' in rolled.game!, false);
});
test('polling targets 200 ms for decisions and 500 ms during movement, with an arrival boundary', () => {
    assert.equal(onlinePollDelay('playing', null), 200);
    assert.equal(onlinePollDelay('playing', null, 65), 135);
    assert.equal(onlinePollDelay('playing', 1800, 65), 435);
    assert.equal(onlinePollDelay('playing', 20, 65), 20);
    assert.equal(onlinePollDelay('playing', -1, 250), 50);
    assert.equal(onlinePollDelay('waiting', null), 600);
});
test('only a Quick Tunnel origin can be registered and its invitation keeps the exact room code', () => {
    const origin = 'https://this-run-a1.trycloudflare.com';
    assert.equal(quickTunnelOrigin(`${origin}/`), origin);
    assert.equal(roomInvitation(origin, 'ABCD2345'), `${origin}/?room=ABCD2345`);
    assert.equal(roomInvitation('https://example.test/game', 'ABCD2345'), 'https://example.test/?room=ABCD2345');
    for (const invalid of ['http://example.trycloudflare.com', 'https://example.trycloudflare.com.evil.test',
        `${origin}:443`, `${origin}/game`, `${origin}/?room=ABCD2345`, 'https://user@example.trycloudflare.com', null]) {
        assert.equal(quickTunnelOrigin(invalid), null);
    }
});
test('tunnel browser requests can restore HTTPS only for their own quick tunnel host', () => {
    const origin = 'https://the-current-game.trycloudflare.com';
    assert.equal(tunnelBrowserUrl('http://the-current-game.trycloudflare.com/api/multiplayer', origin)?.href, `${origin}/api/multiplayer`);
    assert.equal(tunnelBrowserUrl('http://127.0.0.1:8787/api/multiplayer', origin), null);
    assert.equal(tunnelBrowserUrl('http://other-game.trycloudflare.com/api/multiplayer', origin), null);
    assert.equal(tunnelBrowserUrl('http://example.com/api/multiplayer', 'https://example.com'), null);
});
test('present human players must be ready and settings invalidate readiness', () => {
    const room = prepared();
    cmd(room, 'a', 'ready', { ready: true });
    assert.throws(() => cmd(room, 'a', 'start'), /还有 1 位玩家未准备/);
    cmd(room, 'b', 'color', { color: '#4486da' });
    assert.equal(room.members[0].ready, false);
});
test('a ready host can start and replay a room with an AI seat', () => {
    const room = makeRoom('a', '房主', 'd1', now);
    assert.throws(() => cmd(room, 'a', 'start'), /添加一位电脑或邀请一位好友/);
    cmd(room, 'a', 'add-ai');
    assert.equal(room.members[1].ready, true);
    assert.throws(() => cmd(room, 'a', 'start'), /还有 1 位玩家未准备/);
    cmd(room, 'a', 'ready', { ready: true });
    cmd(room, 'a', 'start');
    assert.equal(room.status, 'playing');
    assert.deepEqual(room.game!.players.map(player => player.controller).sort(), ['ai', 'human']);
    room.status = 'finished';
    room.game!.phase = 'finished';
    cmd(room, 'a', 'rematch');
    assert.equal(room.members[1].ready, true);
});
test('color conflicts and modifying another human are rejected', () => { const r = prepared(); assert.throws(() => cmd(r, 'b', 'color', { color: r.members[0].color })); assert.throws(() => cmd(r, 'a', 'color', { seatId: r.members[1].seatId, color: '#4486da' })); });
test('old device cannot control after takeover', () => { const r = prepared(), m = r.members[0]; roomCommand(r, 'a', { id: 'claim', device: 'new', revision: 0, type: 'claim' }, now); assert.equal(publicRoom(r, 1, 'a', 'd1', now).canControl, false); assert.throws(() => roomCommand(r, 'a', { id: 'x', device: 'd1', epoch: 1, revision: 0, type: 'ready' }, now)); assert.equal(m.epoch, 2); });
test('noncurrent player cannot roll; client die value cannot determine result', () => { const r = started(), active = r.members.find(m => m.seatId === r.game!.players[r.game!.currentPlayerIndex].id)!, other = r.members.find(m => m !== active)!; assert.throws(() => cmd(r, other.userId!, 'roll', {}, now + 2000)); cmd(r, active.userId!, 'roll', { ...({ value: 999 } as object) }, now + 2000); assert.ok(r.game!.dice! >= 1 && r.game!.dice! <= 6); assert.equal(r.game!.phase, 'moving'); assert.equal(r.timeline!.move - r.timeline!.start, 1600); });
test('arrival is server-only and cannot settle before movement deadline', () => { const r = started(), m = r.members.find(m => m.seatId === r.game!.players[0].id)!; cmd(r, m.userId!, 'roll', {}, now + 2000); assert.throws(() => cmd(r, m.userId!, 'arrive', {}, now + 2001)); advanceRoom(r, r.timeline!.end - 1); assert.equal(r.game!.phase, 'moving'); advanceRoom(r, r.timeline!.end); assert.notEqual(r.game!.phase, 'moving'); const seq = r.game!.arrivalSequence; advanceRoom(r, r.timeline!.end); assert.equal(r.game!.arrivalSequence, seq); });
test('arrival follows the last hop by 80 ms for every dice result', () => {
    for (let steps = 1; steps <= 6; steps++) {
        assert.equal(onlineArrivalTime(1000, steps) - (1000 + (steps - 1) * ONLINE_STEP_MS + ONLINE_HOP_MS), 80);
    }
});
test('a human can buy immediately after passing start and can end the turn immediately after purchase', () => {
    const room = started(), game = room.game!;
    const player = game.players[game.currentPlayerIndex];
    const holder = room.members.find(member => member.seatId === player.id)!;
    player.position = 39;
    game.phase = 'moving';
    game.movementPath = [0, 1];
    advanceRoom(room, room.notBefore);
    const at = room.notBefore;
    assert.equal(at, now + 1200);
    assert.equal(room.game!.players[game.currentPlayerIndex].cash, 18000);
    const asset = getPurchaseOption(room.game!)!;
    const intent = purchaseIntent(publicRoom(room, 4, holder.userId!, holder.device, at), asset.id)!;
    holder.seen = at + 1;
    assert.equal(matchesPurchase(room, intent), true);
    assert.equal(matchesPurchase(room, { ...intent, arrival: intent.arrival - 1 }), false);
    assert.equal(matchesPurchase(room, { ...intent, turn: intent.turn - 1 }), false);
    assert.equal(matchesPurchase(room, { ...intent, gameRevision: intent.gameRevision! - 1 }), false);
    assert.equal(matchesPurchase(room, { ...intent, assetId: 'other' }), false);
    assert.equal(matchesPurchase(room, { ...intent, matchId: 'other' }), false);
    cmd(room, holder.userId!, 'buy', { purchase: intent }, at);
    assert.equal(room.game!.players[game.currentPlayerIndex].cash, 18000 - asset.price);
    assert.equal(room.game!.holdings[asset.id].ownerId, player.id);
    assert.equal(room.notBefore, at);
    assert.equal(matchesPurchase(room, intent), false);
    cmd(room, holder.userId!, 'end-turn', {}, at);
});
test('the initiating client never returns to presented during a confirmed roll and blending ends before motion', () => {
    const roll = { id: 'roll', start: 2000, move: 3600, end: 4240, from: 0, path: [1], dice: 1 };
    const acting = projectRoll(roll, 1800, 500, 'command'), observer = projectRoll(roll, 1800, 500);
    assert.equal(onlineDiceMode(observer, observer.receivedAt), 'presented');
    assert.equal(onlineDiceMode(acting, acting.receivedAt), 'rolling');
    assert.equal(onlineDiceHandoffMs(acting, acting.startedAt), 120);
    assert.equal(onlineDiceHandoffMs(acting, acting.movingAt - 25), 25);
    assert.equal(onlineDiceHandoffMs(acting, acting.movingAt), 0);
    assert.equal(onlineDiceHandoffMs(observer, observer.startedAt + 450), 120);
    assert.equal(onlineDiceMode(acting, acting.movingAt), 'idle');
    assert.equal(onlinePawnStep(acting, acting.movingAt - 1).target, null);
});
test('different clients project the same roll onto their own monotonic clocks', () => {
    const room = started(), member = room.members.find(m => m.seatId === room.game!.players[0].id)!;
    const commandTime = 1_790_000_000_000;
    cmd(room, member.userId!, 'roll', {}, commandTime);
    const roll = room.timeline!;
    assert.equal(roll.start, commandTime + ONLINE_ROLL_LEAD_MS);
    const host = projectRoll(roll, estimateServerTime(commandTime + 50, 100), 7650);
    const peer = projectRoll(roll, estimateServerTime(commandTime + 300, 300), 100);
    assert.equal(onlineDiceMode(host, host.startedAt - 1), 'presented');
    assert.equal(nextPlaybackBoundary(host, host.startedAt - 1), host.startedAt);
    for (const playback of [host, peer]) {
        const midRoll = playback.startedAt + 450;
        assert.equal(onlineDiceMode(playback, midRoll), 'rolling');
        assert.equal(diceStageProgress('rolling', { startedAt: playback.startedAt, speed: 1 }, midRoll), .5);
        assert.equal(onlineDiceMode(playback, playback.movingAt - 100), 'retracting');
        assert.equal(onlineDiceMode(playback, playback.movingAt), 'idle');
    }
});
test('a late pawn frame resumes the right adjacent hop without replaying previous tiles', () => {
    const playback = projectRoll({ id: 'roll', start: 2000, move: 3600, end: 5560, from: 38, path: [39, 0, 1], dice: 3 }, 1800, 100);
    const move = playback.movingAt;
    assert.deepEqual(onlinePawnStep(playback, move - 1), { from: 38, to: 38, progress: 1, target: null });
    assert.deepEqual(onlinePawnStep(playback, move + 880), { from: 39, to: 0, progress: .5, target: 0 });
    const landing = onlinePawnStep(playback, move + 1160);
    const next = onlinePawnStep(playback, move + 1200);
    assert.equal(landing.to, next.from);
    assert.equal(landing.progress, 1);
    assert.equal(next.progress, 0);
    assert.deepEqual(onlinePawnStep(playback, move + 5000), { from: 0, to: 1, progress: 1, target: 1 });
    assert.equal(nextPlaybackBoundary(playback, move + 5000), null);
});
test('ending a human turn releases the next human immediately, but an AI still has thinking time', () => {
    const room = started(), holder = room.members.find(m => m.seatId === room.game!.players[0].id)!;
    room.game!.phase = 'end'; room.notBefore = now;
    cmd(room, holder.userId!, 'end-turn');
    assert.equal(room.game!.phase, 'roll');
    assert.equal(room.notBefore, now);
    const next = room.members.find(m => m.seatId === room.game!.players[1].id)!;
    holder.takeover = true; holder.left = true;
    room.game!.phase = 'end';
    cmd(room, next.userId!, 'end-turn');
    assert.equal(room.notBefore, now + 1200);
});
test('timeout takes current turn and mortgage does not renew deadline', () => { const r = started(), m = r.members.find(m => m.seatId === r.game!.players[0].id)!; r.members.forEach(x => x.seen = r.deadline); advanceRoom(r, r.deadline); assert.equal(m.takeover, true); assert.equal(r.game!.phase, 'moving'); });
test('all-human absence pauses instead of running historic AI turns and expires after 24h', () => { const r = started(); advanceRoom(r, now + 61000); assert.ok(r.pausedAt); assert.equal(r.game!.phase, 'roll'); advanceRoom(r, r.pausedAt! + 86400000); assert.equal(r.status, 'expired'); });
test('explicit leave retains original human and permanently delegates', () => { const r = started(); cmd(r, 'a', 'leave'); assert.equal(r.members.find(m => m.userId === 'a')!.left, true); assert.throws(() => cmd(r, 'a', 'claim')); });
test('host transfer does not depend on whose turn it is', () => { const r = started(); r.members.find(m => m.userId === 'b')!.seen = now + 61000; advanceRoom(r, now + 61000); assert.equal(r.host, 'b'); });
test('winner ranks first, asset ties share rank and later bankruptcy ranks higher', () => { const g = createGame(); g.winnerId = g.players[0].id; g.players[1].cash = g.players[2].cash; let rows = matchRanking(g); assert.equal(rows[0].rank, 1); assert.equal(rows[1].rank, rows[2].rank); g.players[1].bankrupt = g.players[2].bankrupt = true; rows = matchRanking(g, [g.players[1].id, g.players[2].id]); assert.ok(rows.findIndex(p => p.id === g.players[2].id) < rows.findIndex(p => p.id === g.players[1].id)); });
test('all 24 event cards can resolve under temporary server AI without exposing future cards',()=>{
 for(const card of EVENT_CARDS){const room=started(),g=room.game!;g.phase='event';g.event={deck:card.deck,stage:'draw'};g.decks[card.deck].drawPile=[card.id];room.notBefore=0;const member=room.members.find(m=>m.seatId===g.players[0].id)!;member.takeover=true;let clock=now;
  for(let n=0;n<10&&room.game!.event;n++){clock+=10000;room.members.forEach(m=>m.seen=clock);advanceRoom(room,clock);const view=publicRoom(room,n,'a','d1',clock);assert.equal('decks'in view.game!,false);}
  assert.equal(room.game!.event,undefined,card.id);
 }
});
test('two to four independent human seats see identical authoritative dice and a completed winner',()=>{
 for(const count of [2,3,4]){const room=prepared();for(let i=2;i<count;i++){const m=makeRoom(`u${i}`,`玩家${i}`,`d${i}`,now).members[0];m.color=['#4486da','#e5b748'][i-2];room.members.push(m);}room.members.forEach(m=>m.ready=true);cmd(room,'a','start');const active=room.members.find(m=>m.seatId===room.game!.players[0].id)!;room.game!.players[0].position=39;room.game!.players[0].cash=49000;cmd(room,active.userId!,'roll',{},now+2000);const dice=room.game!.dice;for(const m of room.members)assert.equal(publicRoom(room,1,m.userId!,m.device,now+2000).game!.dice,dice);let clock=room.timeline!.end;advanceRoom(room,clock);active.takeover=true;for(let n=0;n<10&&room.status!=='finished';n++){clock+=10000;room.members.forEach(m=>m.seen=clock);advanceRoom(room,clock);}assert.equal(room.status,'finished');assert.equal(room.game!.winnerId,active.seatId);}
});
test('reconnection restores human control only at the next own turn',()=>{const room=started(),active=room.members.find(m=>m.seatId===room.game!.players[0].id)!;active.takeover=true;active.seen=now;room.game!.phase='end';room.notBefore=now;advanceRoom(room,now);assert.equal(active.takeover,true);const next=room.members.find(m=>m.seatId===room.game!.players[room.game!.currentPlayerIndex].id)!;room.game!.phase='end';room.notBefore=now;cmd(room,next.userId!,'end-turn',{},now);assert.equal(room.game!.players[room.game!.currentPlayerIndex].id,active.seatId);assert.equal(active.takeover,false);});

test('a departing finished-room host transfers rematch authority',()=>{const room=started();room.status='finished';room.game!.phase='finished';cmd(room,'a','leave');assert.equal(room.host,'b');cmd(room,'b','rematch');assert.equal(room.status,'waiting');assert.equal(room.members.some(m=>m.userId==='a'),false);});
