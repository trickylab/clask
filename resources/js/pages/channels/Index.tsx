import { Head, Link, router } from '@inertiajs/react';

import Icon from '../../components/Icon';
import AppShell from '../../layouts/AppShell';

interface Browse {
    id: number;
    name: string;
    topic: string | null;
    memberCount: number;
    isMember: boolean;
}

export default function Index({ browse }: { browse: Browse[] }) {
    return (
        <>
            <Head title="Browse channels" />
            <header className="flex h-12 shrink-0 items-center border-b border-line py-2 pr-5 pl-14 md:pl-5">
                <h1 className="text-lg font-black">Browse channels</h1>
            </header>
            <div className="flex-1 overflow-y-auto">
                <ul className="mx-auto max-w-2xl divide-y divide-line">
                    {browse.map((channel) => (
                        <li key={channel.id} className="flex items-center gap-3 px-5 py-3">
                            <div className="min-w-0 flex-1">
                                <Link
                                    href={`/channels/${channel.name}`}
                                    className="flex items-center gap-1.5 font-bold hover:underline"
                                >
                                    <Icon name="hash" size={14} />
                                    {channel.name}
                                </Link>
                                <p className="truncate text-sm text-ink-muted">
                                    {channel.memberCount} {channel.memberCount === 1 ? 'member' : 'members'}
                                    {channel.topic ? ` · ${channel.topic}` : ''}
                                </p>
                            </div>
                            {channel.isMember ? (
                                <span className="text-sm font-semibold text-send">Joined</span>
                            ) : (
                                <button
                                    type="button"
                                    onClick={() => router.post(`/channels/${channel.name}/members`)}
                                    className="rounded-md border border-line-strong px-3 py-1 text-sm font-semibold hover:bg-wash"
                                >
                                    Join<span className="sr-only"> #{channel.name}</span>
                                </button>
                            )}
                        </li>
                    ))}
                    {browse.length === 0 && <li className="px-5 py-6 text-ink-muted">No public channels yet.</li>}
                </ul>
            </div>
        </>
    );
}

Index.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
