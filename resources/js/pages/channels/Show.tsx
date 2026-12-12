import { Head, router, usePage } from '@inertiajs/react';
import { useEffect, useReducer, useState } from 'react';

import Composer from '../../components/Composer';
import Icon from '../../components/Icon';
import MessageList from '../../components/MessageList';
import ThreadPanel from '../../components/ThreadPanel';
import AppShell from '../../layouts/AppShell';
import { useChannelRealtime } from '../../hooks/useChannelRealtime';
import { useTyping } from '../../hooks/useTyping';
import { PresenceDot } from '../../components/Avatar';
import { useOnline } from '../../components/PresenceProvider';
import { api } from '../../lib/api';
import { mergeById, reconcile } from '../../lib/messages';
import { editedText, patchById, threadReduce } from '../../lib/thread';
import ChannelMembers from '../../components/ChannelMembers';
import type { Channel, Member, Message, Reaction, Shared } from '../../types';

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
    const { user, members: everyone, isAdmin, emoji, dms } = usePage<Shared>().props;
    const online = useOnline();
    const peer = channel.is_dm ? dms.find((dm) => dm.id === channel.id) : undefined;
    const title = peer ? peer.userName : `#${channel.name}`;
    const typing = useTyping(channel.id, user);
    const [panel, setPanel] = useState(false);
    const [thread, dispatch] = useReducer(threadReduce, null);
    const [threadReload, setThreadReload] = useState(0);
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
    const [loadError, setLoadError] = useState<string | false>(false);

    // Replies live in the thread panel, never in the channel timeline; their count arrives as its own event.
    const created = (message: Message) => {
        typing.stop(message.userId);
        if (message.parentId) dispatch({ type: 'created', message });
        else setMessages((current) => mergeById(current, [message]));
    };
    const edited = (message: Message) => {
        setMessages((current) => patchById(current, message.id, editedText(message)));
        dispatch({ type: 'updated', message });
    };
    const deleted = (id: number, parentId: number | null) => {
        if (!parentId) setMessages((current) => current.filter((m) => m.id !== id));
        dispatch({ type: 'deleted', id, parentId });
    };
    const reacted = (messageId: number, reactions: Reaction[]) => {
        setMessages((current) => patchById(current, messageId, { reactions }));
        dispatch({ type: 'reactions', messageId, reactions });
    };

    async function toggleReaction(message: Message, glyph: string) {
        const mine = message.reactions.find((r) => r.emoji === glyph)?.userIds.includes(user.id) ?? false;
        try {
            const reactions = await api<Reaction[]>(
                mine ? 'DELETE' : 'POST',
                mine
                    ? `/messages/${message.id}/reactions/${encodeURIComponent(glyph)}`
                    : `/messages/${message.id}/reactions`,
                mine ? undefined : { emoji: glyph },
            );
            reacted(message.id, reactions);
        } catch (e) {
            setLoadError(e instanceof Error ? e.message : 'Could not react');
        }
    }

    const status = useChannelRealtime(channel.id, {
        onCreated: created,
        onUpdated: edited,
        onDeleted: deleted,
        onReactions: reacted,
        onReplies: (messageId, replyCount, lastReplyAt) => {
            setMessages((current) => patchById(current, messageId, { replyCount, lastReplyAt }));
            dispatch({ type: 'replies', messageId, replyCount, lastReplyAt });
        },
        onReconnected: () => {
            void backfill();
            setThreadReload((n) => n + 1);
        },
    });

    async function backfill() {
        try {
            const newest = await api<Message[]>('GET', `/channels/${channel.name}/messages`);
            setMessages((current) => reconcile(current, newest, PAGE_SIZE));
            setLoadError(false);
        } catch {
            setLoadError('Could not load messages. Check your connection and try again.');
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
            setLoadError('Could not load messages. Check your connection and try again.');
        }
    }

    return (
        <div className="flex min-h-0 flex-1">
            <div className={`min-h-0 min-w-0 flex-1 flex-col ${thread || panel ? 'hidden md:flex' : 'flex'}`}>
                <Head title={title} />
                <header className="flex h-12 shrink-0 items-center gap-2 border-b border-line py-2 pr-5 pl-14 md:pl-5">
                    <h1 className="flex shrink-0 items-center gap-1.5 text-lg font-black">
                        {peer ? (
                            <PresenceDot online={online.has(peer.userId)} />
                        ) : (
                            <Icon name={channel.is_private ? 'lock' : 'hash'} size={16} />
                        )}
                        {peer ? peer.userName : channel.name}
                    </h1>
                    {channel.is_dm ? (
                        <span className="min-w-0 flex-1" />
                    ) : editingTopic ? (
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
                    {!channel.is_dm && (
                        <button
                            type="button"
                            aria-label="Members"
                            aria-expanded={panel}
                            onClick={() => {
                                dispatch({ type: 'close' });
                                setPanel((open) => !open);
                            }}
                            className="ml-auto flex shrink-0 items-center gap-1.5 rounded-md border border-line px-2 py-1 text-sm hover:bg-wash"
                        >
                            <Icon name="users" size={14} />
                            {channelMembers.length}
                        </button>
                    )}
                </header>
                {status !== 'connected' && (
                    <p role="status" className="bg-warn-bg px-5 py-1 text-sm text-warn-ink">
                        {status === 'connecting' ? 'Connecting…' : 'Reconnecting… messages may be delayed'}
                    </p>
                )}
                {loadError && (
                    <p role="alert" className="bg-danger-bg px-5 py-1 text-sm text-danger">
                        {loadError}
                    </p>
                )}
                <MessageList
                    messages={messages}
                    currentUserId={user.id}
                    members={everyone}
                    emoji={emoji}
                    canReact={isMember}
                    openThreadId={thread?.root.id ?? null}
                    onToggleReaction={(message, glyph) => void toggleReaction(message, glyph)}
                    onOpenThread={(message) => {
                        setPanel(false);
                        dispatch({ type: 'open', root: message });
                    }}
                    canLoadOlder={canLoadOlder}
                    onLoadOlder={() => void loadOlder()}
                    onEdited={edited}
                    onDeleted={(id) => deleted(id, null)}
                />
                <p role="status" className="h-5 shrink-0 px-5 text-xs text-ink-muted">
                    {typing.label}
                </p>
                {isMember ? (
                    <Composer
                        url={`/channels/${channel.name}/messages`}
                        uploadUrl={`/channels/${channel.name}/files`}
                        label={`Message ${title}`}
                        members={everyone}
                        onSent={created}
                        onTyping={typing.notify}
                    />
                ) : (
                    <div className="flex items-center justify-between gap-3 border-t border-line bg-wash px-5 py-3">
                        <p className="text-sm text-ink-muted">You are viewing {title}.</p>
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
            {thread && (
                <ThreadPanel
                    thread={thread}
                    uploadUrl={`/channels/${channel.name}/files`}
                    me={user.id}
                    members={everyone}
                    emoji={emoji}
                    canReact={isMember}
                    reload={threadReload}
                    onLoaded={(root, replies) => dispatch({ type: 'loaded', root, replies })}
                    onFailed={() => setLoadError('Could not load the thread.')}
                    onSent={created}
                    onEdited={edited}
                    onDeleted={(id) => deleted(id, id === thread.root.id ? null : thread.root.id)}
                    onToggleReaction={(message, glyph) => void toggleReaction(message, glyph)}
                    onClose={() => dispatch({ type: 'close' })}
                />
            )}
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
