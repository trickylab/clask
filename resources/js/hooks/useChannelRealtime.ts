import { useConnectionStatus, useEcho } from '@laravel/echo-react';
import { useEffect, useRef } from 'react';

import type { Message } from '../types';

interface Handlers {
    onCreated: (message: Message) => void;
    onUpdated: (message: Message) => void;
    onDeleted: (id: number) => void;
    onReconnected: () => void;
}

export function useChannelRealtime(channelId: number, handlers: Handlers) {
    const latest = useRef(handlers);
    latest.current = handlers;

    useEcho<Message>(`channel.${channelId}`, 'MessageCreated', (message) => latest.current.onCreated(message), [
        channelId,
    ]);
    useEcho<Message>(`channel.${channelId}`, 'MessageUpdated', (message) => latest.current.onUpdated(message), [
        channelId,
    ]);
    useEcho<{ id: number }>(`channel.${channelId}`, 'MessageDeleted', (event) => latest.current.onDeleted(event.id), [
        channelId,
    ]);

    const status = useConnectionStatus();
    const wasConnected = useRef(status === 'connected');
    useEffect(() => {
        if (status === 'connected' && !wasConnected.current) latest.current.onReconnected();
        wasConnected.current = status === 'connected';
    }, [status]);

    return status;
}
