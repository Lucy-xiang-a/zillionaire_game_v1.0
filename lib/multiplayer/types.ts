import type { AIDifficulty, GameState } from '../game/engine.ts';
export type Member = {
    seatId: string;
    userId: string | null;
    name: string;
    color: string;
    ready: boolean;
    joined: number;
    seen: number;
    device: string;
    epoch: number;
    left: boolean;
    takeover: boolean;
};
export type Timeline = {
    id: string;
    start: number;
    move: number;
    end: number;
    from: number;
    path: number[];
    dice: number;
};
export type Room = {
    id: string;
    code: string;
    host: string;
    status: 'waiting' | 'playing' | 'finished' | 'expired';
    members: Member[];
    difficulty: AIDifficulty;
    game?: GameState;
    gameRevision?: number;
    eventDraw?: {
        slot: number;
        start: number;
        arrival: number;
    };
    timeline?: Timeline;
    turn: number;
    deadline: number;
    notBefore: number;
    activity: number;
    pausedAt?: number;
    eliminated: string[];
    matchId: string;
    resultSaved?: boolean;
};
export type PublicGame = Omit<GameState, 'decks'> & {
    deckCounts: {
        news: number;
        chance: number;
    };
};
export type RoomView = Omit<Room, 'game' | 'members' | 'host'> & {
    isHost: boolean;
    revision: number;
    serverNow: number;
    viewerSeatId: string;
    canControl: boolean;
    members: Omit<Member, 'userId' | 'device'>[];
    game?: PublicGame;
    gameUnchanged?: true;
};
export type PurchaseIntent = {
    matchId: string;
    turn: number;
    arrival: number;
    gameRevision?: number;
    assetId: string;
};
export type RoomCommand = {
    id: string;
    revision: number;
    device: string;
    type: string;
    assetId?: string;
    slot?: number;
    color?: string;
    name?: string;
    ready?: boolean;
    difficulty?: AIDifficulty;
    seatId?: string;
    epoch?: number;
    purchase?: PurchaseIntent;
};

export type RoomSync = RoomView | { unchanged: true; revision: number; serverNow: number };
