import type { ReactNode } from 'react';

export default function AuthCard({ title, children }: { title: string; children: ReactNode }) {
    return (
        <main className="flex min-h-screen flex-col items-center justify-center bg-wash p-6 text-ink">
            <p className="mb-6 text-3xl font-black tracking-tight text-brand">Clask</p>
            <div className="w-full max-w-sm rounded-xl border border-line bg-white p-8 shadow-sm">
                <h1 className="mb-6 text-2xl font-bold">{title}</h1>
                {children}
            </div>
        </main>
    );
}
