import { avatarColor, initials } from '../lib/avatar';

export default function Avatar({ userId, name, size = 36 }: { userId: number; name: string; size?: number }) {
    return (
        <span
            aria-hidden
            style={{ width: size, height: size, fontSize: Math.round(size * 0.4) }}
            className={`inline-flex shrink-0 items-center justify-center rounded-md font-semibold text-white select-none ${avatarColor(userId)}`}
        >
            {initials(name)}
        </span>
    );
}
