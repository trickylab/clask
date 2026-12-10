import { Link, router, usePage } from '@inertiajs/react';
import { type ReactNode, useState } from 'react';

function Icon({ d }: { d: string }) {
    return (
        <svg
            width="14"
            height="14"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
        >
            <path d={d} />
        </svg>
    );
}

const HASH = 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18';
const LOCK = 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3';
const MENU = 'M4 6h16M4 12h16M4 18h16';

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
    const { url, props } = usePage<Shared>();
    const { user, workspace, channels } = props;
    const [open, setOpen] = useState(false);
    const [creating, setCreating] = useState(false);
    const [name, setName] = useState('');
    const [isPrivate, setIsPrivate] = useState(false);
    const [error, setError] = useState<string | null>(null);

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
        <div className="flex h-dvh bg-neutral-950 text-neutral-100">
            <button
                type="button"
                aria-label="Open channels"
                aria-expanded={open}
                onClick={() => setOpen(true)}
                className="fixed top-2.5 left-2.5 z-20 rounded-md bg-neutral-900 px-2.5 py-1.5 text-sm md:hidden"
            >
                <Icon d={MENU} />
            </button>

            {open && (
                <div className="fixed inset-0 z-30 bg-black/60 md:hidden" onClick={() => setOpen(false)} aria-hidden />
            )}

            <aside
                className={`fixed inset-y-0 left-0 z-40 flex w-64 shrink-0 flex-col border-r border-neutral-800 bg-neutral-900 transition-transform duration-200 ease-out md:static md:translate-x-0 ${
                    open ? 'translate-x-0' : '-translate-x-full'
                }`}
            >
                <div className="border-b border-neutral-800 px-4 py-3">
                    <p className="truncate font-semibold">{workspace ?? 'Clask'}</p>
                </div>

                <nav aria-label="Channels" className="flex-1 overflow-y-auto px-2 py-3">
                    <p className="px-2 pb-1 text-xs text-neutral-400">Channels</p>
                    <ul>
                        {channels.map((channel) => {
                            const active = url === `/channels/${channel.name}`;

                            return (
                                <li key={channel.id}>
                                    <Link
                                        href={`/channels/${channel.name}`}
                                        aria-current={active ? 'page' : undefined}
                                        onClick={() => setOpen(false)}
                                        className={`flex items-center gap-1.5 rounded-md px-2 py-1.5 text-sm hover:bg-neutral-800 ${
                                            active ? 'bg-violet-600/30 font-medium text-white' : 'text-neutral-300'
                                        }`}
                                    >
                                        <Icon d={channel.isPrivate ? LOCK : HASH} />
                                        <span className="truncate">{channel.name}</span>
                                        {channel.isPrivate && <span className="sr-only">(private)</span>}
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
                            className="mt-3 px-2"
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
                                className="w-full rounded-md border border-neutral-700 bg-neutral-950 px-2 py-1.5 text-sm outline-none focus:border-violet-500"
                            />
                            <label className="mt-2 flex items-center gap-2 text-xs text-neutral-300">
                                <input
                                    type="checkbox"
                                    checked={isPrivate}
                                    onChange={(event) => setIsPrivate(event.target.checked)}
                                />
                                Private
                            </label>
                            {error && (
                                <p id="new-channel-error" role="alert" className="mt-1 text-xs text-red-400">
                                    {error}
                                </p>
                            )}
                            <div className="mt-2 flex gap-2 text-xs">
                                <button
                                    type="submit"
                                    className="rounded-md bg-violet-600 px-2.5 py-1 font-medium hover:bg-violet-500"
                                >
                                    Create
                                </button>
                                <button
                                    type="button"
                                    onClick={() => {
                                        setCreating(false);
                                        setError(null);
                                    }}
                                    className="px-2 py-1 text-neutral-300 hover:text-white"
                                >
                                    Cancel
                                </button>
                            </div>
                        </form>
                    ) : (
                        <button
                            type="button"
                            onClick={() => setCreating(true)}
                            className="mt-2 w-full rounded-md px-2 py-1.5 text-left text-sm text-neutral-300 hover:bg-neutral-800"
                        >
                            + New channel
                        </button>
                    )}
                </nav>

                <div className="flex items-center justify-between border-t border-neutral-800 px-4 py-3 text-sm">
                    <span className="truncate">{user?.name}</span>
                    <button
                        type="button"
                        onClick={() => router.post('/logout')}
                        className="text-neutral-300 hover:text-white"
                    >
                        Sign out
                    </button>
                </div>
            </aside>

            <main className="flex min-w-0 flex-1 flex-col">{children}</main>
        </div>
    );
}
