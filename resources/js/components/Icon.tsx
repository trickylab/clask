const PATHS = {
    hash: 'M4 9h16M4 15h16M10 3 8 21M16 3l-2 18',
    lock: 'M6 11h12v9H6zM8 11V8a4 4 0 0 1 8 0v3',
    menu: 'M4 6h16M4 12h16M4 18h16',
    plus: 'M12 5v14M5 12h14',
    send: 'M22 2 11 13M22 2l-7 20-4-9-9-4z',
    edit: 'M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z',
    trash: 'M3 6h18M8 6V4h8v2M19 6l-1 14H6L5 6M10 11v6M14 11v6',
    arrowDown: 'M12 5v14M19 12l-7 7-7-7',
    close: 'M18 6 6 18M6 6l12 12',
    logout: 'M9 21H5V3h4M16 17l5-5-5-5M21 12H9',
} as const;

export type IconName = keyof typeof PATHS;

export default function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
    return (
        <svg
            width={size}
            height={size}
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden
            className="shrink-0"
        >
            <path d={PATHS[name]} />
        </svg>
    );
}
