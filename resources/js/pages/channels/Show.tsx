import { Head } from '@inertiajs/react';

interface Props {
    channel: { id: number; name: string; topic: string | null; is_private: boolean };
    isMember: boolean;
}

export default function Show({ channel }: Props) {
    return (
        <>
            <Head title={`#${channel.name}`} />
            <h1 className="p-6 text-xl">#{channel.name}</h1>
        </>
    );
}
