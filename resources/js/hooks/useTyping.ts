import { usePage } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import { useCallback, useEffect, useRef, useState } from 'react';

import { clearTyping, prune, touch, typingLabel, type Typing } from '../lib/typing';
import type { Shared } from '../types';

const WHISPER_EVERY_MS = 2000;

interface Who {
    id: number;
    name: string;
}

// Typing rides on client events (whispers): Reverb relays them to the channel's other subscribers and the app never sees them.
export function useTyping(channelId: number, me: Who) {
    const everyone = usePage<Shared>().props.members;
    const [typing, setTyping] = useState<Typing>({});
    const { channel } = useEcho<unknown>(`channel.${channelId}`);
    const lastSent = useRef(0);

    useEffect(() => {
        const live = channel();
        if (!live) return;
        // The name comes from our own member list, never from the whisper, so a client cannot show arbitrary text.
        const heard = (who: { id?: unknown }) => {
            const person = everyone.find((member) => member.id === who?.id);
            if (!person || person.id === me.id) return;
            setTyping((current) => touch(current, person, Date.now()));
        };
        live.listenForWhisper('typing', heard);

        return () => {
            live.stopListeningForWhisper('typing', heard);
        };
    }, [channel, me.id, everyone]);

    const someone = Object.keys(typing).length > 0;
    useEffect(() => {
        if (!someone) return;
        const timer = setInterval(() => setTyping((current) => prune(current, Date.now())), 1000);

        return () => clearInterval(timer);
    }, [someone]);

    const notify = useCallback(() => {
        const now = Date.now();
        if (now - lastSent.current < WHISPER_EVERY_MS) return;
        lastSent.current = now;
        channel()?.whisper('typing', { id: me.id, name: me.name });
    }, [channel, me.id, me.name]);

    const stop = useCallback((userId: number) => setTyping((current) => clearTyping(current, userId)), []);

    return { label: typingLabel(typing), notify, stop };
}
