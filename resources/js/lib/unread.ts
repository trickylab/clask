import type { Message } from '../types';
import { mentionsUser } from './mentions';

export type UnreadMap = Record<number, { count: number; mentions: number }>;

interface Context {
    userId: number;
    openChannelId: number | null;
    visible: boolean;
}

// A live message from the socket. Replies only ever raise the mention count: the channel timeline does not show them.
export function applyMessage(map: UnreadMap, message: Message, { userId, openChannelId, visible }: Context): UnreadMap {
    if (message.userId === userId) return map;
    if (message.channelId === openChannelId && visible) return map;

    const mention = mentionsUser(message.body, userId) ? 1 : 0;
    const count = message.parentId ? 0 : 1;
    if (count === 0 && mention === 0) return map;

    const current = map[message.channelId] ?? { count: 0, mentions: 0 };

    return { ...map, [message.channelId]: { count: current.count + count, mentions: current.mentions + mention } };
}

export function clear(map: UnreadMap, channelId: number): UnreadMap {
    const { [channelId]: _removed, ...rest } = map;
    return rest;
}

export function tabTitle(base: string, map: UnreadMap): string {
    const entries = Object.values(map);
    const mentions = entries.reduce((sum, entry) => sum + entry.mentions, 0);

    if (mentions > 0) return `(${mentions}) ${base}`;
    return entries.some((entry) => entry.count > 0) ? `• ${base}` : base;
}
