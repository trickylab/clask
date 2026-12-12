import type { Message } from '../types';

export type TimelineItem =
    | { kind: 'day'; key: string; label: string }
    | { kind: 'message'; message: Message; grouped: boolean };

const GROUP_WINDOW_MS = 5 * 60 * 1000;

const dayKey = (date: Date) => `${date.getFullYear()}-${date.getMonth()}-${date.getDate()}`;

export function dayLabel(date: Date, now: Date): string {
    if (dayKey(date) === dayKey(now)) return 'Today';

    const yesterday = new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1);
    if (dayKey(date) === dayKey(yesterday)) return 'Yesterday';

    return date.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
        ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }),
    });
}

// `messages` ascending by id. A message groups under the previous one when it is the same author, the same local day
// and at most five minutes later; a new day always starts with a divider.
export function buildTimeline(messages: Message[], now: Date = new Date()): TimelineItem[] {
    const items: TimelineItem[] = [];
    let previous: Message | null = null;
    let previousDay = '';

    for (const message of messages) {
        const created = new Date(message.createdAt);
        const key = dayKey(created);

        if (key !== previousDay) {
            items.push({ kind: 'day', key, label: dayLabel(created, now) });
            previousDay = key;
            previous = null;
        }

        const grouped =
            previous !== null &&
            previous.userId === message.userId &&
            created.getTime() - new Date(previous.createdAt).getTime() <= GROUP_WINDOW_MS;

        items.push({ kind: 'message', message, grouped });
        previous = message;
    }

    return items;
}
