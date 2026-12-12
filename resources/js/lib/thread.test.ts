import { expect, test } from 'vitest';

import type { Message } from '../types';
import { type Thread, patchById, threadReduce } from './thread';

const m = (id: number, over: Partial<Message> = {}) =>
    ({ id, body: `m${id}`, parentId: null, reactions: [], replyCount: 0, lastReplyAt: null, ...over }) as Message;
const open = (replies: Message[] = []): Thread => ({ root: m(1), replies, loaded: true });

test('patchById changes one message and never inserts', () => {
    const list = [m(1), m(2)];

    expect(patchById(list, 2, { replyCount: 3 }).map((x) => x.replyCount)).toEqual([0, 3]);
    expect(patchById(list, 9, { replyCount: 3 })).toEqual(list);
    expect(list[1].replyCount).toBe(0);
});

test('a reply to this thread is appended once, in id order', () => {
    const first = threadReduce(open([m(5, { parentId: 1 })]), { type: 'created', message: m(4, { parentId: 1 }) });
    const again = threadReduce(first, { type: 'created', message: m(4, { parentId: 1 }) });

    expect(again?.replies.map((x) => x.id)).toEqual([4, 5]);
});

test('a reply to another thread, or a plain message, is ignored', () => {
    const thread = open();

    expect(threadReduce(thread, { type: 'created', message: m(4, { parentId: 9 }) })).toBe(thread);
    expect(threadReduce(thread, { type: 'created', message: m(4) })).toBe(thread);
});

test('an edit patches only body and editedAt of a reply or the root', () => {
    const thread = open([m(2, { parentId: 1, reactions: [{ emoji: '👍', userIds: [1] }] })]);
    const edited = threadReduce(thread, {
        type: 'updated',
        message: m(2, { parentId: 1, body: 'new', editedAt: 'now', reactions: [] }),
    });
    const root = threadReduce(thread, { type: 'updated', message: m(1, { body: 'root!', editedAt: 'now' }) });

    expect(edited?.replies[0].body).toBe('new');
    expect(edited?.replies[0].reactions).toHaveLength(1);
    expect(root?.root.body).toBe('root!');
});

test('deleting a reply removes it; deleting the root closes the thread', () => {
    const thread = open([m(2, { parentId: 1 }), m(3, { parentId: 1 })]);

    expect(threadReduce(thread, { type: 'deleted', id: 2, parentId: 1 })?.replies.map((x) => x.id)).toEqual([3]);
    expect(threadReduce(thread, { type: 'deleted', id: 1, parentId: null })).toBeNull();
});

test('reactions and reply counts land on the root or a reply', () => {
    const thread = open([m(2, { parentId: 1 })]);
    const reactions = [{ emoji: '🎉', userIds: [7] }];

    expect(threadReduce(thread, { type: 'reactions', messageId: 2, reactions })?.replies[0].reactions).toEqual(
        reactions,
    );
    expect(threadReduce(thread, { type: 'reactions', messageId: 1, reactions })?.root.reactions).toEqual(reactions);
    expect(
        threadReduce(thread, { type: 'replies', messageId: 1, replyCount: 4, lastReplyAt: 'x' })?.root.replyCount,
    ).toBe(4);
});

test('loading merges with replies that arrived while it was in flight', () => {
    const waiting: Thread = { root: m(1), replies: [m(3, { parentId: 1 })], loaded: false };
    const loaded = threadReduce(waiting, {
        type: 'loaded',
        root: m(1, { replyCount: 2 }),
        replies: [m(2, { parentId: 1 }), m(3, { parentId: 1 })],
    });

    expect(loaded?.replies.map((x) => x.id)).toEqual([2, 3]);
    expect(loaded?.loaded).toBe(true);
    expect(loaded?.root.replyCount).toBe(2);
});

test('nothing happens to a closed thread', () => {
    expect(threadReduce(null, { type: 'created', message: m(2, { parentId: 1 }) })).toBeNull();
});

test('opening starts empty and not loaded', () => {
    expect(threadReduce(null, { type: 'open', root: m(1) })).toEqual({ root: m(1), replies: [], loaded: false });
});

test('a late answer for another thread is dropped, and close empties the panel', () => {
    const waiting: Thread = { root: m(1), replies: [], loaded: false };

    expect(threadReduce(waiting, { type: 'loaded', root: m(7), replies: [m(8, { parentId: 7 })] })).toBe(waiting);
    expect(threadReduce(waiting, { type: 'close' })).toBeNull();
});
