export type Typing = Record<number, { name: string; until: number }>;

export const TYPING_MS = 3000;

export const touch = (map: Typing, who: { id: number; name: string }, now: number): Typing => ({
    ...map,
    [who.id]: { name: who.name, until: now + TYPING_MS },
});

export function prune(map: Typing, now: number): Typing {
    const live = Object.entries(map).filter(([, who]) => who.until > now);

    return live.length === Object.keys(map).length ? map : Object.fromEntries(live);
}

export function clearTyping(map: Typing, id: number): Typing {
    if (!(id in map)) return map;
    const { [id]: _gone, ...rest } = map;

    return rest;
}

export function typingLabel(map: Typing): string | null {
    const names = Object.values(map)
        .map((who) => who.name)
        .sort();

    if (names.length === 0) return null;
    if (names.length === 1) return `${names[0]} is typing…`;

    return names.length === 2 ? `${names[0]} and ${names[1]} are typing…` : 'Several people are typing…';
}
