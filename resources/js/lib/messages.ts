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

// Newest-page refresh after a reconnect or mount. `newest` is the API's page: newest first. Add what we missed and
// drop what was deleted meanwhile, but only inside the window the snapshot covers: anything newer arrived after it
// was taken (realtime or our own send) and must stay, and anything older than a full page is a page we loaded earlier.
export function reconcile(current: Message[], newest: Message[], pageSize: number): Message[] {
    const merged = mergeById(current, newest);
    if (newest.length === 0) return merged;

    const ids = newest.map((message) => message.id);
    const newestId = Math.max(...ids);
    const oldestId = newest.length < pageSize ? -Infinity : Math.min(...ids);
    const live = new Set(ids);

    return merged.filter((message) => message.id > newestId || message.id < oldestId || live.has(message.id));
}
