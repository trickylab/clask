import type { Message } from '../types';

export function mergeById(current: Message[], incoming: Message[]): Message[] {
    const byId = new Map(current.map((message) => [message.id, message]));
    for (const message of incoming) byId.set(message.id, message);

    return [...byId.values()].sort((a, b) => a.id - b.id);
}
