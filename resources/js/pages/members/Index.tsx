import { Head, router, usePage } from '@inertiajs/react';
import { useState } from 'react';

import Avatar from '../../components/Avatar';
import { useOnline } from '../../components/PresenceProvider';
import AppShell from '../../layouts/AppShell';
import { api } from '../../lib/api';
import type { Shared } from '../../types';

export default function Index() {
    const { members, isAdmin, user } = usePage<Shared>().props;
    const online = useOnline();
    const [email, setEmail] = useState('');
    const [link, setLink] = useState<string | null>(null);
    const [error, setError] = useState<string | null>(null);

    async function invite() {
        setError(null);
        setLink(null);

        try {
            setLink((await api<{ url: string }>('POST', '/invites', { email })).url);
            setEmail('');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not create the invite');
        }
    }

    return (
        <>
            <Head title="People" />
            <header className="flex h-12 shrink-0 items-center border-b border-line py-2 pr-5 pl-14 md:pl-5">
                <h1 className="text-lg font-black">People</h1>
                <span className="ml-2 text-sm text-ink-muted">{members.length}</span>
            </header>
            <div className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-2xl px-5 py-4">
                    {isAdmin && (
                        <form
                            onSubmit={(event) => {
                                event.preventDefault();
                                void invite();
                            }}
                            className="mb-6 rounded-lg border border-line p-4"
                        >
                            <h2 className="font-bold">Invite someone</h2>
                            <p className="mb-2 text-sm text-ink-muted">
                                Creates a one-time sign-up link for that email, valid for 7 days.
                            </p>
                            <label htmlFor="invite-email" className="sr-only">
                                Email
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="invite-email"
                                    type="email"
                                    required
                                    value={email}
                                    placeholder="name@example.com"
                                    onChange={(event) => setEmail(event.target.value)}
                                    className="min-w-0 flex-1 rounded-md border border-line-strong px-3 py-1.5 text-base outline-none focus:border-link focus:ring-1 focus:ring-link md:text-[15px]"
                                />
                                <button
                                    type="submit"
                                    className="rounded-md bg-send px-4 py-1.5 text-sm font-semibold text-white hover:bg-send-hover"
                                >
                                    Create link
                                </button>
                            </div>
                            {error && (
                                <p role="alert" className="mt-2 text-sm text-danger">
                                    {error}
                                </p>
                            )}
                            {link && (
                                <div className="mt-3">
                                    <label htmlFor="invite-link" className="text-sm font-semibold">
                                        Send this link
                                    </label>
                                    <input
                                        id="invite-link"
                                        readOnly
                                        value={link}
                                        onFocus={(event) => event.currentTarget.select()}
                                        className="mt-1 w-full rounded-md border border-line bg-wash px-3 py-1.5 text-sm"
                                    />
                                </div>
                            )}
                        </form>
                    )}
                    <ul className="divide-y divide-line">
                        {members.map((member) => (
                            <li key={member.id} className="flex items-center gap-3 py-2">
                                <Avatar userId={member.id} name={member.name} online={online.has(member.id)} />
                                <span className="font-semibold">{member.name}</span>
                                {member.role === 'admin' && (
                                    <span className="rounded bg-wash px-1.5 py-0.5 text-xs text-ink-muted">Admin</span>
                                )}
                                {member.id !== user.id && (
                                    <button
                                        type="button"
                                        onClick={() => router.post('/dms', { user_id: member.id })}
                                        className="ml-auto rounded-md border border-line-strong px-3 py-1 text-sm font-semibold hover:bg-wash"
                                    >
                                        Message<span className="sr-only"> {member.name}</span>
                                    </button>
                                )}
                            </li>
                        ))}
                    </ul>
                </div>
            </div>
        </>
    );
}

Index.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
