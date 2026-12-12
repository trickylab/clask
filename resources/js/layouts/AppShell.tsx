import { Link, router, usePage } from '@inertiajs/react';
import { type ReactNode, useEffect, useState } from 'react';

import Avatar from '../components/Avatar';
import Icon from '../components/Icon';
import UnreadProvider, { useUnread } from '../components/UnreadProvider';

interface SidebarChannel {
    id: number;
    name: string;
    isPrivate: boolean;
}

interface Shared extends Record<string, unknown> {
    user: { id: number; name: string } | null;
    workspace: string | null;
    channels: SidebarChannel[];
}

export default function AppShell({ children }: { children: ReactNode }) {
    return (
        <UnreadProvider>
            <Shell>{children}</Shell>
        </UnreadProvider>
    );
}

function Shell({ children }: { children: ReactNode }) {
    const unread = useUnread();
    const { url, props } = usePage<Shared>();
    const { user, workspace, channels } = props;
    const [open, setOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [isPrivate, setIsPrivate] = useState(false);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => {
        if (!open) return;
        const close = (event: KeyboardEvent) => event.key === 'Escape' && setOpen(false);
        document.addEventListener('keydown', close);
        return () => document.removeEventListener('keydown', close);
    }, [open]);

    function createChannel() {
        router.post(
            '/channels',
            { name, is_private: isPrivate },
            {
                onError: (errors) => setError(errors.name ?? 'Could not create channel'),
                onSuccess: () => {
                    setCreating(false);
                    setName('');
                    setError(null);
                    setOpen(false);
                },
            },
        );
    }

    return (
        <div className="flex h-dvh bg-white text-ink">
            <button
                type="button"
                aria-label="Open channels"
                aria-expanded={open}
                onClick={() => setOpen(true)}
                className="fixed top-2.5 left-2.5 z-20 rounded-md border border-line bg-white p-2 text-ink shadow-sm md:hidden"
            >
                <Icon name="menu" />
            </button>

            {open && (
                <div className="fixed inset-0 z-30 bg-black/50 md:hidden" onClick={() => setOpen(false)} aria-hidden />
            )}

            <aside
                className={`on-dark fixed inset-y-0 left-0 z-40 flex w-65 shrink-0 flex-col bg-sidebar text-sidebar-text transition-[transform,visibility] duration-200 ease-out md:visible md:static md:translate-x-0 ${
                    open ? 'translate-x-0' : 'invisible -translate-x-full'
                }`}
            >
                <div className="flex h-12 items-center justify-between border-b border-sidebar-line px-4">
                    <p className="truncate text-base font-bold text-white">{workspace ?? 'Clask'}</p>
                    <button
                        type="button"
                        aria-label="Close channels"
                        onClick={() => setOpen(false)}
                        className="rounded p-1 text-sidebar-muted hover:bg-sidebar-hover hover:text-white md:hidden"
                    >
                        <Icon name="close" />
                    </button>
                </div>

                <nav aria-label="Channels" className="flex-1 overflow-y-auto px-2 py-3">
                    <ul className="mb-3">
                        {[
                            { href: '/channels', label: 'Browse channels', icon: 'hash' as const },
                            { href: '/members', label: 'People', icon: 'users' as const },
                            { href: '/settings', label: 'Settings', icon: 'settings' as const },
                        ].map((item) => (
                            <li key={item.href}>
                                <Link
                                    href={item.href}
                                    aria-current={url === item.href ? 'page' : undefined}
                                    onClick={() => setOpen(false)}
                                    className={`flex h-7 items-center gap-2 rounded-md px-2 text-[15px] ${
                                        url === item.href
                                            ? 'bg-sidebar-active font-semibold text-white'
                                            : 'text-sidebar-text hover:bg-sidebar-hover'
                                    }`}
                                >
                                    <Icon name={item.icon} size={14} />
                                    {item.label}
                                </Link>
                            </li>
                        ))}
                    </ul>
                    <p className="px-2 pb-1 text-sm font-medium text-sidebar-muted">Channels</p>
                    <ul>
                        {channels.map((channel) => {
                            const active = url === `/channels/${channel.name}`;
                            const state = unread[channel.id];
                            const isUnread = !active && !!state && state.count + state.mentions > 0;

                            return (
                                <li key={channel.id}>
                                    <Link
                                        href={`/channels/${channel.name}`}
                                        aria-current={active ? 'page' : undefined}
                                        onClick={() => setOpen(false)}
                                        className={`flex h-7 items-center gap-2 rounded-md px-2 text-[15px] ${
                                            active
                                                ? 'bg-sidebar-active font-semibold text-white'
                                                : isUnread
                                                  ? 'font-bold text-white hover:bg-sidebar-hover'
                                                  : 'text-sidebar-text hover:bg-sidebar-hover'
                                        }`}
                                    >
                                        <Icon name={channel.isPrivate ? 'lock' : 'hash'} size={14} />
                                        <span className="truncate">{channel.name}</span>
                                        {channel.isPrivate && <span className="sr-only">(private)</span>}
                                        {isUnread && state.mentions > 0 && (
                                            <span className="ml-auto rounded-full bg-danger px-1.5 text-xs font-bold text-white">
                                                {state.mentions}
                                                <span className="sr-only"> mentions</span>
                                            </span>
                                        )}
                                        {isUnread && state.mentions === 0 && <span className="sr-only">(unread)</span>}
                                    </Link>
                                </li>
                            );
                        })}
                    </ul>

                    {creating ? (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                createChannel();
                            }}
                            className="mt-2 rounded-md bg-sidebar-hover p-2"
                        >
                            <label htmlFor="new-channel" className="sr-only">
                                Channel name
                            </label>
                            <input
                                id="new-channel"
                                value={name}
                                autoFocus
                                maxLength={80}
                                placeholder="channel-name"
                                onChange={(event) => setName(event.target.value)}
                                aria-invalid={error ? true : undefined}
                                aria-describedby={error ? 'new-channel-error' : undefined}
                                className="w-full rounded-md border border-sidebar-line bg-white px-2 py-1.5 text-base text-ink placeholder:text-ink-muted focus-visible:outline-2 focus-visible:outline-white md:text-sm"
                            />
                            <label className="mt-2 flex items-center gap-2 text-sm">
                                <input
                                    type="checkbox"
                                    checked={isPrivate}
                                    onChange={(event) => setIsPrivate(event.target.checked)}
                                />
                                Private
                            </label>
                            {error && (
                                <p id="new-channel-error" role="alert" className="mt-1 text-sm text-[#ffb3c4]">
                                    {error}
                                </p>
                            )}
                            <div className="mt-2 flex gap-2 text-sm">
                                <button
                                    type="submit"
                                    className="rounded-md bg-send px-3 py-1 font-medium text-white hover:bg-send-hover"
                                >
                                    Create
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCreating(false);
                                        setError(null);
                                    }}
                                    className="px-2 py-1 text-sidebar-text hover:text-white"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setCreating(true)}
                            className="mt-1 flex h-7 w-full items-center gap-2 rounded-md px-2 text-left text-[15px] text-sidebar-text hover:bg-sidebar-hover"
                        >
                            <Icon name="plus" size={14} />
                            New channel
                        </button>
                    )}
                </nav>

                <div className="flex items-center gap-2 border-t border-sidebar-line px-3 py-2.5 text-sm">
                    {user && <Avatar userId={user.id} name={user.name} size={32} />}
                    <span className="min-w-0 flex-1 truncate font-medium text-white">{user?.name}</span>
                    <button
                        type="button"
                        onClick={() => router.post('/logout')}
                        className="flex items-center gap-1 rounded p-1 text-sidebar-muted hover:bg-sidebar-hover hover:text-white"
                    >
                        <Icon name="logout" size={14} />
                        Sign out
                    </button>
                </div>
            </aside>

            <main className="flex min-w-0 flex-1 flex-col bg-white">{children}</main>
        </div>
    );
}
