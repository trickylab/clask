import type { InputHTMLAttributes } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
    name: string;
    error?: string;
}

export default function Field({ label, name, error, ...input }: Props) {
    return (
        <div className="mb-4">
            <label htmlFor={name} className="mb-1 block text-sm text-neutral-300">
                {label}
            </label>
            <input
                id={name}
                name={name}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${name}-error` : undefined}
                className="w-full rounded-md border border-neutral-700 bg-neutral-900 px-3 py-2 text-sm outline-none focus:border-violet-500"
                {...input}
            />
            {error && (
                <p id={`${name}-error`} role="alert" className="mt-1 text-sm text-red-400">
                    {error}
                </p>
            )}
        </div>
    );
}
