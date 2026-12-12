import type { InputHTMLAttributes } from 'react';

interface Props extends InputHTMLAttributes<HTMLInputElement> {
    label: string;
    name: string;
    error?: string;
}

export default function Field({ label, name, error, ...input }: Props) {
    return (
        <div className="mb-4">
            <label htmlFor={name} className="mb-1 block text-sm font-semibold">
                {label}
            </label>
            <input
                id={name}
                name={name}
                aria-invalid={error ? true : undefined}
                aria-describedby={error ? `${name}-error` : undefined}
                className="w-full rounded-md border border-line-strong bg-white px-3 py-2 text-base outline-none focus:border-link md:text-[15px] focus:ring-1 focus:ring-link aria-invalid:border-danger"
                {...input}
            />
            {error && (
                <p id={`${name}-error`} role="alert" className="mt-1 text-sm text-danger">
                    {error}
                </p>
            )}
        </div>
    );
}
