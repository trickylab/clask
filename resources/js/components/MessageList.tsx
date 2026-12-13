import { useEffect, useMemo, useState } from 'react';

import { useStickToBottom } from '../hooks/useStickToBottom';
import { api } from '../lib/api';
import { isSubmitKey } from '../lib/keys';
import { buildTimeline } from '../lib/timeline';
import { decodeMentions, encodeMentions, mentionsUser } from '../lib/mentions';
import type { Member, Message } from '../types';
import Attachments from './Attachments';
import Avatar from './Avatar';
import FormattedText from './FormattedText';
import Icon from './Icon';
import { EmojiPicker, ReactionBar } from './Reactions';

interface Props {
    label?: string;
    threaded?: boolean;
    messages: Message[];
    currentUserId: number;
    members: Member[];
    emoji: string[];
    canReact: boolean;
    openThreadId: number | null;
    onToggleReaction: (message: Message, emoji: string) => void;
    onOpenThread: (message: Message) => void;
    canLoadOlder: boolean;
    onLoadOlder: () => void;
    onEdited: (message: Message) => void;
    onDeleted: (id: number) => void;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// The 36px gutter fits "11:21" but not "11:21 AM".
const shortTime = (iso: string) => time(iso).replace(/\s?[AP]M$/i, '');

export default function MessageList({
    label = 'Messages',
    threaded = false,
    messages,
    currentUserId,
    members,
    emoji,
    canReact,
    openThreadId,
    onToggleReaction,
    onOpenThread,
    canLoadOlder,
    onLoadOlder,
    onEdited,
    onDeleted,
}: Props) {
    const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
    const [confirming, setConfirming] = useState<number | null>(null);
    const [picking, setPicking] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [busy, setBusy] = useState(false);
    const { ref, unseen, scrollToBottom, onScroll, keepPinned } = useStickToBottom(messages, currentUserId);
    const timeline = useMemo(() => buildTimeline(messages), [messages]);

    // A remote delete must not leave an editor or confirm bar pointing at a row that no longer exists.
    useEffect(() => {
        const exists = (id: number | undefined) => messages.some((message) => message.id === id);
        if (editing && !exists(editing.id)) setEditing(null);
        if (confirming !== null && !exists(confirming)) setConfirming(null);
        if (picking !== null && !exists(picking)) setPicking(null);
    }, [messages, editing, confirming, picking]);

    // Focus must land somewhere sensible after a control unmounts, or keyboard users drop to <body>.
    function focusRow(id: number, action: 'edit' | 'delete') {
        requestAnimationFrame(() =>
            ref.current?.querySelector<HTMLElement>(`[data-message-id="${id}"] [data-action="${action}"]`)?.focus(),
        );
    }

    function closeEditor(id: number) {
        setEditing(null);
        focusRow(id, 'edit');
    }

    async function saveEdit() {
        if (!editing || busy || !editing.body.trim()) return;

        const { id } = editing;
        const body = encodeMentions(editing.body, members);
        if (body === messages.find((message) => message.id === id)?.body) return closeEditor(id);

        setBusy(true);
        try {
            onEdited(await api<Message>('PATCH', `/messages/${id}`, { body }));
            setEditing((current) => (current?.id === id ? null : current));
            setError(null);
            focusRow(id, 'edit');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not save');
        } finally {
            setBusy(false);
        }
    }

    async function remove(id: number) {
        if (busy) return;

        setBusy(true);
        try {
            await api('DELETE', `/messages/${id}`);
            onDeleted(id);
            setConfirming(null);
            setError(null);
            document.getElementById('composer')?.focus();
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete');
        } finally {
            setBusy(false);
        }
    }

    return (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <ol
                ref={ref}
                role="list"
                onScroll={onScroll}
                onKeyDown={(event) => event.key === 'Escape' && setConfirming(null)}
                className="relative flex-1 overflow-y-auto pb-4"
                aria-label={label}
            >
                {canLoadOlder && (
                    <li className="py-3 text-center">
                        <button
                            type="button"
                            onClick={onLoadOlder}
                            className="rounded-full border border-line px-3 py-1 text-sm text-link hover:bg-wash"
                        >
                            Load older messages
                        </button>
                    </li>
                )}
                {error && (
                    <li role="alert" className="px-5 py-1 text-sm text-danger">
                        {error}
                    </li>
                )}
                {timeline.map((item) => {
                    if (item.kind === 'day') {
                        return (
                            <li key={`day-${item.key}`} className="relative my-3 flex items-center px-5">
                                <div className="h-px flex-1 bg-line" aria-hidden />
                                <h2 className="mx-3 rounded-full border border-line bg-white px-3 py-0.5 text-xs font-bold">
                                    {item.label}
                                </h2>
                                <div className="h-px flex-1 bg-line" aria-hidden />
                            </li>
                        );
                    }

                    const { message, grouped } = item;
                    const mine = message.userId === currentUserId;
                    const isEditing = editing?.id === message.id;

                    return (
                        <li
                            key={message.id}
                            data-message-id={message.id}
                            // A tap focuses the row, which reveals its toolbar on touch screens that have no hover.
                            tabIndex={-1}
                            className={`group relative flex gap-2 px-5 hover:bg-wash focus-within:bg-wash ${
                                grouped ? 'py-px' : 'mt-2 pt-1 pb-px'
                            } ${mentionsUser(message.body, currentUserId) && !mine ? 'bg-[#fef8e1] hover:bg-[#fcf0c4]' : ''}`}
                        >
                            <div className="w-9 shrink-0 pt-0.5">
                                {grouped ? (
                                    <time
                                        dateTime={message.createdAt}
                                        title={time(message.createdAt)}
                                        className="sr-only pt-1 text-right text-[11px] whitespace-nowrap text-ink-muted group-focus-within:not-sr-only group-hover:not-sr-only"
                                    >
                                        {shortTime(message.createdAt)}
                                    </time>
                                ) : (
                                    <Avatar userId={message.userId} name={message.userName} />
                                )}
                            </div>

                            <div className="min-w-0 flex-1">
                                {!grouped && (
                                    <div className="flex items-baseline gap-2">
                                        <span className="text-[15px] font-black">{message.userName}</span>
                                        <time dateTime={message.createdAt} className="text-xs text-ink-muted">
                                            {time(message.createdAt)}
                                        </time>
                                    </div>
                                )}

                                {isEditing ? (
                                    <div className="mt-1 rounded-lg border border-line-strong bg-white p-2 focus-within:border-ink-muted focus-within:shadow-[0_0_0_1px_var(--color-ink-muted)]">
                                        <textarea
                                            aria-label="Edit message"
                                            value={editing.body}
                                            maxLength={10000}
                                            autoFocus
                                            rows={2}
                                            onChange={(event) =>
                                                setEditing({ id: message.id, body: event.target.value })
                                            }
                                            onKeyDown={(event) => {
                                                if (event.key === 'Escape' && !event.nativeEvent.isComposing) {
                                                    closeEditor(message.id);
                                                }
                                                if (isSubmitKey(event)) {
                                                    event.preventDefault();
                                                    void saveEdit();
                                                }
                                            }}
                                            className="w-full resize-none bg-transparent text-base outline-none md:text-[15px]"
                                        />
                                        <div className="mt-1 flex justify-end gap-2 text-sm">
                                            <button
                                                type="button"
                                                onClick={() => closeEditor(message.id)}
                                                className="rounded-md border border-line-strong px-3 py-1 font-medium hover:bg-wash"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void saveEdit()}
                                                disabled={busy}
                                                className="rounded-md bg-send px-3 py-1 font-medium text-white hover:bg-send-hover disabled:opacity-60"
                                            >
                                                Save
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        {message.body && (
                                            <FormattedText body={message.body} members={members} me={currentUserId} />
                                        )}
                                        {message.editedAt && <span className="text-xs text-ink-muted">(edited)</span>}
                                        <Attachments items={message.attachments} onLoad={keepPinned} />
                                    </div>
                                )}
                                {message.reactions.length > 0 && (
                                    <ReactionBar
                                        reactions={message.reactions}
                                        me={currentUserId}
                                        members={members}
                                        canReact={canReact}
                                        onToggle={(glyph) => onToggleReaction(message, glyph)}
                                    />
                                )}
                                {!threaded && message.replyCount > 0 && (
                                    <button
                                        type="button"
                                        onClick={() => onOpenThread(message)}
                                        title={
                                            message.lastReplyAt ? `Last reply ${time(message.lastReplyAt)}` : undefined
                                        }
                                        className={`mt-1 -ml-1 rounded px-1 text-xs font-semibold text-link hover:bg-white hover:underline ${
                                            openThreadId === message.id ? 'bg-white' : ''
                                        }`}
                                    >
                                        {message.replyCount} {message.replyCount === 1 ? 'reply' : 'replies'}
                                    </button>
                                )}
                            </div>

                            {!isEditing && (
                                <div
                                    className={`absolute -top-3 right-5 flex items-center rounded-lg border border-line bg-white p-0.5 shadow-sm group-focus-within:pointer-events-auto group-focus-within:opacity-100 group-hover:pointer-events-auto group-hover:opacity-100 ${
                                        confirming === message.id || picking === message.id
                                            ? ''
                                            : 'pointer-events-none opacity-0'
                                    }`}
                                >
                                    {confirming === message.id ? (
                                        <>
                                            <button
                                                type="button"
                                                autoFocus
                                                disabled={busy}
                                                onClick={() => void remove(message.id)}
                                                className="rounded-md px-2 py-1 text-sm font-semibold text-danger hover:bg-wash disabled:opacity-60"
                                            >
                                                Confirm delete
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setConfirming(null);
                                                    focusRow(message.id, 'delete');
                                                }}
                                                className="rounded-md px-2 py-1 text-sm hover:bg-wash"
                                            >
                                                Cancel
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            {canReact && (
                                                <button
                                                    type="button"
                                                    aria-label="Add reaction"
                                                    title="Add reaction"
                                                    aria-expanded={picking === message.id}
                                                    onClick={() =>
                                                        setPicking(picking === message.id ? null : message.id)
                                                    }
                                                    className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-ink"
                                                >
                                                    <Icon name="smile" size={15} />
                                                </button>
                                            )}
                                            {!threaded && (
                                                <button
                                                    type="button"
                                                    aria-label="Reply in thread"
                                                    title="Reply in thread"
                                                    data-action="reply"
                                                    onClick={() => onOpenThread(message)}
                                                    className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-ink"
                                                >
                                                    <Icon name="message" size={15} />
                                                </button>
                                            )}
                                            {mine && (
                                                <>
                                                    <button
                                                        type="button"
                                                        aria-label="Edit message"
                                                        title="Edit message"
                                                        data-action="edit"
                                                        onClick={() => {
                                                            setConfirming(null);
                                                            setEditing({
                                                                id: message.id,
                                                                body: decodeMentions(message.body, members),
                                                            });
                                                        }}
                                                        className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-ink"
                                                    >
                                                        <Icon name="edit" size={15} />
                                                    </button>
                                                    <button
                                                        type="button"
                                                        aria-label="Delete message"
                                                        title="Delete message"
                                                        data-action="delete"
                                                        onClick={() => setConfirming(message.id)}
                                                        className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-danger"
                                                    >
                                                        <Icon name="trash" size={15} />
                                                    </button>
                                                </>
                                            )}
                                        </>
                                    )}
                                    {picking === message.id && (
                                        <EmojiPicker
                                            emoji={emoji}
                                            onClose={() => setPicking(null)}
                                            onPick={(glyph) => {
                                                setPicking(null);
                                                onToggleReaction(message, glyph);
                                            }}
                                        />
                                    )}
                                </div>
                            )}
                        </li>
                    );
                })}
            </ol>

            {unseen > 0 && (
                <button
                    type="button"
                    onClick={scrollToBottom}
                    className="absolute bottom-3 left-1/2 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-link px-4 py-1.5 text-sm font-semibold text-white shadow-md"
                >
                    <Icon name="arrowDown" size={14} />
                    {unseen === 1 ? 'New message' : 'New messages'}
                </button>
            )}
        </div>
    );
}
