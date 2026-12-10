import { Head } from '@inertiajs/react';

export default function Home({ name }: { name: string }) {
    return (
        <>
            <Head title="Clask" />
            <p className="p-6">Signed in as {name}</p>
        </>
    );
}
