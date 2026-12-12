import { useMemo, useState } from 'react';

import { useStickToBottom } from '../hooks/useStickToBottom';
import { api } from '../lib/api';
import { buildTimeline } from '../lib/timeline';
import type { Message } from '../types';
import Avatar from './Avatar';
import FormattedText from './FormattedText';
import Icon from './Icon';

interface Props {
    messages: Message[];
    currentUserId: number;
    canLoadOlder: boolean;
    onLoadOlder: () => void;
    onEdited: (message: Message) => void;
    onDeleted: (id: number) => void;
}

const time = (iso: string) => new Date(iso).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
// The 36px gutter fits "11:21" but not "11:21 AM".
const shortTime = (iso: string) => time(iso).replace(/\s?[AP]M$/i, '');

export default function MessageList({
    messages,
    currentUserId,
    canLoadOlder,
    onLoadOlder,
    onEdited,
    onDeleted,
}: Props) {
    const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
    const [confirming, setConfirming] = useState<number | null>(null);
    const [error, setError] = useState<string | null>(null);
    const { ref, unseen, scrollToBottom, onScroll } = useStickToBottom(messages, currentUserId);
    const timeline = useMemo(() => buildTimeline(messages), [messages]);

    async function saveEdit() {
        if (!editing || !editing.body.trim()) return;

        try {
            onEdited(await api<Message>('PATCH', `/messages/${editing.id}`, { body: editing.body }));
            setEditing(null);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not save');
        }
    }

    async function remove(id: number) {
        try {
            await api('DELETE', `/messages/${id}`);
            onDeleted(id);
            setConfirming(null);
            setError(null);
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete');
        }
    }

    return (
        <div className="relative flex min-h-0 flex-1 flex-col">
            <ol ref={ref} onScroll={onScroll} className="flex-1 overflow-y-auto pb-4" aria-label="Messages">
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
                            className={`group relative flex gap-2 px-5 hover:bg-wash focus-within:bg-wash ${
                                grouped ? 'py-px' : 'mt-2 pt-1 pb-px'
                            }`}
                        >
                            <div className="w-9 shrink-0 pt-0.5">
                                {grouped ? (
                                    <time
                                        dateTime={message.createdAt}
                                        title={time(message.createdAt)}
                                        className="hidden pt-1 text-right text-[11px] whitespace-nowrap text-ink-muted group-hover:block"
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
                                    <div className="mt-1 rounded-lg border border-line-strong bg-white p-2">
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
                                                if (event.key === 'Escape') setEditing(null);
                                                if (
                                                    event.key === 'Enter' &&
                                                    !event.shiftKey &&
                                                    !event.nativeEvent.isComposing &&
                                                    event.keyCode !== 229
                                                ) {
                                                    event.preventDefault();
                                                    void saveEdit();
                                                }
                                            }}
                                            className="w-full resize-none bg-transparent text-[15px] outline-none"
                                        />
                                        <div className="mt-1 flex justify-end gap-2 text-sm">
                                            <button
                                                type="button"
                                                onClick={() => setEditing(null)}
                                                className="rounded-md border border-line-strong px-3 py-1 font-medium hover:bg-wash"
                                            >
                                                Cancel
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => void saveEdit()}
                                                className="rounded-md bg-send px-3 py-1 font-medium text-white hover:bg-send-hover"
                                            >
                                                Save
                                            </button>
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        <FormattedText body={message.body} />
                                        {message.editedAt && <span className="text-xs text-ink-muted">(edited)</span>}
                                    </div>
                                )}
                            </div>

                            {mine && !isEditing && (
                                <div
                                    className={`absolute -top-3 right-5 flex items-center rounded-lg border border-line bg-white p-0.5 shadow-sm group-focus-within:flex group-hover:flex ${
                                        confirming === message.id ? 'flex' : 'hidden'
                                    }`}
                                >
                                    {confirming === message.id ? (
                                        <>
                                            <button
                                                type="button"
                                                onClick={() => void remove(message.id)}
                                                className="rounded-md px-2 py-1 text-sm font-semibold text-danger hover:bg-wash"
                                            >
                                                Confirm delete
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setConfirming(null)}
                                                className="rounded-md px-2 py-1 text-sm hover:bg-wash"
                                            >
                                                Cancel
                                            </button>
                                        </>
                                    ) : (
                                        <>
                                            <button
                                                type="button"
                                                aria-label="Edit message"
                                                title="Edit message"
                                                onClick={() => setEditing({ id: message.id, body: message.body })}
                                                className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-ink"
                                            >
                                                <Icon name="edit" size={15} />
                                            </button>
                                            <button
                                                type="button"
                                                aria-label="Delete message"
                                                title="Delete message"
                                                onClick={() => setConfirming(message.id)}
                                                className="rounded-md p-1.5 text-ink-muted hover:bg-wash hover:text-danger"
                                            >
                                                <Icon name="trash" size={15} />
                                            </button>
                                        </>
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
