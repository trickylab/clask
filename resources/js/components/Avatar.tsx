import { avatarColor, initials } from '../lib/avatar';

// Filled when online, hollow when not, so the state does not rest on colour alone.
export function PresenceDot({ online, onDark = false }: { online: boolean; onDark?: boolean }) {
    const on = onDark ? 'bg-online-bright border-online-bright' : 'bg-online border-online';
    const off = onDark ? 'border-sidebar-muted' : 'border-ink-muted';

    return (
        <>
            <span aria-hidden className={`inline-block size-2.5 shrink-0 rounded-full border-2 ${online ? on : off}`} />
            {online && <span className="sr-only">online</span>}
        </>
    );
}

export default function Avatar({
    userId,
    name,
    size = 36,
    online,
}: {
    userId: number;
    name: string;
    size?: number;
    online?: boolean;
}) {
    const tile = (
        <span
            aria-hidden
            style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
            className={`inline-flex shrink-0 items-center justify-center rounded-md font-semibold text-white select-none ${avatarColor(userId)}`}
        >
            {initials(name)}
        </span>
    );

    if (online === undefined) return tile;

    return (
        <span className="relative inline-flex shrink-0">
            {tile}
            <span className="absolute -right-1 -bottom-1 flex rounded-full bg-white p-px">
                <PresenceDot online={online} />
            </span>
        </span>
    );
}
