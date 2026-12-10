import type { ReactNode } from 'react';

export default function AuthCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <main className="flex min-h-screen items-center justify-center bg-neutral-950 p-6 text-neutral-100">
            <div className="w-full max-w-sm">
                <h1 className="mb-6 text-2xl font-semibold">{title}</h1>
                {children}
            </div>
        </main>
    );
}
