import { Form, Head } from '@inertiajs/react';

import Field from '../../components/Field';
import AuthCard from '../../layouts/AuthCard';

export default function Register({ token }: { token: string | null }) {
    return (
        <AuthCard title="Join Clask">
            <Head title="Join" />
            <Form action="/register" method="post">
                {({ errors, processing }) => (
                    <>
                        <Field
                            label="Invite token"
                            name="token"
                            defaultValue={token ?? ''}
                            required
                            error={errors.token}
                        />
                        <Field label="Name" name="name" autoComplete="name" required error={errors.name} />
                        <Field
                            label="Email"
                            name="email"
                            type="email"
                            autoComplete="email"
                            required
                            error={errors.email}
                        />
                        <Field
                            label="Password"
                            name="password"
                            type="password"
                            autoComplete="new-password"
                            required
                            error={errors.password}
                        />
                        <button
                            type="submit"
                            disabled={processing}
                            className="w-full rounded-md bg-violet-600 py-2 text-sm font-medium hover:bg-violet-500 disabled:opacity-60"
                        >
                            {processing ? 'Creating account…' : 'Create account'}
                        </button>
                    </>
                )}
            </Form>
        </AuthCard>
    );
}
