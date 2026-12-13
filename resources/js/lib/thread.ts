import type { Message, Reaction } from '../types';
import { mergeById } from './messages';

export interface Thread {
    root: Message;
    replies: Message[];
    loaded: boolean;
}

export type ThreadAction =
    | { type: 'open'; root: Message }
    | { type: 'close' }
    | { type: 'loaded'; root: Message; replies: Message[] }
    | { type: 'created'; message: Message }
    | { type: 'updated'; message: Message }
    | { type: 'deleted'; id: number; parentId: number | null }
    | { type: 'reactions'; messageId: number; reactions: Reaction[] }
    | { type: 'replies'; messageId: number; replyCount: number; lastReplyAt: string | null };

// Never inserts: an event for a message we never loaded must not appear out of order.
export function patchById(list: Message[], id: number, patch: Partial<Message>): Message[] {
    return list.map((message) => (message.id === id ? { ...message, ...patch } : message));
}

// An edit event carries reactions and counts as of the edit; the dedicated events own those, so only text moves.
export const editedText = (message: Message): Partial<Message> => ({ body: message.body, editedAt: message.editedAt });

// The open thread panel. `null` is closed; every event for a message that is not in it is a no-op.
export function threadReduce(thread: Thread | null, action: ThreadAction): Thread | null {
    if (action.type === 'open') return { root: action.root, replies: [], loaded: false };
    if (!thread || action.type === 'close') return null;

    switch (action.type) {
        case 'loaded':
            // A slow answer for a thread the user already left must not replace the one they have open.
            if (action.root.id !== thread.root.id) return thread;
            return { root: action.root, replies: mergeById(thread.replies, action.replies), loaded: true };
        case 'created':
            return action.message.parentId === thread.root.id
                ? { ...thread, replies: mergeById(thread.replies, [action.message]) }
                : thread;
        case 'updated':
            return patchThread(thread, action.message.id, editedText(action.message));
        case 'deleted':
            if (action.id === thread.root.id) return null;
            return action.parentId === thread.root.id
                ? { ...thread, replies: thread.replies.filter((reply) => reply.id !== action.id) }
                : thread;
        case 'reactions':
            return patchThread(thread, action.messageId, { reactions: action.reactions });
        case 'replies':
            return patchThread(thread, action.messageId, {
                replyCount: action.replyCount,
                lastReplyAt: action.lastReplyAt,
            });
    }
}

function patchThread(thread: Thread, id: number, patch: Partial<Message>): Thread {
    return id === thread.root.id
        ? { ...thread, root: { ...thread.root, ...patch } }
        : { ...thread, replies: patchById(thread.replies, id, patch) };
}
