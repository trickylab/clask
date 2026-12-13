import type { Member, Reaction } from '../types';

const NAMED = 3;

export const summarize = (reaction: Reaction, me: number) => ({
    emoji: reaction.emoji,
    count: reaction.userIds.length,
    mine: reaction.userIds.includes(me),
});

// "You and Grace", "You, Grace and Linus", "P0, P1, P2 and 3 others".
export function reactorNames(userIds: number[], me: number, members: Member[]): string {
    const names = [...userIds]
        .sort((a, b) => Number(b === me) - Number(a === me))
        .map((id) => (id === me ? 'You' : (members.find((member) => member.id === id)?.name ?? 'Someone')));
    if (names.length <= NAMED) {
        return names.length < 2 ? (names[0] ?? '') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    }
    const rest = names.length - NAMED;

    return `${names.slice(0, NAMED).join(', ')} and ${rest} ${rest === 1 ? 'other' : 'others'}`;
}
