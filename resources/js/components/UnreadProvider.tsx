import { usePage } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import { type ReactNode, createContext, useContext, useEffect, useMemo, useState } from 'react';

import { api } from '../lib/api';
import { applyMessage, clear, tabTitle, type UnreadMap } from '../lib/unread';
import type { Message, Shared } from '../types';

const UnreadContext = createContext<UnreadMap>({});

export const useUnread = () => useContext(UnreadContext);

const openChannelName = (url: string) => /^\/channels\/([a-z0-9_-]+)/.exec(url)?.[1] ?? null;

export default function UnreadProvider({ children }: { children: ReactNode }) {
    const { url, props } = usePage<Shared>();
    const { user, channels: joined, dms } = props;
    // A DM is a channel as far as messages and read markers go; only the sidebar and the page tell them apart.
    const channels = useMemo(() => [...joined, ...dms], [joined, dms]);
    const [unread, setUnread] = useState<UnreadMap>(props.unread ?? {});
    const openName = openChannelName(url);
    const open = channels.find((channel) => channel.name === openName);

    // The server owns the truth on every page load; sockets only add to it in between.
    useEffect(() => setUnread(props.unread ?? {}), [props.unread]);
    useEffect(() => {
        if (open) setUnread((current) => clear(current, open.id));
    }, [open]);

    useEffect(() => {
        const base = document.title.replace(/^(\(\d+\) |• )/, '');
        document.title = tabTitle(base, unread);
        const observer = new MutationObserver(() => {
            const plain = document.title.replace(/^(\(\d+\) |• )/, '');
            const next = tabTitle(plain, unread);
            if (next !== document.title) document.title = next;
        });
        observer.observe(document.querySelector('title') ?? document.head, {
            childList: true,
            subtree: true,
            characterData: true,
        });
        return () => observer.disconnect();
    }, [unread]);

    const value = useMemo(() => unread, [unread]);

    return (
        <UnreadContext.Provider value={value}>
            {user &&
                channels.map((channel) => (
                    <ChannelListener
                        key={channel.id}
                        channelId={channel.id}
                        channelName={channel.name}
                        userId={user.id}
                        isOpen={open?.id === channel.id}
                        onMessage={(message, visible) =>
                            setUnread((current) =>
                                applyMessage(current, message, {
                                    userId: user.id,
                                    openChannelId: open?.id ?? null,
                                    visible,
                                }),
                            )
                        }
                    />
                ))}
            {children}
        </UnreadContext.Provider>
    );
}

// Only channels the user joined reach the sidebar, but the user can still be a non-member of a public one they are
// viewing; the server refuses that subscription's read marker, which is the right outcome.
function ChannelListener({
    channelId,
    channelName,
    userId,
    isOpen,
    onMessage,
}: {
    channelId: number;
    channelName: string;
    userId: number;
    isOpen: boolean;
    onMessage: (message: Message, visible: boolean) => void;
}) {
    useEcho<Message>(
        `channel.${channelId}`,
        'MessageCreated',
        (message) => {
            const visible = document.visibilityState === 'visible';
            onMessage(message, visible);

            if (isOpen && visible && message.userId !== userId) {
                void api('POST', `/channels/${channelName}/read`, { message_id: message.id }).catch(() => undefined);
            }
        },
        [channelId, isOpen, userId],
    );

    return null;
}
