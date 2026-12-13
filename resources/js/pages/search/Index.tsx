import { Head, Link, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import Avatar from '../../components/Avatar';
import FormattedText from '../../components/FormattedText';
import Icon from '../../components/Icon';
import AppShell from '../../layouts/AppShell';
import type { Message, Shared } from '../../types';

type Hit = Message & { channelName: string; isDm: boolean };

interface Props {
    query: string;
    channel: string | null;
    results: Hit[];
    hasMore: boolean;
}

const when = (iso: string) =>
    new Date(iso).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });

const href = (query: string, channel: string | null, before?: number) => {
    const params = new URLSearchParams({ q: query });
    if (channel) params.set('channel', channel);
    if (before) params.set('before', String(before));

    return `/search?${params}`;
};

export default function Index({ query, channel, results, hasMore }: Props) {
    const { members, user, channels, dms } = usePage<Shared>().props;
    const [text, setText] = useState(query);
    const [scope, setScope] = useState(channel ?? '');
    const dmName = (name: string) => dms.find((dm) => dm.name === name)?.userName ?? 'Direct message';

    return (
        <>
            <Head title={query ? `Search: ${query}` : 'Search'} />
            <header className="flex h-12 shrink-0 items-center border-b border-line py-2 pr-5 pl-14 md:pl-5">
                <h1 className="text-lg font-black">Search</h1>
            </header>
            <div className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-2xl px-5 py-4">
                    <form
                        role="search"
                        onSubmit={(event) => {
                            event.preventDefault();
                            router.get('/search', { q: text.trim(), channel: scope || undefined });
                        }}
                        className="mb-4 flex flex-wrap gap-2"
                    >
                        <label htmlFor="search-q" className="sr-only">
                            Search messages
                        </label>
                        <input
                            id="search-q"
                            type="search"
                            autoFocus
                            value={text}
                            maxLength={200}
                            placeholder="Search messages"
                            onChange={(event) => setText(event.target.value)}
                            className="min-w-0 flex-1 basis-56 rounded-md border border-line-strong px-3 py-1.5 text-base outline-none focus:border-link focus:ring-1 focus:ring-link md:text-[15px]"
                        />
                        <label htmlFor="search-scope" className="sr-only">
                            Where
                        </label>
                        <select
                            id="search-scope"
                            value={scope}
                            onChange={(event) => setScope(event.target.value)}
                            className="rounded-md border border-line-strong bg-white px-2 py-1.5 text-base md:text-[15px]"
                        >
                            <option value="">Everywhere</option>
                            {channels.map((c) => (
                                <option key={c.id} value={c.name}>
                                    #{c.name}
                                </option>
                            ))}
                        </select>
                        <button
                            type="submit"
                            className="flex items-center gap-1.5 rounded-md bg-send px-4 py-1.5 text-sm font-semibold text-white hover:bg-send-hover"
                        >
                            <Icon name="search" size={14} />
                            Search
                        </button>
                    </form>

                    {query && (
                        <p role="status" className="mb-2 text-sm text-ink-muted">
                            {results.length === 0
                                ? `No messages match “${query}”.`
                                : `Newest first${hasMore ? ', 20 per page' : ''}.`}
                        </p>
                    )}

                    <ol aria-label="Results" className="divide-y divide-line">
                        {results.map((hit) => (
                            <li key={hit.id} className="py-3">
                                <div className="mb-1 flex items-center gap-2 text-sm">
                                    <Avatar userId={hit.userId} name={hit.userName} size={20} />
                                    <span className="font-bold">{hit.userName}</span>
                                    <Link
                                        href={`/channels/${hit.channelName}`}
                                        className="flex items-center gap-1 text-link hover:underline"
                                    >
                                        {hit.isDm ? (
                                            dmName(hit.channelName)
                                        ) : (
                                            <>
                                                <Icon name="hash" size={12} />
                                                {hit.channelName}
                                            </>
                                        )}
                                    </Link>
                                    {hit.parentId && <span className="text-ink-muted">in a thread</span>}
                                    <time dateTime={hit.createdAt} className="ml-auto text-xs text-ink-muted">
                                        {when(hit.createdAt)}
                                    </time>
                                </div>
                                <FormattedText body={hit.body} members={members} me={user.id} />
                            </li>
                        ))}
                    </ol>

                    {hasMore && (
                        <Link
                            href={href(query, channel, results[results.length - 1].id)}
                            className="mt-3 inline-block rounded-md border border-line-strong px-3 py-1.5 text-sm font-semibold hover:bg-wash"
                        >
                            Older results
                        </Link>
                    )}
                </div>
            </div>
        </>
    );
}

Index.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
