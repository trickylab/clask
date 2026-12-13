import { expect, test } from 'vitest';

import { reactorNames, summarize } from './reactions';

const members = [
    { id: 1, name: 'Ada' },
    { id: 2, name: 'Grace' },
    { id: 3, name: 'Linus' },
];

test('mine is true only when my id is among the reactors', () => {
    expect(summarize({ emoji: '👍', userIds: [2, 3] }, 1).mine).toBe(false);
    expect(summarize({ emoji: '👍', userIds: [2, 1] }, 1)).toEqual({ emoji: '👍', count: 2, mine: true });
});

test('names list people in order, putting "You" first', () => {
    expect(reactorNames([2, 1], 1, members)).toBe('You and Grace');
    expect(reactorNames([2], 1, members)).toBe('Grace');
    expect(reactorNames([1, 2, 3], 1, members)).toBe('You, Grace and Linus');
});

test('an unknown reactor is called someone', () => {
    expect(reactorNames([99], 1, members)).toBe('Someone');
});

test('a long list is cut after three names', () => {
    const many = Array.from({ length: 6 }, (_, i) => ({ id: i + 10, name: `P${i}` }));

    expect(
        reactorNames(
            many.map((p) => p.id),
            1,
            many,
        ),
    ).toBe('P0, P1, P2 and 3 others');
});
