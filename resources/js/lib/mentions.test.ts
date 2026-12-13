import { expect, test } from 'vitest';

import { decodeMentions, encodeMentions, mentionsUser, suggest } from './mentions';

const members = [
    { id: 1, name: 'Ada' },
    { id: 7, name: 'Grace Hopper' },
    { id: 12, name: 'Grace' },
];

test('encode turns a typed @Name into a stable id token', () => {
    expect(encodeMentions('hi @Ada and @Grace Hopper!', members)).toBe('hi <@1> and <@7>!');
});

test('encode prefers the longest matching name', () => {
    expect(encodeMentions('@Grace Hopper', members)).toBe('<@7>');
    expect(encodeMentions('@Grace', members)).toBe('<@12>');
});

test('encode leaves unknown names, emails and partial words alone', () => {
    expect(encodeMentions('@nobody ada@example.com @Adam', members)).toBe('@nobody ada@example.com @Adam');
});

test('encode only matches at a word boundary', () => {
    expect(encodeMentions('mail@Ada', members)).toBe('mail@Ada');
    expect(encodeMentions('(@Ada)', members)).toBe('(<@1>)');
});

test('decode turns tokens back into @Name for editing', () => {
    expect(decodeMentions('hi <@1> and <@7>', members)).toBe('hi @Ada and @Grace Hopper');
});

test('decode keeps a token for someone who left', () => {
    expect(decodeMentions('<@99>', members)).toBe('@unknown');
});

test('mentionsUser matches the exact id only', () => {
    expect(mentionsUser('hey <@1>', 1)).toBe(true);
    expect(mentionsUser('hey <@12>', 1)).toBe(false);
    expect(mentionsUser('hey @Ada', 1)).toBe(false);
});

test('suggest ranks prefix matches first and caps the list', () => {
    expect(suggest('gr', members).map((m) => m.id)).toEqual([12, 7]);
    expect(suggest('', members)).toHaveLength(3);
    expect(suggest('zz', members)).toEqual([]);
    expect(
        suggest(
            '',
            Array.from({ length: 20 }, (_, i) => ({ id: i, name: `P${i}` })),
        ),
    ).toHaveLength(6);
});
