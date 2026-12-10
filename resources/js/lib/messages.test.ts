import { expect, test } from 'vitest';

import type { Message } from '../types';
import { mergeById, reconcile, replaceById } from './messages';

const m = (id: number, body = `m${id}`) => ({ id, body }) as Message;
const ids = (list: Message[]) => list.map((message) => message.id);

test('mergeById dedupes and keeps ids ascending', () => {
    expect(ids(mergeById([m(3), m(5)], [m(4), m(5), m(3)]))).toEqual([3, 4, 5]);
});

test('replaceById never inserts a message that is not loaded', () => {
    const current = [m(10), m(11)];

    expect(ids(replaceById(current, m(2, 'old edit')))).toEqual([10, 11]);
    expect(replaceById(current, m(11, 'edited'))[1].body).toBe('edited');
});

// The API returns each page newest-first, so these fixtures are descending.
test('reconcile adds missed messages and drops ones deleted while offline', () => {
    const current = [m(1), m(2), m(3)];
    const newest = [m(4), m(3), m(1)];

    expect(ids(reconcile(current, newest, 50))).toEqual([1, 3, 4]);
});

test('reconcile keeps older pages the user already loaded when the newest page is full', () => {
    const current = [m(1), m(2), m(10), m(11)];
    const newest = [m(12), m(10)];

    expect(ids(reconcile(current, newest, 2))).toEqual([1, 2, 10, 12]);
});

test('reconcile keeps a message that arrived after the snapshot was taken', () => {
    const current = [m(1), m(2), m(5)];
    const newest = [m(2), m(1)];

    expect(ids(reconcile(current, newest, 50))).toEqual([1, 2, 5]);
});
