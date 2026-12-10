import { useState } from 'react';

import { api } from '../lib/api';
import type { Message } from '../types';

interface Props {
    messages: Message[];
    currentUserId: number;
    canLoadOlder: boolean;
    onLoadOlder: () => void;
    onEdited: (message: Message) => void;
    onDeleted: (id: number) => void;
}

export default function MessageList({
    messages,
    currentUserId,
    canLoadOlder,
    onLoadOlder,
    onEdited,
    onDeleted,
}: Props) {
    const [editing, setEditing] = useState<{ id: number; body: string } | null>(null);
    const [error, setError] = useState<string | null>(null);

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
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not delete');
        }
    }

    return (
        <ol className="flex-1 overflow-y-auto p-4" aria-label="Messages">
            {canLoadOlder && (
                <li className="mb-3 text-center">
                    <button type="button" onClick={onLoadOlder} className="text-sm text-violet-400 hover:underline">
                        Load older messages
                    </button>
                </li>
            )}
            {error && (
                <li role="alert" className="mb-2 text-sm text-red-400">
                    {error}
                </li>
            )}
            {messages.map((message) => (
                <li key={message.id} className="group mb-3">
                    <div className="flex items-baseline gap-2">
                        <span className="text-sm font-semibold">{message.userName}</span>
                        <time dateTime={message.createdAt} className="text-xs text-neutral-500">
                            {new Date(message.createdAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </time>
                        {message.editedAt && <span className="text-xs text-neutral-500">(edited)</span>}
                        {message.userId === currentUserId && editing?.id !== message.id && (
                            <span className="ml-auto flex gap-2 text-xs opacity-0 group-focus-within:opacity-100 group-hover:opacity-100">
                                <button
                                    type="button"
                                    onClick={() => setEditing({ id: message.id, body: message.body })}
                                >
                                    Edit
                                </button>
                                <button type="button" onClick={() => void remove(message.id)}>
                                    Delete
                                </button>
                            </span>
                        )}
                    </div>
                    {editing?.id === message.id ? (
                        <div className="mt-1">
                            <textarea
                                aria-label="Edit message"
                                value={editing.body}
                                maxLength={10000}
                                onChange={(event) => setEditing({ id: message.id, body: event.target.value })}
                                className="w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm"
                            />
                            <div className="mt-1 flex gap-2 text-xs">
                                <button type="button" onClick={() => void saveEdit()}>
                                    Save
                                </button>
                                <button type="button" onClick={() => setEditing(null)}>
                                    Cancel
                                </button>
                            </div>
                        </div>
                    ) : (
                        <p className="text-sm break-words whitespace-pre-wrap">{message.body}</p>
                    )}
                </li>
            ))}
        </ol>
    );
}
