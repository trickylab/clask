import { Head, useForm, usePage } from '@inertiajs/react';

import AppShell from '../../layouts/AppShell';
import Field from '../../components/Field';
import type { Shared } from '../../types';

export default function Show() {
    const { user, status } = usePage<Shared>().props;
    const profile = useForm({ name: user.name });
    const password = useForm({ current_password: '', password: '', password_confirmation: '' });

    return (
        <>
            <Head title="Settings" />
            <header className="flex h-12 shrink-0 items-center border-b border-line py-2 pr-5 pl-14 md:pl-5">
                <h1 className="text-lg font-black">Settings</h1>
            </header>
            <div className="flex-1 overflow-y-auto">
                <div className="mx-auto max-w-md px-5 py-6">
                    {status && (
                        <p role="status" className="mb-4 rounded-md bg-wash px-3 py-2 text-sm">
                            {status}
                        </p>
                    )}

                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            profile.patch('/settings/profile', { preserveScroll: true });
                        }}
                        className="mb-8"
                    >
                        <h2 className="mb-3 text-lg font-bold">Profile</h2>
                        <Field
                            label="Display name"
                            name="name"
                            value={profile.data.name}
                            onChange={(event) => profile.setData('name', event.target.value)}
                            error={profile.errors.name}
                        />
                        <button
                            type="submit"
                            disabled={profile.processing}
                            className="rounded-md bg-send px-4 py-2 text-sm font-semibold text-white hover:bg-send-hover disabled:opacity-60"
                        >
                            Save name
                        </button>
                    </form>

                    <form
                        onSubmit={(event) => {
                            event.preventDefault();
                            password.put('/settings/password', {
                                preserveScroll: true,
                                onSuccess: () => password.reset(),
                            });
                        }}
                    >
                        <h2 className="mb-3 text-lg font-bold">Change password</h2>
                        <Field
                            label="Current password"
                            name="current_password"
                            type="password"
                            autoComplete="current-password"
                            value={password.data.current_password}
                            onChange={(event) => password.setData('current_password', event.target.value)}
                            error={password.errors.current_password}
                        />
                        <Field
                            label="New password"
                            name="password"
                            type="password"
                            autoComplete="new-password"
                            value={password.data.password}
                            onChange={(event) => password.setData('password', event.target.value)}
                            error={password.errors.password}
                        />
                        <Field
                            label="Confirm new password"
                            name="password_confirmation"
                            type="password"
                            autoComplete="new-password"
                            value={password.data.password_confirmation}
                            onChange={(event) => password.setData('password_confirmation', event.target.value)}
                            error={password.errors.password_confirmation}
                        />
                        <button
                            type="submit"
                            disabled={password.processing}
                            className="rounded-md bg-send px-4 py-2 text-sm font-semibold text-white hover:bg-send-hover disabled:opacity-60"
                        >
                            Change password
                        </button>
                    </form>
                </div>
            </div>
        </>
    );
}

Show.layout = (page: React.ReactNode) => <AppShell>{page}</AppShell>;
