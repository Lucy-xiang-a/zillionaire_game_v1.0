'use client';
import {replaceWithLogin} from '../page-navigation';
export function deviceId() { let id = sessionStorage.getItem('zillionaire:device'); if (!id) {
    id = crypto.randomUUID();
    sessionStorage.setItem('zillionaire:device', id);
} return id; }
export class OnlineRequestError extends Error {
    constructor(message: string, readonly view?: import('./types').RoomView) { super(message); }
}

export async function onlineRequest<T>(payload: Record<string, unknown>, signal?: AbortSignal): Promise<T> {
    const timeout = AbortSignal.timeout(8000);
    const r = await fetch('/api/multiplayer', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...payload, device: deviceId() }), cache: 'no-store',
        signal: signal ? AbortSignal.any([signal, timeout]) : timeout,
    });
    const result = await r.json() as { error?: string; view?: import('./types').RoomView };
    if (r.status === 401) replaceWithLogin();
    if (!r.ok) throw new OnlineRequestError(result.error ?? '连接失败', result.view);
    return result as T;
}
