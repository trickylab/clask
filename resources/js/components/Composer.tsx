import { useLayoutEffect, useRef, useState } from 'react';

import { api } from '../lib/api';
import { formatSize, refuse, upload } from '../lib/files';
import { isSubmitKey } from '../lib/keys';
import { encodeMentions, suggest } from '../lib/mentions';
import type { Attachment, Member, Message } from '../types';
import Icon from './Icon';

interface Props {
    url: string;
    uploadUrl: string;
    label: string;
    id?: string;
    autoFocus?: boolean;
    members: Member[];
    onSent: (message: Message) => void;
    onTyping?: () => void;
}

const MAX_HEIGHT_PX = 200;

interface Pending {
    key: number;
    name: string;
    size: number;
    percent: number;
    attachment?: Attachment;
    error?: string;
}

// The `@query` being typed right before the caret, if the `@` starts a word.
function activeMention(text: string, caret: number): { start: number; query: string } | null {
    const match = /(^|[^\p{L}\p{N}_])@([^\s@]{0,30})$/u.exec(text.slice(0, caret));
    return match ? { start: caret - match[2].length - 1, query: match[2] } : null;
}

export default function Composer({
    url,
    uploadUrl,
    label,
    id = 'composer',
    autoFocus,
    members,
    onSent,
    onTyping,
}: Props) {
    const [body, setBody] = useState('');
    const [caret, setCaret] = useState(0);
    const [picked, setPicked] = useState(0);
    const [dismissed, setDismissed] = useState(false);
    const [error, setError] = useState<string | null>(null);
    const [sending, setSending] = useState(false);
    const [files, setFiles] = useState<Pending[]>([]);
    const field = useRef<HTMLTextAreaElement>(null);
    const picker = useRef<HTMLInputElement>(null);
    const counter = useRef(0);

    // Grow with the text up to about 8 lines, then scroll inside.
    useLayoutEffect(() => {
        const el = field.current;
        if (!el) return;
        el.style.height = 'auto';
        el.style.height = `${Math.min(el.scrollHeight, MAX_HEIGHT_PX)}px`;
    }, [body]);

    const mention = dismissed ? null : activeMention(body, caret);
    const options = mention ? suggest(mention.query, members) : [];
    const open = options.length > 0;

    function choose(member: Member) {
        if (!mention) return;
        const next = `${body.slice(0, mention.start)}@${member.name} ${body.slice(caret)}`;
        const position = mention.start + member.name.length + 2;
        setBody(next);
        setCaret(position);
        setPicked(0);
        requestAnimationFrame(() => field.current?.setSelectionRange(position, position));
    }

    const patch = (key: number, change: Partial<Pending>) =>
        setFiles((current) => current.map((file) => (file.key === key ? { ...file, ...change } : file)));

    function addFiles(list: FileList | File[]) {
        const incoming = Array.from(list);
        let count = files.length;
        setError(null);

        for (const file of incoming) {
            const problem = refuse(file, count);
            if (problem) {
                setError(problem);
                continue;
            }

            count += 1;
            const key = (counter.current += 1);
            setFiles((current) => [...current, { key, name: file.name, size: file.size, percent: 0 }]);
            upload(uploadUrl, file, (percent) => patch(key, { percent }))
                .then((attachment) => patch(key, { attachment, percent: 100 }))
                .catch((e) => patch(key, { error: e instanceof Error ? e.message : 'Upload failed.' }));
        }
    }

    const uploading = files.some((file) => !file.attachment && !file.error);
    const ready = files.flatMap((file) => (file.attachment ? [file.attachment.id] : []));

    async function send() {
        if ((!body.trim() && ready.length === 0) || sending || uploading) return;

        const sent = body;
        const sentFiles = ready;
        setSending(true);
        setError(null);
        try {
            onSent(
                await api<Message>('POST', url, {
                    body: encodeMentions(sent, members),
                    attachment_ids: sentFiles,
                }),
            );
            // Text typed while the request was in flight stays.
            setBody((current) => (current === sent ? '' : current));
            setFiles((current) =>
                current.filter((file) => !file.attachment || !sentFiles.includes(file.attachment.id)),
            );
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not send');
        } finally {
            setSending(false);
            field.current?.focus();
        }
    }

    const empty = !body.trim() && ready.length === 0;

    return (
        <form
            onSubmit={(event) => {
                event.preventDefault();
                void send();
            }}
            onDragOver={(event) => event.dataTransfer.types.includes('Files') && event.preventDefault()}
            onDrop={(event) => {
                if (event.dataTransfer.files.length === 0) return;
                event.preventDefault();
                addFiles(event.dataTransfer.files);
            }}
            className="relative px-5 pt-1 pb-4"
        >
            {open && (
                <ul
                    role="listbox"
                    aria-label="People to mention"
                    className="absolute right-5 bottom-full left-5 z-10 mb-1 max-h-60 overflow-y-auto rounded-lg border border-line bg-white py-1 shadow-lg"
                >
                    {options.map((member, index) => (
                        <li
                            key={member.id}
                            role="option"
                            aria-selected={index === picked}
                            onMouseDown={(event) => {
                                event.preventDefault();
                                choose(member);
                            }}
                            className={`cursor-pointer px-3 py-1.5 text-[15px] ${index === picked ? 'bg-link text-white' : 'hover:bg-wash'}`}
                        >
                            {member.name}
                        </li>
                    ))}
                </ul>
            )}
            <div className="rounded-lg border border-line-strong bg-white focus-within:border-ink-muted focus-within:shadow-[0_0_0_1px_var(--color-ink-muted)]">
                <label htmlFor={id} className="sr-only">
                    {label}
                </label>
                <textarea
                    id={id}
                    ref={field}
                    autoFocus={autoFocus}
                    value={body}
                    rows={1}
                    maxLength={10000}
                    placeholder={label}
                    role="combobox"
                    aria-expanded={open}
                    aria-autocomplete="list"
                    onChange={(event) => {
                        setBody(event.target.value);
                        if (event.target.value.trim()) onTyping?.();
                        setCaret(event.target.selectionStart);
                        setPicked(0);
                        setDismissed(false);
                    }}
                    onSelect={(event) => setCaret(event.currentTarget.selectionStart)}
                    onPaste={(event) => {
                        if (event.clipboardData.files.length === 0) return;
                        event.preventDefault();
                        addFiles(event.clipboardData.files);
                    }}
                    onKeyDown={(event) => {
                        if (open && !event.nativeEvent.isComposing) {
                            if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                                event.preventDefault();
                                const step = event.key === 'ArrowDown' ? 1 : options.length - 1;
                                setPicked((current) => (current + step) % options.length);
                                return;
                            }
                            if (event.key === 'Enter' || event.key === 'Tab') {
                                event.preventDefault();
                                choose(options[picked]);
                                return;
                            }
                            if (event.key === 'Escape') {
                                event.preventDefault();
                                setDismissed(true);
                                return;
                            }
                        }
                        if (isSubmitKey(event)) {
                            event.preventDefault();
                            void send();
                        }
                    }}
                    className="block w-full resize-none bg-transparent px-3 pt-3 pb-1 text-base leading-[1.46] outline-none placeholder:text-ink-muted md:text-[15px] focus-visible:outline-none"
                />
                {files.length > 0 && (
                    <ul aria-label="Files to send" className="flex flex-wrap gap-2 px-3 pb-2">
                        {files.map((file) => (
                            <li
                                key={file.key}
                                className={`flex max-w-full items-center gap-2 rounded-lg border px-2 py-1 text-sm ${
                                    file.error ? 'border-danger text-danger' : 'border-line'
                                }`}
                            >
                                <Icon name="paperclip" size={14} />
                                <span className="min-w-0 truncate">{file.name}</span>
                                <span className="shrink-0 text-xs text-ink-muted">
                                    {file.error ?? (file.attachment ? formatSize(file.size) : `${file.percent}%`)}
                                </span>
                                <button
                                    type="button"
                                    aria-label={`Remove ${file.name}`}
                                    onClick={() => setFiles((current) => current.filter((f) => f.key !== file.key))}
                                    className="rounded p-0.5 text-ink-muted hover:bg-wash hover:text-ink"
                                >
                                    <Icon name="close" size={12} />
                                </button>
                            </li>
                        ))}
                    </ul>
                )}
                <div className="flex items-center justify-between px-2 pb-2">
                    <input
                        ref={picker}
                        type="file"
                        multiple
                        hidden
                        aria-label="Choose files"
                        onChange={(event) => {
                            addFiles(event.target.files ?? []);
                            event.target.value = '';
                        }}
                    />
                    <button
                        type="button"
                        aria-label="Attach files"
                        title="Attach files"
                        onClick={() => picker.current?.click()}
                        className="rounded p-1.5 text-ink-muted hover:bg-wash hover:text-ink"
                    >
                        <Icon name="paperclip" size={18} />
                    </button>
                    <p className="mr-auto hidden pl-2 text-xs text-ink-muted pointer-fine:block">
                        <kbd className="font-sans font-semibold">Shift + Enter</kbd> for a new line
                    </p>
                    <button
                        type="submit"
                        disabled={empty || sending || uploading}
                        aria-label="Send message"
                        className="ml-auto flex items-center gap-1.5 rounded-md bg-send px-3 py-1.5 text-sm font-semibold text-white hover:bg-send-hover disabled:bg-wash disabled:text-ink-muted"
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
