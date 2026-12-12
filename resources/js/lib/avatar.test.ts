import { expect, test } from 'vitest';

import { PALETTE_SIZE, avatarColor, initials } from './avatar';

test('initials takes the first letter of the first two words', () => {
    expect(initials('Ada Lovelace')).toBe('AL');
    expect(initials('Jean Claude Van Damme')).toBe('JC');
});

test('initials trims, uppercases and handles one word', () => {
    expect(initials('  grace ')).toBe('G');
});

test('initials falls back to ? for an empty name', () => {
    expect(initials('')).toBe('?');
    expect(initials('   ')).toBe('?');
});

test('avatarColor is stable per user and spreads neighbours', () => {
    expect(avatarColor(1)).toBe(avatarColor(1 + PALETTE_SIZE));
    expect(avatarColor(1)).not.toBe(avatarColor(2));
});
