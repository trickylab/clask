import { expect, test } from 'vitest';

import type { Message } from '../types';
import { applyMessage, clear, tabTitle, type UnreadMap } from './unread';

const message = (over: Partial<Message> = {}): Message => ({
    id: 10,
    channelId: 1,
    userId: 2,
    userName: 'Grace',
    body: 'hello',
    editedAt: null,
    createdAt: '2026-12-12T10:00:00Z',
    parentId: null,
    reactions: [],
    attachments: [],
    replyCount: 0,
    lastReplyAt: null,
    ...over,
});

test('someone elses message in another channel adds one unread', () => {
    expect(applyMessage({}, message(), { userId: 1, openChannelId: 5, visible: true })).toEqual({
        1: { count: 1, mentions: 0 },
    });
});

test('a message that mentions me also counts as a mention', () => {
    const next = applyMessage({}, message({ body: 'hi <@1>' }), { userId: 1, openChannelId: 5, visible: true });
    expect(next[1]).toEqual({ count: 1, mentions: 1 });
});

test('my own message never counts', () => {
    expect(applyMessage({}, message({ userId: 1 }), { userId: 1, openChannelId: 5, visible: true })).toEqual({});
});

test('the open channel does not count while the tab is visible, but does when hidden', () => {
    expect(applyMessage({}, message(), { userId: 1, openChannelId: 1, visible: true })).toEqual({});
    expect(applyMessage({}, message(), { userId: 1, openChannelId: 1, visible: false })[1].count).toBe(1);
});

test('a thread reply counts only as a mention, not as channel unread', () => {
    const reply = message({ parentId: 4, body: 'cc <@1>' });
    expect(applyMessage({}, reply, { userId: 1, openChannelId: 5, visible: true })[1]).toEqual({
        count: 0,
        mentions: 1,
    });
    expect(applyMessage({}, message({ parentId: 4 }), { userId: 1, openChannelId: 5, visible: true })).toEqual({});
});

test('applyMessage does not mutate its input', () => {
    const before: UnreadMap = { 1: { count: 1, mentions: 0 } };
    applyMessage(before, message(), { userId: 1, openChannelId: 5, visible: true });
    expect(before[1].count).toBe(1);
});

test('clear drops one channel', () => {
    expect(clear({ 1: { count: 2, mentions: 1 }, 2: { count: 1, mentions: 0 } }, 1)).toEqual({
        2: { count: 1, mentions: 0 },
    });
});

test('the tab title carries mentions first, then a dot for plain unread', () => {
    expect(tabTitle('Clask', { 1: { count: 3, mentions: 2 }, 2: { count: 1, mentions: 1 } })).toBe('(3) Clask');
    expect(tabTitle('Clask', { 1: { count: 3, mentions: 0 } })).toBe('• Clask');
    expect(tabTitle('Clask', {})).toBe('Clask');
});
