import type { Message } from '../types';

export function mergeById(current: Message[], incoming: Message[]): Message[] {
    const byId = new Map(current.map((message) => [message.id, message]));
    for (const message of incoming) byId.set(message.id, message);

    return [...byId.values()].sort((a, b) => a.id - b.id);
}

// An edit only changes a message we already show; inserting one we never loaded would move the pagination cursor.
export function replaceById(current: Message[], updated: Message): Message[] {
    return current.map((message) => (message.id === updated.id ? updated : message));
}

// Newest-page refresh after a reconnect: add what we missed, drop what was deleted meanwhile.
export function reconcile(current: Message[], newest: Message[], pageSize: number): Message[] {
    const merged = mergeById(current, newest);
    if (newest.length === 0) return merged;

    const oldestKept = newest.length < pageSize ? -Infinity : newest[0].id;
    const live = new Set(newest.map((message) => message.id));

    return merged.filter((message) => message.id < oldestKept || live.has(message.id));
}
