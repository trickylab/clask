import { useState } from 'react';

import { api } from '../lib/api';
import type { Message } from '../types';

interface Props {
    channelName: string;
    onSent: (message: Message) => void;
}

export default function Composer({ channelName, onSent }: Props) {
    const [body, setBody] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);

    async function send() {
        if (!body.trim() || sending) return;

        setSending(true);
        setError(null);
        try {
            onSent(await api<Message>('POST', `/channels/${channelName}/messages`, { body }));
            setBody('');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not send');
        } finally {
            setSending(false);
        }
    }

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
            className="border-t border-neutral-800 p-4"
        >
            <label htmlFor="composer" className="sr-only">
                Message #{channelName}
            </label>
            <textarea
                id="composer"
                value={body}
                rows={2}
                maxLength={10000}
                placeholder={`Message #${channelName}`}
                onChange={(event) => setBody(event.target.value)}
                onKeyDown={(event) => {
                    if (
                        event.key === 'Enter' &&
                        !event.shiftKey &&
                        !event.nativeEvent.isComposing &&
                        event.keyCode !== 229
                    ) {
                        event.preventDefault();
                        void send();
                    }
                }}
                className="w-full resize-none rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-violet-500"
            />
            {error && (
                <p role="alert" className="mt-1 text-sm text-red-400">
                    {error}
                </p>
            )}
        </form>
    );
}
