import { expect, test } from 'vitest';

import type { Message } from '../types';
import { buildTimeline, dayLabel } from './timeline';

// Local-time constructors keep these tests timezone-independent.
const at = (day: number, hour: number, minute: number, month = 11, year = 2026) =>
    new Date(year, month, day, hour, minute);
const msg = (id: number, userId: number, when: Date): Message =>
    ({ id, userId, createdAt: when.toISOString(), body: `m${id}` }) as Message;
const now = at(12, 15, 0);

test('an empty list builds an empty timeline', () => {
    expect(buildTimeline([], now)).toEqual([]);
});

test('same author within five minutes groups', () => {
    const items = buildTimeline([msg(1, 1, at(12, 9, 0)), msg(2, 1, at(12, 9, 5))], now);
    const grouped = items.filter((item) => item.kind === 'message').map((item) => item.grouped);

    expect(grouped).toEqual([false, true]);
});

test('same author after more than five minutes does not group', () => {
    const items = buildTimeline([msg(1, 1, at(12, 9, 0)), msg(2, 1, at(12, 9, 6))], now);

    expect(items.filter((item) => item.kind === 'message').map((item) => item.grouped)).toEqual([false, false]);
});

test('a different author never groups', () => {
    const items = buildTimeline([msg(1, 1, at(12, 9, 0)), msg(2, 2, at(12, 9, 1))], now);

    expect(items.filter((item) => item.kind === 'message').map((item) => item.grouped)).toEqual([false, false]);
});

test('a new day inserts one divider and breaks the group', () => {
    const items = buildTimeline([msg(1, 1, at(11, 23, 58)), msg(2, 1, at(12, 0, 1))], now);

    expect(items.map((item) => item.kind)).toEqual(['day', 'message', 'day', 'message']);
    expect(items.filter((item) => item.kind === 'message').map((item) => item.grouped)).toEqual([false, false]);
});

test('messages on one day share a single divider', () => {
    const items = buildTimeline([msg(1, 1, at(12, 9, 0)), msg(2, 2, at(12, 9, 1)), msg(3, 1, at(12, 10, 0))], now);

    expect(items.filter((item) => item.kind === 'day')).toHaveLength(1);
});

test('dayLabel says Today, Yesterday, then the weekday and date', () => {
    expect(dayLabel(at(12, 1, 0), now)).toBe('Today');
    expect(dayLabel(at(11, 23, 0), now)).toBe('Yesterday');
    expect(dayLabel(at(8, 12, 0), now)).toMatch(/^Tuesday, December 8$/);
});

test('dayLabel adds the year when it differs from now', () => {
    expect(dayLabel(at(8, 12, 0, 11, 2025), now)).toMatch(/December 8, 2025$/);
});
