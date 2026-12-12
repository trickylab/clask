// Whole class names so Tailwind's scanner sees them. All keep white text at 4.5:1 or better.
const PALETTE = [
    'bg-rose-700',
    'bg-orange-700',
    'bg-amber-700',
    'bg-emerald-700',
    'bg-teal-700',
    'bg-sky-700',
    'bg-indigo-700',
    'bg-fuchsia-700',
];

export const PALETTE_SIZE = PALETTE.length;

const graphemes = new Intl.Segmenter();

export function initials(name: string): string {
    const letters = name
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .slice(0, 2)
        .map((word) => graphemes.segment(word)[Symbol.iterator]().next().value!.segment.toUpperCase());

    return letters.length ? letters.join('') : '?';
}

export function avatarColor(userId: number): string {
    return PALETTE[userId % PALETTE_SIZE];
}
