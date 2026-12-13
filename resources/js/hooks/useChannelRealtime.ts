import { useConnectionStatus, useEcho } from '@laravel/echo-react';
import { useEffect, useRef } from 'react';

import type { Message, Reaction } from '../types';

interface Handlers {
    onCreated: (message: Message) => void;
    onUpdated: (message: Message) => void;
    onDeleted: (id: number, parentId: number | null) => void;
    onReactions: (messageId: number, reactions: Reaction[]) => void;
    onReplies: (messageId: number, replyCount: number, lastReplyAt: string | null) => void;
    onReconnected: () => void;
}

export function useChannelRealtime(channelId: number, handlers: Handlers) {
    const latest = useRef(handlers);
    latest.current = handlers;
    const name = `channel.${channelId}`;

    useEcho<Message>(name, 'MessageCreated', (message) => latest.current.onCreated(message), [channelId]);
    useEcho<Message>(name, 'MessageUpdated', (message) => latest.current.onUpdated(message), [channelId]);
    useEcho<{ id: number; parentId: number | null }>(
        name,
        'MessageDeleted',
        (event) => latest.current.onDeleted(event.id, event.parentId ?? null),
        [channelId],
    );
    useEcho<{ messageId: number; reactions: Reaction[] }>(
        name,
        'ReactionsChanged',
        (event) => latest.current.onReactions(event.messageId, event.reactions),
        [channelId],
    );
    useEcho<{ messageId: number; replyCount: number; lastReplyAt: string | null }>(
        name,
        'RepliesChanged',
        (event) => latest.current.onReplies(event.messageId, event.replyCount, event.lastReplyAt),
        [channelId],
    );

    const status = useConnectionStatus();
    const wasConnected = useRef(status === 'connected');
    useEffect(() => {
        if (status === 'connected' && !wasConnected.current) latest.current.onReconnected();
        wasConnected.current = status === 'connected';
    }, [status]);

    return status;
}
