import { useLayoutEffect, useRef, useState } from 'react';

import { api } from '../lib/api';
import { isSubmitKey } from '../lib/keys';
import type { Message } from '../types';
import Icon from './Icon';

interface Props {
    channelName: string;
    onSent: (message: Message) => void;
}

const MAX_HEIGHT_PX = 200;

export default function Composer({ channelName, onSent }: Props) {
    const [body, setBody] = useState('');
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const field = useRef<HTMLTextAreaElement>(null);

    // Grow with the text up to about 8 lines, then scroll inside.
    useLayoutEffect(() => {
        const el = field.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
    }, [body]);

    async function send() {
        if (!body.trim() || sending) return;

        const sent = body;
        setSending(true);
        setError(null);
        try {
            onSent(await api<Message>('POST', `/channels/${channelName}/messages`, { body: sent }));
            // Text typed while the request was in flight stays.
            setBody((current) => (current === sent ? '' : current));
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not send');
        } finally {
            setSending(false);
            field.current?.focus();
        }
    }

    const empty = !body.trim();

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
            className="px-5 pt-1 pb-4"
        >
            <div className="rounded-lg border border-line-strong bg-white focus-within:border-ink-muted focus-within:shadow-[0_0_0_1px_var(--color-ink-muted)]">
                <label htmlFor="composer" className="sr-only">
                    Message #{channelName}
                </label>
                <textarea
                    id="composer"
                    ref={field}
                    value={body}
                    rows={1}
                    maxLength={10000}
                    placeholder={`Message #${channelName}`}
                    onChange={(event) => setBody(event.target.value)}
                    onKeyDown={(event) => {
                        if (isSubmitKey(event)) {
                            event.preventDefault();
                            void send();
                        }
                    }}
                    className="block w-full resize-none bg-transparent px-3 pt-3 pb-1 text-base leading-[1.46] outline-none placeholder:text-ink-muted md:text-[15px] placeholder:text-ink-muted focus-visible:outline-none"
                />
                <div className="flex items-center justify-between px-2 pb-2">
                    <p className="hidden pl-1 text-xs text-ink-muted pointer-fine:block">
                        <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
                    </p>
                    <button
                        type="submit"
                        disabled={empty || sending}
                        aria-label="Send message"
                        className="flex items-center gap-1.5 rounded-md bg-send px-3 py-1.5 text-sm font-semibold text-white hover:bg-send-hover disabled:bg-wash disabled:text-ink-muted"
                    >
                        <Icon name="send" size={14} />
                        Send
                    </button>
                </div>
            </div>
            {error && (
                <p role="alert" className="mt-1 text-sm text-danger">
                    {error}
                </p>
            )}
        </form>
    );
}
