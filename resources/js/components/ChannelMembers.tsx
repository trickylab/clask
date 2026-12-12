import { router } from '@inertiajs/react';
import { useState } from 'react';

import { api } from '../lib/api';
import type { Member } from '../types';
import Avatar from './Avatar';
import Icon from './Icon';

interface Props {
    channelName: string;
    members: Member[];
    everyone: Member[];
    canAdd: boolean;
    isMember: boolean;
    onClose: () => void;
}

export default function ChannelMembers({ channelName, members, everyone, canAdd, isMember, onClose }: Props) {
    const [error, setError] = useState<string | null>(null);
    const inChannel = new Set(members.map((member) => member.id));
    const candidates = everyone.filter((person) => !inChannel.has(person.id));

    async function add(userId: number) {
        try {
            await api('POST', `/channels/${channelName}/invitations`, { user_id: userId });
            setError(null);
            router.reload({ only: ['channelMembers'] });
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not add that person');
        }
    }

    async function leave() {
        try {
            await api('DELETE', `/channels/${channelName}/members`);
            router.visit('/channels');
        } catch (e) {
            setError(e instanceof Error ? e.message : 'Could not leave');
        }
    }

    return (
        <aside
            aria-label="Channel members"
            className="flex w-full shrink-0 flex-col border-l border-line bg-white md:w-80"
        >
            <header className="flex h-12 items-center justify-between border-b border-line pr-4 pl-14 md:pl-4">
                <h2 className="font-bold">Members · {members.length}</h2>
                <button
                    type="button"
                    aria-label="Close members"
                    onClick={onClose}
                    className="rounded p-1 text-ink-muted hover:bg-wash hover:text-ink"
                >
                    <Icon name="close" />
                </button>
            </header>
            <div className="min-h-0 flex-1 overflow-y-auto px-4 py-2">
                {error && (
                    <p role="alert" className="mb-2 text-sm text-danger">
                        {error}
                    </p>
                )}
                <ul>
                    {members.map((member) => (
                        <li key={member.id} className="flex items-center gap-2 py-1.5">
                            <Avatar userId={member.id} name={member.name} size={28} />
                            <span className="truncate text-[15px]">{member.name}</span>
                        </li>
                    ))}
                </ul>
                {canAdd && candidates.length > 0 && (
                    <div className="mt-4 border-t border-line pt-3">
                        <label htmlFor="add-member" className="text-sm font-semibold">
                            Add people
                        </label>
                        <select
                            id="add-member"
                            value=""
                            onChange={(event) => event.target.value && void add(Number(event.target.value))}
                            className="mt-1 w-full rounded-md border border-line-strong bg-white px-2 py-1.5 text-base md:text-sm"
                        >
                            <option value="">Choose a person…</option>
                            {candidates.map((person) => (
                                <option key={person.id} value={person.id}>
                                    {person.name}
                                </option>
                            ))}
                        </select>
                    </div>
                )}
            </div>
            {isMember && (
                <div className="border-t border-line p-3">
                    <button
                        type="button"
                        onClick={() => void leave()}
                        className="w-full rounded-md border border-line-strong px-3 py-1.5 text-sm font-semibold text-danger hover:bg-wash"
                    >
                        Leave #{channelName}
                    </button>
                </div>
            )}
        </aside>
    );
}
