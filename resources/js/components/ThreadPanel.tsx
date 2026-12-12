import { useEffect } from 'react';

import { api } from '../lib/api';
import type { Thread } from '../lib/thread';
import type { Member, Message } from '../types';
import Composer from './Composer';
import Icon from './Icon';
import MessageList from './MessageList';

interface Props {
    thread: Thread;
    uploadUrl: string;
    me: number;
    members: Member[];
    emoji: string[];
    canReact: boolean;
    reload: number;
    onLoaded: (root: Message, replies: Message[]) => void;
    onFailed: () => void;
    onSent: (reply: Message) => void;
    onEdited: (message: Message) => void;
    onDeleted: (id: number) => void;
    onToggleReaction: (message: Message, emoji: string) => void;
    onClose: () => void;
}

export default function ThreadPanel({
    thread,
    uploadUrl,
    me,
    members,
    emoji,
    canReact,
    reload,
    onLoaded,
    onFailed,
    onSent,
    onEdited,
    onDeleted,
    onToggleReaction,
    onClose,
}: Props) {
    const rootId = thread.root.id;

    useEffect(() => {
        let current = true;
        api<{ root: Message; replies: Message[] }>('GET', `/messages/${rootId}/replies`)
            .then((result) => current && onLoaded(result.root, result.replies))
            .catch(() => current && onFailed());
        return () => {
            current = false;
        };
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [rootId, reload]);

    return (
        <aside aria-label="Thread" className="flex w-full shrink-0 flex-col border-l border-line bg-white md:w-96">
            <header className="flex h-12 items-center justify-between border-b border-line pr-4 pl-14 md:pl-4">
                <h2 className="font-bold">Thread</h2>
                <button
                    type="button"
                    aria-label="Close thread"
                    onClick={onClose}
                    className="rounded p-1 text-ink-muted hover:bg-wash hover:text-ink"
                >
                    <Icon name="close" />
                </button>
            </header>
            <MessageList
                label="Replies"
                threaded
                messages={[thread.root, ...thread.replies]}
                currentUserId={me}
                members={members}
                emoji={emoji}
                canReact={canReact}
                openThreadId={null}
                onToggleReaction={onToggleReaction}
                onOpenThread={() => undefined}
                canLoadOlder={false}
                onLoadOlder={() => undefined}
                onEdited={onEdited}
                onDeleted={onDeleted}
            />
            {canReact && (
                <Composer
                    id="thread-composer"
                    url={`/messages/${rootId}/replies`}
                    uploadUrl={uploadUrl}
                    label="Reply…"
                    autoFocus={window.matchMedia('(pointer: fine)').matches}
                    members={members}
                    onSent={onSent}
                />
            )}
        </aside>
    );
}
