import { Head, Link, usePage } from '@inertiajs/react';

import AppShell from '../layouts/AppShell';

interface Props {
    name: string;
}

export default function Home({ name }: Props) {
    const { channels } = usePage<{ channels: { id: number; name: string }[] }>().props;

    return (
        <>
            <Head title="Clask" />
            <div className="flex flex-1 flex-col items-center justify-center p-8 text-center">
                <h1 className="text-2xl font-bold">Welcome, {name}</h1>
                {channels.length > 0 ? (
                    <p className="mt-2 text-ink-muted">
                        Pick a channel on the left, or start in{' '}
                        <Link href={`/channels/${channels[0].name}`} className="text-link underline">
                            #{channels[0].name}
                        </Link>
                        .
                    </p>
                ) : (
                    <p className="mt-2 text-ink-muted">No channels yet. Create the first one from the sidebar.</p>
                )}
            </div>
        </>
    );
}

Home.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
