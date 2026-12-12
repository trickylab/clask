import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import Composer from '../../components/Composer';
import Icon from '../../components/Icon';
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
            <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line py-2 pr-5 pl-14 md:pl-5">
                <h1 className="flex shrink-0 items-center gap-1.5 text-lg font-black">
                    <Icon name={channel.is_private ? 'lock' : 'hash'} size={16} />
                    {channel.name}
                </h1>
                {channel.topic && (
                    <p className="truncate border-l border-line pl-3 text-sm text-ink-muted">{channel.topic}</p>
                )}
            </header>
            {status !== 'connected' && (
                <p role="status" className="bg-warn-bg px-5 py-1 text-sm text-warn-ink">
                    {status === 'connecting' ? 'Connecting…' : 'Reconnecting… messages may be delayed'}
                </p>
            )}
            {loadError && (
                <p role="alert" className="bg-danger-bg px-5 py-1 text-sm text-danger">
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
                <div className="flex items-center justify-between gap-3 border-t border-line bg-wash px-5 py-3">
                    <p className="text-sm text-ink-muted">You are viewing #{channel.name}.</p>
                    <button
                        type="button"
                        onClick={() => router.post(`/channels/${channel.name}/members`)}
                        className="rounded-md bg-send px-4 py-1.5 text-sm font-semibold text-white hover:bg-send-hover"
                    >
                        Join #{channel.name}
                    </button>
                </div>
            )}
        </div>
    );
}

Show.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
