import { usePage } from '@inertiajs/react';
import { usePresenceChannel } from '@laravel/echo-react';
import { type ReactNode, createContext, useContext, useEffect, useState } from 'react';

import type { Shared } from '../types';

const OnlineContext = createContext<ReadonlySet<number>>(new Set());

export const useOnline = () => useContext(OnlineContext);

interface Who {
    id: number;
}

export default function PresenceProvider({ children }: { children: ReactNode }) {
    const { user, workspaceId } = usePage<Shared>().props;

    return user && workspaceId != null ? <Joined workspaceId={workspaceId}>{children}</Joined> : <>{children}</>;
}

function Joined({ workspaceId, children }: { workspaceId: number; children: ReactNode }) {
    const { channel } = usePresenceChannel(`workspace.${workspaceId}`);
    const [online, setOnline] = useState<ReadonlySet<number>>(new Set());

    useEffect(() => {
        channel()
            ?.here((users: Who[]) => setOnline(new Set(users.map((who) => who.id))))
            .joining((who: Who) => setOnline((current) => new Set(current).add(who.id)))
            .leaving((who: Who) =>
                setOnline((current) => {
                    const next = new Set(current);
                    next.delete(who.id);
                    return next;
                }),
            );
    }, [channel]);

    return <OnlineContext.Provider value={online}>{children}</OnlineContext.Provider>;
}
