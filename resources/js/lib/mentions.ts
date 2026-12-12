import type { Member } from '../types';

const MAX_SUGGESTIONS = 6;

const isBoundary = (char: string | undefined) => char === undefined || !/[\p{L}\p{N}_]/u.test(char);

// A typed `@Grace Hopper` becomes `<@7>`, so a later rename never breaks old messages. The longest name wins, and the
// `@` must start a word (not `mail@Ada`) with a word boundary after the name (not `@Adam`).
export function encodeMentions(text: string, members: Member[]): string {
    const byLength = [...members].sort((a, b) => b.name.length - a.name.length);
    let out = '';
    let i = 0;

    while (i < text.length) {
        if (text[i] === '@' && isBoundary(text[i - 1])) {
            const member = byLength.find((candidate) => {
                const end = i + 1 + candidate.name.length;
                return text.slice(i + 1, end).toLowerCase() === candidate.name.toLowerCase() && isBoundary(text[end]);
            });
            if (member) {
                out += `<@${member.id}>`;
                i += 1 + member.name.length;
                continue;
            }
        }
        out += text[i++];
    }

    return out;
}

export function decodeMentions(body: string, members: Member[]): string {
    return body.replace(
        /<@(\d+)>/g,
        (_, id: string) => `@${members.find((m) => m.id === Number(id))?.name ?? 'unknown'}`,
    );
}

export function mentionsUser(body: string, userId: number): boolean {
    return new RegExp(`<@${userId}>`).test(body);
}

export function suggest(query: string, members: Member[]): Member[] {
    const q = query.trim().toLowerCase();
    const closest = (a: Member, b: Member) => a.name.length - b.name.length;
    const starts = members.filter((m) => m.name.toLowerCase().startsWith(q)).sort(closest);
    const contains = members.filter((m) => !m.name.toLowerCase().startsWith(q) && m.name.toLowerCase().includes(q));

    return [...starts, ...contains].slice(0, MAX_SUGGESTIONS);
}
