import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import Composer from '../../components/Composer';
import MessageList from '../../components/MessageList';
import AppShell from '../../layouts/AppShell';
import { useChannelRealtime } from '../../hooks/useChannelRealtime';
import { api } from '../../lib/api';
import { mergeById, reconcile, replaceById } from '../../lib/messages';
import type { Channel, Message } from '../../types';

interface Props {
    channel: Channel;
    isMember: boolean;
    messages: Message[];
}

const PAGE_SIZE = 50;

// Keyed by channel: Inertia keeps component state across same-page visits, which would show the old channel's messages.
export default function Show(props: Props) {
    return <ChannelView key={props.channel.id} {...props} />;
}

function ChannelView({ channel, isMember, messages: newestFirst }: Props) {
    const { user } = usePage<{ user: { id: number } }>().props;
    const [messages, setMessages] = useState<Message[]>(() => [...newestFirst].reverse());
    const [canLoadOlder, setCanLoadOlder] = useState(newestFirst.length === PAGE_SIZE);
    const [loadError, setLoadError] = useState(false);

    const status = useChannelRealtime(channel.id, {
        onCreated: (message) => setMessages((current) => mergeById(current, [message])),
        onUpdated: (message) => setMessages((current) => replaceById(current, message)),
        onDeleted: (id) => setMessages((current) => current.filter((m) => m.id !== id)),
        onReconnected: () => void backfill(),
    });

    async function backfill() {
        try {
            const newest = await api<Message[]>('GET', `/channels/${channel.name}/messages`);
            setMessages((current) => reconcile(current, newest, PAGE_SIZE));
            setLoadError(false);
        } catch {
            setLoadError(true);
        }
    }

    // The page was rendered before the socket subscribed; anything posted in between would otherwise stay missing.
    useEffect(() => {
        void backfill();
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    async function loadOlder() {
        try {
            const page = await api<Message[]>('GET', `/channels/${channel.name}/messages?before=${messages[0].id}`);
            setMessages((current) => mergeById(current, page));
            setCanLoadOlder(page.length === PAGE_SIZE);
            setLoadError(false);
        } catch {
            setLoadError(true);
        }
    }

    return (
        <div className="flex min-h-0 flex-1 flex-col">
            <Head title={`#${channel.name}`} />
            <header className="border-b border-neutral-800 py-3 pr-4 pl-14 md:pl-4">
                <h1 className="font-semibold">#{channel.name}</h1>
                {channel.topic && <p className="text-sm text-neutral-400">{channel.topic}</p>}
            </header>
            {status !== 'connected' && (
                <p role="status" className="bg-amber-900/40 px-4 py-1 text-xs text-amber-200">
                    {status === 'connecting' ? 'Connecting…' : 'Reconnecting… messages may be delayed'}
                </p>
            )}
            {loadError && (
                <p role="alert" className="bg-red-900/40 px-4 py-1 text-xs text-red-200">
                    Could not load messages. Check your connection and try again.
                </p>
            )}
            <MessageList
                messages={messages}
                currentUserId={user.id}
                canLoadOlder={canLoadOlder}
                onLoadOlder={() => void loadOlder()}
                onEdited={(edited) => setMessages((current) => current.map((m) => (m.id === edited.id ? edited : m)))}
                onDeleted={(id) => setMessages((current) => current.filter((m) => m.id !== id))}
            />
            {isMember ? (
                <Composer
                    channelName={channel.name}
                    onSent={(message) => setMessages((current) => mergeById(current, [message]))}
                />
            ) : (
                <div className="border-t border-neutral-800 p-4">
                    <button
                        type="button"
                        onClick={() => router.post(`/channels/${channel.name}/members`)}
                        className="rounded-md bg-violet-600 px-4 py-2 text-sm font-medium hover:bg-violet-500"
                    >
                        Join #{channel.name}
                    </button>
                </div>
            )}
        </div>
    );
}

Show.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
