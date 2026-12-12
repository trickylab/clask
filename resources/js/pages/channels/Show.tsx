import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useState } from 'react';

import Composer from '../../components/Composer';
import Icon from '../../components/Icon';
import MessageList from '../../components/MessageList';
import AppShell from '../../layouts/AppShell';
import { useChannelRealtime } from '../../hooks/useChannelRealtime';
import { api } from '../../lib/api';
import { mergeById, reconcile, replaceById } from '../../lib/messages';
import ChannelMembers from '../../components/ChannelMembers';
import type { Channel, Member, Message, Shared } from '../../types';

interface Props {
    channel: Channel;
    isMember: boolean;
    messages: Message[];
    channelMembers: Member[];
}

const PAGE_SIZE = 50;

// Keyed by channel: Inertia keeps component state across same-page visits, which would show the old channel's messages.
export default function Show(props: Props) {
    return <ChannelView key={props.channel.id} {...props} />;
}

function ChannelView({ channel, isMember, messages: newestFirst, channelMembers }: Props) {
    const { user, members: everyone, isAdmin } = usePage<Shared>().props;
    const [panel, setPanel] = useState(false);
    const [editingTopic, setEditingTopic] = useState(false);
    const [topic, setTopic] = useState(channel.topic ?? '');
    const [topicError, setTopicError] = useState<string | null>(null);

    async function saveTopic() {
        try {
            await api('PATCH', `/channels/${channel.name}`, { topic });
            setEditingTopic(false);
            setTopicError(null);
            router.reload({ only: ['channel'] });
        } catch (e) {
            setTopicError(e instanceof Error ? e.message : 'Could not save the topic');
        }
    }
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
        <div className="flex min-h-0 flex-1">
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
                <Head title={`#${channel.name}`} />
                <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line py-2 pr-5 pl-14 md:pl-5">
                    <h1 className="flex shrink-0 items-center gap-1.5 text-lg font-black">
                        <Icon name={channel.is_private ? 'lock' : 'hash'} size={16} />
                        {channel.name}
                    </h1>
                    {editingTopic ? (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                void saveTopic();
                            }}
                            className="flex min-w-0 flex-1 items-center gap-2 border-l border-line pl-3"
                        >
                            <label htmlFor="topic" className="sr-only">
                                Topic
                            </label>
                            <input
                                id="topic"
                                autoFocus
                                value={topic}
                                maxLength={250}
                                onChange={(event) => setTopic(event.target.value)}
                                onKeyDown={(event) => event.key === 'Escape' && setEditingTopic(false)}
                                className="min-w-0 flex-1 rounded-md border border-line-strong px-2 py-1 text-base md:text-sm"
                            />
                            <button
                                type="submit"
                                className="rounded-md bg-send px-3 py-1 text-sm font-semibold text-white"
                            >
                                Save
                            </button>
                            {topicError && (
                                <span role="alert" className="text-sm text-danger">
                                    {topicError}
                                </span>
                            )}
                        </form>
                    ) : (
                        <button
                            type="button"
                            disabled={!isMember && !isAdmin}
                            onClick={() => {
                                setTopic(channel.topic ?? '');
                                setEditingTopic(true);
                            }}
                            title={isMember || isAdmin ? 'Edit topic' : undefined}
                            className="min-w-0 flex-1 truncate border-l border-line pl-3 text-left text-sm text-ink-muted enabled:hover:text-ink"
                        >
                            {channel.topic || (isMember || isAdmin ? 'Add a topic' : '')}
                        </button>
                    )}
                    <button
                        type="button"
                        aria-label="Members"
                        aria-expanded={panel}
                        onClick={() => setPanel((open) => !open)}
                        className="ml-auto flex shrink-0 items-center gap-1.5 rounded-md border border-line px-2 py-1 text-sm hover:bg-wash"
                    >
                        <Icon name="users" size={14} />
                        {channelMembers.length}
                    </button>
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
                    members={everyone}
                    canLoadOlder={canLoadOlder}
                    onLoadOlder={() => void loadOlder()}
                    onEdited={(edited) =>
                        setMessages((current) => current.map((m) => (m.id === edited.id ? edited : m)))
                    }
                    onDeleted={(id) => setMessages((current) => current.filter((m) => m.id !== id))}
                />
                {isMember ? (
                    <Composer
                        channelName={channel.name}
                        members={everyone}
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
            {panel && (
                <ChannelMembers
                    channelName={channel.name}
                    members={channelMembers}
                    everyone={everyone}
                    canAdd={isMember}
                    isMember={isMember}
                    onClose={() => setPanel(false)}
                />
            )}
        </div>
    );
}

Show.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
