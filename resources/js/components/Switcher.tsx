import { router, usePage } from '@inertiajs/react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { rank } from '../lib/switcher';
import type { Shared } from '../types';
import Avatar from './Avatar';
import Icon from './Icon';
import { useOnline } from './PresenceProvider';

type Item =
    | { kind: 'channel'; label: string; id: number; name: string; isPrivate: boolean }
    | { kind: 'dm'; label: string; id: number; name: string; userId: number }
    | { kind: 'person'; label: string; id: number; userId: number };

export default function Switcher({ onClose }: { onClose: () => void }) {
    const shared = usePage<Shared>().props;
    const dialog = useRef<HTMLDialogElement>(null);
    const online = useOnline();
    const [query, setQuery] = useState('');
    const [picked, setPicked] = useState(0);

    useEffect(() => dialog.current?.showModal(), []);

    const items = useMemo<Item[]>(() => {
        const talking = new Set(shared.dms.map((dm) => dm.userId));

        return [
            ...shared.channels.map((c) => ({
                kind: 'channel' as const,
                label: c.name,
                id: c.id,
                name: c.name,
                isPrivate: c.isPrivate,
            })),
            ...shared.dms.map((dm) => ({
                kind: 'dm' as const,
                label: dm.userName,
                id: dm.id,
                name: dm.name,
                userId: dm.userId,
            })),
            ...shared.members
                .filter((m) => m.id !== shared.user.id && !talking.has(m.id))
                .map((m) => ({ kind: 'person' as const, label: m.name, id: m.id, userId: m.id })),
        ];
    }, [shared]);
    const results = rank(query, items);
    const current = results[Math.min(picked, results.length - 1)];

    function choose(item: Item | undefined) {
        if (!item) return;
        dialog.current?.close();
        if (item.kind === 'person') router.post('/dms', { user_id: item.userId });
        else router.visit(`/channels/${item.name}`);
    }

    return (
        <dialog
            ref={dialog}
            aria-label="Jump to"
            onClose={onClose}
            onClick={(event) => event.target === dialog.current && dialog.current.close()}
            className="mx-auto mt-[12vh] mb-auto w-[min(32rem,calc(100vw-1.5rem))] rounded-xl border-0 bg-white p-0 text-ink shadow-2xl backdrop:bg-black/50"
        >
            <div className="flex items-center gap-2 border-b border-line px-4">
                <Icon name="search" size={16} />
                <label htmlFor="switcher-input" className="sr-only">
                    Jump to a channel or person
                </label>
                <input
                    id="switcher-input"
                    value={query}
                    autoComplete="off"
                    placeholder="Jump to a channel or person"
                    role="combobox"
                    aria-expanded
                    aria-controls="switcher-list"
                    aria-activedescendant={current ? `switcher-${current.kind}-${current.id}` : undefined}
                    onChange={(event) => {
                        setQuery(event.target.value);
                        setPicked(0);
                    }}
                    onKeyDown={(event) => {
                        if (event.nativeEvent.isComposing) return;
                        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
                            event.preventDefault();
                            const step = event.key === 'ArrowDown' ? 1 : results.length - 1;
                            if (results.length) setPicked((now) => (now + step) % results.length);
                        } else if (event.key === 'Enter') {
                            event.preventDefault();
                            choose(current);
                        } else if (event.key === 'Tab') {
                            event.preventDefault();
                        }
                    }}
                    className="h-12 min-w-0 flex-1 text-base outline-none placeholder:text-ink-muted md:text-[15px]"
                />
            </div>
            <ul id="switcher-list" role="listbox" aria-label="Matches" className="max-h-80 overflow-y-auto py-1">
                {results.map((item) => (
                    <li
                        key={`${item.kind}-${item.id}`}
                        id={`switcher-${item.kind}-${item.id}`}
                        role="option"
                        aria-selected={item === current}
                        onMouseDown={(event) => event.preventDefault()}
                        onClick={() => choose(item)}
                        className={`flex h-9 cursor-pointer items-center gap-2 px-4 text-[15px] ${item === current ? 'bg-link text-white' : 'hover:bg-wash'}`}
                    >
                        {item.kind === 'channel' ? (
                            <Icon name={item.isPrivate ? 'lock' : 'hash'} size={14} />
                        ) : (
                            <Avatar userId={item.userId} name={item.label} size={20} online={online.has(item.userId)} />
                        )}
                        <span className="truncate">{item.label}</span>
                        {item.kind === 'person' && (
                            <span className={`ml-auto text-xs ${item === current ? 'text-white' : 'text-ink-muted'}`}>
                                Start a conversation
                            </span>
                        )}
                    </li>
                ))}
                {results.length === 0 && <li className="px-4 py-3 text-sm text-ink-muted">Nothing matches.</li>}
            </ul>
        </dialog>
    );
}
