import { useEffect, useRef } from 'react';

import { reactorNames, summarize } from '../lib/reactions';
import type { Member, Reaction } from '../types';

interface BarProps {
    reactions: Reaction[];
    me: number;
    members: Member[];
    canReact: boolean;
    onToggle: (emoji: string) => void;
}

export function ReactionBar({ reactions, me, members, canReact, onToggle }: BarProps) {
    return (
        <ul aria-label="Reactions" className="mt-1 flex flex-wrap gap-1">
            {reactions.map((reaction) => {
                const { emoji, count, mine } = summarize(reaction, me);
                const names = reactorNames(reaction.userIds, me, members);

                return (
                    <li key={emoji}>
                        <button
                            type="button"
                            disabled={!canReact}
                            aria-pressed={mine}
                            aria-label={`${emoji} ${count}, ${names}`}
                            title={`${names} reacted with ${emoji}`}
                            onClick={() => onToggle(emoji)}
                            className={`flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-semibold ${
                                mine
                                    ? 'border-link bg-[#e8f5fa] text-link'
                                    : 'border-line bg-wash text-ink-muted enabled:hover:border-line-strong'
                            }`}
                        >
                            <span aria-hidden>{emoji}</span>
                            <span aria-hidden>{count}</span>
                        </button>
                    </li>
                );
            })}
        </ul>
    );
}

interface PickerProps {
    emoji: string[];
    onPick: (emoji: string) => void;
    onClose: () => void;
}

export function EmojiPicker({ emoji, onPick, onClose }: PickerProps) {
    const ref = useRef<HTMLDivElement>(null);

    useEffect(() => {
        ref.current?.querySelector('button')?.focus();
        const outside = (event: MouseEvent) => {
            if (ref.current && !ref.current.contains(event.target as Node)) onClose();
        };
        document.addEventListener('mousedown', outside);
        return () => document.removeEventListener('mousedown', outside);
    }, [onClose]);

    return (
        <div
            ref={ref}
            role="group"
            aria-label="Pick a reaction"
            onKeyDown={(event) => {
                if (event.key === 'Escape') {
                    event.stopPropagation();
                    onClose();
                }
            }}
            className="absolute top-full right-0 z-20 mt-1 grid grid-cols-6 gap-0.5 rounded-lg border border-line bg-white p-1 shadow-lg"
        >
            {emoji.map((glyph) => (
                <button
                    key={glyph}
                    type="button"
                    onClick={() => onPick(glyph)}
                    className="rounded-md p-1.5 text-xl leading-none hover:bg-wash"
                >
                    {glyph}
                </button>
            ))}
        </div>
    );
}
