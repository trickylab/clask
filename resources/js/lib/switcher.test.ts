import { describe, expect, it } from 'vitest';

import { rank } from './switcher';

const items = [
    { label: 'general' },
    { label: 'design-review' },
    { label: 'Grace Hopper' },
    { label: 'random' },
    { label: 'ops-general' },
];

describe('rank', () => {
    it('keeps the order and caps the count when the query is empty', () => {
        expect(rank('', items, 3).map((i) => i.label)).toEqual(['general', 'design-review', 'Grace Hopper']);
        expect(rank('   ', items).length).toBe(5);
    });

    it('puts prefix matches before word-start matches before substring matches', () => {
        expect(rank('gen', items).map((i) => i.label)).toEqual(['general', 'ops-general']);
        expect(rank('rev', items).map((i) => i.label)).toEqual(['design-review']);
        expect(rank('ace', items).map((i) => i.label)).toEqual(['Grace Hopper']);
        expect(rank('g', items).map((i) => i.label)).toEqual([
            'general',
            'Grace Hopper',
            'ops-general',
            'design-review',
        ]);
    });

    it('ignores case and surrounding space, and drops non-matches', () => {
        expect(rank('  HOP ', items).map((i) => i.label)).toEqual(['Grace Hopper']);
        expect(rank('zzz', items)).toEqual([]);
    });
});
